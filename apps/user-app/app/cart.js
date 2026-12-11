import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Animated, Image, Modal, Platform, ActivityIndicator, Linking, Alert
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Haptics from '../utils/haptics.js';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useCart } from '../context/CartContext';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { usePlatformStatus } from '../context/PlatformStatusContext';
import { db } from '@fooddelivery/shared/firebaseConfig';
import { doc, getDoc } from 'firebase/firestore';
import { Toast } from '../components/ui/Toast';
import { reverseGeocodeCoords, getGoogleMapsUrl } from '@fooddelivery/shared/services/geocodingService';
import {
  getCurrentDeviceLocation,
  formatAccuracyDescription,
} from '@fooddelivery/shared/services/deviceLocationService';
import { getRestaurantWithMenu, isRestaurantCurrentlyOpen } from '@fooddelivery/shared/services/restaurantService';
import { getMerchantById, isMerchantOpen } from '@fooddelivery/shared/services/merchantService';
import { isItemDisabled, isProductOutOfStock } from '@fooddelivery/shared/services/catalogService';
import { validateAndApplyCoupon, listenToActiveCoupons } from '@fooddelivery/shared/services/promotionService';
import { BILLING_SERVICES } from '@fooddelivery/shared/services/billingService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import LocationMapPickerModal from '@fooddelivery/shared/components/LocationMapPickerModal';

// Default item images
const ITEM_FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=75';

// Cart Item Card with Quantity Controls & Inline Delete
function CartItemRow({ item, onIncrease, onDecrease, onDelete }) {
  const isVeg = item.isVeg === true || item.foodType === 'VEG';
  const imgUrl = item.image || ITEM_FALLBACK_IMAGE;
  const itemId = item.id || item.productId;
  const currentQty = item.quantity || 1;
  const stockLimit = (item.stock !== undefined && item.stock !== null && Number.isFinite(Number(item.stock))) ? Number(item.stock) : null;
  const isMaxStock = stockLimit !== null && currentQty >= stockLimit;

  return (
    <View style={styles.cartItemRow}>
      {/* Veg Indicator */}
      <View style={[styles.vegBadge, isVeg ? styles.vegBadgeBorder : styles.nonVegBadgeBorder]}>
        <View style={[styles.vegDot, isVeg ? styles.vegDotColor : styles.nonVegDotColor]} />
      </View>

      {/* Food Thumb */}
      <Image source={{ uri: imgUrl }} style={styles.itemThumb} resizeMode="cover" />

      {/* Item Details */}
      <View style={styles.itemInfo}>
        <Text style={styles.itemName} numberOfLines={2}>{item.name}</Text>
        {item.unit ? <Text style={styles.itemUnit}>{item.unit}</Text> : null}
        {(item.selectedCut || item.selectedSkin) ? (
          <Text style={{ fontSize: 11, color: '#EF4444', fontFamily: FontFamily.semiBold, marginTop: 1 }}>
            {[item.selectedCut, item.selectedSkin].filter(Boolean).join(' • ')}
          </Text>
        ) : null}
        <Text style={styles.itemPriceSingle}>₹{item.price}</Text>
        {isMaxStock ? (
          <Text style={styles.stockNoticeText}>Only {stockLimit} available</Text>
        ) : null}
      </View>

      {/* Quantity Modifier */}
      <View style={styles.qtyBox}>
        <TouchableOpacity
          onPress={() => onDecrease(itemId)}
          style={styles.qtyBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`Decrease quantity for ${item.name}`}
          id={`cart-decrease-${itemId}`}
        >
          <Ionicons name="remove" size={16} color="#15803D" />
        </TouchableOpacity>
        <Text style={styles.qtyNum} accessibilityLabel={`Quantity ${currentQty}`}>{currentQty}</Text>
        <TouchableOpacity
          onPress={() => {
            if (isMaxStock) {
              Toast.info(`Only ${stockLimit} available in stock`);
              return;
            }
            onIncrease(itemId);
          }}
          style={[styles.qtyBtn, isMaxStock && styles.qtyBtnDisabled]}
          activeOpacity={isMaxStock ? 1 : 0.7}
          disabled={isMaxStock}
          accessibilityRole="button"
          accessibilityLabel={`Increase quantity for ${item.name}`}
          id={`cart-increase-${itemId}`}
        >
          <Ionicons name="add" size={16} color={isMaxStock ? '#9CA3AF' : '#15803D'} />
        </TouchableOpacity>
      </View>

      {/* Item Total Price */}
      <Text style={styles.itemTotal}>₹{(item.price * currentQty).toFixed(0)}</Text>

      {/* Delete Item */}
      <TouchableOpacity
        onPress={() => onDelete(itemId)}
        style={styles.itemDeleteBtn}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={`Remove ${item.name} from cart`}
        id={`cart-delete-${itemId}`}
      >
        <Ionicons name="trash-outline" size={18} color="#DC2626" />
      </TouchableOpacity>
    </View>
  );
}

