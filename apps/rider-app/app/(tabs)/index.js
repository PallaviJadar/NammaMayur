import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Animated, Switch, Platform,
  Modal, TextInput, ActivityIndicator
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router, useFocusEffect } from 'expo-router';
import Haptics from '../../utils/haptics.js';
import SoundManager from '../../utils/SoundManager.js';
import {
  listenToRiderAssignedOrders, updateOrderStatus, completeOrderDelivery, verifyHandoverOtp, ORDER_STATUS,
  isOrderActiveForRider, resolveOrderServiceType, SERVICE_TYPE, OrderAlertPopup
} from '@fooddelivery/shared';
import { Toast } from '../../components/ui/Toast';
import {
  updateDriverStatus, DRIVER_STATUS, startRiderLocationWatcher, stopRiderLocationWatcher, markRiderOffline
} from '@fooddelivery/shared/services/riderService';
import { auth, db } from '@fooddelivery/shared/firebaseConfig';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  openGoogleMapsNavigation,
  resolveNavigationDestination,
} from '@fooddelivery/shared/services/geocodingService';
import { formatFullDeliveryAddress } from '@fooddelivery/shared/services/addressService';
import { getServiceAwareMeta } from '@fooddelivery/shared/services/dispatchResolver';
import { useRiderNotifications } from '../../context/NotificationContext';
import { subscribePendingOrder, clearPendingOrderId } from '../../utils/navigationStore';

const Colors = { primary: '#FF6B35', primaryDark: '#E64A19', success: '#10B981', error: '#EF4444', warning: '#F59E0B' };
const FF = { regular: 'Poppins_400Regular', medium: 'Poppins_500Medium', semiBold: 'Poppins_600SemiBold', bold: 'Poppins_700Bold', extraBold: 'Poppins_800ExtraBold' };

function safeAddressString(addr, fallback = '') {
  if (!addr) return fallback;
  if (typeof addr === 'string') return addr.trim();
  if (typeof addr === 'object') {
    return (
      addr.fullAddress ||
      addr.formattedAddress ||
      addr.address ||
      addr.streetAddress ||
      addr.street ||
      addr.name ||
      fallback ||
      ''
    ).toString().trim();
  }
  return String(addr).trim();
}

function getStatusColor(status) {
  switch (status) {
    case ORDER_STATUS.RIDER_ASSIGNED:
    case 'driver_assigned': return '#3B82F6';
    case ORDER_STATUS.RIDER_ACCEPTED:
    case 'driver_accepted':
    case 'driver_arriving': return '#06B6D4';
    case 'arrived': return '#F59E0B';
    case ORDER_STATUS.PICKED_UP:
    case 'ride_started':
    case 'in_progress': return '#F97316';
    case ORDER_STATUS.OUT_FOR_DELIVERY:
    case 'on_the_way': return Colors.primary;
    case ORDER_STATUS.DELIVERED:
    case 'ride_completed': return Colors.success;
    default: return '#9CA3AF';
  }
}

function formatStatus(status) {
  switch (status) {
    case ORDER_STATUS.RIDER_ASSIGNED:
    case 'driver_assigned': return 'Assigned';
    case ORDER_STATUS.RIDER_ACCEPTED:
    case 'driver_accepted': return 'Accepted';
    case 'driver_arriving': return 'Driver Arriving';
    case 'arrived': return 'Driver Arrived';
    case ORDER_STATUS.PICKED_UP: return 'Picked Up';
    case 'ride_started':
    case 'in_progress': return 'Ride In Progress';
    case ORDER_STATUS.OUT_FOR_DELIVERY:
    case 'on_the_way': return 'Out for Delivery';
    case ORDER_STATUS.DELIVERED:
    case 'ride_completed': return 'Delivered';
    default: return status || 'Active';
  }
}

function getServiceLabel(serviceType, isRide) {
  if (isRide) return '🚕 Ride';
  switch (serviceType) {
    case SERVICE_TYPE.PICKUP_DROP: return '📦 Parcel';
    case SERVICE_TYPE.GROCERY_REQUEST: return '🛒 Grocery';
    case SERVICE_TYPE.SHOP_ORDER: return '🏬 Shop';
    case SERVICE_TYPE.MEAT_AND_EGGS: return '🥩 Chicken & Mutton';
    default: return '🍔 Food';
  }
}

