import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Dimensions,
  ActivityIndicator,
  FlatList,
  Platform,
  Alert,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import GlobalCartButton from '../components/cart/GlobalCartButton';
import LazyImage from '../components/ui/LazyImage';
import { Toast } from '../components/ui/Toast';
import { getOptimizedImageUrl } from '@fooddelivery/shared/utils/imageOptimizer';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import {
  listenToMerchants,
  isMerchantOpen,
  BUSINESS_TYPES,
} from '@fooddelivery/shared/services/merchantService';
import { resolveMerchantBannerImage } from '@fooddelivery/shared/services/imageResolver';
import {
  listenToProducts,
  PRODUCT_AVAILABILITY,
  isItemDisabled,
  isProductOutOfStock,
} from '@fooddelivery/shared/services/catalogService';

import {
  getCachedData,
  setCachedData,
  hasCachedData,
  CACHE_KEYS,
} from '@fooddelivery/shared/services/cacheService';

const { width } = Dimensions.get('window');

const GROCERY_DISCOVERY_CATEGORIES = [
  'All',
  'Rice & Grains',
  'Pulses & Dals',
  'Flour & Atta',
  'Cooking Oils',
  'Spices',
  'Dairy',
  'Beverages',
  'Snacks',
  'Daily Staples',
];

const DEFAULT_GROCERY_BANNER = 'https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&w=600&q=75';

