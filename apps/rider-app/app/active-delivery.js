import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Animated, Alert, Platform,
  Modal, TextInput, ActivityIndicator
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Haptics from '../utils/haptics.js';
import { Toast } from '../components/ui/Toast';
import SoundManager from '../utils/SoundManager.js';
import {
  listenToOrder,
  updateOrderStatus,
  completeOrderDelivery,
  settleOrderPaymentByRider,
  verifyHandoverOtp,
  cancelOrderByActor,
  RIDER_CANCELLATION_REASONS,
  ORDER_STATUS,
  resolveOrderServiceType,
  SERVICE_TYPE,
} from '@fooddelivery/shared/services/orderService';
import { auth } from '@fooddelivery/shared/firebaseConfig';
import {
  startRiderLocationWatcher,
  stopRiderLocationWatcher,
  calculateDistance,
} from '@fooddelivery/shared/services/riderService';
import {
  openGoogleMapsNavigation,
  resolveNavigationDestination,
} from '@fooddelivery/shared/services/geocodingService';
import { formatFullDeliveryAddress, safeAddressString } from '@fooddelivery/shared/services/addressService';
import {
  resolveOrderItemsSummary,
} from '@fooddelivery/shared/services/dispatchResolver';
import {
  calculateLiveWaitingDetails,
  formatTimerMmSs,
  formatWaitingDurationText,
} from '@fooddelivery/shared/services/taxiBillingService';
import { initiatePhoneCall } from '@fooddelivery/shared/utils/phoneCaller';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

const Colors = { primary: '#FF6B35', primaryDark: '#E64A19', success: '#4CAF50', error: '#F44336', warning: '#FFC107' };
const FF = { regular: 'Poppins_400Regular', medium: 'Poppins_500Medium', semiBold: 'Poppins_600SemiBold', bold: 'Poppins_700Bold', extraBold: 'Poppins_800ExtraBold' };
const FS = { xs: 10, sm: 12, md: 14, base: 16, lg: 18, xl: 20, '2xl': 24 };

const DELIVERY_STEPS = [
  { id: ORDER_STATUS.RIDER_ACCEPTED, label: 'Head to Merchant', icon: 'restaurant', desc: 'Navigate to merchant and pick up the items', buttonLabel: 'Mark Picked Up at Merchant', nextStatus: ORDER_STATUS.PICKED_UP, color: Colors.primary },
  { id: ORDER_STATUS.PICKED_UP, label: 'Order Picked Up', icon: 'cube', desc: 'Food securely stored. Start navigation to customer', buttonLabel: 'Start Navigation ➔ Out For Delivery', nextStatus: ORDER_STATUS.OUT_FOR_DELIVERY, color: '#2196F3' },
  { id: ORDER_STATUS.OUT_FOR_DELIVERY, label: 'Out for Delivery', icon: 'navigate', desc: 'Rider is on the way to customer location', buttonLabel: 'Mark Order Delivered ✓', nextStatus: ORDER_STATUS.DELIVERED, color: Colors.success },
];

const TAXI_STEPS = [
  { id: 'driver_accepted', label: 'Navigate to Pickup', icon: 'car-sport', desc: 'Navigate to passenger pickup location', buttonLabel: "Arrived at Pickup ➔", nextStatus: 'arrived', color: '#2196F3' },
  { id: 'arrived', label: 'Arrived at Pickup', icon: 'location', desc: 'Passenger boarding. Confirm route and start trip', buttonLabel: 'Start Trip ➔ In Progress', nextStatus: 'ride_started', color: Colors.primary },
  { id: 'ride_started', label: 'Navigate to Destination', icon: 'speedometer', desc: 'Driving to passenger drop destination', buttonLabel: 'Complete Ride & Collect Fare ✓', nextStatus: 'ride_completed', color: Colors.success },
];

