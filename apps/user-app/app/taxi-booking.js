import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
  Platform,
  Linking,
  Dimensions,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { Toast } from '../components/ui/Toast';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { usePlatformStatus } from '../context/PlatformStatusContext';
import {
  listenToFareSettings,
  calculateDynamicFare,
  createTaxiRideBooking,
  listenToCustomerTaxiRides,
  calculateCoordDistance,
  estimateTravelTime,
  DEFAULT_FARE_RULES,
  VEHICLE_TYPE,
} from '@fooddelivery/shared/services/taxiService';
import { safeAddressString } from '@fooddelivery/shared/services/addressService';
import {
  reverseGeocodeCoords,
  forwardGeocodeAddress,
  getGoogleMapsUrl,
} from '@fooddelivery/shared/services/geocodingService';
import {
  getCurrentDeviceLocation,
  formatAccuracyDescription,
  isLocationFresh,
  isValidCoordinate,
} from '@fooddelivery/shared/services/deviceLocationService';
import {
  listenToServicePaymentSettings,
  PAYMENT_SERVICE_KEYS,
  DEFAULT_SERVICE_PAYMENT_CONFIGS,
} from '@fooddelivery/shared/services/paymentSettingsService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import LocationMapPickerModal from '@fooddelivery/shared/components/LocationMapPickerModal';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const VEHICLES = [
  { id: VEHICLE_TYPE.BIKE, name: 'Namma Bike', icon: 'bicycle-outline', sub: 'Fast & agile for 1 person' },
  { id: VEHICLE_TYPE.AUTO, name: 'Namma Auto', icon: 'car-sport-outline', sub: 'Town favorite up to 3 people' },
  { id: VEHICLE_TYPE.CAR, name: 'Namma Cab', icon: 'car-outline', sub: 'AC comfort up to 4 people' },
];

