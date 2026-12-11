import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Dimensions,
  Platform,
  Modal,
  Linking,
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
import GlobalCartButton from '../components/cart/GlobalCartButton';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import {
  createGroceryRequest,
  listenToGroceryRequests,
  acceptGroceryQuote,
  rejectGroceryQuote,
  GROCERY_STATUS,
} from '@fooddelivery/shared/services/groceryService';
import {
  reverseGeocodeCoords,
  getGoogleMapsUrl,
} from '@fooddelivery/shared/services/geocodingService';
import {
  getCurrentDeviceLocation,
  isValidCoordinate,
  formatAccuracyDescription,
} from '@fooddelivery/shared/services/deviceLocationService';
import LocationMapPickerModal from '@fooddelivery/shared/components/LocationMapPickerModal';

const { width } = Dimensions.get('window');

const DRAFT_STORAGE_KEY = '@nammamayur_grocery_draft_v1';

function formatTime(isoString) {
  if (!isoString) return 'Just now';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return 'Just now';
    return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  } catch (e) {
    return 'Just now';
  }
}

function formatDate(isoString) {
  if (!isoString) return 'Today';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return 'Today';
    return d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch (e) {
    return 'Today';
  }
}

export default function GroceryRequestScreen() {
  const { user } = useAuth();
  const { colors, isDark } = useTheme();
  const { selectedAddress, setSelectedAddress, savedAddresses } = useCart();
  const { checkTransactionAllowed } = usePlatformStatus();

  // Tab State: 'NEW_LIST' | 'ACTIVE_REQUESTS' | 'PAST_REQUESTS'
  const [activeTab, setActiveTab] = useState('NEW_LIST');

  // Shopping List State
  const [items, setItems] = useState([
    { id: '1', name: 'Basmati Rice', qty: '5 kg', note: 'Premium Sona Masoori or Royal' },
    { id: '2', name: 'Fresh Milk', qty: '2 packets', note: 'Nandini Toned 500ml' },
  ]);
  const [itemName, setItemName] = useState('');
  const [itemQty, setItemQty] = useState('');
  const [itemNote, setItemNote] = useState('');

  // Item Editing Modal State
  const [editingItem, setEditingItem] = useState(null);
  const [editName, setEditName] = useState('');
  const [editQty, setEditQty] = useState('');
  const [editNote, setEditNote] = useState('');

  // Smart Delivery Address State
  const [currentAddressText, setCurrentAddressText] = useState(
    selectedAddress?.formattedAddress || (selectedAddress?.address ? `${selectedAddress.address}, ${selectedAddress.area || 'Rabkavi Banhatti'} - ${selectedAddress.pincode || '587311'}` : '')
  );

  useEffect(() => {
    if (selectedAddress) {
      setCurrentAddressText(
        selectedAddress.formattedAddress || `${selectedAddress.address || selectedAddress.streetAddress || ''}, ${selectedAddress.area || 'Rabkavi Banhatti'} - ${selectedAddress.pincode || '587311'}`
      );
    }
  }, [selectedAddress]);

  const [showSavedAddressModal, setShowSavedAddressModal] = useState(false);
  const [showGpsModal, setShowGpsModal] = useState(false);
  const [showManualEditModal, setShowManualEditModal] = useState(false);
  const [showMapPickerModal, setShowMapPickerModal] = useState(false);

  const handleMapLocationPicked = (loc) => {
    if (loc && isValidCoordinate(loc.latitude, loc.longitude)) {
      const latNum = Number(loc.latitude);
      const lngNum = Number(loc.longitude);
      setGpsCoords({ lat: latNum, lng: lngNum, latitude: latNum, longitude: lngNum });
      setCurrentAddressText(loc.formattedAddress || loc.address || 'Delivery Point');
      setSelectedAddress({
        label: loc.placeName || 'Map Selected Location',
        placeName: loc.placeName || '',
        address: loc.street || loc.streetAddress || loc.formattedAddress,
        streetAddress: loc.street || loc.streetAddress || '',
        houseNumber: loc.houseNumber || '',
        buildingName: loc.buildingName || '',
        area: loc.area || 'Rabkavi Banhatti',
        city: loc.city || 'Rabkavi Banhatti',
        district: loc.district || 'Bagalkot',
        state: loc.state || 'Karnataka',
        pincode: loc.pincode || loc.postalCode || '587311',
        postalCode: loc.postalCode || loc.pincode || '587311',
        landmark: loc.landmark || loc.placeName || '',
        latitude: latNum,
        longitude: lngNum,
        lat: latNum,
        lng: lngNum,
        formattedAddress: loc.formattedAddress,
        source: loc.source || 'MAP_PIN',
      });
      Toast.success('Delivery location set from map pin!');
    }
  };

  // GPS Location Detection States: 'idle' | 'detecting' | 'detected' | 'error'
  const [gpsStatus, setGpsStatus] = useState('idle');
  const [gpsCoords, setGpsCoords] = useState(null);
  const [gpsErrorMsg, setGpsErrorMsg] = useState('');
  const [detectedStreet, setDetectedStreet] = useState('');
  const [detectedArea, setDetectedArea] = useState('Rabkavi Banhatti');
  const [detectedPincode, setDetectedPincode] = useState('587311');
  const [detectedLandmark, setDetectedLandmark] = useState('');

  // Payment Selection Modal for Quote Acceptance
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [pendingAcceptReqId, setPendingAcceptReqId] = useState(null);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState('COD');
  const [utrNumber, setUtrNumber] = useState('');

  // Rating & Review State
  const [ratingModalReq, setRatingModalReq] = useState(null);
  const [starRating, setStarRating] = useState(5);
  const [feedbackNote, setFeedbackNote] = useState('');

  // Async Execution States
  const [submittedRequests, setSubmittedRequests] = useState([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isAcceptingId, setIsAcceptingId] = useState(null);
  const [isRejectingId, setIsRejectingId] = useState(null);
  const [justSubmittedId, setJustSubmittedId] = useState(null);

  // 1. Sync Selected Address from CartContext / Auth
  useEffect(() => {
    if (selectedAddress?.address) {
      const full = `${selectedAddress.address}, ${selectedAddress.area || 'Rabkavi Banhatti'} - ${selectedAddress.pincode || '587311'}`;
      setCurrentAddressText(full);
    }
  }, [selectedAddress]);

  // 2. Local Draft Persistence for Shopping Items
  useEffect(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const savedDraft = window.localStorage.getItem(DRAFT_STORAGE_KEY);
        if (savedDraft) {
          const parsed = JSON.parse(savedDraft);
          if (Array.isArray(parsed) && parsed.length > 0) {
            setItems(parsed);
          }
        }
      } catch (e) {}
    }
  }, []);

  const persistDraftItems = (newItems) => {
    setItems(newItems);
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(newItems));
      } catch (e) {}
    }
  };

  // 3. Real-time Listeners for Customer's Grocery Requests
  useEffect(() => {
    const unsubscribe = listenToGroceryRequests((allRequests) => {
      if (user) {
        const uId = user.uid || user.id || '';
        const uPhone = user.phoneNumber || user.phone || user.mobileNumber || '';
        const cleanUserPhone = uPhone ? uPhone.replace(/[^0-9]/g, '').slice(-10) : '';

        setSubmittedRequests(allRequests.filter(r => {
          if (!r.customerId || r.customerId === 'cust_guest') return true;
          if (uId && (r.customerId === uId || r.userId === uId)) return true;
          if (cleanUserPhone && r.customerPhone) {
            const reqPhone = r.customerPhone.replace(/[^0-9]/g, '').slice(-10);
            if (reqPhone && reqPhone === cleanUserPhone) return true;
          }
          return false;
        }));
      } else {
        setSubmittedRequests(allRequests);
      }
    });
    return () => unsubscribe();
  }, [user]);

  // Separate Active vs Past Requests
  const activeRequests = useMemo(() => {
    return submittedRequests.filter(r => {
      const s = r.status || '';
      return s !== GROCERY_STATUS.DELIVERED && s !== GROCERY_STATUS.CANCELLED && s !== 'delivered' && s !== 'cancelled' && s !== 'rejected';
    });
  }, [submittedRequests]);

  const pastRequests = useMemo(() => {
    return submittedRequests.filter(r => {
      const s = r.status || '';
      return s === GROCERY_STATUS.DELIVERED || s === GROCERY_STATUS.CANCELLED || s === 'delivered' || s === 'cancelled' || s === 'rejected';
    });
  }, [submittedRequests]);

  // Auto-switch to active view if an active request was just submitted
  useEffect(() => {
    if (activeRequests.length > 0 && activeTab === 'NEW_LIST' && justSubmittedId) {
      setActiveTab('ACTIVE_REQUESTS');
    }
  }, [activeRequests.length, justSubmittedId]);

  // ─── 4. ITEM CRUD HANDLERS ───────────────────────────────────────
  const handleAddItem = () => {
    if (!itemName.trim()) {
      Toast.error('Please enter an item name');
      return;
    }
    if (!itemQty.trim()) {
      Toast.error('Please specify quantity (e.g. 5 kg, 2 pkts)');
      return;
    }

    const newItem = {
      id: Date.now().toString(),
      name: itemName.trim(),
      qty: itemQty.trim(),
      note: itemNote.trim(),
    };

    const updated = [...items, newItem];
    persistDraftItems(updated);
    setItemName('');
    setItemQty('');
    setItemNote('');
    Toast.success(`Added "${newItem.name}" to shopping list!`);
  };

  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setEditName(item.name);
    setEditQty(item.qty);
    setEditNote(item.note || '');
  };

  const handleSaveEdit = () => {
    if (!editName.trim() || !editQty.trim()) {
      Toast.error('Item name and quantity cannot be empty');
      return;
    }
    const updated = items.map((i) =>
      i.id === editingItem.id ? { ...i, name: editName.trim(), qty: editQty.trim(), note: editNote.trim() } : i
    );
    persistDraftItems(updated);
    setEditingItem(null);
    Toast.success('Item updated successfully!');
  };

  const handleRemoveItem = (id) => {
    const updated = items.filter((i) => i.id !== id);
    persistDraftItems(updated);
    Toast.info('Item removed');
  };

  const handleClearAll = () => {
    persistDraftItems([]);
    Toast.info('Shopping list cleared');
  };

  // ─── 5. SMART DELIVERY LOCATION HANDLERS ─────────────────────────
  const handleDetectGpsLocation = async () => {
    setShowGpsModal(true);
    setGpsStatus('detecting');
    setGpsErrorMsg('');

    try {
      const locRes = await getCurrentDeviceLocation({ highAccuracy: true, timeoutMs: 15000 });
      if (!locRes.success || !locRes.coords) {
        setGpsStatus('error');
        setGpsErrorMsg(locRes.message || 'Unable to detect GPS position. Please check your device location settings.');
        return;
      }

      const { latitude, longitude, accuracy } = locRes.coords;
      setGpsCoords({ latitude, longitude, accuracy: Math.round(accuracy || 10) });

      try {
        const geocodeRes = await reverseGeocodeCoords(latitude, longitude);
        if (geocodeRes && geocodeRes.success) {
          setDetectedStreet(geocodeRes.streetAddress || 'Current Physical Location');
          setDetectedArea(geocodeRes.area || 'Rabkavi Banhatti');
          setDetectedPincode(geocodeRes.pincode || '587311');
          setDetectedLandmark(geocodeRes.landmark || '');
        } else {
          setDetectedStreet('Current Physical Location');
          setDetectedArea('Rabkavi Banhatti');
          setDetectedPincode('587311');
        }
        setGpsStatus('detected');
      } catch (e) {
        setDetectedStreet('Current Physical Location');
        setDetectedArea('Rabkavi Banhatti');
        setDetectedPincode('587311');
        setGpsStatus('detected');
      }
    } catch (err) {
      setGpsStatus('error');
      setGpsErrorMsg('Unable to acquire GPS location. Move to an open area or enter address manually.');
    }
  };

  const handleConfirmGpsAddress = () => {
    const formatted = `${detectedStreet}${detectedLandmark ? ', Near ' + detectedLandmark : ''}, ${detectedArea} - ${detectedPincode}`;
    setCurrentAddressText(formatted);

    // Also update active address object
    if (typeof setSelectedAddress === 'function') {
      setSelectedAddress({
        id: 'gps_' + Date.now(),
        type: 'other',
        label: 'GPS Location',
        address: detectedStreet,
        area: detectedArea,
        pincode: detectedPincode,
        landmark: detectedLandmark,
      });
    }

    setShowGpsModal(false);
    Toast.success('Delivery location confirmed from GPS!');
  };

  const handleSelectSavedAddress = (addr) => {
    const full = `${addr.address}, ${addr.area || 'Rabkavi Banhatti'} - ${addr.pincode || '587311'}`;
    setCurrentAddressText(full);
    if (typeof setSelectedAddress === 'function') {
      setSelectedAddress(addr);
    }
    setShowSavedAddressModal(false);
    Toast.success(`Selected ${addr.label || 'Saved'} Address`);
  };

  // ─── 6. REQUEST SUBMISSION ───────────────────────────────────────
  const handleSubmitRequest = async () => {
    if (isSubmitting) return;

    // 0. Global Platform Operating Status Validation
    const platformCheck = checkTransactionAllowed('grocery requests');
    if (!platformCheck.allowed) {
      Alert.alert(
        platformCheck.title || 'NammaMayur is Closed',
        platformCheck.message || 'NammaMayur is currently closed. Custom grocery requests will resume during operating hours.',
        [{ text: 'OK' }]
      );
      return;
    }

    if (!user) {
      Toast.error('Please sign in to submit a custom grocery request');
      router.push('/auth/login');
      return;
    }
    if (items.length === 0) {
      Toast.error('Please add at least one item to your shopping list');
      return;
    }
    if (!currentAddressText.trim()) {
      Toast.error('Please specify a delivery address');
      return;
    }

    setIsSubmitting(true);
    try {
      const coords = (gpsCoords && (gpsCoords.lat || gpsCoords.latitude))
        ? { lat: Number(gpsCoords.lat || gpsCoords.latitude), lng: Number(gpsCoords.lng || gpsCoords.longitude) }
        : ((selectedAddress?.latitude || selectedAddress?.lat)
          ? { lat: Number(selectedAddress.latitude || selectedAddress.lat), lng: Number(selectedAddress.longitude || selectedAddress.lng) }
          : null);

      const addressSnapshotInput = {
        ...(selectedAddress || {}),
        formattedAddress: currentAddressText.trim() || selectedAddress?.formattedAddress || selectedAddress?.address,
        address: selectedAddress?.address || currentAddressText.trim(),
        streetAddress: selectedAddress?.streetAddress || detectedStreet || '',
        area: selectedAddress?.area || detectedArea || 'Rabkavi Banhatti',
        locality: selectedAddress?.locality || selectedAddress?.area || detectedArea || 'Rabkavi Banhatti',
        landmark: selectedAddress?.landmark || detectedLandmark || '',
        city: selectedAddress?.city || selectedAddress?.town || 'Rabkavi Banhatti',
        town: selectedAddress?.town || selectedAddress?.city || 'Rabkavi Banhatti',
        pincode: selectedAddress?.pincode || detectedPincode || '587311',
        postalCode: selectedAddress?.postalCode || selectedAddress?.pincode || detectedPincode || '587311',
        latitude: coords?.lat || null,
        longitude: coords?.lng || null,
        lat: coords?.lat || null,
        lng: coords?.lng || null,
      };

      const newRecord = await createGroceryRequest({
        customerId: user?.uid || null,
        itemsList: items,
        deliveryAddress: currentAddressText.trim(),
        deliveryAddressSnapshot: addressSnapshotInput,
        selectedAddress: addressSnapshotInput,
        customerName: user?.fullName || user?.name || 'Customer',
        customerPhone: user?.mobileNumber || user?.phone || '',
        customerLat: coords?.lat || null,
        customerLng: coords?.lng || null,
        dropLat: coords?.lat || null,
        dropLng: coords?.lng || null,
        latitude: coords?.lat || null,
        longitude: coords?.lng || null,
      });

      const reqId = newRecord?.id || newRecord?.orderId || 'Request';
      setJustSubmittedId(reqId);
      persistDraftItems([]);
      setActiveTab('ACTIVE_REQUESTS');
      Toast.success(`Grocery Request ${reqId} submitted! Admin will calculate live price quote.`);
    } catch (e) {
      console.error(e);
      Toast.error('Failed to submit grocery list. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ─── 7. QUOTE ACCEPTANCE & REJECTION ──────────────────────────────
  const handleOpenAcceptModal = (requestId) => {
    setPendingAcceptReqId(requestId);
    setShowPaymentModal(true);
  };

  const handleConfirmQuoteAcceptance = async () => {
    if (!pendingAcceptReqId || isAcceptingId) return;
    setIsAcceptingId(pendingAcceptReqId);

    try {
      await acceptGroceryQuote(pendingAcceptReqId, {
        customerId: user?.uid || 'customer',
        paymentMethod: selectedPaymentMethod,
        utrNumber: selectedPaymentMethod === 'MANUAL_UPI' ? utrNumber.trim() : null,
      });

      setShowPaymentModal(false);
      Toast.success(`Quote accepted with ${selectedPaymentMethod === 'MANUAL_UPI' ? 'Manual UPI' : 'Cash on Delivery'}! Order confirmed.`);
    } catch (e) {
      console.error(e);
      Toast.error('Failed to accept quote.');
    } finally {
      setIsAcceptingId(null);
      setPendingAcceptReqId(null);
    }
  };

  const handleRejectQuote = async (requestId) => {
    if (isRejectingId) return;
    setIsRejectingId(requestId);
    try {
      await rejectGroceryQuote(requestId, 'Customer declined quote price');
      Toast.info('Quote rejected. Request has been cancelled.');
    } catch (e) {
      console.error(e);
      Toast.error('Failed to reject quote.');
    } finally {
      setIsRejectingId(null);
    }
  };

  const handleSubmitRating = (reqId) => {
    Toast.success(`Thank you for rating ${starRating} stars! Your feedback helps us improve.`);
    setRatingModalReq(null);
    setFeedbackNote('');
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      {/* ─── 1. TOP APP HEADER ─────────────────────────────────────── */}
      <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }, Shadow.sm]}>
        <TouchableOpacity
          onPress={() => safeGoBack(router, '/grocery')}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          id="grocery-request-back-btn"
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.brandingText}>NammaMayur Personal Shopper</Text>
          <Text style={[styles.headerTitle, { color: colors.text }]}>🧺 Custom Grocery Service</Text>
        </View>
        <GlobalCartButton testID="personal-shopper-cart-btn" />
      </View>

      {/* ─── 2. SEGMENTED NAVIGATION TABS ─────────────────────────── */}
      <View style={[styles.tabsBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          onPress={() => setActiveTab('NEW_LIST')}
          style={[styles.tabButton, activeTab === 'NEW_LIST' && styles.tabButtonActive]}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabButtonText, activeTab === 'NEW_LIST' ? styles.tabButtonTextActive : { color: colors.textSecondary }]}>
            ➕ New List {items.length > 0 && `(${items.length})`}
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setActiveTab('ACTIVE_REQUESTS')}
          style={[styles.tabButton, activeTab === 'ACTIVE_REQUESTS' && styles.tabButtonActive]}
          activeOpacity={0.8}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[styles.tabButtonText, activeTab === 'ACTIVE_REQUESTS' ? styles.tabButtonTextActive : { color: colors.textSecondary }]}>
              📦 Active ({activeRequests.length})
            </Text>
            {activeRequests.some(r => r.status === GROCERY_STATUS.QUOTE_READY) && (
              <View style={styles.quoteNotificationDot} />
            )}
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setActiveTab('PAST_REQUESTS')}
          style={[styles.tabButton, activeTab === 'PAST_REQUESTS' && styles.tabButtonActive]}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabButtonText, activeTab === 'PAST_REQUESTS' ? styles.tabButtonTextActive : { color: colors.textSecondary }]}>
            📜 History ({pastRequests.length})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 60 }}>
        {/* ═════════════════════════════════════════════════════════════ */}
        {/* TAB 1: CREATE NEW SHOPPING LIST                              */}
        {/* ═════════════════════════════════════════════════════════════ */}
        {activeTab === 'NEW_LIST' && (
          <View>
            {/* Helper Banner */}
            <LinearGradient colors={['#15803D', '#166534']} style={[styles.helperBanner, Shadow.sm]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.helperTitle}>How Personal Shopper Works</Text>
                <Text style={styles.helperSubtitle}>
                  1. List items with exact quantity & brand notes{'\n'}
                  2. Select your delivery location{'\n'}
                  3. Admin checks prices & sends you a live quote{'\n'}
                  4. Accept quote ➔ Rider buys & delivers to your door!
                </Text>
              </View>
              <Text style={{ fontSize: 38, marginLeft: 8 }}>🧺</Text>
            </LinearGradient>

            {/* Active Request Alert Notice (if any request is currently in progress) */}
            {activeRequests.length > 0 && (
              <TouchableOpacity
                onPress={() => setActiveTab('ACTIVE_REQUESTS')}
                style={[styles.activeAlertNotice, Shadow.sm]}
                activeOpacity={0.9}
              >
                <Ionicons name="information-circle" size={20} color="#15803D" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.activeAlertNoticeTitle}>
                    You have {activeRequests.length} active grocery request(s) in progress
                  </Text>
                  <Text style={styles.activeAlertNoticeSub}>
                    Tap to view live price quotes & rider delivery status ➔
                  </Text>
                </View>
              </TouchableOpacity>
            )}

            {/* ─── A. ADD ITEM TO SHOPPING LIST FORM ─── */}
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
              <Text style={[styles.cardTitle, { color: colors.text }]}>➕ Add Item to Shopping List</Text>
              <TextInput
                style={[styles.input, { color: colors.text, borderColor: colors.border, backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F9FAFB' }]}
                placeholder="Item Name (e.g. Aashirvaad Atta, Toor Dal, Eggs)"
                placeholderTextColor={Colors.textSecondary}
                value={itemName}
                onChangeText={setItemName}
              />
              <View style={styles.row}>
                <TextInput
                  style={[styles.input, { flex: 1, color: colors.text, borderColor: colors.border, backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F9FAFB' }]}
                  placeholder="Qty (e.g. 5 kg, 2 pkts)"
                  placeholderTextColor={Colors.textSecondary}
                  value={itemQty}
                  onChangeText={setItemQty}
                />
                <TextInput
                  style={[styles.input, { flex: 1.5, color: colors.text, borderColor: colors.border, backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F9FAFB' }]}
                  placeholder="Brand / Note (Optional)"
                  placeholderTextColor={Colors.textSecondary}
                  value={itemNote}
                  onChangeText={setItemNote}
                />
              </View>
              <TouchableOpacity onPress={handleAddItem} style={styles.addItemBtn} activeOpacity={0.8}>
                <Ionicons name="add" size={16} color="#fff" />
                <Text style={styles.addItemBtnText}>Add Item</Text>
              </TouchableOpacity>
            </View>

            {/* ─── B. CURRENT ITEMS LIST WITH EDIT & DELETE ─── */}
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 0 }]}>
                    📋 Shopping List
                  </Text>
                  <View style={styles.countPill}>
                    <Text style={styles.countPillText}>{items.length} items</Text>
                  </View>
                </View>

                {items.length > 0 && (
                  <TouchableOpacity onPress={handleClearAll} style={{ padding: 4 }}>
                    <Text style={{ fontSize: 11, fontFamily: FontFamily.bold, color: Colors.error }}>Clear All</Text>
                  </TouchableOpacity>
                )}
              </View>

              {items.length === 0 ? (
                <View style={{ paddingVertical: 24, alignItems: 'center' }}>
                  <Ionicons name="basket-outline" size={32} color={Colors.textSecondary} />
                  <Text style={[styles.emptyText, { color: colors.textSecondary }]}>
                    Your shopping list is empty. Add items above!
                  </Text>
                </View>
              ) : (
                items.map((item, idx) => (
                  <View key={item.id} style={[styles.itemRow, { borderBottomColor: colors.border }]}>
                    <View style={styles.itemIdx}>
                      <Text style={styles.itemIdxText}>{idx + 1}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.itemName, { color: colors.text }]}>{item.name}</Text>
                      <Text style={[styles.itemSub, { color: colors.textSecondary }]}>
                        Qty: <Text style={{ fontFamily: FontFamily.bold, color: colors.text }}>{item.qty}</Text>
                        {item.note ? ` • ${item.note}` : ''}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <TouchableOpacity onPress={() => handleOpenEdit(item)} style={styles.iconBtn}>
                        <Ionicons name="create-outline" size={17} color={Colors.primary} />
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => handleRemoveItem(item.id)} style={styles.iconBtn}>
                        <Ionicons name="trash-outline" size={17} color={Colors.error} />
                      </TouchableOpacity>
                    </View>
                  </View>
                ))
              )}
            </View>

            {/* ─── C. SMART DELIVERY LOCATION COMPONENT ─── */}
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="location" size={18} color={Colors.primary} />
                  <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 0 }]}>
                    Delivery Location
                  </Text>
                </View>
              </View>

              {/* Active Selected Address Display Box */}
              <View style={[styles.activeAddressBox, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F9FAFB', borderColor: colors.border }]}>
                <View style={[styles.addressTypeIcon, { backgroundColor: 'rgba(21,128,61,0.12)' }]}>
                  <Ionicons name={selectedAddress?.type === 'work' ? 'briefcase' : selectedAddress?.type === 'home' ? 'home' : 'location'} size={18} color="#15803D" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.activeAddressLabel, { color: colors.text }]}>
                    {selectedAddress?.label || 'Selected Delivery Address'}
                  </Text>
                  <Text style={[styles.activeAddressContent, { color: colors.textSecondary }]} numberOfLines={2}>
                    {currentAddressText}
                  </Text>
                </View>
              </View>

              {/* Location Action Buttons */}
              <View style={styles.locationActionGrid}>
                <TouchableOpacity
                  onPress={() => setShowMapPickerModal(true)}
                  style={[styles.locationActionBtn, { backgroundColor: 'rgba(255,107,53,0.1)', borderColor: '#FF6B35' }]}
                  activeOpacity={0.8}
                  id="grocery-request-map-pin-btn"
                >
                  <Ionicons name="map" size={15} color="#FF6B35" />
                  <Text style={[styles.locationActionText, { color: '#FF6B35' }]}>Pin on Map</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleDetectGpsLocation}
                  style={[styles.locationActionBtn, { backgroundColor: 'rgba(34,197,94,0.1)', borderColor: '#15803D' }]}
                  activeOpacity={0.8}
                >
                  <Ionicons name="navigate" size={15} color="#15803D" />
                  <Text style={[styles.locationActionText, { color: '#15803D' }]}>Use GPS</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setShowSavedAddressModal(true)}
                  style={[styles.locationActionBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F3F4F6', borderColor: colors.border }]}
                  activeOpacity={0.8}
                >
                  <Ionicons name="bookmarks-outline" size={15} color={colors.text} />
                  <Text style={[styles.locationActionText, { color: colors.text }]}>Saved Addresses</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => setShowManualEditModal(true)}
                  style={[styles.locationActionBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F3F4F6', borderColor: colors.border }]}
                  activeOpacity={0.8}
                >
                  <Ionicons name="pencil" size={15} color={colors.textSecondary} />
                  <Text style={[styles.locationActionText, { color: colors.textSecondary }]}>Edit Text</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* ─── D. PRE-SUBMISSION CONFIRMATION SUMMARY & SUBMIT ─── */}
            {items.length > 0 && (
              <View style={[styles.summaryBox, { backgroundColor: isDark ? 'rgba(21,128,61,0.1)' : '#F0FDF4', borderColor: '#86EFAC' }]}>
                <Text style={{ fontFamily: FontFamily.bold, fontSize: 13, color: '#166534', marginBottom: 4 }}>
                  📋 Request Summary ({items.length} items)
                </Text>
                <Text style={{ fontSize: 11, color: '#15803D', lineHeight: 16 }}>
                  • Destination: {currentAddressText}{'\n'}
                  • Next Step: Admin will calculate live local price quote and notify you in realtime.
                </Text>
              </View>
            )}

            {items.length > 0 && (
              <TouchableOpacity
                onPress={handleSubmitRequest}
                disabled={isSubmitting}
                style={[styles.submitBtn, isSubmitting && { opacity: 0.7 }]}
                activeOpacity={0.9}
              >
                <LinearGradient colors={['#15803D', '#166534']} style={styles.submitGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
                  {isSubmitting ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <Text style={styles.submitText}>Submit Grocery List for Pricing ➔</Text>
                      <Ionicons name="arrow-forward" size={18} color="#fff" />
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* ═════════════════════════════════════════════════════════════ */}
        {/* TAB 2: ACTIVE GROCERY REQUESTS & REAL-TIME LIFECYCLE         */}
        {/* ═════════════════════════════════════════════════════════════ */}
        {activeTab === 'ACTIVE_REQUESTS' && (
          <View>
            {activeRequests.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Ionicons name="basket-outline" size={36} color={Colors.textSecondary} />
                <Text style={[styles.emptyTitle, { color: colors.text }]}>No Active Requests</Text>
                <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
                  You don't have any ongoing grocery requests. Create a new shopping list to get started!
                </Text>
                <TouchableOpacity
                  onPress={() => setActiveTab('NEW_LIST')}
                  style={[styles.addItemBtn, { marginTop: 16 }]}
                >
                  <Text style={styles.addItemBtnText}>+ Create Grocery List</Text>
                </TouchableOpacity>
              </View>
            ) : (
              activeRequests.map((req) => {
                const status = req.status || GROCERY_STATUS.PENDING_ADMIN_REVIEW;
                const isQuoteReady = status === GROCERY_STATUS.QUOTE_READY;
                const isConfirmed = status === GROCERY_STATUS.CONFIRMED || status === 'admin_accepted' || status === 'preparing' || status === 'ready_for_pickup';
                const isRiderAssigned = status === GROCERY_STATUS.RIDER_ASSIGNED || status === 'rider_accepted' || status === 'picked_up' || status === 'out_for_delivery' || status === 'on_the_way';

                return (
                  <View
                    key={req.id}
                    style={[
                      styles.activeRequestHeroCard,
                      { backgroundColor: colors.card, borderColor: isQuoteReady ? '#F59E0B' : isConfirmed || isRiderAssigned ? Colors.primary : colors.border },
                      Shadow.md,
                    ]}
                  >
                    {/* Header: Request ID & Time */}
                    <View style={styles.requestCardHeader}>
                      <View>
                        <Text style={styles.requestHeroId}>{req.id}</Text>
                        <Text style={[styles.requestCreatedTime, { color: colors.textSecondary }]}>
                          Submitted {formatTime(req.createdAt)}
                        </Text>
                      </View>

                      {/* Status Pill */}
                      <View style={[
                        styles.requestStatusBadge,
                        {
                          backgroundColor: isQuoteReady
                            ? '#FEF3C7'
                            : isConfirmed || isRiderAssigned
                            ? 'rgba(34,197,94,0.15)'
                            : '#EFF6FF',
                        }
                      ]}>
                        <View style={[
                          styles.statusDot,
                          {
                            backgroundColor: isQuoteReady
                              ? '#F59E0B'
                              : isConfirmed || isRiderAssigned
                              ? Colors.success
                              : '#3B82F6',
                          }
                        ]} />
                        <Text style={[
                          styles.requestStatusText,
                          {
                            color: isQuoteReady
                              ? '#B45309'
                              : isConfirmed || isRiderAssigned
                              ? '#15803D'
                              : '#1D4ED8',
                          }
                        ]}>
                          {isQuoteReady
                            ? '🟢 Quote Ready'
                            : isRiderAssigned
                            ? '🛵 Rider Assigned'
                            : isConfirmed
                            ? '🔵 Order Confirmed'
                            : '🟡 Waiting for Admin Quote'}
                        </Text>
                      </View>
                    </View>

                    {/* Status Descriptive Message */}
                    <View style={[
                      styles.statusMessageBanner,
                      {
                        backgroundColor: isQuoteReady
                          ? 'rgba(245,158,11,0.08)'
                          : isConfirmed || isRiderAssigned
                          ? 'rgba(34,197,94,0.08)'
                          : 'rgba(59,130,246,0.08)',
                      }
                    ]}>
                      <Ionicons
                        name={isQuoteReady ? "cash-outline" : isRiderAssigned ? "bicycle-outline" : isConfirmed ? "bag-check-outline" : "time-outline"}
                        size={18}
                        color={isQuoteReady ? "#B45309" : isConfirmed || isRiderAssigned ? "#15803D" : "#1D4ED8"}
                      />
                      <Text style={[
                        styles.statusMessageText,
                        {
                          color: isQuoteReady ? "#B45309" : isConfirmed || isRiderAssigned ? "#15803D" : "#1D4ED8"
                        }
                      ]}>
                        {isQuoteReady
                          ? 'Admin calculated live supermarket price. Review the breakdown below and choose payment method.'
                          : isRiderAssigned
                          ? `Personal shopper ${req.riderName || 'Delivery Partner'} is assigned to collect your items.`
                          : isConfirmed
                          ? 'Quote accepted! Personal shopper is gathering your groceries at the supermarket.'
                          : 'Our team is checking availability and local supermarket prices for your items.'}
                      </Text>
                    </View>

                    {/* Submitted Items List */}
                    <View style={styles.requestedItemsBox}>
                      <Text style={[styles.requestedItemsTitle, { color: colors.text }]}>Shopping List Items:</Text>
                      {Array.isArray(req.itemsList) && req.itemsList.map((item, idx) => (
                        <View key={idx} style={styles.requestedItemRow}>
                          <Text style={{ fontSize: 13, color: Colors.primary }}>•</Text>
                          <Text style={[styles.requestedItemName, { color: colors.text }]}>
                            {item.name} <Text style={{ fontFamily: FontFamily.bold }}>({item.qty})</Text>
                            {item.note ? <Text style={{ color: colors.textSecondary, fontFamily: FontFamily.regular }}> — {item.note}</Text> : null}
                          </Text>
                        </View>
                      ))}
                    </View>

                    {/* Delivery Address */}
                    <View style={[styles.addressBox, { borderColor: colors.border }]}>
                      <Ionicons name="location" size={14} color={Colors.primary} />
                      <Text style={[styles.addressBoxText, { color: colors.textSecondary }]} numberOfLines={2}>
                        {req.deliveryAddress || 'Customer Address, Banahatti'}
                      </Text>
                    </View>

                    {/* ─── LIVE PRICE QUOTE CARD (When quote_ready) ─── */}
                    {req.quote && (
                      <View style={[styles.quoteCard, { borderColor: '#F59E0B', backgroundColor: isDark ? 'rgba(245,158,11,0.05)' : '#FFFBEB' }]}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                          <Ionicons name="receipt-outline" size={18} color="#B45309" />
                          <Text style={{ fontFamily: FontFamily.bold, fontSize: 13, color: '#B45309' }}>
                            Itemized Price Breakdown
                          </Text>
                        </View>

                        <View style={styles.quoteRow}>
                          <Text style={styles.quoteLabel}>Estimated Items Price</Text>
                          <Text style={styles.quoteValue}>₹{req.quote.itemPrice}</Text>
                        </View>
                        <View style={styles.quoteRow}>
                          <Text style={styles.quoteLabel}>Personal Sourcing Fee</Text>
                          <Text style={styles.quoteValue}>₹{req.quote.serviceFee}</Text>
                        </View>
                        <View style={styles.quoteRow}>
                          <Text style={styles.quoteLabel}>Express Delivery Fee</Text>
                          <Text style={styles.quoteValue}>₹{req.quote.deliveryFee}</Text>
                        </View>

                        <View style={styles.quoteDivider} />

                        <View style={styles.quoteTotalRow}>
                          <Text style={styles.quoteTotalLabel}>Grand Total</Text>
                          <Text style={styles.quoteTotalValue}>₹{req.totalAmount || req.quote.total}</Text>
                        </View>

                        {req.quote.notes ? (
                          <Text style={styles.quoteNotesText}>Note from Admin: "{req.quote.notes}"</Text>
                        ) : null}
                      </View>
                    )}

                    {/* ─── ACTION BUTTONS ─── */}
                    {isQuoteReady ? (
                      <View style={styles.quoteActionsRow}>
                        <TouchableOpacity
                          onPress={() => handleOpenAcceptModal(req.id)}
                          disabled={isAcceptingId === req.id || isRejectingId === req.id}
                          style={styles.acceptQuoteBtn}
                          activeOpacity={0.85}
                        >
                          <LinearGradient colors={['#15803D', '#166534']} style={styles.acceptQuoteGradient}>
                            {isAcceptingId === req.id ? (
                              <ActivityIndicator size="small" color="#fff" />
                            ) : (
                              <>
                                <Ionicons name="checkmark-circle" size={16} color="#fff" />
                                <Text style={styles.acceptQuoteBtnText}>Accept & Select Payment ➔</Text>
                              </>
                            )}
                          </LinearGradient>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => handleRejectQuote(req.id)}
                          disabled={isAcceptingId === req.id || isRejectingId === req.id}
                          style={[styles.rejectQuoteBtn, { borderColor: colors.border }]}
                          activeOpacity={0.85}
                        >
                          {isRejectingId === req.id ? (
                            <ActivityIndicator size="small" color={Colors.error} />
                          ) : (
                            <Text style={styles.rejectQuoteBtnText}>Decline</Text>
                          )}
                        </TouchableOpacity>
                      </View>
                    ) : isConfirmed || isRiderAssigned ? (
                      <TouchableOpacity
                        onPress={() => {
                          console.log('[TG] Track button pressed for:', req.id);
                          console.log('[TG] Navigation started ->', `/order-tracking/${encodeURIComponent(req.id)}`);
                          router.push(`/order-tracking/${encodeURIComponent(req.id)}`);
                        }}
                        style={styles.trackOrderBtn}
                        activeOpacity={0.9}
                      >
                        <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.trackOrderGradient}>
                          <Ionicons name="navigate" size={16} color="#fff" />
                          <Text style={styles.trackOrderBtnText}>
                            {isRiderAssigned ? 'Track Live Delivery Partner (GPS) ➔' : 'Track Order Status ➔'}
                          </Text>
                        </LinearGradient>
                      </TouchableOpacity>
                    ) : (
                      <View style={styles.waitingFooterRow}>
                        <Ionicons name="hourglass-outline" size={15} color={colors.textSecondary} />
                        <Text style={[styles.waitingFooterText, { color: colors.textSecondary }]}>
                          Awaiting Admin Quote • Real-time notification active
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </View>
        )}

        {/* ═════════════════════════════════════════════════════════════ */}
        {/* TAB 3: PAST COMPLETED & CANCELLED REQUESTS                   */}
        {/* ═════════════════════════════════════════════════════════════ */}
        {activeTab === 'PAST_REQUESTS' && (
          <View>
            {pastRequests.length === 0 ? (
              <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Ionicons name="time-outline" size={36} color={Colors.textSecondary} />
                <Text style={[styles.emptyTitle, { color: colors.text }]}>No Past Requests</Text>
                <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
                  Delivered and completed personal shopper requests will appear here.
                </Text>
              </View>
            ) : (
              pastRequests.map((req) => {
                const isDelivered = req.status === GROCERY_STATUS.DELIVERED || req.status === 'delivered';
                return (
                  <View key={req.id} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <View>
                        <Text style={{ fontFamily: FontFamily.bold, fontSize: 13, color: colors.text }}>
                          {req.id}
                        </Text>
                        <Text style={{ fontSize: 10, color: colors.textSecondary }}>
                          {formatDate(req.createdAt)} • {formatTime(req.createdAt)}
                        </Text>
                      </View>
                      <View style={[
                        styles.requestStatusBadge,
                        { backgroundColor: isDelivered ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)' }
                      ]}>
                        <Text style={{ fontSize: 10, fontFamily: FontFamily.bold, color: isDelivered ? Colors.success : Colors.error }}>
                          {isDelivered ? '✓ DELIVERED' : 'CANCELLED'}
                        </Text>
                      </View>
                    </View>

                    <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 8 }}>
                      Items: {Array.isArray(req.itemsList) ? req.itemsList.map(i => `${i.name} (${i.qty})`).join(', ') : 'Grocery items'}
                    </Text>

                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.05)', paddingTop: 8 }}>
                      <Text style={{ fontFamily: FontFamily.bold, fontSize: 13, color: colors.text }}>
                        Total: ₹{req.totalAmount || 0}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 8 }}>
                        {isDelivered && (
                          <TouchableOpacity
                            onPress={() => setRatingModalReq(req)}
                            style={[styles.smallBtn, { backgroundColor: 'rgba(245,158,11,0.15)' }]}
                          >
                            <Text style={{ fontFamily: FontFamily.bold, fontSize: 11, color: '#D97706' }}>
                              ⭐ Rate
                            </Text>
                          </TouchableOpacity>
                        )}
                        <TouchableOpacity
                          onPress={() => {
                            console.log('[TG] Track button pressed for:', req.id);
                            console.log('[TG] Navigation started ->', `/order-tracking/${encodeURIComponent(req.id)}`);
                            router.push(`/order-tracking/${encodeURIComponent(req.id)}`);
                          }}
                          style={[styles.smallBtn, { backgroundColor: 'rgba(21,128,61,0.12)' }]}
                        >
                          <Text style={{ fontFamily: FontFamily.bold, fontSize: 11, color: Colors.primary }}>
                            Receipt ➔
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>
        )}
      </ScrollView>

      {/* ─── MODAL 1: EDIT ITEM IN SHOPPING LIST ──────────────────────── */}
      <Modal visible={!!editingItem} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>✏️ Edit Grocery Item</Text>
              <TouchableOpacity onPress={() => setEditingItem(null)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.border }]}
              placeholder="Item Name"
              value={editName}
              onChangeText={setEditName}
            />
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.border }]}
              placeholder="Quantity (e.g. 5 kg)"
              value={editQty}
              onChangeText={setEditQty}
            />
            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.border }]}
              placeholder="Brand / Note"
              value={editNote}
              onChangeText={setEditNote}
            />

            <TouchableOpacity onPress={handleSaveEdit} style={styles.addItemBtn}>
              <Text style={styles.addItemBtnText}>Save Changes</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 2: SAVED ADDRESSES SELECTOR ───────────────────────── */}
      <Modal visible={showSavedAddressModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card, maxHeight: '80%' }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>🏠 Saved Addresses</Text>
              <TouchableOpacity onPress={() => setShowSavedAddressModal(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {savedAddresses && savedAddresses.length > 0 ? (
                savedAddresses.map((addr) => (
                  <TouchableOpacity
                    key={addr.id}
                    onPress={() => handleSelectSavedAddress(addr)}
                    style={[styles.addressItemRow, { borderColor: colors.border }]}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name={addr.type === 'work' ? 'briefcase' : addr.type === 'home' ? 'home' : 'location'}
                      size={20}
                      color={Colors.primary}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.addressItemLabel, { color: colors.text }]}>{addr.label || 'Address'}</Text>
                      <Text style={[styles.addressItemContent, { color: colors.textSecondary }]}>
                        {addr.formattedAddress || `${addr.address || addr.streetAddress || ''}, ${addr.city || addr.area || 'Rabkavi Banhatti'} - ${addr.pincode || '587311'}`}
                      </Text>
                    </View>
                    <Ionicons name="checkmark-circle" size={20} color={(selectedAddress?.id === addr.id || selectedAddress?.addressId === addr.addressId) ? Colors.primary : 'transparent'} />
                  </TouchableOpacity>
                ))
              ) : (
                <Text style={{ color: colors.textSecondary, textAlign: 'center', marginVertical: 20 }}>
                  No saved addresses found.
                </Text>
              )}

              <TouchableOpacity
                onPress={() => {
                  setShowSavedAddressModal(false);
                  router.push('/addresses');
                }}
                style={[styles.manageAddressBtn, { borderColor: Colors.primary }]}
              >
                <Ionicons name="add-circle-outline" size={18} color={Colors.primary} />
                <Text style={{ fontFamily: FontFamily.bold, fontSize: 12, color: Colors.primary }}>
                  + Manage / Add New Address
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 3: GPS LOCATION VERIFICATION & CONFIRMATION ───────── */}
      <Modal visible={showGpsModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="navigate-circle" size={22} color="#15803D" />
                <Text style={[styles.modalTitle, { color: colors.text }]}>GPS Location</Text>
              </View>
              <TouchableOpacity onPress={() => setShowGpsModal(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            {gpsStatus === 'detecting' ? (
              <View style={{ paddingVertical: 30, alignItems: 'center' }}>
                <ActivityIndicator size="large" color={Colors.primary} />
                <Text style={[styles.loadingModalText, { color: colors.text }]}>Detecting your GPS location...</Text>
                <Text style={[styles.subModalText, { color: colors.textSecondary }]}>
                  Please allow browser/device location permission if prompted.
                </Text>
              </View>
            ) : gpsStatus === 'error' ? (
              <View style={{ paddingVertical: 20 }}>
                <View style={[styles.errorBanner, { backgroundColor: 'rgba(239,68,68,0.1)' }]}>
                  <Ionicons name="alert-circle" size={20} color={Colors.error} />
                  <Text style={[styles.errorBannerText, { color: Colors.error }]}>{gpsErrorMsg}</Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
                  <TouchableOpacity onPress={handleDetectGpsLocation} style={[styles.addItemBtn, { flex: 1 }]}>
                    <Text style={styles.addItemBtnText}>🔄 Try Again</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setShowGpsModal(false);
                      setShowSavedAddressModal(true);
                    }}
                    style={[styles.rejectQuoteBtn, { flex: 1, borderColor: colors.border }]}
                  >
                    <Text style={[styles.rejectQuoteBtnText, { color: colors.text }]}>🏠 Saved Addresses</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <View>
                {/* Accuracy & Coordinates Info */}
                {gpsCoords && (
                  <View style={[styles.coordsPill, { backgroundColor: 'rgba(34,197,94,0.1)' }]}>
                    <Text style={{ fontFamily: FontFamily.bold, fontSize: 10, color: '#15803D' }}>
                      📍 Lat: {gpsCoords.latitude.toFixed(4)}°, Long: {gpsCoords.longitude.toFixed(4)}° (±{gpsCoords.accuracy}m)
                    </Text>
                  </View>
                )}

                <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Street / Building Address</Text>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                  value={detectedStreet}
                  onChangeText={setDetectedStreet}
                  placeholder="House/Street"
                />

                <View style={styles.row}>
                  <View style={{ flex: 1.5 }}>
                    <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Area / Locality</Text>
                    <TextInput
                      style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                      value={detectedArea}
                      onChangeText={setDetectedArea}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Pincode</Text>
                    <TextInput
                      style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                      value={detectedPincode}
                      onChangeText={setDetectedPincode}
                    />
                  </View>
                </View>

                {/* Open in Google Maps Link */}
                {gpsCoords && (
                  <TouchableOpacity
                    onPress={() => {
                      const url = getGoogleMapsUrl(gpsCoords.latitude, gpsCoords.longitude);
                      Linking.openURL(url);
                    }}
                    style={styles.googleMapsBtn}
                  >
                    <Ionicons name="map-outline" size={15} color={Colors.primary} />
                    <Text style={{ fontFamily: FontFamily.bold, fontSize: 11, color: Colors.primary }}>
                      Open exact GPS in Google Maps ➔
                    </Text>
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  onPress={handleConfirmGpsAddress}
                  style={[styles.addItemBtn, { marginTop: 12 }]}
                  activeOpacity={0.85}
                >
                  <Ionicons name="checkmark-circle" size={16} color="#fff" />
                  <Text style={styles.addItemBtnText}>Confirm & Use As Delivery Address</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 4: MANUAL EDIT ADDRESS TEXT ────────────────────────── */}
      <Modal visible={showManualEditModal} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>✏️ Edit Address Text</Text>
              <TouchableOpacity onPress={() => setShowManualEditModal(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.border, height: 90, textAlignVertical: 'top' }]}
              value={currentAddressText}
              onChangeText={setCurrentAddressText}
              placeholder="Enter complete delivery address..."
              multiline
            />

            <TouchableOpacity
              onPress={() => {
                setShowManualEditModal(false);
                Toast.success('Delivery address updated');
              }}
              style={styles.addItemBtn}
            >
              <Text style={styles.addItemBtnText}>Save Address</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 5: PAYMENT SELECTION ON QUOTE ACCEPTANCE ──────────── */}
      <Modal visible={showPaymentModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>💳 Select Payment Method</Text>
              <TouchableOpacity onPress={() => setShowPaymentModal(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={() => setSelectedPaymentMethod('COD')}
              style={[
                styles.paymentOptionCard,
                { borderColor: selectedPaymentMethod === 'COD' ? '#15803D' : colors.border, backgroundColor: selectedPaymentMethod === 'COD' ? 'rgba(21,128,61,0.08)' : colors.card }
              ]}
            >
              <Ionicons name="cash-outline" size={22} color="#15803D" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.paymentOptionTitle, { color: colors.text }]}>Cash on Delivery (COD)</Text>
                <Text style={[styles.paymentOptionSub, { color: colors.textSecondary }]}>Pay in cash when groceries arrive</Text>
              </View>
              <Ionicons name={selectedPaymentMethod === 'COD' ? "radio-button-on" : "radio-button-off"} size={20} color="#15803D" />
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setSelectedPaymentMethod('MANUAL_UPI')}
              style={[
                styles.paymentOptionCard,
                { borderColor: selectedPaymentMethod === 'MANUAL_UPI' ? '#15803D' : colors.border, backgroundColor: selectedPaymentMethod === 'MANUAL_UPI' ? 'rgba(21,128,61,0.08)' : colors.card }
              ]}
            >
              <Ionicons name="qr-code-outline" size={22} color="#15803D" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.paymentOptionTitle, { color: colors.text }]}>Manual UPI Payment</Text>
                <Text style={[styles.paymentOptionSub, { color: colors.textSecondary }]}>Pay via GPay/PhonePe/Paytm QR</Text>
              </View>
              <Ionicons name={selectedPaymentMethod === 'MANUAL_UPI' ? "radio-button-on" : "radio-button-off"} size={20} color="#15803D" />
            </TouchableOpacity>

            {selectedPaymentMethod === 'MANUAL_UPI' && (
              <View style={{ marginVertical: 10 }}>
                <TextInput
                  style={[styles.input, { color: colors.text, borderColor: colors.border }]}
                  placeholder="Enter UPI Reference / UTR Number"
                  placeholderTextColor={Colors.textSecondary}
                  value={utrNumber}
                  onChangeText={setUtrNumber}
                />
              </View>
            )}

            <TouchableOpacity
              onPress={handleConfirmQuoteAcceptance}
              style={[styles.addItemBtn, { marginTop: 14 }]}
              disabled={!!isAcceptingId}
            >
              {isAcceptingId ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Text style={styles.addItemBtnText}>Confirm Order with {selectedPaymentMethod === 'MANUAL_UPI' ? 'Manual UPI' : 'COD'} ➔</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── MODAL 6: RATE DELIVERED GROCERY ORDER ───────────────────── */}
      <Modal visible={!!ratingModalReq} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>⭐ Rate Your Delivery</Text>
              <TouchableOpacity onPress={() => setRatingModalReq(null)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            <Text style={{ color: colors.textSecondary, fontSize: 12, marginBottom: 14, textAlign: 'center' }}>
              How was your personal shopping and grocery delivery experience?
            </Text>

            <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, marginBottom: 16 }}>
              {[1, 2, 3, 4, 5].map((s) => (
                <TouchableOpacity key={s} onPress={() => setStarRating(s)}>
                  <Ionicons name={s <= starRating ? "star" : "star-outline"} size={32} color="#F59E0B" />
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              style={[styles.input, { color: colors.text, borderColor: colors.border, height: 70, textAlignVertical: 'top' }]}
              placeholder="Any comments or feedback? (Optional)"
              placeholderTextColor={Colors.textSecondary}
              value={feedbackNote}
              onChangeText={setFeedbackNote}
              multiline
            />

            <TouchableOpacity onPress={() => handleSubmitRating(ratingModalReq?.id)} style={styles.addItemBtn}>
              <Text style={styles.addItemBtnText}>Submit Rating</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Central Location Map Picker Modal */}
      <LocationMapPickerModal
        visible={showMapPickerModal}
        onClose={() => setShowMapPickerModal(false)}
        onSelectLocation={handleMapLocationPicked}
        title="Pin Grocery Delivery Location"
        mode="drop"
        initialCoords={gpsCoords ? { latitude: gpsCoords.lat || gpsCoords.latitude, longitude: gpsCoords.lng || gpsCoords.longitude } : null}
        initialAddress={currentAddressText}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  backBtn: { padding: 4 },
  brandingText: {
    color: '#15803D',
    fontFamily: FontFamily.bold,
    fontSize: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base },
  tabsBar: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    paddingHorizontal: Spacing.base,
  },
  tabButton: {
    flex: 1,
    paddingVertical: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabButtonActive: {
    borderBottomColor: '#15803D',
  },
  tabButtonText: {
    fontFamily: FontFamily.medium,
    fontSize: 12,
  },
  tabButtonTextActive: {
    color: '#15803D',
    fontFamily: FontFamily.bold,
  },
  quoteNotificationDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#F59E0B',
  },
  content: { flex: 1, padding: Spacing.base },
  helperBanner: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.base,
  },
  helperTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#fff', marginBottom: 4 },
  helperSubtitle: { fontFamily: FontFamily.regular, fontSize: 11, color: 'rgba(255,255,255,0.9)', lineHeight: 17 },
  activeAlertNotice: {
    backgroundColor: 'rgba(34,197,94,0.12)',
    borderColor: 'rgba(34,197,94,0.3)',
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: Spacing.base,
  },
  activeAlertNoticeTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#15803D',
  },
  activeAlertNoticeSub: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: '#166534',
    marginTop: 2,
  },
  card: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    marginBottom: Spacing.base,
    borderWidth: 1,
  },
  cardTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, marginBottom: Spacing.sm },
  countPill: {
    backgroundColor: 'rgba(21,128,61,0.12)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  countPillText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: '#15803D',
  },
  row: { flexDirection: 'row', gap: 10 },
  input: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: 12,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    marginBottom: 10,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
  },
  addItemBtn: {
    backgroundColor: '#15803D',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
    borderRadius: BorderRadius.md,
  },
  addItemBtnText: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
  },
  emptyText: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.regular,
    marginTop: 6,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 10,
  },
  itemIdx: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(21,128,61,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemIdxText: {
    fontSize: 10,
    fontFamily: FontFamily.bold,
    color: '#15803D',
  },
  itemName: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  itemSub: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    marginTop: 2,
  },
  iconBtn: {
    padding: 6,
  },
  activeAddressBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: 10,
  },
  addressTypeIcon: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeAddressLabel: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  activeAddressContent: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    marginTop: 2,
  },
  locationActionGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  locationActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 8,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  locationActionText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
  },
  summaryBox: {
    padding: 12,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.sm,
  },
  submitBtn: {
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    marginTop: Spacing.xs,
    ...Shadow.md,
  },
  submitGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  submitText: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  activeRequestHeroCard: {
    borderRadius: BorderRadius.xl,
    padding: 16,
    borderWidth: 1.5,
    marginBottom: 16,
  },
  requestCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  requestHeroId: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    letterSpacing: 0.5,
  },
  requestCreatedTime: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    marginTop: 2,
  },
  requestStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  requestStatusText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
  },
  statusMessageBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: BorderRadius.md,
    marginBottom: 12,
  },
  statusMessageText: {
    flex: 1,
    fontFamily: FontFamily.medium,
    fontSize: 11,
    lineHeight: 16,
  },
  requestedItemsBox: {
    marginBottom: 12,
  },
  requestedItemsTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    marginBottom: 6,
  },
  requestedItemRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    marginBottom: 4,
  },
  requestedItemName: {
    fontSize: 12,
    flex: 1,
    lineHeight: 18,
  },
  addressBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 8,
    borderTopWidth: 1,
    marginBottom: 12,
  },
  addressBoxText: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    flex: 1,
  },
  quoteCard: {
    borderWidth: 1.5,
    borderRadius: BorderRadius.lg,
    padding: 12,
    marginBottom: 14,
  },
  quoteRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  quoteLabel: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: 'rgba(0,0,0,0.6)',
  },
  quoteValue: {
    fontFamily: FontFamily.medium,
    fontSize: 12,
    color: '#000',
  },
  quoteDivider: {
    height: 1,
    backgroundColor: 'rgba(245,158,11,0.3)',
    marginVertical: 6,
  },
  quoteTotalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quoteTotalLabel: {
    fontFamily: FontFamily.bold,
    fontSize: 14,
    color: '#B45309',
  },
  quoteTotalValue: {
    fontFamily: FontFamily.bold,
    fontSize: 16,
    color: '#B45309',
  },
  quoteNotesText: {
    fontSize: 11,
    fontFamily: FontFamily.regular,
    color: '#92400E',
    marginTop: 6,
    fontStyle: 'italic',
  },
  quoteActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  acceptQuoteBtn: {
    flex: 2,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
  },
  acceptQuoteGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  acceptQuoteBtnText: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  rejectQuoteBtn: {
    flex: 1,
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  rejectQuoteBtnText: {
    color: Colors.error,
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  trackOrderBtn: {
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    marginTop: 4,
  },
  trackOrderGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
  },
  trackOrderBtnText: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  waitingFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 8,
  },
  waitingFooterText: {
    fontSize: 11,
    fontFamily: FontFamily.medium,
  },
  emptyCard: {
    padding: 30,
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    alignItems: 'center',
    marginTop: 20,
  },
  emptyTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    marginTop: 10,
  },
  emptySubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  smallBtn: {
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: BorderRadius.sm,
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
    maxWidth: 420,
    borderRadius: BorderRadius.xl,
    padding: 18,
    ...Shadow.lg,
  },
  modalTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
  },
  fieldLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    marginBottom: 4,
  },
  coordsPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
    marginBottom: 10,
    alignSelf: 'flex-start',
  },
  googleMapsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  loadingModalText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    marginTop: 12,
  },
  subModalText: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: BorderRadius.md,
  },
  errorBannerText: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    flex: 1,
    lineHeight: 16,
  },
  addressItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  addressItemLabel: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  addressItemContent: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    marginTop: 2,
  },
  manageAddressBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    marginTop: 14,
  },
  paymentOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
    marginBottom: 10,
  },
  paymentOptionTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  paymentOptionSub: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    marginTop: 2,
  },
});
