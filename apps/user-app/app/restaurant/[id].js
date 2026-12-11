import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Animated, Image, Dimensions, ActivityIndicator, TextInput, Platform, Alert
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Haptics from '../../utils/haptics.js';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { useCart } from '../../context/CartContext';
import { useTheme } from '../../context/ThemeContext';
import GlobalCartButton from '../../components/cart/GlobalCartButton';
import { Toast } from '../../components/ui/Toast';
import LazyImage from '../../components/ui/LazyImage';
import { getRestaurantWithMenu, isRestaurantCurrentlyOpen } from '@fooddelivery/shared/services/restaurantService';
import { listenToMerchant } from '@fooddelivery/shared/services/merchantService';
import { resolveMerchantBannerImage } from '@fooddelivery/shared/services/imageResolver';
import {
  getProductsByMerchant,
  listenToProductsByMerchant,
  isItemDisabled,
  isProductOutOfStock,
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
const HEADER_HEIGHT = 160;

// High quality food fallback images by category
const FALLBACK_IMAGES = {
  Starters: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=400&q=75',
  Burgers: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=400&q=75',
  Sandwiches: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=400&q=75',
  Momos: 'https://images.unsplash.com/photo-1625220194771-7ebdea0b70b9?auto=format&fit=crop&w=400&q=75',
  Chinese: 'https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=400&q=75',
  Beverages: 'https://images.unsplash.com/photo-1572490122747-3968b75cc699?auto=format&fit=crop&w=400&q=75',
  Chats: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=400&q=75',
  Snacks: 'https://images.unsplash.com/photo-1573080496219-bb080dd4f877?auto=format&fit=crop&w=400&q=75',
  Pizza: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=400&q=75',
  Default: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=75',
};

// Compact 2-Column Food Menu Card - High Performance Memoized
const CompactMenuCard = React.memo(function CompactMenuCard({ item, restaurant, openStatus }) {
  const { addItem, removeItem, getItemQuantity } = useCart();
  const qty = getItemQuantity(item.id || item.productId);
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const isVeg = item.foodType === 'VEG' || item.isVeg === true;
  const isItemDisabledState = isItemDisabled(item);
  const isOutOfStockState = isProductOutOfStock(item);
  const isRestaurantOpen = openStatus ? openStatus.isOpen : true;

  const price = item.finalPrice || item.price || 0;
  const mrp = item.originalPrice || item.mrp || 0;
  const hasMrp = mrp > price;

  const imageUrl = item.image || item.imageUrl || FALLBACK_IMAGES[item.category] || FALLBACK_IMAGES.Default;

  const showClosedAlert = () => {
    const isManuallyDisabled = openStatus?.statusText === 'Disabled' || restaurant?.status === 'inactive' || restaurant?.isActive === false;
    if (isManuallyDisabled) {
      Alert.alert(
        'Restaurant unavailable',
        'This restaurant is currently unavailable. Please try again later.',
        [{ text: 'OK' }]
      );
    } else {
      const openTime = restaurant?.openingTime || '12:00';
      const closeTime = restaurant?.closingTime || '22:00';
      Alert.alert(
        'Restaurant is currently closed',
        `${restaurant?.name || 'This restaurant'} is currently closed.\nNormal hours: ${openTime} - ${closeTime}.\nPlease try again during operating hours.`,
        [{ text: 'OK' }]
      );
    }
  };

  const handleAdd = () => {
    if (!isRestaurantOpen) {
      showClosedAlert();
      return;
    }

    if (isItemDisabledState) {
      Alert.alert(
        'Item Currently Unavailable',
        `"${item.name || 'This item'}" is currently disabled and not available for ordering.`,
        [{ text: 'OK' }]
      );
      return;
    }

    if (isOutOfStockState) {
      Alert.alert(
        'Item Out of Stock',
        `"${item.name || 'This item'}" is currently out of stock.`,
        [{ text: 'OK' }]
      );
      return;
    }

    const result = addItem(item, restaurant);
    if (result && (result.error === 'RESTAURANT_CLOSED' || result.error === 'SHOP_CLOSED')) {
      showClosedAlert();
      return;
    }
    if (result && (result.error === 'ITEM_DISABLED' || result.error === 'ITEM_OUT_OF_STOCK' || result.success === false)) {
      Alert.alert(result.error === 'ITEM_OUT_OF_STOCK' ? 'Item Out of Stock' : 'Item Unavailable', result.message || 'This item is currently unavailable.', [{ text: 'OK' }]);
      return;
    }

    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Animated.sequence([
      Animated.spring(scaleAnim, { toValue: 1.06, useNativeDriver: Platform.OS !== 'web', speed: 50 }),
      Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: Platform.OS !== 'web', speed: 20 }),
    ]).start();
    Toast.success(`${item.name} added`);
  };

  const handleRemove = () => {
    removeItem(item.id || item.productId);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  return (
    <TouchableOpacity
      activeOpacity={!isRestaurantOpen || isItemDisabledState || isOutOfStockState ? 0.85 : 1}
      onPress={!isRestaurantOpen ? showClosedAlert : isItemDisabledState || isOutOfStockState ? handleAdd : undefined}
      style={[styles.compactCard, (!isRestaurantOpen || isItemDisabledState || isOutOfStockState) && styles.compactCardDisabled]}
    >
      {/* 1. Compact Food Image Container */}
      <View style={styles.compactImageWrapper}>
        <LazyImage
          source={{ uri: imageUrl }}
          style={styles.compactImage}
          width={250}
          quality={70}
          resizeMode="cover"
        />

        {/* Disabled / Out of Stock Overlay */}
        {isItemDisabledState ? (
          <View style={styles.compactDisabledOverlay}>
            <Text style={styles.compactDisabledOverlayText}>Unavailable</Text>
          </View>
        ) : isOutOfStockState ? (
          <View style={[styles.compactDisabledOverlay, { backgroundColor: 'rgba(30, 41, 59, 0.75)' }]}>
            <Text style={[styles.compactDisabledOverlayText, { color: '#F87171' }]}>Out of Stock</Text>
          </View>
        ) : null}

        {/* Veg / Non-Veg Indicator Dot */}
        <View style={[styles.compactVegBadge, isVeg ? styles.vegBorder : styles.nonVegBorder]}>
          <View style={[styles.compactVegDot, isVeg ? styles.vegDotColor : styles.nonVegDotColor]} />
        </View>

        {/* Optional Category Pill */}
        {item.category ? (
          <View style={styles.compactCatPill}>
            <Text style={styles.compactCatPillText} numberOfLines={1}>{item.category}</Text>
          </View>
        ) : null}
      </View>

      {/* 2. Compact Details */}
      <View style={styles.compactContent}>
        {/* Item Name - Bold, Dark, 100% Visible */}
        <Text style={styles.compactTitle} numberOfLines={2}>
          {item.name || 'Food Item'}
        </Text>

        {/* Unit / Portion Details */}
        <View style={styles.compactMetaRow}>
          {item.unit || item.portion ? (
            <Text style={styles.compactUnitText} numberOfLines={1}>{item.unit || item.portion}</Text>
          ) : (
            <Text style={styles.compactUnitText} numberOfLines={1}>{isVeg ? 'Veg' : 'Non-Veg'}</Text>
          )}
        </View>

        {/* Food Description */}
        {item.description && item.description.trim() ? (
          <Text style={styles.compactDescText} numberOfLines={2}>{item.description.trim()}</Text>
        ) : null}

        {/* 3. Price & Action Button Footer */}
        <View style={styles.compactFooter}>
          <View style={styles.compactPriceGroup}>
            <Text style={styles.compactPriceText}>₹{price}</Text>
            {hasMrp ? <Text style={styles.compactMrpText}>₹{mrp}</Text> : null}
          </View>

          {/* ADD / Quantity Counter Button */}
          <Animated.View style={{ transform: [{ scale: scaleAnim }] }}>
            {!isRestaurantOpen ? (
              <TouchableOpacity
                onPress={showClosedAlert}
                style={styles.compactAddBtnDisabled}
                activeOpacity={0.8}
                id={`add-btn-closed-${item.id || item.productId}`}
              >
                <Text style={styles.compactAddBtnTextDisabled}>CLOSED</Text>
              </TouchableOpacity>
            ) : isItemDisabledState ? (
              <TouchableOpacity
                onPress={handleAdd}
                style={styles.compactUnavailableBadge}
                activeOpacity={0.8}
                id={`item-unavailable-${item.id || item.productId}`}
              >
                <Text style={styles.compactUnavailableText}>Unavailable</Text>
              </TouchableOpacity>
            ) : isOutOfStockState ? (
              <View
                style={styles.compactOutBadge}
                id={`item-out-of-stock-${item.id || item.productId}`}
              >
                <Text style={styles.compactOutText}>Out of Stock</Text>
              </View>
            ) : qty === 0 ? (
              <TouchableOpacity
                onPress={handleAdd}
                style={styles.compactAddBtn}
                activeOpacity={0.8}
                id={`add-btn-${item.id || item.productId}`}
              >
                <Text style={styles.compactAddBtnText}>ADD</Text>
                <Ionicons name="add" size={13} color="#FFFFFF" />
              </TouchableOpacity>
            ) : (
              <View style={styles.compactQtyControl}>
                <TouchableOpacity
                  onPress={handleRemove}
                  style={styles.compactQtyBtn}
                  activeOpacity={0.7}
                  id={`remove-btn-${item.id || item.productId}`}
                >
                  <Ionicons name="remove" size={13} color="#15803D" />
                </TouchableOpacity>
                <Text style={styles.compactQtyNum}>{qty}</Text>
                <TouchableOpacity
                  onPress={handleAdd}
                  style={styles.compactQtyBtn}
                  activeOpacity={0.7}
                  id={`increase-btn-${item.id || item.productId}`}
                >
                  <Ionicons name="add" size={13} color="#15803D" />
                </TouchableOpacity>
              </View>
            )}
          </Animated.View>
        </View>
      </View>
    </TouchableOpacity>
  );
});

