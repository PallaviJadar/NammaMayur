import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Image,
  Dimensions,
  ActivityIndicator,
  Modal,
  FlatList,
  RefreshControl,
  Animated,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import { useCart } from '../../context/CartContext';
import GlobalCartButton from '../../components/cart/GlobalCartButton';
import { Toast } from '../../components/ui/Toast';
import Haptics from '../../utils/haptics.js';
import LazyImage from '../../components/ui/LazyImage';
import { RestaurantCardSkeleton, MenuItemSkeleton } from '../../components/ui/SkeletonLoader';
import {
  getMerchantById,
  listenToMerchant,
  isMerchantOpen,
} from '@fooddelivery/shared/services/merchantService';
import { resolveMerchantBannerImage } from '@fooddelivery/shared/services/imageResolver';
import {
  getProductsByMerchant,
  listenToProductsByMerchant,
  isItemDisabled as isItemDisabledHelper,
  isProductOutOfStock as isProductOutOfStockHelper,
} from '@fooddelivery/shared/services/catalogService';
import {
  getCachedMerchant,
  getCachedMerchantProducts,
  setCachedMerchant,
  setCachedMerchantProducts,
  hasCachedData,
  getCachedData,
  CACHE_KEYS,
} from '@fooddelivery/shared/services/cacheService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

const { width } = Dimensions.get('window');

// Category to Fallback Image Map
const CATEGORY_FALLBACKS = {
  'Clothing & Fashion': 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=600&q=75',
  'Electronics & Mobiles': 'https://images.unsplash.com/photo-1550009158-9ebf69173e03?auto=format&fit=crop&w=600&q=75',
  'Bakery & Confectionery': 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=600&q=75',
  'Stationery & Books': 'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=600&q=75',
  'Footwear & Accessories': 'https://images.unsplash.com/photo-1542291026-7eec264c27ff?auto=format&fit=crop&w=600&q=75',
  'Hardware & Tools': 'https://images.unsplash.com/photo-1581783342308-f792dbdd27c5?auto=format&fit=crop&w=600&q=75',
  'Gift Shop & Toys': 'https://images.unsplash.com/photo-1513885535751-8b9238bd345a?auto=format&fit=crop&w=600&q=75',
  'Grocery & Supermarket': 'https://images.unsplash.com/photo-1578916171728-46686eac8d58?auto=format&fit=crop&w=600&q=75',
  'Other Local Retail': 'https://images.unsplash.com/photo-1472851294608-062f824d29cc?auto=format&fit=crop&w=600&q=75',
  'Default': 'https://images.unsplash.com/photo-1472851294608-062f824d29cc?auto=format&fit=crop&w=600&q=75',
};

