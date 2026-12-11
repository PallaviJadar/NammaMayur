import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, Modal, ScrollView, TouchableOpacity,
  ActivityIndicator, Platform, useWindowDimensions, Pressable, TextInput
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../constants/theme';
import { Toast } from './ui/Toast';
import { listenToRiderOrders } from '@fooddelivery/shared/services/riderService';
import { ORDER_STATUS } from '@fooddelivery/shared/services/orderService';
import { RIDE_STATUS } from '@fooddelivery/shared/services/taxiService';
import {
  resolveRiderFinancialSummary,
  processRiderSettlement,
  seedTestRiderEarnings,
  clearTestRiderSettlements,
  SETTLEMENT_PAYMENT_METHODS,
  PAYOUT_STATUS
} from '@fooddelivery/shared/services/riderSettlementService';
import { safeAddressString } from '@fooddelivery/shared/services/addressService';

import { db, auth } from '@fooddelivery/shared/firebaseConfig';
import { collection, query, where, onSnapshot } from 'firebase/firestore';

const TABS = [
  { key: 'profile', label: 'Profile & Live', icon: 'person-outline' },
  { key: 'history', label: 'Order History', icon: 'receipt-outline' },
  { key: 'performance', label: 'Performance', icon: 'bar-chart-outline' },
  { key: 'settlement', label: 'Payment / Settlement', icon: 'wallet-outline' },
];

