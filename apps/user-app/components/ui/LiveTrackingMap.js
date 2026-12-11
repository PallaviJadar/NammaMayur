import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View, Text, StyleSheet, Platform, Dimensions, TouchableOpacity, Modal, Linking, Animated
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { calculateDistance } from '@fooddelivery/shared/services/riderService';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// Dynamically and safely require react-native-maps on native platforms without breaking Web bundling
let MapView = null;
let Marker = null;
let Polyline = null;
let PROVIDER_GOOGLE = null;
let PROVIDER_DEFAULT = null;

if (Platform.OS !== 'web') {
  try {
    const Maps = require('react-native-maps');
    MapView = Maps.default || Maps.MapView || Maps;
    Marker = Maps.Marker;
    Polyline = Maps.Polyline;
    PROVIDER_GOOGLE = Maps.PROVIDER_GOOGLE;
    PROVIDER_DEFAULT = Maps.PROVIDER_DEFAULT;
  } catch (e) {
    console.warn('[LiveTrackingMap] react-native-maps load notice:', e?.message);
  }
}

// Safe Web Google Maps API Key resolver
const resolveWebGoogleMapsApiKey = () => {
  return (
    (typeof process !== 'undefined' &&
      (process.env?.EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY ||
        process.env?.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ||
        process.env?.MAPS_API_KEY)) ||
    (typeof window !== 'undefined' ? window.__EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY : '') ||
    ''
  );
};

// Asynchronous Google Maps JavaScript API script loader for Web (Deduplicated)
let isGoogleScriptLoading = false;
const googleScriptCallbacks = [];

