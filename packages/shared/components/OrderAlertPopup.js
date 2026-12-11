import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Dimensions,
  Platform,
  Linking,
  ScrollView,
  Modal,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { resolveOrderAlertData } from '../services/dispatchResolver';
import { SERVICE_TYPE } from '../services/orderService';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

/**
 * Open Google Maps Navigation
 */
function openNavigation(coords, address, label) {
  if (coords && coords.lat && coords.lng) {
    const url = Platform.select({
      ios: `maps://app?daddr=${coords.lat},${coords.lng}&dirflg=d`,
      android: `google.navigation:q=${coords.lat},${coords.lng}`,
      default: `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`,
    });
    Linking.openURL(url).catch(() => {});
  } else if (address) {
    const encoded = encodeURIComponent(address);
    const url = Platform.select({
      ios: `maps://app?daddr=${encoded}`,
      android: `google.navigation:q=${encoded}`,
      default: `https://www.google.com/maps/search/?api=1&query=${encoded}`,
    });
    Linking.openURL(url).catch(() => {});
  }
}

function safeRenderText(val, fallback = '') {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'string' || typeof val === 'number') return String(val);
  if (typeof val === 'object') {
    return (val.fullAddress || val.formattedAddress || val.address || val.name || val.title || fallback || '');
  }
  return String(val);
}

/**
 * Reusable Service-Aware Order Alert Popup & Card
 * 
 * Works consistently across:
 * - Admin Operations: New Order Alerts across Food, Shop, Grocery, Personal Shopper, Taxi
 * - Rider / Driver: New Assignment Alerts & Actions
 */
