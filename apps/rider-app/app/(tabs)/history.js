import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { listenToActiveOrders, ORDER_STATUS } from '@fooddelivery/shared/services/orderService';
import { auth } from '@fooddelivery/shared/firebaseConfig';
import { safeAddressString } from '@fooddelivery/shared/services/addressService';

const Colors = { primary: '#FF6B35', success: '#4CAF50', error: '#F44336', warning: '#FFC107' };
const FF = { regular: 'Poppins_400Regular', medium: 'Poppins_500Medium', semiBold: 'Poppins_600SemiBold', bold: 'Poppins_700Bold' };
const FS = { xs: 10, sm: 12, md: 14, base: 16, lg: 18, xl: 20 };

function DeliveryCard({ item }) {
  const isDelivered = item.status === ORDER_STATUS.DELIVERED || item.status === 'ride_completed';
  const payout = item.deliveryFee || item.driverPayout || (item.totalAmount ? Math.round(item.totalAmount * 0.8) : 50);
  const isRide = item.serviceType === 'RIDE_BOOKING' || (!!item.pickupAddress && !!item.dropAddress);
  return (
    <View style={styles.card}>
      <View style={styles.cardHeader}>
        <View style={styles.cardHeaderLeft}>
          <Text style={styles.orderId}>{item.orderId || item.id}</Text>
          <Text style={styles.date}>{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : 'Today'}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: isDelivered ? Colors.success + '25' : Colors.error + '25' }]}>
          <Text style={[styles.statusText, { color: isDelivered ? Colors.success : Colors.error }]}>
            {isDelivered ? (isRide ? '✓ Trip Complete' : '✓ Delivered') : `• ${item.status?.replace(/_/g, ' ')}`}
          </Text>
        </View>
      </View>

      <View style={styles.routeRow}>
        <View style={styles.routeItem}>
          <Ionicons name={isRide ? "car-sport" : "restaurant"} size={14} color={Colors.primary} />
          <Text style={styles.routeText} numberOfLines={1}>
            {isRide ? safeAddressString(item.pickupAddress, 'Pickup') : (item.restaurantName || item.merchantName || 'Merchant Store')}
          </Text>
        </View>
        <Ionicons name="arrow-forward" size={14} color="rgba(255,255,255,0.3)" />
        <View style={styles.routeItem}>
          <Ionicons name="person" size={14} color={Colors.success} />
          <Text style={styles.routeText} numberOfLines={1}>{item.customerName || 'Customer'}</Text>
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>Payout</Text>
          <Text style={[styles.statValue, { color: Colors.success }]}>₹{payout}</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>Total</Text>
          <Text style={styles.statValue}>₹{item.totalAmount || item.estimatedFare || item.confirmedPrice || 0}</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statLabel}>Service</Text>
          <Text style={styles.statValue}>{item.serviceType || (isRide ? 'RIDE' : 'FOOD')}</Text>
        </View>
      </View>
    </View>
  );
}

