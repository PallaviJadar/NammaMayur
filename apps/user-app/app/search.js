import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  ScrollView,
  TouchableOpacity,
  Animated,
  Image,
  ActivityIndicator,
  Platform,
  Dimensions,
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { getRestaurants, isRestaurantCurrentlyOpen } from '@fooddelivery/shared/services/restaurantService';
import { getMerchants, isMerchantOpen, isShopOrLocalBusiness, BUSINESS_TYPES } from '@fooddelivery/shared/services/merchantService';
import { resolveMerchantBannerImage } from '@fooddelivery/shared/services/imageResolver';
import { getProducts, isItemDisabled, isProductOutOfStock } from '@fooddelivery/shared/services/catalogService';
import GlobalCartButton from '../components/cart/GlobalCartButton';
import LazyImage from '../components/ui/LazyImage';
import Haptics from '../utils/haptics.js';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import {
  getCachedData,
  setCachedData,
  hasCachedData,
  CACHE_KEYS,
} from '@fooddelivery/shared/services/cacheService';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const RECENT_SEARCHES = ['Biryani', 'Chicken', 'Milk', 'Eggs', 'Rice', 'Pizza'];
const POPULAR_SEARCHES = [
  { label: '🍛 Biryani', query: 'Biryani' },
  { label: '🍕 Pizza', query: 'Pizza' },
  { label: '🥛 Milk & Dairy', query: 'Milk' },
  { label: '🥩 Fresh Chicken', query: 'Chicken' },
  { label: '🥚 Farm Eggs', query: 'Eggs' },
  { label: '🥘 Thali', query: 'Thali' },
  { label: '🍔 Burger', query: 'Burger' },
  { label: '🧃 Juices', query: 'Juice' },
];

/**
 * Authoritative Store / Merchant image resolution
 */
export function getStoreImageUri(store) {
  if (!store) return null;
  return resolveMerchantBannerImage(store);
}

/**
 * Authoritative Product / Dish image resolution
 */
export function getProductImageUri(product) {
  if (!product) return null;
  const uri =
    product.image ||
    product.imageUrl ||
    product.photoURL ||
    product.thumbnail ||
    product.banner ||
    product.bannerImage;
  if (typeof uri === 'string' && uri.trim().length > 0) {
    return uri.trim();
  }
  return null;
}

