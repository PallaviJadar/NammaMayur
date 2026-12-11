import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Platform,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';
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
const DEFAULT_DELTA = 0.006;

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

  const mapRef = useRef(null);
  const isMountedRef = useRef(true);
  const debounceTimerRef = useRef(null);
  const latestReqIdRef = useRef(0);
  const locationSourceRef = useRef('manual_pin'); // 'place_search' | 'manual_pin' | 'gps'
  const selectedPlaceRef = useRef(null);
  const isProgrammaticMoveRef = useRef(false);
  const programmaticUntilRef = useRef(0);
  const isUserInteractingRef = useRef(false);
  const resolvedDetailsRef = useRef(null);
  const currentCoordsRef = useRef({ lat: DEFAULT_CENTER_LAT, lng: DEFAULT_CENTER_LNG });
  const resolvedAddressRef = useRef(initialAddress || '');
  const pinBounceAnim = useRef(new Animated.Value(0)).current;

  const [currentLat, setCurrentLat] = useState(DEFAULT_CENTER_LAT);
  const [currentLng, setCurrentLng] = useState(DEFAULT_CENTER_LNG);
  const [resolvedAddress, setResolvedAddress] = useState(initialAddress || 'Locating address...');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Synchronize refs
  currentCoordsRef.current = { lat: currentLat, lng: currentLng };
  resolvedAddressRef.current = resolvedAddress;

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

  // Initialize coordinates on open
  useEffect(() => {
    if (visible) {
      setSearchQuery('');
      selectedPlaceRef.current = null;
      isUserInteractingRef.current = false;
      const normalized = normalizeCoordinates(initialCoords);
      const initLat = normalized?.lat ?? initialCoords?.latitude ?? initialCoords?.lat;
      const initLng = normalized?.lng ?? initialCoords?.longitude ?? initialCoords?.lng;

      if (isValidCoordinate(initLat, initLng)) {
        const latNum = Number(initLat);
        const lngNum = Number(initLng);
        locationSourceRef.current = 'manual_pin';
        setCurrentLat(latNum);
        setCurrentLng(lngNum);
        currentCoordsRef.current = { lat: latNum, lng: lngNum };
        isProgrammaticMoveRef.current = true;
        programmaticUntilRef.current = Date.now() + 2500;
        centerMapOn(latNum, lngNum);
        if (initialAddress && initialAddress.trim()) {
          setResolvedAddress(initialAddress.trim());
          resolvedAddressRef.current = initialAddress.trim();
        } else {
          lookupAddress(latNum, lngNum);
        }
      } else {
        handleGpsDetect();
      }
    }
  }, [visible]);

  const centerMapOn = (lat, lng) => {
    if (mapRef.current && isValidCoordinate(lat, lng)) {
      try {
        mapRef.current.animateToRegion(
          {
            latitude: lat,
            longitude: lng,
            latitudeDelta: DEFAULT_DELTA,
            longitudeDelta: DEFAULT_DELTA,
          },
          400
        );
      } catch (e) {}
    }
  };

  const lookupAddress = useCallback(async (lat, lng) => {
    if (!isMountedRef.current) return;
    const reqId = ++latestReqIdRef.current;
    setIsGeocoding(true);
    try {
      const res = await reverseGeocodeCoords(lat, lng);
      if (!isMountedRef.current || reqId !== latestReqIdRef.current) return;
      if (res && res.formattedAddress) {
        resolvedDetailsRef.current = res;
        setResolvedAddress(res.formattedAddress);
        resolvedAddressRef.current = res.formattedAddress;
      } else {
        const errorMsg = 'Address details unavailable. Please try moving the pin slightly.';
        resolvedDetailsRef.current = {
          formattedAddress: `Pinpoint Location (${lat.toFixed(5)}°, ${lng.toFixed(5)}°)`,
          displayAddress: errorMsg,
          latitude: lat,
          longitude: lng,
        };
        setResolvedAddress(errorMsg);
        resolvedAddressRef.current = errorMsg;
      }
    } catch (e) {
      if (!isMountedRef.current || reqId !== latestReqIdRef.current) return;
      const errorMsg = 'Address details unavailable. Please try moving the pin slightly.';
      resolvedDetailsRef.current = {
        formattedAddress: `Location (${lat.toFixed(5)}°, ${lng.toFixed(5)}°)`,
        displayAddress: errorMsg,
        latitude: lat,
        longitude: lng,
      };
      setResolvedAddress(errorMsg);
      resolvedAddressRef.current = errorMsg;
    } finally {
      if (isMountedRef.current && reqId === latestReqIdRef.current) {
        setIsGeocoding(false);
      }
    }
  }, []);

  const handleRegionChange = useCallback(() => {
    isUserInteractingRef.current = true;
    isProgrammaticMoveRef.current = false;
    programmaticUntilRef.current = 0;
    selectedPlaceRef.current = null;
    locationSourceRef.current = 'manual_pin';
    setIsGeocoding(true);
    setResolvedAddress('Finding exact address...');
    resolvedDetailsRef.current = null;
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (!isDragging) {
      setIsDragging(true);
      Animated.spring(pinBounceAnim, {
        toValue: -14,
        useNativeDriver: true,
        tension: 80,
        friction: 6,
      }).start();
    }
  }, [isDragging, pinBounceAnim]);

  const handleRegionChangeComplete = useCallback(
    (region) => {
      if (!region) return;
      const lat = region.latitude;
      const lng = region.longitude;

      if (isValidCoordinate(lat, lng)) {
        setIsDragging(false);

        // Settle pin animation
        Animated.spring(pinBounceAnim, {
          toValue: 0,
          useNativeDriver: true,
          tension: 80,
          friction: 6,
        }).start();

        const now = Date.now();
        const isProgrammatic = now < programmaticUntilRef.current || isProgrammaticMoveRef.current;
        if (isProgrammatic && !isUserInteractingRef.current) {
          isProgrammaticMoveRef.current = false;
          if (!resolvedDetailsRef.current) {
            lookupAddress(lat, lng);
          }
          return;
        }

        // Manual map movement: center pin is authoritative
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
    },
    [pinBounceAnim, lookupAddress]
  );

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
      const loc = await getCurrentDeviceLocation({ highAccuracy: true, timeoutMs: 12000 });
      if (!isMountedRef.current) return;
      if (loc?.success && loc?.coords) {
        const lat = Number(loc.coords.latitude);
        const lng = Number(loc.coords.longitude);
        if (isValidCoordinate(lat, lng)) {
          setCurrentLat(lat);
          setCurrentLng(lng);
          currentCoordsRef.current = { lat, lng };
          isProgrammaticMoveRef.current = true;
          programmaticUntilRef.current = Date.now() + 3000;
          centerMapOn(lat, lng);
          await lookupAddress(lat, lng);
        }
      } else {
        isProgrammaticMoveRef.current = true;
        programmaticUntilRef.current = Date.now() + 3000;
        centerMapOn(DEFAULT_CENTER_LAT, DEFAULT_CENTER_LNG);
        await lookupAddress(DEFAULT_CENTER_LAT, DEFAULT_CENTER_LNG);
      }
    } catch (e) {
      if (isMountedRef.current) {
        isProgrammaticMoveRef.current = true;
        programmaticUntilRef.current = Date.now() + 3000;
        centerMapOn(DEFAULT_CENTER_LAT, DEFAULT_CENTER_LNG);
        await lookupAddress(DEFAULT_CENTER_LAT, DEFAULT_CENTER_LNG);
      }
    } finally {
      if (isMountedRef.current) {
        setIsDetectingGps(false);
      }
    }
  };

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
        resolvedDetailsRef.current = authoritativePlace;
        locationSourceRef.current = 'place_search';
        isUserInteractingRef.current = false;
        isProgrammaticMoveRef.current = true;
        programmaticUntilRef.current = Date.now() + 3000;

        setCurrentLat(lat);
        setCurrentLng(lng);
        currentCoordsRef.current = { lat, lng };
        setResolvedAddress(fullAddr);
        resolvedAddressRef.current = fullAddr;

        centerMapOn(lat, lng);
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

  const handleConfirmLocation = async () => {
    const lat = currentCoordsRef.current.lat || currentLat;
    const lng = currentCoordsRef.current.lng || currentLng;

    let payload = null;
    const sp = selectedPlaceRef.current;

    if (
      locationSourceRef.current === 'place_search' &&
      sp &&
      Math.abs((sp.latitude ?? lat) - lat) < 0.0001 &&
      Math.abs((sp.longitude ?? lng) - lng) < 0.0001
    ) {
      payload = {
        latitude: lat,
        longitude: lng,
        lat,
        lng,
        address: sp.formattedAddress,
        formattedAddress: sp.formattedAddress,
        placeName: sp.placeName || '',
        placeId: sp.placeId || '',
        houseNumber: sp.houseNumber || '',
        buildingName: sp.buildingName || '',
        street: sp.street || '',
        road: sp.road || sp.street || '',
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
      let details = resolvedDetailsRef.current;
      if (
        !details ||
        Math.abs((details.latitude ?? 0) - lat) > 0.0001 ||
        Math.abs((details.longitude ?? 0) - lng) > 0.0001 ||
        !details.formattedAddress ||
        isGeocoding
      ) {
        try {
          details = await reverseGeocodeCoords(lat, lng);
        } catch (e) {}
      }

      const rawAddr = resolvedAddressRef.current || resolvedAddress;
      const finalAddress =
        details?.formattedAddress ||
        (rawAddr && !rawAddr.includes('Fetching') && !rawAddr.includes('Finding') && !rawAddr.includes('unavailable')
          ? rawAddr
          : `Pinpoint Location (${lat.toFixed(5)}°, ${lng.toFixed(5)}°)`);

      const street = details?.route || details?.streetAddress || details?.street || (finalAddress.includes(',') ? finalAddress.split(',')[0].trim() : finalAddress);
      const area = details?.area || details?.locality || (finalAddress.includes(',') ? finalAddress.split(',')[1]?.trim() : '');
      const landmark = details?.landmark || details?.placeName || details?.poi || '';

      payload = {
        latitude: lat,
        longitude: lng,
        lat,
        lng,
        address: finalAddress,
        formattedAddress: finalAddress,
        placeName: details?.placeName || details?.poi || landmark || '',
        placeId: details?.placeId || '',
        houseNumber: details?.streetNumber || details?.houseNumber || '',
        buildingName: details?.premise || details?.buildingName || '',
        street: street || '',
        road: details?.route || details?.road || street || '',
        area: area || '',
        locality: details?.locality || area || '',
        subLocality: details?.sublocality || '',
        sublocality: details?.sublocality || '',
        landmark: landmark || '',
        town: details?.postalTown || details?.city || details?.town || '',
        city: details?.city || details?.town || '',
        district: details?.district || '',
        state: details?.state || '',
        postalCode: details?.pincode || details?.postalCode || '',
        pincode: details?.pincode || details?.postalCode || '',
        country: details?.country || 'India',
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
        {/* Full-Screen MapView Underlay */}
        <View style={styles.fullScreenMapFrame}>
          <MapView
            ref={mapRef}
            style={StyleSheet.absoluteFillObject}
            provider={PROVIDER_GOOGLE}
            initialRegion={{
              latitude: currentLat,
              longitude: currentLng,
              latitudeDelta: DEFAULT_DELTA,
              longitudeDelta: DEFAULT_DELTA,
            }}
            onPanDrag={() => {
              isUserInteractingRef.current = true;
              handleRegionChange();
            }}
            onTouchStart={() => {
              isUserInteractingRef.current = true;
            }}
            onRegionChange={handleRegionChange}
            onRegionChangeComplete={handleRegionChangeComplete}
            showsUserLocation={true}
            showsMyLocationButton={false}
            showsCompass={false}
            toolbarEnabled={false}
            rotateEnabled={true}
            pitchEnabled={false}
          />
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

        {/* Floating Top Overlay (Header + Dynamic Search Bar) */}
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

          {/* Dynamic Search Location Bar */}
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
              {isDetectingGps ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                  <ActivityIndicator size="small" color={Colors?.primary || '#FF6B35'} />
                  <Text style={styles.geocodingText}>Fetching your current location...</Text>
                </View>
              ) : isGeocoding ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
                  <ActivityIndicator size="small" color={Colors?.primary || '#FF6B35'} />
                  <Text style={styles.geocodingText}>Finding exact address...</Text>
                </View>
              ) : (
                <Text style={styles.addressValue} numberOfLines={2}>
                  {resolvedAddress}
                </Text>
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 12,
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 8,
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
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
    paddingBottom: Platform.OS === 'web' ? 24 : 20,
    backgroundColor: 'rgba(16, 17, 36, 0.96)',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
    gap: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.5,
    shadowRadius: 14,
    elevation: 16,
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
  addressValue: {
    color: '#FFFFFF',
    fontFamily: safeFont('semiBold'),
    fontWeight: '600',
    fontSize: 14,
    marginTop: 3,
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 6,
  },
  confirmBtnText: {
    color: '#fff',
    fontFamily: safeFont('bold'),
    fontWeight: '700',
    fontSize: 14,
    letterSpacing: 0.7,
  },
});
