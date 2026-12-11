import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { listenToCustomerOrders, ORDER_STATUS, isActiveOrder } from '@fooddelivery/shared/services/orderService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

const STATUS_STEPS = ['placed', 'confirmed', 'preparing', 'ready_for_pickup', 'out_for_delivery', 'delivered'];
const STATUS_LABELS = {
  pending_admin_review: 'Admin Review',
  admin_accepted: 'Accepted',
  preparing: 'Preparing',
  ready_for_pickup: 'Ready',
  rider_assigned: 'Driver Assigned',
  rider_accepted: 'Driver Accepted',
  picked_up: 'Picked Up',
  out_for_delivery: 'Out For Delivery',
  delivered: 'Delivered',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

function getStatusColor(status) {
  if (status === ORDER_STATUS.DELIVERED) return Colors.success;
  if (status === ORDER_STATUS.REJECTED || status === ORDER_STATUS.CANCELLED) return Colors.error;
  if (status === ORDER_STATUS.OUT_FOR_DELIVERY || status === ORDER_STATUS.PICKED_UP) return Colors.primary;
  return Colors.warning;
}

function ActiveOrderCard({ item }) {
  const currentStep = STATUS_STEPS.indexOf(item.status);
  const statusColor = getStatusColor(item.status);
  const statusLabel = STATUS_LABELS[item.status] || item.status;
  const itemsText = typeof item.items === 'string'
    ? item.items
    : Array.isArray(item.items)
      ? item.items.map(i => typeof i === 'string' ? i : `${i.name} x${i.quantity || 1}`).join(', ')
      : 'Ordered Items';

  return (
    <View style={styles.orderCard}>
      <View style={styles.orderHeader}>
        <View>
          <Text style={styles.orderId}>{item.orderId || item.id}</Text>
          <Text style={styles.orderDate}>{item.createdAt ? new Date(item.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Recently'}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
          <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
          <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
        </View>
      </View>
      <Text style={styles.restaurantName}>{item.restaurantName || 'Merchant Store'}</Text>
      <Text style={styles.orderItems} numberOfLines={2}>{itemsText}</Text>

      {/* Progress Steps */}
      <View style={styles.progressContainer}>
        {STATUS_STEPS.slice(0, 5).map((step, i) => (
          <View key={step} style={styles.progressStep}>
            <View style={[
              styles.progressDot,
              i <= currentStep ? styles.progressDotActive : styles.progressDotInactive,
            ]}>
              {i < currentStep && <Ionicons name="checkmark" size={10} color="#fff" />}
            </View>
            {i < 4 && <View style={[styles.progressLine, i < currentStep && styles.progressLineActive]} />}
          </View>
        ))}
      </View>

      <View style={styles.orderFooter}>
        <Text style={styles.orderTotal}>₹{item.totalAmount || item.amount || 0}</Text>
        <TouchableOpacity
          onPress={() => {
            const targetId = item.orderId || item.id;
            router.push({ pathname: `/order-tracking/${encodeURIComponent(targetId)}`, params: { orderId: targetId, id: targetId } });
          }}
          style={styles.trackBtn}
        >
          <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.trackBtnGradient} start={{x:0,y:0}} end={{x:1,y:0}}>
            <Ionicons name="location" size={14} color="#fff" />
            <Text style={styles.trackBtnText}>Live Track</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function PastOrderCard({ item }) {
  const statusColor = getStatusColor(item.status);
  const statusLabel = STATUS_LABELS[item.status] || item.status;
  const itemsText = typeof item.items === 'string'
    ? item.items
    : Array.isArray(item.items)
      ? item.items.map(i => typeof i === 'string' ? i : `${i.name} x${i.quantity || 1}`).join(', ')
      : 'Ordered Items';

  return (
    <View style={styles.orderCard}>
      <View style={styles.orderHeader}>
        <View>
          <Text style={styles.orderId}>{item.orderId || item.id}</Text>
          <Text style={styles.orderDate}>{item.createdAt ? new Date(item.createdAt).toLocaleDateString() : 'Past'}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: statusColor + '20' }]}>
          <Ionicons name={item.status === ORDER_STATUS.DELIVERED ? 'checkmark-circle' : 'close-circle'} size={14} color={statusColor} />
          <Text style={[styles.statusText, { color: statusColor }]}>{statusLabel}</Text>
        </View>
      </View>
      <Text style={styles.restaurantName}>{item.restaurantName || 'Merchant Store'}</Text>
      <Text style={styles.orderItems} numberOfLines={1}>{itemsText}</Text>
      <View style={[styles.divider, { backgroundColor: Colors.border }]} />
      <View style={styles.orderFooter}>
        <Text style={styles.orderTotal}>₹{item.totalAmount || item.amount || 0}</Text>
        <TouchableOpacity
          onPress={() => {
            const targetId = item.orderId || item.id;
            router.push({ pathname: `/order-tracking/${encodeURIComponent(targetId)}`, params: { orderId: targetId, id: targetId } });
          }}
          style={styles.reorderBtn}
        >
          <Text style={styles.reorderBtnText}>View Details</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function OrdersScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState('active');
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.uid) {
      setLoading(false);
      return;
    }
    const unsub = listenToCustomerOrders(user.uid, (oList) => {
      setOrders(oList);
      setLoading(false);
    });
    return () => unsub();
  }, [user?.uid]);

  const activeOrders = orders.filter(o => isActiveOrder(o));
  const pastOrders = orders.filter(o => !isActiveOrder(o));
  const displayedOrders = activeTab === 'active' ? activeOrders : pastOrders;

  if (!user?.uid) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.header}>
          <TouchableOpacity
            onPress={() => safeGoBack(router, '/(tabs)')}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Go back to Home"
            id="orders-signed-out-back-btn"
          >
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>My Orders</Text>
        </LinearGradient>
        <View style={styles.emptyState}>
          <Text style={{ fontSize: 64 }}>📦</Text>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>Sign In to View Orders</Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            Please sign in to view your live active orders and delivery history.
          </Text>
          <TouchableOpacity onPress={() => router.push('/auth/login')} style={styles.browseBtn}>
            <Text style={styles.browseBtnText}>Sign In / Register</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.header}>
        <TouchableOpacity
          onPress={() => safeGoBack(router, '/(tabs)')}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back to Home"
          id="orders-back-btn"
        >
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>My Orders</Text>
      </LinearGradient>

      {/* Tab Bar */}
      <View style={[styles.tabBar, { backgroundColor: colors.card }]}>
        {[
          { id: 'active', label: `Active (${activeOrders.length})` },
          { id: 'past', label: `Past (${pastOrders.length})` },
        ].map(tab => (
          <TouchableOpacity
            key={tab.id}
            onPress={() => setActiveTab(tab.id)}
            style={[styles.tab, activeTab === tab.id && styles.tabActive]}
          >
            <Text style={[styles.tabText, activeTab === tab.id && styles.tabTextActive]}>{tab.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <FlatList
          data={displayedOrders}
          keyExtractor={item => item.id || item.orderId}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) =>
            activeTab === 'active' ? <ActiveOrderCard item={item} /> : <PastOrderCard item={item} />
          }
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={{ fontSize: 64 }}>📦</Text>
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No {activeTab} Orders</Text>
              <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
                {activeTab === 'active' ? 'Your live orders will appear here in real time.' : 'Your delivered and completed orders will appear here.'}
              </Text>
              <TouchableOpacity onPress={() => router.push('/(tabs)')} style={styles.browseBtn}>
                <Text style={styles.browseBtnText}>Browse Restaurants & Stores</Text>
              </TouchableOpacity>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize['2xl'], color: '#fff' },
  tabBar: {
    flexDirection: 'row', marginHorizontal: Spacing.base, marginTop: Spacing.base,
    borderRadius: BorderRadius.md, padding: 4, ...Shadow.sm,
  },
  tab: { flex: 1, paddingVertical: Spacing.sm, alignItems: 'center', borderRadius: BorderRadius.sm },
  tabActive: { backgroundColor: Colors.primary },
  tabText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.textSecondary },
  tabTextActive: { color: '#fff' },
  list: { padding: Spacing.base, gap: Spacing.md },
  orderCard: {
    backgroundColor: Colors.card, borderRadius: BorderRadius.lg,
    padding: Spacing.base, ...Shadow.md, marginBottom: 12,
  },
  orderHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  orderId: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.text },
  orderDate: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary },
  statusBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.full,
  },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.xs },
  restaurantName: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.text, marginBottom: 2 },
  orderItems: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, marginBottom: 12 },
  progressContainer: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  progressStep: { flex: 1, flexDirection: 'row', alignItems: 'center' },
  progressDot: {
    width: 20, height: 20, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  progressDotActive: { backgroundColor: Colors.primary },
  progressDotInactive: { backgroundColor: Colors.border },
  progressLine: { flex: 1, height: 2, backgroundColor: Colors.border },
  progressLineActive: { backgroundColor: Colors.primary },
  orderFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderTotal: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: Colors.text },
  trackBtn: { borderRadius: BorderRadius.sm, overflow: 'hidden' },
  trackBtnGradient: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 14, paddingVertical: 8,
  },
  trackBtnText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: '#fff' },
  reorderBtn: {
    paddingHorizontal: 12, paddingVertical: 7,
    borderWidth: 1.5, borderColor: Colors.primary, borderRadius: BorderRadius.sm,
  },
  reorderBtnText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.primary },
  divider: { height: 1, marginVertical: Spacing.sm },
  emptyState: { alignItems: 'center', paddingTop: 60 },
  emptyTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.xl, marginTop: 16 },
  emptySubtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.md, marginTop: 8, textAlign: 'center', paddingHorizontal: 32 },
  browseBtn: {
    marginTop: 24, backgroundColor: Colors.primary,
    paddingHorizontal: 24, paddingVertical: 12, borderRadius: BorderRadius.md,
  },
  browseBtnText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.md, color: '#fff' },
});