export default function ActiveDeliveryScreen() {
  const params = useLocalSearchParams();
  const rawOrderId = params.orderId || params.id || '#ORD_ACTIVE_01';
  const orderId = typeof rawOrderId === 'string' ? decodeURIComponent(rawOrderId).trim() : rawOrderId;
  const riderId = params.riderId || auth?.currentUser?.uid || 'rider_001';
  const riderName = params.riderName || auth?.currentUser?.displayName || 'Staff Rider';

  const [liveOrder, setLiveOrder] = useState(null);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [codCashConfirmed, setCodCashConfirmed] = useState(false);
  const [gpsTelemetry, setGpsTelemetry] = useState(null);
  const [gpsError, setGpsError] = useState(null);
  const [lastSeenTime, setLastSeenTime] = useState(null);
  const [showOtpModal, setShowOtpModal] = useState(false);
  const [enteredOtp, setEnteredOtp] = useState('');
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isCancellingOrder, setIsCancellingOrder] = useState(false);
  const [otpError, setOtpError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [now, setNow] = useState(new Date());

  const confettiAnim = useRef(new Animated.Value(0)).current;
  const stepAnim = useRef(new Animated.Value(1)).current;

  // 0. Live Clock for Authoritative Waiting Calculations
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // 1. Real-time Firestore Order Listener
  useEffect(() => {
    SoundManager.stopSound();
    const unsubOrder = listenToOrder(orderId, (order) => {
      if (order) {
        setLiveOrder(order);
        const resolved = resolveOrderServiceType(order);
        const isRideOrder = resolved === SERVICE_TYPE.RIDE_BOOKING;

        if (isRideOrder) {
          if (order.status === 'ride_completed' || order.status === ORDER_STATUS.DELIVERED) {
            setCompleted(true);
            stopRiderLocationWatcher(riderId);
          } else if (order.status === 'ride_started' || order.status === 'in_progress' || order.status === ORDER_STATUS.OUT_FOR_DELIVERY || order.status === 'on_the_way') {
            setCurrentStepIndex(2);
          } else if (order.status === 'arrived' || order.status === ORDER_STATUS.PICKED_UP) {
            setCurrentStepIndex(1);
          } else {
            setCurrentStepIndex(0);
          }
        } else {
          if (order.status === ORDER_STATUS.DELIVERED) {
            setCompleted(true);
            stopRiderLocationWatcher(riderId);
          } else if (order.status === ORDER_STATUS.OUT_FOR_DELIVERY || order.status === 'on_the_way') {
            setCurrentStepIndex(2);
          } else if (order.status === ORDER_STATUS.PICKED_UP) {
            setCurrentStepIndex(1);
          } else {
            setCurrentStepIndex(0);
          }
        }
      }
    });

    return () => unsubOrder();
  }, [orderId, riderId]);

  // 2. Production GPS Telemetry Watcher Lifecycle
  useEffect(() => {
    let stopWatcher = () => {};

    if (!completed && orderId) {
      startRiderLocationWatcher({
        riderId,
        activeOrderId: orderId,
        customerId: liveOrder?.customerId || 'cust_guest',
        onLocationUpdate: (telemetry) => {
          setGpsTelemetry(telemetry);
          setGpsError(null);
          setLastSeenTime(new Date(telemetry.updatedAt || Date.now()));
        },
        onError: (err) => {
          console.warn('[GPS Watcher Notice]:', err?.message);
          setGpsError(err?.message || 'GPS Signal Search...');
        },
      }).then((stopFn) => {
        if (stopFn) stopWatcher = stopFn;
      });
    }

    // Duty-bound cleanup on unmount
    return () => {
      stopRiderLocationWatcher(riderId);
      try { stopWatcher(); } catch (e) {}
    };
  }, [orderId, riderId, completed, liveOrder?.customerId]);

  const resolvedService = resolveOrderServiceType(liveOrder);
  const isRide = resolvedService === SERVICE_TYPE.RIDE_BOOKING;
  const isParcel = resolvedService === SERVICE_TYPE.PICKUP_DROP || !!liveOrder?.isParcel;
  const isGrocery = resolvedService === SERVICE_TYPE.GROCERY_REQUEST;
  const isShop = resolvedService === SERVICE_TYPE.SHOP_ORDER;
  const isMeatEggs = resolvedService === SERVICE_TYPE.MEAT_AND_EGGS;
  const isFood = resolvedService === SERVICE_TYPE.FOOD_ORDER;

  const isCod = liveOrder?.paymentMethod === 'COD' || liveOrder?.paymentMethod === 'cod' || !liveOrder?.paymentMethod;
  const isManualUpi = liveOrder?.paymentMethod === 'MANUAL_UPI' || liveOrder?.paymentMethod === 'upi';
  const isUpiVerified = liveOrder?.paymentStatus === 'verified' || liveOrder?.paymentProofStatus === 'verified';
  const isUpiRejected = liveOrder?.paymentStatus === 'rejected' || liveOrder?.paymentProofStatus === 'rejected';
  const isCashCollected = codCashConfirmed || liveOrder?.cashCollected || liveOrder?.paymentStatus === 'paid';

  const stepsToUse = isRide ? TAXI_STEPS : DELIVERY_STEPS;
  const activeStep = stepsToUse[currentStepIndex] || stepsToUse[0];

  const navDestination = resolveNavigationDestination(liveOrder);

  const [isSettlingPayment, setIsSettlingPayment] = useState(false);

  const handleClearCashPayment = async () => {
    if (isSettlingPayment) return;
    setIsSettlingPayment(true);
    try {
      const orderAmount = Number(liveOrder?.totalAmount || liveOrder?.amount || liveOrder?.finalFare || liveOrder?.estimatedFare || 0);
      await settleOrderPaymentByRider({
        orderId,
        riderId,
        riderName,
        settlementType: 'CASH',
        amountCollected: orderAmount,
      });
      setCodCashConfirmed(true);
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
      Toast.success('Cash payment settled & cleared in real-time!');
    } catch (err) {
      console.error('[handleClearCashPayment] error:', err);
      Toast.error(err?.message || 'Failed to settle cash payment');
    } finally {
      setIsSettlingPayment(false);
    }
  };

  const handleStepComplete = async () => {
    if (isSubmitting) return;
    const nextStatus = activeStep.nextStatus;

    // Security Lock 1: Taxi Passenger OTP Verification before Starting Trip
    if (isRide && nextStatus === 'ride_started') {
      const isVerified = (liveOrder?.otp?.status === 'VERIFIED' && !!liveOrder?.otp?.verifiedAt) || liveOrder?.otpVerified === true;
      if (!isVerified) {
        Toast.error('Customer verification is required before starting this trip.');
        Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Warning);
        setShowOtpModal(true);
        return;
      }
    }

    // Security Lock 2: Delivery OTP Verification before Completing Delivery
    if (!isRide && nextStatus === ORDER_STATUS.DELIVERED) {
      const isVerified = (liveOrder?.otp?.status === 'VERIFIED' && !!liveOrder?.otp?.verifiedAt) || liveOrder?.otpVerified === true;
      if (!isVerified) {
        Toast.error('Customer verification is required before completing this delivery.');
        Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Warning);
        setShowOtpModal(true);
        return;
      }
    }

    if (nextStatus === ORDER_STATUS.DELIVERED || nextStatus === 'ride_completed') {
      if (isCod && !isCashCollected) {
        Toast.error('Please confirm Cash Collected before completing trip/delivery.');
        Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Warning);
        return;
      }
      if (isManualUpi && !isUpiVerified) {
        Toast.error(isUpiRejected ? 'Manual UPI payment was rejected by Admin. Awaiting new payment verification.' : 'Manual UPI payment is pending Admin verification.');
        Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Warning);
        return;
      }
    }

    setIsSubmitting(true);

    try {
      if (nextStatus === ORDER_STATUS.DELIVERED || nextStatus === 'ride_completed') {
        const completeRes = await completeOrderDelivery(orderId, riderId, riderName, {
          paymentMethod: liveOrder?.paymentMethod || 'COD',
          cashCollected: isCod ? true : false,
        });
        if (isRide) {
          try {
            const { updateTaxiRideStatus } = require('@fooddelivery/shared/services/taxiService');
            await updateTaxiRideStatus(orderId, 'ride_completed', riderId, riderName);
          } catch (e) {}
        }
        stopRiderLocationWatcher(riderId);
        setCompleted(true);
        Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
        Animated.spring(confettiAnim, { toValue: 1, tension: 50, friction: 7, useNativeDriver: Platform.OS !== 'web' }).start();
        setTimeout(() => router.replace('/(tabs)'), 2500);
      } else {
        await updateOrderStatus(orderId, nextStatus, riderId, riderName);
        if (isRide) {
          try {
            const { updateTaxiRideStatus } = require('@fooddelivery/shared/services/taxiService');
            await updateTaxiRideStatus(orderId, nextStatus, riderId, riderName);
          } catch (e) {}
        }
        Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
        Animated.sequence([
          Animated.timing(stepAnim, { toValue: 0.9, duration: 100, useNativeDriver: Platform.OS !== 'web' }),
          Animated.spring(stepAnim, { toValue: 1, tension: 50, friction: 7, useNativeDriver: Platform.OS !== 'web' }),
        ]).start();
      }
    } catch (e) {
      console.warn('[ActiveDelivery step transition notice]:', e?.message);
      if (e?.code === 'OTP_VERIFICATION_REQUIRED' || e?.message?.includes('Customer verification is required') || e?.message?.includes('Customer OTP verification required') || e?.message?.includes('Passenger boarding PIN')) {
        Toast.error(isRide ? 'Passenger boarding PIN verification is required before completing this ride.' : 'Customer verification is required before completing this delivery.');
        Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Warning);
        setShowOtpModal(true);
        return;
      }
      Toast.error(e?.message || 'Status update failed');
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!enteredOtp || enteredOtp.trim().length !== 4) {
      setOtpError('Please enter the 4-digit verification code.');
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    setIsVerifyingOtp(true);
    setOtpError(null);
    try {
      const cleanOrderId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : orderId;
      const currentRiderUid = auth?.currentUser?.uid || riderId || 'rider_001';
      const currentRiderName = auth?.currentUser?.displayName || riderName || 'Staff Driver';

      const verifyRes = await verifyHandoverOtp({
        orderId: cleanOrderId,
        enteredOtp: enteredOtp.trim(),
        riderId: currentRiderUid,
        riderName: currentRiderName,
        riderRole: isRide ? 'DRIVER' : 'RIDER',
        verificationType: isRide ? 'TAXI_PASSENGER' : 'DELIVERY',
        expectedOtp: liveOrder?.deliveryOtp || liveOrder?.otp?.code || liveOrder?.passengerOtp || null,
      });

      // Update local state immediately with verified data
      setLiveOrder(prev => ({
        ...prev,
        otpVerified: true,
        otp: {
          ...(prev?.otp || {}),
          status: 'VERIFIED',
          verifiedAt: verifyRes.verifiedAt,
          verifiedBy: currentRiderUid,
          verifiedByName: currentRiderName,
          verifiedByRole: isRide ? 'DRIVER' : 'RIDER',
        },
        otpVerifiedAt: verifyRes.verifiedAt,
        otpVerifiedByName: currentRiderName,
        ...(isRide ? { waitingTimerStopsAt: verifyRes.verifiedAt, rideStartedAt: verifyRes.verifiedAt, status: 'ride_started' } : {}),
      }));

      Toast.success(isRide ? 'Passenger Verified! Ready to start ride.' : 'Customer Verified! Handover authorized.');
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
      setShowOtpModal(false);
      setEnteredOtp('');
    } catch (err) {
      console.warn('[ActiveDelivery] handleVerifyOtp error:', err);
      setOtpError(err?.message || 'Invalid verification code');
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handlePromptRefusedOtpCancellation = () => {
    if (isCancellingOrder || isVerifyingOtp || isSubmitting) return;

    const title = 'Customer Refused OTP?';
    const message =
      'Are you sure you want to cancel this order? Confirming will cancel the order, invalidate the delivery OTP, and notify Admin Operations. This action cannot be undone.';

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.confirm) {
      const confirmed = window.confirm(`${title}\n\n${message}`);
      if (confirmed) {
        executeRefusedOtpCancellation();
      }
    } else {
      Alert.alert(
        title,
        message,
        [
          {
            text: 'Keep Order',
            style: 'cancel',
          },
          {
            text: 'Cancel Order',
            style: 'destructive',
            onPress: () => executeRefusedOtpCancellation(),
          },
        ],
        { cancelable: true }
      );
    }
  };

  const executeRefusedOtpCancellation = async () => {
    if (isCancellingOrder) return;
    setIsCancellingOrder(true);
    setOtpError(null);

    try {
      const cleanOrderId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : orderId;
      const currentRiderUid = auth?.currentUser?.uid || riderId || 'rider_001';
      const currentRiderName = auth?.currentUser?.displayName || riderName || (isRide ? 'Staff Driver' : 'Staff Rider');

      await cancelOrderByActor({
        orderId: cleanOrderId,
        cancelledBy: 'RIDER',
        cancelledByRole: 'rider',
        cancelReason: 'Customer refused delivery OTP (CUSTOMER_REFUSED_DELIVERY_OTP)',
        cancellationReasonCode: RIDER_CANCELLATION_REASONS.CUSTOMER_REFUSED_DELIVERY_OTP,
        actorId: currentRiderUid,
        actorName: currentRiderName,
      });

      stopRiderLocationWatcher(currentRiderUid);
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Warning);
      Toast.error('Order cancelled: Customer refused delivery OTP. Admin notified.');
      setShowOtpModal(false);
      setEnteredOtp('');
      router.replace('/(tabs)');
    } catch (err) {
      console.warn('[ActiveDelivery] executeRefusedOtpCancellation notice:', err?.message);
      const msg = err?.message || 'Failed to cancel order. Please try again.';
      setOtpError(msg);
      Toast.error(msg);
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsCancellingOrder(false);
    }
  };

  if (completed) {
    const payoutAmount = liveOrder?.driverPayout || liveOrder?.deliveryFee || (isRide ? Math.round((liveOrder?.totalAmount || liveOrder?.estimatedFare || 60) * 0.8) : (liveOrder?.deliveryFee || 40));
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <Animated.View style={{ transform: [{ scale: confettiAnim }], alignItems: 'center' }}>
          <Text style={{ fontSize: 80 }}>🎉</Text>
          <Text style={styles.completedTitle}>{isRide ? 'Trip Complete!' : 'Delivery Complete!'}</Text>
          <Text style={styles.completedSubtitle}>
            Payout: ₹{payoutAmount} • Great Job!
          </Text>
          <View style={styles.completedStats}>
            <View style={styles.completedStat}>
              <Text style={styles.completedStatValue}>₹{payoutAmount}</Text>
              <Text style={styles.completedStatLabel}>Earned</Text>
            </View>
            <View style={styles.completedStat}>
              <Text style={styles.completedStatValue}>{liveOrder?.distance || liveOrder?.distanceKm || '2.8 km'}</Text>
              <Text style={styles.completedStatLabel}>Distance</Text>
            </View>
          </View>
          <Text style={styles.redirectText}>Redirecting to home screen...</Text>
        </Animated.View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: '#1A1A2E' }}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => {
              if (Platform.OS === 'web') {
                safeGoBack(router, '/(tabs)');
              } else {
                Alert.alert('Leave Screen?', 'Live GPS telemetry will pause until you return.', [
                  { text: 'Stay' },
                  { text: 'Leave', onPress: () => safeGoBack(router, '/(tabs)') }
                ]);
              }
            }}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            id="rider-active-delivery-back-btn"
          >
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <View style={{ flex: 1, marginLeft: 8 }}>
            <Text style={styles.headerTitle}>{isRide ? '🚕 Active Passenger Ride' : 'Live Delivery Dispatch'}</Text>
            <Text style={styles.headerId}>{orderId}</Text>
          </View>
          <View style={styles.stepCounter}>
            <Text style={styles.stepCounterText}>{currentStepIndex + 1}/{stepsToUse.length}</Text>
          </View>
        </View>
      </SafeAreaView>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Real-time GPS Telemetry HUD */}
        <View style={styles.telemetryContainer}>
          <LinearGradient colors={['#111726', '#090D16']} style={styles.telemetryCard}>
            <View style={styles.gpsStatusBar}>
              <View style={styles.liveIndicator}>
                <View style={[styles.liveDot, { backgroundColor: gpsTelemetry ? Colors.success : (gpsError ? Colors.error : Colors.warning) }]} />
                <Text style={[styles.liveText, { color: gpsTelemetry ? Colors.success : (gpsError ? Colors.error : Colors.warning) }]}>
                  {gpsTelemetry ? 'REAL GPS TELEMETRY ACTIVE' : (gpsError || 'SEARCHING SATELLITES...')}
                </Text>
              </View>
              <Text style={styles.gpsSpeed}>
                {gpsTelemetry?.speed ? `${(gpsTelemetry.speed * 3.6).toFixed(0)} km/h` : 'Stationary'}
              </Text>
            </View>

            <View style={styles.hudGrid}>
              <View style={styles.hudItem}>
                <Ionicons name="navigate-circle-outline" size={16} color={Colors.primary} />
                <View>
                  <Text style={styles.hudLabel}>Latitude</Text>
                  <Text style={styles.hudValue}>
                    {gpsTelemetry?.latitude ? gpsTelemetry.latitude.toFixed(5) : '--.-----'}
                  </Text>
                </View>
              </View>
              <View style={styles.hudDivider} />
              <View style={styles.hudItem}>
                <Ionicons name="compass-outline" size={16} color={Colors.primary} />
                <View>
                  <Text style={styles.hudLabel}>Longitude</Text>
                  <Text style={styles.hudValue}>
                    {gpsTelemetry?.longitude ? gpsTelemetry.longitude.toFixed(5) : '--.-----'}
                  </Text>
                </View>
              </View>
              <View style={styles.hudDivider} />
              <View style={styles.hudItem}>
                <Ionicons name="locate-outline" size={16} color={Colors.success} />
                <View>
                  <Text style={styles.hudLabel}>Accuracy</Text>
                  <Text style={styles.hudValue}>
                    {gpsTelemetry?.accuracy ? `±${Math.round(gpsTelemetry.accuracy)}m` : '--'}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.hudFooter}>
              <Text style={styles.hudStatusText} numberOfLines={1}>
                {liveOrder?.status ? `Status: ${liveOrder.status}` : 'Synchronizing...'}
              </Text>
              <Text style={styles.hudTimeText}>
                {lastSeenTime ? `Updated: ${lastSeenTime.toLocaleTimeString()}` : 'Realtime RTDB'}
              </Text>
            </View>
          </LinearGradient>
        </View>

        {/* Dedicated Live Google Maps Navigation Hub */}
        {navDestination && !navDestination.isCompleted && (
          <View style={styles.navigationHubCard}>
            <View style={styles.navHeaderRow}>
              <View style={styles.navHeaderLeft}>
                <Ionicons
                  name={isRide ? (navDestination.targetType === 'drop' ? 'flag' : 'car-sport') : (navDestination.targetType === 'customer' ? 'home' : 'restaurant')}
                  size={16}
                  color={isRide ? '#60A5FA' : Colors.primary}
                />
                <Text style={styles.navHeaderTitle}>
                  {navDestination.targetType === 'customer' || navDestination.targetType === 'drop'
                    ? 'STAGE 2: DESTINATION NAVIGATION'
                    : 'STAGE 1: PICKUP NAVIGATION'}
                </Text>
              </View>
              <View style={[styles.navCoordsPill, !navDestination.destinationCoords && styles.navCoordsPillWarn]}>
                <Ionicons name={navDestination.destinationCoords ? 'locate' : 'alert-circle'} size={10} color={navDestination.destinationCoords ? '#10B981' : '#F59E0B'} />
                <Text style={[styles.navCoordsText, !navDestination.destinationCoords && { color: '#F59E0B' }]}>
                  {navDestination.destinationCoords ? 'GPS Coords Ready' : 'Address Search Fallback'}
                </Text>
              </View>
            </View>

            <Text style={styles.navTargetAddress} numberOfLines={2}>
              {navDestination.destinationAddress || 'Location Pending'}
            </Text>

            {navDestination.destinationCoords && (
              <Text style={styles.navCoordsDetail}>
                Target: {navDestination.destinationCoords.lat.toFixed(5)}, {navDestination.destinationCoords.lng.toFixed(5)}
              </Text>
            )}

            <TouchableOpacity
              onPress={async () => {
                Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Medium);
                const res = await openGoogleMapsNavigation({
                  destinationCoords: navDestination.destinationCoords,
                  destinationAddress: navDestination.destinationAddress,
                  label: navDestination.stageLabel,
                });
                if (res.success) {
                  Toast.success(`Opening Google Maps: ${navDestination.buttonLabel}`);
                } else {
                  Toast.info(res.message || 'Opening map directions...');
                }
              }}
              style={styles.navMainBtn}
              activeOpacity={0.85}
              id="rider-open-google-maps-main-btn"
            >
              <LinearGradient
                colors={isRide ? ['#2563EB', '#1D4ED8'] : ['#EA580C', '#C2410C']}
                style={styles.navMainGradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
              >
                <Ionicons name="navigate-circle" size={24} color="#fff" />
                <Text style={styles.navMainBtnText}>{navDestination.buttonLabel}</Text>
                <Ionicons name="open-outline" size={16} color="rgba(255,255,255,0.8)" />
              </LinearGradient>
            </TouchableOpacity>
          </View>
        )}

        {/* Current Step Card */}
        <Animated.View style={[styles.stepCard, { transform: [{ scale: stepAnim }] }]}>
          <LinearGradient colors={[activeStep.color, activeStep.color + 'CC']} style={styles.stepCardGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
            <View style={styles.stepBg} />
            <View style={styles.stepIconContainer}>
              <Ionicons name={activeStep.icon} size={32} color="#fff" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.stepLabel}>{activeStep.label}</Text>
              <Text style={styles.stepDesc}>{activeStep.desc}</Text>
            </View>
          </LinearGradient>
        </Animated.View>

        {/* Progress Steps */}
        <View style={styles.progressCard}>
          <Text style={styles.progressTitle}>{isRide ? '🚖 Mobility Trip Lifecycle' : 'Delivery Lifecycle'}</Text>
          {stepsToUse.map((s, i) => {
            const isDone = i < currentStepIndex;
            const isActive = i === currentStepIndex;
            return (
              <View key={s.id} style={styles.progressItem}>
                <View style={styles.progressLeft}>
                  <View style={[
                    styles.progressDot,
                    isDone && { backgroundColor: Colors.success },
                    isActive && { backgroundColor: activeStep.color, borderWidth: 3, borderColor: activeStep.color + '40' },
                    !isDone && !isActive && { backgroundColor: '#2A2A4E' },
                  ]}>
                    {isDone
                      ? <Ionicons name="checkmark" size={14} color="#fff" />
                      : <Ionicons name={s.icon} size={14} color={isActive ? '#fff' : 'rgba(255,255,255,0.3)'} />}
                  </View>
                  {i < stepsToUse.length - 1 && (
                    <View style={[styles.progressLine, isDone && { backgroundColor: Colors.success }]} />
                  )}
                </View>
                <Text style={[
                  styles.progressLabel,
                  isDone && { color: Colors.success },
                  isActive && { color: '#fff', fontFamily: FF.bold },
                  !isDone && !isActive && { color: 'rgba(255,255,255,0.3)' },
                ]}>{s.label}</Text>
              </View>
            );
          })}
        </View>

        {/* Trip or Order Details */}
        <View style={styles.infoCard}>
          <Text style={styles.infoCardTitle}>
            {isRide
              ? '🚖 Passenger & Trip Summary'
              : isParcel
              ? '📦 Parcel & Courier Summary'
              : isMeatEggs
              ? '🥩 Chicken & Mutton Order Summary'
              : '🛍️ Order Summary'}
          </Text>
          {isParcel ? (
            <View style={{ gap: 4 }}>
              <Text style={styles.orderItem}>• Package: {liveOrder?.parcelCategory || 'Parcel'} ({liveOrder?.parcelDescription || 'Package'})</Text>
              <Text style={styles.orderItem}>• Sender: {liveOrder?.pickupContactName || liveOrder?.customerName || 'Sender'} ({liveOrder?.pickupContactPhone || liveOrder?.customerPhone || 'Contact'})</Text>
              <Text style={styles.orderItem}>• Recipient: {liveOrder?.receiverName || 'Recipient'} ({liveOrder?.receiverPhone || 'Contact'})</Text>
              <Text style={styles.orderItem}>• Vehicle: {liveOrder?.vehicleType || 'BIKE'}</Text>
              <Text style={styles.orderItem}>• Courier Fee: ₹{liveOrder?.totalAmount || liveOrder?.fare || 0}</Text>
            </View>
          ) : isRide ? (
            <View style={{ gap: 4 }}>
              <Text style={styles.orderItem}>• Passenger: {liveOrder?.customerName || 'Customer'} ({liveOrder?.customerPhone || '+91 9876543210'})</Text>
              <Text style={styles.orderItem}>• Vehicle: {liveOrder?.vehicleType || 'AUTO'} • {liveOrder?.distanceKm || liveOrder?.distance || '3.5 km'}</Text>
              <Text style={styles.orderItem}>• Trip Fare: ₹{liveOrder?.totalAmount || liveOrder?.estimatedFare || 0}</Text>
            </View>
          ) : isMeatEggs ? (
            <View style={{ gap: 4 }}>
              <Text style={styles.orderItem}>
                • Vendor: {liveOrder?.restaurantName || liveOrder?.merchantName || liveOrder?.storeName || 'Chicken & Mutton Store'}
              </Text>
              {(() => {
                const parsedSummary = resolveOrderItemsSummary(liveOrder);
                if (parsedSummary?.items?.length > 0) {
                  return parsedSummary.items.map((item, i) => (
                    <Text key={item.id || i} style={styles.orderItem}>
                      {item.displayText}
                    </Text>
                  ));
                }
                return <Text style={styles.orderItem}>• Chicken & Mutton Fresh Produce Package</Text>;
              })()}
              {(liveOrder?.specialPackaging || (liveOrder?.billing?.packagingFee && Number(liveOrder.billing.packagingFee) > 0) || Number(liveOrder?.packagingFee) > 0) && (
                <Text style={[styles.orderItem, { color: '#60A5FA', fontFamily: FF.semiBold }]}>
                  ❄️ Special Insulated Cold Chain Packaging Included
                </Text>
              )}
              <Text style={styles.orderItem}>
                • Payment: {isCod ? '💵 Cash on Delivery (COD)' : '💳 Manual UPI (Prepaid)'} • Total: ₹{liveOrder?.totalAmount || liveOrder?.amount || 0}
              </Text>
              {!!liveOrder?.deliveryInstructions && (
                <Text style={[styles.orderItem, { color: '#F59E0B' }]}>
                  📝 Note: {liveOrder.deliveryInstructions}
                </Text>
              )}
            </View>
          ) : liveOrder?.items && Array.isArray(liveOrder.items) ? (
            liveOrder.items.map((item, i) => (
              <Text key={i} style={styles.orderItem}>
                • {typeof item === 'string' ? item : `${item.name || 'Item'} x${item.quantity || 1}`}
              </Text>
            ))
          ) : (
            <Text style={styles.orderItem}>• Delivery Order Package</Text>
          )}
        </View>

        {/* Driver Live Waiting-Time Banner */}
        {isRide && currentStepIndex === 1 && liveOrder?.driverArrivedAt && (() => {
          const waitingDetails = calculateLiveWaitingDetails({
            driverArrivedAt: liveOrder.driverArrivedAt,
            waitingTimerStopsAt: liveOrder.waitingTimerStopsAt,
            rideStartedAt: liveOrder.rideStartedAt,
            currentTime: now,
            fareConfig: liveOrder.fareConfigSnapshot,
          });

          return (
            <View style={[styles.driverWaitingBanner, { borderColor: waitingDetails.isFreeWaiting ? '#10B981' : '#F59E0B' }]}>
              <View style={styles.driverWaitingHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={[styles.waitingDot, { backgroundColor: waitingDetails.isFreeWaiting ? '#10B981' : '#F59E0B' }]} />
                  <Text style={[styles.driverWaitingBadge, { color: waitingDetails.isFreeWaiting ? '#10B981' : '#D97706' }]}>
                    {waitingDetails.isFreeWaiting ? '🟢 FREE WAITING (GRACE PERIOD)' : '🟠 PAID WAITING ACTIVE'}
                  </Text>
                </View>
                <Text style={[styles.driverWaitingTimer, { color: waitingDetails.isFreeWaiting ? '#10B981' : '#F59E0B' }]}>
                  {waitingDetails.isFreeWaiting ? waitingDetails.freeTimerDisplay : `+${waitingDetails.paidTimerDisplay}`}
                </Text>
              </View>

              <Text style={styles.driverWaitingSubtext}>
                {waitingDetails.isFreeWaiting
                  ? `5-minute free waiting active: ${waitingDetails.freeTimerDisplay} remaining. Enter passenger OTP to start trip & stop timer.`
                  : `Waiting charge accrued: ₹${waitingDetails.accruedWaitingCharge} (${waitingDetails.billableWaitingMinutes} min @ ₹${waitingDetails.waitingRatePerMinute}/min). Enter passenger OTP to start trip & stop timer.`}
              </Text>
            </View>
          );
        })()}

        {/* Universal OTP Handover Verification Card */}
        {((isRide && currentStepIndex === 1) || (!isRide && currentStepIndex === 2)) && (
          <View style={styles.otpVerifyContainer}>
            <View style={[styles.otpVerifyCard, liveOrder?.otpVerified && styles.otpVerifyCardVerified]}>
              <View style={styles.otpVerifyHeader}>
                <View style={[styles.otpVerifyIconBadge, liveOrder?.otpVerified && styles.otpVerifyIconBadgeVerified]}>
                  <Ionicons
                    name={liveOrder?.otpVerified ? 'shield-checkmark' : 'lock-closed'}
                    size={20}
                    color={liveOrder?.otpVerified ? '#10B981' : '#F59E0B'}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.otpVerifyTitle}>
                    {liveOrder?.otpVerified
                      ? (isRide ? '✓ Passenger Verified' : '✓ Customer Verified')
                      : '🔐 Customer Verification Required'}
                  </Text>
                  <Text style={styles.otpVerifySubtitle}>
                    {liveOrder?.otpVerified
                      ? `Verified at: ${liveOrder?.otp?.verifiedAt ? new Date(liveOrder.otp.verifiedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : (liveOrder?.otpVerifiedAt ? new Date(liveOrder.otpVerifiedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Just now')} • By: ${liveOrder?.otp?.verifiedByName || liveOrder?.otpVerifiedByName || riderName}`
                      : 'Ask the customer for the 4-digit verification code.'}
                  </Text>
                </View>
              </View>

              {liveOrder?.otpVerified ? (
                <View style={styles.otpVerifiedBadge}>
                  <Ionicons name="checkmark-circle" size={16} color="#10B981" />
                  <Text style={styles.otpVerifiedBadgeText}>✓ Verification Completed</Text>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => {
                    setShowOtpModal(true);
                    setOtpError(null);
                    setEnteredOtp('');
                  }}
                  style={styles.openOtpModalBtn}
                  activeOpacity={0.8}
                  id="rider-open-otp-modal-btn"
                >
                  <LinearGradient
                    colors={[Colors.primary, Colors.primaryDark]}
                    style={styles.openOtpModalGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                  >
                    <Ionicons name="keypad" size={18} color="#FFFFFF" />
                    <Text style={styles.openOtpModalBtnText}>
                      {isRide ? 'Verify Passenger OTP' : 'Verify Customer OTP'}
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>
              )}
            </View>
          </View>
        )}

        {/* Payment Acknowledgement & Settlement Section when Out for Delivery */}
        {currentStepIndex === 2 && (
          <View style={styles.paymentSectionWrap}>
            {isCod && (
              <View style={[styles.paymentAckCard, isCashCollected && styles.paymentAckCardSuccess]}>
                <View style={styles.paymentAckHeader}>
                  <Text style={{ fontSize: 20 }}>{isCashCollected ? '✓' : '💵'}</Text>
                  <Text style={[styles.paymentAckTitle, isCashCollected && { color: '#10B981' }]}>
                    {isCashCollected ? 'Cash Payment Cleared' : 'Rider Payment Settlement'}
                  </Text>
                </View>
                <View style={styles.paymentAckRow}>
                  <Text style={styles.paymentAckLabel}>Order Total Amount</Text>
                  <Text style={styles.paymentAckAmount}>₹{liveOrder?.totalAmount || liveOrder?.amount || liveOrder?.finalFare || liveOrder?.estimatedFare || 0}</Text>
                </View>
                <View style={styles.paymentAckRow}>
                  <Text style={styles.paymentAckLabel}>Payment Method</Text>
                  <Text style={styles.paymentAckMode}>Cash on Delivery (COD)</Text>
                </View>
                <View style={styles.paymentAckRow}>
                  <Text style={styles.paymentAckLabel}>Settlement State</Text>
                  <Text style={[styles.paymentAckMode, { color: isCashCollected ? '#10B981' : '#F59E0B', fontWeight: '700' }]}>
                    {isCashCollected ? 'SETTLED & CONFIRMED ✓' : 'UNSETTLED (Clear on collection)'}
                  </Text>
                </View>
                {!isCashCollected ? (
                  <TouchableOpacity
                    onPress={handleClearCashPayment}
                    disabled={isSettlingPayment}
                    style={[styles.confirmCashBtn, isSettlingPayment && { opacity: 0.7 }]}
                    id="rider-active-cash-collected-btn"
                    activeOpacity={0.8}
                  >
                    {isSettlingPayment ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <Ionicons name="cash-outline" size={18} color="#FFFFFF" />
                    )}
                    <Text style={styles.confirmCashBtnText}>
                      {isSettlingPayment ? 'Settling Payment...' : `Clear Cash Payment (₹${liveOrder?.totalAmount || liveOrder?.amount || 0})`}
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.confirmedCashBadge}>
                    <Ionicons name="checkmark-circle" size={16} color="#10B981" />
                    <Text style={styles.confirmedCashText}>
                      ✓ Cash Collected: ₹{liveOrder?.amountCollected || liveOrder?.totalAmount || liveOrder?.amount || 0}
                    </Text>
                  </View>
                )}
              </View>
            )}

            {isManualUpi && (
              <View style={[
                styles.paymentAckCard,
                isUpiVerified && styles.paymentAckCardSuccess,
                isUpiRejected && styles.paymentAckCardRejected,
                !isUpiVerified && !isUpiRejected && styles.paymentAckCardPending
              ]}>
                <View style={styles.paymentAckHeader}>
                  <Ionicons
                    name={isUpiVerified ? 'checkmark-circle' : isUpiRejected ? 'close-circle' : 'time'}
                    size={20}
                    color={isUpiVerified ? '#10B981' : isUpiRejected ? Colors.error : '#F59E0B'}
                  />
                  <Text style={[
                    styles.paymentAckTitle,
                    { color: isUpiVerified ? '#10B981' : isUpiRejected ? Colors.error : '#F59E0B' }
                  ]}>
                    {isUpiVerified ? '✓ Online Payment Verified' : isUpiRejected ? '❌ Online Payment Rejected' : '⏳ Online Verification Pending'}
                  </Text>
                </View>
                <View style={styles.paymentAckRow}>
                  <Text style={styles.paymentAckLabel}>Order Amount</Text>
                  <Text style={styles.paymentAckAmount}>₹{liveOrder?.totalAmount || liveOrder?.amount || 0}</Text>
                </View>
                <View style={styles.paymentAckRow}>
                  <Text style={styles.paymentAckLabel}>Payment Channel</Text>
                  <Text style={styles.paymentAckMode}>Manual UPI / QR Scan</Text>
                </View>
                <View style={styles.paymentAckRow}>
                  <Text style={styles.paymentAckLabel}>Operations Status</Text>
                  <Text style={[styles.paymentAckMode, { color: isUpiVerified ? '#10B981' : isUpiRejected ? Colors.error : '#F59E0B', fontWeight: '700' }]}>
                    {isUpiVerified ? 'VERIFIED BY ADMIN ✓' : isUpiRejected ? 'REJECTED' : 'PENDING APPROVAL'}
                  </Text>
                </View>
                <Text style={[
                  styles.paymentAckSub,
                  { color: isUpiVerified ? '#A7F3D0' : isUpiRejected ? '#FCA5A5' : '#FDE68A', marginTop: 6 }
                ]}>
                  {isUpiVerified
                    ? 'Payment confirmed by Operations Center. Delivery can proceed.'
                    : isUpiRejected
                      ? `Reason: ${liveOrder?.paymentRejectReason || 'Invalid proof'}. Awaiting new payment verification.`
                      : 'Awaiting Admin payment verification before delivery can complete.'}
                </Text>
              </View>
            )}
          </View>
        )}

        {/* Addresses with Quick Maps Buttons */}
        <View style={styles.infoCard}>
          <View style={styles.addressRow}>
            <View style={[styles.addressDot, { backgroundColor: Colors.primary }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.addressType}>
                {isRide ? 'Passenger Pickup' : 'Pickup Location'}: {liveOrder?.restaurantName || safeAddressString(liveOrder?.pickupAddress) || 'Merchant Store'}
              </Text>
              <Text style={styles.addressText}>{safeAddressString(liveOrder?.pickupAddress, 'Banhatti / Rabkavi Pickup')}</Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <TouchableOpacity
                onPress={async () => {
                  Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Light);
                  await openGoogleMapsNavigation({
                    destinationCoords: liveOrder?.pickupCoords || liveOrder?.restaurantCoords,
                    destinationAddress: safeAddressString(liveOrder?.pickupAddress || liveOrder?.restaurantAddress || liveOrder?.restaurantName),
                    label: 'Pickup',
                  });
                }}
                style={styles.mapsQuickBtn}
                id="rider-maps-quick-pickup-btn"
              >
                <Ionicons name="map-outline" size={14} color="#60A5FA" />
                <Text style={styles.mapsQuickBtnText}>Maps</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Light);
                  const merchantPhone = liveOrder?.restaurantPhone || liveOrder?.merchantPhone || liveOrder?.pickupPhone || liveOrder?.senderPhone;
                  const merchantName = liveOrder?.restaurantName || liveOrder?.merchantName || 'Merchant / Pickup';
                  initiatePhoneCall(merchantPhone, merchantName);
                }}
                style={styles.callBtn}
                id="rider-call-merchant-btn"
              >
                <Ionicons name="call" size={14} color={Colors.success} />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.addressConnector} />

          <View style={styles.addressRow}>
            <View style={[styles.addressDot, { backgroundColor: Colors.success }]} />
            <View style={{ flex: 1 }}>
              <Text style={styles.addressType}>
                {isRide ? 'Drop Destination' : 'Delivery Address'}: {liveOrder?.customerName || 'Customer'}
              </Text>
              <Text style={styles.addressText}>
                {formatFullDeliveryAddress(liveOrder?.deliveryAddressSnapshot || liveOrder?.selectedAddress || liveOrder?.deliveryAddress || liveOrder?.dropAddress || 'Banhatti Customer Address')}
              </Text>
            </View>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              <TouchableOpacity
                onPress={async () => {
                  Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Light);
                  await openGoogleMapsNavigation({
                    destinationCoords: liveOrder?.dropCoords || liveOrder?.deliveryCoords || liveOrder?.deliveryAddressSnapshot || liveOrder?.selectedAddress,
                    destinationAddress: safeAddressString((liveOrder?.deliveryAddressSnapshot && liveOrder?.deliveryAddressSnapshot.formattedAddress) || liveOrder?.deliveryAddress || liveOrder?.dropAddress),
                    label: 'Destination',
                  });
                }}
                style={styles.mapsQuickBtn}
                id="rider-maps-quick-drop-btn"
              >
                <Ionicons name="map-outline" size={14} color="#60A5FA" />
                <Text style={styles.mapsQuickBtnText}>Maps</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Light);
                  const custPhone = liveOrder?.customerPhone || liveOrder?.phone || liveOrder?.dropPhone || liveOrder?.receiverPhone;
                  const custName = liveOrder?.customerName || liveOrder?.receiverName || 'Customer';
                  initiatePhoneCall(custPhone, custName);
                }}
                style={styles.callBtn}
                id="rider-call-customer-btn"
              >
                <Ionicons name="call" size={14} color={Colors.success} />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        <View style={{ height: 120 }} />
      </ScrollView>

      {/* Primary Workflow Action Button */}
      <View style={styles.footer}>
        <TouchableOpacity
          onPress={handleStepComplete}
          disabled={currentStepIndex === 2 && ((isCod && !isCashCollected) || (isManualUpi && !isUpiVerified))}
          style={[
            styles.actionBtnWrapper,
            currentStepIndex === 2 && ((isCod && !isCashCollected) || (isManualUpi && !isUpiVerified)) && { opacity: 0.6 }
          ]}
          id="rider-action-btn"
        >
          <LinearGradient
            colors={
              currentStepIndex === 2 && ((isCod && !isCashCollected) || (isManualUpi && !isUpiVerified))
                ? ['#4B5563', '#374151']
                : [activeStep.color, activeStep.color + 'CC']
            }
            style={styles.actionBtn}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
          >
            <Ionicons
              name={
                (isRide && currentStepIndex === 1 && !liveOrder?.otpVerified) ||
                (!isRide && currentStepIndex === 2 && (!liveOrder?.otpVerified || (isCod && !isCashCollected) || (isManualUpi && !isUpiVerified)))
                  ? 'lock-closed'
                  : activeStep.icon
              }
              size={22}
              color="#fff"
            />
            <Text style={styles.actionBtnText}>
              {isRide && currentStepIndex === 1
                ? (liveOrder?.otpVerified ? 'Start Trip ➔ In Progress' : 'Verify Passenger OTP to Start')
                : currentStepIndex === 2
                  ? (!liveOrder?.otpVerified
                      ? 'Verify Customer OTP to Complete'
                      : isCod
                        ? (isCashCollected ? (isRide ? 'Complete Ride ✓' : 'Complete Delivery ✓') : 'Collect Cash to Complete')
                        : (isUpiVerified ? (isRide ? 'Complete Ride ✓' : 'Complete Delivery ✓') : 'Awaiting Admin Verification'))
                  : activeStep.buttonLabel}
            </Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>

      {/* Universal OTP Verification Modal */}
      <Modal
        visible={showOtpModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {
          if (!isCancellingOrder) setShowOtpModal(false);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.otpModalCard}>
            <View style={styles.otpModalHeader}>
              <View style={styles.otpModalIconWrap}>
                <Ionicons name="shield-checkmark" size={28} color={Colors.primary} />
              </View>
              <Text style={styles.otpModalTitle}>
                {isRide ? 'Verify Passenger OTP' : 'Verify Customer OTP'}
              </Text>
            </View>

            {/* Order & Customer Metadata Info Box */}
            <View style={styles.otpModalMetaCard}>
              <View style={styles.otpModalMetaRow}>
                <Text style={styles.otpModalMetaLabel}>Order:</Text>
                <Text style={styles.otpModalMetaVal}>{orderId.startsWith('#') ? orderId : `#${orderId}`}</Text>
              </View>
              <View style={styles.otpModalMetaRow}>
                <Text style={styles.otpModalMetaLabel}>Customer:</Text>
                <Text style={styles.otpModalMetaVal}>{liveOrder?.customerName || 'Customer'}</Text>
              </View>
              <View style={styles.otpModalMetaRow}>
                <Text style={styles.otpModalMetaLabel}>{isRide ? 'Pickup:' : 'Delivery address:'}</Text>
                <Text style={[styles.otpModalMetaVal, { flex: 1, textAlign: 'right' }]} numberOfLines={2}>
                  {isRide ? safeAddressString(liveOrder?.pickupAddress, 'Passenger Pickup Location') : safeAddressString(liveOrder?.deliveryAddress || liveOrder?.dropAddress, 'Delivery Address')}
                </Text>
              </View>
            </View>

            <Text style={styles.otpModalSubtitle}>
              Enter the 4-digit code provided by the customer.
            </Text>

            {otpError && (
              <View style={styles.otpModalErrorBox}>
                <Ionicons name="alert-circle" size={16} color="#EF4444" />
                <Text style={styles.otpModalErrorText}>{otpError}</Text>
              </View>
            )}

            <View style={styles.otpInputWrap}>
              <TextInput
                style={styles.otpTextInput}
                value={enteredOtp}
                onChangeText={(val) => {
                  setEnteredOtp(val.replace(/[^0-9]/g, '').slice(0, 4));
                  if (otpError) setOtpError(null);
                }}
                keyboardType="number-pad"
                maxLength={4}
                placeholder="• • • •"
                placeholderTextColor="rgba(255,255,255,0.3)"
                autoFocus={true}
                textAlign="center"
              />
            </View>

            <Text style={styles.otpAttemptsCounter}>
              Attempts remaining: {Math.max(0, 5 - (liveOrder?.otp?.attempts || liveOrder?.otpAttempts || 0))} / 5
            </Text>

            <View style={styles.otpModalActions}>
              <TouchableOpacity
                onPress={handleVerifyOtp}
                disabled={isVerifyingOtp || isCancellingOrder || enteredOtp.length !== 4}
                style={[
                  styles.verifyOtpSubmitBtn,
                  (isVerifyingOtp || isCancellingOrder || enteredOtp.length !== 4) && { opacity: 0.5 }
                ]}
                id="rider-verify-otp-submit-btn"
                activeOpacity={0.8}
              >
                <LinearGradient
                  colors={[Colors.primary, Colors.primaryDark]}
                  style={styles.verifyOtpSubmitGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  {isVerifyingOtp ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-done" size={18} color="#FFFFFF" />
                      <Text style={styles.verifyOtpSubmitText}>Verify OTP</Text>
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              {!isRide && (
                <TouchableOpacity
                  onPress={handlePromptRefusedOtpCancellation}
                  disabled={isCancellingOrder || isVerifyingOtp}
                  style={[
                    styles.refusedOtpBtn,
                    (isCancellingOrder || isVerifyingOtp) && { opacity: 0.5 }
                  ]}
                  id="rider-refused-otp-cancel-btn"
                  accessibilityRole="button"
                  accessibilityLabel="Customer Refused OTP — Cancel Order"
                  activeOpacity={0.8}
                >
                  {isCancellingOrder ? (
                    <ActivityIndicator size="small" color="#EF4444" />
                  ) : (
                    <>
                      <Ionicons name="close-circle-outline" size={16} color="#EF4444" />
                      <Text style={styles.refusedOtpBtnText}>
                        Customer Refused OTP — Cancel Order
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}

              <TouchableOpacity
                onPress={() => {
                  if (isCancellingOrder || isVerifyingOtp) return;
                  setShowOtpModal(false);
                  setEnteredOtp('');
                  setOtpError(null);
                }}
                disabled={isCancellingOrder || isVerifyingOtp}
                style={[
                  styles.cancelOtpBtn,
                  (isCancellingOrder || isVerifyingOtp) && { opacity: 0.5 }
                ]}
                id="rider-cancel-otp-btn"
              >
                <Text style={styles.cancelOtpBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  Toast.info('Support: 9876500000 • support@example.com');
                }}
                disabled={isCancellingOrder}
                style={styles.reportProblemBtn}
              >
                <Ionicons name="help-circle-outline" size={14} color="#94A3B8" />
                <Text style={styles.reportProblemText}>Need Help? Report Issue</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F0F23', maxWidth: 600, width: '100%', alignSelf: 'center' },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 12,
  },
  headerTitle: { fontFamily: FF.bold, fontSize: FS.base, color: '#fff' },
  headerId: { fontFamily: FF.regular, fontSize: FS.xs, color: Colors.primary },
  stepCounter: {
    backgroundColor: 'rgba(255,255,255,0.1)', paddingHorizontal: 10,
    paddingVertical: 4, borderRadius: 20,
  },
  stepCounterText: { fontFamily: FF.semiBold, fontSize: FS.xs, color: '#fff' },
  telemetryContainer: { marginHorizontal: 16, marginTop: 8, borderRadius: 16, overflow: 'hidden' },
  telemetryCard: { padding: 16, borderRadius: 16 },
  gpsStatusBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  liveIndicator: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  liveText: { fontSize: 10, fontFamily: FF.bold, letterSpacing: 0.5 },
  gpsSpeed: { fontSize: FS.xs, fontFamily: FF.bold, color: '#fff' },
  hudGrid: { flexDirection: 'row', backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 10, padding: 10, alignItems: 'center', marginBottom: 8 },
  hudItem: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6 },
  hudDivider: { width: 1, height: 28, backgroundColor: 'rgba(255,255,255,0.1)', marginHorizontal: 4 },
  hudLabel: { fontSize: 8, fontFamily: FF.regular, color: '#888', textTransform: 'uppercase' },
  hudValue: { fontSize: 11, fontFamily: FF.bold, color: '#fff' },
  hudFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 },
  hudStatusText: { flex: 1, fontSize: 11, fontFamily: FF.medium, color: '#aaa', marginRight: 8 },
  hudTimeText: { fontSize: 10, fontFamily: FF.regular, color: '#888' },

  navigationHubCard: {
    marginHorizontal: 16,
    marginTop: 12,
    backgroundColor: '#1E293B',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(96, 165, 250, 0.3)',
    gap: 8,
  },
  navHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  navHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  navHeaderTitle: {
    fontFamily: FF.bold,
    fontSize: 10,
    color: '#93C5FD',
    letterSpacing: 0.5,
  },
  navCoordsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  navCoordsPillWarn: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
  },
  navCoordsText: {
    fontFamily: FF.semiBold,
    fontSize: 9,
    color: '#10B981',
  },
  navTargetAddress: {
    fontFamily: FF.bold,
    fontSize: FS.sm,
    color: '#FFFFFF',
    lineHeight: 18,
  },
  navCoordsDetail: {
    fontFamily: FF.regular,
    fontSize: 10,
    color: 'rgba(255,255,255,0.5)',
  },
  navMainBtn: {
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 4,
  },
  navMainGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  navMainBtnText: {
    fontFamily: FF.bold,
    fontSize: FS.sm,
    color: '#FFFFFF',
  },

  stepCard: { marginHorizontal: 16, marginTop: 12, borderRadius: 20, overflow: 'hidden' },
  stepCardGradient: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    padding: 16, position: 'relative',
  },
  stepBg: {
    position: 'absolute', width: 100, height: 100, borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.1)', right: -20, top: -20,
  },
  stepIconContainer: {
    width: 56, height: 56, borderRadius: 28,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center',
  },
  stepLabel: { fontFamily: FF.bold, fontSize: FS.base, color: '#fff', marginBottom: 4 },
  stepDesc: { fontFamily: FF.regular, fontSize: FS.sm, color: 'rgba(255,255,255,0.85)' },
  progressCard: {
    marginHorizontal: 16, marginTop: 12, backgroundColor: '#1A1A2E',
    borderRadius: 20, padding: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
  },
  progressTitle: { fontFamily: FF.bold, fontSize: FS.base, color: '#fff', marginBottom: 14 },
  progressItem: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, minHeight: 44 },
  progressLeft: { width: 28, alignItems: 'center' },
  progressDot: {
    width: 28, height: 28, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
  },
  progressLine: { width: 2, flex: 1, backgroundColor: '#2A2A4E', minHeight: 16 },
  progressLabel: { fontFamily: FF.medium, fontSize: FS.sm, paddingTop: 4 },
  infoCard: {
    marginHorizontal: 16, marginTop: 12, backgroundColor: '#1A1A2E',
    borderRadius: 20, padding: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
  },
  infoCardTitle: { fontFamily: FF.bold, fontSize: FS.base, color: '#fff', marginBottom: 10 },
  orderItem: { fontFamily: FF.regular, fontSize: FS.sm, color: 'rgba(255,255,255,0.7)', marginBottom: 4 },
  addressRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  addressDot: { width: 14, height: 14, borderRadius: 7, borderWidth: 3, borderColor: '#fff' },
  addressType: { fontFamily: FF.semiBold, fontSize: FS.sm, color: '#fff' },
  addressText: { fontFamily: FF.regular, fontSize: FS.xs, color: 'rgba(255,255,255,0.6)', marginTop: 2, lineHeight: 16 },
  addressConnector: { width: 2, height: 20, backgroundColor: 'rgba(255,255,255,0.15)', marginLeft: 6, marginVertical: 4 },
  mapsQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(96, 165, 250, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.4)',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
  },
  mapsQuickBtnText: {
    fontFamily: FF.bold,
    fontSize: 10,
    color: '#93C5FD',
  },
  callBtn: {
    width: 32, height: 32, borderRadius: 16,
    backgroundColor: Colors.success + '20',
    alignItems: 'center', justifyContent: 'center',
  },
  footer: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    padding: 16, backgroundColor: '#0F0F23',
    borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)',
  },
  actionBtnWrapper: { borderRadius: 18, overflow: 'hidden' },
  actionBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 10, paddingVertical: 16,
  },
  actionBtnText: { fontFamily: FF.bold, fontSize: FS.base, color: '#fff' },
  completedTitle: { fontFamily: FF.extraBold, fontSize: FS['2xl'], color: '#fff', marginTop: 20, marginBottom: 8 },
  completedSubtitle: { fontFamily: FF.regular, fontSize: FS.base, color: 'rgba(255,255,255,0.7)', marginBottom: 24 },
  completedStats: { flexDirection: 'row', gap: 40, marginBottom: 24 },
  completedStat: { alignItems: 'center' },
  completedStatValue: { fontFamily: FF.bold, fontSize: FS.xl, color: Colors.success },
  completedStatLabel: { fontFamily: FF.regular, fontSize: FS.xs, color: 'rgba(255,255,255,0.5)', marginTop: 4 },
  redirectText: { fontFamily: FF.regular, fontSize: FS.sm, color: 'rgba(255,255,255,0.4)' },
  paymentSectionWrap: { marginHorizontal: 16, marginTop: 12 },
  paymentAckCard: {
    backgroundColor: '#1A1A2E',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    padding: 16,
    gap: 8,
  },
  paymentAckCardSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderColor: '#10B981',
  },
  paymentAckCardPending: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderColor: '#F59E0B',
  },
  paymentAckCardRejected: {
    backgroundColor: 'rgba(244, 67, 54, 0.15)',
    borderColor: Colors.error,
  },
  paymentAckHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  paymentAckTitle: { color: '#fff', fontFamily: FF.bold, fontSize: FS.base },
  paymentAckRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  paymentAckLabel: { color: 'rgba(255,255,255,0.7)', fontSize: FS.sm, fontFamily: FF.regular },
  paymentAckAmount: { color: '#fff', fontSize: FS.lg, fontFamily: FF.bold },
  paymentAckMode: { color: 'rgba(255,255,255,0.85)', fontSize: FS.sm, fontFamily: FF.medium },
  paymentAckSub: { fontSize: FS.xs, fontFamily: FF.regular, marginTop: 4 },
  confirmCashBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#10B981',
    borderRadius: 10,
    paddingVertical: 12,
    marginTop: 6,
  },
  confirmCashBtnText: { color: '#fff', fontFamily: FF.bold, fontSize: FS.sm },
  confirmedCashBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  confirmedCashText: { color: '#10B981', fontFamily: FF.semiBold, fontSize: FS.sm },

  // ─── Universal Rider OTP Styles ───
  otpVerifyContainer: { marginHorizontal: 16, marginTop: 12 },
  otpVerifyCard: {
    backgroundColor: '#1A1A2E',
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 107, 53, 0.4)',
    padding: 16,
    gap: 12,
  },
  otpVerifyCardVerified: {
    borderColor: '#10B981',
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
  },
  otpVerifyHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  otpVerifyIconBadge: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 107, 53, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpVerifyIconBadgeVerified: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
  },
  otpVerifyTitle: { fontFamily: FF.bold, fontSize: FS.base, color: '#fff' },
  otpVerifySubtitle: { fontFamily: FF.regular, fontSize: FS.xs, color: 'rgba(255, 255, 255, 0.7)', marginTop: 2 },
  otpVerifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  otpVerifiedBadgeText: { fontFamily: FF.bold, fontSize: FS.xs, color: '#10B981' },
  openOtpModalBtn: { borderRadius: 12, overflow: 'hidden' },
  openOtpModalGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  openOtpModalBtnText: { fontFamily: FF.bold, fontSize: FS.sm, color: '#fff' },

  // ─── Modal Styles ───
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  otpModalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#1E1E38',
    borderRadius: 24,
    padding: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
  },
  otpModalHeader: { alignItems: 'center', marginBottom: 16 },
  otpModalIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 107, 53, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  otpModalTitle: { fontFamily: FF.bold, fontSize: FS.lg, color: '#fff', textAlign: 'center' },
  otpModalMetaCard: {
    width: '100%',
    backgroundColor: '#0F0F23',
    borderRadius: 12,
    padding: 12,
    marginTop: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    gap: 6,
  },
  otpModalMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  otpModalMetaLabel: {
    fontFamily: FF.medium,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.6)',
  },
  otpModalMetaVal: {
    fontFamily: FF.bold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  otpModalSubtitle: {
    fontFamily: FF.regular,
    fontSize: FS.xs,
    color: 'rgba(255, 255, 255, 0.7)',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 8,
    lineHeight: 18,
  },
  otpModalErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginBottom: 12,
    width: '100%',
  },
  otpModalErrorText: { fontFamily: FF.medium, fontSize: FS.xs, color: '#DC2626', flex: 1 },
  otpInputWrap: {
    width: '100%',
    marginVertical: 12,
    alignItems: 'center',
  },
  otpTextInput: {
    width: 180,
    height: 60,
    backgroundColor: '#0F0F23',
    borderRadius: 14,
    borderWidth: 2,
    borderColor: Colors.primary,
    color: '#fff',
    fontFamily: FF.bold,
    fontSize: 30,
    letterSpacing: 10,
    textAlign: 'center',
  },
  otpAttemptsCounter: {
    fontFamily: FF.regular,
    fontSize: FS.xs,
    color: 'rgba(255, 255, 255, 0.5)',
    marginBottom: 16,
  },
  otpModalActions: { width: '100%', gap: 10 },
  verifyOtpSubmitBtn: { borderRadius: 14, overflow: 'hidden' },
  verifyOtpSubmitGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  verifyOtpSubmitText: { fontFamily: FF.bold, fontSize: FS.base, color: '#fff' },
  refusedOtpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(239, 68, 68, 0.4)',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
  },
  refusedOtpBtnText: {
    fontFamily: FF.semiBold,
    fontSize: FS.sm,
    color: '#EF4444',
  },
  cancelOtpBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
  },
  cancelOtpBtnText: { fontFamily: FF.medium, fontSize: FS.sm, color: 'rgba(255, 255, 255, 0.6)' },
  reportProblemBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  reportProblemText: { fontFamily: FF.regular, fontSize: 11, color: '#94A3B8' },

  // Driver Live Waiting Banner
  driverWaitingBanner: {
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 14,
    marginHorizontal: 16,
    marginBottom: 12,
    borderWidth: 1.5,
  },
  driverWaitingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  waitingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  driverWaitingBadge: {
    fontFamily: FF.bold,
    fontSize: 11,
    letterSpacing: 0.5,
  },
  driverWaitingTimer: {
    fontFamily: FF.bold,
    fontSize: 15,
  },
  driverWaitingSubtext: {
    fontFamily: FF.regular,
    fontSize: 11,
    color: '#94A3B8',
    lineHeight: 15,
  },
});

