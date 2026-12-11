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
  StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { useCart } from '../context/CartContext';
import { Toast } from '../components/ui/Toast';
import GlobalCartButton from '../components/cart/GlobalCartButton';
import Haptics from '../utils/haptics.js';
import LazyImage from '../components/ui/LazyImage';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import {
  listenToMerchants,
  isMerchantOpen,
  BUSINESS_TYPES,
  MEAT_EGGS_CATEGORIES,
} from '@fooddelivery/shared/services/merchantService';
import { resolveMerchantBannerImage } from '@fooddelivery/shared/services/imageResolver';
import {
  listenToProducts,
  isItemDisabled,
  isProductOutOfStock,
  PRODUCT_TYPES,
} from '@fooddelivery/shared/services/catalogService';
import {
  getCachedData,
  setCachedData,
  hasCachedData,
  CACHE_KEYS,
} from '@fooddelivery/shared/services/cacheService';

const { width } = Dimensions.get('window');

const MEAT_CATEGORIES_DATA = [
  { id: 'ALL', name: 'All Produce', emoji: '🥩' },
  { id: 'CHICKEN', name: 'Chicken', emoji: '🍗' },
  { id: 'MUTTON', name: 'Mutton', emoji: '🍖' },
  { id: 'FISH', name: 'Fish & Seafood', emoji: '🐟' },
  { id: 'EGGS', name: 'Fresh Eggs', emoji: '🥚' },
  { id: 'NATI', name: 'Country & Nati', emoji: '🐔' },
];

const CATEGORY_IMAGE_FALLBACKS = {
  Chicken: 'https://images.unsplash.com/photo-1587593810167-a84920ea0781?auto=format&fit=crop&w=500&q=75',
  Mutton: 'https://images.unsplash.com/photo-1603048588665-791ca8aea617?auto=format&fit=crop&w=500&q=75',
  Fish: 'https://images.unsplash.com/photo-1534483509719-3feaee7c30da?auto=format&fit=crop&w=500&q=75',
  Eggs: 'https://images.unsplash.com/photo-1582722872445-44dc5f7e3c8f?auto=format&fit=crop&w=500&q=75',
  Default: 'https://images.unsplash.com/photo-1607623814075-e51df1bdc82f?auto=format&fit=crop&w=500&q=75',
};

const CUT_TYPES = ['Curry Cut', 'Biryani Cut', 'Boneless', 'Whole / Uncut'];
const SKIN_OPTIONS = ['Without Skin', 'With Skin'];

