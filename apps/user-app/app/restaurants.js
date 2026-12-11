import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { getRestaurants, isRestaurantCurrentlyOpen, listenToRestaurants } from '@fooddelivery/shared/services/restaurantService';
import { getFoodCategories } from '@fooddelivery/shared/services/categoryService';
import { listenToProducts } from '@fooddelivery/shared/services/catalogService';
import { resolveMerchantBannerImage } from '@fooddelivery/shared/services/imageResolver';
import LazyImage from '../components/ui/LazyImage';
import { RestaurantCardSkeleton } from '../components/ui/SkeletonLoader';
import GlobalCartButton from '../components/cart/GlobalCartButton';
import {
  getCachedData,
  setCachedData,
  hasCachedData,
  getCachedMerchant,
  setCachedMerchant,
  CACHE_KEYS,
} from '@fooddelivery/shared/services/cacheService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

function RestaurantItemCard({ item, onPress }) {
  const { colors } = useTheme();
  const openStatus = isRestaurantCurrentlyOpen(item);
  const bannerUri = resolveMerchantBannerImage(item);

  return (
    <TouchableOpacity onPress={() => onPress(item)} style={[styles.card, { backgroundColor: colors.card }]} activeOpacity={0.92}>
      <View style={styles.cardImageWrap}>
        <LazyImage source={{ uri: bannerUri }} style={styles.cardImage} width={400} quality={75} resizeMode="cover" />
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.7)']} style={styles.cardGradient} />
        {item.offer && (
          <View style={styles.offerBadge}>
            <Text style={styles.offerBadgeText}>{item.offer}</Text>
          </View>
        )}
        <View style={[styles.statusChip, { backgroundColor: openStatus.isOpen ? Colors.success : Colors.error }]}>
          <Text style={styles.statusText}>{openStatus.statusText}</Text>
        </View>
      </View>
      <View style={styles.cardBody}>
        <View style={styles.cardTitleRow}>
          <Text style={[styles.cardName, { color: colors.text }]} numberOfLines={1}>{item.name}</Text>
          <View style={[styles.vegDotWrap, { borderColor: item.isVeg ? Colors.success : Colors.error }]}>
            <View style={[styles.vegDot, { backgroundColor: item.isVeg ? Colors.success : Colors.error }]} />
          </View>
        </View>
        <Text style={styles.cuisineText} numberOfLines={1}>{item.cuisine || 'Multi-cuisine'}</Text>
        <View style={styles.metaRow}>
          <View style={styles.metaBadge}>
            <Ionicons name="star" size={13} color={Colors.warning} />
            <Text style={styles.metaBadgeText}>{item.rating || '4.2'} ({item.reviewCount || '50+'})</Text>
          </View>
          <View style={styles.metaBadge}>
            <Ionicons name="time-outline" size={13} color={Colors.textSecondary} />
            <Text style={styles.metaText}>{item.deliveryTime || '25-35 min'}</Text>
          </View>
          <View style={styles.metaBadge}>
            <Ionicons name="location-outline" size={13} color={Colors.textSecondary} />
            <Text style={styles.metaText}>{item.distance || '1.5 km'}</Text>
          </View>
        </View>
        {item.minOrder ? (
          <Text style={styles.minOrderText}>Min. Order: ₹{item.minOrder}</Text>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

export default function RestaurantsScreen() {
  const { colors } = useTheme();
  const [restaurants, setRestaurants] = useState(() => getCachedData(CACHE_KEYS.RESTAURANTS) || []);
  const [categories, setCategories] = useState(() => getCachedData(CACHE_KEYS.CATEGORIES) || []);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [vegOnly, setVegOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(() => !hasCachedData(CACHE_KEYS.RESTAURANTS));
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let isMounted = true;

    // 1. Categories sync
    if (!hasCachedData(CACHE_KEYS.CATEGORIES)) {
      getFoodCategories().then((catList) => {
        if (!isMounted) return;
        const valid = (catList || []).filter((c) => c.isActive !== false);
        setCategories(valid);
        setCachedData(CACHE_KEYS.CATEGORIES, valid);
      }).catch(() => {});
    }

    // 2. Realtime Restaurants stream
    const unsub = listenToRestaurants((rList) => {
      if (!isMounted) return;
      const active = (rList || []).filter((r) => (r.status === 'active' || r.isActive === true) && r.status !== 'inactive');
      setRestaurants(active);
      setCachedData(CACHE_KEYS.RESTAURANTS, active);
      setLoading(false);
    });

    // 3. Pre-warm products stream in background for instant Frame 0 restaurant menu opening
    const unsubProducts = listenToProducts((pList) => {
      if (!isMounted) return;
      const valid = Array.isArray(pList) ? pList : [];
      setCachedData(CACHE_KEYS.ALL_PRODUCTS, valid);
    });

    return () => {
      isMounted = false;
      unsub();
      if (typeof unsubProducts === 'function') unsubProducts();
    };
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    try {
      const [restList, catList] = await Promise.all([
        getRestaurants(),
        getFoodCategories(),
      ]);
      const active = (restList || []).filter((r) => (r.status === 'active' || r.isActive === true) && r.status !== 'inactive');
      const activeCats = (catList || []).filter((c) => c.isActive !== false);
      setRestaurants(active);
      setCategories(activeCats);
      setCachedData(CACHE_KEYS.RESTAURANTS, active);
      setCachedData(CACHE_KEYS.CATEGORIES, activeCats);
    } catch (e) {
    } finally {
      setRefreshing(false);
    }
  };

  // Filter restaurants
  const filtered = restaurants.filter((r) => {
    if (vegOnly && !r.isVeg) return false;
    if (selectedCategory && !(r.cuisine || '').toLowerCase().includes(selectedCategory.toLowerCase())) {
      return false;
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchName = (r.name || '').toLowerCase().includes(q);
      const matchCuisine = (r.cuisine || '').toLowerCase().includes(q);
      const matchArea = (r.area || '').toLowerCase().includes(q);
      if (!matchName && !matchCuisine && !matchArea) return false;
    }
    return true;
  });

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.card }]}>
        <TouchableOpacity
          onPress={() => safeGoBack(router, '/(tabs)')}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          id="restaurants-back-btn"
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Restaurants & Food</Text>
          <Text style={styles.headerSubtitle}>{filtered.length} places available near you</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity
            onPress={() => setVegOnly(!vegOnly)}
            style={[styles.vegFilterBtn, vegOnly && styles.vegFilterBtnActive]}
          >
            <View style={[styles.vegDotWrap, { borderColor: Colors.success, width: 14, height: 14 }]}>
              <View style={[styles.vegDot, { backgroundColor: Colors.success, width: 6, height: 6 }]} />
            </View>
            <Text style={[styles.vegFilterText, vegOnly && { color: Colors.success, fontFamily: FontFamily.bold }]}>
              Veg Only
            </Text>
          </TouchableOpacity>
          <GlobalCartButton testID="restaurants-cart-btn" />
        </View>
      </View>

      {/* Search Input */}
      <View style={[styles.searchWrap, { backgroundColor: colors.card }]}>
        <Ionicons name="search" size={18} color={Colors.textSecondary} style={{ marginRight: 8 }} />
        <TextInput
          style={[styles.searchInput, { color: colors.text }]}
          placeholder="Search restaurants, cuisines..."
          placeholderTextColor={Colors.textSecondary}
          value={search}
          onChangeText={setSearch}
        />
        {search ? (
          <TouchableOpacity onPress={() => setSearch('')} style={{ padding: 4 }}>
            <Ionicons name="close-circle" size={18} color={Colors.textSecondary} />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Cuisine Categories Pills */}
      {categories.length > 0 && (
        <View style={styles.categoriesBar}>
          <FlatList
            data={[{ id: 'all', name: 'All', emoji: '🍽' }, ...categories]}
            keyExtractor={(item) => item.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: Spacing.base, gap: 8 }}
            renderItem={({ item }) => {
              const isSelected = (!selectedCategory && item.id === 'all') || selectedCategory === item.name;
              return (
                <TouchableOpacity
                  onPress={() => setSelectedCategory(item.id === 'all' ? null : item.name)}
                  style={[styles.catPill, isSelected && styles.catPillActive]}
                >
                  <Text style={styles.catEmoji}>{item.emoji || '🍴'}</Text>
                  <Text style={[styles.catText, isSelected && styles.catTextActive]}>{item.name}</Text>
                </TouchableOpacity>
              );
            }}
          />
        </View>
      )}

      {/* Restaurant List */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />}
        ListEmptyComponent={() => (
          <View style={styles.emptyWrap}>
            {loading ? (
              <View style={{ width: '100%', gap: 16 }}>
                {[1, 2, 3].map(i => <RestaurantCardSkeleton key={i} />)}
              </View>
            ) : (
              <>
                <Ionicons name="restaurant-outline" size={56} color={Colors.textSecondary} />
                <Text style={[styles.emptyTitle, { color: colors.text }]}>No restaurants found</Text>
                <Text style={styles.emptyDesc}>Try adjusting your filters or search keywords.</Text>
                {(selectedCategory || vegOnly || search) && (
                  <TouchableOpacity
                    onPress={() => { setSelectedCategory(null); setVegOnly(false); setSearch(''); }}
                    style={styles.clearFiltersBtn}
                  >
                    <Text style={styles.clearFiltersText}>Reset Filters</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </View>
        )}
        renderItem={({ item }) => (
          <RestaurantItemCard
            item={item}
            onPress={(r) => {
              const t0 = Date.now();
              console.log(`[PERF_TIMING] T0_TAP_START id=${r.id} name=${r.name} t0=${t0}`);
              setCachedMerchant(r.id, r);
              const t1 = Date.now();
              console.log(`[PERF_TIMING] T1_ROUTER_PUSH id=${r.id} t1=${t1} (T1-T0=${t1 - t0}ms)`);
              router.push({
                pathname: `/restaurant/${r.id}`,
                params: {
                  id: r.id,
                  _t0: String(t0),
                  _t1: String(t1),
                },
              });
            }}
          />
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    gap: 12,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg },
  headerSubtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary },
  vegFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#fff',
  },
  vegFilterBtnActive: {
    borderColor: Colors.success,
    backgroundColor: 'rgba(76,175,80,0.08)',
  },
  vegFilterText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: Spacing.base,
    marginTop: Spacing.xs,
    marginBottom: Spacing.xs,
    paddingHorizontal: 12,
    height: 44,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  searchInput: { flex: 1, fontFamily: FontFamily.regular, fontSize: FontSize.sm },
  categoriesBar: { paddingVertical: 8 },
  catPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  catPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  catEmoji: { fontSize: 14 },
  catText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.text },
  catTextActive: { color: '#fff', fontFamily: FontFamily.bold },
  listContent: { padding: Spacing.base, paddingBottom: 40, gap: 14 },
  card: {
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    ...Shadow.md,
  },
  cardImageWrap: { position: 'relative', width: '100%', height: 160 },
  cardImage: { width: '100%', height: '100%' },
  cardGradient: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 60 },
  offerBadge: {
    position: 'absolute', top: 10, right: 10,
    backgroundColor: Colors.success, borderRadius: BorderRadius.full,
    paddingHorizontal: 8, paddingVertical: 3,
  },
  offerBadgeText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: '#fff' },
  statusChip: {
    position: 'absolute', bottom: 10, left: 10,
    paddingHorizontal: 8, paddingVertical: 3, borderRadius: BorderRadius.full,
  },
  statusText: { fontFamily: FontFamily.semiBold, fontSize: 10, color: '#fff' },
  cardBody: { padding: 12 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  cardName: { fontFamily: FontFamily.bold, fontSize: FontSize.base, flex: 1 },
  vegDotWrap: { width: 16, height: 16, borderRadius: 2, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
  vegDot: { width: 8, height: 8, borderRadius: 4 },
  cuisineText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, marginBottom: 8 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  metaBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaBadgeText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.xs, color: Colors.text },
  metaText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary },
  minOrderText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 6 },
  emptyWrap: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, marginTop: 12, marginBottom: 4 },
  emptyDesc: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, textAlign: 'center', marginBottom: 16 },
  clearFiltersBtn: {
    backgroundColor: Colors.primary, paddingHorizontal: 16, paddingVertical: 8,
    borderRadius: BorderRadius.full,
  },
  clearFiltersText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: '#fff' },
});
