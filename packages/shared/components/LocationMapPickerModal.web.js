import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Animated,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../theme';
import { getCurrentDeviceLocation } from '../services/deviceLocationService';
import { reverseGeocodeCoords, forwardGeocodeAddress } from '../services/geocodingService';
import { isValidCoordinate, normalizeCoordinates } from '../services/firestoreSanitizer';

// Safe font family resolver
const safeFont = (weight = 'regular') => {
  if (FontFamily && typeof FontFamily === 'object' && FontFamily[weight]) {
    return FontFamily[weight];
  }
  return 'System';
};

// Default center: Rabkavi Banhatti Town Center
const DEFAULT_CENTER_LAT = 16.3465;
const DEFAULT_CENTER_LNG = 75.1234;

// Web Google Maps API Key resolver
export const resolveWebGoogleMapsApiKey = () => {
  return (
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY ||
    process.env.EXPO_PUBLIC_GOOGLE_MAPS_API_KEY ||
    process.env.MAPS_API_KEY ||
    (typeof window !== 'undefined' ? window.__EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY : '') ||
    ''
  );
};

// Asynchronous Google Maps JavaScript API script loader for Web (Top-Level Document Only)
let isScriptLoading = false;
const scriptLoadCallbacks = [];

export const loadGoogleMapsScript = (apiKey, callback, onError) => {
  if (typeof window === 'undefined') return;

  if (window.google && window.google.maps) {
    if (typeof callback === 'function') callback();
    return;
  }

  if (callback) {
    scriptLoadCallbacks.push(callback);
  }

  if (isScriptLoading) return;

  const existingScript = document.getElementById('google-maps-web-sdk-script');
  if (existingScript) {
    existingScript.addEventListener('load', () => {
      while (scriptLoadCallbacks.length > 0) {
        const cb = scriptLoadCallbacks.shift();
        try {
          cb();
        } catch (e) {}
      }
    });
    return;
  }

  if (!apiKey) {
    console.warn('[LocationMapPickerModal] Web Google Maps API key is missing or not configured');
    if (typeof onError === 'function') {
      onError('Google Maps API key is missing.');
    }
    return;
  }

  isScriptLoading = true;
  const script = document.createElement('script');
  script.id = 'google-maps-web-sdk-script';
  script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places,geometry`;
  script.async = true;
  script.defer = true;

  script.onload = () => {
    isScriptLoading = false;
    while (scriptLoadCallbacks.length > 0) {
      const cb = scriptLoadCallbacks.shift();
      try {
        cb();
      } catch (e) {}
    }
  };

  script.onerror = () => {
    isScriptLoading = false;
    console.error('[LocationMapPickerModal] Failed to load Google Maps JavaScript API script');
    if (typeof onError === 'function') {
      onError('Failed to load Google Maps JavaScript API.');
    }
  };

  document.head.appendChild(script);
};

export default function LocationMapPickerModal({
  visible = false,
  onClose,
  onSelectLocation,
  title = 'Select Location on Map',
  mode = 'address', // 'pickup' | 'drop' | 'address'
  initialCoords = null,
  initialAddress = '',
}) {
  const isPickup = mode === 'pickup';
  const markerColor = isPickup ? '#FF6B35' : mode === 'drop' ? '#DC2626' : '#10B981';

  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const initTimerRef = useRef(null);
  const isMountedRef = useRef(true);
  const debounceTimerRef = useRef(null);
  const latestReqIdRef = useRef(0);
  const locationSourceRef = useRef('manual_pin'); // 'place_search' | 'manual_pin' | 'gps'
  const selectedPlaceRef = useRef(null);
  const isProgrammaticMoveRef = useRef(false);
  const programmaticUntilRef = useRef(0);
  const isUserInteractingRef = useRef(false);
  const currentCoordsRef = useRef({ lat: DEFAULT_CENTER_LAT, lng: DEFAULT_CENTER_LNG });
  const resolvedAddressRef = useRef(initialAddress || '');
  const resolvedLocationRef = useRef(null);
  const pinBounceAnim = useRef(new Animated.Value(0)).current;

  // Determine initial coordinates
  const initialLat = useMemo(() => {
    const normalized = normalizeCoordinates(initialCoords);
    const lat = normalized?.lat ?? initialCoords?.latitude ?? initialCoords?.lat;
    return isValidCoordinate(lat, 75.0) ? Number(lat) : DEFAULT_CENTER_LAT;
  }, [visible, initialCoords]);

  const initialLng = useMemo(() => {
    const normalized = normalizeCoordinates(initialCoords);
    const lng = normalized?.lng ?? initialCoords?.longitude ?? initialCoords?.lng;
    return isValidCoordinate(16.0, lng) ? Number(lng) : DEFAULT_CENTER_LNG;
  }, [visible, initialCoords]);

  const [currentLat, setCurrentLat] = useState(initialLat);
  const [currentLng, setCurrentLng] = useState(initialLng);
  const [resolvedAddress, setResolvedAddress] = useState(initialAddress || 'Locating address...');
  const [resolvedLocation, setResolvedLocation] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isMapLoaded, setIsMapLoaded] = useState(false);
  const [mapLoadError, setMapLoadError] = useState(null);

  // Synchronize ref objects
  currentCoordsRef.current = { lat: currentLat, lng: currentLng };
  resolvedAddressRef.current = resolvedAddress;

  // Lock body scroll while modal is visible
  useEffect(() => {
    if (visible && typeof document !== 'undefined') {
      const origOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = origOverflow;
      };
    }
  }, [visible]);

  // Track component mounted state
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  // Reverse geocoding with monotonic request sequence tracking (Stale response protection)
  const lookupAddress = useCallback(async (lat, lng) => {
    if (!isMountedRef.current) return;
    const reqId = ++latestReqIdRef.current;
    setIsGeocoding(true);

    try {
      const res = await reverseGeocodeCoords(lat, lng);
      if (!isMountedRef.current || reqId !== latestReqIdRef.current) {
        return;
      }
      if (res && (res.displayAddress || res.formattedAddress)) {
        const primaryAddr = res.displayAddress || res.formattedAddress;
        setResolvedAddress(primaryAddr);
        resolvedAddressRef.current = primaryAddr;
        setResolvedLocation(res);
        resolvedLocationRef.current = res;
      } else {
        const errorMsg = 'Address details unavailable. Please try moving the pin slightly.';
        setResolvedAddress(errorMsg);
        resolvedAddressRef.current = errorMsg;
        const fallbackObj = {
          success: true,
          displayAddress: errorMsg,
          fullAddress: `Pinpoint Location (${lat.toFixed(5)}°, ${lng.toFixed(5)}°)`,
          formattedAddress: `Pinpoint Location (${lat.toFixed(5)}°, ${lng.toFixed(5)}°)`,
          streetAddress: `Location (${lat.toFixed(5)}°, ${lng.toFixed(5)}°)`,
          area: '',
          landmark: '',
          locality: '',
          city: '',
          district: '',
          state: '',
          pincode: '',
          latitude: lat,
          longitude: lng,
        };
        setResolvedLocation(fallbackObj);
        resolvedLocationRef.current = fallbackObj;
      }
    } catch (e) {
      if (!isMountedRef.current || reqId !== latestReqIdRef.current) {
        return;
      }
      const errorMsg = 'Address details unavailable. Please try moving the pin slightly.';
      setResolvedAddress(errorMsg);
      resolvedAddressRef.current = errorMsg;
      const fallbackObj = {
        success: false,
        displayAddress: errorMsg,
        fullAddress: `Location (${lat.toFixed(5)}°, ${lng.toFixed(5)}°)`,
        formattedAddress: `Location (${lat.toFixed(5)}°, ${lng.toFixed(5)}°)`,
        streetAddress: `Location (${lat.toFixed(5)}°, ${lng.toFixed(5)}°)`,
        area: '',
        landmark: '',
        locality: '',
        city: '',
        district: '',
        state: '',
        pincode: '',
        latitude: lat,
        longitude: lng,
      };
      setResolvedLocation(fallbackObj);
      resolvedLocationRef.current = fallbackObj;
    } finally {
      if (isMountedRef.current && reqId === latestReqIdRef.current) {
        setIsGeocoding(false);
      }
    }
  }, []);

  // Center or pan map to target coordinates with optional zoom
  const centerMapOn = useCallback((lat, lng, zoomLevel = null) => {
    if (!isValidCoordinate(lat, lng)) return;
    const targetLat = Number(lat);
    const targetLng = Number(lng);

    if (mapInstanceRef.current) {
      try {
        if (zoomLevel && typeof mapInstanceRef.current.setZoom === 'function') {
          mapInstanceRef.current.setZoom(zoomLevel);
        }
        mapInstanceRef.current.panTo({ lat: targetLat, lng: targetLng });
      } catch (e) {
        mapInstanceRef.current.setCenter({ lat: targetLat, lng: targetLng });
      }
    }
  }, []);

  // Direct Google Maps initialization & camera movement listener attachment
  const initDirectGoogleMap = useCallback(() => {
    if (!mapContainerRef.current || typeof window === 'undefined' || !window.google?.maps) {
      return false;
    }

    try {
      const initialCenter = {
        lat: currentCoordsRef.current.lat || initialLat,
        lng: currentCoordsRef.current.lng || initialLng,
      };

      const mapOptions = {
        center: initialCenter,
        zoom: 16,
        disableDefaultUI: true,
        zoomControl: false,
        mapTypeControl: false,
        scaleControl: false,
        streetViewControl: false,
        rotateControl: false,
        fullscreenControl: false,
        gestureHandling: 'greedy',
      };

      const map = new window.google.maps.Map(mapContainerRef.current, mapOptions);
      mapInstanceRef.current = map;
      setIsMapLoaded(true);
      setMapLoadError(null);

      // Trigger map resize after mounting to ensure sharp rendering
      setTimeout(() => {
        if (window.google?.maps?.event && mapInstanceRef.current) {
          window.google.maps.event.trigger(mapInstanceRef.current, 'resize');
        }
      }, 100);

      // 1. Drag Start Listener: Raise pin & mark user interaction
      map.addListener('dragstart', () => {
        if (!isMountedRef.current) return;
        isUserInteractingRef.current = true;
        isProgrammaticMoveRef.current = false;
        programmaticUntilRef.current = 0;
        selectedPlaceRef.current = null;
        locationSourceRef.current = 'manual_pin';
        setIsGeocoding(true);
        setResolvedAddress('Finding exact address...');
        setResolvedLocation(null);
        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current);
        }
        Animated.spring(pinBounceAnim, {
          toValue: -14,
          useNativeDriver: false,
          speed: 20,
          bounciness: 6,
        }).start();
      });

      // 2. Drag End Listener: Settle pin
      map.addListener('dragend', () => {
        if (!isMountedRef.current) return;
        Animated.spring(pinBounceAnim, {
          toValue: 0,
          useNativeDriver: false,
          speed: 16,
          bounciness: 8,
        }).start();
      });

      // 3. Center Changed Listener: track live center while panning
      map.addListener('center_changed', () => {
        if (!isMountedRef.current) return;
        if (isUserInteractingRef.current) {
          const center = map.getCenter();
          if (center) {
            const lat = center.lat();
            const lng = center.lng();
            setCurrentLat(lat);
            setCurrentLng(lng);
            currentCoordsRef.current = { lat, lng };
          }
        }
      });

      // 4. Idle Listener: Authoritative camera center synchronization
      map.addListener('idle', () => {
        if (!isMountedRef.current) return;
        const center = map.getCenter();
        if (!center) return;

        const lat = center.lat();
        const lng = center.lng();
        console.log('[MAP_PICKER] camera idle', lat, lng);

        const now = Date.now();
        const isProgrammatic = now < programmaticUntilRef.current || isProgrammaticMoveRef.current;
        if (isProgrammatic && !isUserInteractingRef.current) {
          isProgrammaticMoveRef.current = false;
          if (!resolvedLocationRef.current) {
            lookupAddress(lat, lng);
          }
          return;
        }

        isProgrammaticMoveRef.current = false;
        programmaticUntilRef.current = 0;
        selectedPlaceRef.current = null;
        locationSourceRef.current = 'manual_pin';

        setCurrentLat(lat);
        setCurrentLng(lng);
        currentCoordsRef.current = { lat, lng };

        setIsGeocoding(true);
        setResolvedAddress('Finding exact address...');

        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current);
        }
        debounceTimerRef.current = setTimeout(() => {
          if (isMountedRef.current) {
            lookupAddress(lat, lng);
          }
        }, 350);
      });

      return true;
    } catch (err) {
      console.warn('[LocationMapPickerModal] Direct map init notice:', err?.message);
      if (isMountedRef.current) {
        setMapLoadError('Error initializing Google Maps. Please try again.');
      }
      return false;
    }
  }, [initialLat, initialLng, lookupAddress, pinBounceAnim]);

  // Callback ref to capture direct map DOM container
  const setMapContainerRef = useCallback((node) => {
    mapContainerRef.current = node;
    if (node && visible && typeof window !== 'undefined' && window.google?.maps && !mapInstanceRef.current) {
      initDirectGoogleMap();
    }
  }, [visible, initDirectGoogleMap]);

  // Start map initialization with polling retry for container mounting
  const startMapInitialization = useCallback(() => {
    if (typeof window === 'undefined') return;

    const apiKey = resolveWebGoogleMapsApiKey();
    if (!apiKey) {
      setMapLoadError('Google Maps API key is not configured.');
      return;
    }

    setMapLoadError(null);

    // Global auth failure hook to catch unauthorized referrers/keys immediately
    if (typeof window !== 'undefined') {
      window.gm_authFailure = () => {
        const pageUrl = typeof window !== 'undefined' ? window.location?.href : '';
        const origin = typeof window !== 'undefined' ? window.location?.origin : '';
        console.error(
          '[LocationMapPickerModal] Google Maps authorization failed for URL:',
          pageUrl,
          origin ? `(Ensure Google Cloud API key HTTP referrer restrictions include: ${origin}/*)` : ''
        );
        if (isMountedRef.current) {
          setMapLoadError('Google Maps authorization failed for this domain.');
          setIsMapLoaded(false);
        }
      };
    }

    const tryMount = (attempts = 0) => {
      if (!isMountedRef.current) return;
      if (mapInstanceRef.current) return;

      if (mapContainerRef.current && window.google?.maps) {
        initDirectGoogleMap();
      } else if (attempts < 30) {
        initTimerRef.current = setTimeout(() => tryMount(attempts + 1), 60);
      } else {
        if (!window.google?.maps) {
          setMapLoadError('Failed to load Google Maps SDK. Please check your network connection.');
        } else if (!mapContainerRef.current) {
          setMapLoadError('Map container unavailable.');
        }
      }
    };

    loadGoogleMapsScript(
      apiKey,
      () => {
        tryMount(0);
      },
      (err) => {
        if (isMountedRef.current) {
          setMapLoadError(err || 'Failed to load Google Maps.');
        }
      }
    );
  }, [initDirectGoogleMap]);

  // Retry map loading handler
  const handleRetryMap = useCallback(() => {
    setMapLoadError(null);
    setIsMapLoaded(false);
    startMapInitialization();
  }, [startMapInitialization]);

  // Handle initialization and cleanup on modal visibility toggle
  useEffect(() => {
    if (visible) {
      setSearchQuery('');
      selectedPlaceRef.current = null;
      isUserInteractingRef.current = false;
      setIsMapLoaded(false);
      setMapLoadError(null);

      const normalized = normalizeCoordinates(initialCoords);
      const initLatVal = normalized?.lat ?? initialCoords?.latitude ?? initialCoords?.lat;
      const initLngVal = normalized?.lng ?? initialCoords?.longitude ?? initialCoords?.lng;

      let targetLat = DEFAULT_CENTER_LAT;
      let targetLng = DEFAULT_CENTER_LNG;

      if (isValidCoordinate(initLatVal, initLngVal)) {
        targetLat = Number(initLatVal);
        targetLng = Number(initLngVal);
        locationSourceRef.current = 'manual_pin';
        setCurrentLat(targetLat);
        setCurrentLng(targetLng);
        currentCoordsRef.current = { lat: targetLat, lng: targetLng };
        isProgrammaticMoveRef.current = true;
        programmaticUntilRef.current = Date.now() + 2500;

        if (initialAddress && initialAddress.trim()) {
          setResolvedAddress(initialAddress.trim());
          resolvedAddressRef.current = initialAddress.trim();
        } else {
          lookupAddress(targetLat, targetLng);
        }
      } else {
        handleGpsDetect();
      }

      startMapInitialization();
    } else {
      if (initTimerRef.current) {
        clearTimeout(initTimerRef.current);
        initTimerRef.current = null;
      }
      mapInstanceRef.current = null;
      setIsMapLoaded(false);
      setMapLoadError(null);
    }
  }, [visible, startMapInitialization, lookupAddress]);

  // GPS Auto-detection ("My GPS")
  const handleGpsDetect = async () => {
    if (!isMountedRef.current) return;
    selectedPlaceRef.current = null;
    locationSourceRef.current = 'gps';
    isUserInteractingRef.current = false;
    isProgrammaticMoveRef.current = true;
    programmaticUntilRef.current = Date.now() + 3000;
    setIsDetectingGps(true);
    setResolvedAddress('Fetching your current location...');
    resolvedAddressRef.current = 'Fetching your current location...';

    try {
      const loc = await getCurrentDeviceLocation({ highAccuracy: true, timeoutMs: 10000 });
      if (!isMountedRef.current) return;
      if (loc?.success && loc?.coords) {
        const lat = loc.coords.latitude;
        const lng = loc.coords.longitude;
        if (isValidCoordinate(lat, lng)) {
          setCurrentLat(lat);
          setCurrentLng(lng);
          currentCoordsRef.current = { lat, lng };
          isProgrammaticMoveRef.current = true;
          programmaticUntilRef.current = Date.now() + 3000;
          centerMapOn(lat, lng, 17);
          await lookupAddress(lat, lng);
        }
      } else {
        isProgrammaticMoveRef.current = true;
        programmaticUntilRef.current = Date.now() + 3000;
        centerMapOn(DEFAULT_CENTER_LAT, DEFAULT_CENTER_LNG, 16);
        await lookupAddress(DEFAULT_CENTER_LAT, DEFAULT_CENTER_LNG);
      }
    } catch (e) {
      if (isMountedRef.current) {
        isProgrammaticMoveRef.current = true;
        programmaticUntilRef.current = Date.now() + 3000;
        centerMapOn(DEFAULT_CENTER_LAT, DEFAULT_CENTER_LNG, 16);
        await lookupAddress(DEFAULT_CENTER_LAT, DEFAULT_CENTER_LNG);
      }
    } finally {
      if (isMountedRef.current) {
        setIsDetectingGps(false);
      }
    }
  };

  // Search Submit ("Find")
  const handleSearchSubmit = async () => {
    const q = searchQuery.trim();
    if (!q) return;

    setIsSearching(true);
    try {
      const res = await forwardGeocodeAddress(q);
      if (!isMountedRef.current) return;
      if (res?.success && isValidCoordinate(res.lat, res.lng)) {
        const lat = Number(res.lat);
        const lng = Number(res.lng);
        const placeName = res.placeName || res.name || q;
        const fullAddr = res.formattedAddress || `${placeName}`;

        const authoritativePlace = {
          placeName,
          placeId: res.placeId || '',
          formattedAddress: fullAddr,
          address: fullAddr,
          displayAddress: fullAddr,
          street: res.streetAddress || res.street || res.road || '',
          road: res.road || res.streetAddress || res.street || '',
          houseNumber: res.houseNumber || res.streetNumber || '',
          buildingName: res.buildingName || res.premise || '',
          area: res.area || '',
          locality: res.locality || res.area || '',
          sublocality: res.sublocality || '',
          subLocality: res.sublocality || '',
          landmark: res.landmark || placeName,
          town: res.town || res.city || res.postalTown || '',
          city: res.city || res.town || res.postalTown || '',
          district: res.district || '',
          state: res.state || '',
          postalCode: res.pincode || res.postalCode || '',
          pincode: res.pincode || res.postalCode || '',
          country: res.country || 'India',
          latitude: lat,
          longitude: lng,
          lat,
          lng,
          source: 'place_search',
          selectedLocationSource: 'place_search',
        };

        selectedPlaceRef.current = authoritativePlace;
        resolvedLocationRef.current = authoritativePlace;
        locationSourceRef.current = 'place_search';
        isUserInteractingRef.current = false;
        isProgrammaticMoveRef.current = true;
        programmaticUntilRef.current = Date.now() + 3000;

        setCurrentLat(lat);
        setCurrentLng(lng);
        currentCoordsRef.current = { lat, lng };
        setResolvedAddress(fullAddr);
        resolvedAddressRef.current = fullAddr;

        centerMapOn(res.lat, res.lng, 17);
      } else {
        lookupAddress(currentLat, currentLng);
      }
    } catch (e) {
      console.warn('[LocationMapPickerModal] Search error:', e?.message);
    } finally {
      if (isMountedRef.current) {
        setIsSearching(false);
      }
    }
  };

  // Landmark Selection Handler
  const handleSelectLandmark = useCallback((landmarkItem) => {
    if (!landmarkItem) return;
    const lat = Number(landmarkItem.latitude || landmarkItem.lat);
    const lng = Number(landmarkItem.longitude || landmarkItem.lng);
    if (isValidCoordinate(lat, lng)) {
      isUserInteractingRef.current = false;
      isProgrammaticMoveRef.current = true;
      programmaticUntilRef.current = Date.now() + 3000;
      setCurrentLat(lat);
      setCurrentLng(lng);
      currentCoordsRef.current = { lat, lng };
      centerMapOn(lat, lng, 18);
      lookupAddress(lat, lng);
    }
  }, [centerMapOn, lookupAddress]);

  // Real-time Web message listener (Supports iframe and postMessage integration)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleMessage = (e) => {
      if (!isMountedRef.current || !e) return;
      let data = e.data;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch (err) {}
      }
      if (!data || typeof data !== 'object') return;

      if (data.type === 'MAP_CENTER_CHANGED') {
        const lat = Number(data.latitude ?? data.lat);
        const lng = Number(data.longitude ?? data.lng);
        if (isValidCoordinate(lat, lng)) {
          const now = Date.now();
          const isProgrammatic = now < programmaticUntilRef.current || isProgrammaticMoveRef.current;
          if (isProgrammatic && !isUserInteractingRef.current) {
            isProgrammaticMoveRef.current = false;
            if (!resolvedLocationRef.current) {
              lookupAddress(lat, lng);
            }
            return;
          }

          isProgrammaticMoveRef.current = false;
          programmaticUntilRef.current = 0;
          selectedPlaceRef.current = null;
          locationSourceRef.current = 'manual_pin';

          setCurrentLat(lat);
          setCurrentLng(lng);
          currentCoordsRef.current = { lat, lng };
          setIsGeocoding(true);
          setResolvedAddress('Finding exact address...');

          if (debounceTimerRef.current) {
            clearTimeout(debounceTimerRef.current);
          }
          debounceTimerRef.current = setTimeout(() => {
            if (isMountedRef.current) {
              lookupAddress(lat, lng);
            }
          }, 350);
        }
      } else if (data.type === 'MAP_DRAG_START') {
        isUserInteractingRef.current = true;
        isProgrammaticMoveRef.current = false;
        programmaticUntilRef.current = 0;
        selectedPlaceRef.current = null;
        locationSourceRef.current = 'manual_pin';
        setIsGeocoding(true);
        setResolvedAddress('Finding exact address...');
        setResolvedLocation(null);
        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current);
        }
        Animated.spring(pinBounceAnim, {
          toValue: -14,
          useNativeDriver: false,
          speed: 20,
          bounciness: 6,
        }).start();
      } else if (data.type === 'MAP_DRAG_END') {
        Animated.spring(pinBounceAnim, {
          toValue: 0,
          useNativeDriver: false,
          speed: 16,
          bounciness: 8,
        }).start();
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [lookupAddress, pinBounceAnim]);

  // Final Location Confirmation ("PICK POINTER LOCATION")
  const handleConfirmLocation = async () => {
    let lat = currentLat;
    let lng = currentLng;

    if (mapInstanceRef.current) {
      try {
        const liveCenter = mapInstanceRef.current.getCenter();
        if (liveCenter) {
          lat = liveCenter.lat();
          lng = liveCenter.lng();
        }
      } catch (e) {}
    } else {
      lat = currentCoordsRef.current.lat || currentLat;
      lng = currentCoordsRef.current.lng || currentLng;
    }

    let payload = null;
    const sp = selectedPlaceRef.current;

    // Use place search result only if the map center hasn't moved from it
    if (
      locationSourceRef.current === 'place_search' &&
      sp &&
      Math.abs((sp.latitude ?? lat) - lat) < 0.0001 &&
      Math.abs((sp.longitude ?? lng) - lng) < 0.0001
    ) {
      payload = {
        latitude: sp.latitude ?? lat,
        longitude: sp.longitude ?? lng,
        lat: sp.latitude ?? lat,
        lng: sp.longitude ?? lng,
        address: sp.formattedAddress,
        formattedAddress: sp.formattedAddress,
        displayAddress: sp.formattedAddress,
        fullAddress: sp.formattedAddress,
        placeName: sp.placeName || '',
        placeId: sp.placeId || '',
        houseNumber: sp.houseNumber || '',
        buildingName: sp.buildingName || '',
        street: sp.street || '',
        road: sp.road || sp.street || '',
        streetAddress: sp.street || sp.road || '',
        area: sp.area || '',
        locality: sp.locality || '',
        subLocality: sp.sublocality || '',
        sublocality: sp.sublocality || '',
        landmark: sp.landmark || sp.placeName || '',
        town: sp.town || sp.city || '',
        city: sp.city || sp.town || '',
        district: sp.district || '',
        state: sp.state || '',
        postalCode: sp.postalCode || sp.pincode || '',
        pincode: sp.postalCode || sp.pincode || '',
        country: sp.country || 'India',
        source: 'place_search',
        selectedLocationSource: 'place_search',
      };
    } else {
      let geoRes = resolvedLocationRef.current;
      if (
        !geoRes ||
        Math.abs((geoRes.latitude ?? 0) - lat) > 0.0001 ||
        Math.abs((geoRes.longitude ?? 0) - lng) > 0.0001 ||
        !geoRes.formattedAddress ||
        isGeocoding
      ) {
        try {
          geoRes = await reverseGeocodeCoords(lat, lng);
        } catch (e) {}
      }

      const displayAddress =
        (geoRes?.displayAddress && !geoRes.displayAddress.includes('Finding exact address') && !geoRes.displayAddress.includes('unavailable'))
          ? geoRes.displayAddress
          : (geoRes?.formattedAddress || resolvedAddressRef.current || `Pinpoint Location (${lat.toFixed(5)}°, ${lng.toFixed(5)}°)`);

      const fullAddress =
        geoRes?.fullAddress ||
        geoRes?.formattedAddress ||
        displayAddress;

      const streetAddress =
        geoRes?.streetAddress ||
        geoRes?.street ||
        (displayAddress.includes(',') ? displayAddress.split(',')[0].trim() : displayAddress);

      const area = geoRes?.area || geoRes?.locality || (displayAddress.includes(',') ? displayAddress.split(',')[1]?.trim() : '');
      const landmark = geoRes?.landmark || geoRes?.placeName || geoRes?.poi || '';
      const premise = geoRes?.premise || geoRes?.buildingName || landmark || '';
      const route = geoRes?.route || geoRes?.road || '';
      const locality = geoRes?.locality || area || '';
      const city = geoRes?.city || geoRes?.town || '';
      const district = geoRes?.district || '';
      const state = geoRes?.state || '';
      const pincode = geoRes?.pincode || geoRes?.postalCode || '';

      const placeName = geoRes?.placeName || geoRes?.poi || landmark || '';
      const houseNumber = geoRes?.streetNumber || geoRes?.houseNumber || '';
      const buildingName = geoRes?.premise || geoRes?.buildingName || '';

      payload = {
        latitude: lat,
        longitude: lng,
        lat,
        lng,
        address: displayAddress,
        formattedAddress: fullAddress || displayAddress,
        displayAddress,
        fullAddress,
        placeName,
        placeId: geoRes?.placeId || '',
        houseNumber,
        buildingName,
        street: streetAddress || route || '',
        road: route || streetAddress || '',
        streetAddress,
        area,
        locality,
        subLocality: geoRes?.sublocality || '',
        sublocality: geoRes?.sublocality || '',
        landmark,
        premise,
        route,
        town: geoRes?.postalTown || city || '',
        city,
        district,
        state,
        postalCode: pincode || '',
        pincode,
        country: geoRes?.country || 'India',
        source: locationSourceRef.current === 'gps' ? 'gps' : 'manual_pin',
        selectedLocationSource: locationSourceRef.current === 'gps' ? 'gps' : 'manual_pin',
      };
    }

    if (typeof onSelectLocation === 'function') {
      onSelectLocation({
        ...payload,
      });
    }
    if (typeof onClose === 'function') onClose();
  };

  return (
    <Modal visible={visible} animationType="fade" transparent={false} onRequestClose={onClose}>
      <View style={styles.fullScreenViewport}>
        {/* Full-Screen Google Maps Canvas Frame */}
        <View style={styles.fullScreenMapFrame}>
          {/* Direct DOM Map Container */}
          <div
            ref={setMapContainerRef}
            id="google-maps-web-canvas"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              width: '100%',
              height: '100%',
              backgroundColor: '#0B0B18',
              zIndex: 1,
            }}
          />

          {/* Clean Loading / Error State Overlay (Top-Level Direct DOM, never iframe) */}
          {!isMapLoaded && (
            <View style={styles.mapLoadingOverlay}>
              {mapLoadError ? (
                <View style={styles.mapErrorCard}>
                  <Ionicons name="alert-circle" size={40} color="#EF4444" />
                  <Text style={styles.mapErrorTitle}>Unable to Load Map</Text>
                  <Text style={styles.mapErrorSub}>{mapLoadError}</Text>
                  <TouchableOpacity
                    onPress={handleRetryMap}
                    style={styles.retryBtn}
                    accessibilityRole="button"
                    accessibilityLabel="Retry loading Google Maps"
                    id="retry-load-map-btn"
                  >
                    <Ionicons name="refresh" size={16} color="#fff" />
                    <Text style={styles.retryBtnText}>Retry</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.mapLoadingCard}>
                  <ActivityIndicator size="large" color={Colors?.primary || '#FF6B35'} />
                  <Text style={styles.mapLoadingText}>Loading interactive map...</Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Fixed Center Pointer Pin Overlay (Exact Geometric Screen Center) */}
        <View pointerEvents="none" style={styles.fixedCenterPinContainer}>
          <Animated.View style={[styles.pinWrapper, { transform: [{ translateY: pinBounceAnim }] }]}>
            <View style={[styles.pinIconHead, { backgroundColor: markerColor }]}>
              <Ionicons
                name={isPickup ? 'navigate' : mode === 'drop' ? 'flag' : 'location'}
                size={20}
                color="#fff"
              />
            </View>
            <View style={[styles.pinPointerTip, { borderTopColor: markerColor }]} />
            <View style={styles.pinGroundShadow} />
          </Animated.View>
        </View>

        {/* Recenter GPS Floating FAB */}
        <TouchableOpacity
          style={styles.recenterFab}
          onPress={handleGpsDetect}
          activeOpacity={0.85}
          disabled={isDetectingGps}
          accessibilityRole="button"
          accessibilityLabel="Recenter to current GPS location"
          id="map-recenter-gps-btn"
        >
          {isDetectingGps ? (
            <ActivityIndicator size="small" color={Colors?.primary || '#FF6B35'} />
          ) : (
            <Ionicons name="locate" size={22} color={Colors?.primary || '#FF6B35'} />
          )}
        </TouchableOpacity>

        {/* Floating Top Overlay (Header + Search) */}
        <View style={styles.topFloatingOverlay}>
          {/* Header */}
          <View style={styles.modalHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
              <View style={[styles.modeIconCircle, { backgroundColor: markerColor + '30' }]}>
                <Ionicons name={isPickup ? 'navigate-outline' : 'location-outline'} size={18} color={markerColor} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle} numberOfLines={1}>
                  {title}
                </Text>
                <Text style={styles.modalSub}>Move map underneath pin to choose exact spot</Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Close map picker"
              id="map-picker-close-btn"
            >
              <Ionicons name="close" size={20} color="#fff" />
            </TouchableOpacity>
          </View>

          {/* Search Location Bar */}
          <View style={styles.searchBarContainer}>
            <View style={styles.searchInner}>
              <Ionicons name="search" size={16} color="rgba(255,255,255,0.45)" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search place, street, area, or landmark..."
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={searchQuery}
                onChangeText={setSearchQuery}
                onSubmitEditing={handleSearchSubmit}
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')} style={{ padding: 4 }}>
                  <Ionicons name="close-circle" size={15} color="rgba(255,255,255,0.5)" />
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              onPress={handleSearchSubmit}
              disabled={isSearching || !searchQuery.trim()}
              style={[styles.searchActionBtn, !searchQuery.trim() && { opacity: 0.5 }]}
            >
              {isSearching ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.searchActionText}>Find</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>

        {/* Floating Bottom Location Confirmation Overlay */}
        <View style={styles.bottomFloatingOverlay}>
          <View style={styles.addressDisplayRow}>
            <View style={[styles.bottomPinIconCircle, { backgroundColor: markerColor + '20' }]}>
              <Ionicons name="pin" size={20} color={markerColor} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.addressLabel}>
                {isPickup ? 'PICKUP ADDRESS' : mode === 'drop' ? 'DROP DESTINATION' : 'SELECTED LOCATION'}
              </Text>
              {isGeocoding ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                  <ActivityIndicator size="small" color={Colors?.primary || '#FF6B35'} />
                  <Text style={styles.geocodingText}>Finding exact address...</Text>
                  {/* Resolving address... */}
                </View>
              ) : (
                <View style={{ marginTop: 4 }}>
                  <Text style={styles.addressValue} numberOfLines={3}>
                    {resolvedLocation?.displayAddress || resolvedAddress}
                  </Text>
                </View>
              )}
              <Text style={styles.coordsValue}>
                Coordinates: {currentLat.toFixed(6)}, {currentLng.toFixed(6)}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={handleConfirmLocation}
            style={[styles.confirmBtn, { backgroundColor: markerColor }]}
            id="confirm-map-location-btn"
            activeOpacity={0.88}
            accessibilityRole="button"
            accessibilityLabel="Pick pointer location"
          >
            <Ionicons name="checkmark-circle" size={20} color="#fff" />
            <Text style={styles.confirmBtnText}>PICK POINTER LOCATION</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fullScreenViewport: {
    position: 'relative',
    width: '100%',
    height: '100%',
    flex: 1,
    backgroundColor: '#0B0B18',
    overflow: 'hidden',
  },
  fullScreenMapFrame: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: '100%',
    zIndex: 1,
    backgroundColor: '#0B0B18',
  },
  mapLoadingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#0B0B18',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    padding: 24,
  },
  mapLoadingCard: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 14,
  },
  mapLoadingText: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontFamily: safeFont('medium'),
    fontSize: 14,
  },
  mapErrorCard: {
    backgroundColor: '#16162C',
    borderRadius: BorderRadius?.lg || 16,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    maxWidth: 360,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    gap: 10,
  },
  mapErrorTitle: {
    color: '#FFFFFF',
    fontFamily: safeFont('bold'),
    fontWeight: '700',
    fontSize: 16,
    textAlign: 'center',
  },
  mapErrorSub: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontFamily: safeFont('regular'),
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: Colors?.primary || '#FF6B35',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: BorderRadius?.md || 10,
    marginTop: 6,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontFamily: safeFont('bold'),
    fontWeight: '700',
    fontSize: 13,
  },
  fixedCenterPinContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 25,
    pointerEvents: 'none',
  },
  pinWrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 56, // Centers the needle tip exactly onto (50%, 50%)
  },
  pinIconHead: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    boxShadow: '0 6px 10px rgba(0, 0, 0, 0.5)',
  },
  pinPointerTip: {
    width: 0,
    height: 0,
    backgroundColor: 'transparent',
    borderStyle: 'solid',
    borderLeftWidth: 8,
    borderRightWidth: 8,
    borderBottomWidth: 0,
    borderTopWidth: 12,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
    marginTop: -1,
  },
  pinGroundShadow: {
    width: 16,
    height: 6,
    borderRadius: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    marginTop: 2,
  },
  recenterFab: {
    position: 'absolute',
    right: 18,
    bottom: 185,
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#131326',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 35,
    boxShadow: '0 4px 8px rgba(0, 0, 0, 0.5)',
  },
  topFloatingOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 30,
    backgroundColor: 'rgba(19, 19, 38, 0.95)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    boxShadow: '0 4px 8px rgba(0, 0, 0, 0.4)',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing?.base || 16,
    paddingTop: 12,
    paddingBottom: 10,
  },
  modeIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    color: '#FFFFFF',
    fontFamily: safeFont('bold'),
    fontWeight: '700',
    fontSize: 15,
  },
  modalSub: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontFamily: safeFont('regular'),
    fontSize: 11,
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: Spacing?.base || 16,
    paddingBottom: 8,
  },
  searchInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: BorderRadius?.md || 10,
    paddingHorizontal: 12,
    height: 38,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontFamily: safeFont('regular'),
    fontSize: 12,
    paddingVertical: 0,
  },
  searchActionBtn: {
    backgroundColor: Colors?.primary || '#FF6B35',
    paddingHorizontal: 14,
    height: 38,
    borderRadius: BorderRadius?.md || 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchActionText: {
    color: '#FFFFFF',
    fontFamily: safeFont('bold'),
    fontWeight: '700',
    fontSize: 12,
  },
  bottomFloatingOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 30,
    paddingHorizontal: Spacing?.base || 16,
    paddingTop: 16,
    paddingBottom: 24,
    backgroundColor: 'rgba(16, 17, 36, 0.96)',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
    gap: 14,
    boxShadow: '0 -6px 14px rgba(0, 0, 0, 0.5)',
  },
  addressDisplayRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  bottomPinIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  addressLabel: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontFamily: safeFont('bold'),
    fontWeight: '700',
    fontSize: 10,
    letterSpacing: 0.6,
  },
  landmarkTextHighlight: {
    color: Colors?.primary || '#FF6B35',
    fontFamily: safeFont('bold'),
    fontWeight: '700',
    fontSize: 12,
  },
  addressValue: {
    color: '#FFFFFF',
    fontFamily: safeFont('semiBold'),
    fontWeight: '600',
    fontSize: 14,
    lineHeight: 20,
  },
  geocodingText: {
    color: Colors?.primary || '#FF6B35',
    fontFamily: safeFont('medium'),
    fontWeight: '500',
    fontSize: 12,
  },
  coordsValue: {
    color: 'rgba(255, 255, 255, 0.45)',
    fontFamily: safeFont('regular'),
    fontSize: 11,
    marginTop: 3,
  },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: BorderRadius?.lg || 14,
    boxShadow: '0 4px 6px rgba(0, 0, 0, 0.4)',
  },
  confirmBtnText: {
    color: '#fff',
    fontFamily: safeFont('bold'),
    fontWeight: '700',
    fontSize: 14,
    letterSpacing: 0.7,
  },
});