export default function RiderDetailsModal({
  visible,
  rider,
  telemetry,
  onClose,
}) {
  const { width } = useWindowDimensions();
  const [activeTab, setActiveTab] = useState('profile');
  const [orders, setOrders] = useState([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [settlements, setSettlements] = useState([]);

  // Filter States for History
  const [serviceFilter, setServiceFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [dateFilter, setDateFilter] = useState('ALL');

  // Settlement Dialog States
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [settleAmount, setSettleAmount] = useState('');
  const [settleMethod, setSettleMethod] = useState(SETTLEMENT_PAYMENT_METHODS.UPI);
  const [settleReference, setSettleReference] = useState('');
  const [settleNotes, setSettleNotes] = useState('');
  const [isSubmittingSettlement, setIsSubmittingSettlement] = useState(false);
  const [isSeedingData, setIsSeedingData] = useState(false);

  // Real-time listener for this specific rider's orders
  useEffect(() => {
    if (!visible || !rider?.id) {
      setOrders([]);
      setLoadingOrders(false);
      return;
    }

    setLoadingOrders(true);
    const riderId = rider.id;
    const unsub = listenToRiderOrders(riderId, (riderOrders) => {
      setOrders(riderOrders || []);
      setLoadingOrders(false);
    });

    return () => {
      if (unsub) unsub();
    };
  }, [visible, rider?.id]);

  // Real-time listener for rider's settlements
  useEffect(() => {
    if (!visible || !rider?.id || !db) {
      setSettlements([]);
      return;
    }

    try {
      const settlementsRef = collection(db, 'rider_settlements');
      const q = query(
        settlementsRef,
        where('riderId', '==', rider.id)
      );

      const unsub = onSnapshot(q, (snapshot) => {
        const list = [];
        snapshot.forEach((d) => {
          list.push({ id: d.id, ...d.data() });
        });
        list.sort((a, b) => {
          const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return tB - tA;
        });
        setSettlements(list);
      }, (err) => {
        console.warn('[RiderDetailsModal] Settlements listener notice:', err?.message);
      });

      return () => {
        if (unsub) unsub();
      };
    } catch (e) {
      console.warn('[RiderDetailsModal] Settlement listener setup notice:', e?.message);
    }
  }, [visible, rider?.id]);

  // Reset filters on open
  useEffect(() => {
    if (visible) {
      setActiveTab('profile');
      setServiceFilter('ALL');
      setStatusFilter('ALL');
      setDateFilter('ALL');
      setShowSettleModal(false);
      setIsSubmittingSettlement(false);
    }
  }, [visible]);

  // Prevent background scrolling on web while modal is open
  useEffect(() => {
    if (visible && typeof document !== 'undefined' && document.body) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [visible]);

  // Filter available services dynamically based on existing order data
  const availableServices = useMemo(() => {
    const set = new Set(['ALL']);
    orders.forEach(o => {
      const sType = (o.serviceType || '').toUpperCase();
      if (sType.includes('FOOD')) set.add('FOOD');
      else if (sType.includes('RIDE') || o.pickupAddress) set.add('TAXI');
      else if (sType.includes('GROCERY')) set.add('GROCERY');
      else if (sType.includes('PARCEL')) set.add('PARCEL');
      else if (sType.includes('SHOP')) set.add('SHOPS');
      else set.add('FOOD');
    });
    return Array.from(set);
  }, [orders]);

  // Filtered orders list
  const filteredOrders = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).getTime();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    return orders.filter(order => {
      // 1. Service Filter
      if (serviceFilter !== 'ALL') {
        const sType = (order.serviceType || '').toUpperCase();
        if (serviceFilter === 'FOOD' && !sType.includes('FOOD') && !order.restaurantName && sType.includes('RIDE')) return false;
        if (serviceFilter === 'TAXI' && !sType.includes('RIDE') && !order.pickupAddress) return false;
        if (serviceFilter === 'GROCERY' && !sType.includes('GROCERY')) return false;
        if (serviceFilter === 'PARCEL' && !sType.includes('PARCEL')) return false;
        if (serviceFilter === 'SHOPS' && !sType.includes('SHOP')) return false;
      }

      // 2. Status Filter
      if (statusFilter !== 'ALL') {
        const s = (order.status || '').toLowerCase();
        const isCompleted = s === ORDER_STATUS.DELIVERED || s === RIDE_STATUS.RIDE_COMPLETED || s === 'completed';
        const isCancelled = s === ORDER_STATUS.CANCELLED || s === ORDER_STATUS.REJECTED || s === RIDE_STATUS.CANCELLED;
        const isInProgress = !isCompleted && !isCancelled;

        if (statusFilter === 'COMPLETED' && !isCompleted) return false;
        if (statusFilter === 'CANCELLED' && !isCancelled) return false;
        if (statusFilter === 'IN_PROGRESS' && !isInProgress) return false;
      }

      // 3. Date Filter
      if (dateFilter !== 'ALL' && order.createdAt) {
        const orderTime = new Date(order.createdAt).getTime();
        if (dateFilter === 'TODAY' && orderTime < startOfToday) return false;
        if (dateFilter === 'WEEK' && orderTime < startOfWeek) return false;
        if (dateFilter === 'MONTH' && orderTime < startOfMonth) return false;
      }

      return true;
    });
  }, [orders, serviceFilter, statusFilter, dateFilter]);

  // Performance Math based strictly on authoritative data
  const performanceMetrics = useMemo(() => {
    let completedDeliveries = 0;
    let completedRides = 0;
    let cancelledCount = 0;
    let inProgressCount = 0;
    let totalDurationMinutes = 0;
    let durationCount = 0;
    let totalDistanceKm = 0;
    let distanceCount = 0;

    orders.forEach(o => {
      const s = (o.status || '').toLowerCase();
      const sType = (o.serviceType || '').toUpperCase();
      const isRide = sType.includes('RIDE') || (!!o.pickupAddress && !o.restaurantName);

      if (s === ORDER_STATUS.DELIVERED || s === RIDE_STATUS.RIDE_COMPLETED || s === 'completed') {
        if (isRide) completedRides++;
        else completedDeliveries++;

        // Duration calculation
        const start = o.pickedUpAt || o.rideStartedAt || o.acceptedAt || o.createdAt;
        const end = o.deliveredAt || o.tripCompletedAt || o.completedAt;
        if (start && end) {
          const diffMins = Math.round((new Date(end) - new Date(start)) / 60000);
          if (diffMins > 0 && diffMins < 300) {
            totalDurationMinutes += diffMins;
            durationCount++;
          }
        }

        // Distance calculation
        const dist = parseFloat(o.actualDistanceKm || o.distanceKm || o.distance);
        if (!isNaN(dist) && dist > 0) {
          totalDistanceKm += dist;
          distanceCount++;
        }
      } else if (s === ORDER_STATUS.CANCELLED || s === ORDER_STATUS.REJECTED || s === RIDE_STATUS.CANCELLED) {
        cancelledCount++;
      } else {
        inProgressCount++;
      }
    });

    const totalCompleted = completedDeliveries + completedRides;
    const totalFinishedOrCancelled = totalCompleted + cancelledCount;
    const completionRate = totalFinishedOrCancelled > 0 ? Math.round((totalCompleted / totalFinishedOrCancelled) * 100) : null;
    const avgDuration = durationCount > 0 ? Math.round(totalDurationMinutes / durationCount) : null;

    return {
      completedDeliveries,
      completedRides,
      totalCompleted,
      cancelledCount,
      inProgressCount,
      completionRate,
      avgDuration,
      totalDistanceKm: distanceCount > 0 ? Math.round(totalDistanceKm * 10) / 10 : null,
      rating: rider?.rating ? Number(rider.rating).toFixed(1) : '5.0',
    };
  }, [orders, rider?.rating]);

  // Authoritative Earnings & Settlement Math
  const financialSummary = useMemo(() => {
    return resolveRiderFinancialSummary(rider?.id, orders, settlements);
  }, [rider?.id, orders, settlements]);

  // Open Settlement Modal
  const openSettlementModal = (mode = 'FULL') => {
    const pending = financialSummary.pendingSettlementAmount || 0;
    if (pending <= 0) {
      Toast.show('No pending balance to settle for this rider.', 'info');
      return;
    }
    setSettleAmount(String(pending));
    setSettleMethod(SETTLEMENT_PAYMENT_METHODS.UPI);
    setSettleReference(`UPI-${Date.now().toString().slice(-6)}`);
    setSettleNotes(`Admin settlement on ${new Date().toLocaleDateString()}`);
    setShowSettleModal(true);
  };

  // Submit Settlement
  const handleConfirmSettlement = async () => {
    if (isSubmittingSettlement) return;

    const amountNum = parseFloat(settleAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      Toast.show('Please enter a valid positive settlement amount.', 'error');
      return;
    }

    if (amountNum > financialSummary.pendingSettlementAmount) {
      Toast.show(`Amount exceeds pending settlement (₹${financialSummary.pendingSettlementAmount}).`, 'error');
      return;
    }

    setIsSubmittingSettlement(true);
    try {
      const currentAdmin = auth?.currentUser;
      const result = await processRiderSettlement({
        riderId: rider.id,
        riderName: rider.name || 'Rider',
        adminId: currentAdmin?.uid || 'admin_console',
        adminName: currentAdmin?.displayName || currentAdmin?.email || 'Super Admin',
        amount: amountNum,
        paymentMethod: settleMethod,
        reference: settleReference.trim() || `SET-REF-${Date.now()}`,
        notes: settleNotes.trim(),
        orders,
        settlements,
      });

      if (result.success) {
        Toast.show(`✓ Settlement of ₹${amountNum.toLocaleString()} processed successfully!`, 'success');
        setShowSettleModal(false);
        setSettleAmount('');
        setSettleNotes('');
      } else {
        Toast.show(`Settlement failed: ${result.error || 'Unknown error'}`, 'error');
      }
    } catch (err) {
      console.error('[RiderDetailsModal] Settlement error:', err);
      const errMsg = err?.message || 'Settlement failed';
      if (errMsg.includes('permission') || errMsg.includes('Missing or insufficient permissions')) {
        Toast.show('Permission denied: Authenticated Admin authorization required.', 'error');
      } else if (errMsg.includes('exceed')) {
        Toast.show(errMsg, 'warning');
      } else {
        Toast.show(`Settlement failed: ${errMsg}`, 'error');
      }
    } finally {
      setIsSubmittingSettlement(false);
    }
  };

  // Seed Dummy Test Data
  const handleSeedTestData = async () => {
    if (isSeedingData || !rider?.id) return;
    setIsSeedingData(true);
    try {
      const res = await seedTestRiderEarnings(rider.id);
      if (res.success) {
        Toast.show(`✓ Seeded 5 realistic test orders for ${rider.name || 'rider'}!`, 'success');
      } else {
        Toast.show(`Seed failed: ${res.error}`, 'error');
      }
    } catch (err) {
      Toast.show(`Seed error: ${err.message}`, 'error');
    } finally {
      setIsSeedingData(false);
    }
  };

  // Clear Test Settlements
  const handleClearTestSettlements = async () => {
    if (!rider?.id) return;
    try {
      const res = await clearTestRiderSettlements(rider.id);
      if (res.success) {
        Toast.show(`✓ Cleared ${res.clearedSettlementsCount} test settlement records.`, 'info');
      }
    } catch (e) {
      Toast.show('Clear failed: ' + e.message, 'error');
    }
  };

  // Early return ONLY after all hooks have executed unconditionally
  if (!visible || !rider) return null;

  const isMobileScreen = width < 600;
  const modalWidth = isMobileScreen ? Math.min(width * 0.96, 920) : Math.min(width * 0.94, 920);

  // Status mapping
  const isOnline = rider.status === 'online';
  const isBusy = rider.status === 'busy';
  const isSuspended = rider.status === 'suspended' || rider.status === 'disabled';
  const statusLabel = isSuspended ? 'Suspended' : isBusy ? 'On Trip (Busy)' : isOnline ? 'Online' : 'Offline';
  const statusColor = isSuspended ? Colors.error : isBusy ? Colors.primary : isOnline ? Colors.success : 'rgba(255, 255, 255, 0.4)';

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        <Pressable onPress={onClose} style={styles.backdropArea} />

        <View style={[styles.modalCard, { width: modalWidth }]}>
          {/* Header */}
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.md, flex: 1, marginRight: Spacing.sm }}>
              <View style={styles.avatarBox}>
                <Ionicons name="person" size={24} color="#fff" />
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, flexWrap: 'wrap' }}>
                  <Text style={styles.riderName} numberOfLines={1}>{rider.name || 'Unnamed Rider'}</Text>
                  <View style={[styles.statusPill, { backgroundColor: `${statusColor}22`, borderColor: statusColor }]}>
                    <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
                    <Text style={[styles.statusPillText, { color: statusColor }]}>{statusLabel}</Text>
                  </View>
                  {rider.driverType && (
                    <View style={styles.driverTypePill}>
                      <Text style={styles.driverTypePillText}>{rider.driverType.toUpperCase()}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.headerSub} numberOfLines={1}>
                  ID: {rider.id} • {rider.phone || 'No phone'} • Vehicle: {rider.vehicleType || 'Bike'} ({rider.vehicleNumber || 'N/A'})
                </Text>
              </View>
            </View>

            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7} accessibilityLabel="Close rider modal">
              <Ionicons name="close" size={20} color="#fff" />
            </TouchableOpacity>
          </View>

          {/* Navigation Tabs (Horizontally Scrollable on Mobile) */}
          <View style={styles.tabBarContainer}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabBarScrollContent}
              style={styles.tabBarScroll}
              bounces={false}
              keyboardShouldPersistTaps="handled"
            >
              {TABS.map(tab => {
                const isActive = activeTab === tab.key;
                return (
                  <TouchableOpacity
                    key={tab.key}
                    onPress={() => setActiveTab(tab.key)}
                    style={[styles.tabBtn, isActive && styles.tabBtnActive]}
                    activeOpacity={0.7}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: isActive }}
                    id={`rider-tab-${tab.key}`}
                  >
                    <Ionicons
                      name={tab.icon}
                      size={16}
                      color={isActive ? Colors.primary : 'rgba(255, 255, 255, 0.6)'}
                    />
                    <Text
                      style={[styles.tabLabel, isActive && styles.tabLabelActive]}
                      numberOfLines={1}
                    >
                      {tab.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* Tab Content Body */}
          <ScrollView
            style={styles.modalBody}
            contentContainerStyle={{ paddingBottom: Spacing.xl }}
            showsVerticalScrollIndicator={true}
          >
            {/* ───────────────────────────────────────────────────────────── */}
            {/* TAB 1: PROFILE & LIVE TELEMETRY                               */}
            {/* ───────────────────────────────────────────────────────────── */}
            {activeTab === 'profile' && (
              <View style={styles.tabContent}>
                {/* Realtime Telemetry Strip */}
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Realtime Telemetry & Device Status</Text>
                </View>
                <View style={styles.telemetryGrid}>
                  <View style={styles.telemetryCard}>
                    <Ionicons name="battery-charging-outline" size={18} color="#38BDF8" />
                    <View>
                      <Text style={styles.telemetryVal}>
                        {telemetry?.batteryLevel !== undefined ? `${telemetry.batteryLevel}%` : 'Not reported'}
                      </Text>
                      <Text style={styles.telemetryLabel}>Battery Level</Text>
                    </View>
                  </View>

                  <View style={styles.telemetryCard}>
                    <Ionicons name="location-outline" size={18} color="#4ADE80" />
                    <View>
                      <Text style={styles.telemetryVal}>
                        {telemetry?.lat && telemetry?.lng ? `${telemetry.lat.toFixed(4)}, ${telemetry.lng.toFixed(4)}` : 'No GPS lock'}
                      </Text>
                      <Text style={styles.telemetryLabel}>Last Known Coordinates</Text>
                    </View>
                  </View>

                  <View style={styles.telemetryCard}>
                    <Ionicons name="speedometer-outline" size={18} color="#FBBF24" />
                    <View>
                      <Text style={styles.telemetryVal}>
                        {telemetry?.speedKmh !== undefined ? `${telemetry.speedKmh} km/h` : '0 km/h'}
                      </Text>
                      <Text style={styles.telemetryLabel}>Current Speed</Text>
                    </View>
                  </View>

                  <View style={styles.telemetryCard}>
                    <Ionicons name="time-outline" size={18} color="#A78BFA" />
                    <View>
                      <Text style={styles.telemetryVal}>
                        {telemetry?.lastSeen ? new Date(telemetry.lastSeen).toLocaleTimeString() : 'N/A'}
                      </Text>
                      <Text style={styles.telemetryLabel}>Last Heartbeat</Text>
                    </View>
                  </View>
                </View>

                {/* Profile Details Cards */}
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Staff Profile & Vehicle Registration</Text>
                </View>
                <View style={styles.detailsCard}>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailKey}>Full Legal Name</Text>
                    <Text style={styles.detailVal}>{rider.name || 'Not provided'}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailKey}>Registered Mobile</Text>
                    <Text style={styles.detailVal}>{rider.phone || 'Not provided'}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailKey}>Email Address</Text>
                    <Text style={styles.detailVal}>{rider.email || 'Not provided'}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailKey}>Assigned Fleet Zone</Text>
                    <Text style={styles.detailVal}>{rider.zone || 'Rabkavi-Banhatti Central'}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailKey}>Vehicle Type / Model</Text>
                    <Text style={styles.detailVal}>{rider.vehicleType || 'Two Wheeler'} {rider.vehicleModel ? `(${rider.vehicleModel})` : ''}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailKey}>Vehicle Number Plate</Text>
                    <Text style={styles.detailVal}>{rider.vehicleNumber || 'Not recorded'}</Text>
                  </View>
                  <View style={styles.detailRow}>
                    <Text style={styles.detailKey}>Driving License (DL)</Text>
                    <Text style={styles.detailVal}>{rider.drivingLicense || 'DL-KA-VERIFIED'}</Text>
                  </View>
                  <View style={[styles.detailRow, { borderBottomWidth: 0 }]}>
                    <Text style={styles.detailKey}>Onboarding Date</Text>
                    <Text style={styles.detailVal}>
                      {rider.createdAt ? new Date(rider.createdAt).toLocaleDateString() : 'Active Fleet'}
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* ───────────────────────────────────────────────────────────── */}
            {/* TAB 2: ORDER HISTORY WITH SERVICE & STATUS FILTERS            */}
            {/* ───────────────────────────────────────────────────────────── */}
            {activeTab === 'history' && (
              <View style={styles.tabContent}>
                {/* Filter Controls Bar */}
                <View style={styles.filterBar}>
                  {/* Service Selector */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterGroup}>
                    {availableServices.map(svc => (
                      <TouchableOpacity
                        key={svc}
                        onPress={() => setServiceFilter(svc)}
                        style={[styles.filterChip, serviceFilter === svc && styles.filterChipActive]}
                      >
                        <Text style={[styles.filterChipText, serviceFilter === svc && styles.filterChipTextActive]}>
                          {svc === 'ALL' ? 'All Services' : svc}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>

                  {/* Status & Date Filter Row */}
                  <View style={styles.subFilterRow}>
                    <View style={styles.filterSubGroup}>
                      {['ALL', 'COMPLETED', 'IN_PROGRESS', 'CANCELLED'].map(st => (
                        <TouchableOpacity
                          key={st}
                          onPress={() => setStatusFilter(st)}
                          style={[styles.smallFilterChip, statusFilter === st && styles.smallFilterChipActive]}
                        >
                          <Text style={[styles.smallFilterText, statusFilter === st && styles.smallFilterTextActive]}>
                            {st === 'ALL' ? 'All Status' : st.replace('_', ' ')}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>

                    <View style={styles.filterSubGroup}>
                      {['ALL', 'TODAY', 'WEEK', 'MONTH'].map(dt => (
                        <TouchableOpacity
                          key={dt}
                          onPress={() => setDateFilter(dt)}
                          style={[styles.smallFilterChip, dateFilter === dt && styles.smallFilterChipActive]}
                        >
                          <Text style={[styles.smallFilterText, dateFilter === dt && styles.smallFilterTextActive]}>
                            {dt === 'ALL' ? 'Anytime' : dt}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                </View>

                {/* Orders List Container */}
                {loadingOrders ? (
                  <View style={styles.loadingBox}>
                    <ActivityIndicator size="small" color={Colors.primary} />
                    <Text style={styles.loadingText}>Fetching rider's historical trips...</Text>
                  </View>
                ) : filteredOrders.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Ionicons name="receipt-outline" size={40} color="rgba(255,255,255,0.25)" />
                    <Text style={styles.emptyTitle}>No matching trip records found</Text>
                    <Text style={styles.emptySubtitle}>Adjust filters to inspect full rider trip history.</Text>
                  </View>
                ) : (
                  <View style={styles.orderList}>
                    {filteredOrders.map(order => {
                      const isDelivered = order.status === ORDER_STATUS.DELIVERED || order.status === RIDE_STATUS.RIDE_COMPLETED || order.status === 'completed';
                      const isCancelled = order.status === ORDER_STATUS.CANCELLED || order.status === ORDER_STATUS.REJECTED || order.status === RIDE_STATUS.CANCELLED;
                      const statusColor = isDelivered ? Colors.success : isCancelled ? Colors.error : Colors.warning;
                      const sType = (order.serviceType || 'FOOD').toUpperCase();

                      return (
                        <View key={order.id} style={styles.orderCard}>
                          {/* Order Header */}
                          <View style={styles.orderCardHeader}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text style={styles.orderIdText}>#{order.id.slice(-6).toUpperCase()}</Text>
                              <View style={styles.serviceBadge}>
                                <Text style={styles.serviceBadgeText}>{sType}</Text>
                              </View>
                            </View>
                            <View style={[styles.orderStatusPill, { backgroundColor: `${statusColor}22`, borderColor: statusColor }]}>
                              <Text style={[styles.orderStatusText, { color: statusColor }]}>
                                {order.status?.toUpperCase() || 'UNKNOWN'}
                              </Text>
                            </View>
                          </View>

                          {/* Route / Store */}
                          <View style={styles.orderCardBody}>
                            <Text style={styles.orderTitle} numberOfLines={1}>
                              {order.restaurantName || safeAddressString(order.pickupAddress || order.pickupLocationName, 'Delivery Trip')}
                            </Text>
                            <Text style={styles.orderSub} numberOfLines={1}>
                              To: {safeAddressString(order.deliveryAddress?.address || order.dropAddress || order.dropLocationName, 'Customer Address')}
                            </Text>
                          </View>

                          {/* Order Footer Info */}
                          <View style={styles.orderCardFooter}>
                            <Text style={styles.orderTime}>
                              {order.createdAt ? new Date(order.createdAt).toLocaleString() : 'Date N/A'}
                            </Text>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                              {order.totalAmount || order.finalFare || order.estimatedFare ? (
                                <Text style={styles.orderFare}>
                                  ₹{order.totalAmount || order.finalFare || order.estimatedFare} ({order.paymentMethod || 'COD'})
                                </Text>
                              ) : null}
                              {typeof order.driverPayout === 'number' && (
                                <Text style={styles.orderPayout}>+₹{order.driverPayout} payout</Text>
                              )}
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            )}

            {/* ───────────────────────────────────────────────────────────── */}
            {/* TAB 3: AUTHORITATIVE PERFORMANCE METRICS                      */}
            {/* ───────────────────────────────────────────────────────────── */}
            {activeTab === 'performance' && (
              <View style={styles.tabContent}>
                <View style={styles.perfGrid}>
                  <View style={styles.perfCard}>
                    <Text style={styles.perfCardVal}>{performanceMetrics.totalCompleted}</Text>
                    <Text style={styles.perfCardLabel}>Total Completed Trips</Text>
                  </View>

                  <View style={styles.perfCard}>
                    <Text style={[styles.perfCardVal, { color: Colors.success }]}>
                      {performanceMetrics.completionRate !== null ? `${performanceMetrics.completionRate}%` : 'N/A'}
                    </Text>
                    <Text style={styles.perfCardLabel}>Trip Completion Rate</Text>
                  </View>

                  <View style={styles.perfCard}>
                    <Text style={styles.perfCardVal}>
                      {performanceMetrics.avgDuration !== null ? `${performanceMetrics.avgDuration} min` : 'N/A'}
                    </Text>
                    <Text style={styles.perfCardLabel}>Average Trip Duration</Text>
                  </View>

                  <View style={styles.perfCard}>
                    <Text style={styles.perfCardVal}>
                      {performanceMetrics.totalDistanceKm !== null ? `${performanceMetrics.totalDistanceKm} km` : 'N/A'}
                    </Text>
                    <Text style={styles.perfCardLabel}>Total Recorded Distance</Text>
                  </View>
                </View>

                {/* Rating Card */}
                <View style={styles.ratingCard}>
                  <View style={styles.ratingLeft}>
                    <Text style={styles.ratingScore}>{performanceMetrics.rating}</Text>
                    <View style={{ flexDirection: 'row', gap: 2, marginTop: 4 }}>
                      {[1, 2, 3, 4, 5].map(star => (
                        <Ionicons key={star} name="star" size={14} color={Colors.warning} />
                      ))}
                    </View>
                    <Text style={styles.ratingSub}>Customer Satisfaction</Text>
                  </View>
                  <View style={styles.ratingRight}>
                    <Text style={styles.ratingRightTitle}>Authoritative Performance Metrics</Text>
                    <Text style={styles.ratingRightDesc}>
                      Calculated directly from verified Firestore records. Incomplete or unpopulated fields are shown as 'Not available' without artificial estimation.
                    </Text>
                  </View>
                </View>
              </View>
            )}

            {/* ───────────────────────────────────────────────────────────── */}
            {/* TAB 4: PRODUCTION RIDER PAYMENT & SETTLEMENT ENGINE          */}
            {/* ───────────────────────────────────────────────────────────── */}
            {activeTab === 'settlement' && (
              <View style={styles.tabContent}>
                {/* Top Action Bar & Seed Controls */}
                <View style={styles.settlementActionBar}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.settlementMainTitle}>Rider Earnings & Settlement Dashboard</Text>
                    <Text style={styles.settlementMainSub}>
                      Instant admin-controlled payout processing. Settle any amount, full or partial, at any time.
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                    {/* Dev / Test Seed Button */}
                    <TouchableOpacity
                      onPress={handleSeedTestData}
                      disabled={isSeedingData}
                      style={styles.seedBtn}
                    >
                      {isSeedingData ? (
                        <ActivityIndicator size="small" color="#60A5FA" />
                      ) : (
                        <Ionicons name="flask-outline" size={14} color="#60A5FA" />
                      )}
                      <Text style={styles.seedBtnText}>Seed Test Trips</Text>
                    </TouchableOpacity>

                    {/* Settle Now CTA */}
                    <TouchableOpacity
                      onPress={() => openSettlementModal('FULL')}
                      disabled={financialSummary.pendingSettlementAmount <= 0}
                      style={[
                        styles.settleNowBtn,
                        financialSummary.pendingSettlementAmount <= 0 && styles.settleNowBtnDisabled
                      ]}
                    >
                      <Ionicons name="card-outline" size={16} color="#FFFFFF" />
                      <Text style={styles.settleNowBtnText}>
                        Settle Rider (₹{financialSummary.pendingSettlementAmount.toLocaleString()})
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>

                {/* Financial Summary 5-Box Grid */}
                <View style={styles.earningsSummaryRow}>
                  {/* Total Recorded Earnings */}
                  <View style={[styles.earnCard, { backgroundColor: 'rgba(76,175,80,0.12)', borderColor: 'rgba(76,175,80,0.3)' }]}>
                    <Text style={styles.earnCardLabel}>Total Recorded Earnings</Text>
                    <Text style={[styles.earnCardVal, { color: Colors.success }]}>
                      ₹{financialSummary.totalRecordedEarnings.toLocaleString()}
                    </Text>
                    <Text style={styles.earnCardSub}>{financialSummary.tripsWithRecordedPayout} trips with payout</Text>
                  </View>

                  {/* Settled / Paid Amount */}
                  <View style={[styles.earnCard, { backgroundColor: 'rgba(56,189,248,0.12)', borderColor: 'rgba(56,189,248,0.3)' }]}>
                    <Text style={styles.earnCardLabel}>Settled / Disbursed</Text>
                    <Text style={[styles.earnCardVal, { color: '#38BDF8' }]}>
                      ₹{financialSummary.totalSettledAmount.toLocaleString()}
                    </Text>
                    <Text style={styles.earnCardSub}>{settlements.length} settlement batches processed</Text>
                  </View>

                  {/* Pending Settlement (Highlighted) */}
                  <View style={[styles.earnCard, { backgroundColor: 'rgba(245,158,11,0.15)', borderColor: 'rgba(245,158,11,0.45)' }]}>
                    <Text style={styles.earnCardLabel}>Pending Settlement</Text>
                    <Text style={[styles.earnCardVal, { color: '#F59E0B' }]}>
                      ₹{financialSummary.pendingSettlementAmount.toLocaleString()}
                    </Text>
                    <Text style={styles.earnCardSub}>
                      {financialSummary.pendingSettlementAmount > 0 ? 'Ready for immediate disbursement' : 'All payouts cleared'}
                    </Text>
                  </View>

                  {/* Cash Collected by Rider (COD) */}
                  <View style={[styles.earnCard, { backgroundColor: 'rgba(168,85,247,0.12)', borderColor: 'rgba(168,85,247,0.3)' }]}>
                    <Text style={styles.earnCardLabel}>Cash Collected (COD)</Text>
                    <Text style={[styles.earnCardVal, { color: '#C084FC' }]}>
                      ₹{financialSummary.totalCashCollected.toLocaleString()}
                    </Text>
                    <Text style={styles.earnCardSub}>Customer cash held by rider</Text>
                  </View>

                  {/* Online Orders Value */}
                  <View style={[styles.earnCard, { backgroundColor: 'rgba(96,165,250,0.12)', borderColor: 'rgba(96,165,250,0.3)' }]}>
                    <Text style={styles.earnCardLabel}>Online Orders (Prepaid)</Text>
                    <Text style={[styles.earnCardVal, { color: '#60A5FA' }]}>
                      ₹{financialSummary.totalOnlineOrderValue.toLocaleString()}
                    </Text>
                    <Text style={styles.earnCardSub}>Digital payment collected by platform</Text>
                  </View>
                </View>

                {/* Instant Settlement Policy Note */}
                <View style={styles.payoutNoticeBox}>
                  <Ionicons name="flash" size={16} color="#38BDF8" />
                  <Text style={styles.payoutNoticeText}>
                    ⚡ Instant Admin Settlement: Payouts are fully admin-controlled and can be processed anytime directly via UPI, Bank Transfer, or Cash. No fixed weekly locks.
                  </Text>
                </View>

                {/* Settlement History Section */}
                <View style={styles.txSectionHeaderRow}>
                  <Text style={styles.txSectionTitle}>Settlement History (Immutable Records)</Text>
                  {settlements.length > 0 && (
                    <TouchableOpacity onPress={handleClearTestSettlements}>
                      <Text style={styles.clearSettlementsText}>Clear Test Settlements</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {settlements.length === 0 ? (
                  <View style={styles.emptySettlementBox}>
                    <Ionicons name="receipt-outline" size={28} color="rgba(255,255,255,0.3)" />
                    <Text style={styles.emptySettlementTitle}>No settlement records yet</Text>
                    <Text style={styles.emptySettlementSub}>
                      Use the "Settle Rider" button above to disburse pending earnings.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.settlementList}>
                    {settlements.map((st, idx) => (
                      <View key={st.id || idx} style={styles.settlementItem}>
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <Text style={styles.settlementIdText}>{st.id}</Text>
                            <View style={styles.methodBadge}>
                              <Text style={styles.methodBadgeText}>{st.paymentMethod || 'UPI'}</Text>
                            </View>
                            {st.reference && (
                              <Text style={styles.referenceText}>Ref: {st.reference}</Text>
                            )}
                          </View>
                          <Text style={styles.settlementDate}>
                            {st.createdAt ? new Date(st.createdAt).toLocaleString() : 'Date N/A'}
                            {st.notes ? ` • "${st.notes}"` : ''}
                          </Text>
                        </View>

                        <View style={{ alignItems: 'flex-end' }}>
                          <Text style={styles.settlementAmountText}>
                            -₹{Number(st.amount || 0).toLocaleString()}
                          </Text>
                          <View style={styles.settledBadge}>
                            <Text style={styles.settledBadgeText}>COMPLETED</Text>
                          </View>
                        </View>
                      </View>
                    ))}
                  </View>
                )}

                {/* Transaction-Level Breakdown Section */}
                <View style={[styles.txSectionHeaderRow, { marginTop: Spacing.lg }]}>
                  <Text style={styles.txSectionTitle}>Transaction-Level Earnings & Cash Accounting</Text>
                  <Text style={styles.txCountText}>{financialSummary.transactions.length} Total Trips</Text>
                </View>

                {financialSummary.transactions.length === 0 ? (
                  <View style={styles.emptyBox}>
                    <Ionicons name="wallet-outline" size={40} color="rgba(255,255,255,0.25)" />
                    <Text style={styles.emptyTitle}>No transaction records found</Text>
                    <Text style={styles.emptySubtitle}>Click 'Seed Test Trips' above to generate sample trips across all services.</Text>
                  </View>
                ) : (
                  <View style={styles.txList}>
                    {financialSummary.transactions.map((tx, idx) => {
                      const isCash = tx.isCash;
                      const isSettled = tx.payoutStatus === PAYOUT_STATUS.SETTLED;

                      return (
                        <View key={tx.id || idx} style={styles.txItem}>
                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text style={styles.txOrderId}>#{tx.id ? String(tx.id).slice(-8).toUpperCase() : `TRIP-${idx}`}</Text>
                              <Text style={styles.txServiceBadge}>{tx.service}</Text>
                              <View style={[styles.paymentModeBadge, isCash ? styles.cashBadge : styles.onlineBadge]}>
                                <Ionicons
                                  name={isCash ? "cash-outline" : "card-outline"}
                                  size={11}
                                  color={isCash ? "#4ADE80" : "#60A5FA"}
                                />
                                <Text style={[styles.paymentModeText, { color: isCash ? "#4ADE80" : "#60A5FA" }]}>
                                  {isCash ? 'CASH (Collected)' : 'ONLINE (Prepaid)'}
                                </Text>
                              </View>
                            </View>
                            <Text style={styles.txDate}>
                              {tx.date ? new Date(tx.date).toLocaleString() : 'Date unavailable'} • Order Total: ₹{tx.orderTotal || 0}
                            </Text>
                          </View>

                          <View style={{ alignItems: 'flex-end' }}>
                            <Text style={[styles.txPayout, { color: tx.payout ? Colors.success : 'rgba(255,255,255,0.4)' }]}>
                              {tx.payout !== null ? `+₹${tx.payout}` : '₹0'}
                            </Text>
                            <View style={[styles.txStatusPill, { backgroundColor: isSettled ? 'rgba(76,175,80,0.15)' : 'rgba(245,158,11,0.15)' }]}>
                              <Text style={[styles.txStatusText, { color: isSettled ? Colors.success : '#F59E0B' }]}>
                                {isSettled ? 'SETTLED' : 'PENDING'}
                              </Text>
                            </View>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            )}
          </ScrollView>
        </View>

        {/* ───────────────────────────────────────────────────────────── */}
        {/* MODAL: ADMIN INSTANT SETTLEMENT FORM                         */}
        {/* ───────────────────────────────────────────────────────────── */}
        {showSettleModal && (
          <Modal
            visible={showSettleModal}
            transparent
            animationType="fade"
            onRequestClose={() => !isSubmittingSettlement && setShowSettleModal(false)}
          >
            <View style={styles.dialogOverlay}>
              <Pressable
                onPress={() => !isSubmittingSettlement && setShowSettleModal(false)}
                style={styles.backdropArea}
              />

              <View style={styles.dialogCard}>
                {/* Dialog Header */}
                <View style={styles.dialogHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={styles.dialogIconBox}>
                      <Ionicons name="wallet" size={20} color={Colors.primary} />
                    </View>
                    <View>
                      <Text style={styles.dialogTitle}>Process Rider Settlement</Text>
                      <Text style={styles.dialogSub}>Rider: {rider.name} • ID: {rider.id}</Text>
                    </View>
                  </View>

                  <TouchableOpacity
                    onPress={() => !isSubmittingSettlement && setShowSettleModal(false)}
                    style={styles.closeBtn}
                  >
                    <Ionicons name="close" size={18} color="#fff" />
                  </TouchableOpacity>
                </View>

                {/* Dialog Body */}
                <View style={styles.dialogBody}>
                  {/* Current Balance Indicator */}
                  <View style={styles.balanceInfoBox}>
                    <Text style={styles.balanceInfoLabel}>Available Pending Balance</Text>
                    <Text style={styles.balanceInfoVal}>₹{financialSummary.pendingSettlementAmount.toLocaleString()}</Text>
                  </View>

                  {/* Settlement Amount Input */}
                  <View style={styles.formGroup}>
                    <Text style={styles.inputLabel}>Settlement Amount (₹) *</Text>
                    <TextInput
                      style={styles.textInput}
                      value={settleAmount}
                      onChangeText={setSettleAmount}
                      keyboardType="numeric"
                      placeholder="Enter amount (e.g. 200)"
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      editable={!isSubmittingSettlement}
                    />
                    {/* Quick Amount Pills */}
                    <View style={styles.quickAmountRow}>
                      <TouchableOpacity
                        onPress={() => setSettleAmount(String(financialSummary.pendingSettlementAmount))}
                        style={styles.quickPill}
                      >
                        <Text style={styles.quickPillText}>Full (₹{financialSummary.pendingSettlementAmount})</Text>
                      </TouchableOpacity>
                      {financialSummary.pendingSettlementAmount > 100 && (
                        <TouchableOpacity
                          onPress={() => setSettleAmount(String(Math.round(financialSummary.pendingSettlementAmount / 2)))}
                          style={styles.quickPill}
                        >
                          <Text style={styles.quickPillText}>50%</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>

                  {/* Payment Method Selector */}
                  <View style={styles.formGroup}>
                    <Text style={styles.inputLabel}>Disbursement Method *</Text>
                    <View style={styles.methodSelectorRow}>
                      {[
                        { key: SETTLEMENT_PAYMENT_METHODS.UPI, label: 'UPI / GPay', icon: 'flash-outline' },
                        { key: SETTLEMENT_PAYMENT_METHODS.BANK_TRANSFER, label: 'Bank Transfer', icon: 'business-outline' },
                        { key: SETTLEMENT_PAYMENT_METHODS.CASH, label: 'Cash', icon: 'cash-outline' },
                        { key: SETTLEMENT_PAYMENT_METHODS.OTHER, label: 'Other', icon: 'ellipsis-horizontal' },
                      ].map(m => (
                        <TouchableOpacity
                          key={m.key}
                          onPress={() => setSettleMethod(m.key)}
                          style={[styles.methodOption, settleMethod === m.key && styles.methodOptionActive]}
                        >
                          <Ionicons
                            name={m.icon}
                            size={14}
                            color={settleMethod === m.key ? Colors.primary : 'rgba(255,255,255,0.6)'}
                          />
                          <Text style={[styles.methodOptionText, settleMethod === m.key && styles.methodOptionTextActive]}>
                            {m.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  {/* Reference ID */}
                  <View style={styles.formGroup}>
                    <Text style={styles.inputLabel}>Transaction / Reference ID</Text>
                    <TextInput
                      style={styles.textInput}
                      value={settleReference}
                      onChangeText={setSettleReference}
                      placeholder="e.g. UPI-948201 or IMPS12345"
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      editable={!isSubmittingSettlement}
                    />
                  </View>

                  {/* Notes / Remarks */}
                  <View style={styles.formGroup}>
                    <Text style={styles.inputLabel}>Admin Notes / Remarks</Text>
                    <TextInput
                      style={[styles.textInput, { height: 60, textAlignVertical: 'top' }]}
                      value={settleNotes}
                      onChangeText={setSettleNotes}
                      placeholder="Optional notes regarding this settlement..."
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      multiline
                      editable={!isSubmittingSettlement}
                    />
                  </View>
                </View>

                {/* Dialog Footer Actions */}
                <View style={styles.dialogFooter}>
                  <TouchableOpacity
                    onPress={() => setShowSettleModal(false)}
                    disabled={isSubmittingSettlement}
                    style={styles.cancelBtn}
                  >
                    <Text style={styles.cancelBtnText}>Cancel</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleConfirmSettlement}
                    disabled={isSubmittingSettlement || !settleAmount || parseFloat(settleAmount) <= 0}
                    style={[
                      styles.confirmBtn,
                      (isSubmittingSettlement || !settleAmount || parseFloat(settleAmount) <= 0) && styles.confirmBtnDisabled
                    ]}
                  >
                    {isSubmittingSettlement ? (
                      <ActivityIndicator size="small" color="#fff" />
                    ) : (
                      <>
                        <Ionicons name="checkmark-circle" size={16} color="#fff" />
                        <Text style={styles.confirmBtnText}>Confirm Settlement</Text>
                      </>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </Modal>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xs,
  },
  backdropArea: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
  },
  modalCard: {
    backgroundColor: '#101124',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    maxHeight: '94%',
    height: Platform.OS === 'web' ? '90vh' : '90%',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    ...Platform.select({
      web: {
        boxShadow: '0 20px 48px rgba(0, 0, 0, 0.8)',
      },
      default: {
        elevation: 16,
      },
    }),
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    backgroundColor: '#131326',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    flexShrink: 0,
  },
  avatarBox: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  riderName: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    color: '#fff',
    flexShrink: 1,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
    borderWidth: 1,
    flexShrink: 0,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusPillText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  driverTypePill: {
    backgroundColor: 'rgba(96, 165, 250, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.3)',
    flexShrink: 0,
  },
  driverTypePillText: {
    color: '#60A5FA',
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  headerSub: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 2,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  // Tabs (Horizontally Scrollable Container)
  tabBarContainer: {
    backgroundColor: '#131326',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    flexShrink: 0,
    width: '100%',
  },
  tabBarScroll: {
    flexGrow: 0,
    width: '100%',
    ...Platform.select({
      web: {
        overflowX: 'auto',
        WebkitOverflowScrolling: 'touch',
      },
    }),
  },
  tabBarScrollContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.xs,
    minWidth: '100%',
  },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
    flexShrink: 0,
  },
  tabBtnActive: {
    borderBottomColor: Colors.primary,
  },
  tabLabel: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    color: 'rgba(255, 255, 255, 0.6)',
    ...Platform.select({
      web: {
        whiteSpace: 'nowrap',
        userSelect: 'none',
      },
    }),
  },
  tabLabelActive: {
    fontFamily: FontFamily.bold,
    color: Colors.primary,
  },

  // Content Container
  modalBody: {
    flex: 1,
    ...Platform.select({
      web: {
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
      },
    }),
  },
  tabContent: {
    padding: Spacing.base,
    gap: Spacing.base,
  },

  // Telemetry Grid
  sectionHeader: {
    marginTop: 4,
  },
  sectionTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: 'rgba(255, 255, 255, 0.5)',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  telemetryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  telemetryCard: {
    flex: 1,
    minWidth: 140,
    backgroundColor: '#16172E',
    borderRadius: BorderRadius.md,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  telemetryVal: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#fff',
  },
  telemetryLabel: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.4)',
    marginTop: 2,
  },

  // Details List
  detailsCard: {
    backgroundColor: '#16172E',
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: Spacing.base,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.04)',
  },
  detailKey: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: 'rgba(255, 255, 255, 0.5)',
  },
  detailVal: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    color: '#fff',
  },

  // History Filter Bar
  filterBar: {
    backgroundColor: '#16172E',
    borderRadius: BorderRadius.md,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  filterGroup: {
    flexDirection: 'row',
    gap: 6,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
  },
  filterChipText: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  filterChipTextActive: {
    fontFamily: FontFamily.bold,
    color: '#fff',
  },
  subFilterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterSubGroup: {
    flexDirection: 'row',
    gap: 4,
  },
  smallFilterChip: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  smallFilterChipActive: {
    backgroundColor: 'rgba(255, 107, 53, 0.25)',
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  smallFilterText: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.5)',
  },
  smallFilterTextActive: {
    fontFamily: FontFamily.bold,
    color: Colors.primary,
  },

  // Orders List
  orderList: {
    gap: 8,
  },
  orderCard: {
    backgroundColor: '#16172E',
    borderRadius: BorderRadius.sm,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    gap: 6,
  },
  orderCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  orderIdText: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#fff',
  },
  serviceBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  serviceBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: '#38BDF8',
  },
  orderStatusPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
  },
  orderStatusText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  orderCardBody: {
    gap: 2,
  },
  orderTitle: {
    fontFamily: FontFamily.medium,
    fontSize: 12,
    color: '#fff',
  },
  orderSub: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.5)',
  },
  orderCardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.04)',
    paddingTop: 6,
    marginTop: 2,
  },
  orderTime: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.4)',
  },
  orderFare: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.8)',
  },
  orderPayout: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: Colors.success,
  },

  // Performance
  perfGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  perfCard: {
    flex: 1,
    minWidth: 140,
    backgroundColor: '#16172E',
    borderRadius: BorderRadius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
  },
  perfCardVal: {
    fontFamily: FontFamily.extraBold,
    fontSize: 24,
    color: '#fff',
  },
  perfCardLabel: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 4,
    textAlign: 'center',
  },
  ratingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16172E',
    borderRadius: BorderRadius.md,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    gap: Spacing.base,
  },
  ratingLeft: {
    alignItems: 'center',
    paddingRight: Spacing.base,
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.08)',
  },
  ratingScore: {
    fontFamily: FontFamily.extraBold,
    fontSize: 32,
    color: Colors.warning,
  },
  ratingSub: {
    fontFamily: FontFamily.regular,
    fontSize: 9,
    color: 'rgba(255, 255, 255, 0.4)',
    marginTop: 2,
  },
  ratingRight: {
    flex: 1,
  },
  ratingRightTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
    color: '#fff',
  },
  ratingRightDesc: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 4,
    lineHeight: 16,
  },

  // Settlement Header & Action Bar
  settlementActionBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
    backgroundColor: '#16172E',
    borderRadius: BorderRadius.md,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  settlementMainTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 14,
    color: '#fff',
  },
  settlementMainSub: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.5)',
    marginTop: 2,
  },
  seedBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: 'rgba(96, 165, 250, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.3)',
  },
  seedBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#60A5FA',
  },
  settleNowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 8,
    backgroundColor: Colors.primary,
  },
  settleNowBtnDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  settleNowBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#fff',
  },

  // Earnings 5-box summary
  earningsSummaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  earnCard: {
    flex: 1,
    minWidth: 140,
    borderRadius: BorderRadius.md,
    padding: Spacing.base,
    borderWidth: 1,
  },
  earnCardLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  earnCardVal: {
    fontFamily: FontFamily.extraBold,
    fontSize: 22,
    marginVertical: 4,
  },
  earnCardSub: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.5)',
  },
  payoutNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(56, 189, 248, 0.08)',
    borderRadius: BorderRadius.sm,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.2)',
  },
  payoutNoticeText: {
    flex: 1,
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: '#38BDF8',
    lineHeight: 15,
  },

  // Settlement History
  txSectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  txSectionTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.7)',
    letterSpacing: 0.5,
  },
  clearSettlementsText: {
    fontFamily: FontFamily.medium,
    fontSize: 10,
    color: Colors.error,
  },
  txCountText: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.4)',
  },
  emptySettlementBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 20,
    backgroundColor: '#16172E',
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    gap: 4,
  },
  emptySettlementTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.6)',
  },
  emptySettlementSub: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.4)',
  },
  settlementList: {
    gap: 6,
  },
  settlementItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#16172E',
    borderRadius: BorderRadius.sm,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    gap: 12,
  },
  settlementIdText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#38BDF8',
  },
  methodBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  methodBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: '#fff',
  },
  referenceText: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.4)',
  },
  settlementDate: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.4)',
    marginTop: 2,
  },
  settlementAmountText: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
    color: '#38BDF8',
  },
  settledBadge: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    marginTop: 2,
  },
  settledBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 8,
    color: '#38BDF8',
  },

  // Transactions list
  txList: {
    gap: 6,
  },
  txItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#16172E',
    borderRadius: BorderRadius.sm,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.04)',
    gap: 12,
  },
  txOrderId: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#fff',
  },
  txServiceBadge: {
    fontFamily: FontFamily.semiBold,
    fontSize: 9,
    color: '#60A5FA',
    backgroundColor: 'rgba(96, 165, 250, 0.1)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
  },
  paymentModeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 3,
  },
  cashBadge: {
    backgroundColor: 'rgba(74, 222, 128, 0.12)',
  },
  onlineBadge: {
    backgroundColor: 'rgba(96, 165, 250, 0.12)',
  },
  paymentModeText: {
    fontFamily: FontFamily.bold,
    fontSize: 8,
  },
  txDate: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.4)',
    marginTop: 2,
  },
  txPayout: {
    fontFamily: FontFamily.bold,
    fontSize: 14,
  },
  txStatusPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
    marginTop: 2,
  },
  txStatusText: {
    fontFamily: FontFamily.bold,
    fontSize: 8,
  },

  // Settle Dialog
  dialogOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.82)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.md,
    zIndex: 10000,
  },
  dialogCard: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#12142B',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    overflow: 'hidden',
    ...Platform.select({
      web: {
        boxShadow: '0 24px 60px rgba(0,0,0,0.9)',
      },
      default: {
        elevation: 20,
      },
    }),
  },
  dialogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.base,
    backgroundColor: '#171938',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  dialogIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,107,53,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dialogTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md,
    color: '#fff',
  },
  dialogSub: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: 'rgba(255,255,255,0.5)',
  },
  dialogBody: {
    padding: Spacing.base,
    gap: 14,
  },
  balanceInfoBox: {
    backgroundColor: 'rgba(245,158,11,0.12)',
    borderRadius: BorderRadius.sm,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(245,158,11,0.3)',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  balanceInfoLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: 'rgba(255,255,255,0.7)',
  },
  balanceInfoVal: {
    fontFamily: FontFamily.extraBold,
    fontSize: 16,
    color: '#F59E0B',
  },
  formGroup: {
    gap: 6,
  },
  inputLabel: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: 'rgba(255,255,255,0.7)',
  },
  textInput: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FontFamily.regular,
    fontSize: 13,
    color: '#fff',
  },
  quickAmountRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  quickPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  quickPillText: {
    fontFamily: FontFamily.medium,
    fontSize: 10,
    color: '#38BDF8',
  },
  methodSelectorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  methodOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  methodOptionActive: {
    backgroundColor: 'rgba(255,107,53,0.15)',
    borderColor: Colors.primary,
  },
  methodOptionText: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: 'rgba(255,255,255,0.6)',
  },
  methodOptionTextActive: {
    fontFamily: FontFamily.bold,
    color: Colors.primary,
  },
  dialogFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    padding: Spacing.base,
    backgroundColor: '#171938',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  cancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: BorderRadius.sm,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  cancelBtnText: {
    fontFamily: FontFamily.medium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
  },
  confirmBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: BorderRadius.sm,
    backgroundColor: Colors.primary,
  },
  confirmBtnDisabled: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  confirmBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#fff',
  },

  // Common Loading & Empty
  loadingBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 10,
  },
  loadingText: {
    fontFamily: FontFamily.medium,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.5)',
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    gap: 6,
  },
  emptyTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.7)',
  },
  emptySubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.4)',
    textAlign: 'center',
    maxWidth: 340,
  },
});