// Vendor Card
function VendorCard({ item, onPress }) {
  const { colors } = useTheme();
  const isOpen = isMerchantOpen(item);
  const imageUrl = resolveMerchantBannerImage(item);

  return (
    <TouchableOpacity
      onPress={() => onPress(item)}
      style={[styles.vendorCard, { backgroundColor: colors.card }, Shadow.sm]}
      activeOpacity={0.92}
      id={`meat-vendor-card-${item.id}`}
    >
      <View style={styles.vendorImageWrap}>
        <LazyImage
          source={{ uri: imageUrl }}
          style={styles.vendorImage}
          width={400}
          quality={75}
          resizeMode="cover"
        />
        <LinearGradient
          colors={['transparent', 'rgba(0,0,0,0.7)']}
          style={styles.imageOverlay}
        />
        <View style={styles.badgeRow}>
          <View style={[styles.statusBadge, { backgroundColor: isOpen ? 'rgba(16,185,129,0.92)' : 'rgba(239,68,68,0.92)' }]}>
            <View style={[styles.statusDot, { backgroundColor: isOpen ? '#A7F3D0' : '#FECACA' }]} />
            <Text style={styles.statusBadgeText}>{isOpen ? 'Open Now' : 'Closed'}</Text>
          </View>
          <View style={styles.expressBadge}>
            <Ionicons name="flash" size={10} color="#F59E0B" />
            <Text style={styles.expressText}>30 MINS</Text>
          </View>
        </View>

        <View style={styles.vendorRatingBadge}>
          <Ionicons name="star" size={11} color="#F59E0B" />
          <Text style={styles.ratingText}>{item.rating || '4.8'}</Text>
        </View>
      </View>

      <View style={styles.vendorDetails}>
        <Text style={[styles.vendorName, { color: colors.text }]} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={[styles.vendorCategory, { color: colors.textSecondary }]} numberOfLines={1}>
          {item.category || 'Fresh Chicken & Mutton'} • {item.area || 'Banahatti'}
        </Text>
        <View style={styles.vendorMetaRow}>
          <Ionicons name="time-outline" size={12} color={colors.textSecondary} />
          <Text style={[styles.vendorTiming, { color: colors.textSecondary }]}>
            {item.openingTime || '07:30 AM'} - {item.closingTime || '08:30 PM'}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

// Product Card with Realtime Out of Stock & Closed Store Prevention
function MeatProductCard({ item, parentMerchant, onAddToCart }) {
  const { colors } = useTheme();
  const { cartItems, updateQuantity } = useCart();

  const isStoreOpen = parentMerchant ? isMerchantOpen(parentMerchant) : true;
  const isDisabled = isItemDisabled(item);
  const isOutOfStock = isProductOutOfStock(item);
  const isOrderable = isStoreOpen && !isDisabled && !isOutOfStock;

  const currentCartItem = cartItems.find(c => c.id === item.id);
  const cartQty = currentCartItem ? currentCartItem.quantity : 0;

  const sellingPrice = Number(item.finalPrice || item.price || item.sellingPrice || 0);
  const mrp = Number(item.mrp || item.originalPrice || sellingPrice);
  const hasDiscount = mrp > sellingPrice && sellingPrice > 0;
  const discountPercent = hasDiscount ? Math.round(((mrp - sellingPrice) / mrp) * 100) : 0;

  const imgUrl = item.image || item.imageUrl || CATEGORY_IMAGE_FALLBACKS.Chicken;

  return (
    <View style={[styles.productCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
      <View style={styles.productImageWrap}>
        <LazyImage
          source={{ uri: imgUrl }}
          style={styles.productImage}
          width={220}
          quality={70}
          resizeMode="cover"
        />
        {hasDiscount && isOrderable && (
          <View style={styles.productDiscountBadge}>
            <Text style={styles.discountText}>{discountPercent}% OFF</Text>
          </View>
        )}
        {!isStoreOpen ? (
          <View style={styles.productOverlayBadgeClosed}>
            <Text style={styles.overlayBadgeText}>STORE CLOSED</Text>
          </View>
        ) : isDisabled ? (
          <View style={styles.productOverlayBadgeDisabled}>
            <Text style={styles.overlayBadgeText}>UNAVAILABLE</Text>
          </View>
        ) : isOutOfStock ? (
          <View style={styles.productOverlayBadgeOutOfStock}>
            <Text style={styles.overlayBadgeText}>OUT OF STOCK</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.productDetails}>
        <Text style={[styles.productName, { color: colors.text }]} numberOfLines={1}>
          {item.name}
        </Text>
        <Text style={[styles.productUnit, { color: colors.textSecondary }]}>
          {item.unit || item.portion || '1 kg'}
        </Text>

        <View style={styles.priceAndActionRow}>
          <View>
            <View style={styles.priceRow}>
              <Text style={[styles.sellingPrice, { color: colors.text }]}>₹{sellingPrice}</Text>
              {hasDiscount && <Text style={styles.mrpPrice}>₹{mrp}</Text>}
            </View>
          </View>

          {/* Add / Qty Control */}
          {cartQty > 0 ? (
            <View style={styles.qtyControlContainer}>
              <TouchableOpacity
                onPress={() => updateQuantity(item.id, cartQty - 1)}
                style={styles.qtyBtn}
                activeOpacity={0.7}
              >
                <Ionicons name="remove" size={14} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.qtyText}>{cartQty}</Text>
              <TouchableOpacity
                onPress={() => {
                  if (!isOrderable) {
                    Toast.error('Item cannot be added currently');
                    return;
                  }
                  updateQuantity(item.id, cartQty + 1);
                }}
                style={styles.qtyBtn}
                activeOpacity={0.7}
              >
                <Ionicons name="add" size={14} color="#fff" />
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              onPress={() => {
                if (!isOrderable) {
                  if (!isStoreOpen) Toast.error('This store is currently closed.');
                  else if (isDisabled) Toast.error('This product is currently disabled.');
                  else if (isOutOfStock) Toast.error('This product is currently out of stock.');
                  return;
                }
                onAddToCart(item, parentMerchant);
              }}
              disabled={!isOrderable}
              style={[
                styles.addBtn,
                !isOrderable && styles.addBtnDisabled,
              ]}
              activeOpacity={0.8}
            >
              <Text style={[styles.addBtnText, !isOrderable && styles.addBtnTextDisabled]}>
                {isOrderable ? '+ ADD' : 'CLOSED'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
}

const filterMeatMerchants = (merchants) => {
  return (merchants || []).filter(m => {
    return m.businessType === BUSINESS_TYPES.MEAT_AND_EGGS ||
      m.businessType === 'MEAT_AND_EGGS' ||
      m.businessType === 'MEAT_EGGS' ||
      (m.id && (m.id.startsWith('mch_meat_') || m.id.startsWith('meat_')));
  });
};

const filterMeatProducts = (products, meatMerchants) => {
  const meatMerchantIdSet = new Set((meatMerchants || []).map(m => m.id));
  return (products || []).filter(p => {
    const isMeatProdType = p.productType === PRODUCT_TYPES.MEAT_AND_EGGS || p.productType === 'MEAT_AND_EGGS';
    const belongsToMeatMerchant = (p.merchantId && meatMerchantIdSet.has(p.merchantId)) ||
      (p.restaurantId && meatMerchantIdSet.has(p.restaurantId)) ||
      (p.id && (p.id.startsWith('meat_') || p.id.startsWith('prod_meat_')));
    return isMeatProdType || belongsToMeatMerchant;
  });
};

export default function MeatAndEggsScreen() {
  const { colors, isDark } = useTheme();
  const { addItem } = useCart();

  const [merchants, setMerchants] = useState(() => {
    const all = getCachedData(CACHE_KEYS.MERCHANTS);
    return filterMeatMerchants(all);
  });
  const [products, setProducts] = useState(() => {
    const allM = getCachedData(CACHE_KEYS.MERCHANTS) || [];
    const meatM = filterMeatMerchants(allM);
    const allP = getCachedData(CACHE_KEYS.ALL_PRODUCTS) || [];
    return filterMeatProducts(allP, meatM);
  });
  const [loading, setLoading] = useState(() => {
    const allM = getCachedData(CACHE_KEYS.MERCHANTS);
    return !allM || allM.length === 0;
  });
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  // Meat Cut & Skin Customization Modal
  const [customizingProduct, setCustomizingProduct] = useState(null);
  const [customizingVendor, setCustomizingVendor] = useState(null);
  const [selectedCut, setSelectedCut] = useState('Curry Cut');
  const [selectedSkin, setSelectedSkin] = useState('Without Skin');

  const loadData = useCallback(() => {
    let latestMerchants = getCachedData(CACHE_KEYS.MERCHANTS) || [];
    let latestProducts = getCachedData(CACHE_KEYS.ALL_PRODUCTS) || [];

    const syncFilteredData = () => {
      const meatMerchants = filterMeatMerchants(latestMerchants);
      const meatProducts = filterMeatProducts(latestProducts, meatMerchants);

      setMerchants(meatMerchants);
      setProducts(meatProducts);
      setLoading(false);
    };

    const unsubMerchants = listenToMerchants((allMerchants) => {
      latestMerchants = allMerchants || [];
      setCachedData(CACHE_KEYS.MERCHANTS, allMerchants);
      syncFilteredData();
    });

    const unsubProducts = listenToProducts((allProducts) => {
      latestProducts = allProducts || [];
      setCachedData(CACHE_KEYS.ALL_PRODUCTS, allProducts);
      syncFilteredData();
    });

    return () => {
      unsubMerchants();
      unsubProducts();
    };
  }, []);

  useEffect(() => {
    const cleanup = loadData();
    return cleanup;
  }, [loadData]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setTimeout(() => setRefreshing(false), 800);
  }, []);

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    safeGoBack(router, '/(tabs)');
  };

  const handleVendorPress = (vendor) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({
      pathname: `/shop/${vendor.id}`,
      params: {
        id: vendor.id,
        name: vendor.name,
        category: vendor.category || 'Chicken & Mutton',
      },
    });
  };

  const handleAddToCart = (product, parentVendor) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const cat = (product.category || '').toLowerCase();
    const name = (product.name || '').toLowerCase();
    const isMeatCut = cat.includes('chicken') || cat.includes('mutton') || cat.includes('fish') || cat.includes('meat') ||
      name.includes('chicken') || name.includes('mutton') || name.includes('fish') || name.includes('nati');

    if (isMeatCut) {
      setCustomizingProduct(product);
      setCustomizingVendor(parentVendor);
      setSelectedCut('Curry Cut');
      setSelectedSkin('Without Skin');
    } else {
      confirmAddToCart(product, parentVendor, null, null);
    }
  };

  const confirmAddToCart = async (product, parentVendor, cut = null, skin = null) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const vendorContext = parentVendor || merchants.find(m => m.id === product.merchantId) || {
        id: product.merchantId || 'mch_meat_default',
        name: 'Fresh Chicken & Mutton Store',
        businessType: 'MEAT_AND_EGGS',
        category: 'Chicken & Mutton',
      };
      await addItem(product, vendorContext, false, {
        selectedCut: cut || null,
        selectedSkin: skin || null,
      });
      const cutDesc = [cut, skin].filter(Boolean).join(' • ');
      Toast.success(`Added ${product.name}${cutDesc ? ` (${cutDesc})` : ''} to cart`);
      setCustomizingProduct(null);
      setCustomizingVendor(null);
    } catch (err) {
      console.warn('[MeatAndEggs] Add to cart error:', err?.message);
      Toast.error(err?.message || 'Could not add item');
    }
  };

  // Filtered lists based on category and search
  const filteredVendors = useMemo(() => {
    return merchants.filter(m => {
      const matchesSearch = !searchQuery ||
        m.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.category?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        m.area?.toLowerCase().includes(searchQuery.toLowerCase());

      let matchesCat = true;
      const cat = (m.category || '').toLowerCase();
      if (selectedCategory === 'CHICKEN') matchesCat = cat.includes('chicken');
      else if (selectedCategory === 'MUTTON') matchesCat = cat.includes('mutton');
      else if (selectedCategory === 'FISH') matchesCat = cat.includes('fish') || cat.includes('seafood');
      else if (selectedCategory === 'EGGS') matchesCat = cat.includes('egg');
      else if (selectedCategory === 'NATI') matchesCat = cat.includes('nati') || cat.includes('country');

      return matchesSearch && matchesCat;
    });
  }, [merchants, searchQuery, selectedCategory]);

  const filteredProducts = useMemo(() => {
    return products.filter(p => {
      const matchesSearch = !searchQuery ||
        p.name?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.category?.toLowerCase().includes(searchQuery.toLowerCase());

      let matchesCat = true;
      const cat = (p.category || '').toLowerCase();
      if (selectedCategory === 'CHICKEN') {
        matchesCat = cat === 'fresh chicken' || (cat.includes('chicken') && !cat.includes('country') && !cat.includes('nati'));
      } else if (selectedCategory === 'MUTTON') {
        matchesCat = cat === 'fresh mutton' || cat.includes('mutton');
      } else if (selectedCategory === 'FISH') {
        matchesCat = cat === 'fish & seafood' || cat.includes('fish') || cat.includes('seafood');
      } else if (selectedCategory === 'EGGS') {
        matchesCat = cat === 'farm fresh eggs' || (cat.includes('egg') && !cat.includes('country') && !cat.includes('nati'));
      } else if (selectedCategory === 'NATI') {
        matchesCat = cat === 'country chicken & nati eggs' || cat.includes('nati') || cat.includes('country');
      }

      return matchesSearch && matchesCat;
    });
  }, [products, searchQuery, selectedCategory]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.card }, Shadow.sm]}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerRow}>
            <TouchableOpacity
              onPress={handleBack}
              style={styles.backBtn}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              id="meat-eggs-back-btn"
            >
              <Ionicons name="arrow-back" size={22} color={colors.text} />
            </TouchableOpacity>
            <View style={{ flex: 1, marginLeft: 8 }}>
              <Text style={[styles.headerTitle, { color: colors.text }]}>Chicken & Mutton</Text>
              <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>Fresh Daily Produce • Rabkavi-Banhatti</Text>
            </View>
            <GlobalCartButton />
          </View>

          {/* Universal Search Bar */}
          <View style={styles.searchBarWrap}>
            <View style={[styles.searchBar, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.04)', borderColor: colors.border }]}>
              <Ionicons name="search-outline" size={16} color={colors.textSecondary} />
              <TextInput
                style={[styles.searchInput, { color: colors.text }]}
                placeholder="Search fresh chicken, mutton, fish, eggs..."
                placeholderTextColor={colors.textSecondary}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity onPress={() => setSearchQuery('')}>
                  <Ionicons name="close-circle" size={16} color={colors.textSecondary} />
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Category Chips Scroll */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryChipsContainer}
          >
            {MEAT_CATEGORIES_DATA.map((cat) => {
              const isSelected = selectedCategory === cat.id;
              return (
                <TouchableOpacity
                  key={cat.id}
                  onPress={() => {
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    setSelectedCategory(cat.id);
                  }}
                  style={[
                    styles.categoryChip,
                    { backgroundColor: isSelected ? Colors.primary : colors.card, borderColor: isSelected ? Colors.primary : colors.border },
                  ]}
                  activeOpacity={0.8}
                >
                  <Text style={styles.categoryEmoji}>{cat.emoji}</Text>
                  <Text style={[styles.categoryName, { color: isSelected ? '#fff' : colors.text }]}>
                    {cat.name}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </View>

      {/* Main Scroll Content */}
      <ScrollView
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        {/* Quality Banner */}
        <View style={styles.qualityBanner}>
          <LinearGradient
            colors={['#DC2626', '#991B1B']}
            style={styles.qualityGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
          >
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.bannerHeadline}>100% Fresh & Certified Cuts</Text>
              <Text style={styles.bannerSubtext}>Sourced fresh daily from verified local poultry & butchery farms.</Text>
            </View>
            <View style={styles.bannerBadge}>
              <Text style={styles.bannerBadgeText}>⚡ 30-MIN</Text>
            </View>
          </LinearGradient>
        </View>

        {/* Section 1: Verified Local Vendors */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Verified Chicken & Mutton Vendors</Text>
            <Text style={[styles.sectionCount, { color: colors.textSecondary }]}>({filteredVendors.length})</Text>
          </View>

          {loading && filteredVendors.length === 0 ? (
            <ActivityIndicator size="small" color={Colors.primary} style={{ marginVertical: 20 }} />
          ) : filteredVendors.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="storefront-outline" size={32} color={colors.textSecondary} />
              <Text style={[styles.emptyText, { color: colors.text }]}>No vendors found for this filter</Text>
              <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>Try selecting another category or clearing your search.</Text>
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.vendorScrollList}>
              {filteredVendors.map((vendor) => (
                <VendorCard key={vendor.id} item={vendor} onPress={handleVendorPress} />
              ))}
            </ScrollView>
          )}
        </View>

        {/* Section 2: Popular Fresh Products */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Daily Fresh Cuts & Produce</Text>
            <Text style={[styles.sectionCount, { color: colors.textSecondary }]}>({filteredProducts.length})</Text>
          </View>

          {loading && filteredProducts.length === 0 ? (
            <ActivityIndicator size="small" color={Colors.primary} style={{ marginVertical: 20 }} />
          ) : filteredProducts.length === 0 ? (
            <View style={[styles.emptyBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
              <Ionicons name="cube-outline" size={32} color={colors.textSecondary} />
              <Text style={[styles.emptyText, { color: colors.text }]}>No products matching criteria</Text>
            </View>
          ) : (
            <View style={styles.productsGrid}>
              {filteredProducts.map((prod) => {
                const parentVendor = merchants.find(m => m.id === prod.merchantId);
                return (
                  <MeatProductCard
                    key={prod.id}
                    item={prod}
                    parentMerchant={parentVendor}
                    onAddToCart={handleAddToCart}
                  />
                );
              })}
            </View>
          )}
        </View>
      </ScrollView>

      {/* ── Cut & Skin Customization Modal ── */}
      {customizingProduct && (
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }, Shadow.lg]}>
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: colors.text }]} numberOfLines={1}>
                  {customizingProduct.name}
                </Text>
                <Text style={[styles.modalSubtitle, { color: colors.textSecondary }]}>
                  {customizingProduct.unit || '1 kg'} • ₹{customizingProduct.finalPrice || customizingProduct.price}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setCustomizingProduct(null)}
                style={styles.modalCloseBtn}
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
              {/* 1. Cut Selection */}
              <View style={styles.customOptionBlock}>
                <Text style={[styles.customOptionHeading, { color: colors.text }]}>Choose Cut Type</Text>
                <View style={styles.customChipsRow}>
                  {CUT_TYPES.map((cut) => {
                    const isSelected = selectedCut === cut;
                    return (
                      <TouchableOpacity
                        key={cut}
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          setSelectedCut(cut);
                        }}
                        style={[
                          styles.customChip,
                          { borderColor: isSelected ? Colors.primary : colors.border },
                          isSelected && { backgroundColor: Colors.primary + '15' },
                        ]}
                      >
                        <Text style={[styles.customChipText, { color: isSelected ? Colors.primary : colors.text }]}>
                          {cut}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* 2. Skin Preference */}
              <View style={styles.customOptionBlock}>
                <Text style={[styles.customOptionHeading, { color: colors.text }]}>Skin Preference</Text>
                <View style={styles.customChipsRow}>
                  {SKIN_OPTIONS.map((skin) => {
                    const isSelected = selectedSkin === skin;
                    return (
                      <TouchableOpacity
                        key={skin}
                        onPress={() => {
                          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                          setSelectedSkin(skin);
                        }}
                        style={[
                          styles.customChip,
                          { borderColor: isSelected ? Colors.primary : colors.border },
                          isSelected && { backgroundColor: Colors.primary + '15' },
                        ]}
                      >
                        <Text style={[styles.customChipText, { color: isSelected ? Colors.primary : colors.text }]}>
                          {skin}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </ScrollView>

            <TouchableOpacity
              onPress={() => confirmAddToCart(customizingProduct, customizingVendor, selectedCut, selectedSkin)}
              style={styles.modalConfirmBtn}
              activeOpacity={0.85}
            >
              <LinearGradient
                colors={['#EF4444', '#DC2626']}
                style={styles.modalConfirmGradient}
              >
                <Text style={styles.modalConfirmText}>
                  Add to Cart • ₹{customizingProduct.finalPrice || customizingProduct.price}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.05)', paddingBottom: 8 },
  headerRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.base, paddingVertical: 8 },
  backBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: FontSize.lg, fontFamily: FontFamily.bold },
  headerSubtitle: { fontSize: 11, fontFamily: FontFamily.regular },
  searchBarWrap: { paddingHorizontal: Spacing.base, marginBottom: 8 },
  searchBar: { flexDirection: 'row', alignItems: 'center', height: 38, borderRadius: BorderRadius.full, paddingHorizontal: 12, borderWidth: 1, gap: 8 },
  searchInput: { flex: 1, fontSize: FontSize.xs, fontFamily: FontFamily.regular, height: '100%' },
  categoryChipsContainer: { paddingHorizontal: Spacing.base, gap: 8, paddingVertical: 2 },
  categoryChip: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, borderRadius: BorderRadius.full, borderWidth: 1, gap: 6 },
  categoryEmoji: { fontSize: 13 },
  categoryName: { fontSize: 12, fontFamily: FontFamily.semiBold },
  contentContainer: { padding: Spacing.base, gap: Spacing.lg, paddingBottom: 60 },
  qualityBanner: { borderRadius: BorderRadius.lg, overflow: 'hidden', ...Shadow.sm },
  qualityGradient: { flexDirection: 'row', alignItems: 'center', padding: 14, gap: 10 },
  bannerHeadline: { color: '#fff', fontSize: FontSize.sm, fontFamily: FontFamily.bold },
  bannerSubtext: { color: 'rgba(255,255,255,0.85)', fontSize: 11, fontFamily: FontFamily.regular },
  bannerBadge: { backgroundColor: '#FEE2E2', paddingHorizontal: 8, paddingVertical: 4, borderRadius: BorderRadius.md },
  bannerBadgeText: { color: '#991B1B', fontSize: 10, fontFamily: FontFamily.bold },
  section: { gap: 12 },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  sectionTitle: { fontSize: FontSize.base, fontFamily: FontFamily.bold },
  sectionCount: { fontSize: FontSize.sm, fontFamily: FontFamily.regular },
  vendorScrollList: { gap: 12 },
  vendorCard: { width: 240, borderRadius: BorderRadius.lg, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(0,0,0,0.05)' },
  vendorImageWrap: { height: 130, width: '100%', position: 'relative' },
  vendorImage: { width: '100%', height: '100%' },
  imageOverlay: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 50 },
  badgeRow: { position: 'absolute', top: 8, left: 8, flexDirection: 'row', gap: 6 },
  statusBadge: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 3, borderRadius: BorderRadius.full, gap: 4 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  statusBadgeText: { color: '#fff', fontSize: 10, fontFamily: FontFamily.bold },
  expressBadge: { backgroundColor: 'rgba(0,0,0,0.65)', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 3, borderRadius: BorderRadius.full, gap: 3 },
  expressText: { color: '#fff', fontSize: 9, fontFamily: FontFamily.bold },
  vendorRatingBadge: { position: 'absolute', bottom: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.7)', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, paddingVertical: 2, borderRadius: BorderRadius.md, gap: 3 },
  ratingText: { color: '#fff', fontSize: 11, fontFamily: FontFamily.bold },
  vendorDetails: { padding: 10, gap: 4 },
  vendorName: { fontSize: FontSize.sm, fontFamily: FontFamily.bold },
  vendorCategory: { fontSize: 11, fontFamily: FontFamily.regular },
  vendorMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  vendorTiming: { fontSize: 10, fontFamily: FontFamily.regular },
  productsGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 10 },
  productCard: { width: (width - 42) / 2, borderRadius: BorderRadius.md, borderWidth: 1, overflow: 'hidden', paddingBottom: 8 },
  productImageWrap: { height: 120, width: '100%', position: 'relative' },
  productImage: { width: '100%', height: '100%' },
  productDiscountBadge: { position: 'absolute', top: 6, left: 6, backgroundColor: '#EF4444', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  discountText: { color: '#fff', fontSize: 9, fontFamily: FontFamily.bold },
  productOverlayBadgeClosed: { position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.65)', alignItems: 'center', justifyContent: 'center' },
  productOverlayBadgeDisabled: { position: 'absolute', inset: 0, backgroundColor: 'rgba(239,68,68,0.75)', alignItems: 'center', justifyContent: 'center' },
  productOverlayBadgeOutOfStock: { position: 'absolute', inset: 0, backgroundColor: 'rgba(245,158,11,0.75)', alignItems: 'center', justifyContent: 'center' },
  overlayBadgeText: { color: '#fff', fontSize: 10, fontFamily: FontFamily.bold, letterSpacing: 0.5 },
  productDetails: { paddingHorizontal: 8, paddingTop: 6, gap: 2 },
  productName: { fontSize: FontSize.xs, fontFamily: FontFamily.bold },
  productUnit: { fontSize: 10, fontFamily: FontFamily.regular, marginBottom: 4 },
  priceAndActionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2 },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sellingPrice: { fontSize: FontSize.sm, fontFamily: FontFamily.bold },
  mrpPrice: { fontSize: 10, fontFamily: FontFamily.regular, color: '#9CA3AF', textDecorationLine: 'line-through' },
  addBtn: { backgroundColor: '#EF4444', paddingHorizontal: 12, paddingVertical: 5, borderRadius: BorderRadius.full },
  addBtnDisabled: { backgroundColor: '#E5E7EB' },
  addBtnText: { color: '#fff', fontSize: 11, fontFamily: FontFamily.bold },
  addBtnTextDisabled: { color: '#9CA3AF' },
  qtyControlContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#EF4444', borderRadius: BorderRadius.full, paddingHorizontal: 4, paddingVertical: 2, gap: 6 },
  qtyBtn: { width: 20, height: 20, alignItems: 'center', justifyContent: 'center' },
  qtyText: { color: '#fff', fontSize: 12, fontFamily: FontFamily.bold, minWidth: 14, textAlign: 'center' },
  emptyBox: { padding: 24, borderRadius: BorderRadius.lg, borderWidth: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  emptyText: { fontSize: FontSize.sm, fontFamily: FontFamily.bold },
  emptySubtext: { fontSize: 11, fontFamily: FontFamily.regular, textAlign: 'center' },
  modalOverlay: { position: 'absolute', inset: 0, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end', zIndex: 999 },
  modalCard: { borderTopLeftRadius: BorderRadius.xl, borderTopRightRadius: BorderRadius.xl, padding: Spacing.base, gap: 14 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  modalTitle: { fontSize: FontSize.base, fontFamily: FontFamily.bold },
  modalSubtitle: { fontSize: 12, fontFamily: FontFamily.regular, marginTop: 2 },
  modalCloseBtn: { padding: 4 },
  customOptionBlock: { gap: 8, marginTop: 6 },
  customOptionHeading: { fontSize: FontSize.xs + 1, fontFamily: FontFamily.bold },
  customChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  customChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: BorderRadius.full, borderWidth: 1 },
  customChipText: { fontSize: 12, fontFamily: FontFamily.semiBold },
  modalConfirmBtn: { borderRadius: BorderRadius.full, overflow: 'hidden', marginTop: 8 },
  modalConfirmGradient: { paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  modalConfirmText: { color: '#fff', fontSize: FontSize.sm, fontFamily: FontFamily.bold },
});