export default function RestaurantDetailScreen() {
  const t2 = Date.now();
  const params = useLocalSearchParams();
  const t0 = params._t0 ? parseInt(params._t0, 10) : t2;
  const t1 = params._t1 ? parseInt(params._t1, 10) : t2;

  console.log(`[PERF_TIMING] T2_COMPONENT_MOUNT id=${params.id} t2=${t2} (T2-T1=${t2 - t1}ms, T2-T0=${t2 - t0}ms)`);

  const { colors } = useTheme();
  const { totalItems, grandTotal } = useCart();

  const initialMerchant = getCachedMerchant(params.id);
  const initialProducts = getCachedMerchantProducts(params.id);

  const t4 = Date.now();
  console.log(`[PERF_TIMING] T4_REST_DATA_AVAIL id=${params.id} t4=${t4} cachedMerchant=${!!initialMerchant} cachedProds=${initialProducts?.length || 0} (T4-T2=${t4 - t2}ms, T4-T0=${t4 - t0}ms)`);

  const [restaurant, setRestaurant] = useState(() => initialMerchant || {
    id: params.id,
    merchantId: params.id,
    name: params.name || 'Restaurant',
    cuisine: params.cuisine || 'Multi-cuisine',
    rating: parseFloat(params.rating) || 4.5,
    reviewCount: parseInt(params.reviewCount, 10) || 50,
    deliveryTime: params.deliveryTime || '25-30 min',
    distance: params.distance || '1.2 km',
    address: params.address || 'Rabkavi Banhatti',
    area: params.area || 'Rabkavi Banhatti',
    openingTime: params.openingTime || '09:00',
    closingTime: params.closingTime || '22:00',
    image: params.image || params.banner || 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80',
    banner: params.banner || params.image || 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=1200&q=80',
    isOpen: true,
  });
  const [menuItems, setMenuItems] = useState(() => {
    if (initialProducts && Array.isArray(initialProducts) && initialProducts.length > 0) return initialProducts;
    const all = getCachedData(CACHE_KEYS.ALL_PRODUCTS) || getCachedData(CACHE_KEYS.FOOD_PRODUCTS) || [];
    const matched = all.filter((p) => p.merchantId === params.id || p.restaurantId === params.id);
    return matched;
  });
  const [loading, setLoading] = useState(() => {
    if (initialProducts && initialProducts.length > 0) return false;
    const all = getCachedData(CACHE_KEYS.ALL_PRODUCTS) || getCachedData(CACHE_KEYS.FOOD_PRODUCTS) || [];
    const hasAny = all.some((p) => p.merchantId === params.id || p.restaurantId === params.id);
    return !hasAny;
  });
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [dietFilter, setDietFilter] = useState('ALL'); // 'ALL', 'VEG', 'NON_VEG'
  const [searchQuery, setSearchQuery] = useState('');
  const [firstItemReported, setFirstItemReported] = useState(false);
  const scrollY = useRef(new Animated.Value(0)).current;

  React.useLayoutEffect(() => {
    const t3 = Date.now();
    console.log(`[PERF_TIMING] T3_FIRST_COMMIT id=${params.id} t3=${t3} (T3-T2=${t3 - t2}ms, T3-T0=${t3 - t0}ms)`);
  }, []);

  const handleBack = () => {
    safeGoBack(router, '/restaurants');
  };

  useEffect(() => {
    let isMounted = true;
    const t5 = Date.now();
    console.log(`[PERF_TIMING] T5_MENU_QUERY_START id=${params.id} t5=${t5} (T5-T4=${t5 - t4}ms, T5-T0=${t5 - t0}ms)`);

    // 1. Realtime single-merchant document listener
    const unsubRest = listenToMerchant(params.id, (current) => {
      if (!isMounted) return;
      if (current) {
        setRestaurant((prev) => {
          if (prev && prev.name === current.name && prev.status === current.status && prev.rating === current.rating && prev.image === current.image && prev.banner === current.banner) {
            return prev;
          }
          return { ...prev, ...current };
        });
        setCachedMerchant(params.id, current);
      }
    });

    // 2. Targeted realtime products listener filtered by merchantId
    const unsubProducts = listenToProductsByMerchant(params.id, (restProds) => {
      if (!isMounted) return;
      const t6 = Date.now();
      const validProds = Array.isArray(restProds) ? restProds : [];
      console.log(`[PERF_TIMING] T6_SNAPSHOT_RECEIVED id=${params.id} count=${validProds.length} t6=${t6} (T6-T5=${t6 - t5}ms, T6-T0=${t6 - t0}ms)`);

      setMenuItems((prev) => {
        if (prev && prev.length === validProds.length) {
          const same = prev.every((p, idx) => p.id === validProds[idx]?.id && p.price === validProds[idx]?.price && p.isOutOfStock === validProds[idx]?.isOutOfStock && p.status === validProds[idx]?.status);
          if (same) return prev;
        }
        return validProds;
      });
      setCachedMerchantProducts(params.id, validProds);
      setLoading(false);

      const t7 = Date.now();
      console.log(`[PERF_TIMING] T7_MENU_STATE_POPULATED id=${params.id} count=${validProds.length} t7=${t7} (T7-T6=${t7 - t6}ms, T7-T0=${t7 - t0}ms)`);
    });

    return () => {
      isMounted = false;
      if (typeof unsubRest === 'function') unsubRest();
      if (typeof unsubProducts === 'function') unsubProducts();
    };
  }, [params.id]);

  const categories = useMemo(() => {
    const list = ['All'];
    const set = new Set();
    menuItems.forEach(i => {
      if (i.category && i.category.trim()) set.add(i.category.trim());
    });
    return [...list, ...Array.from(set)];
  }, [menuItems]);

  const restData = restaurant || {
    id: params.id,
    name: params.name || 'Restaurant',
    cuisine: params.cuisine || 'Fast Food',
    rating: 5.0,
    area: 'Rabkavi Banhatti',
    openingTime: '08:00',
    closingTime: '22:00',
    image: 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80',
  };

  const openStatus = isRestaurantCurrentlyOpen(restData);

  const filteredItems = useMemo(() => {
    return menuItems.filter(item => {
      // 1. Search Filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchesName = (item.name || '').toLowerCase().includes(q);
        const matchesCategory = (item.category || '').toLowerCase().includes(q);
        const matchesDesc = (item.description || '').toLowerCase().includes(q);
        if (!matchesName && !matchesCategory && !matchesDesc) return false;
      }

      // 2. Diet Filter
      const isVeg = item.foodType === 'VEG' || item.isVeg === true;
      if (dietFilter === 'VEG' && !isVeg) return false;
      if (dietFilter === 'NON_VEG' && isVeg) return false;

      // 3. Category Filter
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;

      return true;
    });
  }, [menuItems, searchQuery, dietFilter, selectedCategory]);

  useEffect(() => {
    if (filteredItems.length > 0 && !firstItemReported) {
      setFirstItemReported(true);
      const t8 = Date.now();
      console.log(`[PERF_TIMING] T8_FIRST_ITEM_RENDER id=${params.id} count=${filteredItems.length} firstItem="${filteredItems[0]?.name}" t8=${t8} (T8-T7=${t8 - t2}ms, T8-T0=${t8 - t0}ms)`);

      requestAnimationFrame(() => {
        const t9 = Date.now();
        console.log(`[PERF_TIMING] T9_SCREEN_INTERACTIVE id=${params.id} t9=${t9} (T9-T8=${t9 - t8}ms, TOTAL_TAP_TO_USABLE=${t9 - t0}ms)`);
      });
    }
  }, [filteredItems, firstItemReported, params.id, t0, t2]);

  const headerOpacity = scrollY.interpolate({ inputRange: [0, HEADER_HEIGHT - 50], outputRange: [0, 1], extrapolate: 'clamp' });
  const imageScale = scrollY.interpolate({ inputRange: [-80, 0], outputRange: [1.15, 1], extrapolate: 'clamp' });
  const imageTranslate = scrollY.interpolate({ inputRange: [0, HEADER_HEIGHT], outputRange: [0, -HEADER_HEIGHT * 0.4], extrapolate: 'clamp' });



  return (
    <View style={styles.mainContainer}>
      {/* Sticky Compact Top Header Bar */}
      <Animated.View style={[styles.stickyHeader, { opacity: headerOpacity }]}>
        <SafeAreaView edges={['top']} style={styles.stickyHeaderContent}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.backCircleBtn}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            id="restaurant-sticky-back-btn"
          >
            <Ionicons name="arrow-back" size={18} color="#1F2937" />
          </TouchableOpacity>
          <Text style={styles.stickyTitle} numberOfLines={1}>{restData.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TouchableOpacity onPress={() => router.push('/search')} style={styles.searchCircleBtn} activeOpacity={0.7}>
              <Ionicons name="search" size={17} color="#1F2937" />
            </TouchableOpacity>
            <GlobalCartButton testID="restaurant-sticky-cart-btn" />
          </View>
        </SafeAreaView>
      </Animated.View>

      <Animated.ScrollView
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false })}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* 1. Compact Hero Image Banner */}
        <Animated.View style={[styles.heroWrapper, { transform: [{ scale: imageScale }, { translateY: imageTranslate }] }]}>
          <LazyImage
            source={{ uri: resolveMerchantBannerImage(restData) }}
            style={styles.heroImage}
            width={600}
            quality={75}
            resizeMode="cover"
          />
          <LinearGradient
            colors={['rgba(0,0,0,0.5)', 'transparent', 'rgba(0,0,0,0.65)']}
            style={StyleSheet.absoluteFill}
          />
          <SafeAreaView edges={['top']} style={styles.heroNavRow}>
            <TouchableOpacity
              onPress={handleBack}
              style={styles.heroFloatingBackBtn}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              id="restaurant-hero-back-btn"
            >
              <View style={styles.blurBackBtn}>
                <Ionicons name="arrow-back" size={18} color="#FFFFFF" />
              </View>
            </TouchableOpacity>
            <GlobalCartButton testID="restaurant-hero-cart-btn" />
          </SafeAreaView>
        </Animated.View>

        {/* 2. Compact Restaurant Info Card */}
        <View style={styles.restaurantInfoCard}>
          <View style={styles.nameRow}>
            <Text style={styles.restaurantName} numberOfLines={1}>{restData.name}</Text>
            {/* Rating Chip */}
            <View style={styles.ratingBadge}>
              <Ionicons name="star" size={12} color="#FFFFFF" />
              <Text style={styles.ratingText}>
                {restData.rating !== undefined ? Number(restData.rating).toFixed(1) : '5.0'}
              </Text>
            </View>
          </View>
          
          <Text style={styles.restaurantCuisine} numberOfLines={1}>{restData.cuisine || 'Fast Food & Beverages'}</Text>
          
          <View style={styles.metaRow}>
            <View style={[styles.metaChip, { backgroundColor: openStatus.isOpen ? 'rgba(21,128,61,0.08)' : 'rgba(239,68,68,0.08)' }]}>
              <Ionicons name="time-outline" size={12} color={openStatus.isOpen ? "#15803D" : "#DC2626"} />
              <Text style={[styles.metaChipText, { color: openStatus.isOpen ? "#15803D" : "#DC2626", fontWeight: '700' }]}>
                {openStatus.statusText} {restData.openingTime && restData.closingTime ? `(${restData.openingTime} - ${restData.closingTime})` : ''}
              </Text>
            </View>
            <View style={styles.metaChip}>
              <Ionicons name="location-outline" size={12} color="#6B7280" />
              <Text style={styles.metaChipText}>{restData.area || 'Rabkavi Banhatti'}</Text>
            </View>
          </View>

          {!openStatus.isOpen && (
            <View style={styles.closedWarningBanner}>
              <Ionicons name="alert-circle" size={15} color="#DC2626" />
              <Text style={styles.closedWarningText}>
                This restaurant is currently closed. Normal hours: {restData.openingTime || '09:00'} - {restData.closingTime || '22:00'}.
              </Text>
            </View>
          )}
        </View>

        {/* 3. Compact Search & Filter Section */}
        <View style={styles.filterSection}>
          {/* Search Box */}
          <View style={styles.searchBarContainer}>
            <Ionicons name="search" size={16} color="#9CA3AF" style={{ marginRight: 6 }} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search menu..."
              placeholderTextColor="#9CA3AF"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 ? (
              <TouchableOpacity onPress={() => setSearchQuery('')} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
                <Ionicons name="close-circle" size={16} color="#9CA3AF" />
              </TouchableOpacity>
            ) : null}
          </View>

          {/* Diet Filters: All / Pure Veg / Non-Veg */}
          <View style={styles.dietFilterRow}>
            <TouchableOpacity
              onPress={() => setDietFilter('ALL')}
              style={[styles.dietPill, dietFilter === 'ALL' && styles.dietPillActive]}
              activeOpacity={0.7}
            >
              <Text style={[styles.dietPillText, dietFilter === 'ALL' && styles.dietPillTextActive]}>All ({menuItems.length})</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setDietFilter(dietFilter === 'VEG' ? 'ALL' : 'VEG')}
              style={[styles.dietPill, dietFilter === 'VEG' && styles.dietPillVegActive]}
              activeOpacity={0.7}
            >
              <View style={[styles.vegBadgeInline, { borderColor: '#15803D' }]}>
                <View style={[styles.vegDotInline, { backgroundColor: '#15803D' }]} />
              </View>
              <Text style={[styles.dietPillText, dietFilter === 'VEG' && styles.dietPillTextVegActive]}>Veg</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setDietFilter(dietFilter === 'NON_VEG' ? 'ALL' : 'NON_VEG')}
              style={[styles.dietPill, dietFilter === 'NON_VEG' && styles.dietPillNonVegActive]}
              activeOpacity={0.7}
            >
              <View style={[styles.vegBadgeInline, { borderColor: '#DC2626' }]}>
                <View style={[styles.vegDotInline, { backgroundColor: '#DC2626' }]} />
              </View>
              <Text style={[styles.dietPillText, dietFilter === 'NON_VEG' && styles.dietPillTextNonVegActive]}>Non-Veg</Text>
            </TouchableOpacity>
          </View>

          {/* Category Chips */}
          {categories.length > 2 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoryScrollContent}
            >
              {categories.map(cat => {
                const isSelected = selectedCategory === cat;
                return (
                  <TouchableOpacity
                    key={cat}
                    onPress={() => setSelectedCategory(cat)}
                    style={[styles.catChip, isSelected && styles.catChipActive]}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.catChipText, isSelected && styles.catChipTextActive]}>
                      {cat}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          ) : null}
        </View>

        {/* 4. Compact 2-Column Menu Items Grid */}
        <View style={styles.menuListContainer}>
          <View style={styles.menuHeaderRow}>
            <Text style={styles.menuSectionHeading}>
              {selectedCategory === 'All' ? 'Menu Items' : selectedCategory}
            </Text>
            <Text style={styles.menuItemsCount}>
              {loading && filteredItems.length === 0 ? 'Loading...' : `${filteredItems.length} ${filteredItems.length === 1 ? 'item' : 'items'}`}
            </Text>
          </View>

          {loading && filteredItems.length === 0 ? (
            <View style={styles.twoColumnGrid}>
              {[1, 2, 3, 4].map((i) => (
                <View key={i} style={[styles.compactCard, { opacity: 0.7, backgroundColor: '#F8FAF8' }]}>
                  <View style={[styles.compactImageWrapper, { backgroundColor: '#E2E8F0' }]} />
                  <View style={[styles.compactContent, { gap: 6, paddingVertical: 8 }]}>
                    <View style={{ width: '80%', height: 14, backgroundColor: '#CBD5E1', borderRadius: 4 }} />
                    <View style={{ width: '50%', height: 10, backgroundColor: '#E2E8F0', borderRadius: 4 }} />
                    <View style={{ width: '40%', height: 16, backgroundColor: '#CBD5E1', borderRadius: 4, marginTop: 4 }} />
                  </View>
                </View>
              ))}
            </View>
          ) : filteredItems.length === 0 ? (
            <View style={styles.emptyMenuCard}>
              <Ionicons name="fast-food-outline" size={40} color="#D1D5DB" />
              <Text style={styles.emptyMenuTitle}>No items found</Text>
              <Text style={styles.emptyMenuSubtitle}>
                {searchQuery ? `No matches for "${searchQuery}"` : 'Try resetting your filters.'}
              </Text>
              {(searchQuery || dietFilter !== 'ALL' || selectedCategory !== 'All') && (
                <TouchableOpacity
                  onPress={() => { setSearchQuery(''); setDietFilter('ALL'); setSelectedCategory('All'); }}
                  style={styles.resetFiltersBtn}
                >
                  <Text style={styles.resetFiltersBtnText}>Reset</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <View style={styles.twoColumnGrid}>
              {filteredItems.map(item => (
                <CompactMenuCard
                  key={item.id || item.productId}
                  item={item}
                  restaurant={restData}
                  openStatus={openStatus}
                />
              ))}
            </View>
          )}
        </View>

        {/* Bottom padding for floating cart */}
        <View style={{ height: totalItems > 0 ? 100 : 40 }} />
      </Animated.ScrollView>

      {/* 5. Floating Bottom Cart */}
      {totalItems > 0 && (
        <View style={styles.cartBarWrapper}>
          <TouchableOpacity
            onPress={() => router.push('/cart')}
            style={styles.cartBarTouchable}
            activeOpacity={0.9}
            id="floating-view-cart-btn"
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
                <Text style={styles.cartBarLabel}>View Cart</Text>
                <Text style={styles.cartRestaurantName} numberOfLines={1}>{restData.name}</Text>
              </View>

              <View style={styles.cartPriceGroup}>
                <Text style={styles.cartBarTotal}>₹{grandTotal}</Text>
                <Ionicons name="arrow-forward" size={17} color="#FFFFFF" />
              </View>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  mainContainer: {
    flex: 1,
    backgroundColor: '#F8FAF8',
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: '#F8FAF8',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    color: '#4B5563',
    marginTop: 12,
  },
  stickyHeader: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 100,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    ...Shadow.sm,
  },
  stickyHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
  },
  backCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickyTitle: {
    flex: 1,
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md,
    color: '#1F2937',
  },
  searchCircleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingBottom: 20,
  },
  heroWrapper: {
    height: HEADER_HEIGHT,
    overflow: 'hidden',
    backgroundColor: '#1F2937',
  },
  heroImage: {
    width: '100%',
    height: '100%',
  },
  heroNavRow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 14,
    paddingTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 10,
  },
  heroFloatingBackBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
  },
  blurBackBtn: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  restaurantInfoCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    marginTop: -20,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F4F6',
    ...Shadow.sm,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
    gap: 8,
  },
  restaurantName: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    color: '#1F2937',
    flex: 1,
  },
  ratingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#15803D',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 5,
    gap: 3,
  },
  ratingText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  restaurantCuisine: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: '#6B7280',
    marginBottom: 8,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
    gap: 4,
  },
  metaChipText: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: '#4B5563',
  },
  closedWarningBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    marginTop: 10,
  },
  closedWarningText: {
    fontFamily: FontFamily.medium,
    fontSize: 10.5,
    color: '#DC2626',
    flex: 1,
  },
  filterSection: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  searchBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    marginHorizontal: 12,
    paddingHorizontal: 10,
    height: 36,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: '#1F2937',
    paddingVertical: 0,
    outlineStyle: 'none',
  },
  dietFilterRow: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 6,
  },
  dietPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    backgroundColor: '#F3F4F6',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    gap: 4,
  },
  dietPillActive: {
    backgroundColor: '#15803D',
    borderColor: '#15803D',
  },
  dietPillVegActive: {
    backgroundColor: '#DCFCE7',
    borderColor: '#15803D',
  },
  dietPillNonVegActive: {
    backgroundColor: '#FEE2E2',
    borderColor: '#DC2626',
  },
  dietPillText: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: '#4B5563',
  },
  dietPillTextActive: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
  },
  dietPillTextVegActive: {
    color: '#15803D',
    fontFamily: FontFamily.bold,
  },
  dietPillTextNonVegActive: {
    color: '#DC2626',
    fontFamily: FontFamily.bold,
  },
  vegBadgeInline: {
    width: 10,
    height: 10,
    borderWidth: 1.2,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vegDotInline: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  categoryScrollContent: {
    paddingHorizontal: 12,
    paddingTop: 8,
    gap: 6,
  },
  catChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    backgroundColor: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  catChipActive: {
    backgroundColor: '#15803D',
    borderColor: '#15803D',
  },
  catChipText: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: '#6B7280',
  },
  catChipTextActive: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
  },
  menuListContainer: {
    paddingHorizontal: 12,
    paddingTop: 12,
  },
  menuHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  menuSectionHeading: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md,
    color: '#1F2937',
  },
  menuItemsCount: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: '#6B7280',
  },

  // 2-Column Responsive Card Grid
  twoColumnGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
  },
  compactCard: {
    width: '48.5%',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginBottom: 10,
    ...Shadow.sm,
  },
  compactCardDisabled: {
    opacity: 0.72,
  },
  compactImageWrapper: {
    width: '100%',
    height: 95,
    backgroundColor: '#F3F4F6',
    position: 'relative',
  },
  compactImage: {
    width: '100%',
    height: '100%',
  },
  compactVegBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 14,
    height: 14,
    borderRadius: 2,
    borderWidth: 1.2,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadow.sm,
  },
  vegBorder: {
    borderColor: '#15803D',
  },
  nonVegBorder: {
    borderColor: '#DC2626',
  },
  compactVegDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  vegDotColor: {
    backgroundColor: '#15803D',
  },
  nonVegDotColor: {
    backgroundColor: '#DC2626',
  },
  compactCatPill: {
    position: 'absolute',
    top: 6,
    right: 6,
    backgroundColor: 'rgba(31,41,55,0.75)',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  compactCatPillText: {
    fontFamily: FontFamily.medium,
    fontSize: 9,
    color: '#FFFFFF',
  },
  compactContent: {
    padding: 8,
    flex: 1,
    justifyContent: 'space-between',
  },
  compactTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
    color: '#1F2937',
    lineHeight: 16,
    minHeight: 32,
    marginBottom: 2,
  },
  compactMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  compactUnitText: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: '#6B7280',
  },
  compactDescText: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: '#6B7280',
    marginBottom: 6,
    lineHeight: 14,
  },
  compactFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
  },
  compactPriceGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 3,
  },
  compactPriceText: {
    fontFamily: FontFamily.extraBold,
    fontSize: 14,
    color: '#15803D',
  },
  compactMrpText: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: '#9CA3AF',
    textDecorationLine: 'line-through',
  },
  compactAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#15803D',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    gap: 2,
  },
  compactAddBtnDisabled: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#E5E7EB',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#D1D5DB',
  },
  compactAddBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  compactAddBtnTextDisabled: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: '#6B7280',
    fontWeight: '700',
  },
  compactQtyControl: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#15803D',
    borderRadius: 6,
    overflow: 'hidden',
  },
  compactQtyBtn: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactQtyNum: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#15803D',
    minWidth: 14,
    textAlign: 'center',
  },
  compactOutBadge: {
    backgroundColor: '#F3F4F6',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  compactOutText: {
    fontFamily: FontFamily.medium,
    fontSize: 9,
    color: '#9CA3AF',
  },
  compactUnavailableBadge: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  compactUnavailableText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: '#64748B',
  },
  compactDisabledOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  compactDisabledOverlayText: {
    color: '#F8FAFC',
    fontFamily: FontFamily.bold,
    fontSize: 10,
    letterSpacing: 0.5,
  },
  emptyMenuCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    marginTop: 4,
  },
  emptyMenuTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#374151',
    marginTop: 8,
    marginBottom: 2,
  },
  emptyMenuSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: '#9CA3AF',
    textAlign: 'center',
  },
  resetFiltersBtn: {
    marginTop: 12,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  resetFiltersBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#15803D',
  },
  cartBarWrapper: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    zIndex: 200,
    ...Shadow.lg,
  },
  cartBarTouchable: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  cartBarGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 50,
    gap: 10,
  },
  cartBadgeCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartBadgeNumber: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  cartTextGroup: {
    flex: 1,
  },
  cartBarLabel: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#FFFFFF',
  },
  cartRestaurantName: {
    fontFamily: FontFamily.regular,
    fontSize: 9,
    color: 'rgba(255,255,255,0.85)',
  },
  cartPriceGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  cartBarTotal: {
    fontFamily: FontFamily.extraBold,
    fontSize: FontSize.sm,
    color: '#FFFFFF',
  },
});