export default function DeliveryHistoryScreen() {
  const [filter, setFilter] = useState('all');
  const [deliveries, setDeliveries] = useState([]);

  useEffect(() => {
    const unsub = listenToActiveOrders((orders) => {
      const currentUid = auth.currentUser?.uid;
      // Filter for orders delivered or assigned to this rider
      const riderOrders = orders.filter(o => 
        (!currentUid || o.riderId === currentUid || o.driverId === currentUid || !o.riderId) &&
        (o.status === ORDER_STATUS.DELIVERED || o.status === 'ride_completed' || o.status === ORDER_STATUS.CANCELLED || o.status === ORDER_STATUS.OUT_FOR_DELIVERY)
      );
      setDeliveries(riderOrders);
    });
    return () => unsub();
  }, []);

  const isCompleted = (s) => s === ORDER_STATUS.DELIVERED || s === 'ride_completed';
  const filtered = filter === 'all' ? deliveries : deliveries.filter(d => filter === 'delivered' ? isCompleted(d.status) : !isCompleted(d.status));
  const totalEarned = deliveries.filter(d => isCompleted(d.status)).reduce((s, d) => s + (d.deliveryFee || d.driverPayout || 50), 0);

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: '#1A1A2E' }}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Delivery History</Text>
        </View>
        {/* Summary */}
        <View style={styles.summary}>
          <View style={styles.summaryItem}>
            <Text style={styles.summaryVal}>{deliveries.length}</Text>
            <Text style={styles.summaryLbl}>Total Trips</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={[styles.summaryVal, { color: Colors.success }]}>₹{totalEarned}</Text>
            <Text style={styles.summaryLbl}>Earned</Text>
          </View>
          <View style={styles.summaryDivider} />
          <View style={styles.summaryItem}>
            <Text style={styles.summaryVal}>{deliveries.filter(d => d.status === ORDER_STATUS.DELIVERED).length}</Text>
            <Text style={styles.summaryLbl}>Completed</Text>
          </View>
        </View>

        {/* Filter */}
        <View style={styles.filterRow}>
          {['all', 'delivered', 'other'].map(f => (
            <TouchableOpacity
              key={f}
              style={[styles.filterBtn, filter === f && styles.filterBtnActive]}
              onPress={() => setFilter(f)}
            >
              <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
                {f.charAt(0).toUpperCase() + f.slice(1)}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </SafeAreaView>

      <FlatList
        data={filtered}
        keyExtractor={item => item.id}
        renderItem={({ item }) => <DeliveryCard item={item} />}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="bicycle-outline" size={48} color="rgba(255,255,255,0.3)" />
            <Text style={styles.emptyText}>No deliveries recorded in Firebase yet.</Text>
            <Text style={styles.emptySub}>Assigned and completed orders will appear here automatically.</Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F0F23' },
  header: { paddingHorizontal: 16, paddingVertical: 12 },
  headerTitle: { color: '#fff', fontSize: FS.xl, fontFamily: FF.bold },
  summary: {
    flexDirection: 'row', backgroundColor: '#16162C', marginHorizontal: 16,
    borderRadius: 12, paddingVertical: 14, marginBottom: 12,
  },
  summaryItem: { flex: 1, alignItems: 'center' },
  summaryVal: { color: '#fff', fontSize: FS.lg, fontFamily: FF.bold },
  summaryLbl: { color: 'rgba(255,255,255,0.5)', fontSize: FS.xs, fontFamily: FF.regular, marginTop: 2 },
  summaryDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.1)' },
  filterRow: { flexDirection: 'row', paddingHorizontal: 16, gap: 8, paddingBottom: 12 },
  filterBtn: {
    paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  filterBtnActive: { backgroundColor: Colors.primary },
  filterText: { color: 'rgba(255,255,255,0.6)', fontSize: FS.sm, fontFamily: FF.medium },
  filterTextActive: { color: '#fff' },
  list: { padding: 16, gap: 12 },
  card: { backgroundColor: '#1A1A2E', borderRadius: 12, padding: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  cardHeaderLeft: { flex: 1 },
  orderId: { color: '#fff', fontSize: FS.sm, fontFamily: FF.bold },
  date: { color: 'rgba(255,255,255,0.4)', fontSize: FS.xs, fontFamily: FF.regular, marginTop: 1 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusText: { fontSize: FS.xs, fontFamily: FF.medium },
  routeRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  routeItem: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  routeText: { color: 'rgba(255,255,255,0.8)', fontSize: FS.sm, fontFamily: FF.regular },
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', paddingTop: 10 },
  statItem: { alignItems: 'flex-start' },
  statLabel: { color: 'rgba(255,255,255,0.4)', fontSize: FS.xs, fontFamily: FF.regular },
  statValue: { color: '#fff', fontSize: FS.sm, fontFamily: FF.bold, marginTop: 1 },
  empty: { alignItems: 'center', justifyContent: 'center', paddingTop: 60 },
  emptyText: { color: 'rgba(255,255,255,0.6)', fontSize: FS.base, fontFamily: FF.medium, marginTop: 12 },
  emptySub: { color: 'rgba(255,255,255,0.4)', fontSize: FS.xs, fontFamily: FF.regular, marginTop: 4, textAlign: 'center', paddingHorizontal: 32 },
});
