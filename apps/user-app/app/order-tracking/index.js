import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Dimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { listenToCustomerOrders, ORDER_STATUS, isActiveOrder } from '@fooddelivery/shared/services/orderService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import Haptics from '../../utils/haptics.js';

const { width } = Dimensions.get('window');

export default function OrderTrackingIndexScreen() {
  const { colors } = useTheme();
  const { user, loading: authLoading } = useAuth();
  const params = useLocalSearchParams();
  const [loading, setLoading] = useState(true);
  const [activeOrder, setActiveOrder] = useState(null);
  const [hasChecked, setHasChecked] = useState(false);

  useEffect(() => {
    // If URL has a param id or orderId passed directly to index, navigate to [id]
    const directId = params.id || params.orderId;
    if (directId) {
      const cleanId = decodeURIComponent(directId).trim();
      router.replace({
        pathname: `/order-tracking/${encodeURIComponent(cleanId)}`,
        params: { id: cleanId, orderId: cleanId }
      });
      return;
    }

    if (authLoading) return;

    if (!user?.uid) {
      setLoading(false);
      setHasChecked(true);
      return;
    }

    // Resolve the customer's active order
    const unsubscribe = listenToCustomerOrders(user.uid, (orders) => {
      const sorted = (orders || []).slice().sort(
        (a, b) => new Date(b.createdAt || b.updatedAt || 0) - new Date(a.createdAt || a.updatedAt || 0)
      );
      const active = sorted.find((o) => isActiveOrder(o));

      if (active) {
        setActiveOrder(active);
        const targetId = active.orderId || active.id;
        router.replace({
          pathname: `/order-tracking/${encodeURIComponent(targetId)}`,
          params: { id: targetId, orderId: targetId }
        });
      } else if (sorted && sorted.length > 0) {
        // If no active order, take the most recent order
        const latest = sorted[0];
        setActiveOrder(latest);
        const targetId = latest.orderId || latest.id;
        router.replace({
          pathname: `/order-tracking/${encodeURIComponent(targetId)}`,
          params: { id: targetId, orderId: targetId }
        });
      } else {
        setActiveOrder(null);
        setLoading(false);
        setHasChecked(true);
      }
    });

    return () => unsubscribe();
  }, [user?.uid, authLoading, params.id, params.orderId]);

  const handleBack = () => {
    safeGoBack(router, '/(tabs)/orders');
  };

  if (loading || authLoading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          id="tracking-index-back-btn"
        >
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Live Order Tracking</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Locating your active order...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          id="tracking-index-back-btn"
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Live Order Tracking</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.centerContainer}>
        <View style={styles.emptyCard}>
          <View style={styles.iconCircle}>
            <Ionicons name="receipt-outline" size={48} color={Colors.primary} />
          </View>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>No Active Order Found</Text>
          <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
            You don't have any active deliveries in progress right now. Check your past orders or explore local restaurants.
          </Text>
          
          <View style={styles.actionRow}>
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                router.push('/(tabs)/orders');
              }}
              style={styles.outlineBtn}
              id="view-my-orders-btn"
            >
              <Text style={styles.outlineBtnText}>View My Orders</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                router.replace('/(tabs)');
              }}
              style={styles.primaryBtn}
              id="explore-food-btn"
            >
              <Text style={styles.primaryBtnText}>Order Food Now</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: Spacing.base, paddingVertical: Spacing.md,
    borderBottomWidth: 1, ...Shadow.sm, gap: Spacing.sm,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, flex: 1 },
  centerContainer: {
    flex: 1, justifyContent: 'center', alignItems: 'center',
    paddingHorizontal: Spacing.xl,
  },
  loadingText: {
    fontFamily: FontFamily.medium, fontSize: FontSize.sm,
    marginTop: Spacing.md,
  },
  emptyCard: {
    width: '100%', maxWidth: 440,
    backgroundColor: '#F0FDF4', borderRadius: BorderRadius.xl,
    padding: Spacing.xl, alignItems: 'center',
    borderWidth: 1, borderColor: '#BBF7D0', ...Shadow.sm,
  },
  iconCircle: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: '#DCFCE7', alignItems: 'center', justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  emptyTitle: {
    fontFamily: FontFamily.bold, fontSize: FontSize.xl,
    marginBottom: Spacing.xs, textAlign: 'center',
  },
  emptySub: {
    fontFamily: FontFamily.regular, fontSize: FontSize.sm,
    textAlign: 'center', lineHeight: 20, marginBottom: Spacing.xl,
  },
  actionRow: {
    flexDirection: 'row', gap: Spacing.md, width: '100%',
  },
  outlineBtn: {
    flex: 1, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg,
    borderWidth: 1.5, borderColor: Colors.primary, alignItems: 'center',
  },
  outlineBtnText: {
    fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.primary,
  },
  primaryBtn: {
    flex: 1, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg,
    backgroundColor: Colors.primary, alignItems: 'center', ...Shadow.sm,
  },
  primaryBtnText: {
    fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#FFFFFF',
  },
});
