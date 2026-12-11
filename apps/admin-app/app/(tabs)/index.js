import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Animated, Dimensions, TextInput, Platform, ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import { Toast } from '../../components/ui/Toast';
import {
  listenToActiveOrders, acceptOrderAndRequestPrep, rejectOrder, assignRiderToOrder, ORDER_STATUS,
  isOrderPendingAdminReview, resolveOrderServiceType, SERVICE_TYPE,
  getServiceAwareMeta, formatOrderTimestamp, detectLargeGroceryLoad, resolveOrderItemsSummary,
  resolveOrderTotalAmount, resolveOrderItemsText, safeAddressString
} from '@fooddelivery/shared';
import { assignDriverToTaxiRide } from '@fooddelivery/shared/services/taxiService';
import { getRestaurants } from '@fooddelivery/shared/services/restaurantService';
import { getAvailableRiders } from '@fooddelivery/shared/services/riderService';
import { auth, db } from '@fooddelivery/shared/firebaseConfig';
import { doc, getDoc } from 'firebase/firestore';
import { resolveUserRole, isSuperAdmin as checkIsSuperAdmin, ROLES } from '@fooddelivery/shared/services/rbacService';

const { width } = Dimensions.get('window');

const PRESET_CANCEL_REASONS = [
  'Item(s) Out of Stock',
  'Restaurant / Merchant Closed',
  'Delivery Area Outside Operational Radius',
  'Technical Issue / System Error',
  'Merchant Unavailable / Out of Stock',
  'High Volume Surge / No Drivers Available',
];

