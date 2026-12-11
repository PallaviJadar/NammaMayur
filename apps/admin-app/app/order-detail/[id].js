import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import { listenToOrder, updateOrderStatus, listenToOrderEvents, ORDER_STATUS } from '@fooddelivery/shared/services/orderService';
import { resolveOrderItemsSummary, resolveOrderTotalAmount } from '@fooddelivery/shared/services/dispatchResolver';
import { safeAddressString } from '@fooddelivery/shared/services/addressService';
import { Toast } from '../../components/ui/Toast';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import SoundManager from '../../utils/SoundManager';

export default function AdminOrderDetailScreen() {
  const { id } = useLocalSearchParams();
  const [order, setOrder] = useState(null);
  const [events, setEvents] = useState([]);

  useEffect(() => {
    SoundManager.stopSound();
    if (!id) return;
    const unsubOrder = listenToOrder(id, (orderData) => {
      if (orderData) setOrder(orderData);
    });
    const unsubEvents = listenToOrderEvents(id, (eventsData) => {
      if (eventsData) setEvents(eventsData);
    });
    return () => {
      unsubOrder();
      unsubEvents();
    };
  }, [id]);

  const STATUS_FLOW = ['pending_admin_review', 'admin_accepted', 'preparing', 'ready_for_pickup', 'rider_assigned', 'delivered'];
  const currentIdx = STATUS_FLOW.indexOf(order?.status || 'pending_admin_review');

  const handleUpdateStatus = async (newStatus) => {
    if (!id) return;
    try {
      await updateOrderStatus(id, newStatus, null, null, null, `Status changed by Admin to ${newStatus}`);
      Toast.success(`Status updated to ${newStatus}`);
    } catch (e) {
      console.error(e);
      Toast.error(e?.message || 'Status update failed');
    }
  };

  if (!order) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <Text style={{ color: '#fff', fontFamily: FontFamily.medium }}>Loading order details...</Text>
      </View>
    );
  }

  const isVehicleMissing = !order.vehicleNumber || order.vehicleNumber === 'Vehicle number unavailable';
  const isCancelled = order.status === 'cancelled' || order.status === 'rejected';

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: '#1A1A2E' }}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => safeGoBack(router, '/(tabs)/orders')}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            id="admin-order-detail-back-btn"
          >
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Order {order.orderId || order.id}</Text>
          <TouchableOpacity onPress={() => Toast.info('Printing order manifest...')}>
            <Ionicons name="print-outline" size={22} color={Colors.primary} />
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Status Stepper */}
        {!isCancelled ? (
          <View style={styles.statusCard}>
            <View style={styles.statusRow}>
              {STATUS_FLOW.map((s, i) => (
                <React.Fragment key={s}>
                  <TouchableOpacity
                    onPress={() => handleUpdateStatus(s)}
                    style={[styles.statusStep, i <= currentIdx && { opacity: 1 }, i > currentIdx && { opacity: 0.4 }]}
                  >
                    <View style={[styles.statusDot, { backgroundColor: i <= currentIdx ? Colors.success : '#2A2A4E' }]}>
                      {i < currentIdx && <Ionicons name="checkmark" size={12} color="#fff" />}
                      {i === currentIdx && <View style={styles.statusDotInner} />}
                    </View>
                    <Text style={styles.statusStepLabel}>{s.replace(/_/g, ' ')}</Text>
                  </TouchableOpacity>
                  {i < STATUS_FLOW.length - 1 && (
                    <View style={[styles.statusLine, i < currentIdx && { backgroundColor: Colors.success }]} />
                  )}
                </React.Fragment>
              ))}
            </View>
          </View>
        ) : (
          <View style={[styles.card, { backgroundColor: 'rgba(239, 68, 68, 0.1)', borderColor: '#EF4444' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
              <Ionicons name="close-circle" size={20} color="#EF4444" />
              <Text style={[styles.cardTitle, { color: '#EF4444', marginBottom: 0 }]}>Order Cancelled / Rejected</Text>
            </View>
            <View style={styles.infoRow}><Text style={styles.infoLabel}>Cancelled By</Text><Text style={[styles.infoValue, { color: '#F87171' }]}>{order.cancelledBy || 'CUSTOMER'} ({order.cancelledByName || 'User'})</Text></View>
            <View style={styles.infoRow}><Text style={styles.infoLabel}>Reason</Text><Text style={styles.infoValue}>{order.cancelReason || order.rejectionReason || 'No reason provided'}</Text></View>
            {order.cancelledAt && (
              <View style={styles.infoRow}><Text style={styles.infoLabel}>Cancelled At</Text><Text style={styles.infoValue}>{new Date(order.cancelledAt).toLocaleString('en-IN')}</Text></View>
            )}
          </View>
        )}

        {/* Customer Info */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>👤 Customer</Text>
          <View style={styles.infoRow}><Text style={styles.infoLabel}>Name</Text><Text style={styles.infoValue}>{order.customerName || order.customer || 'Customer'}</Text></View>
          <View style={styles.infoRow}><Text style={styles.infoLabel}>Phone</Text><Text style={[styles.infoValue, { color: Colors.primary }]}>{order.customerPhone || order.phone || '+91 9876543210'}</Text></View>
          <View style={styles.infoRow}><Text style={styles.infoLabel}>Address</Text><Text style={styles.infoValue} numberOfLines={2}>{safeAddressString(order.deliveryAddressSnapshot || order.selectedAddress || order.deliveryAddress || order.dropAddress || order.pickupAddress, 'Address')}</Text></View>
        </View>

        {/* Operation Details */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>📦 Operation Details</Text>
          <View style={styles.infoRow}><Text style={styles.infoLabel}>Service</Text><Text style={styles.infoValue}>{order.serviceType || 'FOOD_ORDER'}</Text></View>
          <View style={styles.infoRow}><Text style={styles.infoLabel}>Merchant</Text><Text style={styles.infoValue}>{order.restaurantName || order.restaurant || 'Merchant Store'}</Text></View>
          <View style={styles.infoRow}><Text style={styles.infoLabel}>Assigned Staff</Text><Text style={[styles.infoValue, { color: Colors.primary }]}>{order.riderName || order.driverName || 'Not Assigned'}</Text></View>
          
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Vehicle</Text>
            <Text style={styles.infoValue}>
              {order.vehicleType ? `${order.vehicleType} • ` : ''}{order.vehicleNumber || 'Vehicle number unavailable'}
            </Text>
          </View>

          {isVehicleMissing && (order.riderName || order.driverName) && (
            <View style={styles.vehicleWarningBox}>
              <Ionicons name="warning" size={14} color="#F59E0B" />
              <Text style={styles.vehicleWarningText}>⚠ Rider profile missing registered vehicle number</Text>
            </View>
          )}

          <View style={styles.infoRow}><Text style={styles.infoLabel}>Amount</Text><Text style={[styles.infoValue, { color: Colors.success, fontFamily: FontFamily.bold }]}>₹{resolveOrderTotalAmount(order)}</Text></View>
          <View style={styles.infoRow}><Text style={styles.infoLabel}>Payment Mode</Text><Text style={styles.infoValue}>{order.paymentMethod || 'COD'} ({order.paymentStatus || 'pending'})</Text></View>
        </View>

        {/* Ordered Items Breakdown */}
        {(() => {
          const itemsSummary = resolveOrderItemsSummary(order);
          if (!itemsSummary.items || itemsSummary.items.length === 0) return null;
          return (
            <View style={styles.card}>
              <Text style={styles.cardTitle}>🍽️ Ordered Items ({itemsSummary.totalCount})</Text>
              {itemsSummary.items.map((it, idx) => (
                <View key={it.id || idx} style={styles.infoRow}>
                  <Text style={[styles.infoLabel, { flex: 2 }]}>
                    {it.name}{it.unit ? ` (${it.unit})` : ''}
                  </Text>
                  <Text style={[styles.infoValue, { flex: 1, textAlign: 'right' }]}>
                    ×{it.quantity}{it.price > 0 ? ` • ₹${it.price * it.quantity}` : ''}
                  </Text>
                </View>
              ))}
            </View>
          );
        })()}

        {/* Universal Handover OTP Security Status */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>🔐 Handover Verification (OTP Metadata)</Text>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Verification Status</Text>
            <View style={{ alignItems: 'flex-end' }}>
              {order.otp?.status === 'VERIFIED' || order.otpVerified ? (
                <View style={[styles.otpBadge, { backgroundColor: '#DCFCE7' }]}>
                  <Ionicons name="checkmark-circle" size={12} color="#15803D" />
                  <Text style={[styles.otpBadgeText, { color: '#15803D' }]}>Verified ✓</Text>
                </View>
              ) : order.otp?.status === 'LOCKED' || order.otpLocked ? (
                <View style={[styles.otpBadge, { backgroundColor: '#FEE2E2' }]}>
                  <Ionicons name="alert-circle" size={12} color="#DC2626" />
                  <Text style={[styles.otpBadgeText, { color: '#DC2626' }]}>Locked (5/5 failed)</Text>
                </View>
              ) : order.otpExpiresAt && new Date(order.otpExpiresAt) < new Date() ? (
                <View style={[styles.otpBadge, { backgroundColor: '#FEF3C7' }]}>
                  <Ionicons name="time" size={12} color="#B45309" />
                  <Text style={[styles.otpBadgeText, { color: '#B45309' }]}>Expired</Text>
                </View>
              ) : (
                <View style={[styles.otpBadge, { backgroundColor: 'rgba(255,107,53,0.15)' }]}>
                  <Ionicons name="hourglass-outline" size={12} color={Colors.primary} />
                  <Text style={[styles.otpBadgeText, { color: Colors.primary }]}>Pending Verification (Active)</Text>
                </View>
              )}
            </View>
          </View>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Verification Type</Text>
            <Text style={styles.infoValue}>{order.otp?.verificationType || (order.serviceType === 'RIDE_BOOKING' ? 'TAXI_PASSENGER' : 'DELIVERY')}</Text>
          </View>
          {(order.otp?.generatedAt || order.createdAt) && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>OTP Generated At</Text>
              <Text style={styles.infoValue}>{new Date(order.otp?.generatedAt || order.createdAt).toLocaleString('en-IN')}</Text>
            </View>
          )}
          {(order.otp?.verifiedAt || order.otpVerifiedAt) && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>OTP Verified At</Text>
              <Text style={styles.infoValue}>{new Date(order.otp?.verifiedAt || order.otpVerifiedAt).toLocaleString('en-IN')}</Text>
            </View>
          )}
          {(order.otp?.verifiedBy || order.otpVerifiedBy || order.otp?.verifiedByName) && (
            <View style={styles.infoRow}>
              <Text style={styles.infoLabel}>Verified By</Text>
              <Text style={styles.infoValue}>{order.otp?.verifiedByName || order.otpVerifiedByName || order.otp?.verifiedBy || order.otpVerifiedBy} ({order.otp?.verifiedByRole || 'RIDER'})</Text>
            </View>
          )}
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Attempt Count</Text>
            <Text style={styles.infoValue}>{order.otp?.attempts || order.otpAttempts || 0} / 5</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, padding: 8, backgroundColor: '#F8FAFC', borderRadius: 8 }}>
            <Ionicons name="shield-checkmark" size={14} color="#64748B" />
            <Text style={{ fontFamily: FontFamily.regular, fontSize: 11, color: '#64748B', flex: 1 }}>
              Plaintext OTP is protected for customer security. Only the customer and verification engine have access.
            </Text>
          </View>
        </View>

        {/* Activity Audit Timeline (Authoritative Event Subcollection Stream) */}
        <View style={styles.card}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.sm }}>
            <Text style={[styles.cardTitle, { marginBottom: 0 }]}>⚡ Activity Audit Timeline</Text>
            <View style={styles.liveBadge}>
              <Text style={styles.liveBadgeText}>● LIVE STREAM</Text>
            </View>
          </View>

          {events.length > 0 ? (
            <View style={{ marginTop: 8 }}>
              {events.map((evt, idx) => (
                <View key={evt.eventId || idx} style={styles.eventItem}>
                  <View style={styles.eventLeft}>
                    <View style={styles.eventDot}>
                      <Ionicons
                        name={
                          evt.event?.includes('CANCEL') ? 'close' :
                          evt.event?.includes('VERIF') ? 'checkmark' :
                          evt.event?.includes('ASSIGN') ? 'person' :
                          evt.event?.includes('CREATED') ? 'cart' : 'radio-button-on'
                        }
                        size={10}
                        color="#fff"
                      />
                    </View>
                    {idx < events.length - 1 && <View style={styles.eventLine} />}
                  </View>
                  <View style={styles.eventContent}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={styles.eventName}>{evt.event?.replace(/_/g, ' ')}</Text>
                      <Text style={styles.eventTime}>
                        {evt.timestamp ? new Date(evt.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : ''}
                      </Text>
                    </View>
                    <Text style={styles.eventActor}>
                      By: <Text style={{ color: '#93C5FD', fontFamily: FontFamily.bold }}>{evt.actorName || evt.actorId}</Text> [{evt.actorRole || 'SYSTEM'}]
                    </Text>
                    {evt.metadata?.note ? (
                      <Text style={styles.eventNote}>Note: {evt.metadata.note}</Text>
                    ) : null}
                  </View>
                </View>
              ))}
            </View>
          ) : order.auditTrail && order.auditTrail.length > 0 ? (
            <View style={{ marginTop: 8 }}>
              {order.auditTrail.map((log, idx) => (
                <View key={idx} style={styles.eventItem}>
                  <View style={styles.eventLeft}>
                    <View style={styles.eventDot}>
                      <Ionicons name="checkmark" size={10} color="#fff" />
                    </View>
                    {idx < order.auditTrail.length - 1 && <View style={styles.eventLine} />}
                  </View>
                  <View style={styles.eventContent}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Text style={styles.eventName}>{log.action?.replace(/_/g, ' ')}</Text>
                      <Text style={styles.eventTime}>
                        {log.timestamp ? new Date(log.timestamp).toLocaleTimeString('en-IN') : ''}
                      </Text>
                    </View>
                    <Text style={styles.eventActor}>Actor: {log.adminId || 'System'}</Text>
                    {log.note ? <Text style={styles.eventNote}>{log.note}</Text> : null}
                  </View>
                </View>
              ))}
            </View>
          ) : (
            <Text style={{ color: 'rgba(255,255,255,0.4)', fontSize: FontSize.sm, marginVertical: 8 }}>
              No audit events recorded yet.
            </Text>
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F0F23' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  headerTitle: { flex: 1, fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
  statusCard: { marginHorizontal: Spacing.base, marginTop: Spacing.base, backgroundColor: '#1A1A2E', borderRadius: 16, padding: Spacing.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  statusRow: { flexDirection: 'row', alignItems: 'flex-start' },
  statusStep: { alignItems: 'center', flex: 1 },
  statusDot: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  statusDotInner: { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.primary },
  statusStepLabel: { fontFamily: FontFamily.regular, fontSize: 8, color: 'rgba(255,255,255,0.5)', textAlign: 'center', textTransform: 'capitalize' },
  statusLine: { flex: 1, height: 2, backgroundColor: '#2A2A4E', marginTop: 11 },
  card: { marginHorizontal: Spacing.base, marginTop: Spacing.sm, backgroundColor: '#1A1A2E', borderRadius: 16, padding: Spacing.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  cardTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff', marginBottom: Spacing.md },
  infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  infoLabel: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: 'rgba(255,255,255,0.4)', width: 110 },
  infoValue: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: '#fff', flex: 1, textAlign: 'right' },
  otpBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6 },
  otpBadgeText: { fontFamily: FontFamily.bold, fontSize: 11 },
  vehicleWarningBox: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(245, 158, 11, 0.12)', padding: 8, borderRadius: 8, marginTop: 8 },
  vehicleWarningText: { color: '#F59E0B', fontSize: 11, fontFamily: FontFamily.medium },
  liveBadge: { backgroundColor: 'rgba(16, 185, 129, 0.2)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  liveBadgeText: { color: '#10B981', fontSize: 9, fontFamily: FontFamily.bold },
  eventItem: { flexDirection: 'row', minHeight: 48 },
  eventLeft: { width: 20, alignItems: 'center' },
  eventDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center' },
  eventLine: { width: 2, flex: 1, backgroundColor: '#2A2A4E', marginVertical: 2 },
  eventContent: { flex: 1, marginLeft: 10, paddingBottom: 12 },
  eventName: { color: '#fff', fontSize: 12, fontFamily: FontFamily.bold },
  eventTime: { color: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: FontFamily.medium },
  eventActor: { color: 'rgba(255,255,255,0.6)', fontSize: 11, marginTop: 2 },
  eventNote: { color: 'rgba(255,255,255,0.4)', fontSize: 10, fontStyle: 'italic', marginTop: 1 },
});
