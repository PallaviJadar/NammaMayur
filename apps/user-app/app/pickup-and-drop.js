import React, { useState, useEffect, useCallback, useMemo } from 'react';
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
  StatusBar,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { Toast } from '../components/ui/Toast';
import { useAuth } from '../context/AuthContext';
import { usePlatformStatus } from '../context/PlatformStatusContext';
import Haptics from '../utils/haptics.js';
import {
  PARCEL_CATEGORIES,
  PARCEL_SIZES,
  PARCEL_VEHICLES,
  calculateParcelFare,
  createParcelRequest,
  listenToCustomerParcelOrders,
} from '@fooddelivery/shared/services/parcelService';
import { safeAddressString } from '@fooddelivery/shared/services/addressService';
import {
  calculateCoordDistance,
} from '@fooddelivery/shared/services/taxiService';
import {
  getCurrentDeviceLocation,
  formatAccuracyDescription,
} from '@fooddelivery/shared/services/deviceLocationService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import {
  reverseGeocodeCoords,
  forwardGeocodeAddress,
} from '@fooddelivery/shared/services/geocodingService';
import {
  isValidCoordinate,
  normalizeCoordinates,
} from '@fooddelivery/shared/services/firestoreSanitizer';
import {
  listenToServicePaymentSettings,
  PAYMENT_SERVICE_KEYS,
  DEFAULT_SERVICE_PAYMENT_CONFIGS,
} from '@fooddelivery/shared/services/paymentSettingsService';
import LocationMapPickerModal from '@fooddelivery/shared/components/LocationMapPickerModal';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function PickupAndDropScreen() {
  const { user } = useAuth();
  const { colors, isDark } = useTheme();
  const { checkTransactionAllowed } = usePlatformStatus();

  const [activeTab, setActiveTab] = useState('book'); // 'book' | 'history'

  // Pickup Details State
  const [pickupAddress, setPickupAddress] = useState('');
  const [pickupCoords, setPickupCoords] = useState(null);
  const [senderName, setSenderName] = useState(user?.displayName || '');
  const [senderPhone, setSenderPhone] = useState(user?.phoneNumber || user?.phone || '');
  const [pickupInstructions, setPickupInstructions] = useState('');

  // Drop Details State
  const [dropAddress, setDropAddress] = useState('');
  const [dropCoords, setDropCoords] = useState(null);
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [dropInstructions, setDropInstructions] = useState('');

  // Package Details State
  const [selectedCategory, setSelectedCategory] = useState(PARCEL_CATEGORIES[0]);
  const [selectedSize, setSelectedSize] = useState(PARCEL_SIZES[0]);
  const [parcelDescription, setParcelDescription] = useState('');

  // Vehicle & Fare State
  const [selectedVehicle, setSelectedVehicle] = useState(PARCEL_VEHICLES[0]);
  const [estimatedDistanceKm, setEstimatedDistanceKm] = useState(2.5);
  const [paymentSettings, setPaymentSettings] = useState(DEFAULT_SERVICE_PAYMENT_CONFIGS[PAYMENT_SERVICE_KEYS.PICKUP_DROP]);
  const [paymentMethod, setPaymentMethod] = useState('COD'); // 'COD' | 'MANUAL_UPI'
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [mapPickerTarget, setMapPickerTarget] = useState(null); // 'pickup' | 'drop' | null

  // History / Active Orders State
  const [parcelOrders, setParcelOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(false);



  // Real-Time Payment Settings for Pickup & Drop
  useEffect(() => {
    let isMounted = true;
    const unsub = listenToServicePaymentSettings(PAYMENT_SERVICE_KEYS.PICKUP_DROP, (settings) => {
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
      unsub();
    };
  }, []);

  // Auto-detect GPS on mount for pickup
  useEffect(() => {
    let isMounted = true;
    async function initGps() {
      setIsDetectingGps(true);
      try {
        const res = await getCurrentDeviceLocation();
        if (res?.success && res?.coords && isMounted) {
          const lat = res.coords.latitude;
          const lng = res.coords.longitude;
          if (isValidCoordinate(lat, lng)) {
            setPickupCoords({ lat, lng });
            const geo = await reverseGeocodeCoords(lat, lng);
            if (geo && geo.formattedAddress && isMounted) {
              setPickupAddress(geo.formattedAddress);
            }
          }
        }
      } catch (err) {
        console.warn('[PickupDrop] GPS initial detection note:', err?.message);
      } finally {
        if (isMounted) setIsDetectingGps(false);
      }
    }
    initGps();
    return () => { isMounted = false; };
  }, []);

  // Listen to Customer Parcel Orders
  useEffect(() => {
    if (!user?.uid) return;
    setLoadingOrders(true);
    const unsub = listenToCustomerParcelOrders(user.uid, (orders) => {
      setParcelOrders(orders || []);
      setLoadingOrders(false);
    });
    return () => unsub();
  }, [user?.uid]);

  // Recalculate Distance when coords change
  useEffect(() => {
    if (pickupCoords && dropCoords) {
      const dist = calculateCoordDistance(
        pickupCoords.lat,
        pickupCoords.lng,
        dropCoords.lat,
        dropCoords.lng
      );
      if (dist && dist > 0) {
        setEstimatedDistanceKm(Math.max(0.8, Number(dist.toFixed(1))));
      }
    }
  }, [pickupCoords, dropCoords]);

  // Dynamic Fare
  const calculatedFare = useMemo(() => {
    return calculateParcelFare(estimatedDistanceKm, selectedVehicle.id, selectedSize.id);
  }, [estimatedDistanceKm, selectedVehicle.id, selectedSize.id]);

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    safeGoBack(router, '/(tabs)');
  };

  const handleUseCurrentGps = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    setIsDetectingGps(true);
    try {
      const res = await getCurrentDeviceLocation({ highAccuracy: true, timeoutMs: 15000 });
      if (res?.success && res?.coords) {
        const lat = res.coords.latitude;
        const lng = res.coords.longitude;
        const accuracy = res.coords.accuracy || 15;
        if (isValidCoordinate(lat, lng)) {
          setPickupCoords({ lat, lng, latitude: lat, longitude: lng, accuracy });
          const geo = await reverseGeocodeCoords(lat, lng);
          if (geo && geo.formattedAddress) {
            setPickupAddress(geo.formattedAddress);
            Toast.success(`📍 Real GPS detected (±${accuracy}m)`);
          } else {
            setPickupAddress(`Location (${lat.toFixed(4)}°, ${lng.toFixed(4)}°)`);
            Toast.success(`📍 Real GPS detected (±${accuracy}m)`);
          }
        } else {
          Toast.error('Invalid GPS coordinates received from device');
        }
      } else {
        Toast.error(res?.message || 'Could not detect GPS location. You can select a landmark or enter address.');
      }
    } catch (err) {
      Toast.error('Could not detect GPS location. You can select a landmark or enter address.');
    } finally {
      setIsDetectingGps(false);
    }
  };



  const handleCreateRequest = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);

    if (isSubmitting) return;

    // 0. Global Platform Operating Status Validation
    const platformCheck = checkTransactionAllowed('parcel orders');
    if (!platformCheck.allowed) {
      Alert.alert(
        platformCheck.title || 'NammaMayur is Closed',
        platformCheck.message || 'NammaMayur is currently closed. Pickup & Drop requests will resume during operating hours.',
        [{ text: 'OK' }]
      );
      return;
    }

    const cashOk = paymentSettings.cashEnabled !== false;
    const upiOk = paymentSettings.upiEnabled !== false;
    if (!cashOk && !upiOk) {
      Toast.error('No payment methods are currently available for this service. Please try again later.');
      return;
    }
    if (paymentMethod === 'COD' && !cashOk) {
      Toast.error('Cash on Delivery is currently disabled for Pickup & Drop.');
      return;
    }
    if (paymentMethod === 'MANUAL_UPI' && !upiOk) {
      Toast.error('Manual UPI is currently disabled for Pickup & Drop.');
      return;
    }

    if (!pickupAddress.trim() || !dropAddress.trim()) {
      Toast.error('Please enter complete pickup and drop addresses');
      return;
    }
    if (!dropAddress.trim()) {
      Toast.error('Please enter drop destination');
      return;
    }
    if (!receiverPhone.trim() || receiverPhone.replace(/\D/g, '').length < 10) {
      Toast.error('Please enter valid 10-digit recipient phone number');
      return;
    }

    setIsSubmitting(true);
    try {
      let finalPickupCoords = normalizeCoordinates(pickupCoords);
      let finalDropCoords = normalizeCoordinates(dropCoords);

      if (!finalPickupCoords && pickupAddress.trim()) {
        try {
          const fwd = await forwardGeocodeAddress(pickupAddress.trim());
          if (fwd?.success && isValidCoordinate(fwd.lat, fwd.lng)) {
            finalPickupCoords = { lat: fwd.lat, lng: fwd.lng };
          }
        } catch (e) {}
      }

      if (!finalDropCoords && dropAddress.trim()) {
        try {
          const fwd = await forwardGeocodeAddress(dropAddress.trim());
          if (fwd?.success && isValidCoordinate(fwd.lat, fwd.lng)) {
            finalDropCoords = { lat: fwd.lat, lng: fwd.lng };
          }
        } catch (e) {}
      }

      if (!finalPickupCoords || !isValidCoordinate(finalPickupCoords.lat, finalPickupCoords.lng)) {
        Toast.error('Please pinpoint pickup location on the map');
        setIsSubmitting(false);
        return;
      }

      if (!finalDropCoords || !isValidCoordinate(finalDropCoords.lat, finalDropCoords.lng)) {
        Toast.error('Please pinpoint drop destination on the map');
        setIsSubmitting(false);
        return;
      }

      const payload = {
        customerId: user?.uid || 'cust_guest',
        customerName: senderName || user?.displayName || 'Customer',
        customerPhone: senderPhone || user?.phoneNumber || '',
        senderName: senderName || user?.displayName || 'Sender',
        senderPhone: senderPhone || user?.phoneNumber || '',
        pickupAddress: pickupAddress.trim(),
        pickupCoords: finalPickupCoords,
        pickupInstructions: pickupInstructions.trim(),
        dropAddress: dropAddress.trim(),
        dropCoords: finalDropCoords,
        receiverName: receiverName.trim() || 'Recipient',
        receiverPhone: receiverPhone.trim(),
        dropInstructions: dropInstructions.trim(),
        category: selectedCategory.name,
        description: parcelDescription.trim() || selectedCategory.name,
        sizeId: selectedSize.id,
        vehicleId: selectedVehicle.id,
        distanceKm: estimatedDistanceKm,
        paymentMethod,
        paymentStatus: 'pending',
      };

      const created = await createParcelRequest(payload);
      Toast.success(`Parcel order placed! Tracking: ${created.id}`);
      setActiveTab('history');
      // Reset optional fields
      setReceiverName('');
      setReceiverPhone('');
      setParcelDescription('');
      setDropInstructions('');
    } catch (err) {
      console.error('[PickupDrop] Submit error:', err);
      Toast.error(err?.message || 'Failed to place parcel request');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.card }, Shadow.sm]}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerRow}>
            <TouchableOpacity
              onPress={handleBack}
              style={styles.backBtn}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              id="pickup-drop-back-btn"
            >
              <Ionicons name="arrow-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={[styles.headerTitle, { color: colors.text }]}>Pickup & Drop</Text>
              <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>City Parcel & Courier Service • Banahatti</Text>
            </View>
          </View>

          {/* Top Switcher Tabs */}
          <View style={styles.tabsRow}>
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setActiveTab('book');
              }}
              style={[
                styles.tabBtn,
                activeTab === 'book' && { backgroundColor: Colors.primary },
              ]}
              activeOpacity={0.8}
            >
              <Ionicons name="send" size={14} color={activeTab === 'book' ? '#fff' : colors.textSecondary} />
              <Text style={[styles.tabBtnText, { color: activeTab === 'book' ? '#fff' : colors.textSecondary }]}>
                Send Package
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                setActiveTab('history');
              }}
              style={[
                styles.tabBtn,
                activeTab === 'history' && { backgroundColor: Colors.primary },
              ]}
              activeOpacity={0.8}
            >
              <Ionicons name="list" size={14} color={activeTab === 'history' ? '#fff' : colors.textSecondary} />
              <Text style={[styles.tabBtnText, { color: activeTab === 'history' ? '#fff' : colors.textSecondary }]}>
                My Deliveries ({parcelOrders.length})
              </Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>

      {/* Tab 1: Book / Send Package */}
      {activeTab === 'book' ? (
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {/* Hero Banner */}
          <View style={styles.heroBanner}>
            <LinearGradient
              colors={['#0284C7', '#0369A1']}
              style={styles.heroGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.heroHeadline}>Doorstep Courier in Banahatti</Text>
                <Text style={styles.heroSubtext}>Send keys, tiffins, medicines, or parcels with live OTP verification.</Text>
              </View>
              <View style={styles.heroEmojiWrap}>
                <Text style={{ fontSize: 28 }}>📦</Text>
              </View>
            </LinearGradient>
          </View>

          {/* Section 1: Pickup Location */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.iconCircle, { backgroundColor: 'rgba(16,185,129,0.12)' }]}>
                <Ionicons name="location" size={16} color="#10B981" />
              </View>
              <Text style={[styles.cardTitle, { color: colors.text }]}>1. Pickup Details</Text>
              <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                <TouchableOpacity
                  onPress={() => setMapPickerTarget('pickup')}
                  style={[styles.gpsActionBtn, { backgroundColor: 'rgba(56, 189, 248, 0.12)' }]}
                  id="pickup-open-map-picker-btn"
                >
                  <Ionicons name="map-outline" size={12} color="#38BDF8" />
                  <Text style={[styles.gpsActionText, { color: '#38BDF8' }]}>Pin on Map</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleUseCurrentGps}
                  disabled={isDetectingGps}
                  style={styles.gpsActionBtn}
                  id="pickup-use-gps-btn"
                >
                  <Ionicons name="locate" size={12} color={Colors.primary} />
                  <Text style={styles.gpsActionText}>{isDetectingGps ? 'Locating...' : 'Use GPS'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.formGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Pickup Address *</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#F9FAFB' }]}
                placeholder="Enter sender house/shop address in Banahatti"
                placeholderTextColor={colors.textSecondary}
                value={pickupAddress}
                onChangeText={setPickupAddress}
              />
            </View>

            <View style={styles.rowTwoCols}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Sender Name</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#F9FAFB' }]}
                  placeholder="Your Name"
                  placeholderTextColor={colors.textSecondary}
                  value={senderName}
                  onChangeText={setSenderName}
                />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Sender Phone</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#F9FAFB' }]}
                  placeholder="Mobile No."
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="phone-pad"
                  value={senderPhone}
                  onChangeText={setSenderPhone}
                />
              </View>
            </View>


          </View>

          {/* Section 2: Drop Location */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.iconCircle, { backgroundColor: 'rgba(239,68,68,0.12)' }]}>
                <Ionicons name="navigate" size={16} color="#EF4444" />
              </View>
              <Text style={[styles.cardTitle, { color: colors.text }]}>2. Drop Destination</Text>
              <TouchableOpacity
                onPress={() => setMapPickerTarget('drop')}
                style={[styles.gpsActionBtn, { backgroundColor: 'rgba(56, 189, 248, 0.12)' }]}
                id="drop-open-map-picker-btn"
              >
                <Ionicons name="map-outline" size={12} color="#38BDF8" />
                <Text style={[styles.gpsActionText, { color: '#38BDF8' }]}>Pin on Map</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.formGroup}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Drop Address *</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#F9FAFB' }]}
                placeholder="Enter recipient delivery address in Banahatti"
                placeholderTextColor={colors.textSecondary}
                value={dropAddress}
                onChangeText={setDropAddress}
              />
            </View>

            <View style={styles.rowTwoCols}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Recipient Name</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#F9FAFB' }]}
                  placeholder="Recipient Name"
                  placeholderTextColor={colors.textSecondary}
                  value={receiverName}
                  onChangeText={setReceiverName}
                />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Recipient Phone *</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#F9FAFB' }]}
                  placeholder="10-digit Mobile"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="phone-pad"
                  maxLength={10}
                  value={receiverPhone}
                  onChangeText={setReceiverPhone}
                />
              </View>
            </View>


          </View>

          {/* Section 3: Package Category & Size */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.iconCircle, { backgroundColor: 'rgba(2,132,199,0.12)' }]}>
                <Ionicons name="cube" size={16} color="#0284C7" />
              </View>
              <Text style={[styles.cardTitle, { color: colors.text }]}>3. Package Information</Text>
            </View>

            <Text style={[styles.inputLabel, { color: colors.textSecondary, marginBottom: 6 }]}>Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 4 }}>
              {PARCEL_CATEGORIES.map((cat) => {
                const isSelected = selectedCategory.id === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSelectedCategory(cat);
                    }}
                    style={[
                      styles.categoryChip,
                      { backgroundColor: isSelected ? '#0284C7' : colors.background, borderColor: isSelected ? '#0284C7' : colors.border },
                    ]}
                  >
                    <Text style={{ fontSize: 13 }}>{cat.emoji}</Text>
                    <Text style={[styles.categoryChipText, { color: isSelected ? '#fff' : colors.text }]}>{cat.name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <Text style={[styles.inputLabel, { color: colors.textSecondary, marginTop: 12, marginBottom: 6 }]}>Package Weight / Size</Text>
            <View style={styles.sizesRow}>
              {PARCEL_SIZES.map((size) => {
                const isSelected = selectedSize.id === size.id;
                return (
                  <TouchableOpacity
                    key={size.id}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSelectedSize(size);
                    }}
                    style={[
                      styles.sizePill,
                      { backgroundColor: isSelected ? 'rgba(2,132,199,0.12)' : colors.background, borderColor: isSelected ? '#0284C7' : colors.border },
                    ]}
                  >
                    <Text style={[styles.sizeName, { color: isSelected ? '#0284C7' : colors.text }]}>{size.name}</Text>
                    <Text style={[styles.sizeSub, { color: colors.textSecondary }]}>{size.sub}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={[styles.formGroup, { marginTop: 12 }]}>
              <Text style={[styles.inputLabel, { color: colors.textSecondary }]}>Description (Optional)</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: isDark ? 'rgba(255,255,255,0.03)' : '#F9FAFB' }]}
                placeholder="e.g. Office files, Stainless tiffin box, Laptop charger"
                placeholderTextColor={colors.textSecondary}
                value={parcelDescription}
                onChangeText={setParcelDescription}
              />
            </View>
          </View>

          {/* Section 4: Vehicle Selection & Fare Breakdown */}
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
            <View style={styles.cardHeaderRow}>
              <View style={[styles.iconCircle, { backgroundColor: 'rgba(245,158,11,0.12)' }]}>
                <Ionicons name="bicycle" size={16} color="#F59E0B" />
              </View>
              <Text style={[styles.cardTitle, { color: colors.text }]}>4. Delivery Partner Vehicle</Text>
            </View>

            <View style={{ gap: 8, marginTop: 4 }}>
              {PARCEL_VEHICLES.map((veh) => {
                const isSelected = selectedVehicle.id === veh.id;
                const fare = calculateParcelFare(estimatedDistanceKm, veh.id, selectedSize.id);
                return (
                  <TouchableOpacity
                    key={veh.id}
                    onPress={() => {
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                      setSelectedVehicle(veh);
                    }}
                    style={[
                      styles.vehicleOptionCard,
                      { backgroundColor: isSelected ? 'rgba(2,132,199,0.08)' : colors.background, borderColor: isSelected ? '#0284C7' : colors.border },
                    ]}
                  >
                    <Text style={{ fontSize: 24 }}>{veh.emoji}</Text>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[styles.vehicleName, { color: colors.text }]}>{veh.name}</Text>
                      <Text style={[styles.vehicleCapacity, { color: colors.textSecondary }]}>{veh.capacity}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={[styles.vehicleFare, { color: '#0284C7' }]}>₹{fare.totalFare}</Text>
                      <Text style={[styles.vehicleEta, { color: colors.textSecondary }]}>~15 mins</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Fare Breakdown Box */}
            <View style={[styles.fareBreakdownBox, { backgroundColor: isDark ? 'rgba(255,255,255,0.04)' : '#F3F4F6' }]}>
              <View style={styles.fareRow}>
                <Text style={[styles.fareLabel, { color: colors.textSecondary }]}>Base Fare ({calculatedFare.distanceKm} km)</Text>
                <Text style={[styles.fareVal, { color: colors.text }]}>₹{calculatedFare.baseFare + calculatedFare.distanceFare}</Text>
              </View>
              {calculatedFare.sizeSurcharge > 0 && (
                <View style={styles.fareRow}>
                  <Text style={[styles.fareLabel, { color: colors.textSecondary }]}>Weight/Size Tier</Text>
                </View>
              )}
              <View style={[styles.fareDivider, { backgroundColor: colors.border }]} />
              <View style={styles.fareRow}>
                <Text style={[styles.fareTotalLabel, { color: colors.text }]}>Estimated Courier Total</Text>
                <Text style={[styles.fareTotalVal, { color: Colors.primary }]}>₹{calculatedFare.totalFare}</Text>
              </View>
            </View>

            {/* Payment Method Selector */}
            <View style={{ marginTop: 14 }}>
              <Text style={[styles.formLabel, { color: colors.text, marginBottom: 8 }]}>Payment Preference:</Text>
              {(!paymentSettings.cashEnabled && !paymentSettings.upiEnabled) ? (
                <View style={{ backgroundColor: 'rgba(239,68,68,0.1)', padding: 10, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name="alert-circle-outline" size={20} color="#EF4444" />
                  <Text style={{ color: colors.text, fontSize: 12, flex: 1 }}>
                    No payment methods are currently available for this service. Please try again later.
                  </Text>
                </View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  {paymentSettings.cashEnabled && (
                    <TouchableOpacity
                      onPress={() => setPaymentMethod('COD')}
                      style={[
                        { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: paymentMethod === 'COD' ? Colors.primary : colors.border, backgroundColor: paymentMethod === 'COD' ? (isDark ? 'rgba(16,185,129,0.15)' : '#DCFCE7') : (isDark ? '#1E293B' : '#F8FAFC') }
                      ]}
                      id="pickup-payment-cod-btn"
                    >
                      <Ionicons name="cash-outline" size={16} color={paymentMethod === 'COD' ? Colors.primary : colors.text} />
                      <Text style={{ color: paymentMethod === 'COD' ? Colors.primary : colors.text, fontFamily: FontFamily.bold, fontSize: 12 }}>
                        Cash on Delivery
                      </Text>
                    </TouchableOpacity>
                  )}

                  {paymentSettings.upiEnabled && (
                    <TouchableOpacity
                      onPress={() => setPaymentMethod('MANUAL_UPI')}
                      style={[
                        { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10, borderRadius: 8, borderWidth: 1, borderColor: paymentMethod === 'MANUAL_UPI' ? Colors.primary : colors.border, backgroundColor: paymentMethod === 'MANUAL_UPI' ? (isDark ? 'rgba(16,185,129,0.15)' : '#DCFCE7') : (isDark ? '#1E293B' : '#F8FAFC') }
                      ]}
                      id="pickup-payment-upi-btn"
                    >
                      <Ionicons name="qr-code-outline" size={16} color={paymentMethod === 'MANUAL_UPI' ? Colors.primary : colors.text} />
                      <Text style={{ color: paymentMethod === 'MANUAL_UPI' ? Colors.primary : colors.text, fontFamily: FontFamily.bold, fontSize: 12 }}>
                        Manual UPI
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>
              )}
            </View>
          </View>

          {/* Submit Action Button */}
          <TouchableOpacity
            onPress={handleCreateRequest}
            disabled={isSubmitting || (!paymentSettings.cashEnabled && !paymentSettings.upiEnabled)}
            style={[styles.submitBtn, (isSubmitting || (!paymentSettings.cashEnabled && !paymentSettings.upiEnabled)) && { opacity: 0.6 }]}
            activeOpacity={0.88}
            id="pickup-drop-submit-btn"
          >
            <LinearGradient
              colors={['#0284C7', '#0369A1']}
              style={styles.submitGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
            >
              {isSubmitting ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <>
                  <Ionicons name="send" size={18} color="#fff" />
                  <Text style={styles.submitBtnText}>
                    {!paymentSettings.cashEnabled && !paymentSettings.upiEnabled
                      ? 'Payment unavailable'
                      : `Book Delivery Partner • ₹${calculatedFare.totalFare}`}
                  </Text>
                </>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </ScrollView>
      ) : (
        /* Tab 2: My Deliveries / History */
        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {loadingOrders ? (
            <ActivityIndicator size="large" color={Colors.primary} style={{ marginVertical: 40 }} />
          ) : parcelOrders.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="cube-outline" size={48} color={colors.textSecondary} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No active parcel deliveries</Text>
              <Text style={[styles.emptyDesc, { color: colors.textSecondary }]}>Your placed courier deliveries and handover OTPs will appear here in realtime.</Text>
            </View>
          ) : (
            parcelOrders.map((order) => (
              <View key={order.id} style={[styles.orderCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
                <View style={styles.orderHeaderRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <View style={styles.parcelTag}>
                      <Text style={styles.parcelTagText}>📦 {order.parcelCategory || 'PARCEL'}</Text>
                    </View>
                    <Text style={[styles.orderIdText, { color: colors.text }]}>{order.id}</Text>
                  </View>
                  <View style={styles.statusPill}>
                    <Text style={styles.statusPillText}>{order.status || 'Active'}</Text>
                  </View>
                </View>

                {/* OTP Box */}
                <View style={styles.otpBanner}>
                  <View style={styles.otpItem}>
                    <Text style={styles.otpLabel}>Pickup OTP</Text>
                    <Text style={styles.otpCode}>{order.pickupOtp || '----'}</Text>
                  </View>
                  <View style={styles.otpDivider} />
                  <View style={styles.otpItem}>
                    <Text style={styles.otpLabel}>Delivery OTP</Text>
                    <Text style={styles.otpCode}>{order.deliveryOtp || '----'}</Text>
                  </View>
                </View>

                <View style={styles.routeBox}>
                  <View style={styles.routeRow}>
                    <Ionicons name="location" size={14} color="#10B981" />
                    <Text style={[styles.routeText, { color: colors.text }]} numberOfLines={1}>From: {safeAddressString(order.pickupAddress, 'Pickup Point')}</Text>
                  </View>
                  <View style={styles.routeRow}>
                    <Ionicons name="navigate" size={14} color="#EF4444" />
                    <Text style={[styles.routeText, { color: colors.text }]} numberOfLines={1}>To: {safeAddressString(order.dropAddress, 'Drop Location')} ({order.receiverName || 'Recipient'})</Text>
                  </View>
                </View>

                <View style={styles.orderFooterRow}>
                  <Text style={[styles.orderFareText, { color: colors.text }]}>Fare: ₹{order.totalAmount || order.fare || 0}</Text>
                  <Text style={[styles.orderTimeText, { color: colors.textSecondary }]}>
                    {order.createdAt ? new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recently'}
                  </Text>
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}



      {/* Interactive Map Picker Modal */}
      <LocationMapPickerModal
        visible={!!mapPickerTarget}
        mode={mapPickerTarget || 'drop'}
        title={mapPickerTarget === 'pickup' ? '📍 Select Pickup Location' : '🎯 Select Drop Destination'}
        initialCoords={mapPickerTarget === 'pickup' ? pickupCoords : dropCoords}
        onClose={() => setMapPickerTarget(null)}
        onSelectLocation={(loc) => {
          if (mapPickerTarget === 'pickup') {
            setPickupAddress(loc.formattedAddress || loc.address);
            setPickupCoords({ latitude: loc.latitude, longitude: loc.longitude, lat: loc.latitude, lng: loc.longitude });
          } else {
            setDropAddress(loc.formattedAddress || loc.address);
            setDropCoords({ latitude: loc.latitude, longitude: loc.longitude, lat: loc.latitude, lng: loc.longitude });
          }
          setMapPickerTarget(null);
          Toast.success('Location updated from map!');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.05)', paddingBottom: 8 },
  headerRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.base, paddingVertical: 8 },
  backBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: FontSize.lg, fontFamily: FontFamily.bold },
  headerSubtitle: { fontSize: 11, fontFamily: FontFamily.regular },
  tabsRow: { flexDirection: 'row', paddingHorizontal: Spacing.base, gap: 8, marginTop: 4 },
  tabBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 8, borderRadius: BorderRadius.md, backgroundColor: 'rgba(0,0,0,0.04)', gap: 6 },
  tabBtnText: { fontSize: FontSize.xs, fontFamily: FontFamily.semiBold },
  content: { padding: Spacing.base, gap: Spacing.base, paddingBottom: 60 },
  heroBanner: { borderRadius: BorderRadius.lg, overflow: 'hidden', ...Shadow.sm },
  heroGradient: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10 },
  heroHeadline: { color: '#fff', fontSize: FontSize.sm, fontFamily: FontFamily.bold },
  heroSubtext: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontFamily: FontFamily.regular },
  heroEmojiWrap: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  card: { padding: 14, borderRadius: BorderRadius.lg, borderWidth: 1, gap: 10 },
  cardHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  iconCircle: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { flex: 1, fontSize: FontSize.sm, fontFamily: FontFamily.bold },
  gpsActionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: BorderRadius.full, backgroundColor: 'rgba(255,107,53,0.1)' },
  gpsActionText: { color: Colors.primary, fontSize: 10, fontFamily: FontFamily.bold },
  formGroup: { gap: 4 },
  inputLabel: { fontSize: 11, fontFamily: FontFamily.medium },
  input: {
    height: 40,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 10,
    fontSize: FontSize.xs,
    fontFamily: FontFamily.regular,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
  },
  rowTwoCols: { flexDirection: 'row', gap: 10 },
  quickLandmarkBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingTop: 4 },
  quickLandmarkText: { color: Colors.primary, fontSize: 11, fontFamily: FontFamily.semiBold },
  categoryChip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: BorderRadius.full, borderWidth: 1, gap: 6 },
  categoryChipText: { fontSize: 11, fontFamily: FontFamily.medium },
  sizesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sizePill: { flex: 1, minWidth: '45%', padding: 8, borderRadius: BorderRadius.md, borderWidth: 1, gap: 2 },
  sizeName: { fontSize: 11, fontFamily: FontFamily.bold },
  sizeSub: { fontSize: 9, fontFamily: FontFamily.regular },
  vehicleOptionCard: { flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: BorderRadius.md, borderWidth: 1, gap: 10 },
  vehicleName: { fontSize: FontSize.xs, fontFamily: FontFamily.bold },
  vehicleCapacity: { fontSize: 10, fontFamily: FontFamily.regular },
  vehicleFare: { fontSize: FontSize.sm, fontFamily: FontFamily.bold },
  vehicleEta: { fontSize: 10, fontFamily: FontFamily.regular },
  fareBreakdownBox: { padding: 10, borderRadius: BorderRadius.md, gap: 6, marginTop: 6 },
  fareRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  fareLabel: { fontSize: 11, fontFamily: FontFamily.regular },
  fareVal: { fontSize: 11, fontFamily: FontFamily.semiBold },
  fareDivider: { height: 1, marginVertical: 2 },
  fareTotalLabel: { fontSize: FontSize.xs, fontFamily: FontFamily.bold },
  fareTotalVal: { fontSize: FontSize.base, fontFamily: FontFamily.bold },
  submitBtn: { borderRadius: BorderRadius.lg, overflow: 'hidden', marginTop: 6, ...Shadow.md },
  submitGradient: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 14 },
  submitBtnText: { color: '#fff', fontSize: FontSize.sm, fontFamily: FontFamily.bold },
  emptyCard: { padding: 32, borderRadius: BorderRadius.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyTitle: { fontSize: FontSize.base, fontFamily: FontFamily.bold },
  emptyDesc: { fontSize: 12, fontFamily: FontFamily.regular, textAlign: 'center' },
  orderCard: { padding: 12, borderRadius: BorderRadius.lg, borderWidth: 1, gap: 10 },
  orderHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  parcelTag: { backgroundColor: 'rgba(2,132,199,0.12)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  parcelTagText: { color: '#0284C7', fontSize: 10, fontFamily: FontFamily.bold },
  orderIdText: { fontSize: FontSize.xs, fontFamily: FontFamily.bold },
  statusPill: { backgroundColor: 'rgba(16,185,129,0.12)', paddingHorizontal: 8, paddingVertical: 2, borderRadius: BorderRadius.full },
  statusPillText: { color: '#10B981', fontSize: 10, fontFamily: FontFamily.bold },
  otpBanner: { flexDirection: 'row', backgroundColor: '#FEF3C7', padding: 8, borderRadius: BorderRadius.md, alignItems: 'center' },
  otpItem: { flex: 1, alignItems: 'center' },
  otpLabel: { fontSize: 9, fontFamily: FontFamily.semiBold, color: '#92400E' },
  otpCode: { fontSize: 16, fontFamily: FontFamily.bold, color: '#B45309', letterSpacing: 2 },
  otpDivider: { width: 1, height: 24, backgroundColor: '#FDE68A' },
  routeBox: { gap: 4 },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  routeText: { fontSize: 11, fontFamily: FontFamily.regular, flex: 1 },
  orderFooterRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.05)', paddingTop: 6 },
  orderFareText: { fontSize: FontSize.xs, fontFamily: FontFamily.bold },
  orderTimeText: { fontSize: 10, fontFamily: FontFamily.regular },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalCard: { padding: 16, borderTopLeftRadius: BorderRadius.xl, borderTopRightRadius: BorderRadius.xl, gap: 12 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  modalTitle: { fontSize: FontSize.base, fontFamily: FontFamily.bold },
  landmarkItem: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderBottomWidth: 1 },
  landmarkName: { fontSize: FontSize.xs, fontFamily: FontFamily.semiBold },
  landmarkDesc: { fontSize: 10, fontFamily: FontFamily.regular },
});