export default function GroceryHubScreen() {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const {
    cartItems,
    addItem,
    removeItem,
    getItemQuantity,
    itemTotal,
    totalItems,
    selectedAddress,
  } = useCart();

  const [merchants, setMerchants] = useState(() => getCachedData(CACHE_KEYS.MERCHANTS) || []);
  const [products, setProducts] = useState(() => getCachedData(CACHE_KEYS.ALL_PRODUCTS) || []);
  const [loading, setLoading] = useState(() => !hasCachedData(CACHE_KEYS.MERCHANTS));
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');

  // 1. Real-time Listeners for Merchants and Products
  useEffect(() => {
    let isMounted = true;
    let unsubMerchants = () => {};
    let unsubProducts = () => {};

    try {
      unsubMerchants = listenToMerchants((allMerchants) => {
        if (isMounted) {
          setMerchants(allMerchants);
          setCachedData(CACHE_KEYS.MERCHANTS, allMerchants);
          setLoading(false);
        }
      });
      unsubProducts = listenToProducts((allProducts) => {
        if (isMounted) {
          setProducts(allProducts);
          setCachedData(CACHE_KEYS.ALL_PRODUCTS, allProducts);
        }
      });
    } catch (e) {
      if (isMounted) setLoading(false);
    }

    return () => {
      isMounted = false;
      if (typeof unsubMerchants === 'function') unsubMerchants();
      if (typeof unsubProducts === 'function') unsubProducts();
    };
  }, []);

  // 2. Filter Grocery Stores / Supermarkets
  const groceryStores = useMemo(() => {
    return merchants.filter((m) => {
      const isShop = m.businessType === BUSINESS_TYPES.SHOP || m.businessType === 'SHOP';
      const isGroceryType = m.businessType === BUSINESS_TYPES.GROCERY || m.businessType === 'GROCERY' || m.serviceType === 'GROCERY';
      const cat = (m.category || '').toLowerCase();
      const isGroceryCat = cat.includes('grocery') || cat.includes('supermarket') || cat.includes('kirana') || cat.includes('provisions');
      return isGroceryType || (isShop && isGroceryCat);
    });
  }, [merchants]);

  // Set of Grocery Merchant IDs
  const groceryMerchantIds = useMemo(() => {
    return new Set(groceryStores.map((s) => s.id));
  }, [groceryStores]);

  // 3. Filter Grocery Products
  const groceryProducts = useMemo(() => {
    return products.filter((p) => {
      const belongsToGroceryStore = groceryMerchantIds.has(p.merchantId);
      const cat = (p.category || '').toLowerCase();
      const isGroceryCategory =
        cat.includes('rice') ||
        cat.includes('grain') ||
        cat.includes('dal') ||
        cat.includes('pulse') ||
        cat.includes('flour') ||
        cat.includes('atta') ||
        cat.includes('oil') ||
        cat.includes('spice') ||
        cat.includes('staple') ||
        cat.includes('dairy') ||
        cat.includes('beverage') ||
        cat.includes('snack') ||
        cat.includes('grocery');
      return belongsToGroceryStore || isGroceryCategory;
    });
  }, [products, groceryMerchantIds]);

  // 4. Combined Search & Category Filtered Products
  const filteredProducts = useMemo(() => {
    let list = groceryProducts;

    if (selectedCategory !== 'All') {
      const selectedLower = selectedCategory.toLowerCase();
      list = list.filter((p) => {
        const cat = (p.category || '').toLowerCase();
        return cat.includes(selectedLower) || (p.subCategory && p.subCategory.toLowerCase().includes(selectedLower));
      });
    }

    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      list = list.filter((p) => {
        const name = (p.name || '').toLowerCase();
        const cat = (p.category || '').toLowerCase();
        const desc = (p.description || '').toLowerCase();
        return name.includes(q) || cat.includes(q) || desc.includes(q);
      });
    }

    return list;
  }, [groceryProducts, selectedCategory, searchQuery]);

  // 5. Filtered Stores based on Search Query
  const filteredStores = useMemo(() => {
    if (!searchQuery.trim()) return groceryStores;
    const q = searchQuery.trim().toLowerCase();
    return groceryStores.filter((s) => {
      const name = (s.name || '').toLowerCase();
      const area = (s.area || '').toLowerCase();
      const cat = (s.category || '').toLowerCase();
      return name.includes(q) || area.includes(q) || cat.includes(q);
    });
  }, [groceryStores, searchQuery]);

  const handleAddToCart = (product) => {
    if (isItemDisabled(product)) {
      Alert.alert(
        'Product Currently Unavailable',
        'This product is currently disabled and not available for ordering.',
        [{ text: 'OK' }]
      );
      return;
    }

    if (isProductOutOfStock(product)) {
      Alert.alert(
        'Item Out of Stock',
        'This item is currently out of stock.',
        [{ text: 'OK' }]
      );
      return;
    }

    // Find parent merchant
    const merchant = groceryStores.find((s) => s.id === product.merchantId) || merchants.find((m) => m.id === product.merchantId);
    if (merchant) {
      const isOpen = isMerchantOpen(merchant);
      if (!isOpen) {
        Alert.alert(
          'Store is Currently Closed',
          'This store is currently closed. Please try again when it is open.',
          [{ text: 'OK' }]
        );
        return;
      }
    }

    const targetMerchant = merchant || {
      id: product.merchantId || 'mch_shop_sri_lakshmi',
      name: product.merchantName || 'Sri Lakshmi Super Store',
      businessType: 'GROCERY',
    };

    const res = addItem(product, targetMerchant);
    if (res && res.error === 'ITEM_DISABLED') {
      Alert.alert(
        'Product Currently Unavailable',
        res.message || 'This product is currently disabled and not available for ordering.',
        [{ text: 'OK' }]
      );
      return;
    }
    if (res && res.error === 'ITEM_OUT_OF_STOCK') {
      Alert.alert(
        'Item Out of Stock',
        res.message || 'This item is currently out of stock.',
        [{ text: 'OK' }]
      );
      return;
    }
    if (res && (res.error === 'SHOP_CLOSED' || res.error === 'RESTAURANT_CLOSED')) {
      Alert.alert(
        'Store is Currently Closed',
        res.message || 'This store is currently closed. Please try again when it is open.',
        [{ text: 'OK' }]
      );
      return;
    }
    if (res && res.success) {
      Toast.success(`Added ${product.name} to cart`);
    }
  };

  const deliveryLocationText = selectedAddress?.formattedAddress
    || (selectedAddress?.address ? `${selectedAddress.address}, ${selectedAddress.area || 'Rabkavi Banhatti'}` : null)
    || 'Select Delivery Address';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]} edges={['top']}>
      {/* ─── 1. TOP APP BAR ─────────────────────────────────────── */}
      <View style={[styles.topBar, { backgroundColor: colors.card, borderBottomColor: colors.border }, Shadow.sm]}>
        <View style={styles.topBarLeft}>
          <TouchableOpacity
            onPress={() => safeGoBack(router, '/(tabs)')}
            style={styles.backBtn}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            id="grocery-back-btn"
          >
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.topBarTitle}>🛒 Grocery Hub</Text>
              <View style={styles.fastBadge}>
                <Text style={styles.fastBadgeText}>Instant Delivery</Text>
              </View>
            </View>
            <TouchableOpacity onPress={() => router.push('/addresses')} style={styles.addressRow} activeOpacity={0.7}>
              <Ionicons name="location" size={13} color={Colors.primary} />
              <Text style={[styles.addressText, { color: colors.textSecondary }]} numberOfLines={1}>
                {deliveryLocationText}
              </Text>
              <Ionicons name="chevron-down" size={12} color={colors.textSecondary} />
            </TouchableOpacity>
          </View>
        </View>
        <GlobalCartButton testID="grocery-hub-cart-btn" />
      </View>

      <ScrollView style={styles.scrollView} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {/* ─── 2. SEARCH BAR ────────────────────────────────────────── */}
        <View style={styles.searchSection}>
          <View style={[styles.searchBox, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : '#F3F4F6', borderColor: colors.border }]}>
            <Ionicons name="search-outline" size={18} color={Colors.primary} style={{ marginRight: 8 }} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder="Search groceries, products, stores..."
              placeholderTextColor={Colors.textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {!!searchQuery && (
              <TouchableOpacity onPress={() => setSearchQuery('')} style={{ padding: 4 }}>
                <Ionicons name="close-circle" size={18} color={Colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* ─── 3. TWO DEDICATED SERVICE CHOICES ──────────────────────── */}
        {!searchQuery && (
          <View style={styles.serviceChoiceSection}>
            {/* Choice A: Shop Groceries */}
            <TouchableOpacity
              activeOpacity={0.9}
              style={[styles.choiceCard, Shadow.sm]}
              onPress={() => {
                const firstStore = groceryStores[0];
                if (firstStore) {
                  router.push(`/shop/${firstStore.id}`);
                } else {
                  router.push('/shops');
                }
              }}
            >
              <LinearGradient colors={['#15803D', '#166534']} style={styles.choiceCardGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                <View style={{ flex: 1 }}>
                  <View style={styles.choiceHeaderBadge}>
                    <Text style={styles.choiceHeaderBadgeText}>INSTANT CATALOG</Text>
                  </View>
                  <Text style={styles.choiceTitle}>🛒 Shop Groceries</Text>
                  <Text style={styles.choiceSubtitle}>Browse local supermarkets & daily staples</Text>
                  <View style={styles.choiceActionBtn}>
                    <Text style={styles.choiceActionBtnText}>Browse Stores ➔</Text>
                  </View>
                </View>
                <Text style={styles.choiceEmoji}>🏪</Text>
              </LinearGradient>
            </TouchableOpacity>

            {/* Choice B: Personal Shopper */}
            <TouchableOpacity
              activeOpacity={0.9}
              style={[styles.choiceCard, Shadow.sm]}
              onPress={() => router.push('/grocery-request')}
            >
              <LinearGradient colors={['#84CC16', '#65A30D']} style={styles.choiceCardGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                <View style={{ flex: 1 }}>
                  <View style={[styles.choiceHeaderBadge, { backgroundColor: 'rgba(0,0,0,0.2)' }]}>
                    <Text style={styles.choiceHeaderBadgeText}>CUSTOM LIST</Text>
                  </View>
                  <Text style={styles.choiceTitle}>📝 Personal Shopper</Text>
                  <Text style={styles.choiceSubtitle}>Can't find an item? We'll source it for you</Text>
                  <View style={[styles.choiceActionBtn, { backgroundColor: '#1A1A2E' }]}>
                    <Text style={[styles.choiceActionBtnText, { color: '#fff' }]}>Create List ➔</Text>
                  </View>
                </View>
                <Text style={styles.choiceEmoji}>🧺</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        )}

        {/* ─── 4. GROCERY DISCOVERY CATEGORIES ──────────────────────── */}
        <View style={styles.categorySection}>
          <Text style={[styles.sectionHeading, { color: colors.text }]}>Grocery Categories</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categoryPillsList}>
            {GROCERY_DISCOVERY_CATEGORIES.map((cat) => {
              const isSelected = selectedCategory === cat;
              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => setSelectedCategory(cat)}
                  style={[
                    styles.categoryPill,
                    { backgroundColor: isSelected ? Colors.primary : isDark ? 'rgba(255,255,255,0.06)' : '#F3F4F6', borderColor: isSelected ? Colors.primary : colors.border },
                  ]}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.categoryPillText, { color: isSelected ? '#fff' : colors.text }]}>{cat}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>

        {/* ─── 5. FEATURED GROCERY PRODUCTS ─────────────────────────── */}
        <View style={styles.productsSection}>
          <View style={styles.sectionHeaderRow}>
            <Text style={[styles.sectionHeading, { color: colors.text }]}>
              {selectedCategory === 'All' ? 'Popular Daily Staples' : `${selectedCategory} (${filteredProducts.length})`}
            </Text>
            {filteredProducts.length > 0 && (
              <Text style={{ fontSize: 11, fontFamily: FontFamily.bold, color: Colors.primary }}>
                {filteredProducts.length} Items
              </Text>
            )}
          </View>

          {loading ? (
            <View style={styles.centerContainer}>
              <ActivityIndicator size="small" color={Colors.primary} />
              <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading grocery catalog...</Text>
            </View>
          ) : filteredProducts.length === 0 ? (
            <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="basket-outline" size={32} color={Colors.textSecondary} />
              <Text style={[styles.emptyTitle, { color: colors.text }]}>No products found</Text>
              <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
                {searchQuery ? `No products matching "${searchQuery}"` : `No items in ${selectedCategory} category`}
              </Text>
            </View>
          ) : (
            <View style={styles.productsGrid}>
              {filteredProducts.map((item) => {
                const qty = getItemQuantity(item.id || item.productId);
                const disabled = isItemDisabled(item);
                const outOfStock = isProductOutOfStock(item);
                const parentStore = groceryStores.find((s) => s.id === item.merchantId) || merchants.find((m) => m.id === item.merchantId);
                const isStoreOpen = parentStore ? isMerchantOpen(parentStore) : true;
                const imageUrl = getOptimizedImageUrl(item.imageUrl || item.image, { width: 300, quality: 75 }) || DEFAULT_GROCERY_BANNER;

                return (
                  <View
                    key={item.id || item.productId}
                    style={[
                      styles.productCard,
                      { backgroundColor: colors.card, borderColor: colors.border },
                      (disabled || !isStoreOpen) && { opacity: 0.65 },
                      Shadow.sm,
                    ]}
                  >
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onPress={() => {
                        if (item.merchantId) {
                          router.push(`/shop/${item.merchantId}`);
                        }
                      }}
                      style={styles.productImageContainer}
                    >
                      <LazyImage
                        source={{ uri: imageUrl }}
                        style={styles.productImage}
                        resizeMode="cover"
                      />
                      {item.discount ? (
                        <View style={styles.discountBadge}>
                          <Text style={styles.discountBadgeText}>{item.discount}% OFF</Text>
                        </View>
                      ) : null}
                    </TouchableOpacity>

                    <View style={styles.productBody}>
                      <Text style={[styles.productName, { color: colors.text }]} numberOfLines={2}>
                        {item.name}
                      </Text>
                      {item.unit ? (
                        <Text style={[styles.productUnit, { color: colors.textSecondary }]}>
                          {item.unit}
                        </Text>
                      ) : null}

                      <View style={styles.priceAndActionRow}>
                        <View>
                          <Text style={[styles.productPrice, { color: colors.text }]}>
                            ₹{item.price}
                          </Text>
                          {item.mrp && item.mrp > item.price ? (
                            <Text style={styles.productMrp}>₹{item.mrp}</Text>
                          ) : null}
                        </View>

                        {disabled ? (
                          <View style={styles.unavailableBadge}>
                            <Text style={styles.unavailableText}>Unavailable</Text>
                          </View>
                        ) : outOfStock ? (
                          <View style={styles.outOfStockBadge}>
                            <Text style={styles.outOfStockText}>Out of Stock</Text>
                          </View>
                        ) : !isStoreOpen ? (
                          <TouchableOpacity
                            onPress={() => handleAddToCart(item)}
                            style={[styles.addBtn, { backgroundColor: '#64748B' }]}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.addBtnText}>Closed</Text>
                          </TouchableOpacity>
                        ) : qty > 0 ? (
                          <View style={styles.qtyControlRow}>
                            <TouchableOpacity
                              onPress={() => removeItem(item.id || item.productId)}
                              style={styles.qtyBtn}
                            >
                              <Ionicons name="remove" size={14} color="#fff" />
                            </TouchableOpacity>
                            <Text style={styles.qtyText}>{qty}</Text>
                            <TouchableOpacity
                              onPress={() => handleAddToCart(item)}
                              style={styles.qtyBtn}
                            >
                              <Ionicons name="add" size={14} color="#fff" />
                            </TouchableOpacity>
                          </View>
                        ) : (
                          <TouchableOpacity
                            onPress={() => handleAddToCart(item)}
                            style={styles.addBtn}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.addBtnText}>ADD +</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* ─── 6. FEATURED GROCERY SUPERMARKETS ─────────────────────── */}
        <View style={styles.storesSection}>
          <Text style={[styles.sectionHeading, { color: colors.text }]}>
            Verified Grocery Stores ({filteredStores.length})
          </Text>

          {filteredStores.map((store) => {
            const isOpen = isMerchantOpen(store);
            const bannerUrl = resolveMerchantBannerImage(store);

            return (
              <TouchableOpacity
                key={store.id}
                onPress={() => router.push(`/shop/${store.id}`)}
                style={[styles.storeCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}
                activeOpacity={0.9}
              >
                <LazyImage source={{ uri: bannerUrl }} style={styles.storeBanner} resizeMode="cover" />

                <View style={styles.storeContent}>
                  <View style={styles.storeHeaderRow}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Text style={[styles.storeName, { color: colors.text }]} numberOfLines={1}>
                          {store.name}
                        </Text>
                        {store.isVerified && (
                          <Ionicons name="checkmark-circle" size={15} color={Colors.primary} />
                        )}
                      </View>
                      <Text style={[styles.storeCategory, { color: colors.textSecondary }]}>
                        {store.category || 'Grocery & Supermarket'} • {store.area || 'Rabkavi Banhatti'}
                      </Text>
                    </View>

                    <View style={[styles.openBadge, { backgroundColor: isOpen ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)' }]}>
                      <View style={[styles.openDot, { backgroundColor: isOpen ? Colors.success : Colors.error }]} />
                      <Text style={[styles.openBadgeText, { color: isOpen ? Colors.success : Colors.error }]}>
                        {isOpen ? 'OPEN' : 'CLOSED'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.storeFooterRow}>
                    <View style={styles.storeMetaBadge}>
                      <Ionicons name="star" size={13} color="#F59E0B" />
                      <Text style={styles.ratingText}>{store.rating || '4.8'}</Text>
                    </View>
                    <View style={styles.storeMetaBadge}>
                      <Ionicons name="time-outline" size={13} color={Colors.textSecondary} />
                      <Text style={[styles.metaText, { color: colors.textSecondary }]}>{store.deliveryTime || '20-30 min'}</Text>
                    </View>
                    <View style={styles.storeMetaBadge}>
                      <Ionicons name="bicycle-outline" size={13} color={Colors.primary} />
                      <Text style={[styles.metaText, { color: Colors.primary }]}>Free Delivery</Text>
                    </View>
                  </View>
                </View>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* ─── 7. FLOATING CART BAR ─────────────────────────────────── */}
      {totalItems > 0 && (
        <View style={[styles.floatingCartWrap, Shadow.md]}>
          <TouchableOpacity
            onPress={() => router.push('/cart')}
            style={styles.floatingCartBar}
            activeOpacity={0.9}
          >
            <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.cartGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <View style={styles.cartLeft}>
                <View style={styles.cartCountBadge}>
                  <Text style={styles.cartCountText}>{totalItems}</Text>
                </View>
                <Text style={styles.cartPriceText}>₹{itemTotal}</Text>
              </View>
              <View style={styles.cartRight}>
                <Text style={styles.cartActionText}>View Cart</Text>
                <Ionicons name="chevron-forward" size={16} color="#fff" />
              </View>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
  },
  topBarLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginRight: 10,
  },
  backBtn: {
    padding: 6,
    borderRadius: BorderRadius.full,
  },
  topBarTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
  },
  fastBadge: {
    backgroundColor: 'rgba(34,197,94,0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  fastBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: Colors.success,
  },
  addressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  addressText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    maxWidth: width * 0.65,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 20,
  },
  searchSection: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.xs,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.lg,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    padding: 0,
  },
  serviceChoiceSection: {
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    gap: 12,
  },
  choiceCard: {
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
  },
  choiceCardGradient: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  choiceHeaderBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
    marginBottom: 6,
  },
  choiceHeaderBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: '#fff',
    letterSpacing: 0.5,
  },
  choiceTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    color: '#fff',
    marginBottom: 2,
  },
  choiceSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: 'rgba(255,255,255,0.9)',
    marginBottom: 10,
  },
  choiceActionBtn: {
    backgroundColor: '#fff',
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  choiceActionBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#15803D',
  },
  choiceEmoji: {
    fontSize: 44,
    marginLeft: 8,
  },
  categorySection: {
    paddingTop: Spacing.sm,
  },
  sectionHeading: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    paddingHorizontal: Spacing.base,
    marginBottom: Spacing.xs,
  },
  categoryPillsList: {
    paddingHorizontal: Spacing.base,
    gap: 8,
    paddingVertical: 4,
  },
  categoryPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  categoryPillText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
  },
  productsSection: {
    paddingTop: Spacing.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingRight: Spacing.base,
  },
  productsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: Spacing.base,
    gap: 12,
    marginTop: Spacing.xs,
  },
  productCard: {
    width: (width - 32 - 12) / 2,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    borderWidth: 1,
  },
  productImageContainer: {
    width: '100%',
    height: 110,
    position: 'relative',
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  discountBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: '#DC2626',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  discountBadgeText: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  productBody: {
    padding: 10,
  },
  productName: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    lineHeight: 16,
    height: 32,
  },
  productUnit: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    marginTop: 2,
  },
  priceAndActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 8,
  },
  productPrice: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  productMrp: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: Colors.textSecondary,
    textDecorationLine: 'line-through',
  },
  addBtn: {
    backgroundColor: 'rgba(34,197,94,0.15)',
    borderColor: Colors.primary,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.md,
  },
  addBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: Colors.primary,
  },
  qtyControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
  },
  qtyBtn: {
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  qtyText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#fff',
    paddingHorizontal: 4,
  },
  outOfStockBadge: {
    backgroundColor: 'rgba(239,68,68,0.1)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
  },
  outOfStockText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: Colors.error,
  },
  unavailableBadge: {
    backgroundColor: 'rgba(100,116,139,0.15)',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
  },
  unavailableText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: '#64748B',
  },
  storesSection: {
    paddingTop: Spacing.lg,
    paddingHorizontal: Spacing.base,
  },
  storeCard: {
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    marginBottom: 14,
  },
  storeBanner: {
    width: '100%',
    height: 120,
  },
  storeContent: {
    padding: 12,
  },
  storeHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  storeName: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  storeCategory: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    marginTop: 2,
  },
  openBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  openDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  openBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  storeFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.05)',
    paddingTop: 8,
  },
  storeMetaBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ratingText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#F59E0B',
  },
  metaText: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
  },
  centerContainer: {
    padding: 30,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 8,
    fontSize: FontSize.xs,
    fontFamily: FontFamily.regular,
  },
  emptyCard: {
    padding: 24,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
    marginHorizontal: Spacing.base,
    marginTop: 8,
  },
  emptyTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    marginTop: 6,
  },
  emptySubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    textAlign: 'center',
    marginTop: 2,
  },
  floatingCartWrap: {
    position: 'absolute',
    bottom: 20,
    left: Spacing.base,
    right: Spacing.base,
  },
  floatingCartBar: {
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
  },
  cartGradient: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  cartLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  cartCountBadge: {
    backgroundColor: '#fff',
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartCountText: {
    color: Colors.primary,
    fontFamily: FontFamily.bold,
    fontSize: 11,
  },
  cartPriceText: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
  },
  cartRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  cartActionText: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
});
