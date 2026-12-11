import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, Modal, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, Platform, Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../constants/theme';
import { Toast } from './ui/Toast';
import SoundManager from '../utils/SoundManager';
import { auth } from '@fooddelivery/shared/firebaseConfig';
import { signOut } from 'firebase/auth';
import {
  adminCreateRiderAccount, validateFourDigitPin
} from '@fooddelivery/shared/services/authService';
import {
  getAvailableRiders, listenToRiders, updateDriver, deleteDriver,
  DRIVER_TYPES, VEHICLE_TYPES, DRIVER_STATUS
} from '@fooddelivery/shared/services/riderService';
import { createAdvertisement, getAdvertisements, AD_TYPE } from '@fooddelivery/shared/services/adService';
import {
  getFareSettings, updateFareSettings, listenToFareSettings, DEFAULT_FARE_RULES,
  listenToTaxiRides, assignDriverToTaxiRide, updateTaxiRideStatus, RIDE_STATUS
} from '@fooddelivery/shared/services/taxiService';
import {
  listenToGroceryRequests, submitAdminQuote, assignGroceryRider, GROCERY_STATUS
} from '@fooddelivery/shared/services/groceryService';
import {
  listenToAllPaymentSettings, updateServicePaymentSettings, uploadPaymentQrToStorage,
  PAYMENT_SERVICES, PAYMENT_SERVICE_KEYS, DEFAULT_SERVICE_PAYMENT_CONFIGS
} from '@fooddelivery/shared/services/paymentSettingsService';
import { pickImage } from '@fooddelivery/shared/services/imageUploadService';
import {
  listenToAdminNotifications, markAllAdminNotificationsAsRead, deleteAdminNotification,
  NOTIFICATION_PRIORITY
} from '@fooddelivery/shared/services/notificationService';
import {
  listenToAuditLogs
} from '@fooddelivery/shared/services/auditService';
import {
  ADMIN_ROLES, listenToAdminTeam, createAdminAccount, updateAdminAccountStatus
} from '@fooddelivery/shared/services/adminService';
import {
  listenToAdminReviews, updateReviewStatus, deleteReview, computeReviewsSummary, REVIEW_STATUS
} from '@fooddelivery/shared/services/reviewService';
import {
  listenToGlobalPlatformStatus,
  updateGlobalPlatformStatus,
  getPlatformAvailability,
  isPlatformCurrentlyOpen,
  DEFAULT_PLATFORM_SETTINGS,
  formatTimeTo12Hour,
  getISTDate,
} from '@fooddelivery/shared/services/platformAvailabilityService';
import { safeAddressString } from '@fooddelivery/shared/services/addressService';
import { router } from 'expo-router';

const OPERATIONAL_MODULES = [
  { id: 'global_status', name: '🌐 Platform Status', icon: 'globe-outline' },
  { id: 'drivers', name: '🛵 Drivers & Riders', icon: 'bicycle-outline' },
  { id: 'grocery', name: '🛒 Grocery Requests', icon: 'basket-outline' },
  { id: 'taxi', name: '🚕 Taxi & Rides', icon: 'car-outline' },
  { id: 'reviews', name: '⭐ Customer Reviews & Ratings', icon: 'star-outline' },
  { id: 'notifications', name: '🔔 Notification Center', icon: 'notifications-outline' },
  { id: 'ads', name: '📢 Ads & Campaigns', icon: 'megaphone-outline' },
];

const SUPER_ADMIN_MODULES = [
  { id: 'fare_settings', name: '⚙️ Taxi Fare Rules', icon: 'calculator-outline' },
  { id: 'payment_settings', name: '💳 Payment & Billing', icon: 'card-outline' },
  { id: 'admins', name: '👑 Super Admin Team', icon: 'shield-checkmark-outline' },
  { id: 'audit_logs', name: '📜 Audit Trail', icon: 'document-text-outline' },
];