export default function SearchScreen() {
  const { colors, isDark } = useTheme();
  const [query, setQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState('ALL'); // 'ALL' | 'RESTAURANTS' | 'SHOPS' | 'GROCERY' | 'MEAT' | 'DISHES' | 'PRODUCTS'
  const [recentSearches, setRecentSearches] = useState(RECENT_SEARCHES);
  const [allRestaurants, setAllRestaurants] = useState(() => getCachedData(CACHE_KEYS.RESTAURANTS) || []);
  const [allMerchants, setAllMerchants] = useState(() => getCachedData(CACHE_KEYS.MERCHANTS) || []);
  const [allProducts, setAllProducts] = useState(() => getCachedData(CACHE_KEYS.ALL_PRODUCTS) || []);
  const [loading, setLoading] = useState(() => !hasCachedData(CACHE_KEYS.RESTAURANTS) && !hasCachedData(CACHE_KEYS.ALL_PRODUCTS));

  const inputRef = useRef(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    inputRef.current?.focus();
    Animated.timing(fadeAnim, {
      toValue: 1,
      duration: 250,
      useNativeDriver: Platform.OS !== 'web',
    }).start();

    // Fetch live data from Firestore
    Promise.all([getRestaurants(), getMerchants(), getProducts()])
      .then(([restList, merchList, prodList]) => {
        if (restList) {
          setAllRestaurants(restList);
          setCachedData(CACHE_KEYS.RESTAURANTS, restList);
        }
        if (merchList) {
          setAllMerchants(merchList);
          setCachedData(CACHE_KEYS.MERCHANTS, merchList);
        }
        if (prodList) {
          setAllProducts(prodList);
          setCachedData(CACHE_KEYS.ALL_PRODUCTS, prodList);
        }
      })
      .catch((err) => console.warn('[Search] Error loading live items:', err?.message))
      .finally(() => setLoading(false));
  }, []);

  const handleSearchChange = (text) => {
    setQuery(text);
  };

  const clearSearch = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setQuery('');
    setActiveFilter('ALL');
  };

  const handleSelectRecentOrPopular = (searchTerm) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setQuery(searchTerm);
  };

  const handleSubmit = (searchQuery) => {
    const q = (searchQuery || query).trim();
    if (!q) return;
    if (!recentSearches.includes(q)) {
      setRecentSearches((prev) => [q, ...prev.slice(0, 5)]);
    }
  };

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    safeGoBack(router, '/(tabs)');
  };

  // Combine merchant pools deduplicating by ID
  const storePool = useMemo(() => {
    const map = new Map();
    (allMerchants || []).forEach((m) => {
      if (m && m.id) map.set(m.id, m);
    });
    (allRestaurants || []).forEach((r) => {
      if (r && r.id && !map.has(r.id)) map.set(r.id, r);
    });
    return Array.from(map.values());
  }, [allMerchants, allRestaurants]);

  // Categorize Filtered Results
  const searchResults = useMemo(() => {
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) {
      return {
        restaurants: [],
        shops: [],
        groceryStores: [],
        meatStores: [],
        dishes: [],
        shopProducts: [],
        groceryProducts: [],
        meatProducts: [],
        total: 0,
      };
    }

    // 1. Filter Matching Stores
    const matchedStores = storePool.filter((s) => {
      const name = (s.name || '').toLowerCase();
      const cuisine = (s.cuisine || '').toLowerCase();
      const category = (s.category || '').toLowerCase();
      const area = (s.area || '').toLowerCase();
      const address = (s.address || '').toLowerCase();
      return (
        name.includes(trimmed) ||
        cuisine.includes(trimmed) ||
        category.includes(trimmed) ||
        area.includes(trimmed) ||
        address.includes(trimmed)
      );
    });

    const restaurants = [];
    const shops = [];
    const groceryStores = [];
    const meatStores = [];

    matchedStores.forEach((s) => {
      const bType = (s.businessType || '').toUpperCase();
      const sId = s.id || '';
      if (bType === BUSINESS_TYPES.GROCERY || sId.startsWith('mch_groc_')) {
        groceryStores.push(s);
      } else if (bType === BUSINESS_TYPES.MEAT_AND_EGGS || sId.startsWith('mch_meat_')) {
        meatStores.push(s);
      } else if (isShopOrLocalBusiness(s)) {
        shops.push(s);
      } else {
        // Default to Restaurant
        restaurants.push(s);
      }
    });

    // 2. Filter Matching Products / Dishes
    const matchedProducts = (allProducts || []).filter((p) => {
      const name = (p.name || '').toLowerCase();
      const desc = (p.description || '').toLowerCase();
      const cat = (p.category || '').toLowerCase();
      const mName = (p.merchantName || '').toLowerCase();
      return (
        name.includes(trimmed) ||
        desc.includes(trimmed) ||
        cat.includes(trimmed) ||
        mName.includes(trimmed)
      );
    });

    const dishes = [];
    const shopProducts = [];
    const groceryProducts = [];
    const meatProducts = [];

    matchedProducts.forEach((p) => {
      const m = storePool.find((s) => s.id === p.merchantId);
      const bType = ((m && m.businessType) || p.productType || '').toUpperCase();
      const mId = p.merchantId || (m && m.id) || '';

      if (bType === BUSINESS_TYPES.GROCERY || mId.startsWith('mch_groc_') || p.productType === 'GROCERY') {
        groceryProducts.push({ ...p, store: m });
      } else if (bType === BUSINESS_TYPES.MEAT_AND_EGGS || mId.startsWith('mch_meat_') || p.productType === 'MEAT_AND_EGGS') {
        meatProducts.push({ ...p, store: m });
      } else if (
        bType === BUSINESS_TYPES.SHOP ||
        bType === BUSINESS_TYPES.OTHER ||
        bType === 'OTHER' ||
        bType === 'LOCAL_BUSINESS' ||
        mId.startsWith('mch_shop_') ||
        p.productType === 'SHOP' ||
        (m && isShopOrLocalBusiness(m))
      ) {
        shopProducts.push({ ...p, store: m });
      } else {
        // Food / Restaurant Dish
        dishes.push({ ...p, store: m });
      }
    });

    const total =
      restaurants.length +
      shops.length +
      groceryStores.length +
      meatStores.length +
      dishes.length +
      shopProducts.length +
      groceryProducts.length +
      meatProducts.length;

    return {
      restaurants,
      shops,
      groceryStores,
      meatStores,
      dishes,
      shopProducts,
      groceryProducts,
      meatProducts,
      total,
    };
  }, [query, storePool, allProducts]);

  // Route resolver strictly respecting service boundaries
  const handleStorePress = (store, fallbackType = 'RESTAURANT') => {
    handleSubmit();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const bType = (store.businessType || fallbackType).toUpperCase();
    const sId = store.id || '';

    if (bType === BUSINESS_TYPES.GROCERY || sId.startsWith('mch_groc_')) {
      router.push({ pathname: `/shop/${sId}`, params: store });
    } else if (bType === BUSINESS_TYPES.MEAT_AND_EGGS || sId.startsWith('mch_meat_')) {
      router.push({ pathname: `/shop/${sId}`, params: store });
    } else if (isShopOrLocalBusiness(store)) {
      router.push({ pathname: `/shop/${sId}`, params: store });
    } else {
      router.push({ pathname: `/restaurant/${sId}`, params: store });
    }
  };

  const handleProductPress = (product) => {
    handleSubmit();
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const store = product.store || storePool.find((s) => s.id === product.merchantId) || {
      id: product.merchantId,
      name: product.merchantName || 'Store',
    };

    const bType = ((store && store.businessType) || product.productType || '').toUpperCase();
    const mId = product.merchantId || (store && store.id) || '';

    // NEVER route retail/grocery/meat to /restaurant/[id]
    if (bType === BUSINESS_TYPES.GROCERY || mId.startsWith('mch_groc_') || product.productType === 'GROCERY') {
      router.push({ pathname: `/shop/${mId}`, params: store });
    } else if (bType === BUSINESS_TYPES.MEAT_AND_EGGS || mId.startsWith('mch_meat_') || product.productType === 'MEAT_AND_EGGS') {
      router.push({ pathname: `/shop/${mId}`, params: store });
    } else if (
      bType === BUSINESS_TYPES.SHOP ||
      bType === BUSINESS_TYPES.OTHER ||
      bType === 'OTHER' ||
      bType === 'LOCAL_BUSINESS' ||
      mId.startsWith('mch_shop_') ||
      product.productType === 'SHOP' ||
      isShopOrLocalBusiness(store)
    ) {
      router.push({ pathname: `/shop/${mId}`, params: store });
    } else {
      router.push({ pathname: `/restaurant/${mId}`, params: store });
    }
  };

  // Helper to determine if a store is open
  const checkStoreOpen = (store) => {
    if (!store) return false;
    const bType = (store.businessType || '').toUpperCase();
    if (bType === 'RESTAURANT' || (!bType && !store.id?.startsWith('mch_'))) {
      return isRestaurantCurrentlyOpen(store);
    }
    return isMerchantOpen(store);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top', 'left', 'right']}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      {/* ── 1. Top Search Header ── */}
      <View style={[styles.header, { backgroundColor: colors.card }, Shadow.sm]}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityLabel="Go back"
          accessibilityRole="button"
          id="search-back-btn"
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>

        <View style={[styles.searchBar, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F3F4F6', borderColor: colors.border }]}>
          <Ionicons name="search" size={18} color={Colors.primary} />
          <TextInput
            ref={inputRef}
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search restaurants, shops, groceries & products..."
            placeholderTextColor={colors.textSecondary}
            value={query}
            onChangeText={handleSearchChange}
            onSubmitEditing={() => handleSubmit()}
            returnKeyType="search"
            autoCorrect={false}
            accessibilityLabel="Search input field"
            accessibilityRole="search"
            id="search-main-input"
          />
          {query.length > 0 && (
            <TouchableOpacity
              onPress={clearSearch}
              style={styles.clearBtn}
              accessibilityLabel="Clear search text"
              accessibilityRole="button"
              id="search-clear-btn"
            >
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        <GlobalCartButton testID="search-cart-btn" />
      </View>

      {/* ── 2. Filter Category Bar (When Query is Present) ── */}
      {query.trim().length > 0 && searchResults.total > 0 && (
        <View style={[styles.filterBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
            <TouchableOpacity
              onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setActiveFilter('ALL'); }}
              style={[
                styles.filterPill,
                { borderColor: activeFilter === 'ALL' ? Colors.primary : colors.border },
                activeFilter === 'ALL' && { backgroundColor: Colors.primary + '18' },
              ]}
            >
              <Text style={[styles.filterPillText, { color: activeFilter === 'ALL' ? Colors.primary : colors.textSecondary }]}>
                All ({searchResults.total})
              </Text>
            </TouchableOpacity>

            {searchResults.restaurants.length > 0 && (
              <TouchableOpacity
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setActiveFilter('RESTAURANTS'); }}
                style={[
                  styles.filterPill,
                  { borderColor: activeFilter === 'RESTAURANTS' ? Colors.primary : colors.border },
                  activeFilter === 'RESTAURANTS' && { backgroundColor: Colors.primary + '18' },
                ]}
              >
                <Text style={[styles.filterPillText, { color: activeFilter === 'RESTAURANTS' ? Colors.primary : colors.textSecondary }]}>
                  🍽️ Restaurants ({searchResults.restaurants.length})
                </Text>
              </TouchableOpacity>
            )}

            {searchResults.shops.length > 0 && (
              <TouchableOpacity
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setActiveFilter('SHOPS'); }}
                style={[
                  styles.filterPill,
                  { borderColor: activeFilter === 'SHOPS' ? Colors.primary : colors.border },
                  activeFilter === 'SHOPS' && { backgroundColor: Colors.primary + '18' },
                ]}
              >
                <Text style={[styles.filterPillText, { color: activeFilter === 'SHOPS' ? Colors.primary : colors.textSecondary }]}>
                  🏪 Shops ({searchResults.shops.length})
                </Text>
              </TouchableOpacity>
            )}

            {searchResults.groceryStores.length > 0 && (
              <TouchableOpacity
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setActiveFilter('GROCERY'); }}
                style={[
                  styles.filterPill,
                  { borderColor: activeFilter === 'GROCERY' ? Colors.primary : colors.border },
                  activeFilter === 'GROCERY' && { backgroundColor: Colors.primary + '18' },
                ]}
              >
                <Text style={[styles.filterPillText, { color: activeFilter === 'GROCERY' ? Colors.primary : colors.textSecondary }]}>
                  🛒 Grocery ({searchResults.groceryStores.length})
                </Text>
              </TouchableOpacity>
            )}

            {searchResults.meatStores.length > 0 && (
              <TouchableOpacity
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setActiveFilter('MEAT'); }}
                style={[
                  styles.filterPill,
                  { borderColor: activeFilter === 'MEAT' ? Colors.primary : colors.border },
                  activeFilter === 'MEAT' && { backgroundColor: Colors.primary + '18' },
                ]}
              >
                <Text style={[styles.filterPillText, { color: activeFilter === 'MEAT' ? Colors.primary : colors.textSecondary }]}>
                  🥩 Chicken & Mutton ({searchResults.meatStores.length})
                </Text>
              </TouchableOpacity>
            )}

            {searchResults.dishes.length > 0 && (
              <TouchableOpacity
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setActiveFilter('DISHES'); }}
                style={[
                  styles.filterPill,
                  { borderColor: activeFilter === 'DISHES' ? Colors.primary : colors.border },
                  activeFilter === 'DISHES' && { backgroundColor: Colors.primary + '18' },
                ]}
              >
                <Text style={[styles.filterPillText, { color: activeFilter === 'DISHES' ? Colors.primary : colors.textSecondary }]}>
                  🍔 Dishes ({searchResults.dishes.length})
                </Text>
              </TouchableOpacity>
            )}

            {(searchResults.shopProducts.length > 0 || searchResults.groceryProducts.length > 0 || searchResults.meatProducts.length > 0) && (
              <TouchableOpacity
                onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); setActiveFilter('PRODUCTS'); }}
                style={[
                  styles.filterPill,
                  { borderColor: activeFilter === 'PRODUCTS' ? Colors.primary : colors.border },
                  activeFilter === 'PRODUCTS' && { backgroundColor: Colors.primary + '18' },
                ]}
              >
                <Text style={[styles.filterPillText, { color: activeFilter === 'PRODUCTS' ? Colors.primary : colors.textSecondary }]}>
                  🛍️ Products ({searchResults.shopProducts.length + searchResults.groceryProducts.length + searchResults.meatProducts.length})
                </Text>
              </TouchableOpacity>
            )}
          </ScrollView>
        </View>
      )}

      {/* ── 3. Main Scrollable Content Area ── */}
      <Animated.ScrollView
        style={[styles.scrollContent, { opacity: fadeAnim }]}
        contentContainerStyle={styles.scrollInner}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {loading ? (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading search catalog...</Text>
          </View>
        ) : query.trim().length === 0 ? (
          /* ── A. Empty State (Before Typing) ── */
          <View style={styles.emptyStateWrapper}>
            {/* Quick Service Category Jump */}
            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionHeading, { color: colors.text }]}>Explore Services</Text>
              <View style={styles.serviceChipsRow}>
                <TouchableOpacity
                  onPress={() => router.push('/restaurants')}
                  style={[styles.serviceCardChip, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}
                >
                  <Text style={{ fontSize: 20 }}>🍔</Text>
                  <Text style={[styles.serviceCardTitle, { color: colors.text }]}>Food Delivery</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => router.push('/shops')}
                  style={[styles.serviceCardChip, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}
                >
                  <Text style={{ fontSize: 20 }}>🏪</Text>
                  <Text style={[styles.serviceCardTitle, { color: colors.text }]}>Local Shops</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => router.push('/grocery')}
                  style={[styles.serviceCardChip, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}
                >
                  <Text style={{ fontSize: 20 }}>🛒</Text>
                  <Text style={[styles.serviceCardTitle, { color: colors.text }]}>Grocery</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => router.push('/meat-and-eggs')}
                  style={[styles.serviceCardChip, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}
                >
                  <Text style={{ fontSize: 20 }}>🥩</Text>
                  <Text style={[styles.serviceCardTitle, { color: colors.text }]}>Chicken & Mutton</Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Recent Searches */}
            {recentSearches.length > 0 && (
              <View style={styles.sectionBlock}>
                <View style={styles.sectionHeaderRow}>
                  <Text style={[styles.sectionHeading, { color: colors.text }]}>Recent Searches</Text>
                  <TouchableOpacity onPress={() => setRecentSearches([])} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                    <Text style={styles.clearLinkText}>Clear All</Text>
                  </TouchableOpacity>
                </View>
                <View style={styles.chipsWrap}>
                  {recentSearches.map((term, idx) => (
                    <TouchableOpacity
                      key={idx}
                      onPress={() => handleSelectRecentOrPopular(term)}
                      style={[styles.recentChip, { backgroundColor: colors.card, borderColor: colors.border }]}
                    >
                      <Ionicons name="time-outline" size={13} color={colors.textSecondary} />
                      <Text style={[styles.recentChipText, { color: colors.text }]}>{term}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            )}

            {/* Popular Searches */}
            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionHeading, { color: colors.text }]}>Trending in Banahatti</Text>
              <View style={styles.chipsWrap}>
                {POPULAR_SEARCHES.map((item, idx) => (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => handleSelectRecentOrPopular(item.query)}
                    style={[styles.popularChip, { backgroundColor: isDark ? 'rgba(255,107,53,0.12)' : '#FFF1EB', borderColor: Colors.primary + '35' }]}
                  >
                    <Text style={styles.popularChipText}>{item.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* Verified Stores Preview */}
            <View style={styles.sectionBlock}>
              <Text style={[styles.sectionHeading, { color: colors.text }]}>Top Verified Stores ({storePool.length})</Text>
              <View style={{ gap: 8 }}>
                {storePool.slice(0, 5).map((store) => {
                  const isOpen = checkStoreOpen(store);
                  const isGroc = store.businessType === BUSINESS_TYPES.GROCERY || store.id?.startsWith('mch_groc_');
                  const isMeat = store.businessType === BUSINESS_TYPES.MEAT_AND_EGGS || store.id?.startsWith('mch_meat_');
                  const isShop = isShopOrLocalBusiness(store);
                  const emoji = isMeat ? '🥩' : isGroc ? '🛒' : isShop ? '🏪' : '🍽️';
                  const storeImageUri = getStoreImageUri(store);

                  return (
                    <TouchableOpacity
                      key={store.id}
                      onPress={() => handleStorePress(store)}
                      style={[styles.resultCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}
                      activeOpacity={0.8}
                    >
                      {storeImageUri ? (
                        <LazyImage
                          source={{ uri: storeImageUri }}
                          style={styles.cardImage}
                          width={300}
                          quality={75}
                          resizeMode="cover"
                        />
                      ) : (
                        <View style={[styles.cardEmojiPlaceholder, { backgroundColor: Colors.primary + '12' }]}>
                          <Text style={{ fontSize: 22 }}>{emoji}</Text>
                        </View>
                      )}

                      <View style={styles.cardInfo}>
                        <View style={styles.titleRow}>
                          <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                            {store.name}
                          </Text>
                          {!isOpen && (
                            <View style={styles.closedPill}>
                              <Text style={styles.closedPillText}>Closed</Text>
                            </View>
                          )}
                        </View>

                        <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                          {store.category || store.cuisine || (isShop ? 'Neighbourhood Shop' : isGroc ? 'Supermarket' : 'Restaurant')}
                        </Text>

                        <View style={styles.metaRow}>
                          <View style={styles.ratingBadge}>
                            <Ionicons name="star" size={10} color="#F59E0B" />
                            <Text style={styles.ratingText}>{store.rating || '4.8'}</Text>
                          </View>
                          <Text style={[styles.metaText, { color: colors.textSecondary }]}>• {store.area || 'Rabkavi Banhatti'}</Text>
                        </View>
                      </View>

                      <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </View>
        ) : searchResults.total === 0 ? (
          /* ── B. No Results State ── */
          <View style={styles.noResultsWrapper}>
            <View style={[styles.noResultsCircle, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F3F4F6' }]}>
              <Ionicons name="search-outline" size={40} color={colors.textSecondary} />
            </View>
            <Text style={[styles.noResultsTitle, { color: colors.text }]}>No matches for "{query}"</Text>
            <Text style={[styles.noResultsDesc, { color: colors.textSecondary }]}>
              Try searching for dishes, groceries, poultry cuts, or local stores in Rabkavi Banhatti.
            </Text>

            <TouchableOpacity onPress={clearSearch} style={styles.resetSearchBtn} activeOpacity={0.8}>
              <Text style={styles.resetSearchBtnText}>Clear Search</Text>
            </TouchableOpacity>
          </View>
        ) : (
          /* ── C. Search Results Sections ── */
          <View style={styles.resultsContainer}>
            {/* Section: 🍽️ Restaurants */}
            {(activeFilter === 'ALL' || activeFilter === 'RESTAURANTS') && searchResults.restaurants.length > 0 && (
              <View style={styles.sectionBlock}>
                <View style={styles.resultHeaderRow}>
                  <Text style={[styles.resultSectionTitle, { color: colors.text }]}>
                    🍽️ Restaurants ({searchResults.restaurants.length})
                  </Text>
                </View>
                <View style={styles.cardsList}>
                  {searchResults.restaurants.map((r) => {
                    const isOpen = checkStoreOpen(r);
                    const storeImageUri = getStoreImageUri(r);
                    return (
                      <TouchableOpacity
                        key={r.id}
                        onPress={() => handleStorePress(r, 'RESTAURANT')}
                        style={[styles.resultCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}
                        activeOpacity={0.8}
                      >
                        {storeImageUri ? (
                          <LazyImage
                            source={{ uri: storeImageUri }}
                            style={styles.cardImage}
                            width={300}
                            quality={75}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={[styles.cardEmojiPlaceholder, { backgroundColor: Colors.primary + '12' }]}>
                            <Text style={{ fontSize: 22 }}>🍽️</Text>
                          </View>
                        )}

                        <View style={styles.cardInfo}>
                          <View style={styles.titleRow}>
                            <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                              {r.name}
                            </Text>
                            {!isOpen && (
                              <View style={styles.closedPill}>
                                <Text style={styles.closedPillText}>Closed</Text>
                              </View>
                            )}
                          </View>
                          <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                            {r.cuisine || r.category || 'Multi-Cuisine'}
                          </Text>
                          <View style={styles.metaRow}>
                            <View style={styles.ratingBadge}>
                              <Ionicons name="star" size={10} color="#F59E0B" />
                              <Text style={styles.ratingText}>{r.rating || '4.8'}</Text>
                            </View>
                            <Text style={[styles.metaText, { color: colors.textSecondary }]}>• {r.prepTime || '25-30 min'}</Text>
                            <Text style={[styles.metaText, { color: colors.textSecondary }]}>• {r.area || 'Banahatti'}</Text>
                          </View>
                        </View>

                        <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Section: 🏪 Local Shops */}
            {(activeFilter === 'ALL' || activeFilter === 'SHOPS') && searchResults.shops.length > 0 && (
              <View style={styles.sectionBlock}>
                <View style={styles.resultHeaderRow}>
                  <Text style={[styles.resultSectionTitle, { color: colors.text }]}>
                    🏪 Local Shops ({searchResults.shops.length})
                  </Text>
                </View>
                <View style={styles.cardsList}>
                  {searchResults.shops.map((s) => {
                    const isOpen = checkStoreOpen(s);
                    const storeImageUri = getStoreImageUri(s);
                    return (
                      <TouchableOpacity
                        key={s.id}
                        onPress={() => handleStorePress(s, 'SHOP')}
                        style={[styles.resultCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}
                        activeOpacity={0.8}
                      >
                        {storeImageUri ? (
                          <LazyImage
                            source={{ uri: storeImageUri }}
                            style={styles.cardImage}
                            width={300}
                            quality={75}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={[styles.cardEmojiPlaceholder, { backgroundColor: 'rgba(59,130,246,0.12)' }]}>
                            <Text style={{ fontSize: 22 }}>🏪</Text>
                          </View>
                        )}

                        <View style={styles.cardInfo}>
                          <View style={styles.titleRow}>
                            <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                              {s.name}
                            </Text>
                            {!isOpen && (
                              <View style={styles.closedPill}>
                                <Text style={styles.closedPillText}>Closed</Text>
                              </View>
                            )}
                          </View>
                          <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                            {s.category || 'General Store / Retail'}
                          </Text>
                          <View style={styles.metaRow}>
                            <View style={styles.ratingBadge}>
                              <Ionicons name="star" size={10} color="#F59E0B" />
                              <Text style={styles.ratingText}>{s.rating || '4.9'}</Text>
                            </View>
                            <Text style={[styles.metaText, { color: colors.textSecondary }]}>• {s.area || 'Banahatti'}</Text>
                          </View>
                        </View>

                        <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Section: 🛒 Grocery Supermarkets */}
            {(activeFilter === 'ALL' || activeFilter === 'GROCERY') && searchResults.groceryStores.length > 0 && (
              <View style={styles.sectionBlock}>
                <View style={styles.resultHeaderRow}>
                  <Text style={[styles.resultSectionTitle, { color: colors.text }]}>
                    🛒 Grocery Stores ({searchResults.groceryStores.length})
                  </Text>
                </View>
                <View style={styles.cardsList}>
                  {searchResults.groceryStores.map((g) => {
                    const isOpen = checkStoreOpen(g);
                    const storeImageUri = getStoreImageUri(g);
                    return (
                      <TouchableOpacity
                        key={g.id}
                        onPress={() => handleStorePress(g, 'GROCERY')}
                        style={[styles.resultCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}
                        activeOpacity={0.8}
                      >
                        {storeImageUri ? (
                          <LazyImage
                            source={{ uri: storeImageUri }}
                            style={styles.cardImage}
                            width={300}
                            quality={75}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={[styles.cardEmojiPlaceholder, { backgroundColor: 'rgba(16,185,129,0.12)' }]}>
                            <Text style={{ fontSize: 22 }}>🛒</Text>
                          </View>
                        )}

                        <View style={styles.cardInfo}>
                          <View style={styles.titleRow}>
                            <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                              {g.name}
                            </Text>
                            {!isOpen && (
                              <View style={styles.closedPill}>
                                <Text style={styles.closedPillText}>Closed</Text>
                              </View>
                            )}
                          </View>
                          <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                            {g.category || 'Supermarket & Essentials'}
                          </Text>
                          <View style={styles.metaRow}>
                            <View style={styles.ratingBadge}>
                              <Ionicons name="star" size={10} color="#F59E0B" />
                              <Text style={styles.ratingText}>{g.rating || '4.9'}</Text>
                            </View>
                            <Text style={[styles.metaText, { color: colors.textSecondary }]}>• Instant Delivery</Text>
                          </View>
                        </View>

                        <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Section: 🥩 Chicken & Mutton Stores */}
            {(activeFilter === 'ALL' || activeFilter === 'MEAT') && searchResults.meatStores.length > 0 && (
              <View style={styles.sectionBlock}>
                <View style={styles.resultHeaderRow}>
                  <Text style={[styles.resultSectionTitle, { color: colors.text }]}>
                    🥩 Chicken & Mutton Stores ({searchResults.meatStores.length})
                  </Text>
                </View>
                <View style={styles.cardsList}>
                  {searchResults.meatStores.map((m) => {
                    const isOpen = checkStoreOpen(m);
                    const storeImageUri = getStoreImageUri(m);
                    return (
                      <TouchableOpacity
                        key={m.id}
                        onPress={() => handleStorePress(m, 'MEAT_AND_EGGS')}
                        style={[styles.resultCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}
                        activeOpacity={0.8}
                      >
                        {storeImageUri ? (
                          <LazyImage
                            source={{ uri: storeImageUri }}
                            style={styles.cardImage}
                            width={300}
                            quality={75}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={[styles.cardEmojiPlaceholder, { backgroundColor: 'rgba(239,68,68,0.12)' }]}>
                            <Text style={{ fontSize: 22 }}>🥩</Text>
                          </View>
                        )}

                        <View style={styles.cardInfo}>
                          <View style={styles.titleRow}>
                            <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
                              {m.name}
                            </Text>
                            {!isOpen && (
                              <View style={styles.closedPill}>
                                <Text style={styles.closedPillText}>Closed</Text>
                              </View>
                            )}
                          </View>
                          <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                            {m.category || 'Fresh Chicken & Mutton'}
                          </Text>
                          <View style={styles.metaRow}>
                            <View style={styles.ratingBadge}>
                              <Ionicons name="star" size={10} color="#F59E0B" />
                              <Text style={styles.ratingText}>{m.rating || '4.9'}</Text>
                            </View>
                            <Text style={[styles.metaText, { color: colors.textSecondary }]}>• Fresh Daily Cuts</Text>
                          </View>
                        </View>

                        <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Section: 🍔 Food / Restaurant Dishes */}
            {(activeFilter === 'ALL' || activeFilter === 'DISHES') && searchResults.dishes.length > 0 && (
              <View style={styles.sectionBlock}>
                <View style={styles.resultHeaderRow}>
                  <Text style={[styles.resultSectionTitle, { color: colors.text }]}>
                    🍔 Food Dishes ({searchResults.dishes.length})
                  </Text>
                </View>
                <View style={styles.cardsList}>
                  {searchResults.dishes.map((dish) => {
                    const isDisabled = isItemDisabled(dish);
                    const isOutOfStock = isProductOutOfStock(dish);
                    const isVeg = dish.isVeg === true || dish.foodType === 'VEG';
                    const dishImageUri = getProductImageUri(dish);

                    return (
                      <TouchableOpacity
                        key={dish.id}
                        onPress={() => handleProductPress(dish)}
                        style={[
                          styles.productCard,
                          { backgroundColor: colors.card, borderColor: colors.border },
                          (isDisabled || isOutOfStock) && { opacity: 0.65 },
                          Shadow.sm,
                        ]}
                        activeOpacity={0.8}
                      >
                        {dishImageUri ? (
                          <LazyImage
                            source={{ uri: dishImageUri }}
                            style={styles.productImage}
                            width={200}
                            quality={75}
                            resizeMode="cover"
                          />
                        ) : (
                          <View style={[styles.productEmojiPlaceholder, { backgroundColor: Colors.primary + '12' }]}>
                            <Text style={{ fontSize: 20 }}>🍛</Text>
                          </View>
                        )}

                        <View style={styles.productInfo}>
                          <View style={styles.productHeaderLine}>
                            <View style={[styles.vegBadge, { borderColor: isVeg ? '#16A34A' : '#DC2626' }]}>
                              <View style={[styles.vegDot, { backgroundColor: isVeg ? '#16A34A' : '#DC2626' }]} />
                            </View>
                            <Text style={[styles.productTitle, { color: colors.text }]} numberOfLines={1}>
                              {dish.name}
                            </Text>
                          </View>

                          <Text style={[styles.storeAttribution, { color: Colors.primary }]} numberOfLines={1}>
                            from {dish.store?.name || dish.merchantName || 'Restaurant'}
                          </Text>

                          {dish.description ? (
                            <Text style={[styles.productDesc, { color: colors.textSecondary }]} numberOfLines={1}>
                              {dish.description}
                            </Text>
                          ) : null}

                          <View style={styles.priceRow}>
                            <Text style={[styles.productPrice, { color: colors.text }]}>
                              ₹{dish.finalPrice || dish.price || 0}
                            </Text>
                            {dish.mrp && dish.mrp > (dish.finalPrice || dish.price) ? (
                              <Text style={[styles.mrpPrice, { color: colors.textSecondary }]}>₹{dish.mrp}</Text>
                            ) : null}
                          </View>
                        </View>

                        <View style={styles.actionCol}>
                          {isDisabled ? (
                            <View style={styles.unavailablePill}>
                              <Text style={styles.unavailableText}>Unavailable</Text>
                            </View>
                          ) : isOutOfStock ? (
                            <View style={styles.outOfStockPill}>
                              <Text style={styles.outOfStockText}>Out of Stock</Text>
                            </View>
                          ) : (
                            <View style={styles.viewStoreBtn}>
                              <Text style={styles.viewStoreText}>View</Text>
                              <Ionicons name="chevron-forward" size={12} color={Colors.primary} />
                            </View>
                          )}
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/* Section: 🛍️ Retail & Grocery Products */}
            {(activeFilter === 'ALL' || activeFilter === 'PRODUCTS') &&
              (searchResults.shopProducts.length > 0 || searchResults.groceryProducts.length > 0 || searchResults.meatProducts.length > 0) && (
                <View style={styles.sectionBlock}>
                  <View style={styles.resultHeaderRow}>
                    <Text style={[styles.resultSectionTitle, { color: colors.text }]}>
                      🛍️ Products & Essentials ({searchResults.shopProducts.length + searchResults.groceryProducts.length + searchResults.meatProducts.length})
                    </Text>
                  </View>
                  <View style={styles.cardsList}>
                    {[...searchResults.shopProducts, ...searchResults.groceryProducts, ...searchResults.meatProducts].map((item) => {
                      const isDisabled = isItemDisabled(item);
                      const isOutOfStock = isProductOutOfStock(item);
                      const isMeat = item.productType === 'MEAT_AND_EGGS' || item.merchantId?.startsWith('mch_meat_') || item.store?.businessType === 'MEAT_AND_EGGS';
                      const isGroc = item.productType === 'GROCERY' || item.merchantId?.startsWith('mch_groc_') || item.store?.businessType === 'GROCERY';
                      const fallbackEmoji = isMeat ? '🥩' : isGroc ? '🛒' : '🛍️';
                      const itemImageUri = getProductImageUri(item);

                      return (
                        <TouchableOpacity
                          key={item.id}
                          onPress={() => handleProductPress(item)}
                          style={[
                            styles.productCard,
                            { backgroundColor: colors.card, borderColor: colors.border },
                            (isDisabled || isOutOfStock) && { opacity: 0.65 },
                            Shadow.sm,
                          ]}
                          activeOpacity={0.8}
                        >
                          {itemImageUri ? (
                            <LazyImage
                              source={{ uri: itemImageUri }}
                              style={styles.productImage}
                              width={200}
                              quality={75}
                              resizeMode="cover"
                            />
                          ) : (
                            <View style={[styles.productEmojiPlaceholder, { backgroundColor: isMeat ? 'rgba(239,68,68,0.12)' : 'rgba(16,185,129,0.12)' }]}>
                              <Text style={{ fontSize: 20 }}>{fallbackEmoji}</Text>
                            </View>
                          )}

                          <View style={styles.productInfo}>
                            <Text style={[styles.productTitle, { color: colors.text }]} numberOfLines={1}>
                              {item.name}
                            </Text>

                            <Text style={[styles.storeAttribution, { color: Colors.primary }]} numberOfLines={1}>
                              from {item.store?.name || item.merchantName || 'Local Store'}
                            </Text>

                            {item.unit ? (
                              <Text style={[styles.productUnitText, { color: colors.textSecondary }]}>
                                Unit: {item.unit}
                              </Text>
                            ) : null}

                            <View style={styles.priceRow}>
                              <Text style={[styles.productPrice, { color: colors.text }]}>
                                ₹{item.finalPrice || item.price || 0}
                              </Text>
                              {item.mrp && item.mrp > (item.finalPrice || item.price) ? (
                                <Text style={[styles.mrpPrice, { color: colors.textSecondary }]}>₹{item.mrp}</Text>
                              ) : null}
                            </View>
                          </View>

                          <View style={styles.actionCol}>
                            {isDisabled ? (
                              <View style={styles.unavailablePill}>
                                <Text style={styles.unavailableText}>Unavailable</Text>
                              </View>
                            ) : isOutOfStock ? (
                              <View style={styles.outOfStockPill}>
                                <Text style={styles.outOfStockText}>Out of Stock</Text>
                              </View>
                            ) : (
                              <View style={styles.viewStoreBtn}>
                                <Text style={styles.viewStoreText}>View</Text>
                                <Ionicons name="chevron-forward" size={12} color={Colors.primary} />
                              </View>
                            )}
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </View>
              )}
          </View>
        )}

        <View style={{ height: 60 }} />
      </Animated.ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.05)',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBar: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs + 1,
    paddingVertical: 0,
    outlineStyle: 'none',
  },
  clearBtn: {
    padding: 4,
  },
  filterBar: {
    borderBottomWidth: 1,
    paddingVertical: 6,
  },
  filterScroll: {
    paddingHorizontal: Spacing.base,
    gap: 6,
    alignItems: 'center',
  },
  filterPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  filterPillText: {
    fontSize: 11,
    fontFamily: FontFamily.semiBold,
  },
  scrollContent: {
    flex: 1,
  },
  scrollInner: {
    padding: Spacing.base,
    maxWidth: 768,
    alignSelf: 'center',
    width: '100%',
  },
  loadingContainer: {
    padding: 60,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.medium,
  },
  emptyStateWrapper: {
    gap: Spacing.lg,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeading: {
    fontSize: FontSize.sm + 1,
    fontFamily: FontFamily.bold,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  clearLinkText: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.semiBold,
    color: Colors.primary,
  },
  serviceChipsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  serviceCardChip: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 6,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
    gap: 4,
  },
  serviceCardTitle: {
    fontSize: 10,
    fontFamily: FontFamily.semiBold,
    textAlign: 'center',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  recentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  recentChipText: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.medium,
  },
  popularChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  popularChipText: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.semiBold,
    color: Colors.primary,
  },
  noResultsWrapper: {
    paddingVertical: 60,
    paddingHorizontal: Spacing.lg,
    alignItems: 'center',
    gap: 10,
  },
  noResultsCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  noResultsTitle: {
    fontSize: FontSize.base,
    fontFamily: FontFamily.bold,
    textAlign: 'center',
  },
  noResultsDesc: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.regular,
    textAlign: 'center',
    lineHeight: 18,
    maxWidth: 320,
  },
  resetSearchBtn: {
    marginTop: 8,
    paddingHorizontal: 18,
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
    backgroundColor: Colors.primary,
  },
  resetSearchBtnText: {
    color: '#fff',
    fontSize: FontSize.xs,
    fontFamily: FontFamily.semiBold,
  },
  resultsContainer: {
    gap: Spacing.lg,
  },
  resultHeaderRow: {
    marginBottom: 4,
  },
  resultSectionTitle: {
    fontSize: FontSize.sm,
    fontFamily: FontFamily.bold,
    letterSpacing: 0.2,
  },
  cardsList: {
    gap: 8,
  },
  resultCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: 10,
  },
  cardImage: {
    width: 52,
    height: 52,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
  },
  cardEmojiPlaceholder: {
    width: 52,
    height: 52,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardInfo: {
    flex: 1,
    gap: 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  cardTitle: {
    flex: 1,
    fontSize: FontSize.xs + 1,
    fontFamily: FontFamily.bold,
  },
  cardSubtitle: {
    fontSize: 11,
    fontFamily: FontFamily.regular,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(245,158,11,0.12)',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  ratingText: {
    fontSize: 10,
    fontFamily: FontFamily.bold,
    color: '#D97706',
  },
  metaText: {
    fontSize: 10,
    fontFamily: FontFamily.regular,
  },
  closedPill: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  closedPillText: {
    color: '#EF4444',
    fontSize: 9,
    fontFamily: FontFamily.bold,
  },
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: 10,
  },
  productImage: {
    width: 56,
    height: 56,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
  },
  productEmojiPlaceholder: {
    width: 56,
    height: 56,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  productInfo: {
    flex: 1,
    gap: 2,
  },
  productHeaderLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  vegBadge: {
    width: 12,
    height: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 2,
  },
  vegDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  productTitle: {
    fontSize: FontSize.xs + 1,
    fontFamily: FontFamily.bold,
    flex: 1,
  },
  storeAttribution: {
    fontSize: 10,
    fontFamily: FontFamily.semiBold,
  },
  productDesc: {
    fontSize: 10,
    fontFamily: FontFamily.regular,
  },
  productUnitText: {
    fontSize: 10,
    fontFamily: FontFamily.regular,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  productPrice: {
    fontSize: FontSize.xs + 1,
    fontFamily: FontFamily.bold,
  },
  mrpPrice: {
    fontSize: 10,
    fontFamily: FontFamily.regular,
    textDecorationLine: 'line-through',
  },
  actionCol: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  viewStoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(255,107,53,0.1)',
    paddingHorizontal: 8,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  viewStoreText: {
    fontSize: 10,
    fontFamily: FontFamily.bold,
    color: Colors.primary,
  },
  unavailablePill: {
    backgroundColor: 'rgba(107,114,128,0.15)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 4,
  },
  unavailableText: {
    color: '#6B7280',
    fontSize: 9,
    fontFamily: FontFamily.bold,
  },
  outOfStockPill: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 4,
  },
  outOfStockText: {
    color: '#DC2626',
    fontSize: 9,
    fontFamily: FontFamily.bold,
  },
});