// Address Selector Modal with Real-time GPS Detection
function AddressPickerModal({
  visible,
  onClose,
  addresses,
  selectedAddress,
  onSelectAddress,
  onAddNewAddress,
}) {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newType, setNewType] = useState('home');
  const [streetAddress, setStreetAddress] = useState('');
  const [area, setArea] = useState('');
  const [pincode, setPincode] = useState('');
  const [landmark, setLandmark] = useState('');

  // GPS Location & Reverse Geocoding State
  const [locStatus, setLocStatus] = useState('idle'); // 'idle' | 'detecting' | 'detected' | 'error'
  const [locStep, setLocStep] = useState('Finding GPS location...');
  const [locCoords, setLocCoords] = useState(null); // { latitude, longitude, accuracy }
  const [locFormatted, setLocFormatted] = useState('');
  const [locError, setLocError] = useState(null);
  const [showMapPicker, setShowMapPicker] = useState(false);

  const handleCartMapLocationSelected = (loc) => {
    if (loc && loc.latitude && loc.longitude) {
      setStreetAddress(loc.streetAddress || loc.formattedAddress || streetAddress);
      setArea(loc.area || area || 'Rabkavi Banhatti');
      setPincode(loc.pincode || pincode || '587311');
      if (loc.landmark) setLandmark(loc.landmark);
      setLocCoords({ latitude: Number(loc.latitude), longitude: Number(loc.longitude), accuracy: 5 });
      setLocFormatted(loc.formattedAddress || loc.address || 'Map Pinned Location');
      setLocStatus('detected');
      setShowAddForm(true);
      Toast.success('Location set from map pin! Confirm details below.');
    }
  };

  const requestLocation = async () => {
    setLocStatus('detecting');
    setLocStep('Connecting to device GPS...');
    setLocError(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    try {
      const locRes = await getCurrentDeviceLocation({ highAccuracy: true, timeoutMs: 15000 });
      if (!locRes.success || !locRes.coords) {
        setLocStatus('error');
        setLocError(locRes.message || 'Unable to detect GPS position.');
        Toast.error(locRes.message || 'Unable to detect GPS position.');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        return;
      }

      const { latitude, longitude, accuracy, capturedAt } = locRes.coords;
      const coords = {
        latitude,
        longitude,
        accuracy: Math.round(accuracy || 0),
        capturedAt: capturedAt || new Date().toISOString(),
      };
      setLocCoords(coords);
      setLocStep('Resolving municipal address...');

      try {
        const geocodeRes = await reverseGeocodeCoords(latitude, longitude);
        if (geocodeRes && geocodeRes.success) {
          if (geocodeRes.streetAddress) setStreetAddress(geocodeRes.streetAddress);
          if (geocodeRes.area) setArea(geocodeRes.area);
          if (geocodeRes.pincode) setPincode(geocodeRes.pincode);
          if (geocodeRes.landmark) setLandmark(geocodeRes.landmark);
          setLocFormatted(geocodeRes.formattedAddress || `${geocodeRes.streetAddress}, ${geocodeRes.area}`);
          Toast.success(`Address detected (±${accuracy}m)`);
        } else {
          setLocFormatted(`Lat: ${latitude.toFixed(5)}°, Long: ${longitude.toFixed(5)}°`);
          Toast.info('GPS coordinates acquired. Please confirm street details.');
        }
      } catch (err) {
        setLocFormatted(`Lat: ${latitude.toFixed(5)}°, Long: ${longitude.toFixed(5)}°`);
      }

      setLocStatus('detected');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      setLocStatus('error');
      setLocError('Unable to detect physical location.');
      Toast.error('Unable to detect physical location.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
    }
  };

  const handleOpenGoogleMaps = () => {
    if (!locCoords || !locCoords.latitude) return;
    const url = getGoogleMapsUrl(locCoords.latitude, locCoords.longitude);
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      Linking.openURL(url);
    }
  };

  const handleSaveNew = () => {
    if (!streetAddress.trim()) {
      Toast.error('Please enter your house / street address');
      return;
    }
    const saved = onAddNewAddress({
      type: newType,
      label: newType === 'home' ? 'Home' : newType === 'work' ? 'Work' : 'Other',
      address: streetAddress.trim(),
      area: area.trim(),
      pincode: pincode.trim(),
      landmark: landmark.trim(),
      latitude: locCoords?.latitude || null,
      longitude: locCoords?.longitude || null,
    });
    Toast.success('Address saved and selected!');
    handleClose();
  };

  const handleClose = () => {
    setShowAddForm(false);
    setLocStatus('idle');
    setLocStep('Finding GPS location...');
    setLocCoords(null);
    setLocFormatted('');
    setLocError(null);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>
              {showAddForm ? 'Add New Delivery Address' : 'Select Delivery Address'}
            </Text>
            <TouchableOpacity onPress={handleClose} style={styles.modalCloseBtn}>
              <Ionicons name="close" size={20} color="#1F2937" />
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
            {!showAddForm ? (
              <>
                {addresses && addresses.length > 0 ? (
                  addresses.map((addr) => {
                    const isSelected = selectedAddress?.id === addr.id || selectedAddress?.addressId === addr.addressId;
                    return (
                      <TouchableOpacity
                        key={addr.addressId || addr.id}
                        onPress={() => {
                          onSelectAddress(addr);
                          Toast.success(`Selected ${addr.label || 'address'}`);
                          handleClose();
                        }}
                        style={[styles.addrOptionCard, isSelected && styles.addrOptionSelected]}
                        activeOpacity={0.8}
                      >
                        <View style={[styles.addrIconWrap, isSelected && styles.addrIconWrapSelected]}>
                          <Ionicons
                            name={addr.type === 'work' ? 'briefcase' : addr.type === 'home' ? 'home' : 'location'}
                            size={18}
                            color={isSelected ? '#15803D' : '#6B7280'}
                          />
                        </View>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={[styles.addrLabel, isSelected && styles.addrLabelSelected]}>{addr.label || 'Address'}</Text>
                            {addr.isDefault ? (
                              <View style={styles.defaultPill}>
                                <Text style={styles.defaultPillText}>DEFAULT</Text>
                              </View>
                            ) : null}
                          </View>
                          <Text style={styles.addrFullText}>
                            {addr.formattedAddress || `${addr.address || addr.streetAddress || ''}, ${addr.city || addr.area || 'Rabkavi Banhatti'} - ${addr.pincode || '587311'}`}
                          </Text>
                          {addr.landmark ? <Text style={styles.addrLandmark}>📍 Near {addr.landmark}</Text> : null}
                        </View>
                        <View style={[styles.radioCircle, isSelected && styles.radioCircleSelected]}>
                          {isSelected ? <View style={styles.radioDot} /> : null}
                        </View>
                      </TouchableOpacity>
                    );
                  })
                ) : (
                  <View style={{ paddingVertical: 20, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 36, marginBottom: 8 }}>🏠</Text>
                    <Text style={{ fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#1F2937' }}>No saved addresses yet</Text>
                    <Text style={{ fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: '#6B7280', textAlign: 'center', marginTop: 4, marginBottom: 16 }}>
                      Add your home or work address for quick one-tap checkout.
                    </Text>
                  </View>
                )}

                <TouchableOpacity
                  onPress={() => setShowAddForm(true)}
                  style={styles.addNewAddrBtn}
                  activeOpacity={0.8}
                  id="add-new-address-btn"
                >
                  <Ionicons name="add-circle-outline" size={20} color="#15803D" />
                  <Text style={styles.addNewAddrText}>Add New Address</Text>
                </TouchableOpacity>
              </>
            ) : (
              <View style={styles.addFormContainer}>
                {/* 📍 Use Current Location GPS / Map Pin Buttons */}
                {locStatus === 'idle' && (
                  <View style={{ gap: 8, marginBottom: 8 }}>
                    <TouchableOpacity
                      onPress={() => setShowMapPicker(true)}
                      style={[styles.gpsDetectBtn, { borderColor: '#FF6B35', backgroundColor: 'rgba(255,107,53,0.08)' }]}
                      activeOpacity={0.8}
                      id="cart-address-pin-map-btn"
                    >
                      <View style={[styles.gpsBtnIconCircle, { backgroundColor: 'rgba(255,107,53,0.15)' }]}>
                        <Ionicons name="map" size={16} color="#FF6B35" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.gpsBtnTitle, { color: '#FF6B35' }]}>📍 Pin Location on Interactive Map</Text>
                        <Text style={styles.gpsBtnSub}>Drag marker to your exact building or house</Text>
                      </View>
                      <Ionicons name="chevron-forward" size={16} color="#FF6B35" />
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={requestLocation}
                      style={styles.gpsDetectBtn}
                      activeOpacity={0.8}
                      id="use-current-location-btn"
                    >
                      <View style={styles.gpsBtnIconCircle}>
                        <Ionicons name="navigate" size={16} color="#15803D" />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.gpsBtnTitle}>🛰️ Use Current Device GPS</Text>
                        <Text style={styles.gpsBtnSub}>Auto-detect GPS & fill delivery address</Text>
                      </View>
                    </TouchableOpacity>
                  </View>
                )}

                {locStatus === 'detecting' && (
                  <View style={styles.gpsLoadingCard}>
                    <ActivityIndicator size="small" color="#15803D" />
                    <Text style={styles.gpsLoadingText}>{locStep}</Text>
                  </View>
                )}

                {locStatus === 'detected' && (
                  <View style={styles.gpsDetectedCard}>
                    <View style={styles.gpsDetectedHeader}>
                      <Ionicons name="checkmark-circle" size={18} color="#15803D" />
                      <Text style={styles.gpsDetectedTitle}>Location detected</Text>
                    </View>
                    <View style={styles.gpsCoordsRow}>
                      <Text style={styles.gpsCoordsText}>
                        Lat: {locCoords?.latitude?.toFixed(5)}° N • Long: {locCoords?.longitude?.toFixed(5)}° E
                      </Text>
                      {locCoords?.accuracy ? (
                        <Text style={styles.gpsAccuracyText}>(±{locCoords.accuracy}m)</Text>
                      ) : null}
                    </View>
                    {locFormatted ? (
                      <Text style={styles.gpsDetectedAreaText} numberOfLines={2}>
                        📍 {locFormatted}
                      </Text>
                    ) : null}

                    {/* Verification Actions */}
                    <View style={styles.gpsActionsRow}>
                      <TouchableOpacity
                        onPress={handleOpenGoogleMaps}
                        style={styles.gpsMapsBtn}
                        activeOpacity={0.7}
                        id="open-in-google-maps-btn"
                      >
                        <Ionicons name="map-outline" size={13} color="#15803D" />
                        <Text style={styles.gpsMapsBtnText}>Open in Maps</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={requestLocation}
                        style={styles.gpsRecheckBtn}
                        activeOpacity={0.7}
                        id="redetect-location-btn"
                      >
                        <Ionicons name="refresh" size={13} color="#4B5563" />
                        <Text style={styles.gpsRecheckText}>Re-detect</Text>
                      </TouchableOpacity>
                    </View>

                    {/* Direct 1-Tap Delivery to GPS Location */}
                    <TouchableOpacity
                      onPress={() => {
                        const directAddr = {
                          id: 'gps_' + Date.now(),
                          addressId: 'gps_' + Date.now(),
                          label: 'Current Location',
                          type: 'other',
                          streetAddress: streetAddress.trim() || 'Current Location',
                          address: streetAddress.trim() || locFormatted,
                          area: area.trim() || 'Rabkavi Banhatti',
                          city: 'Rabkavi Banhatti',
                          pincode: pincode.trim() || '587311',
                          landmark: landmark.trim(),
                          formattedAddress: locFormatted,
                          latitude: locCoords?.latitude,
                          longitude: locCoords?.longitude,
                          source: 'GPS',
                        };
                        try {
                          if (typeof onAddNewAddress === 'function') {
                            onAddNewAddress(directAddr);
                          }
                        } catch (e) {}
                        if (typeof onSelectAddress === 'function') {
                          onSelectAddress(directAddr);
                        }
                        onClose();
                        Toast.success('Delivery location confirmed from GPS!');
                      }}
                      style={styles.gpsUseDirectBtn}
                      activeOpacity={0.8}
                      id="gps-use-direct-delivery-btn"
                    >
                      <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.gpsUseDirectGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
                        <Ionicons name="checkmark-circle" size={16} color="#fff" />
                        <Text style={styles.gpsUseDirectText}>Deliver to This Location</Text>
                      </LinearGradient>
                    </TouchableOpacity>
                  </View>
                )}

                {locStatus === 'error' && (
                  <View style={styles.gpsErrorCard}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Ionicons name="alert-circle" size={16} color="#DC2626" />
                      <Text style={styles.gpsErrorTitle}>Location Notice</Text>
                    </View>
                    <Text style={styles.gpsErrorDesc}>{locError}</Text>
                    <TouchableOpacity onPress={requestLocation} style={styles.gpsRetryBtn}>
                      <Ionicons name="refresh" size={14} color="#15803D" />
                      <Text style={styles.gpsRetryText}>Retry GPS</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {/* Type Selection */}
                <Text style={styles.inputLabel}>Address Type</Text>
                <View style={styles.typeRow}>
                  {['home', 'work', 'other'].map(t => (
                    <TouchableOpacity
                      key={t}
                      onPress={() => setNewType(t)}
                      style={[styles.typeBtn, newType === t && styles.typeBtnActive]}
                    >
                      <Ionicons
                        name={t === 'home' ? 'home' : t === 'work' ? 'briefcase' : 'location'}
                        size={14}
                        color={newType === t ? '#FFFFFF' : '#4B5563'}
                      />
                      <Text style={[styles.typeBtnText, newType === t && styles.typeBtnTextActive]}>
                        {t.toUpperCase()}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {/* House/Flat Address */}
                <Text style={styles.inputLabel}>House No. / Building / Street *</Text>
                <TextInput
                  style={styles.formInput}
                  placeholder="e.g. Flat 301, Krishna Apartments, MG Road"
                  placeholderTextColor="#9CA3AF"
                  value={streetAddress}
                  onChangeText={setStreetAddress}
                />

                {/* Area */}
                <Text style={styles.inputLabel}>Area / Locality *</Text>
                <TextInput
                  style={styles.formInput}
                  placeholder="e.g. Rabkavi Banhatti"
                  placeholderTextColor="#9CA3AF"
                  value={area}
                  onChangeText={setArea}
                />

                {/* Pincode */}
                <Text style={styles.inputLabel}>Pincode *</Text>
                <TextInput
                  style={styles.formInput}
                  placeholder="587311"
                  placeholderTextColor="#9CA3AF"
                  keyboardType="numeric"
                  value={pincode}
                  onChangeText={setPincode}
                />

                {/* Landmark */}
                <Text style={styles.inputLabel}>Landmark (Optional)</Text>
                <TextInput
                  style={styles.formInput}
                  placeholder="e.g. Near Bus Stand"
                  placeholderTextColor="#9CA3AF"
                  value={landmark}
                  onChangeText={setLandmark}
                />

                <View style={styles.formActionRow}>
                  <TouchableOpacity
                    onPress={() => {
                      setShowAddForm(false);
                      setLocStatus('idle');
                      setLocCoords(null);
                      setLocError(null);
                    }}
                    style={styles.formCancelBtn}
                  >
                    <Text style={styles.formCancelBtnText}>Back</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={handleSaveNew}
                    style={styles.formSaveBtn}
                  >
                    <Text style={styles.formSaveBtnText}>Save & Deliver Here</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </ScrollView>
        </View>
      </View>

      <LocationMapPickerModal
        visible={showMapPicker}
        onClose={() => setShowMapPicker(false)}
        onSelectLocation={handleCartMapLocationSelected}
        title="Pin Delivery Location"
        mode="drop"
        initialCoords={locCoords}
        initialAddress={streetAddress || locFormatted}
      />
    </Modal>
  );
}

const AddressModal = AddressPickerModal;

export default function CartScreen() {
  const { user } = useAuth();
  const { checkTransactionAllowed } = usePlatformStatus();
  const {
    cartItems,
    restaurantId,
    restaurantName,
    restaurantBusinessType,
    addItem,
    updateQuantity,
    removeItem,
    deleteItem,
    clearCart,
    itemTotal,
    deliveryCharge,
    platformFee,
    packagingFee,
    taxes,
    discount,
    grandTotal,
    billLines,
    billingResult,
    totalItems,
    appliedCoupon,
    setAppliedCoupon,
    selectedAddress,
    setSelectedAddress,
    savedAddresses,
    addSavedAddress,
    instructions,
    toggleInstruction,
    specialPackaging,
    setSpecialPackaging,
  } = useCart();

  const [couponCode, setCouponCode] = useState('');
  const [addressModalVisible, setAddressModalVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleBack = () => {
    let fallbackPath = '/(tabs)';
    if (restaurantBusinessType === 'MEAT_AND_EGGS' || (restaurantId && (restaurantId.startsWith('mch_meat_') || restaurantId.startsWith('meat_')))) {
      fallbackPath = '/meat-and-eggs';
    } else if (restaurantBusinessType === 'SHOP' || (restaurantId && restaurantId.startsWith('mch_shop_'))) {
      fallbackPath = '/shops';
    } else if (restaurantBusinessType === 'GROCERY' || (restaurantId && restaurantId.startsWith('mch_groc_'))) {
      fallbackPath = '/grocery';
    } else if (restaurantId) {
      fallbackPath = '/restaurants';
    }
    safeGoBack(router, fallbackPath);
  };

  const handleAddMoreItems = () => {
    Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Light);
    if (restaurantBusinessType === 'MEAT_AND_EGGS' || (restaurantId && (restaurantId.startsWith('mch_meat_') || restaurantId.startsWith('meat_')))) {
      if (restaurantId) {
        router.push(`/shop/${restaurantId}`);
      } else {
        router.push('/meat-and-eggs');
      }
    } else if (restaurantBusinessType === 'SHOP' || (restaurantId && restaurantId.startsWith('mch_shop_'))) {
      if (restaurantId) {
        router.push(`/shop/${restaurantId}`);
      } else {
        router.push('/shops');
      }
    } else if (restaurantBusinessType === 'GROCERY' || (restaurantId && restaurantId.startsWith('mch_groc_'))) {
      if (restaurantId) {
        router.push(`/shop/${restaurantId}`);
      } else {
        router.push('/grocery');
      }
    } else if (restaurantId) {
      router.push(`/restaurant/${restaurantId}`);
    } else {
      router.push('/restaurants');
    }
  };

  const isMeatEggs = (restaurantId && (restaurantId.startsWith('mch_meat_') || restaurantId.startsWith('meat_'))) || restaurantBusinessType === 'MEAT_AND_EGGS';
  const isShop = (restaurantId && restaurantId.startsWith('mch_shop_')) || restaurantBusinessType === 'SHOP';
  const isGrocery = (restaurantId && restaurantId.startsWith('mch_groc_')) || restaurantBusinessType === 'GROCERY';
  const serviceLabel = isMeatEggs ? '🥩 Chicken & Mutton' : isShop ? '🏪 Local Shop' : isGrocery ? '🛒 Grocery' : '🍔 Food';
  const storeTypeLabel = isMeatEggs ? 'Chicken & Mutton Store' : isShop ? 'Local Shop' : isGrocery ? 'Grocery Store' : 'Restaurant';

  // Central Authoritative Coupon Engine
  const [isApplyingCoupon, setIsApplyingCoupon] = useState(false);
  const [activeAvailableCoupons, setActiveAvailableCoupons] = useState([]);

  useEffect(() => {
    const unsub = listenToActiveCoupons('ALL', (couponsList) => {
      const valid = (couponsList || []).filter((c) => c.active !== false && c.status === 'active');
      setActiveAvailableCoupons(valid.slice(0, 5));
    });
    return () => unsub();
  }, []);

  const handleApplyCoupon = async (overrideCode) => {
    const code = (typeof overrideCode === 'string' ? overrideCode : couponCode || '').trim().toUpperCase();
    if (!code) {
      Toast.error('Please enter a coupon code');
      return;
    }

    setIsApplyingCoupon(true);
    try {
      const currentUid = user?.uid || null;
      const srvType = isMeatEggs
        ? BILLING_SERVICES.MEAT_AND_EGGS
        : isShop
        ? BILLING_SERVICES.SHOP_ORDER
        : isGrocery
        ? BILLING_SERVICES.GROCERY_REQUEST
        : BILLING_SERVICES.FOOD_ORDER;

      const valResult = await validateAndApplyCoupon({
        couponCode: code,
        userId: currentUid,
        serviceType: srvType,
        merchantId: restaurantId,
        cartItems,
        subtotal: itemTotal,
      });

      if (!valResult.success) {
        Toast.error(valResult.message || `Coupon "${code}" is invalid or expired.`);
        setIsApplyingCoupon(false);
        return;
      }

      setAppliedCoupon(valResult.coupon);
      setCouponCode('');
      Toast.success(`Coupon "${valResult.coupon.code}" applied! Discount: ₹${valResult.discount}`);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      console.warn('[handleApplyCoupon] Validation error:', e?.message);
      Toast.error(`Could not apply coupon "${code}". Please verify the code and try again.`);
    } finally {
      setIsApplyingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    Toast.info('Coupon removed');
  };

  const handleProceedToPayment = async () => {
    // 0. Global Platform Operating Status Validation
    const platformCheck = checkTransactionAllowed('orders');
    if (!platformCheck.allowed) {
      Alert.alert(
        platformCheck.title || 'NammaMayur is Closed',
        platformCheck.message || 'NammaMayur is currently closed. New orders will resume during operating hours.',
        [{ text: 'OK' }]
      );
      return;
    }

    if (cartItems.length === 0) {
      Toast.error('Your cart is empty');
      return;
    }
    if (!selectedAddress || !selectedAddress.address) {
      Toast.error('Please select a delivery address');
      setAddressModalVisible(true);
      return;
    }

    // 1. Authoritative Merchant Operating State Revalidation
    if (restaurantId) {
      if (restaurantBusinessType === 'RESTAURANT') {
        try {
          const restDoc = await getRestaurantWithMenu(restaurantId);
          if (restDoc) {
            const openCheck = isRestaurantCurrentlyOpen(restDoc);
            if (!openCheck.isOpen) {
              const isManuallyDisabled = openCheck.statusText === 'Disabled' || restDoc.status === 'inactive' || restDoc.isActive === false;
              if (isManuallyDisabled) {
                Alert.alert(
                  'Restaurant Unavailable',
                  'This restaurant is currently unavailable. Please try again later.',
                  [{ text: 'OK' }]
                );
              } else {
                const openTime = restDoc.openingTime || '12:00';
                const closeTime = restDoc.closingTime || '22:00';
                Alert.alert(
                  'Restaurant is Currently Closed',
                  `${restDoc.name || 'This restaurant'} is currently closed.\nNormal hours: ${openTime} - ${closeTime}.\nPlease try again during operating hours.`,
                  [{ text: 'OK' }]
                );
              }
              return;
            }
          }
        } catch (e) {
          console.warn('[Cart Checkout] Restaurant check notice:', e?.message);
        }
      } else if (restaurantBusinessType === 'SHOP' || restaurantBusinessType === 'GROCERY' || restaurantBusinessType === 'MEAT_AND_EGGS' || isMeatEggs || isShop || isGrocery) {
        try {
          const mchDoc = await getMerchantById(restaurantId);
          if (mchDoc) {
            const isOpen = isMerchantOpen(mchDoc);
            if (!isOpen) {
              const isMeat = restaurantBusinessType === 'MEAT_AND_EGGS' || isMeatEggs;
              const isGroc = restaurantBusinessType === 'GROCERY' || isGrocery;
              const typeName = isMeat ? 'Chicken & Mutton store' : (isGroc ? 'Grocery store' : 'Shop');
              Alert.alert(
                restaurantBusinessType === 'SHOP' ? 'Shop is currently closed' : 'Store is Currently Closed',
                `This ${typeName.toLowerCase()} is currently unavailable or closed. Please try again when it is open.`,
                [{ text: 'OK' }]
              );
              return;
            }
          }
        } catch (e) {
          console.warn('[Cart Checkout] Merchant check notice:', e?.message);
        }
      }
    }

    // 2. Authoritative Live Product State Revalidation (Active & Stock)
    if (db && cartItems.length > 0) {
      try {
        for (const item of cartItems) {
          const prodId = item.id || item.productId;
          if (prodId) {
            const pDoc = await getDoc(doc(db, 'products', prodId));
            if (pDoc.exists()) {
              const pData = { id: pDoc.id, ...pDoc.data() };
              if (isItemDisabled(pData)) {
                Alert.alert(
                  'Item No Longer Available',
                  `"${pData.name || item.name || 'This product'}" is currently unavailable. Please remove it from your cart to proceed.`,
                  [{ text: 'OK' }]
                );
                return;
              }
              if (isProductOutOfStock(pData)) {
                Alert.alert(
                  'Item Out of Stock',
                  `"${pData.name || item.name || 'This product'}" is currently out of stock. Please remove it from your cart to proceed.`,
                  [{ text: 'OK' }]
                );
                return;
              }
              if (pData.stock !== undefined && pData.stock !== null && parseInt(pData.stock, 10) < item.quantity) {
                Alert.alert(
                  'Insufficient Stock',
                  `Only ${pData.stock} units of "${pData.name || item.name}" are currently available in stock.`,
                  [{ text: 'OK' }]
                );
                return;
              }
            }
          }
        }
      } catch (prodValErr) {
        console.warn('[Cart Checkout] Live product validation notice:', prodValErr?.message);
      }
    }

    if (!user || !user.uid) {
      Toast.error('Please sign in with your mobile number to checkout');
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Warning);
      router.push({
        pathname: '/auth/login',
        params: { returnUrl: '/cart' }
      });
      return;
    }

    // 3. Authoritative Live Coupon State Revalidation (Disabled / Expired / Limits)
    if (appliedCoupon && appliedCoupon.code) {
      try {
        const srvType = isMeatEggs
          ? BILLING_SERVICES.MEAT_AND_EGGS
          : isShop
          ? BILLING_SERVICES.SHOP_ORDER
          : isGrocery
          ? BILLING_SERVICES.GROCERY_REQUEST
          : BILLING_SERVICES.FOOD_ORDER;

        const liveCheck = await validateAndApplyCoupon({
          couponCode: appliedCoupon.code,
          userId: user?.uid || null,
          serviceType: srvType,
          merchantId: restaurantId,
          cartItems,
          subtotal: itemTotal,
        });

        if (!liveCheck.success) {
          setAppliedCoupon(null);
          Alert.alert(
            'Coupon No Longer Valid',
            liveCheck.message || `Coupon "${appliedCoupon.code}" is no longer valid. It has been removed from your cart.`,
            [{ text: 'OK' }]
          );
          return;
        }
      } catch (couponValErr) {
        console.warn('[Cart Checkout] Live coupon revalidation notice:', couponValErr?.message);
      }
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push('/payment');
  };

  // 1. SERVICE-NEUTRAL EMPTY CART STATE
  if (cartItems.length === 0) {
    return (
      <SafeAreaView style={styles.emptyScreenContainer}>
        <View style={styles.headerBar}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.backBtn}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            id="cart-empty-back-btn"
          >
            <Ionicons name="arrow-back" size={22} color="#1F2937" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Your Cart</Text>
          <View style={{ width: 36 }} />
        </View>

        <View style={styles.emptyCardContainer}>
          <View style={styles.emptyIconCircle}>
            <Ionicons name="cart-outline" size={54} color="#15803D" />
          </View>
          <Text style={styles.emptyMainTitle}>Your cart is empty</Text>
          <Text style={styles.emptySubtitle}>
            Add items from restaurants, local shops, or grocery stores to place an order.
          </Text>

          {/* Primary CTA: Browse & Shop */}
          <TouchableOpacity
            onPress={() => router.replace('/(tabs)')}
            style={styles.browseRestaurantsBtn}
            activeOpacity={0.85}
            id="browse-and-shop-btn"
          >
            <LinearGradient
              colors={['#15803D', '#166534']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.browseGradient}
            >
              <Text style={styles.browseRestaurantsText}>Browse & Shop</Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </LinearGradient>
          </TouchableOpacity>

          {/* Quick Category Shortcuts */}
          <View style={styles.quickExploreSection}>
            <Text style={styles.quickExploreTitle}>Or explore directly:</Text>
            <View style={styles.quickCategoryRow}>
              <TouchableOpacity
                onPress={() => router.push('/restaurants')}
                style={styles.quickCategoryChip}
                activeOpacity={0.8}
                id="empty-cart-restaurants-btn"
              >
                <Text style={styles.quickCatEmoji}>🍔</Text>
                <Text style={styles.quickCatText}>Restaurants</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/shops')}
                style={styles.quickCategoryChip}
                activeOpacity={0.8}
                id="empty-cart-shops-btn"
              >
                <Text style={styles.quickCatEmoji}>🏪</Text>
                <Text style={styles.quickCatText}>Local Shops</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/grocery')}
                style={styles.quickCategoryChip}
                activeOpacity={0.8}
                id="empty-cart-grocery-btn"
              >
                <Text style={styles.quickCatEmoji}>🛒</Text>
                <Text style={styles.quickCatText}>Grocery</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // 2. ACTIVE CART SCREEN
  return (
    <SafeAreaView style={styles.screenContainer}>
      {/* Header */}
      <View style={styles.headerBar}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          id="cart-active-back-btn"
        >
          <Ionicons name="arrow-back" size={22} color="#1F2937" />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={styles.headerTitle}>Your Cart</Text>
            <View style={styles.serviceBadge}>
              <Text style={styles.serviceBadgeText}>{serviceLabel}</Text>
            </View>
          </View>
          <Text style={styles.headerSubtitle} numberOfLines={1}>
            {restaurantName || storeTypeLabel} • {totalItems} {totalItems === 1 ? 'item' : 'items'}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => {
            clearCart();
            Toast.info('Cart cleared');
          }}
          style={styles.clearCartBtn}
          activeOpacity={0.7}
          id="cart-clear-btn"
        >
          <Text style={styles.clearCartText}>Clear</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Section 1: Cart Items */}
        <View style={styles.cardSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeading}>Order Items</Text>
            <Text style={styles.sectionCountText}>{cartItems.length} distinct items</Text>
          </View>

          <View style={styles.itemsList}>
            {cartItems.map(item => (
              <CartItemRow
                key={item.id || item.productId}
                item={item}
                onIncrease={(id) => updateQuantity(id, (item.quantity || 1) + 1)}
                onDecrease={(id) => {
                  if ((item.quantity || 1) > 1) {
                    updateQuantity(id, item.quantity - 1);
                  } else {
                    deleteItem(id);
                  }
                }}
                onDelete={deleteItem}
              />
            ))}
          </View>

          {/* "+ Add More Items" Action Button */}
          <TouchableOpacity
            onPress={handleAddMoreItems}
            style={styles.addMoreItemsBtn}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Add more items"
            id="cart-add-more-items-btn"
          >
            <Ionicons name="add-circle-outline" size={18} color="#15803D" />
            <Text style={styles.addMoreItemsText}>+ Add More Items</Text>
          </TouchableOpacity>
        </View>

        {/* Section 2: Delivery Address Card with Working Change Button */}
        <View style={styles.cardSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeading}>Delivery Address</Text>
            <TouchableOpacity
              onPress={() => setAddressModalVisible(true)}
              style={styles.changeAddressBtn}
              activeOpacity={0.7}
              id="change-address-btn"
            >
              <Text style={styles.changeAddressText}>Change</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            onPress={() => setAddressModalVisible(true)}
            style={styles.addressPreviewBox}
            activeOpacity={0.8}
          >
            <View style={styles.addressTypeBadge}>
              <Ionicons
                name={selectedAddress?.type === 'work' ? 'briefcase' : selectedAddress?.type === 'home' ? 'home' : 'location'}
                size={16}
                color="#15803D"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.addressPreviewLabel}>
                {selectedAddress?.label || (selectedAddress ? 'Delivery Location' : 'Select Delivery Address')}
              </Text>
              <Text style={styles.addressPreviewText}>
                {selectedAddress ? (
                  selectedAddress.formattedAddress || `${selectedAddress.address || selectedAddress.streetAddress || ''}, ${selectedAddress.city || selectedAddress.area || 'Rabkavi Banhatti'} - ${selectedAddress.pincode || '587311'}`
                ) : (
                  'No delivery address selected. Tap to choose or add address.'
                )}
              </Text>
              {selectedAddress?.landmark ? (
                <Text style={styles.addressPreviewLandmark}>📍 Near {selectedAddress.landmark}</Text>
              ) : null}
            </View>
          </TouchableOpacity>
        </View>

        {/* Section 3: Coupon Section */}
        <View style={styles.cardSection}>
          <Text style={styles.sectionHeading}>Offers & Coupons</Text>
          {appliedCoupon ? (
            <View style={styles.appliedCouponCard}>
              <View style={styles.appliedCouponLeft}>
                <Ionicons name="checkmark-circle" size={20} color="#15803D" />
                <View>
                  <Text style={styles.appliedCouponCode}>"{appliedCoupon.code}" Applied</Text>
                  <Text style={styles.appliedCouponDesc}>
                    {appliedCoupon.type === 'FREE_DELIVERY'
                      ? 'Free delivery unlocked'
                      : `Saving ₹${discount} on this order`}
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={handleRemoveCoupon}
                style={styles.removeCouponBtn}
                activeOpacity={0.7}
              >
                <Text style={styles.removeCouponText}>Remove</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.couponInputRow}>
              <Ionicons name="pricetag-outline" size={18} color="#9CA3AF" style={{ marginRight: 6 }} />
              <TextInput
                style={styles.couponTextInput}
                placeholder="Enter coupon code (e.g. SAVE20)"
                placeholderTextColor="#9CA3AF"
                value={couponCode}
                onChangeText={setCouponCode}
                autoCapitalize="characters"
              />
              <TouchableOpacity
                onPress={handleApplyCoupon}
                style={styles.applyCouponBtn}
                activeOpacity={0.8}
                id="apply-coupon-btn"
              >
                <Text style={styles.applyCouponBtnText}>Apply</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Quick Available Coupon Chips */}
          {!appliedCoupon && activeAvailableCoupons.length > 0 && (
            <View style={styles.quickCouponsRow}>
              {activeAvailableCoupons.map((c) => (
                <TouchableOpacity
                  key={c.id || c.code}
                  onPress={() => {
                    handleApplyCoupon(c.code);
                  }}
                  style={styles.quickCouponChip}
                  activeOpacity={0.8}
                >
                  <Text style={styles.quickCouponChipText}>{c.code}</Text>
                  <Text style={styles.quickCouponChipSub}>
                    {(c.discountType || '').toUpperCase().includes('PERCENT') ? `${c.discount}% OFF` : `₹${c.discount} OFF`}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Section 4: Delivery Instructions Checklist */}
        <View style={styles.cardSection}>
          <Text style={styles.sectionHeading}>Delivery Instructions</Text>
          <View style={styles.instructionsList}>
            {[
              { key: 'leaveAtDoor', label: 'Leave order at door', icon: 'door-open' },
              { key: 'ringBell', label: 'Ring the doorbell', icon: 'notifications-outline' },
              { key: 'petAtHome', label: 'Pet at home', icon: 'paw-outline' },
              { key: 'avoidCalling', label: 'Avoid phone calls', icon: 'volume-mute-outline' },
            ].map(({ key, label, icon }) => {
              const active = instructions[key] === true;
              return (
                <TouchableOpacity
                  key={key}
                  onPress={() => toggleInstruction(key)}
                  style={[styles.instructionRow, active && styles.instructionRowActive]}
                  activeOpacity={0.7}
                  id={`toggle-instr-${key}`}
                >
                  <Ionicons name={icon} size={18} color={active ? '#15803D' : '#6B7280'} />
                  <Text style={[styles.instructionLabel, active && styles.instructionLabelActive]}>
                    {label}
                  </Text>
                  <View style={[styles.checkboxCircle, active && styles.checkboxCircleActive]}>
                    {active && <Ionicons name="checkmark" size={12} color="#FFFFFF" />}
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* Section 4B: Special Insulated Packaging (Chicken & Mutton) */}
        {isMeatEggs && (
          <View style={styles.cardSection}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, paddingRight: 10 }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(2,132,199,0.12)', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="snow-outline" size={18} color="#0284C7" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 13, fontFamily: FontFamily.bold, color: '#1F2937' }}>Special Insulated / Ice Pack</Text>
                  <Text style={{ fontSize: 11, fontFamily: FontFamily.regular, color: '#6B7280', marginTop: 1 }}>
                    Maintains fresh temperature and cold-chain hygiene
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                onPress={() => setSpecialPackaging(!specialPackaging)}
                style={[styles.checkboxCircle, specialPackaging && styles.checkboxCircleActive]}
                activeOpacity={0.7}
                id="toggle-special-packaging-btn"
              >
                {specialPackaging && <Ionicons name="checkmark" size={12} color="#FFFFFF" />}
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Section 5: Live Bill Details (Centralized Component-Driven) */}
        <View style={styles.cardSection}>
          <Text style={styles.sectionHeading}>Bill Details</Text>
          
          {billLines && billLines.length > 0 ? (
            billLines.map((line, idx) => {
              const isDiscount = line.type === 'discount' || line.amount < 0;
              const isDelivery = line.type === 'delivery';
              const isFree = isDelivery && (line.amount === 0 || line.isFree);

              return (
                <View key={line.key || idx} style={styles.billRow}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={[styles.billLabel, isDiscount && { color: '#15803D', fontFamily: FontFamily.bold }]}>
                      {line.label}
                    </Text>
                    {isFree ? (
                      <View style={styles.freeDelPill}>
                        <Text style={styles.freeDelPillText}>FREE</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text style={[
                    styles.billValue,
                    isFree && styles.billValueFree,
                    isDiscount && { color: '#15803D', fontFamily: FontFamily.bold }
                  ]}>
                    {isFree ? 'FREE' : `${isDiscount ? '-₹' : '₹'}${Math.abs(line.amount)}`}
                  </Text>
                </View>
              );
            })
          ) : (
            <>
              <View style={styles.billRow}>
                <Text style={styles.billLabel}>Item Total</Text>
                <Text style={styles.billValue}>₹{itemTotal}</Text>
              </View>
              {deliveryCharge > 0 ? (
                <View style={styles.billRow}>
                  <Text style={styles.billLabel}>Delivery Charge</Text>
                  <Text style={styles.billValue}>₹{deliveryCharge}</Text>
                </View>
              ) : null}
              {platformFee > 0 ? (
                <View style={styles.billRow}>
                  <Text style={styles.billLabel}>Platform / Service Fee</Text>
                  <Text style={styles.billValue}>₹{platformFee}</Text>
                </View>
              ) : null}
              {packagingFee > 0 ? (
                <View style={styles.billRow}>
                  <Text style={styles.billLabel}>Packaging Charge</Text>
                  <Text style={styles.billValue}>₹{packagingFee}</Text>
                </View>
              ) : null}
              {taxes > 0 ? (
                <View style={styles.billRow}>
                  <Text style={styles.billLabel}>GST & Taxes</Text>
                  <Text style={styles.billValue}>₹{taxes}</Text>
                </View>
              ) : null}
              {discount > 0 ? (
                <View style={styles.billRow}>
                  <Text style={[styles.billLabel, { color: '#15803D', fontFamily: FontFamily.bold }]}>
                    Coupon Discount ({appliedCoupon?.code || 'APPLIED'})
                  </Text>
                  <Text style={[styles.billValue, { color: '#15803D', fontFamily: FontFamily.bold }]}>
                    -₹{discount}
                  </Text>
                </View>
              ) : null}
            </>
          )}

          <View style={styles.billDivider} />

          <View style={styles.billRowTotal}>
            <Text style={styles.billTotalLabel}>Grand Total</Text>
            <Text style={styles.billTotalValue}>₹{grandTotal}</Text>
          </View>
        </View>

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Floating Bottom Place Order Bar */}
      <View style={styles.bottomBar}>
        <View style={styles.bottomMetaCol}>
          <Text style={styles.bottomItemsCount}>{totalItems} items</Text>
          <Text style={styles.bottomGrandTotal}>₹{grandTotal}</Text>
        </View>

        <TouchableOpacity
          onPress={handleProceedToPayment}
          disabled={submitting}
          style={styles.proceedBtn}
          activeOpacity={0.85}
          id="proceed-to-payment-btn"
        >
          <LinearGradient
            colors={['#15803D', '#166534']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.proceedBtnGradient}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Text style={styles.proceedBtnText}>Proceed to Pay</Text>
                <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </View>

      {/* Address Picker Modal */}
      <AddressPickerModal
        visible={addressModalVisible}
        onClose={() => setAddressModalVisible(false)}
        addresses={savedAddresses}
        selectedAddress={selectedAddress}
        onSelectAddress={setSelectedAddress}
        onAddNewAddress={addSavedAddress}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: '#F8FAF8',
  },
  emptyScreenContainer: {
    flex: 1,
    backgroundColor: '#F8FAF8',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    gap: 12,
    ...Shadow.sm,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md,
    color: '#1F2937',
  },
  headerSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: '#6B7280',
  },
  clearCartBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  clearCartText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#DC2626',
  },
  scrollContent: {
    padding: 12,
    gap: 12,
  },
  cardSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    ...Shadow.sm,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionHeading: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#1F2937',
  },
  sectionCountText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: '#6B7280',
  },
  itemsList: {
    gap: 10,
  },
  cartItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    gap: 8,
  },
  vegBadge: {
    width: 14,
    height: 14,
    borderWidth: 1.2,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    flexShrink: 0,
  },
  vegBadgeBorder: {
    borderColor: '#15803D',
  },
  nonVegBadgeBorder: {
    borderColor: '#DC2626',
  },
  vegDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  vegDotColor: {
    backgroundColor: '#15803D',
  },
  nonVegDotColor: {
    backgroundColor: '#DC2626',
  },
  itemThumb: {
    width: 44,
    height: 44,
    borderRadius: 8,
    backgroundColor: '#F3F4F6',
    flexShrink: 0,
  },
  itemInfo: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  itemName: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
    color: '#1F2937',
    lineHeight: 17,
  },
  itemUnit: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: '#6B7280',
    marginTop: 1,
  },
  itemPriceSingle: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#15803D',
    marginTop: 2,
  },
  stockNoticeText: {
    fontFamily: FontFamily.medium,
    fontSize: 10,
    color: '#D97706',
    marginTop: 2,
  },
  qtyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#15803D',
    borderRadius: 8,
    overflow: 'hidden',
    height: 36,
    flexShrink: 0,
  },
  qtyBtn: {
    width: 32,
    height: 36,
    minWidth: 32,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  qtyBtnDisabled: {
    backgroundColor: '#F3F4F6',
  },
  qtyNum: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
    color: '#15803D',
    minWidth: 20,
    textAlign: 'center',
  },
  itemTotal: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
    color: '#1F2937',
    minWidth: 46,
    textAlign: 'right',
    flexShrink: 0,
  },
  itemDeleteBtn: {
    width: 36,
    height: 36,
    minWidth: 36,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  addMoreItemsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 12,
    paddingVertical: 10,
    paddingHorizontal: 16,
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 8,
    borderStyle: 'dashed',
  },
  addMoreItemsText: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
    color: '#15803D',
  },
  changeAddressBtn: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  changeAddressText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#15803D',
  },
  addressPreviewBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F9FAFB',
    padding: 10,
    borderRadius: 10,
    gap: 10,
    borderWidth: 1,
    borderColor: '#F3F4F6',
  },
  addressTypeBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  addressPreviewLabel: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#1F2937',
    marginBottom: 2,
  },
  addressPreviewText: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: '#4B5563',
    lineHeight: 15,
  },
  addressPreviewLandmark: {
    fontFamily: FontFamily.medium,
    fontSize: 10,
    color: '#6B7280',
    marginTop: 2,
  },
  appliedCouponCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#15803D',
    borderRadius: 10,
    padding: 10,
    marginTop: 6,
  },
  appliedCouponLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  appliedCouponCode: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#15803D',
  },
  appliedCouponDesc: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: '#166534',
  },
  removeCouponBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  removeCouponText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#DC2626',
  },
  couponInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 10,
    height: 40,
    marginTop: 6,
  },
  couponTextInput: {
    flex: 1,
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#1F2937',
    paddingVertical: 0,
    letterSpacing: 1,
    outlineStyle: 'none',
  },
  applyCouponBtn: {
    backgroundColor: '#15803D',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  applyCouponBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  quickCouponsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 8,
  },
  quickCouponChip: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  quickCouponChipText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: '#4B5563',
  },
  instructionsList: {
    gap: 6,
    marginTop: 6,
  },
  instructionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F9FAFB',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#F3F4F6',
    gap: 10,
  },
  instructionRowActive: {
    backgroundColor: '#DCFCE7',
    borderColor: '#15803D',
  },
  instructionLabel: {
    flex: 1,
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: '#4B5563',
  },
  instructionLabelActive: {
    color: '#15803D',
    fontFamily: FontFamily.bold,
  },
  checkboxCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  checkboxCircleActive: {
    backgroundColor: '#15803D',
    borderColor: '#15803D',
  },
  billRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  billLabel: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: '#6B7280',
  },
  billValue: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#1F2937',
  },
  billValueFree: {
    color: '#15803D',
  },
  freeDelPill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
  },
  freeDelPillText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: '#15803D',
  },
  billDivider: {
    height: 1,
    backgroundColor: '#E5E7EB',
    marginVertical: 8,
  },
  billRowTotal: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  billTotalLabel: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#1F2937',
  },
  billTotalValue: {
    fontFamily: FontFamily.extraBold,
    fontSize: FontSize.base,
    color: '#15803D',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    ...Shadow.lg,
  },
  bottomMetaCol: {
    minWidth: 80,
  },
  bottomItemsCount: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: '#6B7280',
  },
  bottomGrandTotal: {
    fontFamily: FontFamily.extraBold,
    fontSize: FontSize.lg,
    color: '#15803D',
  },
  proceedBtn: {
    flex: 1,
    borderRadius: 10,
    overflow: 'hidden',
  },
  proceedBtnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 46,
    gap: 8,
  },
  proceedBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
  emptyCardContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    marginTop: -40,
  },
  emptyIconCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyMainTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    color: '#1F2937',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  browseRestaurantsBtn: {
    width: '100%',
    maxWidth: 240,
    borderRadius: 10,
    overflow: 'hidden',
  },
  browseGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    gap: 8,
  },
  browseRestaurantsText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#FFFFFF',
  },

  serviceBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#BBF7D0',
  },
  serviceBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: '#15803D',
  },

  quickExploreSection: {
    width: '100%',
    maxWidth: 320,
    marginTop: 24,
    alignItems: 'center',
  },
  quickExploreTitle: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: '#9CA3AF',
    marginBottom: 10,
  },
  quickCategoryRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    justifyContent: 'center',
  },
  quickCategoryChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    ...Shadow.xs,
  },
  quickCatEmoji: {
    fontSize: 14,
  },
  quickCatText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#374151',
  },

  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  modalTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#1F2937',
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalBody: {
    padding: 16,
  },
  addrOptionCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#F9FAFB',
    padding: 12,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    marginBottom: 10,
    gap: 10,
  },
  addrOptionSelected: {
    backgroundColor: '#F0FDF4',
    borderColor: '#15803D',
  },
  addrIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  addrIconWrapSelected: {
    backgroundColor: '#DCFCE7',
  },
  addrLabel: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#1F2937',
  },
  addrLabelSelected: {
    color: '#15803D',
  },
  defaultPill: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
  },
  defaultPillText: {
    fontFamily: FontFamily.bold,
    fontSize: 8,
    color: '#15803D',
  },
  addrFullText: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: '#4B5563',
    marginTop: 2,
    lineHeight: 15,
  },
  addrLandmark: {
    fontFamily: FontFamily.medium,
    fontSize: 10,
    color: '#6B7280',
    marginTop: 2,
  },
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#D1D5DB',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  radioCircleSelected: {
    borderColor: '#15803D',
  },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#15803D',
  },
  addNewAddrBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DCFCE7',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
    marginTop: 4,
    marginBottom: 16,
  },
  addNewAddrText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#15803D',
  },
  addFormContainer: {
    gap: 8,
    paddingBottom: 16,
  },
  inputLabel: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#374151',
    marginTop: 4,
  },
  typeRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  typeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    backgroundColor: '#F9FAFB',
    gap: 4,
  },
  typeBtnActive: {
    backgroundColor: '#15803D',
    borderColor: '#15803D',
  },
  typeBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: '#4B5563',
  },
  typeBtnTextActive: {
    color: '#FFFFFF',
  },
  formInput: {
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 38,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: '#1F2937',
    outlineStyle: 'none',
  },
  formActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  formCancelBtn: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formCancelBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#4B5563',
  },
  formSaveBtn: {
    flex: 2,
    backgroundColor: '#15803D',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formSaveBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#FFFFFF',
  },

  // GPS Current Location Styles
  gpsDetectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#15803D',
    borderRadius: 10,
    padding: 10,
    gap: 10,
    marginBottom: 6,
  },
  gpsBtnIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gpsBtnTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#15803D',
  },
  gpsBtnSub: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: '#166534',
    marginTop: 1,
  },
  gpsLoadingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 10,
    padding: 12,
    gap: 10,
    marginBottom: 6,
  },
  gpsLoadingText: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: '#15803D',
  },
  gpsDetectedCard: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1.5,
    borderColor: '#15803D',
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
  },
  gpsDetectedHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  gpsDetectedTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#15803D',
  },
  gpsCoordsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  gpsCoordsText: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: '#1F2937',
  },
  gpsAccuracyText: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: '#6B7280',
  },
  gpsDetectedAreaText: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: '#166534',
    marginTop: 4,
    lineHeight: 15,
  },
  gpsActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  gpsMapsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    gap: 4,
  },
  gpsMapsBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: '#15803D',
  },
  gpsRecheckBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    gap: 4,
  },
  gpsRecheckText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: '#4B5563',
  },
  gpsErrorCard: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 10,
    padding: 10,
    marginBottom: 6,
  },
  gpsErrorTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#DC2626',
  },
  gpsErrorDesc: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: '#991B1B',
    marginTop: 2,
    lineHeight: 14,
  },
  gpsRetryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: 6,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  gpsRetryText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: '#DC2626',
  },
  quickCouponsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  quickCouponChip: {
    backgroundColor: '#F0FDF4',
    borderWidth: 1,
    borderColor: '#BBF7D0',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignItems: 'center',
  },
  quickCouponChipText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#15803D',
    letterSpacing: 0.5,
  },
  quickCouponChipSub: {
    fontFamily: FontFamily.medium,
    fontSize: 9,
    color: '#166534',
    marginTop: 1,
  },
  gpsUseDirectBtn: {
    marginTop: 10,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
  },
  gpsUseDirectGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  gpsUseDirectText: {
    color: '#fff',
    fontSize: FontSize.sm,
    fontFamily: FontFamily.bold,
  },
});