export default function ManagementHubModal({ visible, onClose, isSuperAdmin = false, userRole, initialModule = 'drivers' }) {
  const [activeModule, setActiveModule] = useState(initialModule || 'drivers');
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [logoutStatus, setLogoutStatus] = useState('READY'); // READY | EXECUTING | Logout successful

  // Synchronize active module if opened with a specific initial module
  useEffect(() => {
    if (initialModule && visible) {
      setActiveModule(initialModule);
    }
  }, [initialModule, visible]);

  // Dynamic modules list strictly respecting RBAC
  const availableModules = isSuperAdmin
    ? [...OPERATIONAL_MODULES, ...SUPER_ADMIN_MODULES]
    : OPERATIONAL_MODULES;

  // Ensure active module is allowed for current role
  useEffect(() => {
    if (!isSuperAdmin && !OPERATIONAL_MODULES.some(m => m.id === activeModule)) {
      setActiveModule('drivers');
    }
  }, [isSuperAdmin, activeModule]);

  // Reset status on modal open
  useEffect(() => {
    if (visible) {
      setLogoutStatus('READY');
      setIsSigningOut(false);
    }
  }, [visible]);

  // Drivers
  const [drivers, setDrivers] = useState([]);
  const [isDriverAddOpen, setIsDriverAddOpen] = useState(false);
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [driverPin, setDriverPin] = useState('');
  const [driverType, setDriverType] = useState(DRIVER_TYPES.BOTH);
  const [vehicleType, setVehicleType] = useState(VEHICLE_TYPES.BIKE);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [creatingDriver, setCreatingDriver] = useState(false);

  // Grocery
  const [groceryRequests, setGroceryRequests] = useState([]);
  const [quotingGroceryId, setQuotingGroceryId] = useState(null);
  const [quoteItemPrice, setQuoteItemPrice] = useState('');
  const [quoteServiceFee, setQuoteServiceFee] = useState('20');
  const [quoteDeliveryFee, setQuoteDeliveryFee] = useState('30');
  const [quoteNotes, setQuoteNotes] = useState('');

  // Taxi & Rides
  const [taxiRequests, setTaxiRequests] = useState([]);
  const [fareRules, setFareRules] = useState(DEFAULT_FARE_RULES);
  const [selectedFareVehicle, setSelectedFareVehicle] = useState('AUTO');

  // Service-Wise Payment & Billing Settings (Super Admin Only)
  const [allPaymentConfigs, setAllPaymentConfigs] = useState(DEFAULT_SERVICE_PAYMENT_CONFIGS);
  const [selectedPaymentServiceKey, setSelectedPaymentServiceKey] = useState(PAYMENT_SERVICE_KEYS.FOOD_DELIVERY);
  const [savingPaymentSettings, setSavingPaymentSettings] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [uploadingQrProgress, setUploadingQrProgress] = useState(0);
  const qrFileInputRef = useRef(null);

  // Notifications Center
  const [notifications, setNotifications] = useState([]);
  const [notifFilter, setNotifFilter] = useState('ALL'); // ALL | CRITICAL | HIGH | NORMAL

  // Super Admin Team (Super Admin Only)
  const [adminTeam, setAdminTeam] = useState([]);
  const [isAdminAddOpen, setIsAdminAddOpen] = useState(false);
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  const [newAdminRole, setNewAdminRole] = useState(ADMIN_ROLES.ADMIN);
  const [creatingAdmin, setCreatingAdmin] = useState(false);

  // Audit Logs (Super Admin Only)
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditSearchQuery, setAuditSearchQuery] = useState('');

  // Ads
  const [ads, setAds] = useState([]);
  const [isAdAddOpen, setIsAdAddOpen] = useState(false);
  const [adTitle, setAdTitle] = useState('');
  const [adDescription, setAdDescription] = useState('');
  const [adType, setAdType] = useState(AD_TYPE.LOCAL_BUSINESS);

  // Reviews & Ratings State
  const [reviews, setReviews] = useState([]);
  const [reviewServiceFilter, setReviewServiceFilter] = useState('ALL');
  const [reviewRatingFilter, setReviewRatingFilter] = useState('ALL');

  // Global Platform Operating Status State
  const [globalRawSettings, setGlobalRawSettings] = useState(DEFAULT_PLATFORM_SETTINGS);
  const [globalStatus, setGlobalStatus] = useState('ACTIVE');
  const [globalForceStatus, setGlobalForceStatus] = useState('NONE');
  const [globalOpeningTime, setGlobalOpeningTime] = useState('07:00');
  const [globalClosingTime, setGlobalClosingTime] = useState('00:00');
  const [globalClosedTitle, setGlobalClosedTitle] = useState("We're Currently Closed");
  const [globalClosedMessage, setGlobalClosedMessage] = useState('');
  const [globalReopeningMessage, setGlobalReopeningMessage] = useState('');
  const [globalRiderTitle, setGlobalRiderTitle] = useState('Fleet Dispatch Paused');
  const [globalRiderMessage, setGlobalRiderMessage] = useState('The platform is currently offline for new order assignments and ride bookings.');
  const [globalRiderReopeningMessage, setGlobalRiderReopeningMessage] = useState('');
  const [globalNoticeMessage, setGlobalNoticeMessage] = useState('');
  const [isSavingGlobalStatus, setIsSavingGlobalStatus] = useState(false);

  useEffect(() => {
    if (visible) {
      const unsubDrivers = listenToRiders((dList) => setDrivers(dList));
      const unsubGrocery = listenToGroceryRequests((gList) => setGroceryRequests(gList));
      const unsubTaxi = listenToTaxiRides((tList) => setTaxiRequests(tList));
      const unsubNotifs = listenToAdminNotifications((nList) => setNotifications(nList));
      const unsubReviews = listenToAdminReviews((rList) => setReviews(rList));
      const unsubPlatform = listenToGlobalPlatformStatus((statusObj) => {
        if (statusObj && statusObj.rawSettings) {
          const raw = statusObj.rawSettings;
          setGlobalRawSettings(raw);
          setGlobalStatus(raw.status || (raw.isActive !== false ? 'ACTIVE' : 'INACTIVE'));
          setGlobalForceStatus(raw.forceStatus || raw.mode || 'NONE');
          setGlobalOpeningTime(raw.operatingHours?.start || raw.openingTime || '07:00');
          setGlobalClosingTime(raw.operatingHours?.end || raw.closingTime || '00:00');
          setGlobalClosedTitle(raw.customer?.title || raw.closedTitle || "We're Currently Closed");
          setGlobalClosedMessage(raw.customer?.message || raw.closedMessage || raw.noticeMessage || '');
          setGlobalReopeningMessage(raw.customer?.reopeningMessage || raw.reopeningMessage || '');
          setGlobalRiderTitle(raw.rider?.title || 'Fleet Dispatch Paused');
          setGlobalRiderMessage(raw.rider?.message || raw.closedMessage || 'The platform is currently offline for new order assignments and ride bookings.');
          setGlobalRiderReopeningMessage(raw.rider?.reopeningMessage || raw.reopeningMessage || '');
          setGlobalNoticeMessage(raw.noticeMessage || '');
        }
      });
      getAdvertisements().then(aList => setAds(aList)).catch(() => {});

      let unsubFares = () => {};
      let unsubPayment = () => {};
      let unsubTeam = () => {};
      let unsubAudit = () => {};

      // Only subscribe to governance collections if Super Admin
      if (isSuperAdmin) {
        unsubFares = listenToFareSettings((rules) => setFareRules(rules));
        unsubPayment = listenToAllPaymentSettings((allConfigs) => {
          if (allConfigs) {
            setAllPaymentConfigs(allConfigs);
          }
        });
        unsubTeam = listenToAdminTeam((tList) => setAdminTeam(tList));
        unsubAudit = listenToAuditLogs((aList) => setAuditLogs(aList), 60);
      }

      return () => {
        unsubDrivers();
        unsubGrocery();
        unsubTaxi();
        unsubNotifs();
        unsubReviews();
        if (typeof unsubPlatform === 'function') unsubPlatform();
        if (typeof unsubFares === 'function') unsubFares();
        if (typeof unsubPayment === 'function') unsubPayment();
        if (typeof unsubTeam === 'function') unsubTeam();
        if (typeof unsubAudit === 'function') unsubAudit();
      };
    }
  }, [visible, isSuperAdmin]);

  const updatePaymentField = (field, value) => {
    setAllPaymentConfigs((prev) => {
      const current = prev[selectedPaymentServiceKey] || DEFAULT_SERVICE_PAYMENT_CONFIGS[selectedPaymentServiceKey];
      return {
        ...prev,
        [selectedPaymentServiceKey]: {
          ...current,
          [field]: value,
        },
      };
    });
  };

  const handleTriggerQrUpload = async () => {
    if (uploadingQr) return;
    if (Platform.OS === 'web' && qrFileInputRef.current) {
      qrFileInputRef.current.click();
      return;
    }

    // Native Image Picker (Android / iOS)
    try {
      const picked = await pickImage({
        allowsEditing: false,
        quality: 0.85,
      });

      if (!picked) return;

      if (picked.fileSize && picked.fileSize > 10 * 1024 * 1024) {
        Toast.error('Image size must be less than 10MB.');
        return;
      }

      setUploadingQr(true);
      setUploadingQrProgress(25);

      const res = await uploadPaymentQrToStorage({
        fileOrDataUrl: picked.dataUrl || picked.uri,
        serviceKey: selectedPaymentServiceKey,
      });

      if (res && res.downloadUrl) {
        updatePaymentField('upiQrCodeUrl', res.downloadUrl);
        updatePaymentField('qrCodeUrl', res.downloadUrl);
        updatePaymentField('qrImageUrl', res.downloadUrl);
        Toast.success('UPI QR Code uploaded! Click Save to apply changes.');
      }
    } catch (err) {
      console.error('[QR Upload Error Native]:', err);
      Toast.error(err?.message || 'Failed to pick or upload QR Code.');
    } finally {
      setUploadingQr(false);
      setUploadingQrProgress(0);
    }
  };

  const handleQrFileSelected = async (event) => {
    const file = event?.target?.files?.[0];
    if (!file) return;
    if (event.target) event.target.value = '';

    const validTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (file.type && !validTypes.includes(file.type.toLowerCase())) {
      Toast.error('Invalid format. Please upload PNG, JPG, JPEG, or WebP image.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      Toast.error('Image size must be less than 10MB.');
      return;
    }

    setUploadingQr(true);
    setUploadingQrProgress(15);
    try {
      const res = await uploadPaymentQrToStorage({
        fileOrDataUrl: file,
        serviceKey: selectedPaymentServiceKey,
      });

      if (res && res.downloadUrl) {
        updatePaymentField('upiQrCodeUrl', res.downloadUrl);
        updatePaymentField('qrCodeUrl', res.downloadUrl);
        updatePaymentField('qrImageUrl', res.downloadUrl);
        Toast.success('UPI QR Code uploaded! Click Save to apply changes.');
      }
    } catch (err) {
      console.error('[QR Upload Error]:', err);
      Toast.error(err?.message || 'Failed to upload QR Code image.');
    } finally {
      setUploadingQr(false);
      setUploadingQrProgress(0);
    }
  };

  const handleConfirmRemoveQr = () => {
    const doRemove = () => {
      updatePaymentField('upiQrCodeUrl', '');
      updatePaymentField('qrCodeUrl', '');
      updatePaymentField('qrImageUrl', '');
      Toast.info('UPI QR Code removed for this service. Remember to Save settings.');
    };

    if (Platform.OS === 'web') {
      const confirmed = typeof window !== 'undefined' && window.confirm
        ? window.confirm("Remove UPI QR Code?\n\nCustomers will no longer see a custom QR code for this service.")
        : true;
      if (confirmed) doRemove();
    } else {
      Alert.alert(
        "Remove UPI QR Code?",
        "Customers will no longer see a custom QR code for this service.",
        [
          { text: "Cancel", style: "cancel" },
          { text: "Remove", style: "destructive", onPress: doRemove },
        ]
      );
    }
  };

  const handleSavePaymentSettings = async () => {
    if (!isSuperAdmin) {
      Toast.error('Unauthorized: Super Admin access required to edit payment settings.');
      return;
    }
    if (uploadingQr) {
      Toast.error('Please wait for QR code upload to complete before saving.');
      return;
    }
    setSavingPaymentSettings(true);
    try {
      const current = allPaymentConfigs[selectedPaymentServiceKey] || DEFAULT_SERVICE_PAYMENT_CONFIGS[selectedPaymentServiceKey];
      const finalQrUrl = (current.upiQrCodeUrl || current.qrCodeUrl || current.qrImageUrl || '').trim();
      const saved = await updateServicePaymentSettings(
        selectedPaymentServiceKey,
        {
          upiEnabled: current.upiEnabled !== false,
          cashEnabled: current.cashEnabled !== false,
          upiId: (current.upiId || '').trim(),
          merchantName: (current.merchantName || current.accountName || '').trim(),
          instructions: (current.instructions || current.customerInstructions || '').trim(),
          customerInstructions: (current.instructions || current.customerInstructions || '').trim(),
          upiQrCodeUrl: finalQrUrl,
          qrCodeUrl: finalQrUrl,
          qrImageUrl: finalQrUrl,
        },
        { name: 'Super Admin', id: 'admin_root', role: 'SUPER_ADMIN' }
      );
      setAllPaymentConfigs((prev) => ({
        ...prev,
        [selectedPaymentServiceKey]: saved,
      }));
      Toast.success(`Payment settings for ${current.serviceName || 'Service'} saved!`);
    } catch (e) {
      console.error('[AdminPaymentSave error]:', e);
      Toast.error(e?.message || 'Failed to update payment settings');
    } finally {
      setSavingPaymentSettings(false);
    }
  };

  const handleRegisterDriver = async () => {
    if (!driverName.trim() || !driverPhone.trim()) {
      Toast.error('Please enter driver name and phone number');
      return;
    }
    if (!validateFourDigitPin(driverPin)) {
      Toast.error('Please enter a valid 4-digit numeric login PIN');
      return;
    }
    setCreatingDriver(true);
    try {
      await adminCreateRiderAccount({
        name: driverName.trim(),
        mobileNumber: driverPhone.trim(),
        driverType,
        vehicleType,
        vehicleNumber: vehicleNumber.trim() || 'KA-01-EX-1234',
        pin: driverPin.trim(),
      });
      Toast.success(`Driver ${driverName} registered in Firebase!`);
      setIsDriverAddOpen(false);
      setDriverName('');
      setDriverPhone('');
      setDriverPin('');
      setVehicleNumber('');
    } catch (e) {
      Toast.error(e?.message || 'Failed to register driver');
    } finally {
      setCreatingDriver(false);
    }
  };

  const handleCreateAdminAccount = async () => {
    if (!isSuperAdmin) {
      Toast.error('Unauthorized: Only Super Administrators can create staff accounts.');
      return;
    }
    if (!newAdminName.trim() || !newAdminEmail.trim() || !newAdminPassword.trim()) {
      Toast.error('Please fill in all administrator account fields');
      return;
    }
    setCreatingAdmin(true);
    try {
      await createAdminAccount({
        name: newAdminName.trim(),
        email: newAdminEmail.trim(),
        password: newAdminPassword.trim(),
        role: newAdminRole,
        createdBy: 'admin_session',
      });
      Toast.success(`Staff account created for ${newAdminName}!`);
      setIsAdminAddOpen(false);
      setNewAdminName('');
      setNewAdminEmail('');
      setNewAdminPassword('');
    } catch (e) {
      Toast.error(e?.message || 'Failed to create admin account');
    } finally {
      setCreatingAdmin(false);
    }
  };

  const handleToggleAdminStatus = async (admin) => {
    if (!isSuperAdmin) {
      Toast.error('Unauthorized: Super Admin access required.');
      return;
    }
    const nextStatus = admin.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    try {
      await updateAdminAccountStatus(admin.id, nextStatus, 'admin_session');
      Toast.success(`Admin account status updated to ${nextStatus}`);
    } catch (e) {
      Toast.error('Failed to update admin status');
    }
  };

  // Direct Authoritative Admin Sign-Out Handler
  const handleAdminSignOut = async () => {
    console.log('[LOGOUT DEBUG 1] BUTTON CLICKED');
    console.log('[LOGOUT DEBUG 2] HANDLER ENTERED');
    if (isSigningOut) return;
    setIsSigningOut(true);
    setLogoutStatus('EXECUTING');
    try {
      console.log('[LOGOUT DEBUG 3] SIGNOUT START');
      console.log('[LOGOUT DEBUG] auth before:', auth.currentUser?.uid);
      await signOut(auth);
      console.log('[LOGOUT DEBUG 4] SIGNOUT SUCCESS');
      console.log('[LOGOUT DEBUG 5] AUTH USER AFTER SIGNOUT', auth.currentUser);
      setLogoutStatus('Logout successful');
      onClose?.();
      Toast.success('Signed out of Administrator session.');
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.location.replace('/');
      } else {
        router.replace('/');
      }
    } catch (err) {
      console.error('[LOGOUT DEBUG ERROR]', err);
      setLogoutStatus('ERROR: ' + (err?.message || 'Failed'));
      Toast.error('Failed to sign out. Please try again.');
    } finally {
      setIsSigningOut(false);
    }
  };

  const handleToggleDriverStatus = async (driver) => {
    const nextStatus = driver.status === DRIVER_STATUS.ONLINE ? DRIVER_STATUS.OFFLINE : DRIVER_STATUS.ONLINE;
    try {
      await updateDriver(driver.id, { status: nextStatus });
      Toast.success(`Driver status set to ${nextStatus}`);
    } catch (e) {
      Toast.error('Failed to update status');
    }
  };

  const handleSendGroceryQuote = async (requestId) => {
    if (!quoteItemPrice || isNaN(parseFloat(quoteItemPrice))) {
      Toast.error('Please enter valid items price');
      return;
    }
    try {
      await submitAdminQuote(requestId, {
        itemPrice: parseFloat(quoteItemPrice),
        serviceFee: parseFloat(quoteServiceFee) || 0,
        deliveryFee: parseFloat(quoteDeliveryFee) || 0,
        notes: quoteNotes.trim(),
      });
      Toast.success('Quote submitted to Customer for approval!');
      setQuotingGroceryId(null);
      setQuoteItemPrice('');
      setQuoteNotes('');
    } catch (e) {
      Toast.error('Failed to submit quote');
    }
  };

  const handleSaveFareRules = async () => {
    if (!isSuperAdmin) {
      Toast.error('Unauthorized: Super Admin access required to modify taxi fare rules.');
      return;
    }
    try {
      await updateFareSettings(fareRules);
      Toast.success('Taxi fare rules updated across all apps!');
    } catch (e) {
      Toast.error('Failed to save fare rules');
    }
  };

  const updateFareField = (veh, field, val) => {
    setFareRules(prev => ({
      ...prev,
      [veh]: {
        ...prev[veh],
        [field]: parseFloat(val) || 0,
      }
    }));
  };

  const handleCreateAd = async () => {
    if (!adTitle.trim()) {
      Toast.error('Please enter campaign title');
      return;
    }
    try {
      await createAdvertisement({
        title: adTitle.trim(),
        description: adDescription.trim(),
        type: adType,
      });
      Toast.success('New promotion campaign created in Firebase!');
      setIsAdAddOpen(false);
      setAdTitle('');
      setAdDescription('');
      getAdvertisements().then(aList => setAds(aList));
    } catch (e) {
      Toast.error('Failed to create campaign');
    }
  };

  const handleSaveGlobalStatus = async (overrideStatus = null, overrideForce = null) => {
    setIsSavingGlobalStatus(true);
    try {
      const statusVal = overrideStatus !== null ? overrideStatus : globalStatus;
      const forceVal = overrideForce !== null ? overrideForce : globalForceStatus;
      const res = await updateGlobalPlatformStatus({
        status: statusVal,
        isActive: statusVal === 'ACTIVE',
        forceStatus: forceVal,
        mode: forceVal,
        openingTime: globalOpeningTime.trim(),
        closingTime: globalClosingTime.trim(),
        operatingHours: {
          start: globalOpeningTime.trim(),
          end: globalClosingTime.trim(),
          timezone: 'Asia/Kolkata',
        },
        customer: {
          title: globalClosedTitle.trim(),
          message: globalClosedMessage.trim(),
          reopeningMessage: globalReopeningMessage.trim(),
          enabled: true,
        },
        rider: {
          title: globalRiderTitle.trim(),
          message: globalRiderMessage.trim(),
          reopeningMessage: globalRiderReopeningMessage.trim(),
          enabled: true,
        },
        closedTitle: globalClosedTitle.trim(),
        closedMessage: globalClosedMessage.trim(),
        reopeningMessage: globalReopeningMessage.trim(),
        noticeMessage: globalClosedMessage.trim() || globalNoticeMessage.trim(),
        timezone: 'Asia/Kolkata',
      }, {
        adminEmail: auth.currentUser?.email || 'admin@example.com',
        adminName: auth.currentUser?.displayName || 'Admin',
        uid: auth.currentUser?.uid || 'admin_session',
      });

      if (res.success) {
        Toast.success('Global Platform configuration saved to Firebase!');
        SoundManager.playSuccess?.();
      } else {
        Toast.error(res.message || 'Failed to update platform status');
      }
    } catch (e) {
      Toast.error('Failed to update platform status: ' + e.message);
    } finally {
      setIsSavingGlobalStatus(false);
    }
  };

  const currentLiveEval = getPlatformAvailability({
    status: globalStatus,
    isActive: globalStatus === 'ACTIVE',
    forceStatus: globalForceStatus,
    openingTime: globalOpeningTime,
    closingTime: globalClosingTime,
    closedTitle: globalClosedTitle,
    closedMessage: globalClosedMessage,
    reopeningMessage: globalReopeningMessage,
    timezone: 'Asia/Kolkata',
  });

  const filteredNotifications = notifications.filter(n => {
    if (notifFilter === 'ALL') return true;
    return (n.priority || 'NORMAL') === notifFilter;
  });

  const filteredAuditLogs = auditLogs.filter(l => {
    if (!auditSearchQuery.trim()) return true;
    const q = auditSearchQuery.toLowerCase();
    return (
      (l.action && l.action.toLowerCase().includes(q)) ||
      (l.actor && l.actor.toLowerCase().includes(q)) ||
      (l.orderId && l.orderId.toLowerCase().includes(q))
    );
  });

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
              <Ionicons name={isSuperAdmin ? "settings-outline" : "apps"} size={20} color={Colors.primary} />
              <Text style={styles.modalTitle} numberOfLines={1}>
                {isSuperAdmin ? 'Management & Governance Hub' : 'Operations & Dispatch Hub'}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity onPress={onClose} id="modal-close-btn">
                <Ionicons name="close-circle" size={26} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>

          {/* Role-Scoped Module Tabs */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabBar} contentContainerStyle={{ gap: 8, paddingHorizontal: Spacing.base }}>
            {availableModules.map(m => (
              <TouchableOpacity
                key={m.id}
                onPress={() => setActiveModule(m.id)}
                style={[styles.tabChip, activeModule === m.id && styles.tabChipActive]}
              >
                <Text style={[styles.tabText, activeModule === m.id && styles.tabTextActive]}>{m.name}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <ScrollView style={{ flex: 1, padding: Spacing.base }}>
            {/* 0. GLOBAL PLATFORM OPERATING STATUS (Open/Closed, Force Controls & Hours) */}
            {activeModule === 'global_status' && (
              <View style={{ gap: 16, marginBottom: 30 }}>
                {/* Live Status Hero Card */}
                <View style={[
                  styles.formBox,
                  {
                    borderColor: currentLiveEval.isOpen ? '#10B981' : (currentLiveEval.forceStatus === 'FORCE_CLOSED' || currentLiveEval.reason === 'MANUALLY_INACTIVE' ? '#EF4444' : '#F59E0B'),
                    borderWidth: 1.5,
                    backgroundColor: currentLiveEval.isOpen ? 'rgba(16, 185, 129, 0.08)' : (currentLiveEval.forceStatus === 'FORCE_CLOSED' || currentLiveEval.reason === 'MANUALLY_INACTIVE' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(245, 158, 11, 0.08)'),
                  }
                ]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={{
                        width: 12,
                        height: 12,
                        borderRadius: 6,
                        backgroundColor: currentLiveEval.isOpen ? '#10B981' : (currentLiveEval.forceStatus === 'FORCE_CLOSED' || currentLiveEval.reason === 'MANUALLY_INACTIVE' ? '#EF4444' : '#F59E0B'),
                      }} />
                      <Text style={{
                        color: currentLiveEval.isOpen ? '#10B981' : (currentLiveEval.forceStatus === 'FORCE_CLOSED' || currentLiveEval.reason === 'MANUALLY_INACTIVE' ? '#EF4444' : '#F59E0B'),
                        fontFamily: FontFamily.bold,
                        fontSize: 14,
                        letterSpacing: 0.5,
                      }}>
                        {currentLiveEval.forceStatus === 'FORCE_OPEN'
                          ? 'LIVE: FORCE OPEN (OVERRIDE)'
                          : currentLiveEval.forceStatus === 'FORCE_CLOSED'
                            ? 'OFFLINE: FORCE CLOSED (OVERRIDE)'
                            : currentLiveEval.isOpen
                              ? 'LIVE: PLATFORM IS OPEN'
                              : (currentLiveEval.reason === 'MANUALLY_INACTIVE' ? 'OFFLINE: PLATFORM INACTIVE' : 'CLOSED: OUTSIDE SCHEDULE')}
                      </Text>
                    </View>
                    <View style={{ backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 12 }}>
                      <Text style={{ color: '#fff', fontSize: 11, fontFamily: FontFamily.semiBold }}>Asia/Kolkata (IST)</Text>
                    </View>
                  </View>

                  <Text style={{ color: 'rgba(255,255,255,0.85)', fontSize: 13, lineHeight: 18, marginBottom: 10 }}>
                    {currentLiveEval.forceStatus === 'FORCE_OPEN'
                      ? 'Platform is forced OPEN by Admin override. All 6 services are open for checkout and booking regardless of time.'
                      : currentLiveEval.forceStatus === 'FORCE_CLOSED'
                        ? 'Platform is forced CLOSED by Admin override. Customer and Rider apps show the single full-screen Platform Closed page.'
                        : currentLiveEval.isOpen
                          ? `Operating schedule active (${currentLiveEval.formattedOpeningTime} – ${currentLiveEval.formattedClosingTime}). Customer checkout and rider dispatch are currently enabled in real time.`
                          : (currentLiveEval.reason === 'MANUALLY_INACTIVE'
                            ? 'Master state is currently INACTIVE. Customer checkout and rider dispatch are offline across all services.'
                            : `Currently closed by schedule. Platform will automatically reopen at ${currentLiveEval.formattedOpeningTime} IST.`)}
                  </Text>

                  {/* Quick Toggle Action */}
                  <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
                    <TouchableOpacity
                      onPress={() => {
                        const newStatus = globalStatus === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
                        setGlobalStatus(newStatus);
                        handleSaveGlobalStatus(newStatus);
                      }}
                      disabled={isSavingGlobalStatus}
                      style={[
                        styles.saveDriverBtn,
                        {
                          flex: 1,
                          backgroundColor: globalStatus === 'ACTIVE' ? '#EF4444' : '#10B981',
                          marginTop: 0,
                          minHeight: 38,
                        }
                      ]}
                      id="admin-quick-toggle-platform-status-btn"
                    >
                      <Ionicons name={globalStatus === 'ACTIVE' ? "pause-circle" : "play-circle"} size={16} color="#fff" />
                      <Text style={styles.saveDriverText}>
                        {globalStatus === 'ACTIVE' ? 'Emergency Pause Platform' : 'Resume Live Platform'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  {/* Metadata Row */}
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' }}>
                    <Text style={{ color: '#94A3B8', fontSize: 11 }}>
                      Updated By: {globalRawSettings.updatedBy || 'Admin'}
                    </Text>
                    <Text style={{ color: '#94A3B8', fontSize: 11 }}>
                      {globalRawSettings.updatedAt ? `Last Sync: ${new Date(globalRawSettings.updatedAt.toDate ? globalRawSettings.updatedAt.toDate() : globalRawSettings.updatedAt).toLocaleTimeString()}` : 'Real-time'}
                    </Text>
                  </View>
                </View>

                {/* Configuration Form Box */}
                <View style={styles.formBox}>
                  <Text style={[styles.sectionTitle, { fontSize: 15, marginBottom: 14 }]}>⚙️ Global Platform Control</Text>

                  {/* 1. Master Status (ACTIVE / INACTIVE) */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14, backgroundColor: 'rgba(255,255,255,0.05)', padding: 12, borderRadius: 8 }}>
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={{ color: '#fff', fontFamily: FontFamily.bold, fontSize: 13 }}>Global Status</Text>
                      <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 11, marginTop: 2 }}>
                        Master availability switch for the entire NammaMayur platform.
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TouchableOpacity
                        onPress={() => setGlobalStatus('ACTIVE')}
                        style={{
                          backgroundColor: globalStatus === 'ACTIVE' ? '#10B981' : 'rgba(255,255,255,0.1)',
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 16,
                        }}
                        id="admin-status-active-btn"
                      >
                        <Text style={{ color: '#fff', fontFamily: FontFamily.bold, fontSize: 11 }}>ACTIVE</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setGlobalStatus('INACTIVE')}
                        style={{
                          backgroundColor: globalStatus === 'INACTIVE' ? '#EF4444' : 'rgba(255,255,255,0.1)',
                          paddingHorizontal: 12,
                          paddingVertical: 6,
                          borderRadius: 16,
                        }}
                        id="admin-status-inactive-btn"
                      >
                        <Text style={{ color: '#fff', fontFamily: FontFamily.bold, fontSize: 11 }}>INACTIVE</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* 2. Force Status Control (NONE / FORCE_OPEN / FORCE_CLOSED) */}
                  <Text style={styles.inputLabel}>Force Status Override</Text>
                  <View style={{ flexDirection: 'row', gap: 6, marginBottom: 14 }}>
                    {[
                      { key: 'NONE', label: '🕒 Normal Schedule', color: '#3B82F6' },
                      { key: 'FORCE_OPEN', label: '🟢 Force Open', color: '#10B981' },
                      { key: 'FORCE_CLOSED', label: '🔴 Force Closed', color: '#EF4444' },
                    ].map((btn) => {
                      const isSelected = (globalForceStatus || 'NONE') === btn.key;
                      return (
                        <TouchableOpacity
                          key={btn.key}
                          onPress={() => setGlobalForceStatus(btn.key)}
                          style={[
                            styles.microChip,
                            isSelected && { backgroundColor: btn.color, borderColor: btn.color },
                            { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 10 }
                          ]}
                          id={`admin-force-status-${btn.key.toLowerCase()}-btn`}
                        >
                          <Text style={[styles.microText, isSelected && { color: '#FFFFFF', fontFamily: FontFamily.bold }, { fontSize: 11 }]}>
                            {btn.label}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {/* 3. Schedule Inputs */}
                  <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Opening Time (HH:mm) *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="07:00"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                        value={globalOpeningTime}
                        onChangeText={setGlobalOpeningTime}
                        id="admin-platform-opening-time-input"
                      />
                      <Text style={{ color: 'rgba(255,255,255,0.5)', fontSize: 10, marginTop: 2 }}>
                        Preview: {formatTimeTo12Hour(globalOpeningTime)}
                      </Text>
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Closing Time (HH:mm) *</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="00:00"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                        value={globalClosingTime}
                        onChangeText={setGlobalClosingTime}
                        id="admin-platform-closing-time-input"
                      />
                      <Text style={{ color: 'rgba(255,255,255,0.5)', fontSize: 10, marginTop: 2 }}>
                        Preview: {formatTimeTo12Hour(globalClosingTime)}
                      </Text>
                    </View>
                  </View>

                  {/* Quick Schedule Presets */}
                  <Text style={[styles.inputLabel, { marginTop: 4, marginBottom: 6 }]}>Quick Schedule Presets</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                    {[
                      { label: '7:00 AM – 12:00 AM (Default)', open: '07:00', close: '00:00' },
                      { label: '6:00 AM – 11:00 PM', open: '06:00', close: '23:00' },
                      { label: '8:00 AM – 10:00 PM', open: '08:00', close: '22:00' },
                      { label: '24 Hours Open', open: '00:00', close: '00:00' },
                    ].map((p, idx) => (
                      <TouchableOpacity
                        key={idx}
                        onPress={() => {
                          setGlobalOpeningTime(p.open);
                          setGlobalClosingTime(p.close);
                          Toast.info(`Applied preset: ${p.label}`);
                        }}
                        style={[
                          styles.microChip,
                          globalOpeningTime === p.open && globalClosingTime === p.close && styles.microChipActive
                        ]}
                      >
                        <Text style={[
                          styles.microText,
                          globalOpeningTime === p.open && globalClosingTime === p.close && styles.microTextActive
                        ]}>{p.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {/* 4. Customer-Facing Closed Message */}
                  <View style={{ backgroundColor: 'rgba(255,255,255,0.03)', padding: 12, borderRadius: 10, marginBottom: 12 }}>
                    <Text style={{ color: '#22C55E', fontFamily: FontFamily.bold, fontSize: 13, marginBottom: 8 }}>
                      🛍️ Customer App Closure Notice
                    </Text>
                    <Text style={styles.inputLabel}>Customer Closed Title</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. NammaMayur is Temporarily Closed"
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      value={globalClosedTitle}
                      onChangeText={setGlobalClosedTitle}
                      id="admin-platform-closed-title-input"
                    />

                    <Text style={[styles.inputLabel, { marginTop: 8 }]}>Customer Closed Message</Text>
                    <TextInput
                      style={[styles.input, { minHeight: 50, textAlignVertical: 'top' }]}
                      placeholder="e.g. We are currently unavailable. Please come back during operating hours."
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      multiline
                      numberOfLines={2}
                      value={globalClosedMessage}
                      onChangeText={setGlobalClosedMessage}
                      id="admin-platform-closed-message-input"
                    />

                    <Text style={[styles.inputLabel, { marginTop: 8 }]}>Customer Reopening Message</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. New orders will open at 7:00 AM."
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      value={globalReopeningMessage}
                      onChangeText={setGlobalReopeningMessage}
                      id="admin-platform-reopening-message-input"
                    />
                  </View>

                  {/* 5. Rider-Facing Closed Message */}
                  <View style={{ backgroundColor: 'rgba(255,255,255,0.03)', padding: 12, borderRadius: 10, marginBottom: 14 }}>
                    <Text style={{ color: '#38BDF8', fontFamily: FontFamily.bold, fontSize: 13, marginBottom: 8 }}>
                      🛵 Rider Fleet Closure Notice
                    </Text>
                    <Text style={styles.inputLabel}>Rider Closed Title</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. Fleet Dispatch Paused"
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      value={globalRiderTitle}
                      onChangeText={setGlobalRiderTitle}
                      id="admin-platform-rider-title-input"
                    />

                    <Text style={[styles.inputLabel, { marginTop: 8 }]}>Rider Closed Message</Text>
                    <TextInput
                      style={[styles.input, { minHeight: 50, textAlignVertical: 'top' }]}
                      placeholder="e.g. Dispatch is offline. Deliveries will resume during operating hours."
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      multiline
                      numberOfLines={2}
                      value={globalRiderMessage}
                      onChangeText={setGlobalRiderMessage}
                      id="admin-platform-rider-message-input"
                    />

                    <Text style={[styles.inputLabel, { marginTop: 8 }]}>Rider Reopening Message</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. New delivery dispatch opens at 7:00 AM."
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      value={globalRiderReopeningMessage}
                      onChangeText={setGlobalRiderReopeningMessage}
                      id="admin-platform-rider-reopening-input"
                    />
                  </View>

                  {/* Save Configuration Button */}
                  <TouchableOpacity
                    onPress={() => handleSaveGlobalStatus()}
                    disabled={isSavingGlobalStatus}
                    style={[styles.saveDriverBtn, { marginTop: 8 }]}
                    id="admin-save-platform-settings-btn"
                  >
                    {isSavingGlobalStatus ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <>
                        <Ionicons name="save-outline" size={16} color="#fff" />
                        <Text style={styles.saveDriverText}>Save Global Platform Settings</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* 1. DRIVERS & RIDERS */}
            {activeModule === 'drivers' && (
              <View>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>🛵 Driver & Rider Staff Management</Text>
                  <TouchableOpacity onPress={() => setIsDriverAddOpen(!isDriverAddOpen)} style={styles.addSmallBtn}>
                    <Text style={styles.addSmallText}>{isDriverAddOpen ? 'Close Form' : '+ Register Driver'}</Text>
                  </TouchableOpacity>
                </View>

                {isDriverAddOpen && (
                  <View style={styles.formBox}>
                    <Text style={styles.inputLabel}>Full Name *</Text>
                    <TextInput style={styles.input} placeholder="Driver name" placeholderTextColor="rgba(255,255,255,0.4)" value={driverName} onChangeText={setDriverName} />

                    <Text style={styles.inputLabel}>Phone Number *</Text>
                    <TextInput style={styles.input} placeholder="e.g. 9876543210" placeholderTextColor="rgba(255,255,255,0.4)" keyboardType="phone-pad" value={driverPhone} onChangeText={setDriverPhone} />

                    <View style={{ flexDirection: 'row', gap: 12 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Vehicle Type</Text>
                        <View style={{ flexDirection: 'row', gap: 4 }}>
                          {['BIKE', 'AUTO', 'CAR'].map(v => (
                            <TouchableOpacity key={v} onPress={() => setVehicleType(v)} style={[styles.microChip, vehicleType === v && styles.microChipActive]}>
                              <Text style={[styles.microText, vehicleType === v && styles.microTextActive]}>{v}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Driver Service Type</Text>
                        <View style={{ flexDirection: 'row', gap: 4 }}>
                          {['DELIVERY', 'TAXI', 'BOTH'].map(t => (
                            <TouchableOpacity key={t} onPress={() => setDriverType(t)} style={[styles.microChip, driverType === t && styles.microChipActive]}>
                              <Text style={[styles.microText, driverType === t && styles.microTextActive]}>{t}</Text>
                            </TouchableOpacity>
                          ))}
                        </View>
                      </View>
                    </View>

                    <Text style={[styles.inputLabel, { marginTop: 8 }]}>Vehicle Plate Number</Text>
                    <TextInput style={styles.input} placeholder="KA-01-EX-1234" placeholderTextColor="rgba(255,255,255,0.4)" value={vehicleNumber} onChangeText={setVehicleNumber} />

                    <Text style={[styles.inputLabel, { marginTop: 8 }]}>4-Digit Login PIN *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. 1234"
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      keyboardType="number-pad"
                      maxLength={4}
                      secureTextEntry
                      value={driverPin}
                      onChangeText={setDriverPin}
                    />

                    <TouchableOpacity onPress={handleRegisterDriver} disabled={creatingDriver} style={styles.saveDriverBtn}>
                      <Text style={styles.saveDriverText}>{creatingDriver ? 'Registering Rider in Auth...' : 'Save Staff Driver to Firebase'}</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {drivers.length === 0 ? (
                  <Text style={styles.emptyText}>No driver staff registered in Firebase.</Text>
                ) : (
                  drivers.map(d => (
                    <View key={d.id} style={styles.itemRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>🧑‍✈️ {d.name} ({d.vehicleType || 'BIKE'}) • <Text style={{ color: Colors.primary }}>{d.driverType || 'BOTH'}</Text></Text>
                        <Text style={styles.itemSub}>📞 +91 {d.phone} • Plate: {d.vehicleNumber || 'KA-01'} • Trips: {d.totalDeliveries || 0}</Text>
                      </View>
                      <TouchableOpacity onPress={() => handleToggleDriverStatus(d)} style={[styles.statusToggleBtn, { backgroundColor: d.status === DRIVER_STATUS.ONLINE ? Colors.success : Colors.error }]}>
                        <Text style={styles.statusToggleText}>{d.status === DRIVER_STATUS.ONLINE ? 'Online' : 'Offline'}</Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* 2. GROCERY REQUESTS */}
            {activeModule === 'grocery' && (
              <View>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>🛒 Custom Grocery Delivery Requests</Text>
                </View>

                {groceryRequests.length === 0 ? (
                  <Text style={styles.emptyText}>No pending custom grocery requests.</Text>
                ) : (
                  groceryRequests.map(g => (
                    <View key={g.id} style={styles.itemRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>👤 {g.customerName || 'Customer'} (📞 +91 {g.customerPhone || 'N/A'})</Text>
                        <Text style={styles.itemSub}>📍 {g.deliveryAddress || 'Local Address'}</Text>
                        <Text style={[styles.itemSub, { color: '#FF9800', marginTop: 4 }]}>📝 Items: {g.rawListText || g.itemsText || 'General grocery list'}</Text>
                        {g.quotedPrice ? (
                          <Text style={[styles.itemSub, { color: Colors.success, fontWeight: 'bold', marginTop: 2 }]}>
                            Quoted: ₹{g.quotedPrice} ({g.status})
                          </Text>
                        ) : (
                          <Text style={[styles.itemSub, { color: Colors.error, marginTop: 2 }]}>⏳ Quotation Required</Text>
                        )}
                      </View>
                      <TouchableOpacity
                        onPress={() => setQuotingGroceryId(quotingGroceryId === g.id ? null : g.id)}
                        style={styles.actionBtn}
                      >
                        <Text style={styles.actionBtnText}>{quotingGroceryId === g.id ? 'Close' : 'Send Quote'}</Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )}

                {quotingGroceryId && (
                  <View style={[styles.formBox, { marginTop: 12 }]}>
                    <Text style={[styles.inputLabel, { color: Colors.primary, fontFamily: FontFamily.bold }]}>Submit Quotation to Customer</Text>
                    <Text style={styles.inputLabel}>Estimated Items Price (₹) *</Text>
                    <TextInput style={styles.input} keyboardType="numeric" placeholder="e.g. 250" placeholderTextColor="rgba(255,255,255,0.4)" value={quoteItemPrice} onChangeText={setQuoteItemPrice} />

                    <View style={{ flexDirection: 'row', gap: 12 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Service Fee (₹)</Text>
                        <TextInput style={styles.input} keyboardType="numeric" value={quoteServiceFee} onChangeText={setQuoteServiceFee} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Delivery Fee (₹)</Text>
                        <TextInput style={styles.input} keyboardType="numeric" value={quoteDeliveryFee} onChangeText={setQuoteDeliveryFee} />
                      </View>
                    </View>

                    <Text style={styles.inputLabel}>Quotation Note (Optional)</Text>
                    <TextInput style={styles.input} placeholder="e.g. Sourced fresh from Local Market" placeholderTextColor="rgba(255,255,255,0.4)" value={quoteNotes} onChangeText={setQuoteNotes} />

                    <TouchableOpacity onPress={() => handleSendGroceryQuote(quotingGroceryId)} style={styles.saveDriverBtn}>
                      <Text style={styles.saveDriverText}>Send Price Quote to Customer</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {/* 3. TAXI & RIDES */}
            {activeModule === 'taxi' && (
              <View>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>🚕 Active Taxi & Auto Bookings</Text>
                </View>

                {taxiRequests.length === 0 ? (
                  <Text style={styles.emptyText}>No active taxi or auto rides.</Text>
                ) : (
                  taxiRequests.map(t => (
                    <View key={t.id} style={styles.itemRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>🚕 Ride #{t.id.slice(-6)} • {t.vehicleType || 'AUTO'}</Text>
                        <Text style={styles.itemSub}>👤 {t.customerName || 'Passenger'} (📞 +91 {t.customerPhone || 'N/A'})</Text>
                        <Text style={styles.itemSub}>📍 Pickup: {safeAddressString(t.pickupAddress, 'Pickup Point')}</Text>
                        <Text style={styles.itemSub}>📍 Drop: {safeAddressString(t.dropAddress, 'Destination')}</Text>
                        <Text style={[styles.itemSub, { color: Colors.success, fontWeight: 'bold', marginTop: 4 }]}>
                          Fare: ₹{t.estimatedFare || t.fare || 0} • Status: {t.status}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* 3.5. CUSTOMER REVIEWS & RATINGS */}
            {activeModule === 'reviews' && (() => {
              const summary = computeReviewsSummary(reviews);
              const filtered = reviews.filter(r => {
                if (reviewServiceFilter !== 'ALL' && r.serviceType !== reviewServiceFilter) return false;
                if (reviewRatingFilter !== 'ALL' && Math.round(r.rating) !== Number(reviewRatingFilter)) return false;
                return true;
              });

              const handleToggleReviewStatus = async (r) => {
                const newStatus = r.status === REVIEW_STATUS.APPROVED ? REVIEW_STATUS.HIDDEN : REVIEW_STATUS.APPROVED;
                await updateReviewStatus(r.id, newStatus);
                Toast.success(`Review ${newStatus === REVIEW_STATUS.APPROVED ? 'Approved' : 'Hidden'}`);
              };

              const handleDeleteReview = async (reviewId) => {
                if (Platform.OS === 'web') {
                  const confirmed = typeof window !== 'undefined' && window.confirm ? window.confirm('Are you sure you want to permanently delete this customer review?') : true;
                  if (confirmed) {
                    await deleteReview(reviewId);
                    Toast.success('Review deleted');
                  }
                } else {
                  Alert.alert('Delete Review', 'Are you sure you want to delete this customer review?', [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete',
                      style: 'destructive',
                      onPress: async () => {
                        await deleteReview(reviewId);
                        Toast.success('Review deleted');
                      }
                    }
                  ]);
                }
              };

              return (
                <View>
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>⭐ Customer Reviews & Ratings ({reviews.length})</Text>
                  </View>

                  {/* Summary Metric Header Card */}
                  <View style={[styles.formBox, { flexDirection: 'row', alignItems: 'center', gap: 16, padding: 16, backgroundColor: 'rgba(255,255,255,0.06)' }]}>
                    <View style={{ alignItems: 'center', justifyContent: 'center', minWidth: 90 }}>
                      <Text style={{ color: '#F59E0B', fontFamily: FontFamily.bold, fontSize: 32 }}>
                        {summary.averageRating > 0 ? summary.averageRating.toFixed(1) : '0.0'}
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 2, marginVertical: 4 }}>
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Ionicons
                            key={s}
                            name={s <= Math.round(summary.averageRating) ? 'star' : 'star-outline'}
                            size={14}
                            color="#F59E0B"
                          />
                        ))}
                      </View>
                      <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 10, fontFamily: FontFamily.medium }}>
                        {summary.totalCount} Total Reviews
                      </Text>
                    </View>

                    {/* Breakdown bars */}
                    <View style={{ flex: 1, gap: 4 }}>
                      {[5, 4, 3, 2, 1].map((star) => {
                        const count = summary.breakdown[star] || 0;
                        const pct = summary.totalCount > 0 ? Math.round((count / summary.totalCount) * 100) : 0;
                        return (
                          <View key={star} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={{ color: '#fff', fontSize: 10, fontFamily: FontFamily.bold, width: 20 }}>{star}★</Text>
                            <View style={{ flex: 1, height: 6, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 3, overflow: 'hidden' }}>
                              <View style={{ width: `${pct}%`, height: '100%', backgroundColor: star >= 4 ? '#10B981' : star === 3 ? '#F59E0B' : '#EF4444' }} />
                            </View>
                            <Text style={{ color: 'rgba(255,255,255,0.5)', fontSize: 10, width: 24, textAlign: 'right' }}>{count}</Text>
                          </View>
                        );
                      })}
                    </View>
                  </View>

                  {/* Service Filters */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      {[
                        { key: 'ALL', label: 'All Services' },
                        { key: 'FOOD_DELIVERY', label: '🍔 Food' },
                        { key: 'GROCERY_REQUEST', label: '🛒 Grocery' },
                        { key: 'RIDE_BOOKING', label: '🚕 Taxi' },
                        { key: 'SHOP_ORDER', label: '🏬 Shops' },
                        { key: 'MEAT_AND_EGGS', label: '🥩 Meat' },
                        { key: 'PICKUP_DROP', label: '📦 Parcel' },
                      ].map(sf => (
                        <TouchableOpacity
                          key={sf.key}
                          onPress={() => setReviewServiceFilter(sf.key)}
                          style={[styles.microChip, reviewServiceFilter === sf.key && styles.microChipActive, { paddingHorizontal: 10 }]}
                        >
                          <Text style={[styles.microText, reviewServiceFilter === sf.key && styles.microTextActive]}>{sf.label}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </ScrollView>

                  {/* Rating Filters */}
                  <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
                    {[
                      { key: 'ALL', label: 'All Stars' },
                      { key: '5', label: '5 ★' },
                      { key: '4', label: '4 ★' },
                      { key: '3', label: '3 ★' },
                      { key: '2', label: '2 ★' },
                      { key: '1', label: '1 ★' },
                    ].map(rf => (
                      <TouchableOpacity
                        key={rf.key}
                        onPress={() => setReviewRatingFilter(rf.key)}
                        style={[styles.microChip, reviewRatingFilter === rf.key && styles.microChipActive]}
                      >
                        <Text style={[styles.microText, reviewRatingFilter === rf.key && styles.microTextActive]}>{rf.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  {/* Reviews List */}
                  {filtered.length === 0 ? (
                    <Text style={styles.emptyText}>No customer reviews found matching selected filters.</Text>
                  ) : (
                    filtered.map((rev) => {
                      const isApproved = rev.status !== REVIEW_STATUS.HIDDEN && rev.status !== REVIEW_STATUS.REJECTED;
                      const stars = Math.max(1, Math.min(5, Math.round(Number(rev.rating) || 5)));
                      return (
                        <View key={rev.id} style={[styles.itemRow, { alignItems: 'flex-start' }]}>
                          <View style={{ flex: 1, paddingRight: 8 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4, flexWrap: 'wrap' }}>
                              <Text style={styles.itemTitle}>👤 {rev.customerName || 'Customer'}</Text>
                              <View style={[styles.roleBadge, { backgroundColor: 'rgba(245,158,11,0.15)' }]}>
                                <Text style={{ fontSize: 10, color: '#F59E0B', fontFamily: FontFamily.bold }}>
                                  {'★'.repeat(stars)} ({rev.rating}/5)
                                </Text>
                              </View>
                              <View style={[styles.roleBadge, { backgroundColor: isApproved ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)' }]}>
                                <Text style={{ fontSize: 9, color: isApproved ? '#10B981' : '#EF4444', fontFamily: FontFamily.bold }}>
                                  {isApproved ? 'APPROVED' : 'HIDDEN'}
                                </Text>
                              </View>
                            </View>

                            <Text style={[styles.itemSub, { color: '#E2E8F0', fontSize: 12, marginVertical: 4 }]}>
                              "{rev.comment || rev.feedback || 'No comment provided'}"
                            </Text>

                            <Text style={styles.itemSub}>
                              📦 Order: <Text style={{ color: Colors.primary }}>{rev.orderId}</Text> • Service: {rev.serviceType || 'GENERAL'}
                              {rev.merchantName ? ` • Store: ${rev.merchantName}` : ''}
                              {rev.riderName ? ` • Driver: ${rev.riderName}` : ''}
                            </Text>
                            <Text style={[styles.itemSub, { color: 'rgba(255,255,255,0.4)', fontSize: 10, marginTop: 2 }]}>
                              📅 {rev.createdAt ? new Date(rev.createdAt).toLocaleString() : 'Recent'}
                            </Text>
                          </View>

                          <View style={{ gap: 6 }}>
                            <TouchableOpacity
                              onPress={() => handleToggleReviewStatus(rev)}
                              style={[styles.statusToggleBtn, { backgroundColor: isApproved ? 'rgba(239,68,68,0.2)' : 'rgba(16,185,129,0.2)', borderWidth: 1, borderColor: isApproved ? '#EF4444' : '#10B981' }]}
                            >
                              <Text style={{ color: isApproved ? '#EF4444' : '#10B981', fontSize: 10, fontFamily: FontFamily.bold }}>
                                {isApproved ? 'Hide' : 'Approve'}
                              </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                              onPress={() => handleDeleteReview(rev.id)}
                              style={[styles.statusToggleBtn, { backgroundColor: 'rgba(255,255,255,0.06)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' }]}
                            >
                              <Ionicons name="trash-outline" size={13} color="#EF4444" style={{ alignSelf: 'center' }} />
                            </TouchableOpacity>
                          </View>
                        </View>
                      );
                    })
                  )}
                </View>
              );
            })()}

            {/* 4. TAXI FARE RULES (Super Admin Only) */}
            {isSuperAdmin && activeModule === 'fare_settings' && (
              <View>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>⚙️ Authoritative Taxi Fare Matrix</Text>
                </View>

                <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
                  {['AUTO', 'CAB_SEDAN', 'CAB_SUV'].map(v => (
                    <TouchableOpacity
                      key={v}
                      onPress={() => setSelectedFareVehicle(v)}
                      style={[styles.microChip, selectedFareVehicle === v && styles.microChipActive]}
                    >
                      <Text style={[styles.microText, selectedFareVehicle === v && styles.microTextActive]}>{v}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {fareRules && fareRules[selectedFareVehicle] && (
                  <View style={styles.formBox}>
                    <Text style={[styles.inputLabel, { color: Colors.primary, fontFamily: FontFamily.bold }]}>
                      Configuring {selectedFareVehicle} Pricing Matrix
                    </Text>

                    <View style={{ flexDirection: 'row', gap: 12 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Base Fare (₹) *</Text>
                        <TextInput
                          style={styles.input}
                          keyboardType="number-pad"
                          value={String(fareRules[selectedFareVehicle].baseFare || '')}
                          onChangeText={(v) => updateFareField(selectedFareVehicle, 'baseFare', v)}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Base Distance (Km) *</Text>
                        <TextInput
                          style={styles.input}
                          keyboardType="number-pad"
                          value={String(fareRules[selectedFareVehicle].baseDistanceKm ?? fareRules[selectedFareVehicle].baseKm ?? '')}
                          onChangeText={(v) => {
                            updateFareField(selectedFareVehicle, 'baseDistanceKm', v);
                            updateFareField(selectedFareVehicle, 'baseKm', v);
                          }}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Rate / Km (₹) *</Text>
                        <TextInput
                          style={styles.input}
                          keyboardType="number-pad"
                          value={String(fareRules[selectedFareVehicle].perKmRate ?? fareRules[selectedFareVehicle].perKm ?? '')}
                          onChangeText={(v) => {
                            updateFareField(selectedFareVehicle, 'perKmRate', v);
                            updateFareField(selectedFareVehicle, 'perKm', v);
                          }}
                        />
                      </View>
                    </View>

                    <View style={{ flexDirection: 'row', gap: 12 }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Free Waiting Time (Minutes)</Text>
                        <TextInput
                          style={styles.input}
                          keyboardType="number-pad"
                          value={String(fareRules[selectedFareVehicle].freeWaitingMinutes ?? 5)}
                          onChangeText={(v) => updateFareField(selectedFareVehicle, 'freeWaitingMinutes', v)}
                          placeholder="5"
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.inputLabel}>Waiting Charge (₹ / Min) *</Text>
                        <TextInput
                          style={styles.input}
                          keyboardType="number-pad"
                          value={String(fareRules[selectedFareVehicle].waitingChargePerMinute ?? fareRules[selectedFareVehicle].waitingCharge ?? 2)}
                          onChangeText={(v) => {
                            updateFareField(selectedFareVehicle, 'waitingChargePerMinute', v);
                            updateFareField(selectedFareVehicle, 'waitingCharge', v);
                          }}
                          placeholder="2"
                        />
                      </View>
                    </View>

                    <TouchableOpacity onPress={handleSaveFareRules} style={styles.saveDriverBtn}>
                      <Text style={styles.saveDriverText}>Save Fare Configuration to Firebase</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            )}

            {/* 5. PAYMENT & BILLING SETTINGS (Super Admin Only) */}
            {isSuperAdmin && activeModule === 'payment_settings' && (() => {
              const currentConfig = allPaymentConfigs[selectedPaymentServiceKey] || DEFAULT_SERVICE_PAYMENT_CONFIGS[selectedPaymentServiceKey];
              const isTaxiSvc = selectedPaymentServiceKey === PAYMENT_SERVICE_KEYS.TAXI_RIDES;
              const cashMethodName = isTaxiSvc ? 'Cash on Drop' : 'Cash on Delivery (COD)';
              const cashMethodSub = isTaxiSvc ? 'Pay cash to driver upon arrival at destination' : 'Pay cash at the time of delivery';

              return (
                <View>
                  <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>💳 Service-Wise Payment Control</Text>
                  </View>

                  {/* Service Selector Tabs */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 14 }}>
                    {PAYMENT_SERVICES.map((svc) => {
                      const isSelected = selectedPaymentServiceKey === svc.key;
                      const svcCfg = allPaymentConfigs[svc.key] || DEFAULT_SERVICE_PAYMENT_CONFIGS[svc.key];
                      const upiOn = svcCfg.upiEnabled !== false;
                      const cashOn = svcCfg.cashEnabled !== false;

                      return (
                        <TouchableOpacity
                          key={svc.key}
                          onPress={() => setSelectedPaymentServiceKey(svc.key)}
                          style={[
                            styles.microChip,
                            isSelected && styles.microChipActive,
                            { paddingVertical: 8, paddingHorizontal: 10 }
                          ]}
                          id={`admin-payment-tab-${svc.key}`}
                        >
                          <Text style={[styles.microText, isSelected && styles.microTextActive, { fontSize: 11 }]}>
                            {svc.emoji} {svc.name}
                          </Text>
                          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: (upiOn || cashOn) ? '#10B981' : '#EF4444', marginLeft: 4 }} />
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  {/* Status Card for Selected Service */}
                  <View style={[styles.card, { backgroundColor: '#1E293B', padding: 12, borderRadius: 8, marginBottom: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' }]}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text style={{ color: Colors.primary, fontFamily: FontFamily.bold, fontSize: 13 }}>
                        {currentConfig.serviceName} Payment Rules
                      </Text>
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <View style={[styles.roleBadge, { backgroundColor: currentConfig.upiEnabled ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)' }]}>
                          <Text style={{ fontSize: 9, fontFamily: FontFamily.bold, color: currentConfig.upiEnabled ? '#10B981' : '#EF4444' }}>
                            UPI: {currentConfig.upiEnabled ? 'ENABLED' : 'DISABLED'}
                          </Text>
                        </View>
                        <View style={[styles.roleBadge, { backgroundColor: currentConfig.cashEnabled ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)' }]}>
                          <Text style={{ fontSize: 9, fontFamily: FontFamily.bold, color: currentConfig.cashEnabled ? '#10B981' : '#EF4444' }}>
                            CASH: {currentConfig.cashEnabled ? 'ENABLED' : 'DISABLED'}
                          </Text>
                        </View>
                      </View>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 }}>
                      <Text style={{ color: '#94A3B8', fontSize: 10 }}>Version: v{currentConfig.version || 1}</Text>
                      <Text style={{ color: '#94A3B8', fontSize: 10 }}>Updated By: {currentConfig.updatedBy || 'Admin'}</Text>
                      <Text style={{ color: '#94A3B8', fontSize: 10 }}>
                        Updated: {currentConfig.updatedAt ? new Date(currentConfig.updatedAt).toLocaleTimeString() : 'Initial'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.formBox}>
                    {/* Manual UPI Toggle */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' }}>
                      <View>
                        <Text style={[styles.itemTitle, { fontSize: 13 }]}>📱 Manual UPI Payment</Text>
                        <Text style={styles.itemSub}>Allows customers to scan QR & upload screenshot</Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => updatePaymentField('upiEnabled', !currentConfig.upiEnabled)}
                        style={[styles.statusToggleBtn, { backgroundColor: currentConfig.upiEnabled ? Colors.success : Colors.error }]}
                        id="admin-toggle-upi-btn"
                      >
                        <Text style={styles.statusToggleText}>{currentConfig.upiEnabled ? 'ENABLED' : 'DISABLED'}</Text>
                      </TouchableOpacity>
                    </View>

                    {/* Cash on Delivery / Cash on Drop Toggle */}
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' }}>
                      <View>
                        <Text style={[styles.itemTitle, { fontSize: 13 }]}>💵 {cashMethodName}</Text>
                        <Text style={styles.itemSub}>{cashMethodSub}</Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => updatePaymentField('cashEnabled', !currentConfig.cashEnabled)}
                        style={[styles.statusToggleBtn, { backgroundColor: currentConfig.cashEnabled ? Colors.success : Colors.error }]}
                        id="admin-toggle-cash-btn"
                      >
                        <Text style={styles.statusToggleText}>{currentConfig.cashEnabled ? 'ENABLED' : 'DISABLED'}</Text>
                      </TouchableOpacity>
                    </View>

                    <Text style={styles.inputLabel}>UPI ID (VPA) for {currentConfig.serviceName} *</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. merchant@upi"
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      value={currentConfig.upiId || ''}
                      onChangeText={(val) => updatePaymentField('upiId', val)}
                    />

                    {/* QR Code Upload & Management for Current Service */}
                    <Text style={styles.inputLabel}>UPI Payment QR Code</Text>
                    {uploadingQr ? (
                      <View style={styles.qrUploadingBox}>
                        <ActivityIndicator size="small" color={Colors.primary} />
                        <Text style={styles.qrUploadingText}>
                          Uploading & Optimizing QR Code... {uploadingQrProgress > 0 ? `${uploadingQrProgress}%` : ''}
                        </Text>
                      </View>
                    ) : (currentConfig.upiQrCodeUrl || currentConfig.qrCodeUrl) ? (
                      <View style={styles.qrPreviewContainer}>
                        <View style={styles.qrImageFrame}>
                          <Image
                            source={{ uri: currentConfig.upiQrCodeUrl || currentConfig.qrCodeUrl }}
                            style={styles.qrPreviewImage}
                            resizeMode="contain"
                          />
                        </View>
                        <View style={styles.qrActionRow}>
                          <TouchableOpacity
                            onPress={handleTriggerQrUpload}
                            style={styles.qrChangeBtn}
                            activeOpacity={0.8}
                            accessibilityRole="button"
                            accessibilityLabel={`Change QR code for ${currentConfig.serviceName}`}
                            id="admin-change-qr-btn"
                          >
                            <Ionicons name="cloud-upload-outline" size={16} color="#FFFFFF" />
                            <Text style={styles.qrChangeBtnText}>Change QR</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={handleConfirmRemoveQr}
                            style={styles.qrRemoveBtn}
                            activeOpacity={0.8}
                            accessibilityRole="button"
                            accessibilityLabel={`Remove QR code for ${currentConfig.serviceName}`}
                            id="admin-remove-qr-btn"
                          >
                            <Ionicons name="trash-outline" size={16} color="#EF4444" />
                            <Text style={styles.qrRemoveBtnText}>Remove</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ) : (
                      <TouchableOpacity
                        onPress={handleTriggerQrUpload}
                        style={styles.qrUploadDropzone}
                        activeOpacity={0.8}
                        accessibilityRole="button"
                        accessibilityLabel={`Upload UPI QR code for ${currentConfig.serviceName}`}
                        id="admin-upload-qr-btn"
                      >
                        <View style={styles.qrUploadIconWrap}>
                          <Ionicons name="qr-code-outline" size={28} color={Colors.primary} />
                        </View>
                        <Text style={styles.qrUploadTitle}>+ Upload UPI QR Code</Text>
                        <Text style={styles.qrUploadSubtitle}>PNG, JPG, JPEG, WebP • Auto-optimized to cloud storage</Text>
                      </TouchableOpacity>
                    )}

                    {Platform.OS === 'web' && (
                      <input
                        ref={qrFileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/jpg,image/webp"
                        style={{ display: 'none' }}
                        onChange={handleQrFileSelected}
                      />
                    )}

                    <Text style={styles.inputLabel}>Account / Merchant Name</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="e.g. NammaMayur Services"
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      value={currentConfig.merchantName || currentConfig.accountName || ''}
                      onChangeText={(val) => {
                        updatePaymentField('merchantName', val);
                        updatePaymentField('accountName', val);
                      }}
                    />

                    <Text style={styles.inputLabel}>Customer Instructions</Text>
                    <TextInput
                      style={[styles.input, { minHeight: 60 }]}
                      placeholder="Instructions shown on customer payment screen..."
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      multiline
                      value={currentConfig.instructions || ''}
                      onChangeText={(val) => updatePaymentField('instructions', val)}
                    />

                    <TouchableOpacity
                      onPress={handleSavePaymentSettings}
                      disabled={savingPaymentSettings}
                      style={[styles.saveDriverBtn, savingPaymentSettings && { opacity: 0.6 }]}
                      id="admin-save-payment-settings-btn"
                    >
                      <Text style={styles.saveDriverText}>
                        {savingPaymentSettings ? `Saving ${currentConfig.serviceName}...` : `Save ${currentConfig.serviceName} Settings`}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })()}

            {/* 6. NOTIFICATION CENTER */}
            {activeModule === 'notifications' && (
              <View>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>🔔 Live Alerts & Audio Diagnostics</Text>
                  <TouchableOpacity onPress={() => markAllAdminNotificationsAsRead()} style={styles.addSmallBtn}>
                    <Text style={styles.addSmallText}>✓ Mark All Read</Text>
                  </TouchableOpacity>
                </View>

                {/* Priority Filter Chips */}
                <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
                  {['ALL', 'CRITICAL', 'HIGH', 'NORMAL'].map(p => (
                    <TouchableOpacity
                      key={p}
                      onPress={() => setNotifFilter(p)}
                      style={[styles.microChip, notifFilter === p && styles.microChipActive]}
                    >
                      <Text style={[styles.microText, notifFilter === p && styles.microTextActive]}>{p}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {filteredNotifications.length === 0 ? (
                  <Text style={styles.emptyText}>No notifications matching filter in Firebase.</Text>
                ) : (
                  filteredNotifications.map(n => (
                    <View key={n.id} style={[styles.itemRow, n.priority === 'CRITICAL' && { borderColor: '#DC2626', borderWidth: 1 }]}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          <Text style={styles.itemTitle}>{n.icon || '🔔'} {n.title}</Text>
                          {n.priority === 'CRITICAL' && (
                            <View style={{ backgroundColor: '#DC2626', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                              <Text style={{ color: '#fff', fontSize: 9, fontFamily: FontFamily.bold }}>CRITICAL</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.itemSub}>{n.message}</Text>
                      </View>
                      <TouchableOpacity onPress={() => deleteAdminNotification(n.id)} style={{ padding: 4 }}>
                        <Ionicons name="trash-outline" size={16} color="rgba(255,255,255,0.5)" />
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* 7. SUPER ADMIN TEAM MANAGEMENT (Super Admin Only) */}
            {isSuperAdmin && activeModule === 'admins' && (
              <View>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>👑 Super Admin & Team Management</Text>
                  <TouchableOpacity onPress={() => setIsAdminAddOpen(!isAdminAddOpen)} style={styles.addSmallBtn}>
                    <Text style={styles.addSmallText}>{isAdminAddOpen ? 'Close Form' : '+ New Admin Staff'}</Text>
                  </TouchableOpacity>
                </View>

                {isAdminAddOpen && (
                  <View style={styles.formBox}>
                    <Text style={styles.inputLabel}>Staff Member Name *</Text>
                    <TextInput style={styles.input} placeholder="e.g. Priya Sharma" placeholderTextColor="rgba(255,255,255,0.4)" value={newAdminName} onChangeText={setNewAdminName} />

                    <Text style={styles.inputLabel}>Work Email Address *</Text>
                    <TextInput style={styles.input} placeholder="e.g. priya@example.com" placeholderTextColor="rgba(255,255,255,0.4)" keyboardType="email-address" autoCapitalize="none" value={newAdminEmail} onChangeText={setNewAdminEmail} />

                    <Text style={styles.inputLabel}>Initial Password *</Text>
                    <TextInput style={styles.input} placeholder="Minimum 6 characters" placeholderTextColor="rgba(255,255,255,0.4)" secureTextEntry value={newAdminPassword} onChangeText={setNewAdminPassword} />

                    <TouchableOpacity onPress={handleCreateAdminAccount} disabled={creatingAdmin} style={styles.saveDriverBtn}>
                      <Text style={styles.saveDriverText}>{creatingAdmin ? 'Creating Account in Auth...' : 'Create Admin Staff Account'}</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {adminTeam.length === 0 ? (
                  <Text style={styles.emptyText}>No admin staff accounts recorded.</Text>
                ) : (
                  adminTeam.map(a => (
                    <View key={a.id} style={styles.itemRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemTitle}>👑 {a.name || 'Admin'} (<Text style={{ color: Colors.primary }}>{a.role || 'ADMIN'}</Text>)</Text>
                        <Text style={styles.itemSub}>📧 {a.email}</Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => handleToggleAdminStatus(a)}
                        style={[styles.statusToggleBtn, { backgroundColor: a.status === 'ACTIVE' ? Colors.success : Colors.error }]}
                      >
                        <Text style={styles.statusToggleText}>{a.status === 'ACTIVE' ? 'Active' : 'Disabled'}</Text>
                      </TouchableOpacity>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* 8. AUDIT & TELEMETRY TRAIL (Super Admin Only) */}
            {isSuperAdmin && activeModule === 'audit_logs' && (
              <View>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>📜 Platform Audit & Telemetry Trail</Text>
                </View>

                <TextInput
                  style={[styles.input, { marginBottom: 12 }]}
                  placeholder="🔍 Search audit trail by action, order ID, or actor..."
                  placeholderTextColor="rgba(255,255,255,0.4)"
                  value={auditSearchQuery}
                  onChangeText={setAuditSearchQuery}
                />

                {filteredAuditLogs.length === 0 ? (
                  <Text style={styles.emptyText}>No audit events recorded.</Text>
                ) : (
                  filteredAuditLogs.map(l => (
                    <View key={l.id} style={styles.itemRow}>
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                          <Text style={[styles.itemTitle, { color: Colors.primary }]}>{l.action}</Text>
                          <Text style={[styles.itemSub, { color: 'rgba(255,255,255,0.4)', fontSize: 10 }]}>
                            {l.timestamp ? new Date(l.timestamp).toLocaleTimeString() : ''}
                          </Text>
                        </View>
                        <Text style={styles.itemSub}>
                          Order: #{l.orderId || 'N/A'} • Actor: {l.actor || 'System'}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            )}

            {/* 9. ADVERTISING & CAMPAIGNS */}
            {activeModule === 'ads' && (
              <View>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>📢 Advertising & Campaigns</Text>
                  <TouchableOpacity onPress={() => setIsAdAddOpen(!isAdAddOpen)} style={styles.addSmallBtn}>
                    <Text style={styles.addSmallText}>{isAdAddOpen ? 'Close Form' : '+ New Campaign'}</Text>
                  </TouchableOpacity>
                </View>

                {isAdAddOpen && (
                  <View style={styles.formBox}>
                    <Text style={styles.inputLabel}>Campaign Title *</Text>
                    <TextInput style={styles.input} placeholder="e.g. Festival 50% Off Offer" placeholderTextColor="rgba(255,255,255,0.4)" value={adTitle} onChangeText={setAdTitle} />

                    <Text style={styles.inputLabel}>Description</Text>
                    <TextInput style={styles.input} placeholder="Campaign details" placeholderTextColor="rgba(255,255,255,0.4)" value={adDescription} onChangeText={setAdDescription} />

                    <TouchableOpacity onPress={handleCreateAd} style={styles.saveDriverBtn}>
                      <Text style={styles.saveDriverText}>Publish Campaign to Firebase</Text>
                    </TouchableOpacity>
                  </View>
                )}

                {ads.length === 0 ? (
                  <Text style={styles.emptyText}>No advertising campaigns in Firebase.</Text>
                ) : (
                  ads.map(a => (
                    <View key={a.id} style={styles.itemRow}>
                      <Text style={styles.itemTitle}>📢 {a.title} ({a.type})</Text>
                      <Text style={styles.itemSub}>👀 Impressions: {a.impressions || 0} • 🖱️ Clicks: {a.clicks || 0}</Text>
                    </View>
                  ))
                )}
              </View>
            )}

            <View style={{ height: 40 }} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', padding: Spacing.base },
  modalCard: { backgroundColor: '#181830', borderRadius: BorderRadius.xl, height: '85%', overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: Spacing.md, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  modalTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  modalHeaderLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  modalHeaderLogoutText: {
    color: '#EF4444',
    fontFamily: FontFamily.bold,
    fontSize: 10,
  },
  tabBar: { maxHeight: 42, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  tabChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: BorderRadius.full, backgroundColor: 'rgba(255,255,255,0.06)' },
  tabChipActive: { backgroundColor: Colors.primary },
  tabText: { fontFamily: FontFamily.medium, fontSize: 11, color: 'rgba(255,255,255,0.6)' },
  tabTextActive: { color: '#fff', fontFamily: FontFamily.bold },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.base, marginBottom: 12 },
  addSmallBtn: { backgroundColor: Colors.primary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 4 },
  addSmallText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 11 },
  formBox: { backgroundColor: 'rgba(255,255,255,0.05)', padding: Spacing.md, borderRadius: BorderRadius.md, marginBottom: 12 },
  inputLabel: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.medium, fontSize: 10, marginBottom: 2 },
  input: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 6, color: '#fff', padding: 8, fontFamily: FontFamily.regular, fontSize: 12, marginBottom: 8 },
  microChip: { flex: 1, paddingVertical: 6, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 4, alignItems: 'center' },
  microChipActive: { backgroundColor: Colors.primary },
  microText: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.regular, fontSize: 10 },
  microTextActive: { color: '#fff', fontFamily: FontFamily.bold },
  saveDriverBtn: { backgroundColor: Colors.success, paddingVertical: 10, borderRadius: 6, alignItems: 'center', marginTop: 8 },
  saveDriverText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 11 },
  itemRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.04)', padding: Spacing.md, borderRadius: BorderRadius.md, marginBottom: 8 },
  itemTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.xs },
  itemSub: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.regular, fontSize: 11, marginTop: 2 },
  emptyText: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: FontSize.xs, marginTop: 12 },
  statusToggleBtn: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 4 },
  statusToggleText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10 },
  actionBtn: { backgroundColor: Colors.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  actionBtnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 11 },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: BorderRadius.md, borderWidth: 1.5, borderColor: Colors.error + '60', backgroundColor: Colors.error + '15' },
  logoutBtnText: { color: Colors.error, fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  qrPreviewContainer: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.03)',
    padding: 14,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    marginBottom: 14,
  },
  qrImageFrame: {
    width: 170,
    height: 170,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  qrPreviewImage: {
    width: 154,
    height: 154,
  },
  qrActionRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  qrChangeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    minHeight: 44,
    minWidth: 120,
  },
  qrChangeBtnText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  qrRemoveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(239,68,68,0.15)',
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.4)',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 8,
    minHeight: 44,
    minWidth: 100,
  },
  qrRemoveBtnText: {
    color: '#EF4444',
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  qrUploadDropzone: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.2)',
    borderStyle: 'dashed',
    borderRadius: 10,
    paddingVertical: 20,
    paddingHorizontal: 16,
    marginBottom: 14,
    minHeight: 100,
  },
  qrUploadIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  qrUploadTitle: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 13,
    marginBottom: 2,
  },
  qrUploadSubtitle: {
    color: '#94A3B8',
    fontFamily: FontFamily.regular,
    fontSize: 11,
    textAlign: 'center',
  },
  qrUploadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.05)',
    paddingVertical: 20,
    paddingHorizontal: 16,
    borderRadius: 8,
    marginBottom: 14,
    minHeight: 60,
  },
  qrUploadingText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.medium,
    fontSize: 12,
  },
});