export default function RiderHomeScreen() {
  const { unreadCount = 0 } = useRiderNotifications?.() || {};
  const [isOnline, setIsOnline] = useState(true);
  const [currentRider, setCurrentRider] = useState(null);
  const [assignedOrders, setAssignedOrders] = useState([]);
  const [incomingOrder, setIncomingOrder] = useState(null);
  const [codConfirmedMap, setCodConfirmedMap] = useState({});
  const [completingOrderMap, setCompletingOrderMap] = useState({});

  const isScreenFocusedRef = useRef(true);
  const handledOrderIdsRef = useRef(new Set());

  useFocusEffect(
    useCallback(() => {
      isScreenFocusedRef.current = true;
      return () => {
        isScreenFocusedRef.current = false;
        SoundManager.stopSound();
      };
    }, [])
  );

  // Home Screen OTP Verification Modal State
  const [activeOtpModalOrder, setActiveOtpModalOrder] = useState(null);
  const [enteredOtp, setEnteredOtp] = useState('');
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpError, setOtpError] = useState(null);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, async (user) => {
      if (user) {
        try {
          const riderSnap = await getDoc(doc(db, 'riders', user.uid));
          if (riderSnap.exists()) {
            setCurrentRider({ id: user.uid, ...riderSnap.data() });
          } else {
            setCurrentRider({ id: user.uid, name: user.displayName || 'Staff Rider' });
          }
        } catch (e) {
          setCurrentRider({ id: user.uid, name: 'Staff Rider' });
        }

        // Register Rider FCM Push Notification Token
        try {
          const { registerForPushNotifications } = require('@fooddelivery/shared');
          if (registerForPushNotifications) {
            registerForPushNotifications(user.uid, 'RIDER').catch((err) => {
              console.warn('[RiderHomeScreen] Push token registration warning:', err?.message);
            });
          }
        } catch (e) {}
      } else {
        setCurrentRider(null);
      }
    });

    const unsubPending = subscribePendingOrder((pendingId) => {
      if (pendingId) {
        clearPendingOrderId();
        router.push({
          pathname: '/active-delivery',
          params: { orderId: pendingId },
        });
      }
    });

    return () => {
      unsubAuth();
      unsubPending();
    };
  }, []);

  useEffect(() => {
    const activeRiderId = currentRider?.id || auth.currentUser?.uid;
    if (!activeRiderId) return;

    const unsubAssigned = listenToRiderAssignedOrders(activeRiderId, (orders) => {
      if (!isOnline) {
        setAssignedOrders([]);
        setIncomingOrder(null);
        SoundManager.stopSound();
        return;
      }

      const driverRole = (currentRider?.driverType || currentRider?.role || 'BOTH').toUpperCase();

      // Filter all active assigned deliveries & rides matching driver role
      const activeList = orders.filter(o => {
        if (!isOrderActiveForRider(o)) return false;
        const isRide = resolveOrderServiceType(o) === SERVICE_TYPE.RIDE_BOOKING;
        if (driverRole === 'FOOD' && isRide) return false;
        if (driverRole === 'TAXI' && !isRide) return false;
        return true;
      });

      setAssignedOrders(activeList);

      // Check for incoming order/ride waiting for driver acceptance
      const unacceptedOrder = activeList.find(o => 
        (o.status === ORDER_STATUS.RIDER_ASSIGNED || o.status === 'driver_assigned') &&
        !handledOrderIdsRef.current.has(o.id) &&
        !handledOrderIdsRef.current.has(o.orderId)
      );

      if (unacceptedOrder && isScreenFocusedRef.current) {
        setIncomingOrder(unacceptedOrder);
        SoundManager.playOrderAlert?.();
      } else {
        setIncomingOrder(null);
        SoundManager.stopSound();
      }
    });

    return () => {
      unsubAssigned();
      SoundManager.stopSound();
    };
  }, [isOnline, currentRider?.id]);

  // Keep live GPS active whenever rider is online and duty-ready
  useEffect(() => {
    const activeRiderId = currentRider?.id || auth.currentUser?.uid;
    if (activeRiderId && isOnline) {
      startRiderLocationWatcher({ riderId: activeRiderId });
    }
  }, [isOnline, currentRider?.id]);

  const toggleOnline = (val) => {
    SoundManager.unlockAudio?.();
    if (val) {
      SoundManager.testSound?.();
    }
    setIsOnline(val);
    const riderId = currentRider?.id || auth.currentUser?.uid;
    if (!riderId) return;

    updateDriverStatus(riderId, val ? DRIVER_STATUS.ONLINE : DRIVER_STATUS.OFFLINE);
    if (!val) {
      setAssignedOrders([]);
      setIncomingOrder(null);
      SoundManager.stopSound();
      stopRiderLocationWatcher(riderId);
      markRiderOffline(riderId);
    } else {
      startRiderLocationWatcher({ riderId });
    }
  };

  const handleAcceptDelivery = async (orderId) => {
    const riderId = currentRider?.id || auth.currentUser?.uid;
    if (!riderId) {
      Toast.error('Please log in first.');
      router.replace('/');
      return;
    }

    handledOrderIdsRef.current.add(orderId);
    setIncomingOrder(null);
    SoundManager.stopSound();

    const riderName = currentRider?.name || 'Staff Rider';
    const target = incomingOrder || assignedOrders.find(o => o.id === orderId);
    const isRide = target?.serviceType === 'RIDE_BOOKING' || (!!target?.pickupAddress && !!target?.dropAddress && !target?.restaurantName && !target?.items);

    try {
      if (isRide) {
        try {
          const { acceptDriverTaxiAssignment } = require('@fooddelivery/shared/services/taxiService');
          await acceptDriverTaxiAssignment(orderId, riderId, riderName);
        } catch (e) {
          const { updateTaxiRideStatus } = require('@fooddelivery/shared/services/taxiService');
          await updateTaxiRideStatus(orderId, 'driver_accepted', riderId, riderName);
        }
      }
      await updateOrderStatus(orderId, ORDER_STATUS.RIDER_ACCEPTED, riderId, riderName);

      Toast.success(isRide ? '🚖 Taxi Ride Accepted! Navigate to pickup point.' : 'Assignment Accepted! Navigate to pickup point.');
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      console.error(e);
      Toast.error('Failed to accept assignment');
    }
  };

  const handleRejectDelivery = async (orderId) => {
    const riderId = currentRider?.id || auth.currentUser?.uid;
    handledOrderIdsRef.current.add(orderId);
    setIncomingOrder(null);
    SoundManager.stopSound();

    if (!riderId) return;
    const riderName = currentRider?.name || currentRider?.fullName || 'Staff Rider';
    const target = incomingOrder || assignedOrders.find(o => o.id === orderId);
    const isRide = target?.serviceType === 'RIDE_BOOKING' || (!!target?.pickupAddress && !!target?.dropAddress && !target?.restaurantName && !target?.items);

    try {
      if (isRide) {
        try {
          const { rejectDriverTaxiAssignment } = require('@fooddelivery/shared/services/taxiService');
          await rejectDriverTaxiAssignment(orderId, riderId, riderName, 'Driver declined assignment');
        } catch (e) {}
      }
      Toast.info(isRide ? 'Taxi ride assignment declined. Returned to Admin Operations.' : 'Assignment declined.');
    } catch (e) {
      console.error(e);
    }
  };

  const handleUpdateOrderStatus = async (orderId, nextStatus) => {
    const riderId = currentRider?.id || auth.currentUser?.uid;
    if (!riderId) return;
    const riderName = currentRider?.name || currentRider?.fullName || 'Staff Rider';
    try {
      await updateOrderStatus(orderId, nextStatus, riderId, riderName);
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
      Toast.success(`Status updated to ${formatStatus(nextStatus)}`);
    } catch (e) {
      console.error(e);
      Toast.error(e?.message || 'Status update failed');
    }
  };

  const handleVerifyHomeOtp = async () => {
    if (!activeOtpModalOrder) return;
    if (!enteredOtp || enteredOtp.trim().length !== 4) {
      setOtpError('Please enter the 4-digit verification code.');
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Warning);
      return;
    }
    setIsVerifyingOtp(true);
    setOtpError(null);
    try {
      const cleanOrderId = typeof activeOtpModalOrder.id === 'string' ? decodeURIComponent(activeOtpModalOrder.id).trim() : activeOtpModalOrder.id;
      const riderUid = currentRider?.id || auth.currentUser?.uid;
      const riderDisplayName = currentRider?.name || currentRider?.fullName || 'Staff Rider';
      const resolved = resolveOrderServiceType(activeOtpModalOrder);
      const isRideOrder = resolved === SERVICE_TYPE.RIDE_BOOKING;

      const verifyRes = await verifyHandoverOtp({
        orderId: cleanOrderId,
        enteredOtp: enteredOtp.trim(),
        riderId: riderUid,
        riderName: riderDisplayName,
        riderRole: isRideOrder ? 'DRIVER' : 'RIDER',
        verificationType: isRideOrder ? 'TAXI_PASSENGER' : 'DELIVERY',
        expectedOtp: activeOtpModalOrder?.deliveryOtp || activeOtpModalOrder?.otp?.code || null,
      });

      // Update assigned orders state in place with verified OTP status
      setAssignedOrders(prev => prev.map(o => {
        if (o.id === activeOtpModalOrder.id || o.orderId === activeOtpModalOrder.id) {
          return {
            ...o,
            otpVerified: true,
            otp: {
              ...(o.otp || {}),
              status: 'VERIFIED',
              verifiedAt: verifyRes.verifiedAt,
              verifiedBy: riderUid,
              verifiedByName: riderDisplayName,
            },
            otpVerifiedAt: verifyRes.verifiedAt,
            ...(isRideOrder ? { status: 'ride_started', rideStartedAt: verifyRes.verifiedAt } : {}),
          };
        }
        return o;
      }));

      Toast.success(isRideOrder ? 'Passenger Verified! Ready to start ride.' : 'Customer Verified! Handover authorized.');
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
      setActiveOtpModalOrder(null);
      setEnteredOtp('');
    } catch (err) {
      setOtpError(err?.message || 'Invalid verification code');
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Error);
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const handleCompleteOrder = async (order) => {
    if (completingOrderMap[order.id]) return;
    setCompletingOrderMap(prev => ({ ...prev, [order.id]: true }));

    const riderId = currentRider?.id || auth.currentUser?.uid;
    const riderName = currentRider?.name || currentRider?.fullName || 'Staff Rider';
    const isCod = order.paymentMethod === 'COD' || order.paymentMethod === 'cod' || !order.paymentMethod;

    try {
      const res = await completeOrderDelivery(order.id, riderId, riderName, {
        paymentMethod: order.paymentMethod || 'COD',
        cashCollected: isCod ? true : false,
      });

      // Check if this was the last active order
      const remaining = assignedOrders.filter(o => o.id !== order.id && o.orderId !== order.id);
      if (remaining.length === 0) {
        stopRiderLocationWatcher(riderId);
      }

      setAssignedOrders(prev => prev.filter(o => o.id !== order.id && o.orderId !== order.id));
      setCodConfirmedMap(prev => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });

      Toast.success(`Order ${order.orderId || order.id} delivered! Earned ₹${res?.payout || 50}`);
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      console.error(e);
      if (e?.code === 'OTP_VERIFICATION_REQUIRED' || e?.message?.includes('Customer verification is required') || e?.message?.includes('Customer OTP verification required')) {
        Toast.error('Customer verification is required before completing this delivery.');
        setActiveOtpModalOrder(order);
        setEnteredOtp('');
        setOtpError(null);
      } else {
        Toast.error(e?.message || 'Failed to complete delivery');
      }
    } finally {
      setCompletingOrderMap(prev => {
        const next = { ...prev };
        delete next[order.id];
        return next;
      });
    }
  };

  const completedTodayCount = currentRider?.totalDeliveries || 14;

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: '#1A1A2E' }}>
        <View style={styles.header}>
          <View>
            <Text style={styles.headerGreeting}>Duty: {currentRider?.name || 'Suresh Kumar'}</Text>
            <Text style={[styles.headerTitle, { color: isOnline ? Colors.success : '#888' }]}>
              {isOnline ? '🟢 ONLINE & ON DUTY' : '🔴 OFFLINE'}
            </Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Light);
                router.push('/notifications');
              }}
              style={styles.notifBellBtn}
              id="rider-home-notif-bell-btn"
              accessibilityLabel="Rider Notifications"
            >
              <Ionicons name="notifications-outline" size={19} color="#fff" />
              {unreadCount > 0 && (
                <View style={styles.notifBellBadge}>
                  <Text style={styles.notifBellBadgeText}>
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </Text>
                </View>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => {
                SoundManager.testSound?.();
                Toast.success('🔊 Rider sound alert tested!');
              }}
              style={styles.soundTestBtn}
              id="rider-sound-test-btn"
            >
              <Ionicons name="volume-high" size={13} color="#10B981" />
              <Text style={styles.soundTestText}>Sound</Text>
            </TouchableOpacity>
            <Switch value={isOnline} onValueChange={toggleOnline} trackColor={{ false: '#444', true: Colors.success }} thumbColor="#fff" />
          </View>
        </View>
      </SafeAreaView>

      <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
        {/* Multi-Order Active Deliveries Section */}
        {assignedOrders.length > 0 ? (
          <View style={styles.multiOrdersSection}>
            <View style={styles.activeDeliveriesHeader}>
              <View style={styles.activeDeliveriesTitleRow}>
                <View style={styles.activeDeliveriesPulseDot} />
                <Text style={styles.activeDeliveriesTitle}>
                  ACTIVE DELIVERIES ({assignedOrders.length})
                </Text>
              </View>
              <Text style={styles.activeDeliveriesSub}>
                Manage each assigned order independently
              </Text>
            </View>

            {assignedOrders.map((order) => {
              const isCod = order.paymentMethod === 'COD' || order.paymentMethod === 'cod' || !order.paymentMethod;
              const isManualUpi = order.paymentMethod === 'MANUAL_UPI' || order.paymentMethod?.includes('UPI');
              const isUpiVerified = order.paymentStatus === 'verified' || order.paymentProofStatus === 'verified';
              const isUpiRejected = order.paymentStatus === 'rejected' || order.paymentProofStatus === 'rejected';
              const isCashCollected = order.cashCollected || order.paymentStatus === 'paid' || codConfirmedMap[order.id];
              const resolved = resolveOrderServiceType(order);
              const isRide = resolved === SERVICE_TYPE.RIDE_BOOKING;
              const isCustomerVerified = (order.otp?.status === 'VERIFIED' && !!order.otp?.verifiedAt) || 
                                         order.otpVerified === true ||
                                         (isRide && (order.status === 'ride_started' || order.status === 'in_progress' || !!order.rideStartedAt));
              const isCompleting = !!completingOrderMap[order.id];
              const statusColor = getStatusColor(order.status);
              const serviceBadge = getServiceLabel(resolved, isRide);
              const vehicleBadge = isRide ? (order.vehicleType === 'BIKE' ? '🛵 Bike' : order.vehicleType === 'CAR' ? '🚗 Cab' : '🛺 Auto') : null;
              const nav = resolveNavigationDestination(order);

              return (
                <View key={order.id} style={styles.compactCardWrap}>
                  <LinearGradient colors={['#1E293B', '#0F172A']} style={styles.compactCard}>
                    {/* Compact Header: Order ID + Service Badge + Vehicle Badge + Status Badge */}
                    <View style={styles.cardHeaderRow}>
                      <View style={styles.cardHeaderLeft}>
                        <Text style={styles.cardOrderIdText}>{order.orderId || order.id}</Text>
                        <View style={styles.serviceTypeBadge}>
                          <Text style={styles.serviceTypeBadgeText}>{serviceBadge}</Text>
                        </View>
                        {vehicleBadge && (
                          <View style={[styles.serviceTypeBadge, { backgroundColor: 'rgba(33,150,243,0.15)' }]}>
                            <Text style={[styles.serviceTypeBadgeText, { color: '#60A5FA' }]}>{vehicleBadge}</Text>
                          </View>
                        )}
                      </View>
                      <View style={[styles.cardStatusPill, { backgroundColor: statusColor + '20', borderColor: statusColor + '60' }]}>
                        <View style={[styles.cardStatusDot, { backgroundColor: statusColor }]} />
                        <Text style={[styles.cardStatusPillText, { color: statusColor }]}>
                          {formatStatus(order.status).toUpperCase()}
                        </Text>
                      </View>
                    </View>

                    {/* Compact Store / Merchant Name / Passenger */}
                    <Text style={styles.storeNameText} numberOfLines={1}>
                      {isRide
                        ? `🚕 Passenger: ${order.customerName || 'Passenger'}`
                        : safeAddressString(order.restaurantName || order.merchantName || order.storeName, 'Merchant Store')}
                    </Text>

                    {/* Customer + Destination Address (Compact) */}
                    {isRide ? (
                      <View style={styles.rideAddressBox}>
                        <View style={styles.rideAddressLine}>
                          <View style={[styles.rideDot, { backgroundColor: '#10B981' }]} />
                          <Text style={styles.addressText} numberOfLines={1}>
                            <Text style={styles.customerNameBold}>Pickup: </Text>
                            {safeAddressString(order.pickupAddress, 'Pickup Point')}
                          </Text>
                        </View>
                        <View style={styles.rideAddressLine}>
                          <View style={[styles.rideDot, { backgroundColor: '#EF4444' }]} />
                          <Text style={styles.addressText} numberOfLines={1}>
                            <Text style={styles.customerNameBold}>Drop: </Text>
                            {safeAddressString(order.dropAddress, 'Destination')}
                          </Text>
                        </View>
                      </View>
                    ) : (
                      <View style={styles.addressRow}>
                        <Ionicons name="location" size={13} color={Colors.primary} style={{ marginTop: 2 }} />
                        <Text style={styles.addressText} numberOfLines={3}>
                          <Text style={styles.customerNameBold}>{order.customerName ? `${order.customerName} ` : ''}</Text>
                          • {formatFullDeliveryAddress(order.deliveryAddressSnapshot || order.selectedAddress || order.deliveryAddress || order.dropAddress || order.pickupAddress)}
                        </Text>
                      </View>
                    )}

                    {/* Amount & Payment Status Row */}
                    <View style={styles.paymentRow}>
                      <Text style={styles.orderAmountText}>₹{order.totalAmount || order.amount || order.estimatedFare || 0}</Text>

                      {isCod && (
                        <View style={[styles.paymentStatusPill, isCashCollected ? styles.pillSuccess : styles.pillPending]}>
                          <Ionicons name={isCashCollected ? "checkmark-circle" : "cash-outline"} size={11} color={isCashCollected ? "#10B981" : "#F59E0B"} />
                          <Text style={[styles.paymentStatusText, { color: isCashCollected ? '#10B981' : '#F59E0B' }]}>
                            {isCashCollected ? '✓ Cash Collected' : '💵 Cash on Delivery'}
                          </Text>
                        </View>
                      )}

                      {isManualUpi && (
                        <View style={[styles.paymentStatusPill, isUpiVerified ? styles.pillSuccess : isUpiRejected ? styles.pillRejected : styles.pillPending]}>
                          <Ionicons name={isUpiVerified ? "checkmark-circle" : isUpiRejected ? "close-circle" : "time-outline"} size={11} color={isUpiVerified ? "#10B981" : isUpiRejected ? Colors.error : "#F59E0B"} />
                          <Text style={[styles.paymentStatusText, { color: isUpiVerified ? '#10B981' : isUpiRejected ? Colors.error : '#F59E0B' }]}>
                            {isUpiVerified ? '✓ Payment Verified' : isUpiRejected ? '❌ Payment Rejected' : '⏳ Verification Pending'}
                          </Text>
                        </View>
                      )}
                    </View>

                    {/* Compact Navigation Button */}
                    {!nav.isCompleted && (
                      <TouchableOpacity
                        onPress={async () => {
                          Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Medium);
                          const res = await openGoogleMapsNavigation({
                            destinationCoords: nav.destinationCoords,
                            destinationAddress: nav.destinationAddress,
                            label: nav.stageLabel,
                          });
                          if (res.success) {
                            Toast.success(`Opening Google Maps for ${order.orderId || order.id}`);
                          } else {
                            Toast.info(res.message || 'Opening navigation...');
                          }
                        }}
                        style={styles.navBtn}
                        activeOpacity={0.85}
                        id={`rider-navigate-btn-${order.id}`}
                      >
                        <LinearGradient
                          colors={isRide ? ['#2563EB', '#1D4ED8'] : ['#D97706', '#B45309']}
                          style={styles.navBtnGradient}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                        >
                          <Ionicons name="navigate" size={13} color="#fff" />
                          <Text style={styles.navBtnText} numberOfLines={1}>{nav.buttonLabel}</Text>
                          <Ionicons name="open-outline" size={12} color="rgba(255,255,255,0.7)" style={{ marginLeft: 'auto' }} />
                        </LinearGradient>
                      </TouchableOpacity>
                    )}

                    {/* Payment Alert Warning if Manual UPI is Rejected */}
                    {isManualUpi && isUpiRejected && (
                      <View style={styles.paymentRejectNotice}>
                        <Ionicons name="alert-circle" size={13} color={Colors.error} />
                        <Text style={styles.paymentRejectNoticeText}>
                          Payment Rejected. Delivery completion locked until new payment is verified.
                        </Text>
                      </View>
                    )}

                    {/* Action Area based on Lifecycle */}
                    <View style={styles.actionContainer}>
                      {/* 1. Assignment Acceptance */}
                      {(order.status === ORDER_STATUS.RIDER_ASSIGNED || order.status === 'driver_assigned') && (
                        <View style={styles.acceptDeclineRow}>
                          <TouchableOpacity
                            onPress={() => handleRejectDelivery(order.id)}
                            style={styles.declineBtn}
                            id={`rider-decline-order-${order.id}`}
                          >
                            <Text style={styles.declineBtnText}>Decline</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => handleAcceptDelivery(order.id)}
                            style={styles.acceptBtnWrapper}
                            id={`rider-accept-order-${order.id}`}
                          >
                            <LinearGradient colors={[Colors.success, '#059669']} style={styles.actionGradient}>
                              <Ionicons name="checkmark" size={14} color="#fff" />
                              <Text style={styles.actionBtnText}>{isRide ? 'Accept Ride' : 'Accept Assignment'}</Text>
                            </LinearGradient>
                          </TouchableOpacity>
                        </View>
                      )}

                      {/* 2. Pickup Confirmation */}
                      {(order.status === ORDER_STATUS.RIDER_ACCEPTED || order.status === 'driver_accepted') && (
                        <TouchableOpacity
                          onPress={() => handleUpdateOrderStatus(order.id, isRide ? 'arrived' : ORDER_STATUS.PICKED_UP)}
                          style={styles.fullWidthBtn}
                          id={`rider-picked-up-btn-${order.id}`}
                        >
                          <LinearGradient colors={isRide ? ['#0284C7', '#0369A1'] : ['#D97706', '#B45309']} style={styles.actionGradient}>
                            <Ionicons name={isRide ? "location" : "cube"} size={14} color="#fff" />
                            <Text style={styles.actionBtnText}>
                              {isRide ? "Arrived at Pickup ➔" : "Mark Picked Up at Merchant ➔"}
                            </Text>
                          </LinearGradient>
                        </TouchableOpacity>
                      )}

                      {/* 3. Driver Arrived (Taxi) */}
                      {order.status === 'arrived' && (
                        <View style={{ gap: 6 }}>
                          {!isCustomerVerified && (
                            <TouchableOpacity
                              onPress={() => {
                                setActiveOtpModalOrder(order);
                                setEnteredOtp('');
                                setOtpError(null);
                              }}
                              style={styles.verifyOtpBtn}
                              id={`rider-verify-otp-btn-${order.id}`}
                            >
                              <Ionicons name="keypad" size={14} color="#3B82F6" />
                              <Text style={styles.verifyOtpBtnText}>🔐 Verify Passenger OTP to Start</Text>
                            </TouchableOpacity>
                          )}
                          <TouchableOpacity
                            onPress={() => {
                              if (!isCustomerVerified) {
                                Toast.error('Please verify Passenger OTP first.');
                                setActiveOtpModalOrder(order);
                                return;
                              }
                              handleUpdateOrderStatus(order.id, 'ride_started');
                            }}
                            disabled={!isCustomerVerified}
                            style={[styles.fullWidthBtn, !isCustomerVerified && { opacity: 0.5 }]}
                            id={`rider-start-trip-btn-${order.id}`}
                          >
                            <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.actionGradient}>
                              <Ionicons name="speedometer" size={14} color="#fff" />
                              <Text style={styles.actionBtnText}>
                                {isCustomerVerified ? "Start Trip ➔ In Progress" : "Verify Passenger First"}
                              </Text>
                            </LinearGradient>
                          </TouchableOpacity>
                        </View>
                      )}

                      {/* 4. Picked Up (Food/Shop/Grocery) */}
                      {order.status === ORDER_STATUS.PICKED_UP && (
                        <TouchableOpacity
                          onPress={() => handleUpdateOrderStatus(order.id, ORDER_STATUS.OUT_FOR_DELIVERY)}
                          style={styles.fullWidthBtn}
                          id={`rider-out-for-delivery-btn-${order.id}`}
                        >
                          <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.actionGradient}>
                            <Ionicons name="navigate" size={14} color="#fff" />
                            <Text style={styles.actionBtnText}>Start Navigation ➔ Out for Delivery</Text>
                          </LinearGradient>
                        </TouchableOpacity>
                      )}

                      {/* 5. Out for Delivery / Ride in Progress (Customer Verification & Completion) */}
                      {(order.status === ORDER_STATUS.OUT_FOR_DELIVERY || order.status === 'on_the_way' || order.status === 'ride_started' || order.status === 'in_progress') && (
                        <View style={{ gap: 6 }}>
                          {/* COD Cash Confirm Row */}
                          {isCod && !isCashCollected && (
                            <TouchableOpacity
                              onPress={() => {
                                setCodConfirmedMap(prev => ({ ...prev, [order.id]: true }));
                                Toast.success(`Cash collection confirmed for ${order.displayId || order.id}!`);
                                Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
                              }}
                              style={styles.cashCollectBtn}
                              id={`rider-confirm-cash-btn-${order.id}`}
                            >
                              <Ionicons name="cash-outline" size={14} color="#10B981" />
                              <Text style={styles.cashCollectBtnText}>Confirm Cash Collected (₹{order.totalAmount || order.amount || 0})</Text>
                            </TouchableOpacity>
                          )}

                          {/* Customer OTP Verification Status & Trigger */}
                          {isCustomerVerified ? (
                            <View style={styles.customerVerifiedBadge}>
                              <Ionicons name="shield-checkmark" size={14} color="#10B981" />
                              <Text style={styles.customerVerifiedBadgeText}>✓ Customer Verified via OTP</Text>
                            </View>
                          ) : (
                            <TouchableOpacity
                              onPress={() => {
                                setActiveOtpModalOrder(order);
                                setEnteredOtp('');
                                setOtpError(null);
                              }}
                              style={styles.verifyOtpBtn}
                              id={`rider-verify-otp-btn-${order.id}`}
                            >
                              <Ionicons name="keypad" size={14} color="#3B82F6" />
                              <Text style={styles.verifyOtpBtnText}>
                                {isRide ? '🔐 Enter Passenger OTP (4-digit)' : '🔐 Enter Customer OTP (4-digit)'}
                              </Text>
                            </TouchableOpacity>
                          )}

                          {/* Final Complete Delivery Button */}
                          <TouchableOpacity
                            onPress={() => {
                              if (!isCustomerVerified) {
                                Toast.error(isRide ? 'Passenger boarding PIN verification is required before completing this ride.' : 'Customer verification is required before completing this delivery.');
                                setActiveOtpModalOrder(order);
                                setEnteredOtp('');
                                setOtpError(null);
                                return;
                              }
                              if (isCod && !isCashCollected) {
                                Toast.error('Please confirm Cash Collected first.');
                                return;
                              }
                              if (isManualUpi && !isUpiVerified) {
                                Toast.error(isUpiRejected ? 'Payment rejected. Awaiting new payment verification.' : 'Payment pending Admin verification.');
                                return;
                              }
                              handleCompleteOrder(order);
                            }}
                            disabled={!isCustomerVerified || (isCod && !isCashCollected) || (isManualUpi && !isUpiVerified) || isCompleting}
                            style={[
                              styles.fullWidthBtn,
                              (!isCustomerVerified || (isCod && !isCashCollected) || (isManualUpi && !isUpiVerified) || isCompleting) && { opacity: 0.5 }
                            ]}
                            id={`rider-complete-order-btn-${order.id}`}
                          >
                            <LinearGradient
                              colors={isCustomerVerified && (isCashCollected || isUpiVerified) ? [Colors.success, '#059669'] : ['#475569', '#334155']}
                              style={styles.actionGradient}
                            >
                              {isCompleting ? (
                                <>
                                  <ActivityIndicator size="small" color="#fff" />
                                  <Text style={styles.actionBtnText}>Completing Delivery...</Text>
                                </>
                              ) : (
                                <>
                                  <Ionicons name={isCustomerVerified ? "checkmark-done" : "lock-closed"} size={15} color="#fff" />
                                  <Text style={styles.actionBtnText}>
                                    {!isCustomerVerified
                                      ? (isRide ? 'Verify Passenger First' : 'Verify Customer First')
                                      : isCod && !isCashCollected
                                        ? 'Collect Cash to Complete'
                                        : isManualUpi && !isUpiVerified
                                          ? (isUpiRejected ? 'Payment Rejected' : 'Payment Verification Pending')
                                          : isRide ? 'Complete Ride & Collect Fare ✓' : 'Complete Delivery ✓'}
                                  </Text>
                                </>
                              )}
                            </LinearGradient>
                          </TouchableOpacity>
                        </View>
                      )}

                      {/* Open Full Screen Delivery Screen Link */}
                      <TouchableOpacity
                        onPress={() => router.push({
                          pathname: '/active-delivery',
                          params: { orderId: order.id, riderId: currentRider?.id || 'rider_001', riderName: currentRider?.name || 'Rider' }
                        })}
                        style={styles.openDetailLink}
                        id={`rider-open-delivery-${order.id}`}
                      >
                        <Text style={styles.openDetailLinkText}>
                          {isRide ? 'Open Full Passenger Ride Screen' : 'Open Full Delivery Screen'}
                        </Text>
                        <Ionicons name="chevron-forward" size={12} color="#93C5FD" />
                      </TouchableOpacity>
                    </View>
                  </LinearGradient>
                </View>
              );
            })}
          </View>
        ) : (
          <View style={styles.idleCard}>
            <Ionicons name="compass-outline" size={44} color={isOnline ? Colors.primary : '#666'} />
            <Text style={styles.idleTitle}>{isOnline ? 'Waiting for Admin Dispatch...' : 'You are currently Offline'}</Text>
            <Text style={styles.idleSub}>
              {isOnline
                ? 'When Admin assigns orders to you, they will appear here instantly. (Multi-order handling supported)'
                : 'Toggle switch above to go online.'}
            </Text>
          </View>
        )}

        {/* Stats Row */}
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{completedTodayCount}</Text>
            <Text style={styles.statLabel}>Completed</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statValue, { color: Colors.success }]}>₹1,480</Text>
            <Text style={styles.statLabel}>Today's Earnings</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>5.0 ★</Text>
            <Text style={styles.statLabel}>Rating</Text>
          </View>
        </View>
      </ScrollView>

      {/* Rider Home 4-Digit OTP Verification Modal */}
      <Modal
        visible={!!activeOtpModalOrder}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {
          setActiveOtpModalOrder(null);
          setEnteredOtp('');
          setOtpError(null);
        }}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.otpModalCard}>
            <View style={styles.otpModalHeader}>
              <View style={styles.otpModalIconWrap}>
                <Ionicons name="shield-checkmark" size={24} color={Colors.primary} />
              </View>
              <Text style={styles.otpModalTitle}>
                {activeOtpModalOrder?.serviceType === 'RIDE_BOOKING' ? 'Verify Passenger OTP' : 'Verify Customer OTP'}
              </Text>
            </View>

            {/* Order & Customer Metadata Info Box */}
            <View style={styles.otpModalMetaCard}>
              <View style={styles.otpModalMetaRow}>
                <Text style={styles.otpModalMetaLabel}>Order:</Text>
                <Text style={styles.otpModalMetaVal}>
                  {activeOtpModalOrder?.orderId || activeOtpModalOrder?.id || ''}
                </Text>
              </View>
              <View style={styles.otpModalMetaRow}>
                <Text style={styles.otpModalMetaLabel}>Customer:</Text>
                <Text style={styles.otpModalMetaVal}>
                  {activeOtpModalOrder?.customerName || 'Customer'}
                </Text>
              </View>
              <View style={styles.otpModalMetaRow}>
                <Text style={styles.otpModalMetaLabel}>Address:</Text>
                <Text style={[styles.otpModalMetaVal, { flex: 1, textAlign: 'right' }]} numberOfLines={1}>
                  {safeAddressString(activeOtpModalOrder?.deliveryAddress || activeOtpModalOrder?.dropAddress, 'Banhatti')}
                </Text>
              </View>
            </View>

            <Text style={styles.otpModalSubtitle}>
              Ask the customer for their 4-digit verification code to confirm handover.
            </Text>

            {otpError && (
              <View style={styles.otpModalErrorBox}>
                <Ionicons name="alert-circle" size={15} color="#EF4444" />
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

            <View style={styles.otpModalActions}>
              <TouchableOpacity
                onPress={handleVerifyHomeOtp}
                disabled={isVerifyingOtp || enteredOtp.length !== 4}
                style={[
                  styles.verifyOtpSubmitBtn,
                  (isVerifyingOtp || enteredOtp.length !== 4) && { opacity: 0.5 }
                ]}
                id="rider-home-verify-otp-submit-btn"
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
                      <Ionicons name="checkmark-done" size={16} color="#FFFFFF" />
                      <Text style={styles.verifyOtpSubmitText}>Verify Code</Text>
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => {
                  setActiveOtpModalOrder(null);
                  setEnteredOtp('');
                  setOtpError(null);
                }}
                style={styles.cancelOtpBtn}
              >
                <Text style={styles.cancelOtpBtnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Real-time Delivery / Taxi Request Popup for Newly Assigned Orders */}
      {incomingOrder && (
        <OrderAlertPopup
          order={incomingOrder}
          role="RIDER"
          onAccept={handleAcceptDelivery}
          onReject={handleRejectDelivery}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0F19' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 12 },
  headerGreeting: { fontSize: 11, color: '#94A3B8', fontFamily: FF.medium },
  headerTitle: { fontSize: 16, fontFamily: FF.bold },
  notifBellBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  notifBellBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    backgroundColor: '#EF4444',
    borderRadius: 9,
    minWidth: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: '#1A1A2E',
  },
  notifBellBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontFamily: FF.bold,
  },
  soundTestBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.15)', paddingHorizontal: 8, paddingVertical: 4,
    borderRadius: 20, borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  soundTestText: { color: '#10B981', fontFamily: FF.semiBold, fontSize: 10 },
  content: { flex: 1, paddingHorizontal: 14, paddingTop: 10 },
  idleCard: { backgroundColor: '#131B2E', borderRadius: 14, padding: 28, alignItems: 'center', marginBottom: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  idleTitle: { color: '#fff', fontFamily: FF.bold, fontSize: 15, marginTop: 10 },
  idleSub: { color: 'rgba(255,255,255,0.5)', fontFamily: FF.regular, fontSize: 11, textAlign: 'center', marginTop: 4 },
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 20 },
  statBox: { flex: 1, backgroundColor: '#131B2E', padding: 12, borderRadius: 10, alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
  statValue: { fontSize: 17, fontFamily: FF.bold, color: '#fff' },
  statLabel: { fontSize: 10, color: '#94A3B8', marginTop: 2, fontFamily: FF.medium },
  multiOrdersSection: { marginBottom: 16, gap: 10 },
  activeDeliveriesHeader: { marginBottom: 4 },
  activeDeliveriesTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  activeDeliveriesPulseDot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: '#22C55E' },
  activeDeliveriesTitle: { color: '#fff', fontFamily: FF.bold, fontSize: 13, letterSpacing: 0.5 },
  activeDeliveriesSub: { color: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: FF.regular, marginTop: 1 },

  // Compact Card Styles
  compactCardWrap: {
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    backgroundColor: '#131B2E',
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
  },
  compactCard: {
    padding: 12,
    gap: 7,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardOrderIdText: {
    color: '#FFFFFF',
    fontFamily: FF.bold,
    fontSize: 14,
  },
  serviceTypeBadge: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  serviceTypeBadgeText: {
    color: '#93C5FD',
    fontFamily: FF.medium,
    fontSize: 10,
  },
  cardStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
  },
  cardStatusDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  cardStatusPillText: {
    fontFamily: FF.bold,
    fontSize: 9,
    letterSpacing: 0.3,
  },
  storeNameText: {
    color: '#93C5FD',
    fontFamily: FF.semiBold,
    fontSize: 12,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 5,
    backgroundColor: 'rgba(0,0,0,0.2)',
    padding: 7,
    borderRadius: 6,
  },
  rideAddressBox: {
    backgroundColor: 'rgba(0,0,0,0.25)',
    padding: 7,
    borderRadius: 6,
    gap: 4,
  },
  rideAddressLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rideDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  customerNameBold: {
    color: '#FFFFFF',
    fontFamily: FF.bold,
  },
  addressText: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 11,
    fontFamily: FF.regular,
    flex: 1,
    lineHeight: 15,
  },
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 2,
  },
  orderAmountText: {
    color: '#10B981',
    fontSize: 15,
    fontFamily: FF.bold,
  },
  paymentStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 5,
  },
  paymentStatusText: {
    fontFamily: FF.semiBold,
    fontSize: 10,
  },
  pillSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  pillPending: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  pillRejected: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  navBtn: {
    borderRadius: 6,
    overflow: 'hidden',
  },
  navBtnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 10,
    gap: 6,
  },
  navBtnText: {
    color: '#FFFFFF',
    fontFamily: FF.bold,
    fontSize: 11,
  },
  paymentRejectNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    padding: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  paymentRejectNoticeText: {
    color: '#FCA5A5',
    fontSize: 10,
    fontFamily: FF.medium,
    flex: 1,
  },
  actionContainer: {
    gap: 6,
    marginTop: 2,
  },
  acceptDeclineRow: {
    flexDirection: 'row',
    gap: 8,
  },
  declineBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: Colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineBtnText: {
    color: Colors.error,
    fontFamily: FF.bold,
    fontSize: 11,
  },
  acceptBtnWrapper: {
    flex: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  fullWidthBtn: {
    borderRadius: 6,
    overflow: 'hidden',
  },
  actionGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontFamily: FF.bold,
    fontSize: 11,
  },
  cashCollectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.4)',
    borderRadius: 6,
    paddingVertical: 6,
  },
  cashCollectBtnText: {
    color: '#10B981',
    fontFamily: FF.bold,
    fontSize: 10,
  },
  customerVerifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    borderRadius: 6,
    paddingVertical: 5,
  },
  customerVerifiedBadgeText: {
    color: '#10B981',
    fontFamily: FF.bold,
    fontSize: 10,
  },
  verifyOtpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(59, 130, 246, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.4)',
    borderRadius: 6,
    paddingVertical: 7,
  },
  verifyOtpBtnText: {
    color: '#93C5FD',
    fontFamily: FF.bold,
    fontSize: 11,
  },
  openDetailLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 4,
  },
  openDetailLinkText: {
    color: '#93C5FD',
    fontFamily: FF.medium,
    fontSize: 10,
  },

  // Modal Styles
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
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    alignItems: 'center',
  },
  otpModalHeader: {
    alignItems: 'center',
    gap: 8,
    marginBottom: 12,
  },
  otpModalIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255, 107, 53, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpModalTitle: {
    color: '#FFFFFF',
    fontFamily: FF.bold,
    fontSize: 16,
  },
  otpModalMetaCard: {
    width: '100%',
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    borderRadius: 8,
    padding: 10,
    gap: 4,
    marginBottom: 10,
  },
  otpModalMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  otpModalMetaLabel: {
    color: '#94A3B8',
    fontFamily: FF.medium,
    fontSize: 11,
  },
  otpModalMetaVal: {
    color: '#FFFFFF',
    fontFamily: FF.semiBold,
    fontSize: 11,
  },
  otpModalSubtitle: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontFamily: FF.regular,
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 12,
  },
  otpModalErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
    marginBottom: 10,
    width: '100%',
  },
  otpModalErrorText: {
    color: '#FCA5A5',
    fontFamily: FF.medium,
    fontSize: 11,
    flex: 1,
  },
  otpInputWrap: {
    width: '100%',
    marginBottom: 14,
  },
  otpTextInput: {
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    color: '#FFFFFF',
    fontFamily: FF.bold,
    fontSize: 24,
    letterSpacing: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.primary,
  },
  otpModalActions: {
    width: '100%',
    gap: 8,
  },
  verifyOtpSubmitBtn: {
    borderRadius: 8,
    overflow: 'hidden',
    width: '100%',
  },
  verifyOtpSubmitGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
  },
  verifyOtpSubmitText: {
    color: '#FFFFFF',
    fontFamily: FF.bold,
    fontSize: 13,
  },
  cancelOtpBtn: {
    paddingVertical: 8,
    alignItems: 'center',
  },
  cancelOtpBtnText: {
    color: '#94A3B8',
    fontFamily: FF.medium,
    fontSize: 12,
  },
});