function StatCard({ stat, cardWidth }) {
  const scaleAnim = useRef(new Animated.Value(0.97)).current;
  useEffect(() => {
    Animated.timing(scaleAnim, {
      toValue: 1,
      duration: 200,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, []);

  return (
    <Animated.View style={{ transform: [{ scale: scaleAnim }], width: cardWidth }}>
      <View style={[styles.kpiCard, { borderTopColor: stat.accentColor || 'rgba(255,255,255,0.1)' }]}>
        <View style={styles.kpiHeader}>
          <View style={[styles.kpiIconWrap, { backgroundColor: stat.iconBg || 'rgba(255,255,255,0.06)' }]}>
            <Ionicons name={stat.icon} size={18} color={stat.accentColor || '#fff'} />
          </View>
          {stat.badge && (
            <View style={[styles.kpiBadgePill, { backgroundColor: stat.badgeBg || 'rgba(255,255,255,0.08)' }]}>
              <Text style={[styles.kpiBadgeText, { color: stat.badgeColor || '#CBD5E1' }]}>{stat.badge}</Text>
            </View>
          )}
        </View>
        <View style={styles.kpiBody}>
          <Text style={styles.kpiValue} numberOfLines={1}>{stat.value}</Text>
          <Text style={styles.kpiLabel} numberOfLines={1}>{stat.label}</Text>
          {stat.subtext && (
            <Text style={styles.kpiSubtext} numberOfLines={1}>{stat.subtext}</Text>
          )}
        </View>
      </View>
    </Animated.View>
  );
}

export default function AdminDashboard() {
  const [allOrders, setAllOrders] = useState([]);
  const [pendingOrders, setPendingOrders] = useState([]);
  const [merchantsCount, setMerchantsCount] = useState(0);
  const [activeRiders, setActiveRiders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState(null);
  const [userRole, setUserRole] = useState(ROLES.ADMIN);
  const [isSuper, setIsSuper] = useState(false);

  // Modals
  const [targetRiderOrderId, setTargetRiderOrderId] = useState(null);
  const [selectedRider, setSelectedRider] = useState(null);
  const [assigningRider, setAssigningRider] = useState(false);

  const [targetCancelOrderId, setTargetCancelOrderId] = useState(null);
  const [selectedCancelReason, setSelectedCancelReason] = useState(PRESET_CANCEL_REASONS[0]);
  const [customReasonText, setCustomReasonText] = useState('');
  const [cancellingOrder, setCancellingOrder] = useState(false);

  // Authoritative Role Inspection
  useEffect(() => {
    const fetchRole = async () => {
      const currentUser = auth.currentUser;
      if (!currentUser) return;
      try {
        let fullUser = { uid: currentUser.uid, email: currentUser.email };
        const snap = await getDoc(doc(db, 'admins', currentUser.uid));
        if (snap.exists()) {
          fullUser = { ...fullUser, ...snap.data() };
        }
        setUserRole(resolveUserRole(fullUser));
        setIsSuper(checkIsSuperAdmin(fullUser));
      } catch (e) {
        setUserRole(ROLES.ADMIN);
        setIsSuper(false);
      }
    };
    fetchRole();
  }, []);

  const loadData = () => {
    setErrorState(null);
    try {
      const unsubscribe = listenToActiveOrders((orders) => {
        setAllOrders(orders || []);
        const pending = (orders || []).filter(o => isOrderPendingAdminReview(o));
        setPendingOrders(pending);
        setLoading(false);
      });

      getRestaurants()
        .then(res => setMerchantsCount(res ? res.length : 0))
        .catch(() => setMerchantsCount(0));

      getAvailableRiders(0, 0)
        .then(riders => {
          setActiveRiders(riders || []);
          if (riders && riders.length > 0) setSelectedRider(riders[0]);
        })
        .catch(() => setActiveRiders([]));

      return unsubscribe;
    } catch (err) {
      console.error('[Admin Dashboard] Load error:', err);
      setErrorState(err.message || 'Failed to load dashboard data.');
      setLoading(false);
      return () => {};
    }
  };

  useEffect(() => {
    const unsub = loadData();
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, []);

  const todayOrders = useMemo(() => {
    return allOrders.filter(o => {
      if (!o.createdAt) return true;
      const orderDate = new Date(o.createdAt).toDateString();
      return orderDate === new Date().toDateString();
    });
  }, [allOrders]);

  const todayRevenue = useMemo(() => {
    return todayOrders
      .filter(o => o.status === ORDER_STATUS.DELIVERED || o.status === 'ride_completed' || o.status === 'completed')
      .reduce((sum, o) => sum + resolveOrderTotalAmount(o), 0);
  }, [todayOrders]);

  const activeDeliveriesCount = useMemo(() => {
    return allOrders.filter(o =>
      o.status === ORDER_STATUS.OUT_FOR_DELIVERY || o.status === 'out_for_delivery' ||
      o.status === 'on_trip' || o.status === 'driver_arrived'
    ).length;
  }, [allOrders]);

  const preparingCount = useMemo(() => {
    return allOrders.filter(o => o.status === ORDER_STATUS.PREPARING || o.status === 'preparing').length;
  }, [allOrders]);

  const unassignedCount = useMemo(() => {
    return allOrders.filter(o =>
      (o.status === ORDER_STATUS.READY_FOR_PICKUP || o.status === 'ready' || o.status === 'accepted') &&
      !o.riderId && !o.driverId
    ).length;
  }, [allOrders]);

  // Responsive Layout
  const isDesktop = width > 1024;
  const isTablet = width > 768 && width <= 1024;
  const cardWidth = isDesktop ? (width - 76) / 3 - 10 : isTablet ? (width - 56) / 2 - 8 : (width - 40) / 2 - 6;

  const stats = [
    {
      label: 'Orders Today',
      value: todayOrders.length.toString(),
      icon: 'receipt-outline',
      accentColor: '#FF6B35',
      iconBg: 'rgba(255,107,53,0.15)',
      badge: 'TODAY',
      badgeBg: 'rgba(255,107,53,0.12)',
      badgeColor: '#FF6B35',
      subtext: `${allOrders.length} total active in queue`,
    },
    {
      label: "Today's Settled Revenue",
      value: `₹${todayRevenue.toLocaleString('en-IN')}`,
      icon: 'cash-outline',
      accentColor: '#10B981',
      iconBg: 'rgba(16,185,129,0.15)',
      badge: 'SETTLED',
      badgeBg: 'rgba(16,185,129,0.12)',
      badgeColor: '#10B981',
      subtext: 'Delivered & fulfilled',
    },
    {
      label: 'Pending Review',
      value: pendingOrders.length.toString(),
      icon: 'time-outline',
      accentColor: pendingOrders.length > 0 ? '#EF4444' : '#64748B',
      iconBg: pendingOrders.length > 0 ? 'rgba(239,68,68,0.18)' : 'rgba(100,116,139,0.15)',
      badge: pendingOrders.length > 0 ? 'ACTION' : 'CLEAR',
      badgeBg: pendingOrders.length > 0 ? 'rgba(239,68,68,0.2)' : 'rgba(100,116,139,0.12)',
      badgeColor: pendingOrders.length > 0 ? '#EF4444' : '#94A3B8',
      subtext: pendingOrders.length > 0 ? 'Immediate action required' : 'Review queue is empty',
    },
    {
      label: 'Active Deliveries / Rides',
      value: activeDeliveriesCount.toString(),
      icon: 'navigate-outline',
      accentColor: '#F59E0B',
      iconBg: 'rgba(245,158,11,0.15)',
      badge: 'ON ROAD',
      badgeBg: 'rgba(245,158,11,0.12)',
      badgeColor: '#F59E0B',
      subtext: `${preparingCount} orders in prep`,
    },
    {
      label: 'Active Riders Online',
      value: activeRiders.length.toString(),
      icon: 'bicycle-outline',
      accentColor: '#8B5CF6',
      iconBg: 'rgba(139,92,246,0.15)',
      badge: 'FLEET',
      badgeBg: 'rgba(139,92,246,0.12)',
      badgeColor: '#A78BFA',
      subtext: `${unassignedCount} awaiting dispatch`,
    },
    {
      label: 'Active Merchants',
      value: merchantsCount.toString(),
      icon: 'storefront-outline',
      accentColor: '#38BDF8',
      iconBg: 'rgba(56,189,248,0.15)',
      badge: 'PARTNERS',
      badgeBg: 'rgba(56,189,248,0.12)',
      badgeColor: '#38BDF8',
      subtext: 'Restaurants & retail shops',
    },
  ];

  const handleAcceptOrder = async (order) => {
    const resolved = resolveOrderServiceType(order);
    if (resolved === SERVICE_TYPE.RIDE_BOOKING) {
      setTargetRiderOrderId(order.id);
      return;
    }
    try {
      await acceptOrderAndRequestPrep(order.id, 'admin_main');
      Toast.success('Order Accepted! Kitchen / shop notified for fulfillment.');
    } catch (e) {
      console.error(e);
      Toast.error('Failed to accept order: ' + e.message);
    }
  };

  const confirmRiderAssignment = async () => {
    if (!targetRiderOrderId || !selectedRider) return;
    setAssigningRider(true);
    const targetOrder = allOrders.find(o => o.id === targetRiderOrderId || o.orderId === targetRiderOrderId);
    const resolved = resolveOrderServiceType(targetOrder);
    try {
      if (resolved === SERVICE_TYPE.RIDE_BOOKING) {
        await assignDriverToTaxiRide(
          targetRiderOrderId,
          selectedRider.id,
          selectedRider.name,
          selectedRider.phone || '+91 98765 00000',
          selectedRider.vehicleNumber || 'KA-29-M-5055'
        );
        Toast.success(`Assigned driver ${selectedRider.name} to taxi ride!`);
      } else {
        await assignRiderToOrder(targetRiderOrderId, selectedRider.id, selectedRider.name);
        Toast.success(`Assigned to delivery staff ${selectedRider.name}!`);
      }
      setTargetRiderOrderId(null);
    } catch (e) {
      console.error(e);
      Toast.error('Failed to assign staff: ' + e.message);
    } finally {
      setAssigningRider(false);
    }
  };

  const confirmCancellation = async () => {
    if (!targetCancelOrderId) return;
    setCancellingOrder(true);
    const finalReason = customReasonText.trim() || selectedCancelReason;
    try {
      await rejectOrder(targetCancelOrderId, finalReason);
      Toast.success(`Request rejected: "${finalReason}"`);
      setTargetCancelOrderId(null);
      setCustomReasonText('');
    } catch (e) {
      console.error(e);
      Toast.error('Failed to reject order: ' + e.message);
    } finally {
      setCancellingOrder(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* 1. DASHBOARD HEADER */}
      <SafeAreaView edges={['top']} style={styles.safeHeader}>
        <View style={styles.header}>
          <View style={styles.headerTitleGroup}>
            <View style={styles.brandRow}>
              <Text style={styles.brandingText}>NAMMAMAYUR</Text>
              <View style={[styles.roleTag, isSuper ? styles.roleTagSuper : styles.roleTagNormal]}>
                <Ionicons
                  name={isSuper ? 'sparkles' : 'shield-checkmark'}
                  size={11}
                  color={isSuper ? '#F59E0B' : Colors.primary}
                />
                <Text style={[styles.roleTagText, isSuper ? styles.roleTagTextSuper : styles.roleTagTextNormal]}>
                  {isSuper ? 'SUPER ADMIN' : 'ADMIN'}
                </Text>
              </View>
            </View>
            <Text style={styles.headerTitle}>Operations Control Center</Text>
            <Text style={styles.headerSubtitle}>Realtime Multi-Service Grid • Live Telemetry</Text>
          </View>

          <TouchableOpacity
            onPress={() => router.push('/(tabs)/orders')}
            style={styles.liveIndicator}
            activeOpacity={0.8}
          >
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>Realtime Sync</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingTitle}>Connecting to Operations Engine...</Text>
          <Text style={styles.loadingSub}>Syncing live orders, drivers, and merchant telemetry</Text>
        </View>
      ) : errorState ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={44} color={Colors.error} />
          <Text style={styles.errorTitle}>Operations Sync Disrupted</Text>
          <Text style={styles.errorSub}>{errorState}</Text>
          <TouchableOpacity onPress={loadData} style={styles.retryBtn} activeOpacity={0.8}>
            <Ionicons name="refresh" size={15} color="#fff" />
            <Text style={styles.retryText}>Retry Connection</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView style={styles.content} showsVerticalScrollIndicator={false}>
          {/* 3. PRIORITY / ATTENTION SECTION */}
          {pendingOrders.length > 0 ? (
            <TouchableOpacity
              style={styles.attentionAlert}
              onPress={() => router.push('/(tabs)/orders')}
              activeOpacity={0.85}
            >
              <View style={styles.attentionIconWrap}>
                <Ionicons name="warning" size={20} color="#EF4444" />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={styles.attentionTitle}>
                    {pendingOrders.length} {pendingOrders.length === 1 ? 'Order Requires' : 'Orders Require'} Review
                  </Text>
                  <View style={styles.attentionBadge}>
                    <Text style={styles.attentionBadgeText}>HIGH PRIORITY</Text>
                  </View>
                </View>
                <Text style={styles.attentionDesc} numberOfLines={1}>
                  Incoming food, grocery, or taxi requests awaiting admin fulfillment approval.
                </Text>
              </View>
              <View style={styles.attentionCta}>
                <Text style={styles.attentionCtaText}>Review</Text>
                <Ionicons name="chevron-forward" size={14} color="#EF4444" />
              </View>
            </TouchableOpacity>
          ) : unassignedCount > 0 ? (
            <TouchableOpacity
              style={[styles.attentionAlert, styles.attentionAlertWarning]}
              onPress={() => router.push('/(tabs)/orders')}
              activeOpacity={0.85}
            >
              <View style={[styles.attentionIconWrap, { backgroundColor: 'rgba(245,158,11,0.18)' }]}>
                <Ionicons name="bicycle" size={18} color="#F59E0B" />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={[styles.attentionTitle, { color: '#F59E0B' }]}>
                    {unassignedCount} {unassignedCount === 1 ? 'Package Ready' : 'Packages Ready'} for Dispatch
                  </Text>
                  <View style={[styles.attentionBadge, { backgroundColor: 'rgba(245,158,11,0.2)' }]}>
                    <Text style={[styles.attentionBadgeText, { color: '#F59E0B' }]}>DISPATCH</Text>
                  </View>
                </View>
                <Text style={styles.attentionDesc} numberOfLines={1}>
                  Orders prepared and ready for rider assignment.
                </Text>
              </View>
              <View style={styles.attentionCta}>
                <Text style={[styles.attentionCtaText, { color: '#F59E0B' }]}>Assign</Text>
                <Ionicons name="chevron-forward" size={14} color="#F59E0B" />
              </View>
            </TouchableOpacity>
          ) : null}

          {/* 2. KPI METRICS GRID */}
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionHeaderTitle}>Live Performance Metrics</Text>
            <View style={styles.syncPulse}>
              <View style={styles.syncDot} />
              <Text style={styles.syncText}>Live onSnapshot</Text>
            </View>
          </View>

          <View style={styles.kpiGrid}>
            {stats.map((s, i) => (
              <StatCard key={i} stat={s} cardWidth={cardWidth} />
            ))}
          </View>

          {/* 4. QUICK ACTIONS GRID */}
          <View style={styles.quickLaunchContainer}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.sectionHeaderTitle}>Operations Dispatch Modules</Text>
              <Text style={styles.sectionHeaderCount}>4 Core Modules</Text>
            </View>
            <View style={styles.quickLaunchGrid}>
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/orders')}
                style={styles.quickLaunchBox}
                activeOpacity={0.8}
              >
                <View style={[styles.quickLaunchIconWrap, { backgroundColor: 'rgba(255,107,53,0.14)' }]}>
                  <Ionicons name="flash" size={18} color={Colors.primary} />
                </View>
                <Text style={styles.quickLaunchText}>Operations</Text>
                <Text style={styles.quickLaunchSub}>Live Queue</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/(tabs)/restaurants')}
                style={styles.quickLaunchBox}
                activeOpacity={0.8}
              >
                <View style={[styles.quickLaunchIconWrap, { backgroundColor: 'rgba(16,185,129,0.14)' }]}>
                  <Ionicons name="fast-food" size={18} color="#10B981" />
                </View>
                <Text style={styles.quickLaunchText}>Food Menu</Text>
                <Text style={styles.quickLaunchSub}>Dishes & Cats</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/(tabs)/merchants')}
                style={styles.quickLaunchBox}
                activeOpacity={0.8}
              >
                <View style={[styles.quickLaunchIconWrap, { backgroundColor: 'rgba(56,189,248,0.14)' }]}>
                  <Ionicons name="storefront" size={18} color="#38BDF8" />
                </View>
                <Text style={styles.quickLaunchText}>Merchants</Text>
                <Text style={styles.quickLaunchSub}>Shops & Cafes</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => router.push('/(tabs)/catalog')}
                style={styles.quickLaunchBox}
                activeOpacity={0.8}
              >
                <View style={[styles.quickLaunchIconWrap, { backgroundColor: 'rgba(245,158,11,0.14)' }]}>
                  <Ionicons name="cube" size={18} color="#F59E0B" />
                </View>
                <Text style={styles.quickLaunchText}>Catalog</Text>
                <Text style={styles.quickLaunchSub}>Stock & Prices</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* 5. PENDING REVIEW QUEUE */}
          <View style={styles.sectionHeaderRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={[styles.statusIndicatorDot, { backgroundColor: pendingOrders.length > 0 ? '#EF4444' : Colors.success }]} />
              <Text style={styles.sectionHeaderTitle}>
                Pending Operations Queue ({pendingOrders.length})
              </Text>
            </View>
            {pendingOrders.length > 0 && (
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/orders')}
                style={styles.viewAllBtn}
                activeOpacity={0.8}
              >
                <Text style={styles.viewAllBtnText}>Manage All in Orders →</Text>
              </TouchableOpacity>
            )}
          </View>

          {pendingOrders.length === 0 ? (
            /* 7. EMPTY STATE */
            <View style={styles.emptyState}>
              <View style={styles.emptyIconWrap}>
                <Ionicons name="checkmark-done" size={26} color={Colors.success} />
              </View>
              <Text style={styles.emptyTitle}>All Operations Clear</Text>
              <Text style={styles.emptyText}>
                No requests currently require admin approval. All incoming orders and ride requests are in fulfillment.
              </Text>
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/orders')}
                style={styles.emptyActionBtn}
                activeOpacity={0.8}
              >
                <Text style={styles.emptyActionBtnText}>View All Active Operations</Text>
              </TouchableOpacity>
            </View>
          ) : (
            pendingOrders.map((order) => {
              const meta = getServiceAwareMeta(order);
              const isRide = meta.isRide;
              const largeGrocery = detectLargeGroceryLoad(order);
              const timeStr = formatOrderTimestamp(order.createdAt);
              const reqVehicle = (order.vehicleType || (isRide ? 'AUTO' : 'BIKE')).toUpperCase();
              const vehicleEmoji = reqVehicle === 'CAR' ? '🚗' : reqVehicle === 'AUTO' ? '🛺' : '🛵';
              const fareOrAmount = resolveOrderTotalAmount(order);
              const rawPayment = (order.paymentMethod || 'COD').toUpperCase();
              const isManualUpi = rawPayment.includes('UPI');
              const isPaymentPending = isManualUpi && (order.paymentStatus === 'pending_verification' || order.paymentProofStatus === 'submitted');
              const isPaymentVerified = isManualUpi && order.paymentStatus === 'verified';
              const paymentDisplay = isPaymentPending
                ? '⏳ Manual UPI (Verify)'
                : isPaymentVerified
                ? '✓ UPI Verified'
                : rawPayment.includes('COD') || rawPayment.includes('CASH')
                ? (isRide ? '💵 Cash on Drop' : '💵 Cash on Delivery')
                : '💳 UPI Paid';

              return (
                <View key={order.id} style={styles.orderCard}>
                  {/* Card Header */}
                  <View style={styles.orderCardHeader}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={[styles.orderTag, { backgroundColor: meta.badgeBg }]}>
                        <Text style={[styles.orderTagText, { color: meta.badgeText }]}>
                          {meta.serviceBadge}
                        </Text>
                      </View>
                      <Text style={[styles.orderIdText, { color: meta.accentColor }]}>
                        #{order.orderId || order.id?.slice(-6) || order.id}
                      </Text>
                    </View>
                    <View style={styles.timeBadge}>
                      <Ionicons name="time-outline" size={11} color="rgba(255,255,255,0.45)" />
                      <Text style={styles.orderTimeText}>{timeStr}</Text>
                    </View>
                  </View>

                  {/* Customer Identity Row */}
                  <View style={styles.customerRow}>
                    <Ionicons name="person-outline" size={13} color="rgba(255,255,255,0.6)" />
                    <Text style={styles.customerInfoText}>
                      {order.customerName || order.customer || 'Customer'}
                    </Text>
                    {order.customerPhone && (
                      <Text style={styles.customerPhoneText}>• 📞 {order.customerPhone}</Text>
                    )}
                  </View>

                  {/* Large Grocery Warning */}
                  {largeGrocery.isLargeLoad && (
                    <View style={styles.groceryAlertBox}>
                      <Ionicons name="warning-outline" size={13} color="#F59E0B" />
                      <Text style={styles.groceryAlertText}>
                        LARGE LOAD: {largeGrocery.reason} • Recommended: {largeGrocery.recommendedVehicleDisplay}
                      </Text>
                    </View>
                  )}

                  {/* Items or Route Details */}
                  {isRide ? (
                    <View style={styles.rideDetailsBox}>
                      <Text style={styles.rideVehicleText}>
                        {vehicleEmoji} Requested: {reqVehicle}
                      </Text>
                      <Text style={styles.routeText} numberOfLines={1}>
                        🟢 Pickup: {safeAddressString(order.pickupAddress, 'Pickup Point')}
                      </Text>
                      <Text style={styles.routeText} numberOfLines={1}>
                        🔴 Drop: {safeAddressString(order.dropAddress, 'Destination Drop')}
                      </Text>
                    </View>
                  ) : (
                    <View style={styles.itemsBox}>
                      <Text style={styles.itemSummaryText} numberOfLines={2}>
                        📦 {resolveOrderItemsText(order)}
                      </Text>
                    </View>
                  )}

                  {/* Payment & Amount Row */}
                  <View style={styles.paymentRow}>
                    <View style={[
                      styles.paymentMethodPill,
                      isPaymentPending && { backgroundColor: 'rgba(245,158,11,0.18)', borderColor: '#F59E0B' },
                      isPaymentVerified && { backgroundColor: 'rgba(16,185,129,0.18)', borderColor: '#10B981' },
                    ]}>
                      <Text style={[
                        styles.paymentMethodText,
                        isPaymentPending && { color: '#F59E0B' },
                        isPaymentVerified && { color: '#10B981' },
                      ]}>{paymentDisplay}</Text>
                    </View>
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.amountLabel}>Total Value</Text>
                      <Text style={styles.amountValue}>₹{fareOrAmount}</Text>
                    </View>
                  </View>

                  {/* Manual UPI Notice Banner */}
                  {isPaymentPending && (
                    <TouchableOpacity
                      onPress={() => router.push('/(tabs)/orders')}
                      style={styles.upiPendingAlertBanner}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="alert-circle" size={13} color="#F59E0B" />
                      <Text style={styles.upiPendingAlertText}>
                        Payment Proof Attached • Tap to Review & Verify in Orders →
                      </Text>
                    </TouchableOpacity>
                  )}

                  {/* Action Buttons Row */}
                  <View style={styles.orderActionsRow}>
                    <TouchableOpacity
                      onPress={() => setTargetCancelOrderId(order.id)}
                      style={styles.rejectBtn}
                      activeOpacity={0.8}
                    >
                      <Ionicons name="close" size={13} color={Colors.error} />
                      <Text style={styles.rejectBtnText}>Reject</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => handleAcceptOrder(order)}
                      style={styles.acceptBtn}
                      activeOpacity={0.8}
                    >
                      <LinearGradient
                        colors={[Colors.primary, Colors.primaryDark]}
                        style={styles.acceptGradient}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                      >
                        <Ionicons name="checkmark" size={13} color="#fff" />
                        <Text style={styles.acceptBtnText}>
                          {isRide ? 'Assign Driver' : 'Accept & Prep'}
                        </Text>
                      </LinearGradient>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })
          )}

          <View style={{ height: 100 }} />
        </ScrollView>
      )}

      {/* Driver/Rider Selection Modal */}
      {!!targetRiderOrderId && (
        <View style={styles.webModalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={styles.modalHeaderIcon}>
                <Ionicons name="bicycle" size={18} color={Colors.primary} />
              </View>
              <Text style={styles.modalTitle}>Assign Dispatch Staff</Text>
            </View>
            <Text style={styles.modalSubText}>
              Select an available staff member to assign to this request:
            </Text>

            {activeRiders.length === 0 ? (
              <View style={styles.noStaffBox}>
                <Text style={styles.noStaffText}>No active staff members currently online in Firebase.</Text>
              </View>
            ) : (
              <ScrollView style={{ maxHeight: 200 }} showsVerticalScrollIndicator={false}>
                {activeRiders.map((r) => (
                  <TouchableOpacity
                    key={r.id}
                    onPress={() => setSelectedRider(r)}
                    style={[styles.riderOption, selectedRider?.id === r.id && styles.riderOptionActive]}
                    activeOpacity={0.8}
                  >
                    <Ionicons
                      name="person-circle"
                      size={18}
                      color={selectedRider?.id === r.id ? '#10B981' : 'rgba(255,255,255,0.6)'}
                    />
                    <Text style={styles.riderOptionName}>
                      {r.name} • {r.vehicle || 'Bike'} ({r.status || 'online'})
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setTargetRiderOrderId(null)}
                style={styles.cancelModalBtn}
                activeOpacity={0.8}
              >
                <Text style={styles.cancelModalText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={confirmRiderAssignment}
                disabled={assigningRider || activeRiders.length === 0}
                style={[styles.confirmModalBtn, activeRiders.length === 0 && { opacity: 0.5 }]}
                activeOpacity={0.8}
              >
                {assigningRider ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.confirmModalText}>Confirm Assignment</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* Rejection Modal */}
      {!!targetCancelOrderId && (
        <View style={styles.webModalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={[styles.modalHeaderIcon, { backgroundColor: 'rgba(239,68,68,0.18)' }]}>
                <Ionicons name="close-circle" size={18} color={Colors.error} />
              </View>
              <Text style={[styles.modalTitle, { color: Colors.error }]}>Reject Operations Request</Text>
            </View>
            <Text style={styles.modalSubText}>
              Select reason to provide authoritative notification to customer:
            </Text>

            {PRESET_CANCEL_REASONS.map(r => (
              <TouchableOpacity
                key={r}
                onPress={() => setSelectedCancelReason(r)}
                style={[styles.reasonOption, selectedCancelReason === r && styles.reasonOptionActive]}
                activeOpacity={0.8}
              >
                <Ionicons
                  name={selectedCancelReason === r ? 'radio-button-on' : 'radio-button-off'}
                  size={13}
                  color={selectedCancelReason === r ? '#EF4444' : 'rgba(255,255,255,0.4)'}
                />
                <Text style={[styles.reasonText, selectedCancelReason === r && styles.reasonTextActive]}>
                  {r}
                </Text>
              </TouchableOpacity>
            ))}

            <TextInput
              style={styles.customReasonInput}
              placeholder="Or enter custom reason for customer notification..."
              placeholderTextColor="rgba(255,255,255,0.35)"
              value={customReasonText}
              onChangeText={setCustomReasonText}
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setTargetCancelOrderId(null)}
                style={styles.cancelModalBtn}
                activeOpacity={0.8}
              >
                <Text style={styles.cancelModalText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={confirmCancellation}
                disabled={cancellingOrder}
                style={styles.cancelConfirmBtn}
                activeOpacity={0.8}
              >
                {cancellingOrder ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.cancelConfirmText}>Confirm Rejection</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0B18' },
  safeHeader: { backgroundColor: '#101124' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  headerTitleGroup: { flex: 1 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  brandingText: {
    color: 'rgba(255,255,255,0.55)',
    fontFamily: FontFamily.bold,
    fontSize: 10,
    letterSpacing: 1.1,
  },
  roleTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  roleTagNormal: {
    backgroundColor: 'rgba(255,107,53,0.1)',
    borderColor: 'rgba(255,107,53,0.25)',
  },
  roleTagSuper: {
    backgroundColor: 'rgba(245,158,11,0.12)',
    borderColor: 'rgba(245,158,11,0.3)',
  },
  roleTagText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    letterSpacing: 0.4,
  },
  roleTagTextNormal: { color: Colors.primary },
  roleTagTextSuper: { color: '#F59E0B' },

  headerTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 16,
    color: '#fff',
    letterSpacing: -0.2,
  },
  headerSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255,255,255,0.4)',
    marginTop: 1,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16,185,129,0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.25)',
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  liveText: {
    color: '#10B981',
    fontFamily: FontFamily.bold,
    fontSize: 10,
  },
  content: { flex: 1, padding: Spacing.base },

  /* Needs Attention */
  attentionAlert: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(239,68,68,0.08)',
    borderRadius: BorderRadius.md,
    padding: 10,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.25)',
  },
  attentionAlertWarning: {
    backgroundColor: 'rgba(245,158,11,0.08)',
    borderColor: 'rgba(245,158,11,0.25)',
  },
  attentionIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(239,68,68,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  attentionTitle: {
    color: '#EF4444',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
  },
  attentionBadge: {
    backgroundColor: 'rgba(239,68,68,0.2)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
  },
  attentionBadgeText: {
    color: '#EF4444',
    fontFamily: FontFamily.bold,
    fontSize: 8,
  },
  attentionDesc: {
    color: 'rgba(255,255,255,0.6)',
    fontFamily: FontFamily.regular,
    fontSize: 10,
  },
  attentionCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  attentionCtaText: {
    color: '#EF4444',
    fontFamily: FontFamily.bold,
    fontSize: 11,
  },

  /* Section Headers */
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
    marginTop: 2,
  },
  sectionHeaderTitle: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 13,
    letterSpacing: -0.2,
  },
  sectionHeaderCount: {
    color: 'rgba(255,255,255,0.35)',
    fontFamily: FontFamily.medium,
    fontSize: 10,
  },
  syncPulse: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  syncDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#10B981' },
  syncText: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 9 },
  statusIndicatorDot: { width: 6, height: 6, borderRadius: 3 },

  /* KPI Grid */
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  kpiCard: {
    backgroundColor: '#121324',
    borderRadius: BorderRadius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    borderTopWidth: 2,
    justifyContent: 'space-between',
    minHeight: 95,
  },
  kpiHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  kpiIconWrap: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiBadgePill: {
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 3,
  },
  kpiBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 8,
  },
  kpiBody: { marginTop: 4 },
  kpiValue: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 17,
    letterSpacing: -0.4,
  },
  kpiLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontFamily: FontFamily.medium,
    fontSize: 10,
    marginTop: 1,
  },
  kpiSubtext: {
    color: 'rgba(255,255,255,0.4)',
    fontFamily: FontFamily.regular,
    fontSize: 8.5,
    marginTop: 1,
  },

  /* Quick Launcher */
  quickLaunchContainer: {
    backgroundColor: '#121324',
    borderRadius: BorderRadius.lg,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  quickLaunchGrid: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 4,
  },
  quickLaunchBox: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: BorderRadius.sm,
    padding: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.04)',
  },
  quickLaunchIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 3,
  },
  quickLaunchText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10 },
  quickLaunchSub: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 8.5, marginTop: 1 },

  viewAllBtn: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    backgroundColor: 'rgba(255,107,53,0.1)',
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,107,53,0.2)',
  },
  viewAllBtnText: { color: Colors.primary, fontFamily: FontFamily.bold, fontSize: 9.5 },

  /* Empty State */
  emptyState: {
    backgroundColor: '#121324',
    borderRadius: BorderRadius.lg,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  emptyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(16,185,129,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 13 },
  emptyText: {
    color: 'rgba(255,255,255,0.45)',
    fontFamily: FontFamily.regular,
    fontSize: 10.5,
    marginTop: 4,
    textAlign: 'center',
    lineHeight: 15,
    maxWidth: 340,
  },
  emptyActionBtn: {
    marginTop: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  emptyActionBtnText: {
    color: '#fff',
    fontFamily: FontFamily.semiBold,
    fontSize: 10,
  },

  /* Order Cards */
  orderCard: {
    backgroundColor: '#121324',
    borderRadius: BorderRadius.md,
    padding: 11,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
  },
  orderCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  orderTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 3 },
  orderTagText: { fontSize: 9, fontWeight: '800' },
  orderIdText: { fontFamily: FontFamily.bold, fontSize: 11 },
  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255,255,255,0.04)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 3,
  },
  orderTimeText: { color: 'rgba(255,255,255,0.45)', fontFamily: FontFamily.medium, fontSize: 9.5 },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 5,
  },
  customerInfoText: {
    color: '#fff',
    fontFamily: FontFamily.semiBold,
    fontSize: 11,
  },
  customerPhoneText: {
    color: 'rgba(255,255,255,0.45)',
    fontFamily: FontFamily.regular,
    fontSize: 10,
  },
  groceryAlertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(245,158,11,0.08)',
    padding: 6,
    borderRadius: BorderRadius.xs,
    marginVertical: 3,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.2)',
  },
  groceryAlertText: { fontSize: 9.5, fontWeight: '800', color: '#F59E0B', flex: 1 },
  rideDetailsBox: {
    backgroundColor: 'rgba(56,189,248,0.05)',
    padding: 6,
    borderRadius: BorderRadius.xs,
    gap: 2,
    marginVertical: 3,
  },
  rideVehicleText: { fontSize: 10, color: '#93C5FD', fontWeight: '700' },
  routeText: { fontSize: 10, color: '#CBD5E1' },
  itemsBox: {
    backgroundColor: 'rgba(255,255,255,0.02)',
    padding: 6,
    borderRadius: BorderRadius.xs,
    marginVertical: 3,
  },
  itemSummaryText: { color: 'rgba(255,255,255,0.65)', fontFamily: FontFamily.regular, fontSize: 10 },
  paymentRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginVertical: 5,
    paddingTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.04)',
  },
  paymentMethodPill: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 3,
  },
  paymentMethodText: { fontSize: 10, color: 'rgba(255,255,255,0.65)', fontFamily: FontFamily.medium },
  amountLabel: { fontSize: 8.5, color: 'rgba(255,255,255,0.35)', fontFamily: FontFamily.regular },
  amountValue: { color: Colors.success, fontFamily: FontFamily.bold, fontSize: 14 },
  upiPendingAlertBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245,158,11,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.3)',
    borderRadius: BorderRadius.xs,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginVertical: 4,
  },
  upiPendingAlertText: {
    color: '#F59E0B',
    fontFamily: FontFamily.medium,
    fontSize: 9.5,
    flex: 1,
  },
  orderActionsRow: {
    flexDirection: 'row',
    gap: 6,
    justifyContent: 'flex-end',
    marginTop: 5,
    flexWrap: 'wrap',
  },
  rejectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.5)',
    backgroundColor: 'rgba(239,68,68,0.06)',
  },
  rejectBtnText: { color: Colors.error, fontFamily: FontFamily.semiBold, fontSize: 10 },
  acceptBtn: {
    borderRadius: BorderRadius.xs,
    overflow: 'hidden',
  },
  acceptGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  acceptBtnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10 },

  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 80, gap: 6 },
  loadingTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 13, marginTop: 6 },
  loadingSub: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 10 },
  errorBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 6 },
  errorTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 14 },
  errorSub: { color: 'rgba(255,255,255,0.45)', fontFamily: FontFamily.regular, fontSize: 11, textAlign: 'center' },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: BorderRadius.sm,
    marginTop: 6,
  },
  retryText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10 },

  webModalOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    zIndex: 99999,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#121324',
    borderRadius: BorderRadius.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  modalHeaderIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255,107,53,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 14 },
  modalSubText: { color: 'rgba(255,255,255,0.55)', fontFamily: FontFamily.regular, fontSize: 10.5, marginBottom: 10 },
  noStaffBox: { padding: 12, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: BorderRadius.sm },
  noStaffText: { color: 'rgba(255,255,255,0.45)', fontSize: 10, textAlign: 'center' },
  riderOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    padding: 9,
    borderRadius: BorderRadius.sm,
    backgroundColor: 'rgba(255,255,255,0.03)',
    marginBottom: 5,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  riderOptionActive: {
    backgroundColor: 'rgba(16,185,129,0.12)',
    borderColor: '#10B981',
  },
  riderOptionName: { color: '#fff', fontFamily: FontFamily.medium, fontSize: 11 },
  reasonOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    padding: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.02)',
    marginBottom: 3,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  reasonOptionActive: { backgroundColor: 'rgba(239,68,68,0.1)', borderColor: '#EF4444' },
  reasonText: { color: 'rgba(255,255,255,0.65)', fontSize: 10.5 },
  reasonTextActive: { color: '#fff', fontWeight: 'bold' },
  customReasonInput: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: BorderRadius.sm,
    color: '#fff',
    padding: 8,
    fontFamily: FontFamily.regular,
    fontSize: 11,
    marginVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  modalActions: { flexDirection: 'row', gap: 8, justifyContent: 'flex-end', marginTop: 12 },
  cancelModalBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  cancelModalText: { color: '#fff', fontFamily: FontFamily.medium, fontSize: 10.5 },
  confirmModalBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmModalText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10.5 },
  cancelConfirmBtn: {
    backgroundColor: Colors.error,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelConfirmText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10.5 },
});
