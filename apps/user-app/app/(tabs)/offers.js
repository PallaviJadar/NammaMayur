import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Clipboard,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import GlobalCartButton from '../../components/cart/GlobalCartButton';
import { listenToActivePromotions, listenToActiveCoupons } from '@fooddelivery/shared/services/promotionService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

const OFFER_CATEGORIES = ['All', 'Food', 'Grocery', 'Services'];

function mapServiceToCategory(service) {
  if (!service || service === 'ALL') return 'All';
  if (service === 'FOOD_ORDER' || service === 'FOOD') return 'Food';
  if (service === 'GROCERY') return 'Grocery';
  return 'Services';
}

function OfferCard({ item }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    if (item.code && item.code !== 'AUTOMATIC') {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(item.code);
        } else if (Clipboard && Clipboard.setString) {
          Clipboard.setString(item.code);
        }
      } catch (e) {
        try {
          if (Clipboard && Clipboard.setString) {
            Clipboard.setString(item.code);
          }
        } catch (e2) {}
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleApply = () => {
    if (item.code && item.code !== 'AUTOMATIC') {
      try {
        if (Clipboard && Clipboard.setString) {
          Clipboard.setString(item.code);
        }
      } catch (e) {}
      router.push({ pathname: '/cart', params: { prefillCoupon: item.code } });
    } else {
      router.push('/(tabs)');
    }
  };

  const gradientColors = item.isCoupon
    ? ['#059669', '#047857']
    : ['#EA580C', '#C2410C'];

  return (
    <LinearGradient colors={gradientColors} style={styles.offerCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
      <View style={styles.offerBg} />
      <View style={styles.offerBg2} />
      <View style={styles.discountBadge}>
        <Text style={styles.discountText}>{item.discount}</Text>
        <Text style={styles.discountOff}>OFF</Text>
      </View>
      <View style={styles.offerContent}>
        <View style={styles.offerHeaderRow}>
          <Text style={styles.offerTitle} numberOfLines={1}>{item.title}</Text>
          <View style={styles.offerTypeBadge}>
            <Text style={styles.offerTypeBadgeText}>{item.isCoupon ? 'COUPON' : 'DEAL'}</Text>
          </View>
        </View>

        {item.description ? <Text style={styles.offerDesc} numberOfLines={2}>{item.description}</Text> : null}
        
        <View style={styles.metaRow}>
          {item.minOrder ? <Text style={styles.offerMetaText}>• {item.minOrder}</Text> : null}
          <Text style={styles.offerMetaText}>• Expires: {item.expiry}</Text>
        </View>

        <View style={styles.offerBottom}>
          <View style={styles.codeBox}>
            <Text style={styles.codeText}>{item.code}</Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 6 }}>
            {item.code !== 'AUTOMATIC' && (
              <TouchableOpacity onPress={handleCopy} style={styles.copyBtn} activeOpacity={0.8}>
                <Ionicons name={copied ? 'checkmark-circle' : 'copy-outline'} size={13} color="#fff" />
                <Text style={styles.copyBtnText}>{copied ? 'Copied' : 'Copy'}</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity onPress={handleApply} style={styles.applyBtn} activeOpacity={0.8}>
              <Text style={styles.applyBtnText}>Use Now</Text>
              <Ionicons name="arrow-forward" size={12} color={Colors.primary} />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </LinearGradient>
  );
}

export default function OffersScreen() {
  const { colors } = useTheme();
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [promotions, setPromotions] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const unsubPromos = listenToActivePromotions('ALL', (pList) => {
      if (isMounted) {
        setPromotions(Array.isArray(pList) ? pList : []);
        setLoading(false);
      }
    });

    const unsubCoupons = listenToActiveCoupons('ALL', (cList) => {
      if (isMounted) {
        setCoupons(Array.isArray(cList) ? cList : []);
        setLoading(false);
      }
    });

    return () => {
      isMounted = false;
      unsubPromos();
      unsubCoupons();
    };
  }, []);

  // Normalize into single display list
  const allOffers = React.useMemo(() => {
    const pItems = promotions.map((p) => {
      const isPercent = (p.discountType || '').toUpperCase().includes('PERCENT');
      const discountNum = p.discountValue !== undefined ? p.discountValue : (p.discount !== undefined ? p.discount : (p.discountPercentage || 0));
      const discountStr = isPercent
        ? `${discountNum}%`
        : (p.freeDelivery ? 'FREE' : `₹${discountNum}`);
      const minOrderVal = p.minOrderValue !== undefined ? p.minOrderValue : p.minOrder;

      return {
        id: `promo_${p.id}`,
        isCoupon: false,
        title: p.title || p.name || 'Special Promotion',
        description: p.customerDescription || p.description || p.subtitle || '',
        code: p.code || 'AUTOMATIC',
        discount: discountStr,
        expiry: p.endDate ? new Date(p.endDate).toLocaleDateString() : 'Limited Time',
        minOrder: minOrderVal ? `Min ₹${minOrderVal}` : null,
        category: mapServiceToCategory(p.service || p.serviceType || p.targetService),
      };
    });

    const cItems = coupons.map((c) => {
      const isPercent = (c.discountType || '').toUpperCase().includes('PERCENT');
      const discountNum = c.discount !== undefined ? c.discount : (c.discountValue || 0);
      const discountStr = isPercent
        ? `${discountNum}%`
        : (c.discountType === 'FREE_DELIVERY' ? 'FREE' : `₹${discountNum}`);
      const minOrderVal = c.minOrder !== undefined ? c.minOrder : c.minOrderValue;

      return {
        id: `coupon_${c.id}`,
        isCoupon: true,
        title: c.name || c.title || c.code,
        description: c.description || c.subtitle || (isPercent ? `${discountNum}% discount on cart total` : `Flat ₹${discountNum} off`),
        code: (c.code || '').toUpperCase(),
        discount: discountStr,
        expiry: c.endDate ? new Date(c.endDate).toLocaleDateString() : 'Limited Time',
        minOrder: minOrderVal ? `Min ₹${minOrderVal}` : null,
        category: mapServiceToCategory(c.service || c.serviceType || c.targetService),
      };
    });

    return [...cItems, ...pItems];
  }, [promotions, coupons]);

  const filteredOffers = selectedCategory === 'All'
    ? allOffers
    : allOffers.filter((o) => o.category === 'All' || o.category === selectedCategory);

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.header}>
        <TouchableOpacity
          onPress={() => safeGoBack(router, '/(tabs)')}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back to Home"
          id="offers-back-btn"
        >
          <Ionicons name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <View style={{ flex: 1, marginLeft: 10 }}>
          <Text style={styles.headerTitle}>🔥 Exclusive Offers & Deals</Text>
          <Text style={styles.headerSubtitle}>Real-time promotions & verified discount codes</Text>
        </View>
        <GlobalCartButton testID="offers-cart-btn" />
      </LinearGradient>

      {/* Category Filter */}
      <View style={[styles.categoryFilter, { backgroundColor: colors.card }]}>
        {OFFER_CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat}
            onPress={() => setSelectedCategory(cat)}
            style={[styles.catBtn, selectedCategory === cat && styles.catBtnActive]}
          >
            <Text style={[styles.catBtnText, selectedCategory === cat && styles.catBtnTextActive]}>{cat}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Fetching available deals...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredOffers}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => <OfferCard item={item} />}
          ListEmptyComponent={
            <View style={{ alignItems: 'center', paddingTop: 60 }}>
              <Text style={{ fontSize: 48 }}>🏷️</Text>
              <Text style={[{ fontFamily: FontFamily.semiBold, fontSize: FontSize.lg, color: colors.text, marginTop: 16 }]}>
                No offers available right now
              </Text>
              <Text style={{ fontSize: FontSize.sm, color: '#64748B', marginTop: 4 }}>
                Check back soon for new promotions and coupon codes!
              </Text>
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.base,
    paddingVertical: Spacing.md,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#fff' },
  headerSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: 'rgba(255,255,255,0.85)',
    marginTop: 3,
  },
  categoryFilter: {
    flexDirection: 'row',
    gap: 8,
    padding: Spacing.base,
    ...Shadow.sm,
  },
  catBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  catBtnActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  catBtnText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary },
  catBtnTextActive: { color: '#fff', fontWeight: '700' },
  list: { padding: Spacing.base, gap: Spacing.md },
  centerContainer: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { marginTop: 10, color: '#64748B', fontSize: FontSize.sm },
  offerCard: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    overflow: 'hidden',
    position: 'relative',
    flexDirection: 'row',
    gap: 12,
    ...Shadow.md,
  },
  offerBg: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    backgroundColor: 'rgba(255,255,255,0.1)',
    top: -40,
    right: -20,
  },
  offerBg2: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.08)',
    bottom: -20,
    left: 60,
  },
  discountBadge: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  discountText: { fontFamily: FontFamily.black, fontSize: FontSize.base, color: '#fff' },
  discountOff: { fontFamily: FontFamily.bold, fontSize: 10, color: 'rgba(255,255,255,0.9)' },
  offerContent: { flex: 1 },
  offerHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  offerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#fff', flex: 1 },
  offerTypeBadge: {
    backgroundColor: 'rgba(0,0,0,0.2)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginLeft: 6,
  },
  offerTypeBadgeText: { color: '#fff', fontSize: 9, fontWeight: '800' },
  offerDesc: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: 'rgba(255,255,255,0.9)',
    marginTop: 2,
  },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 6 },
  offerMetaText: { fontFamily: FontFamily.regular, fontSize: 11, color: 'rgba(255,255,255,0.8)' },
  offerBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  codeBox: {
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.6)',
    borderStyle: 'dashed',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  codeText: { fontFamily: FontFamily.bold, fontSize: 11, color: '#fff', letterSpacing: 1 },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.25)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  copyBtnText: { fontFamily: FontFamily.semiBold, fontSize: 10, color: '#fff' },
  applyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#fff',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  applyBtnText: { fontFamily: FontFamily.bold, fontSize: 10, color: Colors.primary },
});
