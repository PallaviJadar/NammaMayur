import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  RefreshControl,
  ActivityIndicator,
  ScrollView,
  Dimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { useCart } from '../context/CartContext';
import GlobalCartButton from '../components/cart/GlobalCartButton';
import Haptics from '../utils/haptics.js';
import LazyImage from '../components/ui/LazyImage';
import { RestaurantCardSkeleton } from '../components/ui/SkeletonLoader';
import {
  getMerchants,
  listenToMerchants,
  isMerchantOpen,
  isShopOrLocalBusiness,
  BUSINESS_TYPES,
  SHOP_CATEGORIES,
} from '@fooddelivery/shared/services/merchantService';
import { resolveMerchantBannerImage } from '@fooddelivery/shared/services/imageResolver';
import {
  getCachedData,
  setCachedData,
  hasCachedData,
  CACHE_KEYS,
} from '@fooddelivery/shared/services/cacheService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

const { width } = Dimensions.get('window');

// Category to Emoji & Fallback Image Map
const CATEGORY_META = {
  'Clothing & Fashion': {
    emoji: '👗',
    fallback: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=500&q=75',
  },
  'Electronics & Mobiles': {
    emoji: '📱',
    fallback: 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?auto=format&fit=crop&w=500&q=75',
  },
  'Bakery & Confectionery': {
    emoji: '🥐',
    fallback: 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=500&q=75',
  },
  'Stationery & Books': {
    emoji: '📚',
    fallback: 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=500&q=75',
  },
  'Footwear & Accessories': {
    emoji: '👟',
    fallback: 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=500&q=75',
  },
  'Hardware & Tools': {
    emoji: '🛠️',
    fallback: 'https://images.unsplash.com/photo-1581783342308-f792dbdd27c5?auto=format&fit=crop&w=500&q=75',
  },
  'Gift Shop & Toys': {
    emoji: '🎁',
    fallback: 'https://images.unsplash.com/photo-1513885535751-8b9238bd345a?auto=format&fit=crop&w=500&q=75',
  },
  'Grocery & Supermarket': {
    emoji: '🛒',
    fallback: 'https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&w=500&q=75',
  },
  'Other Local Retail': {
    emoji: '🏪',
    fallback: 'https://images.unsplash.com/photo-1472851294608-062f824d29cc?auto=format&fit=crop&w=500&q=75',
  },
  'Default': {
    emoji: '🏪',
    fallback: 'https://images.unsplash.com/photo-1472851294608-062f824d29cc?auto=format&fit=crop&w=500&q=75',
  },
};