export default function TaxiBookingScreen() {
  const { user } = useAuth();
  const { colors, isDark } = useTheme();
  const { savedAddresses = [] } = useCart();
  const { checkTransactionAllowed } = usePlatformStatus();

  const [activeTab, setActiveTab] = useState('book'); // 'book' | 'history'

  // Route & Location State (Zero fake fallbacks - real GPS detected on mount)
  const [pickupText, setPickupText] = useState('');
  const [pickupCoords, setPickupCoords] = useState(null); // { lat, lng, accuracy, capturedAt }
  const [dropText, setDropText] = useState('');
  const [dropCoords, setDropCoords] = useState(null); // { lat, lng }

  // Calculation & Route State
  const [isCalculatingRoute, setIsCalculatingRoute] = useState(false);
  const [routeError, setRouteError] = useState(null);
  const [calculatedDistance, setCalculatedDistance] = useState(null);
  const [vehicleCalculations, setVehicleCalculations] = useState({
    [VEHICLE_TYPE.BIKE]: null,
    [VEHICLE_TYPE.AUTO]: null,
    [VEHICLE_TYPE.CAR]: null,
  });
  const [vehicleDurations, setVehicleDurations] = useState({
    [VEHICLE_TYPE.BIKE]: 0,
    [VEHICLE_TYPE.AUTO]: 0,
    [VEHICLE_TYPE.CAR]: 0,
  });

  // Geocoding & GPS modal states
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState(null);
  const [gpsErrorState, setGpsErrorState] = useState(null);
  const [gpsModalVisible, setGpsModalVisible] = useState(false);
  const [detectedAddressTemp, setDetectedAddressTemp] = useState(null);

  // Address pickers
  const [pickupModalOpen, setPickupModalOpen] = useState(false);
  const [dropModalOpen, setDropModalOpen] = useState(false);
  const [showMapPickerModal, setShowMapPickerModal] = useState(false);
  const [mapPickerMode, setMapPickerMode] = useState('pickup');
  const [manualPickupInput, setManualPickupInput] = useState('');
  const [manualDropInput, setManualDropInput] = useState('');
  const [isGeocodingManual, setIsGeocodingManual] = useState(false);

  // Fare & Vehicle state
  const [selectedVehicle, setSelectedVehicle] = useState(VEHICLES[1]); // AUTO default
  const [fareRules, setFareRules] = useState(DEFAULT_FARE_RULES);
  const [loadingFares, setLoadingFares] = useState(true);
  const [paymentSettings, setPaymentSettings] = useState(DEFAULT_SERVICE_PAYMENT_CONFIGS[PAYMENT_SERVICE_KEYS.TAXI_RIDES]);
  const [paymentMethod, setPaymentMethod] = useState('COD'); // 'COD' | 'MANUAL_UPI'
  const [isBooking, setIsBooking] = useState(false);

  // Customer Ride History
  const [myRides, setMyRides] = useState([]);
  const [loadingRides, setLoadingRides] = useState(true);

  // 1. Live Fare Settings Listener from Firestore
  useEffect(() => {
    let isMounted = true;
    const unsub = listenToFareSettings((rules) => {
      if (isMounted) {
        setFareRules(rules || DEFAULT_FARE_RULES);
        setLoadingFares(false);
      }
    });
    return () => {
      isMounted = false;
      unsub();
    };
  }, []);

  // 1b. Live Real-Time Payment Settings for Taxi & Rides
  useEffect(() => {
    let isMounted = true;
    const unsubPay = listenToServicePaymentSettings(PAYMENT_SERVICE_KEYS.TAXI_RIDES, (settings) => {
      if (isMounted && settings) {
        setPaymentSettings(settings);
        const cashOk = settings.cashEnabled !== false;
        const upiOk = settings.upiEnabled !== false;
        setPaymentMethod((prev) => {
          if (prev === 'COD' && !cashOk && upiOk) return 'MANUAL_UPI';
          if (prev === 'MANUAL_UPI' && !upiOk && cashOk) return 'COD';
          if (!prev) return cashOk ? 'COD' : (upiOk ? 'MANUAL_UPI' : null);
          return prev;
        });
      }
    });
    return () => {
      isMounted = false;
      unsubPay();
    };
  }, []);

  // 2. Customer Rides Listener
  useEffect(() => {
    if (!user?.uid) {
      setLoadingRides(false);
      return;
    }
    const unsubRides = listenToCustomerTaxiRides(user.uid, (rides) => {
      setMyRides(rides);
      setLoadingRides(false);
    });
    return () => unsubRides();
  }, [user?.uid]);

  // 3. Dynamic Route & Vehicle-Specific Fare Calculation Pipeline
  useEffect(() => {
    let active = true;

    async function computeRouteAndFares() {
      if (!pickupCoords?.lat || !pickupCoords?.lng || !dropCoords?.lat || !dropCoords?.lng) {
        if (active) {
          setCalculatedDistance(null);
          setRouteError(pickupCoords ? 'Select destination to calculate route & fare' : 'Set pickup location to continue');
          setIsCalculatingRoute(false);
        }
        return;
      }

      setIsCalculatingRoute(true);
      setRouteError(null);

      const dist = calculateCoordDistance(
        pickupCoords.lat,
        pickupCoords.lng,
        dropCoords.lat,
        dropCoords.lng
      );

      if (dist === null || dist <= 0) {
        if (active) {
          setCalculatedDistance(null);
          setRouteError('Pickup and destination must be distinct physical points.');
          setIsCalculatingRoute(false);
        }
        return;
      }

      const durations = {
        [VEHICLE_TYPE.BIKE]: estimateTravelTime(dist, VEHICLE_TYPE.BIKE),
        [VEHICLE_TYPE.AUTO]: estimateTravelTime(dist, VEHICLE_TYPE.AUTO),
        [VEHICLE_TYPE.CAR]: estimateTravelTime(dist, VEHICLE_TYPE.CAR),
      };

      const fares = {
        [VEHICLE_TYPE.BIKE]: calculateDynamicFare(VEHICLE_TYPE.BIKE, dist, durations[VEHICLE_TYPE.BIKE], fareRules),
        [VEHICLE_TYPE.AUTO]: calculateDynamicFare(VEHICLE_TYPE.AUTO, dist, durations[VEHICLE_TYPE.AUTO], fareRules),
        [VEHICLE_TYPE.CAR]: calculateDynamicFare(VEHICLE_TYPE.CAR, dist, durations[VEHICLE_TYPE.CAR], fareRules),
      };

      if (active) {
        setCalculatedDistance(dist);
        setVehicleDurations(durations);
        setVehicleCalculations(fares);
        setIsCalculatingRoute(false);
      }
    }

    computeRouteAndFares();

    return () => {
      active = false;
    };
  }, [pickupCoords, dropCoords, fareRules]);

  // --- Real Hardware GPS Location Detection ---
  const handleDetectCurrentLocation = async (isAutoMount = false) => {
    setIsDetectingGps(true);
    setGpsErrorState(null);

    try {
      const res = await getCurrentDeviceLocation({ highAccuracy: true, timeoutMs: 15000 });
      if (res.success && res.coords) {
        const { latitude, longitude, accuracy, capturedAt } = res.coords;
        setGpsAccuracy(accuracy);

        const geocoded = await reverseGeocodeCoords(latitude, longitude);
        const formatted = geocoded.formattedAddress || `GPS Location (${latitude.toFixed(5)}°, ${longitude.toFixed(5)}°)`;

        const coordsObj = {
          lat: latitude,
          lng: longitude,
          latitude,
          longitude,
          accuracy,
          capturedAt: capturedAt || new Date().toISOString(),
          source: res.coords.source || 'DEVICE_GPS',
        };

        setPickupCoords(coordsObj);
        setPickupText(formatted);
        setGpsErrorState(null);
        setPickupModalOpen(false);

        if (!isAutoMount) {
          Toast.success(`📍 Real GPS detected (±${accuracy}m)`);
        }
      } else {
        const errMsg = res.message || 'Location permission was denied or GPS is unavailable. Please enable location access in device/browser settings or pick location manually.';
        setGpsErrorState(errMsg);
        if (!isAutoMount) {
          Toast.error(errMsg);
        }
      }
    } catch (err) {
      const errMsg = 'Unable to get your current location. Please choose a location manually or select a landmark.';
      setGpsErrorState(errMsg);
      if (!isAutoMount) {
        Toast.error(errMsg);
      }
    } finally {
      setIsDetectingGps(false);
    }
  };

  const handleConfirmGpsPickup = () => {
    if (detectedAddressTemp) {
      setPickupText(detectedAddressTemp.formatted);
      setPickupCoords({
        lat: detectedAddressTemp.lat,
        lng: detectedAddressTemp.lng,
        latitude: detectedAddressTemp.lat,
        longitude: detectedAddressTemp.lng,
        accuracy: detectedAddressTemp.accuracy,
        capturedAt: new Date().toISOString(),
      });
      setGpsModalVisible(false);
      setGpsErrorState(null);
      Toast.success('Pickup location updated via GPS!');
    }
  };



  // --- Select on Interactive Map Pin ---
  const handleLocationPickedOnMap = (loc) => {
    if (loc && isValidCoordinate(loc.latitude, loc.longitude)) {
      const latNum = Number(loc.latitude);
      const lngNum = Number(loc.longitude);
      const coordsObj = {
        lat: latNum,
        lng: lngNum,
        latitude: latNum,
        longitude: lngNum,
        accuracy: 5,
        capturedAt: new Date().toISOString(),
        source: 'MAP_PIN',
      };
      if (mapPickerMode === 'pickup') {
        setPickupCoords(coordsObj);
        setPickupText(loc.formattedAddress || loc.address || 'Pickup Location');
        setGpsErrorState(null);
        Toast.success('Pickup location set from map pin!');
      } else {
        setDropCoords(coordsObj);
        setDropText(loc.formattedAddress || loc.address || 'Destination (Drop)');
        Toast.success('Destination set from map pin!');
      }
    }
  };

  // --- Select Saved Address ---
  const handleSelectSavedAddress = async (addr, isPickup = false) => {
    const full = `${addr.address || addr.streetAddress || 'Address'}, ${addr.landmark ? addr.landmark + ', ' : ''}${addr.city || 'Banhatti'} - ${addr.pincode || ''}`;
    let lat = addr.latitude || addr.lat;
    let lng = addr.longitude || addr.lng;

    if (!lat || !lng) {
      const geo = await forwardGeocodeAddress(full);
      if (geo.success && geo.lat && geo.lng) {
        lat = geo.lat;
        lng = geo.lng;
      }
    }

    if (!lat || !lng) {
      Toast.error('Could not determine coordinates for this address. Please choose a landmark or pick on map.');
      return;
    }

    if (isPickup) {
      setPickupText(full);
      setPickupCoords({ lat, lng, latitude: lat, longitude: lng });
      setPickupModalOpen(false);
      setGpsErrorState(null);
      Toast.success(`Pickup set to saved ${addr.type || 'address'}`);
    } else {
      setDropText(full);
      setDropCoords({ lat, lng, latitude: lat, longitude: lng });
      setDropModalOpen(false);
      Toast.success(`Destination set to saved ${addr.type || 'address'}`);
    }
  };

  // --- Save Manual Input with Forward Geocoding ---
  const handleSaveManualPickup = async () => {
    if (!manualPickupInput.trim()) return;
    setIsGeocodingManual(true);
    try {
      const geo = await forwardGeocodeAddress(manualPickupInput.trim());
      if (geo.success && isValidCoordinate(geo.lat, geo.lng)) {
        const full = geo.formattedAddress || manualPickupInput.trim();
        setPickupText(full);
        setPickupCoords({ lat: geo.lat, lng: geo.lng, latitude: geo.lat, longitude: geo.lng, source: 'GEOCODED' });
        setGpsErrorState(null);
        Toast.success('Pickup location verified!');
        setPickupModalOpen(false);
      } else {
        Toast.error('Could not verify this location. Please choose another location, select a landmark, or use GPS.');
      }
    } catch (e) {
      Toast.error('Location verification failed. Please try again.');
    } finally {
      setIsGeocodingManual(false);
    }
  };

  const handleSaveManualDrop = async () => {
    if (!manualDropInput.trim()) return;
    setIsGeocodingManual(true);
    try {
      const geo = await forwardGeocodeAddress(manualDropInput.trim());
      if (geo.success && isValidCoordinate(geo.lat, geo.lng)) {
        const full = geo.formattedAddress || manualDropInput.trim();
        setDropText(full);
        setDropCoords({ lat: geo.lat, lng: geo.lng, latitude: geo.lat, longitude: geo.lng, source: 'GEOCODED' });
        Toast.success('Destination location verified!');
        setDropModalOpen(false);
      } else {
        Toast.error('Could not verify this location. Please choose another location, select a landmark, or pick on map.');
      }
    } catch (e) {
      Toast.error('Location verification failed. Please try again.');
    } finally {
      setIsGeocodingManual(false);
    }
  };

  // --- Active Selected Vehicle Calculation & Breakdown ---
  const activeFare = vehicleCalculations[selectedVehicle.id] || calculateDynamicFare(
    selectedVehicle.id,
    calculatedDistance || 1,
    vehicleDurations[selectedVehicle.id] || 5,
    fareRules
  );
  const activeDuration = vehicleDurations[selectedVehicle.id] || estimateTravelTime(
    calculatedDistance || 1,
    selectedVehicle.id
  );

  // --- Book Ride Action ---
  const handleBookRide = async () => {
    if (isBooking) return;

    // 0. Global Platform Operating Status Validation
    const platformCheck = checkTransactionAllowed('taxi bookings');
    if (!platformCheck.allowed) {
      Alert.alert(
        platformCheck.title || 'NammaMayur is Closed',
        platformCheck.message || 'NammaMayur is currently closed. Taxi bookings will resume during operating hours.',
        [{ text: 'OK' }]
      );
      return;
    }

    if (!user) {
      Toast.error('Please sign in to book a ride');
      router.push('/auth/login');
      return;
    }
    if (fareRules[selectedVehicle.id]?.isActive === false) {
      Toast.error(`${selectedVehicle.name} service is currently unavailable. Please select another vehicle.`);
      return;
    }
    const cashOk = paymentSettings.cashEnabled !== false;
    const upiOk = paymentSettings.upiEnabled !== false;
    if (!cashOk && !upiOk) {
      Toast.error('No payment methods are currently available for Taxi & Rides. Please try again later.');
      return;
    }
    if (paymentMethod === 'COD' && !cashOk) {
      Toast.error('Cash on Drop is currently disabled for Taxi & Rides.');
      return;
    }
    if (paymentMethod === 'MANUAL_UPI' && !upiOk) {
      Toast.error('Manual UPI is currently disabled for Taxi & Rides.');
      return;
    }

    if (!pickupText.trim() || !dropText.trim()) {
      Toast.error('Please enter valid pickup and destination addresses');
      return;
    }
    if (routeError) {
      Toast.error(routeError);
      return;
    }
    if (!calculatedDistance || calculatedDistance <= 0 || !pickupCoords || !dropCoords) {
      Toast.error('Please select valid distinct pickup and drop locations');
      return;
    }

    setIsBooking(true);
    try {
      const rideRecord = await createTaxiRideBooking({
        customerId: user?.uid || 'cust_guest',
        customerName: user?.fullName || user?.name || 'Customer',
        customerPhone: user?.mobileNumber || user?.phone || '+91 9876543210',
        vehicleType: selectedVehicle.id,
        pickupAddress: pickupText.trim(),
        dropAddress: dropText.trim(),
        pickupCoords,
        dropCoords,
        distanceKm: `${calculatedDistance} km`,
        durationMinutes: activeDuration,
        estimatedFare: activeFare.estimatedFare,
        fareBreakdown: activeFare,
        paymentMethod,
      });

      const rideId = rideRecord.id || rideRecord.orderId || ('#RIDE' + Date.now().toString().slice(-6));
      Toast.success(`🚕 ${selectedVehicle.name} ${rideId} requested! Submitted to Operations.`);
      router.push({
        pathname: `/order-tracking/${encodeURIComponent(rideId)}`,
        params: { id: rideId, orderId: rideId }
      });
    } catch (e) {
      console.error('[TaxiTabScreen] booking error:', e);
      const userMessage = e?.message && !e.message.includes('object') ? e.message : 'Failed to request ride. Please try again.';
      Toast.error(userMessage);
    } finally {
      setIsBooking(false);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.card }, Shadow.sm]}>
        <TouchableOpacity
          onPress={() => safeGoBack(router, '/(tabs)/taxi')}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          id="taxi-booking-back-btn"
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <View style={styles.brandingRow}>
            <View style={styles.liveDot} />
            <Text style={styles.brandingText}>NammaMayur Live Mobility</Text>
          </View>
          <Text style={[styles.headerTitle, { color: colors.text }]}>🚕 Taxi & Rides</Text>
        </View>

        {/* Tab Switcher */}
        <View style={[styles.tabSwitcher, { backgroundColor: isDark ? '#1E293B' : '#F1F5F9' }]}>
          <TouchableOpacity
            onPress={() => setActiveTab('book')}
            style={[styles.tabBtn, activeTab === 'book' && styles.tabBtnActive]}
            id="taxi-tab-book-btn"
          >
            <Text style={[styles.tabBtnText, activeTab === 'book' && styles.tabBtnTextActive]}>
              🚖 Book
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setActiveTab('history')}
            style={[styles.tabBtn, activeTab === 'history' && styles.tabBtnActive]}
            id="taxi-tab-history-btn"
          >
            <Text style={[styles.tabBtnText, activeTab === 'history' && styles.tabBtnTextActive]}>
              📜 My Rides ({myRides.length})
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* TAB 1: BOOK RIDE */}
      {activeTab === 'book' && (
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* Smart Route Builder Card */}
          {/* Smart Route Builder Card */}
          <View style={[styles.card, { backgroundColor: colors.card }, Shadow.sm]}>
            <View style={styles.cardHeaderRow}>
              <View>
                <Text style={[styles.cardTitle, { color: colors.text }]}>📍 Route & Locations</Text>
                {gpsAccuracy && pickupCoords && (
                  <Text style={{ fontSize: 11, color: Colors.success, fontFamily: FontFamily.medium, marginTop: 2 }}>
                    {formatAccuracyDescription(gpsAccuracy)}
                  </Text>
                )}
              </View>
            </View>

            {/* GPS Detecting Banner */}
            {isDetectingGps && (
              <View style={[styles.gpsDetectingBanner, { backgroundColor: isDark ? '#1E293B' : '#F0FDF4', borderColor: Colors.primary }]}>
                <ActivityIndicator size="small" color={Colors.primary} />
                <Text style={[styles.gpsDetectingText, { color: colors.text }]}>📍 Detecting your real-time physical location...</Text>
              </View>
            )}

            {/* GPS Error & Manual Fallback Recovery Banner */}
            {gpsErrorState && !isDetectingGps && (
              <View style={[styles.gpsErrorBanner, { backgroundColor: isDark ? '#3B1219' : '#FEF2F2', borderColor: '#FCA5A5' }]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="alert-circle" size={18} color="#DC2626" />
                  <Text style={styles.gpsErrorTitle}>Unable to get your current location.</Text>
                </View>
                <Text style={styles.gpsErrorDesc}>{gpsErrorState}</Text>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                  <TouchableOpacity
                    onPress={() => {
                      setManualPickupInput(pickupText);
                      setPickupModalOpen(true);
                    }}
                    style={[styles.chooseManualBtn, { borderColor: colors.border }]}
                    activeOpacity={0.8}
                    id="taxi-choose-manual-location-btn"
                  >
                    <Ionicons name="search" size={14} color={colors.text} />
                    <Text style={[styles.chooseManualBtnText, { color: colors.text }]}>Choose Location Manually</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Pickup Location Row */}
            <View style={styles.locationBlock}>
              <View style={styles.locationIconWrapGreen}>
                <Ionicons name="radio-button-on" size={18} color="#15803D" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.locationLabel}>PICKUP LOCATION</Text>
                <Text style={[styles.locationValueText, { color: colors.text }]} numberOfLines={2}>
                  {pickupText || (isDetectingGps ? 'Detecting GPS location...' : 'Select pickup location')}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setManualPickupInput(pickupText);
                  setPickupModalOpen(true);
                }}
                style={[styles.changeBtn, { borderColor: colors.border }]}
                id="taxi-change-pickup-btn"
              >
                <Text style={styles.changeBtnText}>{pickupText ? 'Change' : 'Set'}</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.routeDividerLine}>
              <View style={[styles.dashedLine, { borderColor: isDark ? '#334155' : '#E2E8F0' }]} />
            </View>

            {/* Drop Location Row */}
            <View style={styles.locationBlock}>
              <View style={styles.locationIconWrapRed}>
                <Ionicons name="location" size={18} color="#DC2626" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.locationLabel}>DESTINATION (DROP)</Text>
                <Text style={[styles.locationValueText, { color: colors.text }]} numberOfLines={2}>
                  {dropText || 'Select drop location'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => {
                  setManualDropInput(dropText);
                  setDropModalOpen(true);
                }}
                style={[styles.changeBtn, { borderColor: colors.border }]}
                id="taxi-change-drop-btn"
              >
                <Text style={styles.changeBtnText}>{dropText ? 'Change' : 'Set'}</Text>
              </TouchableOpacity>
            </View>


          </View>

          {/* Route Status Banner */}
          {isCalculatingRoute ? (
            <View style={styles.routeStatusLoading}>
              <ActivityIndicator size="small" color={Colors.primary} />
              <Text style={styles.routeStatusLoadingText}>Calculating live municipal route & fare...</Text>
            </View>
          ) : routeError ? (
            <View style={styles.routeStatusError}>
              <Ionicons name="alert-circle-outline" size={18} color="#DC2626" />
              <Text style={styles.routeStatusErrorText}>{routeError}</Text>
            </View>
          ) : null}

          {/* Vehicle Selection Card */}
          <View style={[styles.card, { backgroundColor: colors.card }, Shadow.sm]}>
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>🚖 Select Vehicle Type</Text>
              {(loadingFares || isCalculatingRoute) && (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <ActivityIndicator size="small" color={Colors.primary} />
                  <Text style={{ fontSize: 11, color: Colors.primary }}>Calculating...</Text>
                </View>
              )}
            </View>

            <View style={{ gap: 10 }}>
              {VEHICLES.map((v) => {
                const isVehicleDisabled = fareRules[v.id]?.isActive === false;
                const vFare = vehicleCalculations[v.id];
                const vDuration = vehicleDurations[v.id] || estimateTravelTime(calculatedDistance || 1, v.id);
                const isSelected = selectedVehicle.id === v.id;

                return (
                  <TouchableOpacity
                    key={v.id}
                    onPress={() => {
                      if (isVehicleDisabled) {
                        Toast.error(`${v.name} service is currently unavailable`);
                        return;
                      }
                      setSelectedVehicle(v);
                    }}
                    disabled={isVehicleDisabled}
                    style={[
                      styles.vehicleCard,
                      {
                        borderColor: isSelected ? Colors.primary : colors.border,
                        backgroundColor: isSelected ? (isDark ? '#064E3B20' : '#F0FDF4') : 'transparent',
                        opacity: isVehicleDisabled ? 0.45 : 1,
                      },
                      isSelected && styles.vehicleCardActive,
                    ]}
                    activeOpacity={0.8}
                    id={`taxi-vehicle-option-${v.id}`}
                  >
                    <View style={[styles.vehicleIconCircle, isSelected && { backgroundColor: 'rgba(21,128,61,0.15)' }]}>
                      <Ionicons name={v.icon} size={26} color={isVehicleDisabled ? Colors.textSecondary : (isSelected ? Colors.primary : colors.text)} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={[styles.vehicleName, { color: isVehicleDisabled ? Colors.textSecondary : colors.text }]}>{v.name}</Text>
                        {isVehicleDisabled ? (
                          <View style={[styles.activePill, { backgroundColor: '#EF444420' }]}>
                            <Text style={[styles.activePillText, { color: '#EF4444' }]}>Unavailable</Text>
                          </View>
                        ) : isSelected && (
                          <View style={styles.activePill}>
                            <Text style={styles.activePillText}>Selected</Text>
                          </View>
                        )}
                      </View>
                      <Text style={styles.vehicleSub}>{isVehicleDisabled ? 'Temporarily paused by admin' : v.sub}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      {isVehicleDisabled ? (
                        <Text style={[styles.vehicleFare, { color: '#9CA3AF', fontSize: 13 }]}>Unavailable</Text>
                      ) : isCalculatingRoute || !vFare ? (
                        <Text style={[styles.vehicleFare, { fontSize: FontSize.sm, color: Colors.textSecondary }]}>Calculating...</Text>
                      ) : routeError ? (
                        <Text style={[styles.vehicleFare, { color: '#DC2626' }]}>--</Text>
                      ) : (
                        <Text style={[styles.vehicleFare, isSelected && { color: Colors.primary }]}>₹{vFare.estimatedFare}</Text>
                      )}
                      <Text style={styles.vehicleDistInfo}>
                        {isVehicleDisabled
                          ? 'Not in service'
                          : calculatedDistance !== null && calculatedDistance > 0
                          ? `${calculatedDistance} km • ~${vDuration}m`
                          : 'Route pending'}
                      </Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Dynamic Fare & Route Breakdown */}
          <View style={[styles.card, { backgroundColor: colors.card }, Shadow.sm]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 0 }]}>🧾 Fare & Trip Breakdown</Text>
              <View style={styles.estimatedBadge}>
                <Text style={styles.estimatedBadgeText}>Estimated Total</Text>
              </View>
            </View>
            
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Total Route Distance</Text>
              <Text style={[styles.summaryVal, { color: colors.text }]}>
                {calculatedDistance !== null && calculatedDistance > 0 ? `${calculatedDistance} km` : 'Pending'}
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>Estimated Travel Time</Text>
              <Text style={[styles.summaryVal, { color: colors.text }]}>
                ~{activeDuration} mins ({selectedVehicle.name})
              </Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.summaryLabel}>
                Base Fare (incl. {activeFare.baseDistanceKm || 2} km)
              </Text>
              <Text style={[styles.summaryVal, { color: colors.text }]}>₹{activeFare.baseFare}</Text>
            </View>
            {activeFare.distanceCost > 0 && (
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>
                  Distance Charge ({Math.max(0, Math.round((calculatedDistance - (activeFare.baseDistanceKm || 2)) * 10) / 10)} km @ ₹{activeFare.perKmFare}/km)
                </Text>
                <Text style={[styles.summaryVal, { color: colors.text }]}>₹{activeFare.distanceCost}</Text>
              </View>
            )}
            <View style={styles.summaryRow}>
              <View>
                <Text style={styles.summaryLabel}>Waiting Charge</Text>
                <Text style={{ fontSize: 10, color: Colors.textSecondary }}>Charged only after rider reaches pickup</Text>
              </View>
              <Text style={[styles.summaryVal, { color: Colors.success, fontSize: 11 }]}>First 5 min FREE • ₹2/min after</Text>
            </View>

            <View style={[styles.summaryRow, { borderTopWidth: 1, borderTopColor: isDark ? '#334155' : '#F1F5F9', paddingTop: 10, marginTop: 6 }]}>
              <View>
                <Text style={[styles.summaryLabel, { fontFamily: FontFamily.bold, color: colors.text, fontSize: FontSize.base }]}>
                  Estimated Fare
                </Text>
                <Text style={{ fontSize: 11, color: Colors.textSecondary }}>Base rate + Distance</Text>
              </View>
              <Text style={[styles.summaryVal, { color: Colors.primary, fontFamily: FontFamily.bold, fontSize: FontSize.xl }]}>
                ₹{activeFare.estimatedFare}
              </Text>
            </View>

            {/* Payment Method Selector (Controlled dynamically by Admin) */}
            <View style={styles.paymentSection}>
              <Text style={styles.paymentSectionTitle}>Payment Preference:</Text>
              {(!paymentSettings.cashEnabled && !paymentSettings.upiEnabled) ? (
                <View style={{ backgroundColor: 'rgba(239,68,68,0.1)', padding: 10, borderRadius: 8, marginTop: 6, borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="alert-circle-outline" size={20} color="#EF4444" />
                  <Text style={{ color: colors.text, fontSize: 12, flex: 1 }}>
                    No payment methods are currently available for Taxi & Rides. Please try again later.
                  </Text>
                </View>
              ) : (
                <View style={styles.paymentButtonsRow}>
                  {paymentSettings.cashEnabled && (
                    <TouchableOpacity
                      onPress={() => setPaymentMethod('COD')}
                      style={[
                        styles.payMethodBtn,
                        paymentMethod === 'COD' && styles.payMethodBtnActive,
                        { borderColor: paymentMethod === 'COD' ? Colors.primary : colors.border }
                      ]}
                      id="taxi-payment-cod-btn"
                    >
                      <Ionicons name="cash-outline" size={16} color={paymentMethod === 'COD' ? Colors.primary : colors.text} />
                      <Text style={[styles.payMethodBtnText, paymentMethod === 'COD' && { color: Colors.primary, fontFamily: FontFamily.bold }]}>
                        Cash on Drop
                      </Text>
                    </TouchableOpacity>
                  )}

                  {paymentSettings.upiEnabled && (
                    <TouchableOpacity
                      onPress={() => setPaymentMethod('MANUAL_UPI')}
                      style={[
                        styles.payMethodBtn,
                        paymentMethod === 'MANUAL_UPI' && styles.payMethodBtnActive,
                        { borderColor: paymentMethod === 'MANUAL_UPI' ? Colors.primary : colors.border }
                      ]}
                      id="taxi-payment-upi-btn"
                    >
                      <Ionicons name="qr-code-outline" size={16} color={paymentMethod === 'MANUAL_UPI' ? Colors.primary : colors.text} />
                      <Text style={[styles.payMethodBtnText, paymentMethod === 'MANUAL_UPI' && { color: Colors.primary, fontFamily: FontFamily.bold }]}>
                        Manual UPI
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>

            {/* Request Ride CTA */}
            <TouchableOpacity
              onPress={handleBookRide}
              disabled={isBooking || isCalculatingRoute || !!routeError || !pickupCoords || !dropCoords || (!paymentSettings.cashEnabled && !paymentSettings.upiEnabled)}
              style={[styles.bookRideCta, (isBooking || isCalculatingRoute || !!routeError || !pickupCoords || !dropCoords || (!paymentSettings.cashEnabled && !paymentSettings.upiEnabled)) && { opacity: 0.6 }]}
              id="taxi-book-ride-cta-btn"
            >
              <LinearGradient colors={[Colors.primary, '#15803D']} style={styles.bookRideGradient}>
                {isBooking ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Ionicons name="paper-plane" size={18} color="#fff" />
                    <Text style={styles.bookRideText}>
                      {!paymentSettings.cashEnabled && !paymentSettings.upiEnabled
                        ? 'Payment methods currently unavailable'
                        : !pickupCoords
                        ? 'Set pickup location to continue'
                        : !dropCoords
                        ? 'Select destination to calculate fare'
                        : `Book ${selectedVehicle.name} (₹${activeFare.estimatedFare})`}
                    </Text>
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
          <View style={{ height: 40 }} />
        </ScrollView>
      )}

      {/* TAB 2: MY RIDES HISTORY */}
      {activeTab === 'history' && (
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {loadingRides ? (
            <View style={styles.loadingBox}>
              <ActivityIndicator size="large" color={Colors.primary} />
              <Text style={[styles.loadingText, { color: colors.text }]}>Loading your rides...</Text>
            </View>
          ) : myRides.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: colors.card }, Shadow.sm]}>
              <Ionicons name="car-sport-outline" size={48} color={Colors.textSecondary} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No Ride Bookings Yet</Text>
              <Text style={styles.emptySubtitle}>Book bike, auto or cab anytime across Rabkavi Banhatti.</Text>
              <TouchableOpacity onPress={() => setActiveTab('book')} style={styles.startBookingBtn}>
                <Text style={styles.startBookingBtnText}>Book a Ride Now ➔</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={{ gap: 12 }}>
              {myRides.map((ride) => {
                const isDelivered = ride.status === 'ride_completed' || ride.status === 'delivered';
                const isCancelled = ride.status === 'cancelled';
                const isActive = !isDelivered && !isCancelled;

                return (
                  <View key={ride.id} style={[styles.rideHistoryCard, { backgroundColor: colors.card }, Shadow.sm]}>
                    <View style={styles.rideHistoryHeader}>
                      <View>
                        <Text style={styles.rideHistoryId}>{ride.id}</Text>
                        <Text style={styles.rideHistoryDate}>
                          {ride.createdAt ? new Date(ride.createdAt).toLocaleString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recent'}
                        </Text>
                      </View>

                      <View style={[
                        styles.rideStatusBadge,
                        isActive && styles.badgeActive,
                        isDelivered && styles.badgeDelivered,
                        isCancelled && styles.badgeCancelled,
                      ]}>
                        <Text style={[
                          styles.rideStatusBadgeText,
                          isActive && { color: '#2563EB' },
                          isDelivered && { color: '#15803D' },
                          isCancelled && { color: '#DC2626' },
                        ]}>
                          {isActive ? '🟡 Active Ride' : isDelivered ? '✓ Completed' : '✕ Cancelled'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.rideRoutePreview}>
                      <View style={styles.routeItemRow}>
                        <Ionicons name="radio-button-on" size={14} color="#15803D" />
                        <Text style={[styles.routeAddressText, { color: colors.text }]} numberOfLines={1}>
                          {safeAddressString(ride.pickupAddress, 'Pickup Location')}
                        </Text>
                      </View>
                      <View style={styles.routeItemRow}>
                        <Ionicons name="location" size={14} color="#DC2626" />
                        <Text style={[styles.routeAddressText, { color: colors.text }]} numberOfLines={1}>
                          {safeAddressString(ride.dropAddress, 'Destination Drop')}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.rideFooterRow}>
                      <View>
                        <Text style={styles.rideVehicleTag}>{ride.vehicleType || 'AUTO'} • {ride.distanceKm || '3 km'}</Text>
                        <Text style={[styles.rideAmountText, { color: Colors.primary }]}>₹{ride.totalAmount || ride.estimatedFare}</Text>
                      </View>

                      <TouchableOpacity
                        onPress={() => router.push({
                          pathname: `/order-tracking/${encodeURIComponent(ride.id || ride.orderId)}`,
                          params: { id: ride.id || ride.orderId, orderId: ride.id || ride.orderId }
                        })}
                        style={styles.trackRideBtn}
                      >
                        <Text style={styles.trackRideBtnText}>
                          {isActive ? 'Track Live ➔' : 'View Receipt ➔'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
          <View style={{ height: 40 }} />
        </ScrollView>
      )}

      {/* GPS CONFIRMATION MODAL */}
      <Modal visible={gpsModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }, Shadow.lg]}>
            <View style={styles.modalHeader}>
              <View style={styles.gpsIconCircle}>
                <Ionicons name="navigate" size={24} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>Detected GPS Location</Text>
                <Text style={styles.modalSubtitle}>Accuracy: ~{detectedAddressTemp?.accuracy || 10}m radius</Text>
              </View>
            </View>

            <View style={[styles.detectedBox, { backgroundColor: isDark ? '#1E293B' : '#F8FAFC' }]}>
              <Text style={[styles.detectedText, { color: colors.text }]}>
                {detectedAddressTemp?.formatted}
              </Text>
            </View>

            {detectedAddressTemp?.lat && detectedAddressTemp?.lng && (
              <TouchableOpacity
                onPress={() => {
                  const url = getGoogleMapsUrl(detectedAddressTemp.lat, detectedAddressTemp.lng);
                  Linking.openURL(url).catch(() => {});
                }}
                style={styles.openMapsLink}
              >
                <Ionicons name="map-outline" size={14} color={Colors.primary} />
                <Text style={styles.openMapsLinkText}>View in Google Maps ➔</Text>
              </TouchableOpacity>
            )}

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                onPress={() => setGpsModalVisible(false)}
                style={[styles.modalCancelBtn, { borderColor: colors.border }]}
              >
                <Text style={[styles.modalCancelBtnText, { color: colors.textSecondary }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleConfirmGpsPickup}
                style={styles.modalConfirmBtn}
                id="taxi-confirm-gps-modal-btn"
              >
                <Text style={styles.modalConfirmBtnText}>Use as Pickup ✓</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* PICKUP ADDRESS SELECTOR MODAL */}
      <Modal visible={pickupModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlayBottom}>
          <View style={[styles.bottomSheetCard, { backgroundColor: colors.card }]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>📍 Set Pickup Location</Text>
              <TouchableOpacity onPress={() => setPickupModalOpen(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            {/* Manual input */}
            <View style={styles.manualInputWrap}>
              <TextInput
                style={[styles.modalInput, { color: colors.text, borderColor: colors.border }]}
                placeholder="Enter pickup address / landmark..."
                placeholderTextColor={Colors.textSecondary}
                value={manualPickupInput}
                onChangeText={setManualPickupInput}
              />
              <TouchableOpacity
                onPress={handleSaveManualPickup}
                disabled={isGeocodingManual}
                style={styles.saveManualBtn}
              >
                {isGeocodingManual ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.saveManualBtnText}>Set</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* 1. Quick Action: Current Hardware GPS (Pickup only) */}
            <View style={styles.sheetSection}>
              {/* Select on Interactive Map Button */}
              <TouchableOpacity
                onPress={() => {
                  setPickupModalOpen(false);
                  setMapPickerMode('pickup');
                  setShowMapPickerModal(true);
                }}
                style={[styles.savedAddrItem, { borderColor: '#10B981', backgroundColor: '#10B98115', marginBottom: 8 }]}
                id="taxi-pickup-open-map-btn"
                activeOpacity={0.8}
              >
                <Ionicons name="map" size={20} color="#10B981" />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.savedAddrType, { color: '#10B981', fontFamily: FontFamily.bold }]}>
                    📍 Select Pickup on Map
                  </Text>
                  <Text style={styles.savedAddrText} numberOfLines={1}>
                    Pin exact pickup spot on interactive town map
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#10B981" />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  handleDetectCurrentLocation(false);
                }}
                disabled={isDetectingGps}
                style={[styles.savedAddrItem, { borderColor: Colors.primary + '40', backgroundColor: Colors.primary + '08' }]}
                id="taxi-booking-modal-use-gps-btn"
              >
                {isDetectingGps ? (
                  <ActivityIndicator size="small" color={Colors.primary} />
                ) : (
                  <Ionicons name="locate" size={20} color={Colors.primary} />
                )}
                <View style={{ flex: 1 }}>
                  <Text style={[styles.savedAddrType, { color: Colors.primary, fontFamily: FontFamily.bold }]}>📍 Use Current Device GPS</Text>
                  <Text style={styles.savedAddrText} numberOfLines={1}>
                    {isDetectingGps ? 'Acquiring satellite lock...' : gpsAccuracy ? `High Accuracy GPS (±${gpsAccuracy}m)` : 'Capture real-time satellite coordinates'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={Colors.primary} />
              </TouchableOpacity>
              {gpsErrorState && (
                <View style={{ marginTop: 6, padding: 8, borderRadius: BorderRadius.md, backgroundColor: isDark ? '#3B1219' : '#FEF2F2', borderWidth: 1, borderColor: '#FCA5A5' }}>
                  <Text style={{ fontSize: 11, color: '#DC2626', fontFamily: FontFamily.medium }}>
                    {gpsErrorState}
                  </Text>
                </View>
              )}
            </View>

            {/* 2. User Saved Addresses */}
            <View style={styles.sheetSection}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={styles.sheetSectionTitle}>🏠 Saved Addresses:</Text>
                <TouchableOpacity onPress={() => { setPickupModalOpen(false); router.push('/addresses'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="add-circle-outline" size={16} color={Colors.primary} />
                  <Text style={{ fontFamily: FontFamily.semiBold, fontSize: FontSize.xs, color: Colors.primary }}>+ Add Address</Text>
                </TouchableOpacity>
              </View>
              {savedAddresses && savedAddresses.length > 0 ? (
                savedAddresses.map((addr, idx) => (
                  <TouchableOpacity
                    key={addr.addressId || addr.id || idx}
                    onPress={() => handleSelectSavedAddress(addr, true)}
                    style={[styles.savedAddrItem, { borderColor: colors.border }]}
                  >
                    <Ionicons name={addr.type === 'work' ? 'briefcase' : 'home'} size={18} color={Colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.savedAddrType, { color: colors.text }]}>{addr.label || addr.type || 'Saved Address'}</Text>
                      <Text style={styles.savedAddrText} numberOfLines={1}>{addr.formattedAddress || addr.address || addr.streetAddress}</Text>
                    </View>
                  </TouchableOpacity>
                ))
              ) : (
                <View style={{ paddingVertical: 12, paddingHorizontal: 16, borderRadius: BorderRadius.md, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' }}>
                  <Text style={{ fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: colors.textSecondary }}>No saved addresses yet</Text>
                  <TouchableOpacity onPress={() => { setPickupModalOpen(false); router.push('/addresses'); }} style={{ marginTop: 6 }}>
                    <Text style={{ fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: Colors.primary }}>[+ Add Address]</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>


          </View>
        </View>
      </Modal>

      {/* DROP ADDRESS SELECTOR MODAL */}
      <Modal visible={dropModalOpen} transparent animationType="slide">
        <View style={styles.modalOverlayBottom}>
          <View style={[styles.bottomSheetCard, { backgroundColor: colors.card }]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>🏁 Set Destination (Drop)</Text>
              <TouchableOpacity onPress={() => setDropModalOpen(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            {/* Manual input */}
            <View style={styles.manualInputWrap}>
              <TextInput
                style={[styles.modalInput, { color: colors.text, borderColor: colors.border }]}
                placeholder="Enter destination / landmark..."
                placeholderTextColor={Colors.textSecondary}
                value={manualDropInput}
                onChangeText={setManualDropInput}
              />
              <TouchableOpacity
                onPress={handleSaveManualDrop}
                disabled={isGeocodingManual}
                style={styles.saveManualBtn}
              >
                {isGeocodingManual ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.saveManualBtnText}>Set</Text>
                )}
              </TouchableOpacity>
            </View>

            {/* Select on Interactive Map Button */}
            <View style={styles.sheetSection}>
              <TouchableOpacity
                onPress={() => {
                  setDropModalOpen(false);
                  setMapPickerMode('drop');
                  setShowMapPickerModal(true);
                }}
                style={[styles.savedAddrItem, { borderColor: '#DC2626', backgroundColor: '#DC262615', marginBottom: 8 }]}
                id="taxi-drop-open-map-btn"
                activeOpacity={0.8}
              >
                <Ionicons name="map" size={20} color="#DC2626" />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.savedAddrType, { color: '#DC2626', fontFamily: FontFamily.bold }]}>
                    📍 Select Destination on Map
                  </Text>
                  <Text style={styles.savedAddrText} numberOfLines={1}>
                    Pin destination spot on interactive town map
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#DC2626" />
              </TouchableOpacity>
            </View>

            {/* 1. User Saved Addresses */}
            <View style={styles.sheetSection}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={styles.sheetSectionTitle}>🏠 Saved Addresses:</Text>
                <TouchableOpacity onPress={() => { setDropModalOpen(false); router.push('/addresses'); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="add-circle-outline" size={16} color={Colors.primary} />
                  <Text style={{ fontFamily: FontFamily.semiBold, fontSize: FontSize.xs, color: Colors.primary }}>+ Add Address</Text>
                </TouchableOpacity>
              </View>
              {savedAddresses && savedAddresses.length > 0 ? (
                savedAddresses.map((addr, idx) => (
                  <TouchableOpacity
                    key={addr.addressId || addr.id || idx}
                    onPress={() => handleSelectSavedAddress(addr, false)}
                    style={[styles.savedAddrItem, { borderColor: colors.border }]}
                  >
                    <Ionicons name={addr.type === 'work' ? 'briefcase' : 'home'} size={18} color={Colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.savedAddrType, { color: colors.text }]}>{addr.label || addr.type || 'Saved Address'}</Text>
                      <Text style={styles.savedAddrText} numberOfLines={1}>{addr.formattedAddress || addr.address || addr.streetAddress}</Text>
                    </View>
                  </TouchableOpacity>
                ))
              ) : (
                <View style={{ paddingVertical: 12, paddingHorizontal: 16, borderRadius: BorderRadius.md, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' }}>
                  <Text style={{ fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: colors.textSecondary }}>No saved addresses yet</Text>
                  <TouchableOpacity onPress={() => { setDropModalOpen(false); router.push('/addresses'); }} style={{ marginTop: 6 }}>
                    <Text style={{ fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: Colors.primary }}>[+ Add Address]</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>


          </View>
        </View>
      </Modal>

      {/* Central Interactive Map Picker Modal */}
      <LocationMapPickerModal
        visible={showMapPickerModal}
        onClose={() => setShowMapPickerModal(false)}
        onSelectLocation={handleLocationPickedOnMap}
        title={mapPickerMode === 'pickup' ? '📍 Select Pickup Location on Map' : '🏁 Select Destination (Drop) on Map'}
        mode={mapPickerMode}
        initialCoords={
          mapPickerMode === 'pickup'
            ? (pickupCoords?.lat && pickupCoords?.lng ? { latitude: pickupCoords.lat, longitude: pickupCoords.lng } : null)
            : (dropCoords?.lat && dropCoords?.lng ? { latitude: dropCoords.lat, longitude: dropCoords.lng } : null)
        }
        initialAddress={mapPickerMode === 'pickup' ? pickupText : dropText}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  backBtn: {
    padding: 6,
    marginRight: 8,
    borderRadius: 8,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  brandingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  brandingText: {
    fontSize: 10,
    fontFamily: FontFamily.bold,
    color: '#10B981',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  headerTitle: {
    fontSize: FontSize.lg,
    fontFamily: FontFamily.bold,
  },
  tabSwitcher: {
    flexDirection: 'row',
    borderRadius: BorderRadius.full,
    padding: 3,
  },
  tabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  tabBtnActive: {
    backgroundColor: Colors.primary,
  },
  tabBtnText: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.medium,
    color: Colors.textSecondary,
  },
  tabBtnTextActive: {
    color: '#fff',
    fontFamily: FontFamily.bold,
  },
  content: {
    flex: 1,
    padding: Spacing.base,
  },
  card: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.base,
    marginBottom: 14,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: FontSize.base,
    fontFamily: FontFamily.bold,
  },
  gpsAutoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#15803D',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  gpsAutoBtnText: {
    color: '#fff',
    fontSize: 11,
    fontFamily: FontFamily.bold,
  },
  locationBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  locationIconWrapGreen: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationIconWrapRed: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  locationLabel: {
    fontSize: 10,
    fontFamily: FontFamily.bold,
    color: Colors.textSecondary,
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  locationValueText: {
    fontSize: FontSize.sm,
    fontFamily: FontFamily.medium,
  },
  changeBtn: {
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.base,
  },
  changeBtnText: {
    fontSize: 11,
    fontFamily: FontFamily.medium,
    color: Colors.primary,
  },
  routeDividerLine: {
    paddingLeft: 16,
    paddingVertical: 4,
  },
  dashedLine: {
    height: 16,
    borderLeftWidth: 2,
    borderStyle: 'dashed',
  },
  quickLandmarksWrap: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
  },
  quickLandmarksTitle: {
    fontSize: 11,
    fontFamily: FontFamily.bold,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  landmarkScroll: {
    gap: 8,
    paddingBottom: 2,
  },
  landmarkChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  landmarkChipText: {
    fontSize: 11,
    fontFamily: FontFamily.medium,
  },
  routeStatusLoading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#EFF6FF',
    padding: 10,
    borderRadius: BorderRadius.lg,
    marginBottom: 12,
  },
  routeStatusLoadingText: {
    fontSize: 12,
    color: '#2563EB',
    fontFamily: FontFamily.medium,
  },
  routeStatusError: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    padding: 10,
    borderRadius: BorderRadius.lg,
    marginBottom: 12,
  },
  routeStatusErrorText: {
    fontSize: 12,
    color: '#DC2626',
    fontFamily: FontFamily.medium,
  },
  vehicleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
  },
  vehicleCardActive: {
    borderColor: Colors.primary,
  },
  vehicleIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.04)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  vehicleName: {
    fontSize: FontSize.base,
    fontFamily: FontFamily.bold,
  },
  activePill: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  activePillText: {
    color: '#fff',
    fontSize: 9,
    fontFamily: FontFamily.bold,
  },
  vehicleSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  vehicleFare: {
    fontSize: FontSize.lg,
    fontFamily: FontFamily.bold,
    color: Colors.text,
  },
  vehicleDistInfo: {
    fontSize: 10,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  estimatedBadge: {
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  estimatedBadgeText: {
    color: '#059669',
    fontSize: 10,
    fontFamily: FontFamily.bold,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
  },
  summaryLabel: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    fontFamily: FontFamily.regular,
  },
  summaryVal: {
    fontSize: FontSize.sm,
    fontFamily: FontFamily.semiBold,
  },
  paymentSection: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
  },
  paymentSectionTitle: {
    fontSize: 11,
    fontFamily: FontFamily.bold,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  paymentButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  payMethodBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
  },
  payMethodBtnActive: {
    backgroundColor: 'rgba(21,128,61,0.06)',
  },
  payMethodBtnText: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.medium,
    color: Colors.textSecondary,
  },
  bookRideCta: {
    marginTop: 16,
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    ...Shadow.md,
  },
  bookRideGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  bookRideText: {
    color: '#fff',
    fontSize: FontSize.base,
    fontFamily: FontFamily.bold,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 14,
  },
  gpsIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#15803D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontSize: FontSize.base,
    fontFamily: FontFamily.bold,
  },
  modalSubtitle: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  detectedBox: {
    padding: 12,
    borderRadius: BorderRadius.lg,
    marginBottom: 12,
  },
  detectedText: {
    fontSize: FontSize.sm,
    fontFamily: FontFamily.medium,
    lineHeight: 20,
  },
  openMapsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 16,
  },
  openMapsLinkText: {
    fontSize: 12,
    color: Colors.primary,
    fontFamily: FontFamily.medium,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
  },
  modalCancelBtnText: {
    fontSize: FontSize.sm,
    fontFamily: FontFamily.medium,
  },
  modalConfirmBtn: {
    flex: 1.5,
    backgroundColor: '#15803D',
    paddingVertical: 10,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
  },
  modalConfirmBtnText: {
    color: '#fff',
    fontSize: FontSize.sm,
    fontFamily: FontFamily.bold,
  },
  modalOverlayBottom: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  bottomSheetCard: {
    borderTopLeftRadius: BorderRadius.xxl,
    borderTopRightRadius: BorderRadius.xxl,
    padding: Spacing.lg,
    maxHeight: '80%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: FontSize.lg,
    fontFamily: FontFamily.bold,
  },
  manualInputWrap: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  modalInput: {
    flex: 1,
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: FontSize.sm,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
  },
  saveManualBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    borderRadius: BorderRadius.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveManualBtnText: {
    color: '#fff',
    fontSize: FontSize.sm,
    fontFamily: FontFamily.bold,
  },
  sheetSection: {
    marginTop: 12,
  },
  sheetSectionTitle: {
    fontSize: 12,
    fontFamily: FontFamily.bold,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  savedAddrItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    marginBottom: 8,
  },
  savedAddrType: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.bold,
  },
  savedAddrText: {
    fontSize: 11,
    color: Colors.textSecondary,
  },
  landmarkGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  landmarkGridBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderRadius: BorderRadius.full,
  },
  landmarkGridText: {
    fontSize: 11,
    fontFamily: FontFamily.medium,
  },
  loadingBox: {
    paddingVertical: 40,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: FontSize.sm,
    fontFamily: FontFamily.medium,
  },
  emptyBox: {
    padding: 30,
    borderRadius: BorderRadius.xl,
    alignItems: 'center',
    textAlign: 'center',
    marginTop: 20,
  },
  emptyTitle: {
    fontSize: FontSize.lg,
    fontFamily: FontFamily.bold,
    marginTop: 12,
  },
  emptySubtitle: {
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
  },
  startBookingBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.full,
  },
  startBookingBtnText: {
    color: '#fff',
    fontSize: FontSize.sm,
    fontFamily: FontFamily.bold,
  },
  rideHistoryCard: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.base,
  },
  rideHistoryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  rideHistoryId: {
    fontSize: FontSize.sm,
    fontFamily: FontFamily.bold,
    color: Colors.primary,
  },
  rideHistoryDate: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  rideStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  badgeActive: {
    backgroundColor: '#DBEAFE',
  },
  badgeDelivered: {
    backgroundColor: '#DCFCE7',
  },
  badgeCancelled: {
    backgroundColor: '#FEE2E2',
  },
  rideStatusBadgeText: {
    fontSize: 10,
    fontFamily: FontFamily.bold,
  },
  rideRoutePreview: {
    gap: 6,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
  },
  routeItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  routeAddressText: {
    fontSize: 12,
    fontFamily: FontFamily.medium,
    flex: 1,
  },
  rideFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 10,
  },
  rideVehicleTag: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontFamily: FontFamily.medium,
  },
  rideAmountText: {
    fontSize: FontSize.base,
    fontFamily: FontFamily.bold,
    marginTop: 2,
  },
  trackRideBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  trackRideBtnText: {
    color: '#fff',
    fontSize: 11,
    fontFamily: FontFamily.bold,
  },
  gpsDetectingBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: 10,
  },
  gpsDetectingText: {
    fontSize: 12,
    fontFamily: FontFamily.medium,
  },
  gpsErrorBanner: {
    padding: 12,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: 10,
  },
  gpsErrorTitle: {
    fontSize: 13,
    fontFamily: FontFamily.bold,
    color: '#DC2626',
  },
  gpsErrorDesc: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 3,
    lineHeight: 16,
  },
  retryGpsBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.md,
  },
  retryGpsBtnText: {
    color: '#fff',
    fontSize: 12,
    fontFamily: FontFamily.bold,
  },
  chooseManualBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  chooseManualBtnText: {
    fontSize: 12,
    fontFamily: FontFamily.medium,
  },
});