const loadGoogleMapsScript = (apiKey, callback, onError) => {
  if (typeof window === 'undefined') return;

  if (window.google && window.google.maps) {
    if (typeof callback === 'function') callback();
    return;
  }

  if (callback) {
    googleScriptCallbacks.push(callback);
  }

  if (isGoogleScriptLoading) return;

  const existingScript = document.getElementById('google-maps-web-sdk-script');
  if (existingScript) {
    existingScript.addEventListener('load', () => {
      while (googleScriptCallbacks.length > 0) {
        const cb = googleScriptCallbacks.shift();
        try { cb(); } catch (e) {}
      }
    });
    return;
  }

  if (!apiKey) {
    if (onError) onError();
    return;
  }

  isGoogleScriptLoading = true;
  const script = document.createElement('script');
  script.id = 'google-maps-web-sdk-script';
  script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places,geometry`;
  script.async = true;
  script.defer = true;

  script.onload = () => {
    isGoogleScriptLoading = false;
    while (googleScriptCallbacks.length > 0) {
      const cb = googleScriptCallbacks.shift();
      try { cb(); } catch (e) {}
    }
  };

  script.onerror = () => {
    isGoogleScriptLoading = false;
    console.warn('[LiveTrackingMap] Google Maps script load failed; switching to OpenStreetMap fallback');
    if (onError) onError();
  };

  document.head.appendChild(script);
};

// Asynchronous Leaflet / OpenStreetMap SDK loader for Web fallback
let isLeafletLoading = false;
const leafletCallbacks = [];

const loadLeafletScript = (callback) => {
  if (typeof window === 'undefined') return;

  if (window.L && window.L.map) {
    if (typeof callback === 'function') callback();
    return;
  }

  if (callback) {
    leafletCallbacks.push(callback);
  }

  if (isLeafletLoading) return;

  if (!document.getElementById('leaflet-css')) {
    const link = document.createElement('link');
    link.id = 'leaflet-css';
    link.rel = 'stylesheet';
    link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
    document.head.appendChild(link);
  }

  const existingScript = document.getElementById('leaflet-js-sdk');
  if (existingScript) {
    existingScript.addEventListener('load', () => {
      while (leafletCallbacks.length > 0) {
        const cb = leafletCallbacks.shift();
        try { cb(); } catch (e) {}
      }
    });
    return;
  }

  isLeafletLoading = true;
  const script = document.createElement('script');
  script.id = 'leaflet-js-sdk';
  script.src = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js';
  script.async = true;

  script.onload = () => {
    isLeafletLoading = false;
    while (leafletCallbacks.length > 0) {
      const cb = leafletCallbacks.shift();
      try { cb(); } catch (e) {}
    }
  };

  script.onerror = () => {
    isLeafletLoading = false;
    console.warn('[LiveTrackingMap] Leaflet script load notice');
  };

  document.head.appendChild(script);
};

// Global pulse animation style injection (only once in browser)
if (typeof document !== 'undefined' && !document.getElementById('live-tracking-pulse-style')) {
  try {
    const style = document.createElement('style');
    style.id = 'live-tracking-pulse-style';
    style.innerHTML = `
      @keyframes live-rider-pulse {
        0% { transform: scale(0.6); opacity: 0.9; }
        100% { transform: scale(1.4); opacity: 0; }
      }
    `;
    document.head.appendChild(style);
  } catch (e) {}
}

// ─── PURE GEOMETRY & TELEMETRY HELPERS ──────────────────────────────────────

export function parseNumericCoord(val) {
  if (val === null || val === undefined || val === '') return null;
  const num = typeof val === 'number' ? val : parseFloat(val);
  return typeof num === 'number' && !isNaN(num) && isFinite(num) ? num : null;
}

export function isValidCoord(lat, lng) {
  if (lat === null || lng === null) return false;
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (isNaN(lat) || isNaN(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (lat === 0 && lng === 0) return false; // Exclude null island (0,0)
  return true;
}

export function calculateBearing(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return 0;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const toDeg = (rad) => (rad * 180) / Math.PI;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const deltaLambda = toRad(lon2 - lon1);

  const y = Math.sin(deltaLambda) * Math.cos(phi2);
  const x = Math.cos(phi1) * Math.sin(phi2) - Math.sin(phi1) * Math.cos(phi2) * Math.cos(deltaLambda);
  const theta = Math.atan2(y, x);
  const bearing = (toDeg(theta) + 360) % 360;
  return Math.round(bearing);
}

export function extractValidCoordinates(order) {
  if (!order) return null;

  const candidates = [
    order.deliveryAddressSnapshot,
    order.selectedAddress,
    order.dropCoords,
    order.deliveryCoords,
    order.customerCoords,
    order.dropLocation,
    order.deliveryLocation,
    order.address,
  ];

  for (const c of candidates) {
    if (c && typeof c === 'object') {
      const lat = parseNumericCoord(c.latitude ?? c.lat ?? c._lat);
      const lng = parseNumericCoord(c.longitude ?? c.lng ?? c.lon ?? c._long);
      if (isValidCoord(lat, lng)) {
        return { lat, lng };
      }
      if (c.coords && typeof c.coords === 'object') {
        const cLat = parseNumericCoord(c.coords.latitude ?? c.coords.lat);
        const cLng = parseNumericCoord(c.coords.longitude ?? c.coords.lng);
        if (isValidCoord(cLat, cLng)) {
          return { lat: cLat, lng: cLng };
        }
      }
    }
  }

  const topLat = parseNumericCoord(order.dropLat ?? order.customerLat ?? order.deliveryLat ?? order.latitude ?? order.lat);
  const topLng = parseNumericCoord(order.dropLng ?? order.customerLng ?? order.deliveryLng ?? order.longitude ?? order.lng);
  if (isValidCoord(topLat, topLng)) {
    return { lat: topLat, lng: topLng };
  }

  return null;
}

export function computeTelemetryFreshness(updatedAt, now = Date.now()) {
  if (!updatedAt) {
    return {
      telemetryAgeSecs: null,
      isFresh: false,
      isStale: false,
      isOffline: true,
      label: 'WAITING FOR RIDER GPS...',
      color: '#D97706',
      bg: '#FEF3C7',
    };
  }

  const timeMs = typeof updatedAt === 'string' ? new Date(updatedAt).getTime() : Number(updatedAt);
  if (isNaN(timeMs) || timeMs <= 0) {
    return {
      telemetryAgeSecs: null,
      isFresh: false,
      isStale: false,
      isOffline: true,
      label: 'WAITING FOR RIDER GPS...',
      color: '#D97706',
      bg: '#FEF3C7',
    };
  }

  const ageSecs = Math.max(0, Math.round((now - timeMs) / 1000));
  const isFresh = ageSecs <= 60;
  const isStale = ageSecs > 60 && ageSecs <= 1800;
  const isOffline = ageSecs > 1800;

  let label;
  let color;
  let bg;

  if (isFresh) {
    label = '🟢 LIVE RIDER TRACKING';
    color = '#15803D';
    bg = '#DCFCE7';
  } else if (ageSecs <= 300) {
    label = `⚠️ GPS DELAYED (${Math.round(ageSecs / 60)}m ago)`;
    color = '#B45309';
    bg = '#FEF3C7';
  } else if (ageSecs <= 1800) {
    label = `⚠️ GPS STALE (${Math.round(ageSecs / 60)}m ago)`;
    color = '#B45309';
    bg = '#FEF3C7';
  } else {
    label = '⚠️ RIDER OFFLINE';
    color = '#B45309';
    bg = '#FEF3C7';
  }

  return {
    telemetryAgeSecs: ageSecs,
    isFresh,
    isStale,
    isOffline,
    label,
    color,
    bg,
  };
}

export function resolveTrackingDisplayDistance({
  isDelivered,
  hasValidCustomerCoords,
  hasRiderCoords,
  roadDistanceKm,
  computedLiveDistanceKm,
  lastKnownDistance,
  parentDistance,
  isTelemetryStale,
}) {
  if (isDelivered) return 'At your doorstep';
  if (!hasValidCustomerCoords) return 'Destination pending';
  if (!hasRiderCoords) return 'Waiting for GPS...';

  const formatKm = (km) => {
    const num = Number(km);
    if (isNaN(num)) return null;
    if (num <= 0.05) return 'Arrived at your location';
    return isTelemetryStale ? `${num.toFixed(1)} km (last known)` : `${num.toFixed(1)} km`;
  };

  if (roadDistanceKm !== null && roadDistanceKm !== undefined) {
    const res = formatKm(roadDistanceKm);
    if (res) return res;
  }

  if (computedLiveDistanceKm !== null && computedLiveDistanceKm !== undefined) {
    const res = formatKm(computedLiveDistanceKm);
    if (res) return res;
  }

  if (lastKnownDistance) {
    return lastKnownDistance.includes('(last known)')
      ? lastKnownDistance
      : `${lastKnownDistance} (last known)`;
  }

  if (parentDistance && parentDistance !== 'Calculating...') {
    return parentDistance;
  }

  return 'Calculating...';
}

// Custom HTML OverlayView Factory for Google Maps JavaScript API
function createCustomOverlay(google, position, htmlContent, map) {
  if (!google?.maps?.OverlayView) return null;

  class HtmlOverlay extends google.maps.OverlayView {
    constructor(pos, content) {
      super();
      this.position = pos;
      this.content = content;
      this.div = null;
    }
    onAdd() {
      const div = document.createElement('div');
      div.style.position = 'absolute';
      div.style.cursor = 'default';
      div.style.zIndex = '100';
      div.style.transition = 'left 0.4s ease-out, top 0.4s ease-out';
      div.innerHTML = this.content;
      this.div = div;
      const panes = this.getPanes();
      if (panes && panes.overlayMouseTarget) {
        panes.overlayMouseTarget.appendChild(div);
      }
    }
    draw() {
      if (!this.div || !this.position) return;
      const overlayProjection = this.getProjection();
      if (!overlayProjection) return;
      const point = overlayProjection.fromLatLngToDivPixel(this.position);
      if (point) {
        this.div.style.left = `${point.x}px`;
        this.div.style.top = `${point.y}px`;
      }
    }
    onRemove() {
      if (this.div && this.div.parentNode) {
        this.div.parentNode.removeChild(this.div);
        this.div = null;
      }
    }
    setPosition(pos) {
      this.position = pos;
      this.draw();
    }
    setContent(content) {
      this.content = content;
      if (this.div) {
        this.div.innerHTML = content;
      }
    }
  }

  const overlay = new HtmlOverlay(position, htmlContent);
  if (map) {
    overlay.setMap(map);
  }
  return overlay;
}

// HTML Marker Generators for Web Map Renderers
const getCustomerHtml = (isModal = false) => `
  <div style="display: flex; flex-direction: column; align-items: center; position: absolute; transform: translate(-50%, -100%); pointer-events: none; user-select: none;">
    <div style="width: ${isModal ? '36px' : '30px'}; height: ${isModal ? '36px' : '30px'}; background: #15803D; border: 3px solid #FFFFFF; border-radius: 50% 50% 50% 0; transform: rotate(-45deg); box-shadow: 0 4px 10px rgba(0,0,0,0.3); display: flex; align-items: center; justify-content: center;">
      <span style="transform: rotate(45deg); font-size: ${isModal ? '16px' : '13px'}; color: #FFFFFF;">📍</span>
    </div>
    <div style="background: #15803D; color: #FFFFFF; font-size: 10px; font-weight: bold; padding: 3px 7px; border-radius: 5px; margin-top: 4px; white-space: nowrap; box-shadow: 0 2px 5px rgba(0,0,0,0.25); font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">Delivery Location</div>
  </div>
`;

// Production-safe relative asset path for the custom delivery rider PNG
export const RIDER_MARKER_IMAGE_PATH = '/assets/green-scooter-rider.png';

// Custom Delivery Rider PNG Marker (Preserves transparent background, natural proportions, and green/yellow colors)
export const getRiderHtml = (heading = 0, isModal = false) => {
  const widthPx = isModal ? 80 : 68;
  const heightPx = isModal ? 74 : 63; // ~63px (compact) and ~74px (expanded), preserving natural aspect ratio (1208 / 1302)
  // Source illustration faces right. When heading westward (180° to 360°), flip horizontally
  const isFacingLeft = typeof heading === 'number' && heading > 180 && heading < 360;
  const flipTransform = isFacingLeft ? 'scaleX(-1)' : 'scaleX(1)';

  return `
  <div style="display: flex; flex-direction: column; align-items: center; position: absolute; transform: translate(-50%, -90%); pointer-events: none; user-select: none; z-index: 100;">
    <!-- Identification Label -->
    <div style="background: #15803D; color: #FFFFFF; font-size: ${isModal ? '9px' : '8.5px'}; font-weight: bold; padding: 2px 6px; border-radius: 4px; margin-bottom: 2px; white-space: nowrap; box-shadow: 0 2px 4px rgba(0,0,0,0.25); font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; z-index: 3;">Express Rider</div>
    
    <!-- Rider Vehicle Marker Container (Transparent, No Circular Background) -->
    <div style="position: relative; width: ${widthPx}px; height: ${heightPx}px; display: flex; align-items: center; justify-content: center;">
      <!-- Subtle ground pulse under wheels at road contact point -->
      <div style="position: absolute; bottom: 2px; width: ${Math.round(widthPx * 0.6)}px; height: 12px; border-radius: 50%; background: rgba(34,197,94,0.3); animation: live-rider-pulse 2s infinite ease-out; pointer-events: none; z-index: 1;"></div>
      
      <!-- Authentic Green Scooter Delivery Rider Image -->
      <img
        src="${RIDER_MARKER_IMAGE_PATH}"
        alt="Delivery Partner"
        style="width: ${widthPx}px; height: ${heightPx}px; object-fit: contain; display: block; filter: drop-shadow(0 3px 6px rgba(0,0,0,0.35)); transform: ${flipTransform}; transition: transform 0.35s ease; position: relative; z-index: 2;"
        loading="eager"
      />
    </div>
  </div>
`;
};

export default function LiveTrackingMap({
  order,
  rtdbLocation,
  currentStep = 0,
  distance = 'Calculating...',
  height = 280,
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [webMapEngine, setWebMapEngine] = useState('none'); // 'google' | 'leaflet' | 'none'

  // Web Container & Map References
  const compactContainerRef = useRef(null);
  const expandedContainerRef = useRef(null);

  const compactMapRef = useRef(null);
  const expandedMapRef = useRef(null);

  const compactOverlaysRef = useRef({ custOverlay: null, riderOverlay: null, routePolyline: null });
  const expandedOverlaysRef = useRef({ custOverlay: null, riderOverlay: null, routePolyline: null });

  // Directions & Routing Engine References
  const directionsServiceRef = useRef(null);
  const lastRoutedOriginRef = useRef(null);
  const lastRoutedDestRef = useRef(null);
  const lastRouteTimeRef = useRef(0);
  const cachedRoadPathRef = useRef(null);

  const [isRoadRoute, setIsRoadRoute] = useState(false);
  const [roadDistanceKm, setRoadDistanceKm] = useState(null);
  const [roadDurationMins, setRoadDurationMins] = useState(null);
  const lastKnownDistanceRef = useRef(null);

  // Native Map References
  const nativeCompactMapRef = useRef(null);
  const nativeExpandedMapRef = useRef(null);

  // Pulse animation for Native Rider marker
  const pulseAnim = useRef(new Animated.Value(0.6)).current;
  const pulseOpacity = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    if (Platform.OS !== 'web') {
      const loop = Animated.loop(
        Animated.parallel([
          Animated.timing(pulseAnim, {
            toValue: 1.5,
            duration: 1800,
            useNativeDriver: true,
          }),
          Animated.timing(pulseOpacity, {
            toValue: 0,
            duration: 1800,
            useNativeDriver: true,
          }),
        ])
      );
      loop.start();
      return () => loop.stop();
    }
  }, [pulseAnim, pulseOpacity]);

  const webApiKey = resolveWebGoogleMapsApiKey();

  // 1. Resolve Customer Drop Coordinates (Strict Validation + Single Geocode Fallback)
  const directCustomerCoords = useMemo(() => extractValidCoordinates(order), [order]);
  const [geocodedDestination, setGeocodedDestination] = useState(null);
  const geocodeAttemptedRef = useRef(false);

  const addressString = useMemo(() => {
    return (
      (order?.deliveryAddressSnapshot && (order.deliveryAddressSnapshot.formattedAddress || order.deliveryAddressSnapshot.address || order.deliveryAddressSnapshot.fullAddress)) ||
      (order?.selectedAddress && (order.selectedAddress.formattedAddress || order.selectedAddress.address || order.selectedAddress.fullAddress)) ||
      order?.deliveryAddress ||
      order?.dropAddress ||
      order?.customerAddress ||
      ''
    );
  }, [order]);

  useEffect(() => {
    if (directCustomerCoords) {
      setGeocodedDestination(null);
      return;
    }
    if (geocodeAttemptedRef.current) return;
    const safeAddress = typeof addressString === 'string' ? addressString.trim() : '';
    if (!safeAddress || safeAddress.length < 3) return;

    geocodeAttemptedRef.current = true;
    let isMounted = true;

    try {
      const { forwardGeocodeAddress } = require('@fooddelivery/shared/services/geocodingService');
      if (typeof forwardGeocodeAddress === 'function') {
        forwardGeocodeAddress(safeAddress).then((res) => {
          if (isMounted && res?.success && isValidCoord(Number(res.lat), Number(res.lng))) {
            setGeocodedDestination({ lat: Number(res.lat), lng: Number(res.lng) });
          }
        }).catch(() => {});
      }
    } catch (e) {}

    return () => { isMounted = false; };
  }, [directCustomerCoords, addressString, order?.id]);

  const customerCoords = directCustomerCoords || geocodedDestination || null;
  const hasValidCustomerCoords = customerCoords !== null;

  // 2. Rider Coordinates & Heading Tracking
  const parsedRiderLat = parseNumericCoord(rtdbLocation?.latitude);
  const parsedRiderLng = parseNumericCoord(rtdbLocation?.longitude);
  const hasRiderCoords = isValidCoord(parsedRiderLat, parsedRiderLng);

  const riderCoords = useMemo(() => {
    return hasRiderCoords ? { lat: parsedRiderLat, lng: parsedRiderLng } : null;
  }, [hasRiderCoords, parsedRiderLat, parsedRiderLng]);

  const riderSpeed = Number(rtdbLocation?.speed || 0);
  const riderAccuracy = Number(rtdbLocation?.accuracy || 0);

  // Bearing & Orientation Calculation (retains last good heading when stationary)
  const lastRiderPosRef = useRef(null);
  const lastGoodHeadingRef = useRef(0);

  const resolvedHeading = useMemo(() => {
    if (rtdbLocation && typeof rtdbLocation.heading === 'number' && !isNaN(rtdbLocation.heading) && rtdbLocation.heading > 0) {
      lastGoodHeadingRef.current = Math.round(rtdbLocation.heading);
      return lastGoodHeadingRef.current;
    }
    if (riderCoords && lastRiderPosRef.current) {
      const distKm = calculateDistance(lastRiderPosRef.current.lat, lastRiderPosRef.current.lng, riderCoords.lat, riderCoords.lng);
      const distMeters = distKm !== null ? distKm * 1000 : 0;
      if (distMeters >= 4) {
        const calcBearing = calculateBearing(
          lastRiderPosRef.current.lat,
          lastRiderPosRef.current.lng,
          riderCoords.lat,
          riderCoords.lng
        );
        lastGoodHeadingRef.current = calcBearing;
        lastRiderPosRef.current = riderCoords;
        return calcBearing;
      }
    } else if (riderCoords && !lastRiderPosRef.current) {
      lastRiderPosRef.current = riderCoords;
    }
    return lastGoodHeadingRef.current;
  }, [rtdbLocation?.heading, riderCoords]);

  // 3. Telemetry Freshness & Order Status
  const telemetryTimestamp = rtdbLocation?.updatedAt;
  const freshness = useMemo(() => {
    return computeTelemetryFreshness(telemetryTimestamp);
  }, [telemetryTimestamp]);

  const isDelivered = currentStep === 6;
  const isCancelled = currentStep === -1;
  const isRiderAssigned = currentStep >= 4;
  const isOutForDelivery = currentStep >= 5;

  let stateBadgeText = 'WAITING FOR RIDER';
  let stateBadgeColor = '#B45309';
  let stateBadgeBg = '#FEF3C7';

  if (isDelivered) {
    stateBadgeText = 'ORDER DELIVERED';
    stateBadgeColor = '#15803D';
    stateBadgeBg = '#DCFCE7';
  } else if (isCancelled) {
    stateBadgeText = 'ORDER CANCELLED';
    stateBadgeColor = '#DC2626';
    stateBadgeBg = '#FEE2E2';
  } else if (hasRiderCoords) {
    if (freshness.isFresh) {
      stateBadgeText = isOutForDelivery ? '🟢 LIVE RIDER TRACKING' : '🟢 RIDER ON THE WAY';
      stateBadgeColor = '#15803D';
      stateBadgeBg = '#DCFCE7';
    } else {
      stateBadgeText = freshness.label;
      stateBadgeColor = freshness.color;
      stateBadgeBg = freshness.bg;
    }
  } else if (isRiderAssigned) {
    stateBadgeText = 'WAITING FOR RIDER GPS...';
    stateBadgeColor = '#D97706';
    stateBadgeBg = '#FEF3C7';
  }

  // 4. Distance & ETA Calculation
  const computedLiveDistanceKm = useMemo(() => {
    if (hasRiderCoords && hasValidCustomerCoords && riderCoords && customerCoords) {
      return calculateDistance(riderCoords.lat, riderCoords.lng, customerCoords.lat, customerCoords.lng);
    }
    return null;
  }, [hasRiderCoords, hasValidCustomerCoords, riderCoords, customerCoords]);

  useEffect(() => {
    if (roadDistanceKm !== null) {
      lastKnownDistanceRef.current = `${roadDistanceKm} km`;
    } else if (computedLiveDistanceKm !== null) {
      lastKnownDistanceRef.current = `${computedLiveDistanceKm} km`;
    }
  }, [roadDistanceKm, computedLiveDistanceKm]);

  const displayDistance = useMemo(() => {
    return resolveTrackingDisplayDistance({
      isDelivered,
      hasValidCustomerCoords,
      hasRiderCoords,
      roadDistanceKm,
      computedLiveDistanceKm,
      lastKnownDistance: lastKnownDistanceRef.current,
      parentDistance: distance,
      isTelemetryStale: freshness.isStale || freshness.isOffline,
    });
  }, [isDelivered, hasValidCustomerCoords, hasRiderCoords, roadDistanceKm, computedLiveDistanceKm, freshness.isStale, freshness.isOffline, distance]);

  const etaMins = useMemo(() => {
    if (isDelivered) return 0;
    if (roadDurationMins !== null && !isNaN(roadDurationMins)) {
      return Math.max(1, roadDurationMins);
    }
    const distNum = roadDistanceKm !== null ? roadDistanceKm : (computedLiveDistanceKm !== null ? computedLiveDistanceKm : parseFloat(displayDistance));
    if (!isNaN(distNum) && distNum > 0) {
      return Math.max(2, Math.round(distNum * 3));
    }
    return isOutForDelivery ? 5 : 12;
  }, [isDelivered, roadDurationMins, roadDistanceKm, computedLiveDistanceKm, displayDistance, isOutForDelivery]);

  // ─── 1. WEB MAP SYNC FUNCTIONS (Google Maps & Leaflet) ─────────────────
  const syncGoogleMap = useCallback((mapInstance, overlaysRef, isModal = false) => {
    if (!mapInstance || typeof window === 'undefined' || !window.google?.maps) return;

    const google = window.google;
    const defaultCenter = customerCoords
      ? new google.maps.LatLng(customerCoords.lat, customerCoords.lng)
      : riderCoords
      ? new google.maps.LatLng(riderCoords.lat, riderCoords.lng)
      : new google.maps.LatLng(16.5167, 75.1167);

    // 1. Customer Delivery Marker
    if (hasValidCustomerCoords && customerCoords) {
      const custPos = new google.maps.LatLng(customerCoords.lat, customerCoords.lng);
      const custHtml = getCustomerHtml(isModal);
      if (!overlaysRef.current.custOverlay) {
        overlaysRef.current.custOverlay = createCustomOverlay(google, custPos, custHtml, mapInstance);
      } else {
        overlaysRef.current.custOverlay.setContent(custHtml);
        overlaysRef.current.custOverlay.setPosition(custPos);
      }
    } else if (overlaysRef.current.custOverlay) {
      try { overlaysRef.current.custOverlay.setMap(null); } catch (e) {}
      overlaysRef.current.custOverlay = null;
    }

    // 2. Rider Vehicle Marker
    if (riderCoords) {
      const riderPos = new google.maps.LatLng(riderCoords.lat, riderCoords.lng);
      const riderHtml = getRiderHtml(resolvedHeading, isModal);
      if (!overlaysRef.current.riderOverlay) {
        overlaysRef.current.riderOverlay = createCustomOverlay(google, riderPos, riderHtml, mapInstance);
      } else {
        overlaysRef.current.riderOverlay.setContent(riderHtml);
        overlaysRef.current.riderOverlay.setPosition(riderPos);
      }
    } else if (overlaysRef.current.riderOverlay) {
      try { overlaysRef.current.riderOverlay.setMap(null); } catch (e) {}
      overlaysRef.current.riderOverlay = null;
    }

    // 3. Route Polyline with Driving Directions & Fallback
    if (hasValidCustomerCoords && customerCoords && riderCoords) {
      const custPos = new google.maps.LatLng(customerCoords.lat, customerCoords.lng);
      const riderPos = new google.maps.LatLng(riderCoords.lat, riderCoords.lng);

      const renderPolyline = (pathPoints, isRoad) => {
        if (!overlaysRef.current.routePolyline) {
          overlaysRef.current.routePolyline = new google.maps.Polyline({
            path: pathPoints,
            strokeColor: '#2563EB',
            strokeOpacity: isRoad ? 0.9 : 0.8,
            strokeWeight: isModal ? 5 : 4,
            map: mapInstance,
          });
        } else {
          overlaysRef.current.routePolyline.setPath(pathPoints);
          overlaysRef.current.routePolyline.setOptions({
            strokeColor: '#2563EB',
            strokeOpacity: isRoad ? 0.9 : 0.8,
            strokeWeight: isModal ? 5 : 4,
            icons: [],
          });
          if (overlaysRef.current.routePolyline.getMap() !== mapInstance) {
            overlaysRef.current.routePolyline.setMap(mapInstance);
          }
        }
      };

      const now = Date.now();
      const originDistKm = lastRoutedOriginRef.current
        ? calculateDistance(lastRoutedOriginRef.current.lat, lastRoutedOriginRef.current.lng, riderCoords.lat, riderCoords.lng)
        : 999;
      const destDistKm = lastRoutedDestRef.current
        ? calculateDistance(lastRoutedDestRef.current.lat, lastRoutedDestRef.current.lng, customerCoords.lat, customerCoords.lng)
        : 999;

      const shouldFetchNewRoute =
        !cachedRoadPathRef.current ||
        (originDistKm !== null && originDistKm > 0.08) ||
        (destDistKm !== null && destDistKm > 0.05) ||
        (now - lastRouteTimeRef.current > 45000 && originDistKm !== null && originDistKm > 0.03);

      if (shouldFetchNewRoute && google.maps.DirectionsService) {
        lastRouteTimeRef.current = now;
        lastRoutedOriginRef.current = riderCoords;
        lastRoutedDestRef.current = customerCoords;

        if (!directionsServiceRef.current) {
          directionsServiceRef.current = new google.maps.DirectionsService();
        }

        directionsServiceRef.current.route(
          {
            origin: riderPos,
            destination: custPos,
            travelMode: google.maps.TravelMode.DRIVING,
          },
          (result, status) => {
            if (status === 'OK' && result?.routes?.[0]?.overview_path) {
              const overviewPath = result.routes[0].overview_path;
              cachedRoadPathRef.current = overviewPath;
              setIsRoadRoute(true);

              const leg = result.routes[0].legs?.[0];
              if (leg?.distance?.value) {
                setRoadDistanceKm(Math.round((leg.distance.value / 1000) * 10) / 10);
              }
              if (leg?.duration?.value) {
                setRoadDurationMins(Math.max(1, Math.round(leg.duration.value / 60)));
              }

              renderPolyline(overviewPath, true);
            } else {
              setIsRoadRoute(false);
              renderPolyline([riderPos, custPos], false);
            }
          }
        );
      } else if (cachedRoadPathRef.current) {
        renderPolyline(cachedRoadPathRef.current, true);
      } else {
        renderPolyline([riderPos, custPos], false);
      }

      // Auto-fit camera bounds to include rider and customer
      const bounds = new google.maps.LatLngBounds();
      bounds.extend(custPos);
      bounds.extend(riderPos);
      const padding = isModal
        ? { top: 100, bottom: 210, left: 60, right: 60 }
        : { top: 85, bottom: 85, left: 50, right: 50 };
      mapInstance.fitBounds(bounds, padding);
    } else {
      if (overlaysRef.current.routePolyline) {
        try { overlaysRef.current.routePolyline.setMap(null); } catch (e) {}
        overlaysRef.current.routePolyline = null;
      }
      if (riderCoords) {
        mapInstance.panTo(new google.maps.LatLng(riderCoords.lat, riderCoords.lng));
      } else if (customerCoords) {
        mapInstance.setCenter(new google.maps.LatLng(customerCoords.lat, customerCoords.lng));
      } else {
        mapInstance.setCenter(defaultCenter);
      }
    }
  }, [customerCoords, hasValidCustomerCoords, riderCoords, resolvedHeading]);

  const syncLeafletMap = useCallback((mapInstance, overlaysRef, isModal = false) => {
    if (!mapInstance || typeof window === 'undefined' || !window.L) return;

    const L = window.L;
    const defaultCenter = [customerCoords?.lat || 16.5167, customerCoords?.lng || 75.1167];

    // Customer Marker
    if (hasValidCustomerCoords && customerCoords) {
      const custIcon = L.divIcon({
        className: 'custom-leaflet-cust-pin',
        html: getCustomerHtml(isModal),
        iconSize: [30, 42],
        iconAnchor: [15, 42],
      });
      if (!overlaysRef.current.custOverlay) {
        overlaysRef.current.custOverlay = L.marker([customerCoords.lat, customerCoords.lng], { icon: custIcon }).addTo(mapInstance);
      } else {
        overlaysRef.current.custOverlay.setLatLng([customerCoords.lat, customerCoords.lng]);
      }
    } else if (overlaysRef.current.custOverlay) {
      try { overlaysRef.current.custOverlay.remove(); } catch (e) {}
      overlaysRef.current.custOverlay = null;
    }

    // Rider Marker
    if (riderCoords) {
      const riderWidth = isModal ? 80 : 68;
      const riderHeight = isModal ? 74 : 63;
      const totalHeight = riderHeight + 18;
      const riderIcon = L.divIcon({
        className: 'custom-leaflet-rider-pin',
        html: getRiderHtml(resolvedHeading, isModal),
        iconSize: [riderWidth, totalHeight],
        iconAnchor: [Math.round(riderWidth / 2), Math.round(totalHeight * 0.90)],
      });
      if (!overlaysRef.current.riderOverlay) {
        overlaysRef.current.riderOverlay = L.marker([riderCoords.lat, riderCoords.lng], { icon: riderIcon }).addTo(mapInstance);
      } else {
        overlaysRef.current.riderOverlay.setLatLng([riderCoords.lat, riderCoords.lng]);
        overlaysRef.current.riderOverlay.setIcon(riderIcon);
      }
    } else if (overlaysRef.current.riderOverlay) {
      try { overlaysRef.current.riderOverlay.remove(); } catch (e) {}
      overlaysRef.current.riderOverlay = null;
    }

    // Polyline & Bounds
    if (hasValidCustomerCoords && customerCoords && riderCoords) {
      const latlngs = [
        [riderCoords.lat, riderCoords.lng],
        [customerCoords.lat, customerCoords.lng],
      ];
      if (!overlaysRef.current.routePolyline) {
        overlaysRef.current.routePolyline = L.polyline(latlngs, {
          color: '#2563EB',
          weight: isModal ? 5 : 4,
          opacity: 0.85,
        }).addTo(mapInstance);
      } else {
        overlaysRef.current.routePolyline.setLatLngs(latlngs);
      }

      mapInstance.fitBounds(latlngs, {
        paddingTopLeft: isModal ? [60, 100] : [50, 85],
        paddingBottomRight: isModal ? [60, 210] : [50, 85],
      });
    } else {
      if (overlaysRef.current.routePolyline) {
        try { overlaysRef.current.routePolyline.remove(); } catch (e) {}
        overlaysRef.current.routePolyline = null;
      }
      if (riderCoords) {
        mapInstance.setView([riderCoords.lat, riderCoords.lng], 15);
      } else if (customerCoords) {
        mapInstance.setView([customerCoords.lat, customerCoords.lng], 15);
      } else {
        mapInstance.setView(defaultCenter, 14);
      }
    }
  }, [customerCoords, hasValidCustomerCoords, riderCoords, resolvedHeading]);

  // Web Map Initializer (Google Maps primary with Leaflet OSM fallback)
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (webApiKey) {
        const fallbackTimer = setTimeout(() => {
          if (!window.google?.maps) {
            console.warn('[LiveTrackingMap] Google Maps load timeout; activating Leaflet OpenStreetMap fallback');
            loadLeafletScript(() => setWebMapEngine('leaflet'));
          }
        }, 2500);

        if (typeof window !== 'undefined') {
          window.gm_authFailure = () => {
            console.warn('[LiveTrackingMap] Google Maps auth failure; falling back to Leaflet OSM');
            clearTimeout(fallbackTimer);
            loadLeafletScript(() => setWebMapEngine('leaflet'));
          };
        }

        loadGoogleMapsScript(
          webApiKey,
          () => {
            clearTimeout(fallbackTimer);
            setWebMapEngine('google');
          },
          () => {
            clearTimeout(fallbackTimer);
            loadLeafletScript(() => setWebMapEngine('leaflet'));
          }
        );
      } else {
        loadLeafletScript(() => setWebMapEngine('leaflet'));
      }
    }
  }, [webApiKey]);

  // Initialize Compact Web Map
  useEffect(() => {
    if (Platform.OS !== 'web' || webMapEngine === 'none') return;

    if (webMapEngine === 'google' && compactContainerRef.current && !compactMapRef.current && window.google?.maps) {
      try {
        const center = (hasValidCustomerCoords && customerCoords) || riderCoords || { lat: 16.5167, lng: 75.1167 };
        const map = new window.google.maps.Map(compactContainerRef.current, {
          center,
          zoom: 15,
          disableDefaultUI: true,
          gestureHandling: 'none',
        });
        compactMapRef.current = map;
        syncGoogleMap(map, compactOverlaysRef, false);
      } catch (e) {
        console.warn('[LiveTrackingMap] Google Maps compact init notice:', e?.message);
      }
    } else if (webMapEngine === 'leaflet' && compactContainerRef.current && !compactMapRef.current && window.L) {
      try {
        const center = (hasValidCustomerCoords && customerCoords) || riderCoords || { lat: 16.5167, lng: 75.1167 };
        const map = window.L.map(compactContainerRef.current, {
          center: [center.lat, center.lng],
          zoom: 15,
          zoomControl: false,
          attributionControl: false,
          dragging: false,
          touchZoom: false,
          scrollWheelZoom: false,
        });
        window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
        }).addTo(map);
        compactMapRef.current = map;
        syncLeafletMap(map, compactOverlaysRef, false);

        setTimeout(() => {
          try { map.invalidateSize(); } catch (e) {}
        }, 200);
      } catch (e) {
        console.warn('[LiveTrackingMap] Leaflet compact init notice:', e?.message);
      }
    }
  }, [webMapEngine, customerCoords, hasValidCustomerCoords, riderCoords, syncGoogleMap, syncLeafletMap]);

  // Manage Expanded Web Map Lifecycle (Initialize on Expand, Clean up on Collapse, Re-sync on repeat)
  useEffect(() => {
    if (Platform.OS !== 'web' || webMapEngine === 'none') return;

    if (!isExpanded) {
      // Clean up expanded map overlays and instance when collapsed
      if (expandedOverlaysRef.current) {
        try {
          if (expandedOverlaysRef.current.custOverlay) {
            if (typeof expandedOverlaysRef.current.custOverlay.setMap === 'function') {
              expandedOverlaysRef.current.custOverlay.setMap(null);
            } else if (typeof expandedOverlaysRef.current.custOverlay.remove === 'function') {
              expandedOverlaysRef.current.custOverlay.remove();
            }
          }
          if (expandedOverlaysRef.current.riderOverlay) {
            if (typeof expandedOverlaysRef.current.riderOverlay.setMap === 'function') {
              expandedOverlaysRef.current.riderOverlay.setMap(null);
            } else if (typeof expandedOverlaysRef.current.riderOverlay.remove === 'function') {
              expandedOverlaysRef.current.riderOverlay.remove();
            }
          }
          if (expandedOverlaysRef.current.routePolyline) {
            if (typeof expandedOverlaysRef.current.routePolyline.setMap === 'function') {
              expandedOverlaysRef.current.routePolyline.setMap(null);
            } else if (typeof expandedOverlaysRef.current.routePolyline.remove === 'function') {
              expandedOverlaysRef.current.routePolyline.remove();
            }
          }
        } catch (e) {}
        expandedOverlaysRef.current = { custOverlay: null, riderOverlay: null, routePolyline: null };
      }

      if (expandedMapRef.current) {
        try {
          if (typeof expandedMapRef.current.remove === 'function') {
            expandedMapRef.current.remove();
          }
        } catch (e) {}
        expandedMapRef.current = null;
      }

      // Re-trigger compact map resize and sync so returning to compact mode restores correct layout
      const compactTimer = setTimeout(() => {
        if (compactMapRef.current) {
          if (webMapEngine === 'google' && window.google?.maps) {
            try {
              window.google.maps.event?.trigger(compactMapRef.current, 'resize');
              syncGoogleMap(compactMapRef.current, compactOverlaysRef, false);
            } catch (e) {}
          } else if (webMapEngine === 'leaflet') {
            try {
              compactMapRef.current.invalidateSize();
              syncLeafletMap(compactMapRef.current, compactOverlaysRef, false);
            } catch (e) {}
          }
        }
      }, 100);

      return () => clearTimeout(compactTimer);
    }

    // When isExpanded is TRUE: wait for container layout before initializing map
    let isCancelled = false;
    let retryCount = 0;

    const initExpandedMap = () => {
      if (isCancelled) return;
      const container = expandedContainerRef.current;
      if (!container || !container.clientWidth || !container.clientHeight) {
        if (retryCount < 10) {
          retryCount++;
          setTimeout(initExpandedMap, 50);
        }
        return;
      }

      if (webMapEngine === 'google' && window.google?.maps && !expandedMapRef.current) {
        try {
          const center = (hasValidCustomerCoords && customerCoords) || riderCoords || { lat: 16.5167, lng: 75.1167 };
          const map = new window.google.maps.Map(container, {
            center,
            zoom: 15,
            disableDefaultUI: false,
            zoomControl: true,
            gestureHandling: 'greedy',
          });
          expandedMapRef.current = map;
          syncGoogleMap(map, expandedOverlaysRef, true);

          // Trigger resize after layout finishes settling
          setTimeout(() => {
            if (!isCancelled && expandedMapRef.current === map) {
              try {
                window.google.maps.event?.trigger(map, 'resize');
                syncGoogleMap(map, expandedOverlaysRef, true);
              } catch (e) {}
            }
          }, 120);
        } catch (e) {
          console.warn('[LiveTrackingMap] Google Maps expanded init notice:', e?.message);
        }
      } else if (webMapEngine === 'leaflet' && window.L && !expandedMapRef.current) {
        try {
          const center = (hasValidCustomerCoords && customerCoords) || riderCoords || { lat: 16.5167, lng: 75.1167 };
          const map = window.L.map(container, {
            center: [center.lat, center.lng],
            zoom: 15,
            zoomControl: true,
            attributionControl: false,
          });
          window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
          }).addTo(map);
          expandedMapRef.current = map;
          syncLeafletMap(map, expandedOverlaysRef, true);

          setTimeout(() => {
            if (!isCancelled && expandedMapRef.current === map) {
              try {
                map.invalidateSize();
                syncLeafletMap(map, expandedOverlaysRef, true);
              } catch (e) {}
            }
          }, 120);
        } catch (e) {
          console.warn('[LiveTrackingMap] Leaflet expanded init notice:', e?.message);
        }
      }
    };

    const initialTimer = setTimeout(initExpandedMap, 80);
    return () => {
      isCancelled = true;
      clearTimeout(initialTimer);
    };
  }, [isExpanded, webMapEngine, customerCoords, hasValidCustomerCoords, riderCoords, syncGoogleMap, syncLeafletMap]);

  // Sync Live GPS telemetry changes to active Web maps
  useEffect(() => {
    if (Platform.OS === 'web') {
      if (webMapEngine === 'google') {
        if (compactMapRef.current) syncGoogleMap(compactMapRef.current, compactOverlaysRef, false);
        if (isExpanded && expandedMapRef.current) syncGoogleMap(expandedMapRef.current, expandedOverlaysRef, true);
      } else if (webMapEngine === 'leaflet') {
        if (compactMapRef.current) syncLeafletMap(compactMapRef.current, compactOverlaysRef, false);
        if (isExpanded && expandedMapRef.current) syncLeafletMap(expandedMapRef.current, expandedOverlaysRef, true);
      }
    }
  }, [customerCoords, hasValidCustomerCoords, riderCoords, resolvedHeading, webMapEngine, isExpanded, syncGoogleMap, syncLeafletMap]);

  // ─── 2. NATIVE MAP AUTO-CAMERA FIT ─────────────────────────────────────
  useEffect(() => {
    if (Platform.OS !== 'web') {
      const fitNativeCamera = (mapInstance, isModal = false) => {
        if (!mapInstance) return;
        try {
          if (riderCoords && hasValidCustomerCoords && customerCoords) {
            mapInstance.fitToCoordinates(
              [
                { latitude: riderCoords.lat, longitude: riderCoords.lng },
                { latitude: customerCoords.lat, longitude: customerCoords.lng },
              ],
              {
                edgePadding: {
                  top: isModal ? 100 : 85,
                  right: isModal ? 60 : 50,
                  bottom: isModal ? 210 : 85,
                  left: isModal ? 60 : 50,
                },
                animated: true,
              }
            );
          } else if (riderCoords) {
            mapInstance.animateCamera?.(
              { center: { latitude: riderCoords.lat, longitude: riderCoords.lng }, zoom: 15 },
              { duration: 600 }
            );
          } else if (customerCoords) {
            mapInstance.animateCamera?.(
              { center: { latitude: customerCoords.lat, longitude: customerCoords.lng }, zoom: 15 },
              { duration: 600 }
            );
          }
        } catch (err) {
          console.warn('[LiveTrackingMap] Native camera fit notice:', err?.message);
        }
      };

      if (nativeCompactMapRef.current) fitNativeCamera(nativeCompactMapRef.current, false);
      if (isExpanded && nativeExpandedMapRef.current) fitNativeCamera(nativeExpandedMapRef.current, true);
    }
  }, [riderCoords, customerCoords, hasValidCustomerCoords, isExpanded]);

  const handleCallRider = () => {
    if (order?.riderPhone) {
      Linking.openURL(`tel:${order.riderPhone}`);
    }
  };

  const initialRegion = useMemo(() => {
    const centerLat = riderCoords?.lat || customerCoords?.lat || 16.5167;
    const centerLng = riderCoords?.lng || customerCoords?.lng || 75.1167;
    return {
      latitude: centerLat,
      longitude: centerLng,
      latitudeDelta: 0.02,
      longitudeDelta: 0.02,
    };
  }, [riderCoords, customerCoords]);

  return (
    <>
      {/* ─── 1. COMPACT MAP CARD (DEFAULT STATE) ─────────────────────────── */}
      <TouchableOpacity
        activeOpacity={0.9}
        onPress={() => setIsExpanded(true)}
        style={[styles.compactCard, { height }, Shadow.md]}
        id="compact-map-card"
      >
        {Platform.OS === 'web' ? (
          <div
            ref={compactContainerRef}
            id="compact-live-tracking-canvas"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              width: '100%',
              height: '100%',
              backgroundColor: '#E8EEF5',
              zIndex: 1,
              pointerEvents: 'none',
            }}
          />
        ) : MapView ? (
          <MapView
            ref={nativeCompactMapRef}
            style={StyleSheet.absoluteFillObject}
            provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : PROVIDER_DEFAULT}
            initialRegion={initialRegion}
            showsUserLocation={false}
            showsCompass={false}
            scrollEnabled={false}
            zoomEnabled={false}
            pitchEnabled={false}
            rotateEnabled={false}
          >
            {/* Customer Delivery Pin */}
            {hasValidCustomerCoords && customerCoords && (
              <Marker
                coordinate={{ latitude: customerCoords.lat, longitude: customerCoords.lng }}
                title="Delivery Location"
                anchor={{ x: 0.5, y: 1.0 }}
              >
                <View style={styles.nativeCustPinContainer}>
                  <View style={styles.nativeCustPinBadge}>
                    <Ionicons name="location-sharp" size={18} color="#FFFFFF" />
                  </View>
                  <View style={styles.nativeCustPill}>
                    <Text style={styles.nativeCustPillText}>Delivery</Text>
                  </View>
                </View>
              </Marker>
            )}

            {/* Live Rider Marker with Custom Scooter Image */}
            {riderCoords && (
              <Marker
                coordinate={{ latitude: riderCoords.lat, longitude: riderCoords.lng }}
                title={order?.riderName || 'Express Rider'}
                anchor={{ x: 0.5, y: 0.90 }}
              >
                <View style={styles.nativeRiderContainer}>
                  <Image
                    source={require('../../assets/green-scooter-rider.png')}
                    style={[
                      styles.nativeRiderImage,
                      {
                        width: 68,
                        height: 63,
                        transform: [{ scaleX: (resolvedHeading > 180 && resolvedHeading < 360) ? -1 : 1 }],
                      },
                    ]}
                    resizeMode="contain"
                  />
                </View>
              </Marker>
            )}

            {/* Route Polyline (Solid Visible Route) */}
            {riderCoords && hasValidCustomerCoords && customerCoords && Polyline && (
              <Polyline
                coordinates={[
                  { latitude: riderCoords.lat, longitude: riderCoords.lng },
                  { latitude: customerCoords.lat, longitude: customerCoords.lng },
                ]}
                strokeColor="#2563EB"
                strokeWidth={4}
              />
            )}
          </MapView>
        ) : (
          <View style={styles.nativeFallback}>
            <Ionicons name="map" size={44} color={Colors.primary} />
            <Text style={styles.nativeFallbackText}>Live Map Telemetry Stream</Text>
          </View>
        )}

        {/* Top Floating Status Badge & Expand Hint */}
        <View style={styles.topBadgeOverlay}>
          <View style={[styles.statusBadge, { backgroundColor: stateBadgeBg, borderColor: stateBadgeColor + '40' }]}>
            <View style={[styles.pulseDot, { backgroundColor: stateBadgeColor }]} />
            <Text style={[styles.statusBadgeText, { color: stateBadgeColor }]}>
              {stateBadgeText}
            </Text>
          </View>

          <View style={styles.expandPill}>
            <Ionicons name="expand-outline" size={14} color="#FFFFFF" />
            <Text style={styles.expandPillText}>Tap to Expand</Text>
          </View>
        </View>

        {/* Bottom Distance HUD Bar */}
        <View style={styles.bottomHudOverlay}>
          <View style={styles.hudGlass}>
            <View style={styles.hudLeft}>
              <View style={styles.hudIconCircle}>
                <Ionicons name={hasRiderCoords ? 'bicycle' : 'location'} size={18} color="#FFFFFF" />
              </View>
              <View>
                <Text style={styles.hudDistanceLabel}>
                  {isDelivered ? 'Delivery Complete' : 'Distance to Delivery'}
                </Text>
                <Text style={styles.hudDistanceValue}>
                  {displayDistance}
                </Text>
              </View>
            </View>

            <View style={styles.hudDivider} />

            <View style={styles.hudRight}>
              <Text style={styles.hudSpeedText}>
                {hasRiderCoords && riderSpeed > 0 ? `Speed: ${(riderSpeed * 3.6).toFixed(0)} km/h` : (hasRiderCoords ? 'Rider Stopped' : 'Searching GPS')}
              </Text>
              <Text style={styles.hudAccuracyText}>
                {hasRiderCoords ? `GPS: ±${Math.round(riderAccuracy || 10)}m` : 'Realtime Stream'}
              </Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>

      {/* ─── 2. EXPANDED IMMERSIVE MAP VIEW (MODAL / OVERLAY) ─────────────── */}
      <Modal
        visible={isExpanded}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setIsExpanded(false)}
      >
        <View style={styles.expandedContainer}>
          {/* Fullscreen Map Canvas */}
          {Platform.OS === 'web' ? (
            <div
              ref={expandedContainerRef}
              id="expanded-live-tracking-canvas"
              style={{
                position: 'absolute',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                width: '100%',
                height: '100%',
                backgroundColor: '#E8EEF5',
                zIndex: 1,
              }}
            />
          ) : MapView ? (
            <MapView
              ref={nativeExpandedMapRef}
              style={StyleSheet.absoluteFillObject}
              provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : PROVIDER_DEFAULT}
              initialRegion={initialRegion}
              showsUserLocation={false}
              showsCompass={true}
              showsScale={true}
              scrollEnabled={true}
              zoomEnabled={true}
              pitchEnabled={true}
              rotateEnabled={true}
            >
              {/* Customer Delivery Pin */}
              {hasValidCustomerCoords && customerCoords && (
                <Marker
                  coordinate={{ latitude: customerCoords.lat, longitude: customerCoords.lng }}
                  title="Delivery Location"
                  anchor={{ x: 0.5, y: 1.0 }}
                >
                  <View style={styles.nativeCustPinContainer}>
                    <View style={[styles.nativeCustPinBadge, { width: 38, height: 38, borderRadius: 19 }]}>
                      <Ionicons name="location-sharp" size={22} color="#FFFFFF" />
                    </View>
                    <View style={styles.nativeCustPill}>
                      <Text style={styles.nativeCustPillText}>Delivery Location</Text>
                    </View>
                  </View>
                </Marker>
              )}

              {/* Live Rider Marker */}
              {riderCoords && (
                <Marker
                  coordinate={{ latitude: riderCoords.lat, longitude: riderCoords.lng }}
                  title={order?.riderName || 'Express Rider'}
                  anchor={{ x: 0.5, y: 0.90 }}
                >
                  <View style={styles.nativeRiderContainer}>
                    <Image
                      source={require('../../assets/green-scooter-rider.png')}
                      style={[
                        styles.nativeRiderImage,
                        {
                          width: 80,
                          height: 74,
                          transform: [{ scaleX: (resolvedHeading > 180 && resolvedHeading < 360) ? -1 : 1 }],
                        },
                      ]}
                      resizeMode="contain"
                    />
                  </View>
                </Marker>
              )}

              {/* Route Polyline (Solid Visible Route) */}
              {riderCoords && hasValidCustomerCoords && customerCoords && Polyline && (
                <Polyline
                  coordinates={[
                    { latitude: riderCoords.lat, longitude: riderCoords.lng },
                    { latitude: customerCoords.lat, longitude: customerCoords.lng },
                  ]}
                  strokeColor="#2563EB"
                  strokeWidth={5}
                />
              )}
            </MapView>
          ) : (
            <View style={styles.fullscreenNativeFallback}>
              <Ionicons name="map" size={64} color={Colors.primary} />
              <Text style={styles.nativeFallbackText}>Live Map Telemetry Stream</Text>
            </View>
          )}

          {/* Floating Top Navigation Header */}
          <View style={styles.expandedHeader}>
            <TouchableOpacity
              onPress={() => setIsExpanded(false)}
              style={styles.closeBtn}
              activeOpacity={0.8}
              id="collapse-map-btn"
            >
              <Ionicons name="arrow-back" size={20} color={Colors.text} />
              <Text style={styles.closeBtnText}>Close Map</Text>
            </TouchableOpacity>

            <View style={[styles.expandedLivePill, { backgroundColor: stateBadgeBg }]}>
              <View style={[styles.pulseDot, { backgroundColor: stateBadgeColor }]} />
              <Text style={[styles.expandedLivePillText, { color: stateBadgeColor }]}>
                {stateBadgeText}
              </Text>
            </View>
          </View>

          {/* Floating Bottom Delivery Card */}
          <View style={styles.expandedBottomCard}>
            {/* Status Tag & Route Mode */}
            <View style={styles.expandedTagRow}>
              <View style={[styles.stepTagPill, { backgroundColor: '#DCFCE7' }]}>
                <Ionicons name="bicycle" size={14} color="#15803D" />
                <Text style={styles.stepTagText}>
                  {isDelivered ? 'Order Delivered' : isOutForDelivery ? 'Out for Delivery' : 'Rider is on the way'}
                </Text>
              </View>

              <View style={styles.expandedMetaTagsWrap}>
                {isRoadRoute ? (
                  <View style={styles.routeTypePill}>
                    <Ionicons name="navigate-circle" size={13} color="#2563EB" />
                    <Text style={styles.routeTypeText}>Road Route</Text>
                  </View>
                ) : hasValidCustomerCoords ? (
                  <View style={[styles.routeTypePill, { backgroundColor: '#F1F5F9' }]}>
                    <Ionicons name="git-commit-outline" size={13} color="#64748B" />
                    <Text style={[styles.routeTypeText, { color: '#64748B' }]}>Direct Line</Text>
                  </View>
                ) : (
                  <View style={[styles.routeTypePill, { backgroundColor: '#FEF3C7' }]}>
                    <Ionicons name="alert-circle-outline" size={13} color="#D97706" />
                    <Text style={[styles.routeTypeText, { color: '#D97706' }]}>Location Pending</Text>
                  </View>
                )}
                <Text style={styles.expandedEtaTag}>
                  {isDelivered ? 'Delivered' : `Estimated Arrival: ~${etaMins} mins`}
                </Text>
              </View>
            </View>

            {/* Title & Description */}
            <Text style={styles.expandedMainTitle}>
              {isDelivered
                ? 'Your order has been delivered!'
                : `Rider ${order?.riderName || 'Suresh Kumar'} is on the way`}
            </Text>
            <Text style={styles.expandedSubTitle}>
              {isDelivered
                ? 'Thank you for choosing NammaMayur. Enjoy your meal!'
                : hasValidCustomerCoords
                ? 'Delivering safely to your selected address.'
                : 'Delivery destination location is being confirmed.'}
            </Text>

            {/* Metrics Glass Row */}
            <View style={styles.expandedMetricsRow}>
              <View style={styles.metricBox}>
                <Ionicons name="time-outline" size={18} color={Colors.primary} />
                <Text style={styles.metricLabel}>ETA</Text>
                <Text style={styles.metricValue}>
                  {isDelivered ? 'Done' : `${etaMins} mins`}
                </Text>
              </View>

              <View style={styles.metricDivider} />

              <View style={styles.metricBox}>
                <Ionicons name="navigate-outline" size={18} color="#2563EB" />
                <Text style={styles.metricLabel}>DISTANCE</Text>
                <Text style={styles.metricValue}>
                  {displayDistance}
                </Text>
              </View>

              <View style={styles.metricDivider} />

              <View style={styles.metricBox}>
                <Ionicons name="speedometer-outline" size={18} color="#D97706" />
                <Text style={styles.metricLabel}>SPEED</Text>
                <Text style={styles.metricValue}>
                  {hasRiderCoords && riderSpeed > 0 ? `${(riderSpeed * 3.6).toFixed(0)} km/h` : (hasRiderCoords ? 'Stopped' : 'Live')}
                </Text>
              </View>
            </View>

            {/* Rider Contact & Action Bar */}
            <View style={styles.riderActionBar}>
              <View style={styles.riderProfileInfo}>
                <View style={styles.riderAvatar}>
                  <Ionicons name="person" size={20} color="#FFFFFF" />
                </View>
                <View>
                  <Text style={styles.riderNameText}>{order?.riderName || 'Suresh Kumar'}</Text>
                  <Text style={styles.riderRoleText}>Verified Express Rider</Text>
                </View>
              </View>

              {order?.riderPhone ? (
                <TouchableOpacity
                  onPress={handleCallRider}
                  style={styles.callRiderBtn}
                  activeOpacity={0.8}
                  id="call-rider-btn"
                >
                  <Ionicons name="call" size={16} color="#FFFFFF" />
                  <Text style={styles.callRiderBtnText}>Call Rider</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => setIsExpanded(false)}
                  style={styles.returnBtn}
                  activeOpacity={0.8}
                  id="return-details-btn"
                >
                  <Text style={styles.returnBtnText}>Order Details</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  // Compact Map Styles
  compactCard: {
    marginHorizontal: Spacing.base,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    backgroundColor: '#E8EEF5',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(21,128,61,0.15)',
  },
  nativeFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
  },
  nativeFallbackText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.primary,
    marginTop: Spacing.sm,
  },
  topBadgeOverlay: {
    position: 'absolute',
    top: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 10,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    ...Shadow.sm,
  },
  pulseDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    letterSpacing: 0.6,
  },
  expandPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(21, 128, 61, 0.9)',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    ...Shadow.sm,
  },
  expandPillText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: '#FFFFFF',
  },
  bottomHudOverlay: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    zIndex: 10,
  },
  hudGlass: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    borderRadius: BorderRadius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderWidth: 1,
    borderColor: 'rgba(21,128,61,0.2)',
    ...Shadow.md,
  },
  hudLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  hudIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hudDistanceLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 9,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  hudDistanceValue: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.primaryDark,
  },
  hudDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(0,0,0,0.1)',
    marginHorizontal: Spacing.sm,
  },
  hudRight: {
    alignItems: 'flex-end',
  },
  hudSpeedText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.text,
  },
  hudAccuracyText: {
    fontFamily: FontFamily.regular,
    fontSize: 9,
    color: Colors.textSecondary,
    marginTop: 1,
  },

  // Native Custom Markers
  nativeCustPinContainer: {
    alignItems: 'center',
  },
  nativeCustPinBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#15803D',
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.md,
  },
  nativeCustPill: {
    backgroundColor: '#15803D',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginTop: 2,
  },
  nativeCustPillText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontFamily: FontFamily.bold,
  },
  nativeRiderContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  nativeRiderImage: {
    objectFit: 'contain',
  },

  // Expanded View Styles
  expandedContainer: {
    flex: 1,
    backgroundColor: '#E8EEF5',
    position: 'relative',
  },
  fullscreenNativeFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
  },
  expandedHeader: {
    position: 'absolute',
    top: Platform.OS === 'web' ? 16 : 48,
    left: 16,
    right: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    zIndex: 20,
  },
  closeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.08)',
    ...Shadow.md,
  },
  closeBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.text,
  },
  expandedLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(21,128,61,0.2)',
    ...Shadow.md,
  },
  expandedLivePillText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    letterSpacing: 0.5,
  },
  expandedBottomCard: {
    position: 'absolute',
    bottom: 20,
    left: 16,
    right: 16,
    maxWidth: 580,
    alignSelf: 'center',
    marginHorizontal: Platform.OS === 'web' ? 'auto' : undefined,
    backgroundColor: 'rgba(255, 255, 255, 0.97)',
    borderRadius: BorderRadius.xxl,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: 'rgba(21,128,61,0.2)',
    ...Shadow.lg,
    zIndex: 20,
  },
  expandedTagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.xs,
  },
  expandedMetaTagsWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  routeTypePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  routeTypeText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: '#2563EB',
  },
  stepTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  stepTagText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#15803D',
  },
  expandedEtaTag: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },
  expandedMainTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    color: Colors.text,
    marginTop: 2,
  },
  expandedSubTitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    marginTop: 2,
    marginBottom: Spacing.md,
  },
  expandedMetricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.md,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: Spacing.md,
  },
  metricBox: {
    flex: 1,
    alignItems: 'center',
  },
  metricLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 9,
    color: Colors.textSecondary,
    letterSpacing: 0.5,
    marginTop: 2,
  },
  metricValue: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.text,
    marginTop: 1,
  },
  metricDivider: {
    width: 1,
    height: 28,
    backgroundColor: '#CBD5E1',
  },
  riderActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  riderProfileInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  riderAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  riderNameText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.text,
  },
  riderRoleText: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: Colors.textSecondary,
  },
  callRiderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#15803D',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    ...Shadow.sm,
  },
  callRiderBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#FFFFFF',
  },
  returnBtn: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    backgroundColor: '#F1F5F9',
  },
  returnBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.text,
  },
});