export default function OrderAlertPopup({
  order,
  role = 'ADMIN', // 'ADMIN' | 'RIDER'
  initialTimerSeconds = 60,
  onAccept,
  onReject,
  onPressDetails,
  onAssignDriver,
  onCalculateFulfil,
}) {
  const [timer, setTimer] = useState(initialTimerSeconds);
  const [showAllItems, setShowAllItems] = useState(false);
  const pulseAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;

  // Resolve canonical structured alert data
  const data = resolveOrderAlertData(order, role);

  // 1. Live cancellation subscription: If the customer cancels, immediately dismiss this popup
  useEffect(() => {
    if (!data?.id) return;
    const { listenToOrder, isOrderCancelled } = require('../services/orderService');
    const unsub = listenToOrder(data.id, (liveDoc) => {
      if (liveDoc && (isOrderCancelled(liveDoc) || liveDoc.status === 'cancelled' || liveDoc.status === 'rejected')) {
        // Order was cancelled by customer or operations - dismiss immediately
        if (onReject) {
          onReject(data.id, 'DISMISS_SILENT');
        }
      }
    });
    return () => {
      try { unsub(); } catch (e) {}
    };
  }, [data?.id]);

  useEffect(() => {
    const isNative = Platform.OS !== 'web';
    // Slide & fade in animation
    Animated.parallel([
      Animated.timing(slideAnim, { toValue: 0, duration: 250, useNativeDriver: isNative }),
      Animated.timing(opacityAnim, { toValue: 1, duration: 250, useNativeDriver: isNative }),
    ]).start();

    // Pulse animation
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, { toValue: 1.02, duration: 500, useNativeDriver: isNative }),
        Animated.timing(pulseAnim, { toValue: 1, duration: 500, useNativeDriver: isNative }),
      ])
    );
    pulseLoop.start();

    // Countdown interval
    const interval = setInterval(() => {
      setTimer((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          if (onReject && data?.id) {
            onReject(data.id, 'Timeout: No acceptance within countdown');
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      clearInterval(interval);
      pulseLoop.stop();
    };
  }, [data?.id]);

  if (!data || !order || order.status === 'cancelled' || order.status === 'rejected') return null;

  const isRide = data.isRide;
  const meta = data.meta;
  const isLargeGrocery = data.largeGrocery?.isLargeLoad;
  const isAssigned = !!data.assignedDriver;

  // Timer urgency color
  const timerColor = timer > 30 ? '#10B981' : timer > 15 ? '#F59E0B' : '#EF4444';

  return (
    <Modal
      visible={true}
      transparent={true}
      animationType="none"
      statusBarTranslucent={true}
      onRequestClose={() => {
        if (onReject && data?.id) {
          onReject(data.id, 'DISMISS_SILENT');
        }
      }}
    >
      <View style={styles.modalBackdrop}>
        <Animated.View
          style={[
            styles.overlayContainer,
            {
              opacity: opacityAnim,
              transform: [{ translateY: slideAnim }, { scale: pulseAnim }],
            },
          ]}
        >
          <View style={styles.cardContainer}>
        <LinearGradient
          colors={['#1E293B', '#0F172A']}
          style={styles.cardGradient}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          {/* 1. Header Bar: Status, Service Badge, and Accept Timer */}
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => onPressDetails && onPressDetails(order)}
            style={styles.headerRow}
          >
            <View style={styles.headerLeft}>
              <View style={[styles.statusDot, { backgroundColor: meta.accentColor }]} />
              <View>
                <Text style={styles.headerSuperTitle}>
                  {role === 'ADMIN' ? '🆕 NEW ORDER REQUEST' : (isRide ? '🚕 NEW TAXI ASSIGNMENT' : '🚚 NEW DELIVERY ASSIGNMENT')}
                </Text>
                <View style={styles.serviceBadgeRow}>
                  <View style={[styles.serviceBadge, { backgroundColor: meta.badgeBg }]}>
                    <Text style={[styles.serviceBadgeText, { color: meta.badgeText }]}>
                      {meta.serviceBadge}
                    </Text>
                  </View>
                </View>
              </View>
            </View>

            {/* Countdown Badge */}
            <View style={[styles.timerBadge, { borderColor: timerColor + '60', backgroundColor: timerColor + '15' }]}>
              <Ionicons name="timer-outline" size={13} color={timerColor} />
              <Text style={[styles.timerText, { color: timerColor }]}>
                {timer}s
              </Text>
            </View>
          </TouchableOpacity>

          {/* 2. Order ID & Exact Event Timestamp */}
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => onPressDetails && onPressDetails(order)}
            style={styles.orderIdBanner}
          >
            <View style={styles.orderIdLeft}>
              <Text style={styles.orderIdLabel}>ORDER / RIDE ID</Text>
              <Text style={[styles.orderIdValue, { color: meta.accentColor }]}>{data.orderId}</Text>
            </View>
            <View style={styles.orderIdRight}>
              <Text style={styles.timestampLabel}>REQUESTED AT</Text>
              <Text style={styles.timestampValue}>{data.exactTimeStr}</Text>
            </View>
          </TouchableOpacity>

          {/* 3. Customer Identity */}
          <View style={styles.customerRow}>
            <View style={styles.customerAvatar}>
              <Ionicons name="person" size={14} color="#CBD5E1" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.customerName}>{data.customer.name}</Text>
              {data.customer.phone && (
                <Text style={styles.customerPhone}>📞 {data.customer.phone}</Text>
              )}
            </View>
            {data.locations.distance && (
              <View style={styles.distancePill}>
                <Ionicons name="navigate-outline" size={12} color="#94A3B8" />
                <Text style={styles.distanceText}>{data.locations.distance}</Text>
              </View>
            )}
          </View>

          {/* 4. Large Grocery Warning Badge (if detected) */}
          {isLargeGrocery && (
            <View style={styles.largeGroceryWarning}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={{ fontSize: 14 }}>🛒</Text>
                <Text style={styles.largeGroceryTitle}>LARGE GROCERY LOAD</Text>
              </View>
              <Text style={styles.largeGroceryDesc}>
                {data.largeGrocery.reason} • Recommended: {data.largeGrocery.recommendedVehicleDisplay}
              </Text>
            </View>
          )}

          {/* 5. Service Specific Information Body */}
          <ScrollView
            style={styles.detailsScroll}
            showsVerticalScrollIndicator={false}
            nestedScrollEnabled={true}
          >
            {/* --- TAXI RIDE SPECIFIC INFO --- */}
            {isRide && (
              <View style={styles.taxiBlock}>
                <View style={styles.taxiMetaRow}>
                  <View style={styles.vehiclePill}>
                    <Text style={styles.vehiclePillText}>{data.vehicle.emoji} {data.vehicle.type}</Text>
                  </View>
                  <Text style={[styles.vehicleNumberText, !data.vehicle.isRegistered && { color: '#F87171' }]}>
                    {data.vehicle.vehicleNumber || 'Vehicle Assigned on Acceptance'}
                  </Text>
                </View>

                {/* Pickup Location */}
                <View style={styles.locationItem}>
                  <View style={[styles.locIconWrap, { backgroundColor: '#DCFCE7' }]}>
                    <Ionicons name="radio-button-on" size={14} color="#16A34A" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.locTypeLabel}>PICKUP</Text>
                    <Text style={styles.locAddressText} numberOfLines={2}>{safeRenderText(data.locations.pickup)}</Text>
                  </View>
                </View>

                {/* Destination Drop */}
                <View style={styles.locationItem}>
                  <View style={[styles.locIconWrap, { backgroundColor: '#FEE2E2' }]}>
                    <Ionicons name="location" size={14} color="#DC2626" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.locTypeLabel}>DESTINATION (DROP)</Text>
                    <Text style={styles.locAddressText} numberOfLines={2}>{safeRenderText(data.locations.drop)}</Text>
                  </View>
                </View>
              </View>
            )}

            {/* --- FOOD / SHOP / GROCERY / SHOPPER SPECIFIC INFO --- */}
            {!isRide && (
              <View style={styles.deliveryBlock}>
                {/* Merchant Name & Address */}
                {data.merchant.name && (
                  <View style={styles.merchantHeader}>
                    <Ionicons name="storefront-outline" size={15} color={meta.accentColor} />
                    <Text style={styles.merchantHeaderText} numberOfLines={1}>{safeRenderText(data.merchant.name)}</Text>
                  </View>
                )}

                {/* Pickup (Store) */}
                <View style={styles.locationItem}>
                  <View style={[styles.locIconWrap, { backgroundColor: '#FEF3C7' }]}>
                    <Ionicons name="storefront" size={13} color="#D97706" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.locTypeLabel}>{meta.pickupLabel.toUpperCase()}</Text>
                    <Text style={styles.locAddressText} numberOfLines={2}>{safeRenderText(data.locations.pickup)}</Text>
                  </View>
                </View>

                {/* Delivery Drop (Customer) */}
                <View style={styles.locationItem}>
                  <View style={[styles.locIconWrap, { backgroundColor: '#DCFCE7' }]}>
                    <Ionicons name="location" size={13} color="#16A34A" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.locTypeLabel}>{meta.dropLabel.toUpperCase()}</Text>
                    <Text style={styles.locAddressText} numberOfLines={2}>{safeRenderText(data.locations.drop)}</Text>
                  </View>
                </View>

                {/* Items Summary */}
                {data.items && data.items.length > 0 && (
                  <View style={styles.itemsSummaryWrap}>
                    <Text style={styles.itemsHeaderLabel}>ITEMS ({data.itemCount})</Text>
                    {(showAllItems ? data.items : data.items.slice(0, 3)).map((item, idx) => (
                      <Text key={idx} style={styles.itemRowText} numberOfLines={1}>
                        {item.displayText || (typeof item === 'string' ? `• ${item}` : `• ${item.name || 'Item'} ×${item.quantity || 1}`)}
                      </Text>
                    ))}
                    {data.items.length > 3 && (
                      <TouchableOpacity
                        onPress={() => setShowAllItems(!showAllItems)}
                        style={styles.viewMoreBtn}
                      >
                        <Text style={styles.viewMoreBtnText}>
                          {showAllItems ? 'Show Less ▴' : `+ View ${data.items.length - 3} more items ▾`}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                )}

                {/* Personal Shopper Pricing Breakdown */}
                {data.serviceType === SERVICE_TYPE.GROCERY_REQUEST && data.pricing.quotePrice && (
                  <View style={styles.shopperBreakdown}>
                    <View style={styles.breakdownRow}>
                      <Text style={styles.breakdownLabel}>Shopping Items Quote:</Text>
                      <Text style={styles.breakdownVal}>₹{data.pricing.quotePrice}</Text>
                    </View>
                    <View style={styles.breakdownRow}>
                      <Text style={styles.breakdownLabel}>Service Fee:</Text>
                      <Text style={styles.breakdownVal}>₹{data.pricing.serviceFee || 20}</Text>
                    </View>
                    <View style={styles.breakdownRow}>
                      <Text style={styles.breakdownLabel}>Delivery Fee:</Text>
                      <Text style={styles.breakdownVal}>₹{data.pricing.deliveryFee || 30}</Text>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* Assigned Driver / Rider Info (Admin View) */}
            {role === 'ADMIN' && isAssigned && (
              <View style={styles.assignedRiderBox}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontSize: 13 }}>{isRide ? '🚕' : '🚚'}</Text>
                  <Text style={styles.assignedRiderTitle}>
                    {isRide ? 'Assigned Taxi Driver' : 'Assigned Delivery Rider'}
                  </Text>
                  <View style={styles.onlineBadge}>
                    <Text style={styles.onlineBadgeText}>🟢 Assigned</Text>
                  </View>
                </View>
                <Text style={styles.assignedRiderName}>
                  {data.assignedDriver.driverName || data.assignedDriver.name}
                  {data.assignedDriver.vehicleType ? ` • ${data.assignedDriver.vehicleType}` : ''}
                  {data.assignedDriver.vehicleNumber ? ` (${data.assignedDriver.vehicleNumber})` : ''}
                </Text>
                {data.assignedDriver.driverPhone && (
                  <Text style={styles.assignedRiderPhone}>📞 {data.assignedDriver.driverPhone}</Text>
                )}
              </View>
            )}
          </ScrollView>

          {/* 6. Pricing & Payment Footer Bar */}
          <View style={styles.pricingBar}>
            <View>
              <Text style={styles.pricingLabel}>{isRide ? 'ESTIMATED FARE' : 'TOTAL AMOUNT'}</Text>
              <Text style={[styles.pricingValue, { color: meta.accentColor }]}>₹{data.pricing.total}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.paymentLabel}>PAYMENT METHOD</Text>
              <Text style={styles.paymentValue}>{data.pricing.paymentMethod}</Text>
            </View>
          </View>

          {/* 7. Action Buttons */}
          <View style={styles.actionButtonsRow}>
            {/* Reject Button */}
            <TouchableOpacity
              onPress={() => onReject && onReject(data.id, 'Declined by user')}
              style={styles.rejectButton}
              id={`alert-reject-btn-${data.id}`}
              activeOpacity={0.8}
            >
              <Ionicons name="close-circle-outline" size={16} color="#EF4444" />
              <Text style={styles.rejectButtonText}>
                {role === 'ADMIN' ? meta.adminRejectButtonLabel : meta.rejectButtonLabel}
              </Text>
            </TouchableOpacity>

            {/* Rider GPS Navigation Button */}
            {role === 'RIDER' && (
              <TouchableOpacity
                onPress={() => openNavigation(data.locations.pickupCoords, data.locations.pickup, 'Pickup Point')}
                style={styles.navQuickBtn}
                id={`alert-nav-btn-${data.id}`}
                activeOpacity={0.8}
              >
                <Ionicons name="navigate" size={14} color="#38BDF8" />
                <Text style={styles.navQuickBtnText}>Maps</Text>
              </TouchableOpacity>
            )}

            {/* Primary Action Button based on Role & Service */}
            {role === 'ADMIN' ? (
              isRide ? (
                <TouchableOpacity
                  onPress={() => (onAssignDriver ? onAssignDriver(order) : (onAccept && onAccept(data.id)))}
                  style={styles.primaryActionButton}
                  id={`admin-alert-assign-taxi-${data.id}`}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={['#2563EB', '#1D4ED8']}
                    style={styles.actionGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                  >
                    <Ionicons name="car-sport" size={16} color="#fff" />
                    <Text style={styles.primaryActionText}>
                      {isAssigned ? 'Reassign Driver' : 'Assign Driver'}
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>
              ) : data.serviceType === SERVICE_TYPE.GROCERY_REQUEST || data.serviceType === SERVICE_TYPE.GROCERY_ORDER ? (
                <TouchableOpacity
                  onPress={() => (onCalculateFulfil ? onCalculateFulfil(order) : (onAccept && onAccept(data.id)))}
                  style={styles.primaryActionButton}
                  id={`admin-alert-fulfil-groc-${data.id}`}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={['#10B981', '#059669']}
                    style={styles.actionGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                  >
                    <Ionicons name="cart" size={16} color="#fff" />
                    <Text style={styles.primaryActionText}>Calculate & Fulfil</Text>
                  </LinearGradient>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  onPress={() => onAccept && onAccept(data.id)}
                  style={styles.primaryActionButton}
                  id={`admin-alert-accept-order-${data.id}`}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={['#10B981', '#059669']}
                    style={styles.actionGradient}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                  >
                    <Ionicons name="checkmark-circle" size={16} color="#fff" />
                    <Text style={styles.primaryActionText}>Accept Order</Text>
                  </LinearGradient>
                </TouchableOpacity>
              )
            ) : (
              /* Rider Accept Button */
              <TouchableOpacity
                onPress={() => onAccept && onAccept(data.id)}
                style={styles.primaryActionButton}
                id={`rider-alert-accept-btn-${data.id}`}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={isRide ? ['#2563EB', '#1D4ED8'] : ['#10B981', '#059669']}
                  style={styles.actionGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  <Ionicons name="checkmark-circle" size={16} color="#fff" />
                  <Text style={styles.primaryActionText}>
                    {meta.acceptButtonLabel}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            )}
          </View>
            </LinearGradient>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === 'android' ? 32 : 16,
    zIndex: 999999,
    elevation: 999999,
  },
  overlayContainer: {
    width: '100%',
    maxWidth: 460,
    alignItems: 'center',
  },
  cardContainer: {
    width: '100%',
    maxWidth: 460,
    borderRadius: 20,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    ...Platform.select({
      web: {
        boxShadow: '0 20px 35px -5px rgba(0, 0, 0, 0.6), 0 8px 10px -6px rgba(0, 0, 0, 0.5)',
      },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.5,
        shadowRadius: 15,
        elevation: 12,
      },
    }),
  },
  cardGradient: {
    padding: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  headerSuperTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#94A3B8',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  serviceBadgeRow: {
    marginTop: 2,
  },
  serviceBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    alignSelf: 'flex-start',
  },
  serviceBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  timerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    borderWidth: 1,
  },
  timerText: {
    fontSize: 11,
    fontWeight: '800',
  },
  orderIdBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    marginVertical: 10,
  },
  orderIdLeft: {},
  orderIdLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  orderIdValue: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  orderIdRight: {
    alignItems: 'flex-end',
  },
  timestampLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  timestampValue: {
    fontSize: 11,
    fontWeight: '600',
    color: '#E2E8F0',
  },
  customerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.03)',
    padding: 8,
    borderRadius: 8,
  },
  customerAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  customerPhone: {
    fontSize: 11,
    fontWeight: '500',
    color: '#94A3B8',
    marginTop: 1,
  },
  distancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  distanceText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#CBD5E1',
  },
  largeGroceryWarning: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 8,
    padding: 8,
    marginBottom: 10,
  },
  largeGroceryTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: '#F59E0B',
    letterSpacing: 0.5,
  },
  largeGroceryDesc: {
    fontSize: 11,
    color: '#FDE68A',
    marginTop: 2,
    fontWeight: '500',
  },
  detailsScroll: {
    maxHeight: 180,
    marginBottom: 10,
  },
  taxiBlock: {
    gap: 8,
  },
  taxiMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  vehiclePill: {
    backgroundColor: 'rgba(37, 99, 235, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#2563EB',
  },
  vehiclePillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#93C5FD',
  },
  vehicleNumberText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
  },
  deliveryBlock: {
    gap: 8,
  },
  merchantHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  merchantHeaderText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  locationItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  locIconWrap: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  locTypeLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  locAddressText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#E2E8F0',
    lineHeight: 15,
  },
  itemsSummaryWrap: {
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    padding: 8,
    borderRadius: 8,
    marginTop: 4,
  },
  itemsHeaderLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#64748B',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  itemRowText: {
    fontSize: 11,
    color: '#CBD5E1',
    fontWeight: '500',
    lineHeight: 16,
  },
  viewMoreBtn: {
    marginTop: 4,
  },
  viewMoreBtnText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#38BDF8',
  },
  shopperBreakdown: {
    backgroundColor: 'rgba(139, 92, 246, 0.1)',
    padding: 8,
    borderRadius: 8,
    gap: 3,
    marginTop: 4,
  },
  breakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  breakdownLabel: {
    fontSize: 10,
    color: '#C4B5FD',
    fontWeight: '500',
  },
  breakdownVal: {
    fontSize: 11,
    color: '#F5F3FF',
    fontWeight: '700',
  },
  assignedRiderBox: {
    backgroundColor: 'rgba(16, 185, 129, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.3)',
    borderRadius: 8,
    padding: 8,
    marginTop: 6,
    gap: 2,
  },
  assignedRiderTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#10B981',
  },
  onlineBadge: {
    marginLeft: 'auto',
    backgroundColor: '#065F46',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  onlineBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#A7F3D0',
  },
  assignedRiderName: {
    fontSize: 11,
    fontWeight: '600',
    color: '#ECFDF5',
  },
  assignedRiderPhone: {
    fontSize: 10,
    color: '#A7F3D0',
  },
  pricingBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginBottom: 12,
  },
  pricingLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  pricingValue: {
    fontSize: 16,
    fontWeight: '800',
  },
  paymentLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: '#64748B',
    letterSpacing: 0.5,
  },
  paymentValue: {
    fontSize: 11,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  actionButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rejectButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  rejectButtonText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#EF4444',
  },
  navQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderRadius: 10,
    backgroundColor: 'rgba(56, 189, 248, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  navQuickBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#38BDF8',
  },
  primaryActionButton: {
    flex: 1.5,
    borderRadius: 10,
    overflow: 'hidden',
  },
  actionGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 11,
  },
  primaryActionText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