// Compact Modern Shop Card Component
function ShopItemCard({ item, onPress }) {
  const { colors } = useTheme();
  const isOpen = isMerchantOpen(item);
  const meta = CATEGORY_META[item.category] || CATEGORY_META.Default;
  const imageUrl = resolveMerchantBannerImage(item);

  return (
    <TouchableOpacity
      onPress={() => onPress(item)}
      style={[styles.shopCard, { backgroundColor: colors.card }, Shadow.sm]}
      activeOpacity={0.92}
      id={`shop-card-${item.id || item.merchantId}`}
    >
      {/* Shop Image with Gradient & Badges */}
      <View style={styles.cardImageWrap}>
        <LazyImage
          source={{ uri: imageUrl }}
          style={styles.cardImage}
          width={400}
          quality={75}
          resizeMode="cover"
        />
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.72)']}
          style={styles.cardGradient}
        />

        {/* Category Pill on Image */}
        <View style={styles.categoryBadge}>
          <Text style={styles.categoryBadgeText}>
            {meta.emoji} {item.category || 'Local Shop'}
          </Text>
        </View>

        {/* Open / Closed Status Chip */}
        <View
          style={[
            styles.statusChip,
            { backgroundColor: isOpen ? 'rgba(21, 128, 61, 0.92)' : 'rgba(220, 38, 38, 0.92)' },
          ]}
        >
          <View
            style={[
              styles.statusDot,
              { backgroundColor: isOpen ? '#4ADE80' : '#FCA5A5' },
            ]}
          />
          <Text style={styles.statusText}>{isOpen ? 'Open Now' : 'Closed'}</Text>
        </View>
      </View>

      {/* Shop Info Body */}
      <View style={styles.cardBody}>
        <View style={styles.cardTitleRow}>
          <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
            {item.name}
          </Text>
          {item.isVerified !== false && (
            <View style={styles.verifiedBadge}>
              <Ionicons name="shield-checkmark" size={13} color={Colors.primary} />
            </View>
          )}
        </View>

        {item.description ? (
          <Text style={[styles.cardDesc, { color: colors.textSecondary }]} numberOfLines={1}>
            {item.description}
          </Text>
        ) : null}

        {/* Meta Row: Rating, Locality, Delivery Time */}
        <View style={styles.metaRow}>
          <View style={styles.ratingBadge}>
            <Ionicons name="star" size={12} color="#F59E0B" />
            <Text style={styles.ratingText}>{item.rating || '4.5'}</Text>
            <Text style={styles.reviewCountText}>({item.reviewCount || '15+'})</Text>
          </View>

          <View style={styles.metaDivider} />

          <View style={styles.metaBadge}>
            <Ionicons name="location-outline" size={13} color={Colors.textSecondary} />
            <Text style={styles.metaText} numberOfLines={1}>
              {item.area || item.city || 'Banahatti'}
            </Text>
          </View>

          <View style={styles.metaDivider} />

          <View style={styles.metaBadge}>
            <Ionicons name="time-outline" size={13} color={Colors.textSecondary} />
            <Text style={styles.metaText}>
              {item.deliveryTime || '20-35 min'}
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

/**
 * Filter for active Local Shops & eligible local retail businesses (excluding restaurants & meat)
 */
export function isEligibleShopMerchant(m) {
  if (!m) return false;
  if (m.status === 'inactive' || m.isActive === false) return false;
  return isShopOrLocalBusiness(m) || m.businessType === BUSINESS_TYPES.SHOP;
}

export default function ShopsScreen() {
  const { colors, isDark } = useTheme();
  const { selectedAddress } = useCart();
  const params = useLocalSearchParams();

  const [shops, setShops] = useState(() => getCachedData(CACHE_KEYS.MERCHANTS)?.filter(isEligibleShopMerchant) || []);
  const [loading, setLoading] = useState(() => !hasCachedData(CACHE_KEYS.MERCHANTS));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState(params.category || 'All');

  // Delivery Location Display
  const locationText = selectedAddress?.area || selectedAddress?.address || 'Rabkavi Banhatti';

  // 1. Realtime Firestore Listener for Shop updates
  useEffect(() => {
    let isMounted = true;

    const unsubscribe = listenToMerchants((allMerchants) => {
      if (!isMounted) return;
      const shopMerchants = (allMerchants || []).filter(isEligibleShopMerchant);
      setShops(shopMerchants);
      setCachedData(CACHE_KEYS.MERCHANTS, allMerchants);
      setLoading(false);
    });

    return () => {
      isMounted = false;
      unsubscribe();
    };
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      setError(null);
      const data = await getMerchants();
      const active = (data || []).filter(isEligibleShopMerchant);
      setShops(active);
      setCachedData(CACHE_KEYS.MERCHANTS, data);
    } catch (err) {
      console.warn('[ShopsScreen] Error fetching shops:', err?.message);
    } finally {
      setRefreshing(false);
    }
  }, []);

  // 3. Filter shops by Search and Category
  const filteredShops = useMemo(() => {
    return shops.filter((shop) => {
      // Category Match
      const selectedLower = (selectedCategory || 'All').toLowerCase();
      const matchesCategory =
        selectedCategory === 'All' ||
        (typeof shop.category === 'string' && shop.category.toLowerCase() === selectedLower) ||
        (Array.isArray(shop.categories) &&
          shop.categories.some((c) => typeof c === 'string' && (c.toLowerCase() === selectedLower || c.toLowerCase().includes(selectedLower))));

      // Search Query Match (Name, Category, Locality, Area)
      const q = (searchQuery || '').trim().toLowerCase();
      const matchesQuery =
        !q ||
        (typeof shop.name === 'string' && shop.name.toLowerCase().includes(q)) ||
        (typeof shop.category === 'string' && shop.category.toLowerCase().includes(q)) ||
        (Array.isArray(shop.categories) && shop.categories.some((c) => typeof c === 'string' && c.toLowerCase().includes(q))) ||
        (typeof shop.area === 'string' && shop.area.toLowerCase().includes(q)) ||
        (typeof shop.address === 'string' && shop.address.toLowerCase().includes(q)) ||
        (typeof shop.city === 'string' && shop.city.toLowerCase().includes(q));

      return matchesCategory && matchesQuery;
    });
  }, [shops, selectedCategory, searchQuery]);

  const handleShopPress = (shop) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const shopId = shop.id || shop.merchantId;
    router.push({
      pathname: `/shop/${shopId}`,
      params: { id: shopId, name: shop.name, category: shop.category || 'Local Shop' },
    });
  };

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    safeGoBack(router, '/(tabs)');
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* ─── A. TOP HEADER ────────────────────────────────────────────── */}
      <SafeAreaView edges={['top']} style={[styles.headerSafe, { backgroundColor: colors.card }, Shadow.sm]}>
        <View style={styles.headerRow}>
          <TouchableOpacity
            onPress={handleBack}
            style={[styles.backBtn, { backgroundColor: isDark ? '#1F2937' : '#F3F4F6' }]}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            id="shops-back-btn"
          >
            <Ionicons name="arrow-back" size={20} color={colors.text} />
          </TouchableOpacity>

          <View style={styles.headerTitleWrap}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Local Shops</Text>
            <View style={styles.locationSubRow}>
              <Ionicons name="location-sharp" size={12} color={Colors.primary} />
              <Text style={styles.headerSubtitle} numberOfLines={1}>
                {locationText}
              </Text>
            </View>
          </View>

          <GlobalCartButton testID="shops-cart-btn" />
        </View>

        {/* ─── B. SEARCH BAR ─────────────────────────────────────────── */}
        <View style={styles.searchWrap}>
          <View style={[styles.searchBar, { backgroundColor: isDark ? '#1F2937' : '#F9FAFB', borderColor: colors.border }]}>
            <Ionicons name="search" size={18} color={Colors.primary} style={styles.searchIcon} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder="Search shops, stationery, clothing, gifts..."
              placeholderTextColor={colors.textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
              returnKeyType="search"
              clearButtonMode="while-editing"
              id="shops-search-input"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                style={styles.clearBtn}
                activeOpacity={0.7}
              >
                <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* ─── C. CATEGORY FILTER CHIPS ──────────────────────────────── */}
        <View style={styles.categoryScrollWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryScrollContent}
          >
            {/* 'All' Chip */}
            <TouchableOpacity
              onPress={() => {
                Haptics.selectionAsync();
                setSelectedCategory('All');
              }}
              style={[
                styles.categoryChip,
                selectedCategory === 'All'
                  ? styles.categoryChipActive
                  : [styles.categoryChipInactive, { backgroundColor: isDark ? '#1F2937' : '#FFFFFF', borderColor: colors.border }],
              ]}
              activeOpacity={0.7}
              id="shop-cat-all"
            >
              <Text
                style={[
                  styles.categoryChipText,
                  selectedCategory === 'All' ? styles.categoryChipTextActive : { color: colors.text },
                ]}
              >
                🛍️ All Shops
              </Text>
            </TouchableOpacity>

            {/* SHOP_CATEGORIES */}
            {SHOP_CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat;
              const meta = CATEGORY_META[cat] || CATEGORY_META.Default;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => {
                    Haptics.selectionAsync();
                    setSelectedCategory(isSelected ? 'All' : cat);
                  }}
                  style={[
                    styles.categoryChip,
                    isSelected
                      ? styles.categoryChipActive
                      : [styles.categoryChipInactive, { backgroundColor: isDark ? '#1F2937' : '#FFFFFF', borderColor: colors.border }],
                  ]}
                  activeOpacity={0.7}
                  id={`shop-cat-${cat.replace(/\s+/g, '-').toLowerCase()}`}
                >
                  <Text
                    style={[
                      styles.categoryChipText,
                      isSelected ? styles.categoryChipTextActive : { color: colors.text },
                    ]}
                  >
                    {meta.emoji} {cat}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </SafeAreaView>

      {/* ─── D. CONTENT BODY ──────────────────────────────────────────── */}
      {loading ? (
        <ScrollView contentContainerStyle={styles.loadingContainer}>
          <RestaurantCardSkeleton />
          <RestaurantCardSkeleton />
          <RestaurantCardSkeleton />
        </ScrollView>
      ) : error ? (
        <View style={styles.centerContainer}>
          <View style={styles.errorIconWrap}>
            <Ionicons name="alert-circle-outline" size={48} color="#EF4444" />
          </View>
          <Text style={[styles.errorTitle, { color: colors.text }]}>Couldn't Load Local Shops</Text>
          <Text style={styles.errorSubtitle}>{error}</Text>
          <View style={styles.errorActions}>
            <TouchableOpacity
              onPress={onRefresh}
              style={[styles.retryBtn, { backgroundColor: Colors.primary }]}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh" size={16} color="#fff" />
              <Text style={styles.retryBtnText}>Try Again</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.replace('/(tabs)')}
              style={[styles.homeBtn, { borderColor: colors.border }]}
              activeOpacity={0.8}
            >
              <Text style={[styles.homeBtnText, { color: colors.text }]}>Go Home</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : filteredShops.length === 0 ? (
        <ScrollView
          contentContainerStyle={styles.emptyContainer}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
        >
          <View style={styles.emptyCard}>
            <View style={styles.emptyIconCircle}>
              <Text style={{ fontSize: 44 }}>🏪</Text>
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {searchQuery || selectedCategory !== 'All'
                ? 'No matching shops found'
                : 'No local shops available yet'}
            </Text>
            <Text style={styles.emptySubtitle}>
              {searchQuery || selectedCategory !== 'All'
                ? 'Try adjusting your search or switching to another category.'
                : 'New neighbourhood stores and retail shops will appear here soon.'}
            </Text>

            {searchQuery || selectedCategory !== 'All' ? (
              <TouchableOpacity
                onPress={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                }}
                style={[styles.exploreBtn, { backgroundColor: Colors.primary }]}
                activeOpacity={0.8}
                id="shops-clear-filter-btn"
              >
                <Text style={styles.exploreBtnText}>Clear Filters</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={() => router.push('/restaurants')}
                style={[styles.exploreBtn, { backgroundColor: Colors.primary }]}
                activeOpacity={0.8}
                id="shops-explore-services-btn"
              >
                <Text style={styles.exploreBtnText}>Explore Food Delivery</Text>
              </TouchableOpacity>
            )}
          </View>
        </ScrollView>
      ) : (
        <FlatList
          data={filteredShops}
          keyExtractor={(item) => item.id || item.merchantId}
          renderItem={({ item }) => <ShopItemCard item={item} onPress={handleShopPress} />}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Colors.primary}
              colors={[Colors.primary]}
            />
          }
          ListHeaderComponent={
            <View style={styles.listHeader}>
              <Text style={[styles.resultsCount, { color: colors.textSecondary }]}>
                Showing {filteredShops.length} {filteredShops.length === 1 ? 'neighbourhood shop' : 'neighbourhood shops'}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  headerSafe: {
    paddingBottom: Spacing.xs,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    gap: Spacing.sm,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitleWrap: {
    flex: 1,
  },
  headerTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    lineHeight: 22,
  },
  locationSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 1,
  },
  headerSubtitle: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },
  cartBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
  },

  searchWrap: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.xs,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm,
    height: 42,
  },
  searchIcon: {
    marginRight: 6,
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    paddingVertical: 0,
  },
  clearBtn: {
    padding: 4,
  },

  categoryScrollWrap: {
    marginTop: 4,
    paddingBottom: 6,
  },
  categoryScrollContent: {
    paddingHorizontal: Spacing.base,
    gap: 8,
  },
  categoryChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  categoryChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  categoryChipInactive: {
    borderColor: '#E5E7EB',
  },
  categoryChipText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
  },
  categoryChipTextActive: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
  },

  listContent: {
    padding: Spacing.base,
    paddingTop: Spacing.xs,
    gap: Spacing.base,
  },
  listHeader: {
    paddingVertical: 4,
  },
  resultsCount: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
  },

  shopCard: {
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.06)',
  },
  cardImageWrap: {
    width: '100%',
    height: 155,
    position: 'relative',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  cardGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 70,
  },
  categoryBadge: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    backgroundColor: 'rgba(0,0,0,0.65)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
  },
  categoryBadgeText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
  },
  statusChip: {
    position: 'absolute',
    top: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 10,
  },

  cardBody: {
    padding: Spacing.base,
    gap: 4,
  },
  cardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  cardTitle: {
    flex: 1,
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
  },
  verifiedBadge: {
    backgroundColor: 'rgba(21, 128, 61, 0.10)',
    padding: 3,
    borderRadius: 10,
  },
  cardDesc: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
  },

  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  ratingText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#D97706',
  },
  reviewCountText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },
  metaDivider: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#D1D5DB',
  },
  metaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  metaText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },

  loadingContainer: {
    padding: Spacing.base,
    gap: Spacing.base,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
    gap: Spacing.sm,
  },
  errorIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  errorTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    textAlign: 'center',
  },
  errorSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
  },
  errorActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  homeBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  homeBtnText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
  },

  emptyContainer: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
  },
  emptyCard: {
    alignItems: 'center',
    maxWidth: 320,
    gap: Spacing.xs,
  },
  emptyIconCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: 'rgba(21, 128, 61, 0.08)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  emptyTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Spacing.md,
  },
  exploreBtn: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: BorderRadius.full,
    ...Shadow.sm,
  },
  exploreBtnText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
});