// Compact Retail Product Card Component
function ProductCard({ product, shop, onCardPress }) {
  const { colors } = useTheme();
  const { addItem, removeItem, getItemQuantity } = useCart();
  const qty = getItemQuantity(product.id || product.productId);

  const price = product.finalPrice || product.price || 0;
  const mrp = product.originalPrice || product.mrp || 0;
  const hasDiscount = mrp > price;
  const discountPercent = hasDiscount ? Math.round(((mrp - price) / mrp) * 100) : 0;
  const isItemDisabled = isItemDisabledHelper(product);
  const isOutOfStock = isProductOutOfStockHelper(product);

  const imageUrl =
    product.image ||
    product.imageUrl ||
    CATEGORY_FALLBACKS[product.category] ||
    CATEGORY_FALLBACKS.Default;

  const isShopOpen = isMerchantOpen(shop);

  const handleAdd = (e) => {
    e?.stopPropagation?.();
    if (isItemDisabled) {
      Alert.alert(
        'Product Currently Unavailable',
        'This product is currently disabled and not available for ordering.',
        [{ text: 'OK' }]
      );
      return;
    }
    if (isOutOfStock) return;
    if (!isShopOpen) {
      Alert.alert(
        'Shop is Currently Closed',
        'This shop is currently closed. Please try again when it is open.',
        [{ text: 'OK' }]
      );
      return;
    }
    const shopRef = shop || { id: product.merchantId, name: product.merchantName || 'Local Shop' };
    const res = addItem(product, shopRef);
    if (res && res.error === 'SHOP_CLOSED') {
      Alert.alert(
        'Shop is Currently Closed',
        res.message || 'This shop is currently closed. Please try again when it is open.',
        [{ text: 'OK' }]
      );
      return;
    }
    if (res && res.error === 'ITEM_DISABLED') {
      Alert.alert('Item Unavailable', res.message || 'This item is currently unavailable.', [{ text: 'OK' }]);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Toast.success(`${product.name} added`);
  };

  const handleRemove = (e) => {
    e?.stopPropagation?.();
    removeItem(product.id || product.productId);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  return (
    <TouchableOpacity
      onPress={() => onCardPress(product)}
      style={[styles.productCard, { backgroundColor: colors.card }, Shadow.sm]}
      activeOpacity={0.92}
      id={`shop-product-card-${product.id || product.productId}`}
    >
      {/* Product Image & Badges */}
      <View style={styles.productImageWrap}>
        <LazyImage
          source={{ uri: imageUrl }}
          style={styles.productImage}
          width={240}
          quality={70}
          resizeMode="cover"
        />

        {/* Discount Badge */}
        {hasDiscount && !isOutOfStock && !isItemDisabled && (
          <View style={styles.discountBadge}>
            <Text style={styles.discountText}>{discountPercent}% OFF</Text>
          </View>
        )}

        {/* Disabled / Out of Stock Overlay */}
        {isItemDisabled ? (
          <View style={[styles.outOfStockOverlay, { backgroundColor: 'rgba(30, 41, 59, 0.85)' }]}>
            <Text style={[styles.outOfStockText, { color: '#94A3B8' }]}>Unavailable</Text>
          </View>
        ) : isOutOfStock ? (
          <View style={styles.outOfStockOverlay}>
            <Text style={styles.outOfStockText}>Out of Stock</Text>
          </View>
        ) : null}
      </View>

      {/* Product Info */}
      <View style={styles.productBody}>
        <Text style={[styles.productName, { color: colors.text }]} numberOfLines={2}>
          {product.name}
        </Text>

        {product.unit || product.weight ? (
          <Text style={[styles.productUnit, { color: colors.textSecondary }]} numberOfLines={1}>
            {product.unit || product.weight}
          </Text>
        ) : null}

        {/* Price & Action Row */}
        <View style={styles.priceActionRow}>
          <View style={styles.priceCol}>
            <Text style={[styles.sellingPrice, { color: colors.text }]}>₹{price}</Text>
            {hasDiscount && <Text style={styles.mrpPrice}>₹{mrp}</Text>}
          </View>

          {/* Add / Quantity Controls */}
          {isItemDisabled ? (
            <View style={[styles.disabledAddBtn, { backgroundColor: colors.border }]}>
              <Text style={[styles.disabledAddText, { color: colors.textSecondary }]}>N/A</Text>
            </View>
          ) : isOutOfStock ? (
            <View style={styles.disabledAddBtn}>
              <Text style={styles.disabledAddText}>N/A</Text>
            </View>
          ) : !isShopOpen ? (
            <TouchableOpacity
              onPress={handleAdd}
              style={[styles.disabledAddBtn, { backgroundColor: colors.border }]}
              activeOpacity={0.8}
              id={`shop-prod-closed-${product.id || product.productId}`}
            >
              <Text style={[styles.disabledAddText, { color: colors.textSecondary }]}>Closed</Text>
            </TouchableOpacity>
          ) : qty > 0 ? (
            <View style={styles.qtyControlBox}>
              <TouchableOpacity
                onPress={handleRemove}
                style={styles.qtyBtn}
                activeOpacity={0.7}
                id={`shop-prod-dec-${product.id || product.productId}`}
              >
                <Ionicons name="remove" size={14} color="#15803D" />
              </TouchableOpacity>
              <Text style={styles.qtyText}>{qty}</Text>
              <TouchableOpacity
                onPress={handleAdd}
                style={styles.qtyBtn}
                activeOpacity={0.7}
                id={`shop-prod-inc-${product.id || product.productId}`}
              >
                <Ionicons name="add" size={14} color="#15803D" />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              onPress={handleAdd}
              style={[styles.addBtn, { backgroundColor: Colors.primary }]}
              activeOpacity={0.8}
              id={`shop-prod-add-${product.id || product.productId}`}
            >
              <Text style={styles.addBtnText}>ADD +</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

// Product Details Bottom Modal Component
function ProductDetailModal({ visible, product, shop, onClose }) {
  const { colors } = useTheme();
  const { addItem, removeItem, getItemQuantity } = useCart();

  if (!product) return null;

  const qty = getItemQuantity(product.id || product.productId);
  const price = product.finalPrice || product.price || 0;
  const mrp = product.originalPrice || product.mrp || 0;
  const hasDiscount = mrp > price;
  const discountPercent = hasDiscount ? Math.round(((mrp - price) / mrp) * 100) : 0;
  const isItemDisabled = isItemDisabledHelper(product);
  const isOutOfStock = isProductOutOfStockHelper(product);
  const imageUrl =
    product.image ||
    product.imageUrl ||
    CATEGORY_FALLBACKS[product.category] ||
    CATEGORY_FALLBACKS.Default;

  const isShopOpen = isMerchantOpen(shop);

  const handleAdd = () => {
    if (isItemDisabled) {
      Alert.alert(
        'Product Currently Unavailable',
        'This product is currently disabled and not available for ordering.',
        [{ text: 'OK' }]
      );
      return;
    }
    if (isOutOfStock) return;
    if (!isShopOpen) {
      Alert.alert(
        'Shop is Currently Closed',
        'This shop is currently closed. Please try again when it is open.',
        [{ text: 'OK' }]
      );
      return;
    }
    const shopRef = shop || { id: product.merchantId, name: product.merchantName || 'Local Shop' };
    const res = addItem(product, shopRef);
    if (res && res.error === 'SHOP_CLOSED') {
      Alert.alert(
        'Shop is Currently Closed',
        res.message || 'This shop is currently closed. Please try again when it is open.',
        [{ text: 'OK' }]
      );
      return;
    }
    if (res && res.error === 'ITEM_DISABLED') {
      Alert.alert('Item Unavailable', res.message || 'This item is currently unavailable.', [{ text: 'OK' }]);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleRemove = () => {
    removeItem(product.id || product.productId);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
          {/* Close Handle Bar */}
          <View style={styles.modalHeaderRow}>
            <View style={styles.modalCategoryPill}>
              <Text style={styles.modalCategoryText}>
                {product.category || 'Retail Product'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.modalCloseBtn} activeOpacity={0.7}>
              <Ionicons name="close" size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalScrollBody}>
            {/* Modal Image */}
            <View style={styles.modalImageWrap}>
              <Image source={{ uri: imageUrl }} style={styles.modalImage} resizeMode="cover" />
              {hasDiscount && !isItemDisabled && (
                <View style={styles.modalDiscountBadge}>
                  <Text style={styles.modalDiscountText}>{discountPercent}% OFF</Text>
                </View>
              )}
            </View>

            {/* Title & Unit */}
            <Text style={[styles.modalTitle, { color: colors.text }]}>{product.name}</Text>
            {product.unit || product.weight ? (
              <Text style={[styles.modalUnit, { color: colors.textSecondary }]}>
                {product.unit || product.weight}
              </Text>
            ) : null}

            {/* Price Box */}
            <View style={styles.modalPriceRow}>
              <Text style={[styles.modalPrice, { color: Colors.primary }]}>₹{price}</Text>
              {hasDiscount && <Text style={styles.modalMrp}>MRP ₹{mrp}</Text>}
              <View
                style={[
                  styles.modalStockBadge,
                  { backgroundColor: isItemDisabled ? '#F1F5F9' : isOutOfStock ? '#FEE2E2' : '#DCFCE7' },
                ]}
              >
                <Text
                  style={[
                    styles.modalStockText,
                    { color: isItemDisabled ? '#64748B' : isOutOfStock ? '#DC2626' : '#15803D' },
                  ]}
                >
                  {isItemDisabled ? 'Unavailable' : isOutOfStock ? 'Out of Stock' : 'In Stock'}
                </Text>
              </View>
            </View>

            {/* Description */}
            {product.description ? (
              <View style={styles.modalSection}>
                <Text style={[styles.modalSectionTitle, { color: colors.text }]}>Description</Text>
                <Text style={[styles.modalDesc, { color: colors.textSecondary }]}>
                  {product.description}
                </Text>
              </View>
            ) : null}

            {/* Specifications if available */}
            {product.specifications ? (
              <View style={styles.modalSection}>
                <Text style={[styles.modalSectionTitle, { color: colors.text }]}>Specifications</Text>
                <Text style={[styles.modalDesc, { color: colors.textSecondary }]}>
                  {product.specifications}
                </Text>
              </View>
            ) : null}
          </ScrollView>

          {/* Modal Bottom Action Bar */}
          <SafeAreaView edges={['bottom']} style={styles.modalBottomBar}>
            {isItemDisabled ? (
              <View style={[styles.modalOutOfStockBtn, { backgroundColor: colors.border }]}>
                <Text style={[styles.modalOutOfStockBtnText, { color: colors.textSecondary }]}>Product Currently Unavailable</Text>
              </View>
            ) : isOutOfStock ? (
              <View style={styles.modalOutOfStockBtn}>
                <Text style={styles.modalOutOfStockBtnText}>Out of Stock</Text>
              </View>
            ) : !isShopOpen ? (
              <TouchableOpacity
                onPress={handleAdd}
                style={[styles.modalOutOfStockBtn, { backgroundColor: colors.border }]}
                activeOpacity={0.8}
              >
                <Text style={[styles.modalOutOfStockBtnText, { color: colors.textSecondary }]}>Shop is Currently Closed</Text>
              </TouchableOpacity>
            ) : qty > 0 ? (
              <View style={styles.modalQtyRow}>
                <View style={styles.modalQtySelector}>
                  <TouchableOpacity onPress={handleRemove} style={styles.modalQtyBtn}>
                    <Ionicons name="remove" size={18} color="#15803D" />
                  </TouchableOpacity>
                  <Text style={styles.modalQtyNum}>{qty}</Text>
                  <TouchableOpacity onPress={handleAdd} style={styles.modalQtyBtn}>
                    <Ionicons name="add" size={18} color="#15803D" />
                  </TouchableOpacity>
                </View>
                <TouchableOpacity
                  onPress={onClose}
                  style={[styles.modalDoneBtn, { backgroundColor: Colors.primary }]}
                  activeOpacity={0.8}
                >
                  <Text style={styles.modalDoneBtnText}>Done • ₹{price * qty}</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                onPress={handleAdd}
                style={[styles.modalAddPrimaryBtn, { backgroundColor: Colors.primary }]}
                activeOpacity={0.85}
                id="shop-modal-add-btn"
              >
                <Ionicons name="cart" size={18} color="#FFFFFF" style={{ marginRight: 6 }} />
                <Text style={styles.modalAddPrimaryBtnText}>Add to Cart • ₹{price}</Text>
              </TouchableOpacity>
            )}
          </SafeAreaView>
        </View>
      </View>
    </Modal>
  );
}

// In-Shop Category Filter Sheet Component
function ShopCategoryFilterModal({ visible, categories, selectedCategory, onSelectCategory, onClose, productCounts }) {
  const { colors } = useTheme();

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.modalOverlay}>
        <View style={[styles.filterSheetCard, { backgroundColor: colors.card }]}>
          <View style={styles.filterSheetHeader}>
            <View style={styles.filterSheetTitleRow}>
              <Ionicons name="funnel" size={18} color={Colors.primary} />
              <Text style={[styles.filterSheetTitle, { color: colors.text }]}>Filter by Category</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.modalCloseBtn} activeOpacity={0.7}>
              <Ionicons name="close" size={22} color={colors.text} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.filterSheetList}>
            {categories.map((cat) => {
              const isSelected = selectedCategory === cat;
              const count = productCounts[cat] || 0;

              return (
                <TouchableOpacity
                  key={cat}
                  onPress={() => {
                    Haptics.selectionAsync();
                    onSelectCategory(cat);
                    onClose();
                  }}
                  style={[
                    styles.filterSheetItem,
                    { borderBottomColor: colors.border },
                    isSelected && { backgroundColor: 'rgba(21, 128, 61, 0.08)' },
                  ]}
                  activeOpacity={0.7}
                  id={`filter-cat-option-${cat.replace(/\s+/g, '-').toLowerCase()}`}
                >
                  <View style={styles.filterSheetItemLeft}>
                    <Text
                      style={[
                        styles.filterSheetItemName,
                        { color: isSelected ? Colors.primary : colors.text },
                        isSelected && { fontFamily: FontFamily.bold },
                      ]}
                    >
                      {cat === 'All' ? 'All Products' : cat}
                    </Text>
                    {count > 0 && (
                      <Text style={[styles.filterSheetItemCount, { color: colors.textSecondary }]}>
                        ({count} {count === 1 ? 'item' : 'items'})
                      </Text>
                    )}
                  </View>

                  {isSelected ? (
                    <Ionicons name="checkmark-circle" size={20} color={Colors.primary} />
                  ) : (
                    <Ionicons name="ellipse-outline" size={18} color={colors.textSecondary} />
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          {selectedCategory !== 'All' && (
            <SafeAreaView edges={['bottom']} style={styles.filterSheetFooter}>
              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync();
                  onSelectCategory('All');
                  onClose();
                }}
                style={[styles.clearFilterBtn, { borderColor: colors.border }]}
                activeOpacity={0.8}
              >
                <Text style={[styles.clearFilterBtnText, { color: colors.text }]}>Reset to All Products</Text>
              </TouchableOpacity>
            </SafeAreaView>
          )}
        </View>
      </View>
    </Modal>
  );
}

export default function ShopStorefrontScreen() {
  const { id: shopId } = useLocalSearchParams();
  const { colors, isDark } = useTheme();
  const { cartItems, totalItems, grandTotal, restaurantId } = useCart();
  const [shop, setShop] = useState(() => {
    const cached = getCachedMerchant(shopId);
    if (cached) return cached;
    const allMerchants = getCachedData(CACHE_KEYS.MERCHANTS) || [];
    const found = allMerchants.find((m) => m.id === shopId || m.merchantId === shopId);
    if (found) return found;
    return null;
  });
  const [products, setProducts] = useState(() => {
    const cached = getCachedMerchantProducts(shopId);
    if (cached && cached.length > 0) return cached;
    const all = getCachedData(CACHE_KEYS.ALL_PRODUCTS) || [];
    const matched = all.filter((p) => p.merchantId === shopId);
    return matched;
  });
  const [loading, setLoading] = useState(() => {
    if (hasCachedData(`merchant_products_${shopId}`)) return false;
    const all = getCachedData(CACHE_KEYS.ALL_PRODUCTS);
    const hasAny = all && all.some((p) => p.merchantId === shopId);
    return !hasAny;
  });
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);
  const [notFound, setNotFound] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [selectedProductForModal, setSelectedProductForModal] = useState(null);
  const [categoryModalVisible, setCategoryModalVisible] = useState(false);

  const loadStorefront = useCallback(async () => {
    if (!shopId) return;
    setLoading(true);
    setError(null);
    try {
      const shopData = await getMerchantById(shopId);
      if (shopData) {
        setShop(shopData);
        setCachedMerchant(shopId, shopData);
      }
      const prods = await getProductsByMerchant(shopId);
      const available = (prods || []).filter((p) => p.isAvailable !== false);
      setProducts(available);
      setCachedMerchantProducts(shopId, available);
    } catch (e) {
      setError(e?.message || 'Failed to load shop details');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [shopId]);

  // 1. Real-time Listeners (Document-level + Targeted by merchantId)
  useEffect(() => {
    let isMounted = true;
    if (!shopId) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    // 1. Single-merchant listener
    const unsubShop = listenToMerchant(shopId, (updatedShop) => {
      if (!isMounted) return;
      if (updatedShop) {
        setShop(updatedShop);
        setCachedMerchant(shopId, updatedShop);
        setNotFound(false);
      } else if (!hasCachedData(`merchant_${shopId}`)) {
        setNotFound(true);
      }
    });

    // 2. Targeted products listener for THIS shop only (where('merchantId', '==', shopId))
    const unsubProducts = listenToProductsByMerchant(shopId, (shopProds) => {
      if (!isMounted) return;
      const availableProds = (shopProds || []).filter((p) => p.isAvailable !== false);
      setProducts(availableProds);
      setCachedMerchantProducts(shopId, availableProds);
      setLoading(false);
    });

    return () => {
      isMounted = false;
      if (typeof unsubShop === 'function') unsubShop();
      if (typeof unsubProducts === 'function') unsubProducts();
    };
  }, [shopId]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const [shopData, prodsData] = await Promise.all([
        getMerchantById(shopId),
        getProductsByMerchant(shopId),
      ]);
      if (shopData) {
        setShop(shopData);
        setCachedMerchant(shopId, shopData);
      }
      if (prodsData) {
        const available = prodsData.filter((p) => p.isAvailable !== false);
        setProducts(available);
        setCachedMerchantProducts(shopId, available);
      }
    } catch (e) {
    } finally {
      setRefreshing(false);
    }
  }, [shopId]);

  // 3. Dynamic Categories present in THIS shop's products only
  const shopCategories = useMemo(() => {
    const cats = new Set();
    products.forEach((p) => {
      if (p.category) cats.add(p.category);
    });
    return ['All', ...Array.from(cats)];
  }, [products]);

  // 4. Product counts per category in this shop
  const productCounts = useMemo(() => {
    const counts = { All: products.length };
    products.forEach((p) => {
      if (p.category) {
        counts[p.category] = (counts[p.category] || 0) + 1;
      }
    });
    return counts;
  }, [products]);

  // 5. Filtered Products (by default ALL shop products are shown)
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesCategory =
        selectedCategory === 'All' ||
        (p.category && p.category.toLowerCase() === selectedCategory.toLowerCase());

      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q);

      return matchesCategory && matchesQuery;
    });
  }, [products, selectedCategory, searchQuery]);

  const isOpen = shop ? isMerchantOpen(shop) : false;
  const bannerUrl = resolveMerchantBannerImage(shop);

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    safeGoBack(router, '/shops');
  };

  // ─── NOT FOUND STATE ──────────────────────────────────────────────────
  if (notFound) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.centerContainer}>
          <View style={styles.notFoundIconCircle}>
            <Ionicons name="storefront-outline" size={54} color={Colors.primary} />
          </View>
          <Text style={[styles.notFoundTitle, { color: colors.text }]}>Shop Not Found</Text>
          <Text style={styles.notFoundSubtitle}>
            The shop may have been removed, renamed, or is currently unavailable.
          </Text>
          <TouchableOpacity
            onPress={() => router.replace('/shops')}
            style={[styles.exploreBtn, { backgroundColor: Colors.primary }]}
            activeOpacity={0.8}
            id="shop-not-found-browse-btn"
          >
            <Ionicons name="arrow-back" size={16} color="#fff" />
            <Text style={styles.exploreBtnText}>Browse Local Shops</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ─── ERROR STATE ──────────────────────────────────────────────────────
  if (error) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={styles.centerContainer}>
          <View style={styles.errorIconCircle}>
            <Ionicons name="alert-circle-outline" size={54} color="#EF4444" />
          </View>
          <Text style={[styles.errorTitle, { color: colors.text }]}>Couldn't Load Shop</Text>
          <Text style={styles.errorSubtitle}>{error}</Text>
          <View style={styles.errorActions}>
            <TouchableOpacity
              onPress={loadStorefront}
              style={[styles.retryBtn, { backgroundColor: Colors.primary }]}
              activeOpacity={0.8}
            >
              <Ionicons name="refresh" size={16} color="#fff" />
              <Text style={styles.retryBtnText}>Try Again</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => router.replace('/shops')}
              style={[styles.homeBtn, { borderColor: colors.border }]}
              activeOpacity={0.8}
            >
              <Text style={[styles.homeBtnText, { color: colors.text }]}>Back to Shops</Text>
            </TouchableOpacity>
          </View>
        </View>
      </SafeAreaView>
    );
  }



  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* ─── A. STOREFRONT BANNER & HEADER ────────────────────────────── */}
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
        contentContainerStyle={{ paddingBottom: totalItems > 0 ? 90 : 30 }}
      >
        {/* Banner Section */}
        <View style={styles.bannerWrap}>
          <LazyImage
            source={{ uri: bannerUrl }}
            style={styles.bannerImage}
            width={600}
            quality={80}
            resizeMode="cover"
          />
          <LinearGradient
            colors={['rgba(0,0,0,0.45)', 'transparent', 'rgba(0,0,0,0.85)']}
            style={styles.bannerGradient}
          />

          {/* Floating Back Button */}
          <SafeAreaView edges={['top']} style={styles.topBarSafe}>
            <TouchableOpacity
              onPress={handleBack}
              style={styles.floatingBackBtn}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              id="shop-storefront-back-btn"
            >
              <Ionicons name="arrow-back" size={20} color="#FFFFFF" />
            </TouchableOpacity>

            <GlobalCartButton testID="shop-storefront-cart-btn" />
          </SafeAreaView>

          {/* Store Status Pill on Banner */}
          <View
            style={[
              styles.storeStatusBadge,
              { backgroundColor: isOpen ? 'rgba(21, 128, 61, 0.95)' : 'rgba(220, 38, 38, 0.95)' },
            ]}
          >
            <View
              style={[
                styles.storeStatusDot,
                { backgroundColor: isOpen ? '#4ADE80' : '#FCA5A5' },
              ]}
            />
            <Text style={styles.storeStatusText}>
              {isOpen ? 'Open Now' : 'Currently Closed'}
            </Text>
          </View>
        </View>

        {/* Store Information Card */}
        <View style={[styles.storeInfoCard, { backgroundColor: colors.card }, Shadow.sm]}>
          <View style={styles.storeTitleRow}>
            <Text style={[styles.storeName, { color: colors.text }]} numberOfLines={2}>
              {shop?.name || 'Local Shop'}
            </Text>
            {shop?.isVerified !== false && (
              <View style={styles.storeVerifiedPill}>
                <Ionicons name="shield-checkmark" size={13} color={Colors.primary} />
                <Text style={styles.storeVerifiedText}>Verified</Text>
              </View>
            )}
          </View>

          <Text style={[styles.storeCategory, { color: Colors.primary }]}>
            🛍️ {shop?.category || 'Retail Store'}
          </Text>

          {shop?.description ? (
            <Text style={[styles.storeDesc, { color: colors.textSecondary }]} numberOfLines={2}>
              {shop.description}
            </Text>
          ) : null}

          {/* Meta Information Bar */}
          <View style={styles.storeMetaGrid}>
            <View style={styles.storeMetaCol}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <Ionicons name="star" size={14} color="#D97706" />
                <Text style={styles.storeRatingNum}>{shop?.rating || '4.5'}</Text>
              </View>
              <Text style={styles.storeMetaLabel}>{shop?.reviewCount || '20+'} ratings</Text>
            </View>

            <View style={styles.storeMetaDivider} />

            <View style={styles.storeMetaCol}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <Ionicons name="location-outline" size={14} color={Colors.primary} />
                <Text style={[styles.storeMetaVal, { color: colors.text }]} numberOfLines={1}>
                  {shop?.area || shop?.city || 'Banahatti'}
                </Text>
              </View>
              <Text style={styles.storeMetaLabel}>Neighborhood</Text>
            </View>

            <View style={styles.storeMetaDivider} />

            <View style={styles.storeMetaCol}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                <Ionicons name="time-outline" size={14} color={Colors.primary} />
                <Text style={[styles.storeMetaVal, { color: colors.text }]}>
                  {shop?.openingTime || '9 AM'} - {shop?.closingTime || '9 PM'}
                </Text>
              </View>
              <Text style={styles.storeMetaLabel}>Store Hours</Text>
            </View>
          </View>

          {/* Closed Warning Banner */}
          {!isOpen && (
            <View style={styles.closedWarningBanner}>
              <Ionicons name="information-circle" size={16} color="#DC2626" />
              <Text style={styles.closedWarningText}>
                This shop is currently closed. You can browse products now.
              </Text>
            </View>
          )}
        </View>

        {/* ─── B. IN-SHOP SEARCH (Clean Search without duplicate category chips) ─── */}
        <View style={styles.controlsSection}>
          <View
            style={[
              styles.inShopSearchBox,
              { backgroundColor: isDark ? '#1F2937' : '#F9FAFB', borderColor: colors.border },
            ]}
          >
            <Ionicons name="search" size={16} color={Colors.primary} />
            <TextInput
              style={[styles.inShopSearchInput, { color: colors.text }]}
              placeholder="Search products in this shop..."
              placeholderTextColor={colors.textSecondary}
              value={searchQuery}
              onChangeText={setSearchQuery}
              id="shop-product-search-input"
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')} style={{ padding: 4 }}>
                <Ionicons name="close-circle" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* ─── C. STORE CATALOG & COMPACT FILTER ───────────────────────── */}
        <View style={styles.productsSection}>
          <View style={styles.productsSectionHeader}>
            <View style={styles.catalogTitleGroup}>
              <Text style={[styles.productsSectionTitle, { color: colors.text }]}>
                {selectedCategory === 'All' ? 'Store Catalog' : selectedCategory}
              </Text>
              <Text style={[styles.productsCount, { color: colors.textSecondary }]}>
                {filteredProducts.length} {filteredProducts.length === 1 ? 'item' : 'items'}
              </Text>
            </View>

            {/* Compact In-Shop Category Filter Button */}
            {shopCategories.length > 2 && (
              <TouchableOpacity
                onPress={() => {
                  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  setCategoryModalVisible(true);
                }}
                style={[
                  styles.compactFilterBtn,
                  {
                    borderColor: selectedCategory !== 'All' ? Colors.primary : colors.border,
                    backgroundColor:
                      selectedCategory !== 'All'
                        ? 'rgba(21, 128, 61, 0.10)'
                        : isDark
                        ? '#1F2937'
                        : '#FFFFFF',
                  },
                ]}
                activeOpacity={0.7}
                id="shop-category-filter-btn"
              >
                <Ionicons
                  name="funnel-outline"
                  size={12}
                  color={selectedCategory !== 'All' ? Colors.primary : colors.textSecondary}
                />
                <Text
                  style={[
                    styles.compactFilterBtnText,
                    { color: selectedCategory !== 'All' ? Colors.primary : colors.text },
                    selectedCategory !== 'All' && { fontFamily: FontFamily.bold },
                  ]}
                  numberOfLines={1}
                >
                  {selectedCategory === 'All' ? 'Filter' : selectedCategory}
                </Text>
                <Ionicons
                  name="chevron-down"
                  size={12}
                  color={selectedCategory !== 'All' ? Colors.primary : colors.textSecondary}
                />
              </TouchableOpacity>
            )}
          </View>

          {/* Active Filter Indicator Tag */}
          {selectedCategory !== 'All' && (
            <View style={styles.activeFilterTagRow}>
              <View style={styles.activeFilterTag}>
                <Text style={styles.activeFilterTagText}>Filtered by: {selectedCategory}</Text>
                <TouchableOpacity
                  onPress={() => {
                    Haptics.selectionAsync();
                    setSelectedCategory('All');
                  }}
                  style={{ marginLeft: 4 }}
                >
                  <Ionicons name="close-circle" size={14} color={Colors.primary} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          {loading && filteredProducts.length === 0 ? (
            <View style={styles.productGrid}>
              {[1, 2, 3, 4].map((i) => (
                <View key={i} style={styles.gridCol}>
                  <View style={[styles.productCard, { backgroundColor: colors.card, height: 180, justifyContent: 'center', alignItems: 'center', opacity: 0.6 }]}>
                    <ActivityIndicator size="small" color={Colors.primary} />
                  </View>
                </View>
              ))}
            </View>
          ) : filteredProducts.length === 0 ? (
            <View style={styles.emptyProductsCard}>
              <Text style={{ fontSize: 40, marginBottom: 8 }}>🛍️</Text>
              <Text style={[styles.emptyProductsTitle, { color: colors.text }]}>
                {searchQuery || selectedCategory !== 'All'
                  ? 'No matching products'
                  : 'No products available'}
              </Text>
              <Text style={styles.emptyProductsSubtitle}>
                {searchQuery || selectedCategory !== 'All'
                  ? 'Try searching with a different term or clearing the filter.'
                  : "This shop hasn't added products yet. Check back soon!"}
              </Text>
              {(searchQuery || selectedCategory !== 'All') && (
                <TouchableOpacity
                  onPress={() => {
                    setSearchQuery('');
                    setSelectedCategory('All');
                  }}
                  style={[styles.clearSearchBtn, { backgroundColor: Colors.primary }]}
                >
                  <Text style={styles.clearSearchBtnText}>Show All Products</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={styles.productGrid}>
              {filteredProducts.map((prod) => (
                <View key={prod.id || prod.productId} style={styles.gridCol}>
                  <ProductCard
                    product={prod}
                    shop={shop}
                    onCardPress={(p) => setSelectedProductForModal(p)}
                  />
                </View>
              ))}
            </View>
          )}
        </View>
      </ScrollView>

      {/* ─── D. FLOATING BOTTOM CART BAR ──────────────────────────────── */}
      {totalItems > 0 && (
        <View style={styles.cartBarWrapper}>
          <TouchableOpacity
            onPress={() => router.push('/cart')}
            style={styles.cartBarTouchable}
            activeOpacity={0.92}
            id="shop-view-cart-bar-btn"
          >
            <LinearGradient
              colors={['#15803D', '#166534']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.cartBarGradient}
            >
              <View style={styles.cartBadgeCircle}>
                <Text style={styles.cartBadgeNumber}>{totalItems}</Text>
              </View>

              <View style={styles.cartTextGroup}>
                <Text style={styles.cartBarLabel}>
                  {totalItems} {totalItems === 1 ? 'item added' : 'items added'}
                </Text>
                <Text style={styles.cartShopName} numberOfLines={1}>
                  {shop?.name || 'Local Shop'}
                </Text>
              </View>

              <View style={styles.cartPriceGroup}>
                <Text style={styles.cartBarTotal}>₹{grandTotal || 0}</Text>
                <Text style={styles.cartViewText}>View Cart ➔</Text>
              </View>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      )}

      {/* ─── E. PRODUCT DETAILS MODAL ─────────────────────────────────── */}
      <ProductDetailModal
        visible={!!selectedProductForModal}
        product={selectedProductForModal}
        shop={shop}
        onClose={() => setSelectedProductForModal(null)}
      />

      {/* ─── F. IN-SHOP CATEGORY FILTER MODAL ─────────────────────────── */}
      <ShopCategoryFilterModal
        visible={categoryModalVisible}
        categories={shopCategories}
        selectedCategory={selectedCategory}
        onSelectCategory={(cat) => setSelectedCategory(cat)}
        onClose={() => setCategoryModalVisible(false)}
        productCounts={productCounts}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  bannerWrap: {
    width: '100%',
    height: 200,
    position: 'relative',
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  bannerGradient: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
  },
  topBarSafe: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.sm,
    zIndex: 10,
  },
  floatingBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  floatingCartBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  floatingCartBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: Colors.primary,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  floatingCartBadgeText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 10,
  },
  storeStatusBadge: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  storeStatusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  storeStatusText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
  },

  storeInfoCard: {
    marginHorizontal: Spacing.base,
    marginTop: -24,
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    gap: 6,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.06)',
  },
  storeTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  storeName: {
    flex: 1,
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xl,
    lineHeight: 24,
  },
  storeVerifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(21, 128, 61, 0.10)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  storeVerifiedText: {
    color: Colors.primary,
    fontFamily: FontFamily.bold,
    fontSize: 10,
  },
  storeCategory: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.xs,
  },
  storeDesc: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    lineHeight: 16,
  },

  storeMetaGrid: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingTop: Spacing.sm,
    marginTop: 4,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
  },
  storeMetaCol: {
    alignItems: 'center',
    gap: 2,
    flex: 1,
  },
  storeRatingNum: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#D97706',
  },
  storeMetaVal: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    maxWidth: 90,
  },
  storeMetaLabel: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: Colors.textSecondary,
  },
  storeMetaDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(0,0,0,0.08)',
  },

  closedWarningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
    marginTop: 6,
  },
  closedWarningText: {
    flex: 1,
    color: '#DC2626',
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
  },

  controlsSection: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.md,
  },
  inShopSearchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    paddingHorizontal: Spacing.sm,
    height: 42,
    gap: 8,
  },
  inShopSearchInput: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    paddingVertical: 0,
  },

  productsSection: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.md,
  },
  productsSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  catalogTitleGroup: {
    flex: 1,
  },
  productsSectionTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
  },
  productsCount: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    marginTop: 1,
  },
  compactFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    maxWidth: 160,
  },
  compactFilterBtnText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
  },
  activeFilterTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  activeFilterTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(21, 128, 61, 0.10)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  activeFilterTagText: {
    color: Colors.primary,
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.xs,
  },

  productGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginHorizontal: -5,
  },
  gridCol: {
    width: '50%',
    paddingHorizontal: 5,
    marginBottom: 10,
  },
  productCard: {
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.06)',
  },
  productImageWrap: {
    width: '100%',
    height: 120,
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
  discountText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  outOfStockOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  outOfStockText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
  },

  productBody: {
    padding: 8,
    gap: 3,
  },
  productName: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    lineHeight: 16,
    height: 32,
  },
  productUnit: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
  },
  priceActionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  priceCol: {
    flex: 1,
  },
  sellingPrice: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  mrpPrice: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
  },
  addBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 10,
  },
  disabledAddBtn: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  disabledAddText: {
    color: '#9CA3AF',
    fontFamily: FontFamily.medium,
    fontSize: 10,
  },
  qtyControlBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#15803D',
    borderRadius: 6,
    overflow: 'hidden',
  },
  qtyBtn: {
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  qtyText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#15803D',
    minWidth: 14,
    textAlign: 'center',
  },

  shopCatChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  emptyProductsCard: {
    alignItems: 'center',
    padding: Spacing.xl,
    borderRadius: BorderRadius.lg,
    backgroundColor: 'rgba(0,0,0,0.02)',
    marginTop: Spacing.sm,
  },
  emptyProductsTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    textAlign: 'center',
  },
  emptyProductsSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
    maxWidth: 260,
  },
  clearSearchBtn: {
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
  },
  clearSearchBtnText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
  },

  // Floating Cart Bar
  cartBarWrapper: {
    position: 'absolute',
    bottom: 14,
    left: 14,
    right: 14,
    zIndex: 100,
    ...Shadow.lg,
  },
  cartBarTouchable: {
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
  },
  cartBarGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 52,
    gap: 10,
  },
  cartBadgeCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.25)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cartBadgeNumber: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
  },
  cartTextGroup: {
    flex: 1,
  },
  cartBarLabel: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
  },
  cartShopName: {
    color: 'rgba(255,255,255,0.85)',
    fontFamily: FontFamily.regular,
    fontSize: 10,
  },
  cartPriceGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cartBarTotal: {
    color: '#FFFFFF',
    fontFamily: FontFamily.extraBold,
    fontSize: FontSize.sm,
  },
  cartViewText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
  },

  // Modal Styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '85%',
    paddingTop: Spacing.sm,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingBottom: Spacing.xs,
  },
  modalCategoryPill: {
    backgroundColor: 'rgba(21, 128, 61, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  modalCategoryText: {
    color: Colors.primary,
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
  },
  modalCloseBtn: {
    padding: 4,
  },
  modalScrollBody: {
    padding: Spacing.base,
    gap: 8,
  },
  modalImageWrap: {
    width: '100%',
    height: 180,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 6,
  },
  modalImage: {
    width: '100%',
    height: '100%',
  },
  modalDiscountBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: '#DC2626',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  modalDiscountText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
  },
  modalTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    lineHeight: 24,
  },
  modalUnit: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
  },
  modalPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  modalPrice: {
    fontFamily: FontFamily.extraBold,
    fontSize: FontSize.xl,
  },
  modalMrp: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
  },
  modalStockBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
  },
  modalStockText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
  },
  modalSection: {
    marginTop: 6,
    gap: 3,
  },
  modalSectionTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  modalDesc: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    lineHeight: 18,
  },
  modalBottomBar: {
    padding: Spacing.base,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
  },
  modalAddPrimaryBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    height: 48,
    borderRadius: BorderRadius.full,
    paddingHorizontal: 20,
    ...Shadow.sm,
  },
  modalAddPrimaryBtnText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    letterSpacing: 0.3,
  },
  modalAddBtn: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    height: 48,
    borderRadius: BorderRadius.full,
    paddingHorizontal: 20,
    ...Shadow.sm,
  },
  modalAddBtnText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    letterSpacing: 0.3,
  },
  modalOutOfStockBtn: {
    height: 48,
    borderRadius: BorderRadius.full,
    backgroundColor: '#F3F4F6',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalOutOfStockBtnText: {
    color: '#9CA3AF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  modalQtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  modalQtySelector: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    borderWidth: 1.5,
    borderColor: '#15803D',
    borderRadius: BorderRadius.full,
    paddingHorizontal: 6,
    height: 46,
  },
  modalQtyBtn: {
    paddingHorizontal: 12,
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalQtyNum: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    color: '#15803D',
    minWidth: 24,
    textAlign: 'center',
  },
  modalDoneBtn: {
    flex: 1,
    height: 46,
    borderRadius: BorderRadius.full,
    justifyContent: 'center',
    alignItems: 'center',
    ...Shadow.sm,
  },
  modalDoneBtnText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },

  // In-Shop Category Filter Sheet Styles
  filterSheetCard: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '75%',
    paddingTop: Spacing.sm,
  },
  filterSheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(0,0,0,0.06)',
  },
  filterSheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterSheetTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
  },
  filterSheetList: {
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.xs,
  },
  filterSheetItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderRadius: BorderRadius.sm,
  },
  filterSheetItemLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  filterSheetItemName: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
  },
  filterSheetItemCount: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
  },
  filterSheetFooter: {
    padding: Spacing.base,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
  },
  clearFilterBtn: {
    height: 44,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  clearFilterBtnText: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.xs,
  },

  // Center / Empty / Skeleton
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.xl,
    gap: Spacing.sm,
  },
  notFoundIconCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: 'rgba(21, 128, 61, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  notFoundTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xl,
    textAlign: 'center',
  },
  notFoundSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 280,
    marginBottom: Spacing.sm,
  },
  exploreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: BorderRadius.full,
  },
  exploreBtnText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },

  errorIconCircle: {
    width: 90,
    height: 90,
    borderRadius: 45,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  errorTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xl,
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

  skeletonHeader: {
    padding: Spacing.base,
  },
});
