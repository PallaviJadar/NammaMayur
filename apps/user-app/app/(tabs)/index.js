import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Animated,
  FlatList,
  Dimensions,
  useWindowDimensions,
  Image,
  RefreshControl,
  StatusBar,
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import BlurView from '../../components/ui/BlurWrapper';
import Haptics from '../../utils/haptics.js';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { getRestaurants, isRestaurantCurrentlyOpen, listenToRestaurants } from '@fooddelivery/shared/services/restaurantService';
import { getMerchants, listenToMerchants, isShopOrLocalBusiness, BUSINESS_TYPES } from '@fooddelivery/shared/services/merchantService';
import { getProducts, listenToProducts, PRODUCT_TYPES } from '@fooddelivery/shared/services/catalogService';
import { getBanners } from '@fooddelivery/shared/services/contentService';
import { getFoodCategories } from '@fooddelivery/shared/services/categoryService';
import { listenToCustomerOrders, ORDER_STATUS, isActiveOrder } from '@fooddelivery/shared/services/orderService';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useCart } from '../../context/CartContext';
import GlobalCartButton from '../../components/cart/GlobalCartButton';
import GlobalNotificationButton from '../../components/notification/GlobalNotificationButton';
import { RestaurantCardSkeleton } from '../../components/ui/SkeletonLoader';
import LazyImage from '../../components/ui/LazyImage';
import PopupAdModal from '../../components/ui/PopupAdModal';
import {
  getPromotions,
  getCoupons,
  listenToActiveBanners,
  listenToActivePromotions,
  listenToActiveCoupons,
  listenToFeaturedItems,
  derivePromotionStatus,
  PROMOTION_STATUS,
  isPromotionCurrentlyApplicable,
} from '@fooddelivery/shared/services/promotionService';
import { resolveMerchantBannerImage, resolveMerchantLogoImage } from '@fooddelivery/shared/services/imageResolver';
import { getCurrentDeviceLocation, formatAccuracyDescription } from '@fooddelivery/shared/services/deviceLocationService';
import { reverseGeocodeCoords } from '@fooddelivery/shared/services/geocodingService';
import LocationMapPickerModal from '@fooddelivery/shared/components/LocationMapPickerModal';
import {
  getCachedData,
  setCachedData,
  hasCachedData,
  getCachedMerchant,
  setCachedMerchant,
  CACHE_KEYS,
} from '@fooddelivery/shared/services/cacheService';
import { Toast } from '../../components/ui/Toast';

// ─── 1. Banner Carousel with Clean Light Skeleton & Exact 16:9 Framing ──────
function BannerCarousel({ banners, loading }) {
  const { width: windowWidth } = useWindowDimensions();
  const scrollX = useRef(new Animated.Value(0)).current;
  const flatListRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);

  // Responsive card dimensions preserving exact 16:9 production banner aspect ratio (736x414)
  const cardWidth = Math.max(280, Math.min(windowWidth - Spacing.base * 2, 600));
  const cardHeight = Math.round(cardWidth * (9 / 16));

  useEffect(() => {
    if (!banners || banners.length <= 1) return;
    const timer = setInterval(() => {
      const next = (activeIndex + 1) % banners.length;
      try {
        flatListRef.current?.scrollToIndex({ index: next, animated: true });
      } catch (err) {
        flatListRef.current?.scrollToOffset({ offset: next * cardWidth, animated: true });
      }
      setActiveIndex(next);
    }, 4000);
    return () => clearInterval(timer);
  }, [activeIndex, banners, cardWidth]);

  if (loading && (!banners || banners.length === 0)) {
    return (
      <View style={styles.bannerContainer}>
        <View style={[styles.bannerSkeleton, { width: cardWidth, height: cardHeight }]}>
          <ActivityIndicator color={Colors.primary} size="small" />
          <Text style={styles.bannerSkeletonText}>Loading fresh offers...</Text>
        </View>
      </View>
    );
  }

  if (!banners || banners.length === 0) {
    return null;
  }

  return (
    <View style={styles.bannerContainer}>
      <Animated.FlatList
        ref={flatListRef}
        data={banners}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        style={Platform.OS === 'web' ? { width: cardWidth, height: cardHeight, overflow: 'hidden', borderRadius: BorderRadius.lg } : undefined}
        getItemLayout={(data, index) => ({
          length: cardWidth,
          offset: cardWidth * index,
          index,
        })}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: false })}
        onMomentumScrollEnd={(e) => setActiveIndex(Math.round(e.nativeEvent.contentOffset.x / cardWidth))}
        onScrollEndDrag={Platform.OS === 'web' ? (e) => setActiveIndex(Math.round(e.nativeEvent.contentOffset.x / cardWidth)) : undefined}
        renderItem={({ item }) => {
          const bannerImg = item.imageUrl || item.image;
          const targetUrl = item.targetRoute || item.ctaAction || item.link || item.ctaLink;
          return (
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => {
                if (targetUrl) {
                  try {
                    router.push(targetUrl);
                  } catch (e) {
                    console.warn('[Banner] Navigation error:', e);
                  }
                }
              }}
              style={[styles.bannerCard, { width: cardWidth, height: cardHeight }]}
            >
              {bannerImg ? (
                <Image
                  source={{ uri: bannerImg }}
                  style={[styles.bannerImage, { width: cardWidth, height: cardHeight }]}
                  resizeMode="cover"
                />
              ) : (
                <View style={[styles.bannerImage, { width: cardWidth, height: cardHeight, backgroundColor: '#1E293B', alignItems: 'center', justifyContent: 'center' }]}>
                  <Text style={{ color: '#94A3B8', fontSize: 13, fontFamily: FontFamily.medium }}>NammaMayur Banner</Text>
                </View>
              )}
            </TouchableOpacity>
          );
        }}
      />
      {banners.length > 1 && (
        <View style={styles.dotsRow}>
          {banners.map((_, index) => {
            const opacity = scrollX.interpolate({
              inputRange: [(index - 1) * cardWidth, index * cardWidth, (index + 1) * cardWidth],
              outputRange: [0.35, 1, 0.35],
              extrapolate: 'clamp',
            });
            const w = scrollX.interpolate({
              inputRange: [(index - 1) * cardWidth, index * cardWidth, (index + 1) * cardWidth],
              outputRange: [6, 18, 6],
              extrapolate: 'clamp',
            });
            return <Animated.View key={index} style={[styles.dot, { width: w, opacity }]} />;
          })}
        </View>
      )}
    </View>
  );
}

// ─── 2. Active Order Live Tracking Card ─────────────────────────────────────
function ActiveOrderCard({ order }) {
  if (!order || !isActiveOrder(order)) return null;

  const getStatusInfo = (status) => {
    const s = String(status || '').toLowerCase().trim();
    switch (s) {
      case 'pending_admin_review':
      case 'placed':
      case 'order_placed':
      case 'order_created':
      case 'pending':
      case 'requested':
        return { title: 'Order Received', desc: 'Awaiting store confirmation', icon: 'time', color: '#F59E0B' };
      case 'admin_accepted':
      case 'confirmed':
      case 'store_confirmed':
      case 'accepted':
      case 'preparing':
        return { title: 'Preparing Order', desc: `${order.restaurantName || order.merchantName || 'Vendor'} is preparing your items`, icon: 'restaurant', color: Colors.primary };
      case 'quote_ready':
        return { title: 'Price Quote Ready', desc: 'Review price quote to proceed', icon: 'receipt-outline', color: '#2563EB' };
      case 'ready_for_pickup':
      case 'ready':
      case 'rider_assigned':
      case 'driver_assigned':
      case 'rider_accepted':
      case 'driver_accepted':
      case 'driver_arriving':
      case 'driver_arrived':
      case 'arrived':
      case 'picked_up':
      case 'out_for_delivery':
      case 'on_the_way':
      case 'in_transit':
      case 'ride_started':
      case 'in_progress':
        return { title: 'Rider is on the Way', desc: order.riderName || order.driverName ? `Partner: ${order.riderName || order.driverName}` : 'Out for delivery to your address', icon: 'bicycle', color: Colors.success };
      default:
        return { title: 'Order in Progress', desc: 'Tap to view live updates', icon: 'cube', color: Colors.primary };
    }
  };

  const statusInfo = getStatusInfo(order.status || order.orderStatus);
  const targetId = order.id || order.orderId;

  const handleTrackPress = () => {
    if (!targetId) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    router.push({
      pathname: `/order-tracking/${encodeURIComponent(targetId)}`,
      params: { id: targetId, orderId: targetId }
    });
  };

  return (
    <View style={styles.activeOrderContainer}>
      <TouchableOpacity
        onPress={handleTrackPress}
        style={styles.activeOrderCard}
        activeOpacity={0.9}
        id="home-active-order-card-btn"
      >
        <LinearGradient colors={['#F0FDF4', '#FFFFFF']} style={styles.activeOrderGradient}>
          <View style={styles.activeOrderTop}>
            <View style={[styles.activeOrderIconCircle, { backgroundColor: statusInfo.color + '15' }]}>
              <Ionicons name={statusInfo.icon} size={20} color={statusInfo.color} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.activeOrderBadgeRow}>
                <Text style={styles.activeOrderBadge}>ACTIVE ORDER</Text>
                <Text style={styles.activeOrderId}>{order.orderId || (order.id ? `#${order.id.slice(-6)}` : '#ORDER')}</Text>
              </View>
              <Text style={styles.activeOrderTitle}>{statusInfo.title}</Text>
              <Text style={styles.activeOrderDesc} numberOfLines={1}>{statusInfo.desc}</Text>
            </View>
            <TouchableOpacity
              onPress={handleTrackPress}
              style={styles.trackBtn}
              activeOpacity={0.8}
              id="home-active-order-track-action-btn"
            >
              <Text style={styles.trackBtnText}>Track</Text>
              <Ionicons name="arrow-forward" size={14} color="#fff" />
            </TouchableOpacity>
          </View>
        </LinearGradient>
      </TouchableOpacity>
    </View>
  );
}

// ─── 3. Clean 3-Column Service Grid Card ─────────────────────────────────────
function ServiceGridCard({ emoji, title, subtitle, badge, onPress, bgTint }) {
  const { colors, isDark } = useTheme();
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => Animated.spring(scaleAnim, { toValue: 0.95, useNativeDriver: Platform.OS !== 'web', speed: 50 }).start();
  const handlePressOut = () => Animated.spring(scaleAnim, { toValue: 1, useNativeDriver: Platform.OS !== 'web', speed: 20, bounciness: 12 }).start();

  return (
    <TouchableOpacity
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress();
      }}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      style={styles.serviceGridItem}
      activeOpacity={1}
    >
      <Animated.View
        style={[
          styles.serviceGridInner,
          {
            backgroundColor: isDark ? 'rgba(28, 36, 30, 0.88)' : 'rgba(255, 255, 255, 0.92)',
            borderColor: isDark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(21, 128, 61, 0.10)',
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        <View style={[styles.serviceIconWrap, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : (bgTint || 'rgba(21,128,61,0.10)') }]}>
          <Text style={{ fontSize: 26 }}>{emoji}</Text>
          {badge ? (
            <View style={styles.serviceBadge}>
              <Text style={styles.serviceBadgeText}>{badge}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.serviceTextCol}>
          <Text style={[styles.serviceTitle, { color: colors.text }]} numberOfLines={1}>{title}</Text>
          <Text style={[styles.serviceSubtitle, { color: colors.textSecondary }]} numberOfLines={1}>{subtitle}</Text>
        </View>
      </Animated.View>
    </TouchableOpacity>
  );
}

// ─── 4. Food Category Pill Card ─────────────────────────────────────────────
function FoodCategoryCard({ item, onPress, isSelected }) {
  return (
    <TouchableOpacity onPress={() => onPress(item)} style={[styles.categoryCard, isSelected && styles.categoryCardActive]} activeOpacity={0.7}>
      <View style={[styles.categoryImageCircle, isSelected && styles.categoryCircleActive]}>
        <Text style={{ fontSize: 22 }}>{item.emoji || '🍲'}</Text>
      </View>
      <Text style={[styles.categoryName, isSelected && styles.categoryNameActive]} numberOfLines={1}>
        {item.name}
      </Text>
    </TouchableOpacity>
  );
}

// ─── 5. Popular Dish Card ───────────────────────────────────────────────────
function PopularDishCard({ item, restaurant, addItem, getItemQuantity, removeItem }) {
  const qty = getItemQuantity(item.id);

  const handleAdd = () => {
    const rest = restaurant || { id: item.merchantId, name: item.merchantName || 'Restaurant' };
    const res = addItem(item, rest);
    if (res && (res.error === 'RESTAURANT_CLOSED' || res.error === 'SHOP_CLOSED')) {
      Alert.alert('Store is currently closed', res.message, [{ text: 'OK' }]);
      return;
    }
    if (res && (res.error === 'ITEM_DISABLED' || res.error === 'ITEM_OUT_OF_STOCK')) {
      Alert.alert(res.error === 'ITEM_OUT_OF_STOCK' ? 'Out of Stock' : 'Item Unavailable', res.message, [{ text: 'OK' }]);
      return;
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleRemove = () => {
    removeItem(item.id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  return (
    <TouchableOpacity
      onPress={() => {
        const rest = restaurant || { id: item.merchantId, name: item.merchantName || 'Restaurant' };
        setCachedMerchant(rest.id, rest);
        router.push({
          pathname: `/restaurant/${rest.id}`,
          params: {
            id: rest.id,
            name: rest.name || '',
            cuisine: rest.cuisine || '',
            rating: String(rest.rating || 4.2),
            deliveryTime: rest.deliveryTime || '',
            distance: rest.distance || '',
            area: rest.area || '',
            address: rest.address || '',
            image: rest.image || '',
            banner: rest.banner || '',
          },
        });
      }}
      style={styles.dishCard}
      activeOpacity={0.92}
    >
      <Image source={{ uri: item.image }} style={styles.dishImage} resizeMode="cover" />
      <LinearGradient colors={['transparent', 'rgba(0,0,0,0.65)']} style={styles.dishGradient} />
      {item.isBestSeller && (
        <View style={styles.dishBestBadge}>
          <Text style={styles.dishBestText}>⭐ Best Seller</Text>
        </View>
      )}
      <View style={[styles.dishVegDot, { borderColor: item.isVeg ? Colors.success : Colors.error }]}>
        <View style={[styles.dishVegInner, { backgroundColor: item.isVeg ? Colors.success : Colors.error }]} />
      </View>
      <View style={styles.dishInfo}>
        <Text style={styles.dishName} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.dishPrice}>₹{item.price}</Text>
      </View>
      <View style={styles.dishAddContainer}>
        {qty === 0 ? (
          <TouchableOpacity onPress={handleAdd} style={styles.dishAddBtn}>
            <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.dishAddGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Text style={styles.dishAddText}>ADD</Text>
              <Ionicons name="add" size={14} color="#fff" />
            </LinearGradient>
          </TouchableOpacity>
        ) : (
          <View style={styles.dishQtyRow}>
            <TouchableOpacity onPress={handleRemove} style={styles.dishQtyBtn}>
              <Ionicons name="remove" size={14} color={Colors.primary} />
            </TouchableOpacity>
            <Text style={styles.dishQtyText}>{qty}</Text>
            <TouchableOpacity onPress={handleAdd} style={styles.dishQtyBtn}>
              <Ionicons name="add" size={14} color={Colors.primary} />
            </TouchableOpacity>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

// ─── 6. Restaurant Card ─────────────────────────────────────────────────────
function RestaurantCard({ item, onPress }) {
  const openStatus = isRestaurantCurrentlyOpen(item);
  const bannerUri = resolveMerchantBannerImage(item);

  return (
    <TouchableOpacity onPress={() => onPress(item)} style={styles.restaurantCard} activeOpacity={0.92}>
      <View style={styles.restaurantImageContainer}>
        <LazyImage source={{ uri: bannerUri }} style={styles.restaurantImage} width={400} quality={75} resizeMode="cover" />
        <LinearGradient colors={['transparent', 'rgba(0,0,0,0.7)']} style={styles.restaurantGradient} />
        {item.offer && (
          <View style={styles.offerBadge}>
            <Text style={styles.offerBadgeText}>{item.offer}</Text>
          </View>
        )}
        <View style={[styles.statusChip, { backgroundColor: openStatus.isOpen ? Colors.success : Colors.error }]}>
          <Text style={styles.statusText}>{openStatus.statusText}</Text>
        </View>
      </View>
      <View style={styles.restaurantInfo}>
        <Text style={styles.restaurantName} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.restaurantCuisine} numberOfLines={1}>{item.cuisine || 'Multi-cuisine'}</Text>
        <View style={styles.restaurantMeta}>
          <View style={styles.metaChip}>
            <Ionicons name="star" size={13} color={Colors.warning} />
            <Text style={styles.metaText}>{item.rating || '4.2'} ({item.reviewCount || '50+'})</Text>
          </View>
          <View style={styles.metaChip}>
            <Ionicons name="time-outline" size={13} color={Colors.textSecondary} />
            <Text style={styles.metaText}>{item.deliveryTime || '25-35 min'}</Text>
          </View>
          <View style={styles.metaChip}>
            <Ionicons name="location-outline" size={13} color={Colors.textSecondary} />
            <Text style={styles.metaText}>{item.distance || '1.5 km'}</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ─── 7. Local Shop Card ─────────────────────────────────────────────────────
function LocalShopCard({ item }) {
  const bannerUri = resolveMerchantBannerImage(item);

  return (
    <TouchableOpacity
      onPress={() => router.push({ pathname: `/shop/${item.id}` })}
      style={styles.shopCard}
      activeOpacity={0.92}
    >
      <LazyImage source={{ uri: bannerUri }} style={styles.shopImage} width={300} quality={75} resizeMode="cover" />
      <LinearGradient colors={['transparent', 'rgba(0,0,0,0.7)']} style={styles.shopGradient} />
      <View style={styles.shopBadge}>
        <Text style={styles.shopBadgeText}>🏪 LOCAL SHOP</Text>
      </View>
      <View style={styles.shopInfo}>
        <Text style={styles.shopName} numberOfLines={1}>{item.name}</Text>
        <Text style={styles.shopCategory} numberOfLines={1}>{item.category || item.area || 'Neighborhood Store'}</Text>
      </View>
    </TouchableOpacity>
  );
}

// ─── 8. Offer Card ──────────────────────────────────────────────────────────
function OfferCard({ item }) {
  const [copied, setCopied] = useState(false);
  const gradients = [
    ['#15803D', '#166534'],
    ['#0D9488', '#0F766E'],
    ['#2563EB', '#1D4ED8'],
    ['#16A34A', '#15803D'],
  ];
  const gradient = item.colorGradient || gradients[Math.abs((item.id || 'a').charCodeAt(0)) % gradients.length];

  const handleCopy = () => {
    const codeToCopy = item.couponCode || item.code || '';
    if (codeToCopy && codeToCopy !== 'AUTOMATIC') {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(codeToCopy);
        }
      } catch (e) {}
      setCopied(true);
      Toast.success(`Copied "${codeToCopy}"!`);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTimeout(() => setCopied(false), 2000);
    } else {
      Toast.info('Offer applied automatically on checkout');
    }
  };

  return (
    <LinearGradient colors={gradient} style={styles.offerCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
      <View style={styles.offerCircle} />
      <Text style={styles.offerTitle} numberOfLines={1}>{item.title}</Text>
      <Text style={styles.offerDesc} numberOfLines={2}>{item.desc}</Text>
      <View style={styles.offerCodeRow}>
        <Text style={styles.offerCode} numberOfLines={1}>{item.code}</Text>
        <TouchableOpacity
          onPress={handleCopy}
          style={styles.copyBtn}
          activeOpacity={0.8}
          id={`copy-offer-btn-${item.id}`}
        >
          <Text style={styles.copyBtnText}>{copied ? '✓ Copied' : 'Copy'}</Text>
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
}

// ─── Main HomeScreen Component ──────────────────────────────────────────────
export default function HomeScreen() {
  const { user } = useAuth();
  const { colors, isDark } = useTheme();
  const { totalItems, grandTotal, addItem, removeItem, getItemQuantity, selectedAddress, setSelectedAddress, savedAddresses = [] } = useCart();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [location, setLocation] = useState('Rabkavi Banhatti');
  const [activeOrder, setActiveOrder] = useState(null);

  // Location Selector Modal State
  const [locationPickerVisible, setLocationPickerVisible] = useState(false);
  const [showMapPickerModal, setShowMapPickerModal] = useState(false);
  const [isDetectingGps, setIsDetectingGps] = useState(false);
  const [gpsAccuracy, setGpsAccuracy] = useState(null);

  // Sync displayed header address with selectedAddress
  useEffect(() => {
    if (selectedAddress) {
      const formatted = selectedAddress.formattedAddress || `${selectedAddress.address || selectedAddress.streetAddress || ''}, ${selectedAddress.city || selectedAddress.area || 'Rabkavi Banhatti'}`;
      setLocation(formatted);
    }
  }, [selectedAddress]);

  // Real Hardware GPS Location Detection
  const handleDetectGps = async () => {
    setIsDetectingGps(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    try {
      const res = await getCurrentDeviceLocation({ highAccuracy: true, timeoutMs: 15000 });
      if (res?.success && res?.coords) {
        const { latitude, longitude, accuracy } = res.coords;
        setGpsAccuracy(accuracy);
        const geo = await reverseGeocodeCoords(latitude, longitude);
        const formatted = geo.formattedAddress || `Location (${latitude.toFixed(4)}°, ${longitude.toFixed(4)}°)`;
        setLocation(formatted);
        if (typeof setSelectedAddress === 'function') {
          setSelectedAddress({
            id: 'gps_' + Date.now(),
            type: 'other',
            label: 'Current Location',
            address: geo.streetAddress || formatted,
            streetAddress: geo.streetAddress,
            area: geo.area || '',
            city: geo.city || '',
            district: geo.district || '',
            pincode: geo.pincode || '',
            landmark: geo.landmark || '',
            formattedAddress: formatted,
            latitude,
            longitude,
            accuracy,
            source: 'GPS',
          });
        }
        setLocationPickerVisible(false);
        Toast.success(`📍 Real GPS location set (±${accuracy}m)`);
      } else {
        Toast.error(res?.message || 'Could not detect GPS location. Please select on map or choose a saved address.');
      }
    } catch (e) {
      Toast.error('Could not detect GPS location. Please select a location manually.');
    } finally {
      setIsDetectingGps(false);
    }
  };

  const handleSelectSavedAddr = (addr) => {
    if (typeof setSelectedAddress === 'function') {
      setSelectedAddress(addr);
    }
    const formatted = addr.formattedAddress || `${addr.address || addr.streetAddress || ''}, ${addr.city || addr.area || 'Rabkavi Banhatti'}`;
    setLocation(formatted);
    setLocationPickerVisible(false);
    Toast.success(`Deliver to ${addr.label || 'address'}`);
  };

  const handleSelectMapLocation = (locationData) => {
    if (!locationData) return;
    const formatted = locationData.formattedAddress || locationData.address || `${Number(locationData.latitude).toFixed(4)}, ${Number(locationData.longitude).toFixed(4)}`;
    const newAddr = {
      id: 'map_' + Date.now(),
      type: 'other',
      label: locationData.placeName || 'Selected Location',
      address: locationData.address || formatted,
      streetAddress: locationData.address || formatted,
      area: locationData.area || '',
      city: locationData.city || '',
      district: locationData.district || '',
      state: locationData.state || '',
      pincode: locationData.pincode || locationData.postalCode || '',
      landmark: locationData.landmark || '',
      formattedAddress: formatted,
      latitude: locationData.latitude,
      longitude: locationData.longitude,
      source: locationData.source || 'place_search',
      placeId: locationData.placeId,
      placeName: locationData.placeName,
      addressComponents: locationData.addressComponents,
    };
    if (typeof setSelectedAddress === 'function') {
      setSelectedAddress(newAddr);
    }
    setLocation(formatted);
    setShowMapPickerModal(false);
    setLocationPickerVisible(false);
    Toast.success('Delivery location set ✓');
  };

  // High-Performance In-Memory Initial State (0ms First Paint)
  const [banners, setBanners] = useState(() => getCachedData(CACHE_KEYS.BANNERS) || []);
  const [bannersLoading, setBannersLoading] = useState(() => !hasCachedData(CACHE_KEYS.BANNERS));
  const [foodCategories, setFoodCategories] = useState(() => getCachedData(CACHE_KEYS.CATEGORIES) || []);
  const [offers, setOffers] = useState(() => getCachedData(CACHE_KEYS.PROMOTIONS) || []);
  const [restaurants, setRestaurants] = useState(() => getCachedData(CACHE_KEYS.RESTAURANTS) || []);
  const [dishes, setDishes] = useState(() => getCachedData(CACHE_KEYS.FOOD_PRODUCTS) || []);
  const [shops, setShops] = useState(() => getCachedData(CACHE_KEYS.MERCHANTS)?.filter((m) => isShopOrLocalBusiness(m) && m.status === 'active' && m.isActive !== false) || []);
  const [rawFeaturedItems, setRawFeaturedItems] = useState(() => getCachedData(CACHE_KEYS.FEATURED_ITEMS) || []);

  // Cross-reference featured items against real active in-stock dishes
  const activeFeaturedDishes = useMemo(() => {
    if (!rawFeaturedItems || rawFeaturedItems.length === 0) return [];
    return rawFeaturedItems
      .filter((f) => f.active !== false && f.status !== 'disabled' && f.status !== 'paused' && f.status !== 'archived')
      .map((f) => {
        const matched = dishes.find((d) => d.id === f.productId);
        if (!matched) return null;
        return {
          ...matched,
          featuredBadge: f.badge || 'Featured',
          featuredPriority: f.priority || 10,
        };
      })
      .filter(Boolean);
  }, [rawFeaturedItems, dishes]);

  // Extract customer first name for personalized greeting
  const firstName = user?.firstName || user?.fullName?.split(' ')[0] || user?.name?.split(' ')[0] || '';

  const revalidateCategories = useCallback(async () => {
    try {
      const foodCatsData = await getFoodCategories().catch(() => []);
      const activeCats = foodCatsData.filter((c) => c.isActive !== false && c.active !== false);
      setFoodCategories(activeCats);
      setCachedData(CACHE_KEYS.CATEGORIES, activeCats);
    } catch (e) {}
  }, []);

  useEffect(() => {
    let isMounted = true;
    const tStart = Date.now();

    // 1. Fetch categories if not in cache
    if (!hasCachedData(CACHE_KEYS.CATEGORIES)) {
      revalidateCategories();
    }

    // 2. Real-time restaurants listener
    const unsubRest = listenToRestaurants((rList) => {
      if (!isMounted) return;
      const active = rList.filter((r) => r.status === 'active' || r.isActive === true);
      setRestaurants(active);
      setCachedData(CACHE_KEYS.RESTAURANTS, active);
      setLoading(false);
      if (typeof globalThis !== 'undefined' && globalThis.__DEV__) console.log(`[PERF] Home restaurants synced: ${active.length} items in ${Date.now() - tStart}ms`);
    });

    // 3. Real-time food products listener
    const unsubProducts = listenToProducts((pList) => {
      if (!isMounted) return;
      const validProducts = Array.isArray(pList) ? pList : [];
      setCachedData(CACHE_KEYS.ALL_PRODUCTS, validProducts);
      const activeFood = validProducts.filter((p) => p.productType === PRODUCT_TYPES.FOOD && p.status !== 'inactive' && p.isActive !== false && p.isEnabled !== false && p.availability !== 'Disabled' && p.isAvailable !== false && p.stock > 0);
      setDishes(activeFood);
      setCachedData(CACHE_KEYS.FOOD_PRODUCTS, activeFood);
    });

    // 4. Real-time shops listener
    const unsubShops = listenToMerchants((mList) => {
      if (!isMounted) return;
      const activeShops = (mList || []).filter(
        (m) => isShopOrLocalBusiness(m) && m.status === 'active' && m.isActive !== false
      );
      setShops(activeShops);
      setCachedData(CACHE_KEYS.MERCHANTS, mList);
    });

    // 5. Real-time banners listener
    const unsubBanners = listenToActiveBanners('ALL', (bList) => {
      if (!isMounted) return;
      const activeBanners = Array.isArray(bList) ? bList.filter((b) => b.active !== false && b.isActive !== false && b.status !== 'disabled' && b.status !== 'paused' && b.status !== 'archived') : [];
      setBanners(activeBanners);
      setCachedData(CACHE_KEYS.BANNERS, activeBanners);
      setBannersLoading(false);
    });

    // 6. Real-time promotions & coupons listeners
    let curPromos = getCachedData(CACHE_KEYS.PROMOTIONS) || [];
    let curCoupons = getCachedData(CACHE_KEYS.COUPONS) || [];

    const updateRealtimeOffers = () => {
      const formattedC = (curCoupons || []).map((c) => {
        const isPercent = (c.discountType || '').toUpperCase().includes('PERCENT');
        return {
          id: `coupon_${c.id}`,
          title: c.name || c.title || c.code,
          desc: c.description || (isPercent ? `${c.discount || c.discountValue}% discount on cart total` : `Flat ₹${c.discount || c.discountValue} off`),
          code: (c.code || '').toUpperCase(),
          couponCode: (c.code || '').toUpperCase(),
          colorGradient: c.colorGradient || null,
        };
      });

      const formattedP = (curPromos || []).map((p) => {
        const isPercent = (p.discountType || '').toUpperCase().includes('PERCENT');
        const codeDisplay = p.code || (isPercent ? `${p.discountValue || p.discountPercentage}% OFF` : (p.freeDelivery ? 'FREE DELIVERY' : `₹${p.discountValue || p.discount} OFF`));
        return {
          id: `promo_${p.id}`,
          title: p.title || p.name || 'Special Promotion',
          desc: p.customerDescription || p.description || p.subtitle || '',
          code: codeDisplay,
          couponCode: p.code || '',
          colorGradient: p.colorGradient || null,
        };
      });

      if (isMounted) {
        const combined = [...formattedC, ...formattedP];
        setOffers(combined);
        setCachedData(CACHE_KEYS.PROMOTIONS, combined);
      }
    };

    const unsubPromos = listenToActivePromotions('ALL', (pList) => {
      curPromos = Array.isArray(pList) ? pList : [];
      updateRealtimeOffers();
    });

    const unsubCoupons = listenToActiveCoupons('ALL', (cList) => {
      curCoupons = Array.isArray(cList) ? cList : [];
      setCachedData(CACHE_KEYS.COUPONS, curCoupons);
      updateRealtimeOffers();
    });

    const unsubFeatured = listenToFeaturedItems('ALL', (fList) => {
      if (!isMounted) return;
      const valid = Array.isArray(fList) ? fList : [];
      setRawFeaturedItems(valid);
      setCachedData(CACHE_KEYS.FEATURED_ITEMS, valid);
    });

    // 7. Real-time active customer order listener
    let unsubOrders = () => {};
    if (user?.uid) {
      unsubOrders = listenToCustomerOrders(user.uid, (userOrders) => {
        if (!isMounted) return;
        const sorted = (userOrders || []).slice().sort(
          (a, b) => new Date(b.createdAt || b.updatedAt || 0) - new Date(a.createdAt || a.updatedAt || 0)
        );
        const active = sorted.find((o) => isActiveOrder(o));
        setActiveOrder(active || null);
      });
    }

    return () => {
      isMounted = false;
      unsubRest();
      unsubProducts();
      unsubShops();
      unsubOrders();
      unsubBanners();
      unsubPromos();
      unsubCoupons();
      unsubFeatured();
    };
  }, [revalidateCategories, user?.uid]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await revalidateCategories();
    setRefreshing(false);
  }, [revalidateCategories]);

  const filteredRestaurants = selectedCategory
    ? restaurants.filter((r) => (r.cuisine || '').toLowerCase().includes(selectedCategory.toLowerCase()))
    : restaurants;

  // Filter Popular Food to only show items from currently open/orderable restaurants
  const orderableDishes = useMemo(() => {
    return dishes.filter((dish) => {
      const rest = restaurants.find((r) => r.id === dish.merchantId);
      if (!rest) return false;
      const openStatus = isRestaurantCurrentlyOpen(rest);
      return openStatus.isOpen;
    });
  }, [dishes, restaurants]);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      {/* ─── A. TOP HEADER ────────────────────────────────────────────── */}
      <View style={[styles.header, { backgroundColor: colors.card }, Shadow.sm]}>
        <SafeAreaView edges={['top']}>
          <View style={styles.headerRow}>
            {/* Location Selector */}
            <TouchableOpacity
              style={styles.locationBtn}
              onPress={() => setLocationPickerVisible(true)}
              activeOpacity={0.7}
              id="home-header-location-btn"
            >
              <View style={styles.locationIconWrap}>
                <Ionicons name="location" size={16} color={Colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.deliveryTo}>Deliver to</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                  <Text style={[styles.locationText, { color: colors.text }]} numberOfLines={1}>
                    {location}
                  </Text>
                  <Ionicons name="chevron-down" size={14} color={Colors.primary} />
                </View>
              </View>
            </TouchableOpacity>

            {/* Header Actions */}
            <View style={styles.headerActions}>
              <GlobalCartButton />
              <GlobalNotificationButton />
              <TouchableOpacity
                onPress={() => router.push('/(tabs)/account')}
                style={[styles.avatarBtn, { backgroundColor: Colors.primary }]}
                activeOpacity={0.7}
              >
                <Text style={styles.avatarInitial}>
                  {(user?.firstName || user?.fullName || user?.name || 'U')[0].toUpperCase()}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </SafeAreaView>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />}
        contentContainerStyle={styles.scrollContent}
      >
        {/* ─── B. PERSONALIZED GREETING ─────────────────────────────────── */}
        <View style={styles.greetingSection}>
          <Text style={[styles.greetingTitle, { color: colors.text }]}>
            {firstName ? `Hi, ${firstName} 👋` : 'Welcome to NammaMayur 👋'}
          </Text>
          <Text style={styles.greetingSubtitle}>How can we help you today?</Text>
        </View>

        {/* ─── C. UNIVERSAL SEARCH ──────────────────────────────────────── */}
        <View style={styles.searchSection}>
          <TouchableOpacity
            onPress={() => router.push('/search')}
            style={[styles.searchBar, { backgroundColor: colors.card }, Shadow.sm]}
            activeOpacity={0.9}
          >
            <Ionicons name="search" size={20} color={Colors.primary} />
            <Text style={styles.searchPlaceholder}>
              Search food, shops, groceries, chicken, mutton, rides & services...
            </Text>
          </TouchableOpacity>
        </View>

        {/* ─── D. NAMMAMAYUR SERVICES (3-COLUMN GRID) ────────────────── */}
        <View style={styles.servicesContainer}>
          <Text style={[styles.sectionHeading, { color: colors.text }]}>NammaMayur Services</Text>
          <View style={styles.servicesGrid}>
            <ServiceGridCard
              emoji="🍔"
              title="Food Delivery"
              subtitle="Restaurants & Cafes"
              bgTint="rgba(21,128,61,0.12)"
              onPress={() => router.push('/restaurants')}
            />
            <ServiceGridCard
              emoji="🏪"
              title="Local Shops"
              subtitle="Neighbourhood Stores"
              bgTint="rgba(34,197,94,0.12)"
              onPress={() => router.push('/shops')}
            />
            <ServiceGridCard
              emoji="🛒"
              title="Grocery"
              subtitle="Supermarket & More"
              badge="Fast"
              bgTint="rgba(132,204,22,0.14)"
              onPress={() => router.push('/grocery')}
            />
            <ServiceGridCard
              emoji="🚕"
              title="Taxi & Rides"
              subtitle="Auto, Cab & Bike"
              bgTint="rgba(21,128,61,0.12)"
              onPress={() => router.push('/(tabs)/taxi')}
            />
            <ServiceGridCard
              emoji="🥩"
              title="Chicken & Mutton"
              subtitle="Fresh Meat & Daily Produce"
              bgTint="rgba(239,68,68,0.12)"
              onPress={() => router.push('/meat-and-eggs')}
            />
            <ServiceGridCard
              emoji="📦"
              title="Pickup & Drop"
              subtitle="Parcel Pickup & Delivery"
              bgTint="rgba(2,132,199,0.12)"
              onPress={() => router.push('/pickup-and-drop')}
            />
          </View>
        </View>

        {/* ─── E. ACTIVE ORDER / LIVE DELIVERY CARD ─────────────────────── */}
        {activeOrder && isActiveOrder(activeOrder) ? <ActiveOrderCard order={activeOrder} /> : null}

        {/* ─── F. PROMOTIONAL HERO BANNER CAROUSEL ──────────────────────── */}
        <BannerCarousel banners={banners} loading={bannersLoading && (!banners || banners.length === 0)} />

        {/* ─── F2. FEATURED DISHES & ITEMS (ADMIN PROMOTIONS) ──────────── */}
        {activeFeaturedDishes.length > 0 && (
          <View style={styles.sectionWrap}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>⭐ Featured Dishes</Text>
                <Text style={styles.sectionSub}>Curated specialties handpicked for you</Text>
              </View>
            </View>
            <FlatList
              data={activeFeaturedDishes}
              keyExtractor={(item) => `featured_${item.id}`}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: Spacing.base, gap: Spacing.md }}
              renderItem={({ item }) => {
                const rest = restaurants.find((r) => r.id === item.merchantId) || { id: item.merchantId, name: item.merchantName || 'Restaurant' };
                return (
                  <View style={{ position: 'relative' }}>
                    <PopularDishCard
                      item={item}
                      restaurant={rest}
                      addItem={addItem}
                      removeItem={removeItem}
                      getItemQuantity={getItemQuantity}
                    />
                    {item.featuredBadge && (
                      <View style={styles.featuredBadgePill}>
                        <Text style={styles.featuredBadgePillText}>{item.featuredBadge}</Text>
                      </View>
                    )}
                  </View>
                );
              }}
            />
          </View>
        )}

        {/* ─── G. POPULAR FOOD & DISHES ─────────────────────────────────── */}
        {orderableDishes.length > 0 && (
          <View style={styles.sectionWrap}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Popular Food Near You</Text>
                <Text style={styles.sectionSub}>Top ordered dishes in your area</Text>
              </View>
              <TouchableOpacity onPress={() => router.push('/search')}>
                <Text style={styles.viewAllText}>View All ➔</Text>
              </TouchableOpacity>
            </View>
            <FlatList
              data={orderableDishes}
              keyExtractor={(item) => item.id}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: Spacing.base, gap: Spacing.md }}
              renderItem={({ item }) => {
                const rest = restaurants.find((r) => r.id === item.merchantId) || { id: item.merchantId, name: item.merchantName || 'Restaurant' };
                return (
                  <PopularDishCard
                    item={item}
                    restaurant={rest}
                    addItem={addItem}
                    removeItem={removeItem}
                    getItemQuantity={getItemQuantity}
                  />
                );
              }}
            />
          </View>
        )}

        {/* ─── I. FEATURED RESTAURANTS ──────────────────────────────────── */}
        <View style={styles.sectionWrap}>
          <View style={styles.sectionHeader}>
            <View>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Featured Restaurants</Text>
              <Text style={styles.sectionSub}>Quality dining delivered to your doorstep</Text>
            </View>
            <TouchableOpacity onPress={() => router.push('/restaurants')}>
              <Text style={styles.viewAllText}>View All ➔</Text>
            </TouchableOpacity>
          </View>

          {loading ? (
            <View style={{ paddingHorizontal: Spacing.base }}>
              {[1, 2].map((i) => <RestaurantCardSkeleton key={i} />)}
            </View>
          ) : (
            <FlatList
              data={restaurants}
              keyExtractor={(item) => item.id}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: Spacing.base, gap: Spacing.md }}
              renderItem={({ item }) => (
                <RestaurantCard
                  item={item}
                  onPress={(r) => {
                    setCachedMerchant(r.id, r);
                    router.push({
                      pathname: `/restaurant/${r.id}`,
                      params: {
                        id: r.id,
                        name: r.name || '',
                        cuisine: r.cuisine || '',
                        rating: String(r.rating || 4.2),
                        deliveryTime: r.deliveryTime || '',
                        distance: r.distance || '',
                        area: r.area || '',
                        address: r.address || '',
                        image: r.image || '',
                        banner: r.banner || '',
                        minOrder: String(r.minOrder || 100),
                      },
                    });
                  }}
                />
              )}
            />
          )}
        </View>

        {/* ─── J. LOCAL SHOPS NEAR YOU ──────────────────────────────────── */}
        {shops.length > 0 && (
          <View style={styles.sectionWrap}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Local Shops & Stores</Text>
                <Text style={styles.sectionSub}>Support your local neighborhood retailers</Text>
              </View>
              <TouchableOpacity onPress={() => router.push({ pathname: '/shops' })}>
                <Text style={styles.viewAllText}>View All ➔</Text>
              </TouchableOpacity>
            </View>
            <FlatList
              data={shops}
              keyExtractor={(item) => item.id}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: Spacing.base, gap: Spacing.md }}
              renderItem={({ item }) => <LocalShopCard item={item} />}
            />
          </View>
        )}

        {/* ─── K. GROCERY PERSONAL SHOPPER BANNER ───────────────────────── */}
        <View style={styles.groceryBannerWrap}>
          <LinearGradient
            colors={[Colors.primaryDark, Colors.primary]}
            style={styles.groceryBanner}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
          >
            <View style={{ flex: 1 }}>
              <View style={styles.groceryTag}>
                <Text style={styles.groceryTagText}>🛒 PERSONAL SHOPPER</Text>
              </View>
              <Text style={styles.groceryTitle}>Need Custom Groceries?</Text>
              <Text style={styles.grocerySubtitle}>
                Type or upload your list — our rider buys and delivers from your preferred local store!
              </Text>
              <TouchableOpacity
                onPress={() => router.push('/grocery-request')}
                style={styles.groceryBtn}
                activeOpacity={0.85}
              >
                <Text style={styles.groceryBtnText}>Create Grocery List ➔</Text>
              </TouchableOpacity>
            </View>
            <Text style={{ fontSize: 50, marginLeft: 8 }}>🥦</Text>
          </LinearGradient>
        </View>

        {/* ─── L. HOT OFFERS & DEALS ─────────────────────────────────────── */}
        {offers.length > 0 && (
          <View style={styles.sectionWrap}>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={[styles.sectionTitle, { color: colors.text }]}>Hot Offers for You</Text>
                <Text style={styles.sectionSub}>Exclusive discounts & coupon savings</Text>
              </View>
              <TouchableOpacity onPress={() => router.push('/(tabs)/offers')}>
                <Text style={styles.viewAllText}>View All ➔</Text>
              </TouchableOpacity>
            </View>
            <FlatList
              data={offers}
              keyExtractor={(item) => item.id}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ paddingHorizontal: Spacing.base, gap: Spacing.md }}
              renderItem={({ item }) => <OfferCard item={item} />}
            />
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* ─── M. STICKY FLOATING CART BAR ──────────────────────────────── */}
      {totalItems > 0 && (
        <TouchableOpacity onPress={() => router.push('/cart')} style={styles.cartBtn} activeOpacity={0.9}>
          <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.cartBtnInner} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
            <View style={styles.cartBtnBadge}>
              <Text style={styles.cartBtnBadgeText}>{totalItems}</Text>
            </View>
            <Text style={styles.cartBtnText}>View Cart & Checkout</Text>
            <Text style={styles.cartBtnPrice}>₹{grandTotal}</Text>
          </LinearGradient>
        </TouchableOpacity>
      )}

      {/* ─── N. LOCATION SELECTOR BOTTOM SHEET MODAL ─────────────────── */}
      <Modal visible={locationPickerVisible} transparent animationType="slide">
        <View style={styles.modalOverlayBottom}>
          <View style={[styles.bottomSheetCard, { backgroundColor: colors.card }]}>
            <View style={styles.sheetHeader}>
              <Text style={[styles.sheetTitle, { color: colors.text }]}>📍 Choose Delivery Location</Text>
              <TouchableOpacity onPress={() => setLocationPickerVisible(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            {/* GPS Auto-Detect Button */}
            <TouchableOpacity
              onPress={handleDetectGps}
              disabled={isDetectingGps}
              style={[styles.savedAddrItem, { borderColor: Colors.primary + '60', backgroundColor: Colors.primary + '0A' }]}
              activeOpacity={0.8}
              id="home-use-gps-btn"
            >
              {isDetectingGps ? (
                <ActivityIndicator size="small" color={Colors.primary} />
              ) : (
                <Ionicons name="locate" size={22} color={Colors.primary} />
              )}
              <View style={{ flex: 1 }}>
                <Text style={[styles.savedAddrType, { color: Colors.primary, fontFamily: FontFamily.bold }]}>
                  📍 Use Current Location (GPS Auto-Detect)
                </Text>
                <Text style={styles.savedAddrText} numberOfLines={1}>
                  {isDetectingGps ? 'Detecting real satellite coordinates...' : gpsAccuracy ? `High Accuracy GPS (±${gpsAccuracy}m)` : 'Auto-detect exact street & town via GPS'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={16} color={Colors.primary} />
            </TouchableOpacity>

            {/* Saved Addresses Section */}
            <View style={styles.sheetSection}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <Text style={styles.sheetSectionTitle}>🏠 Saved Addresses:</Text>
                <TouchableOpacity
                  onPress={() => {
                    setLocationPickerVisible(false);
                    router.push('/addresses');
                  }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
                >
                  <Ionicons name="add-circle-outline" size={16} color={Colors.primary} />
                  <Text style={{ fontFamily: FontFamily.semiBold, fontSize: FontSize.xs, color: Colors.primary }}>
                    + Manage
                  </Text>
                </TouchableOpacity>
              </View>
              {savedAddresses && savedAddresses.length > 0 ? (
                savedAddresses.map((addr, idx) => (
                  <TouchableOpacity
                    key={addr.addressId || addr.id || idx}
                    onPress={() => handleSelectSavedAddr(addr)}
                    style={[styles.savedAddrItem, { borderColor: colors.border }]}
                    activeOpacity={0.7}
                  >
                    <Ionicons name={addr.type === 'work' ? 'briefcase' : addr.type === 'home' ? 'home' : 'location'} size={18} color={Colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.savedAddrType, { color: colors.text }]}>{addr.label || addr.type || 'Saved Address'}</Text>
                      <Text style={styles.savedAddrText} numberOfLines={1}>
                        {addr.formattedAddress || addr.address || addr.streetAddress}
                      </Text>
                    </View>
                  </TouchableOpacity>
                ))
              ) : (
                <View style={{ paddingVertical: 10, alignItems: 'center' }}>
                  <Text style={{ fontSize: 12, color: Colors.textSecondary }}>No saved addresses yet</Text>
                </View>
              )}
            </View>

            {/* Select on Live Map Button */}
            <View style={styles.sheetSection}>
              <TouchableOpacity
                onPress={() => {
                  setLocationPickerVisible(false);
                  setShowMapPickerModal(true);
                }}
                style={[styles.savedAddrItem, { borderColor: '#10B98160', backgroundColor: '#10B9810A' }]}
                activeOpacity={0.8}
                id="home-select-on-map-btn"
              >
                <Ionicons name="map" size={22} color="#10B981" />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.savedAddrType, { color: '#10B981', fontFamily: FontFamily.bold }]}>
                    🗺️ Select Delivery Location on Map
                  </Text>
                  <Text style={styles.savedAddrText} numberOfLines={1}>
                    Search any place/address or drag pin on live map
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#10B981" />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── LIVE LOCATION MAP PICKER MODAL ───────────────────────────── */}
      <LocationMapPickerModal
        visible={showMapPickerModal}
        onClose={() => setShowMapPickerModal(false)}
        onSelectLocation={handleSelectMapLocation}
        title="Select Delivery Location"
        mode="address"
        initialCoords={selectedAddress?.latitude && selectedAddress?.longitude ? { latitude: selectedAddress.latitude, longitude: selectedAddress.longitude } : null}
        initialAddress={location}
      />

      {/* ─── O. POPUP AD MODAL ────────────────────────────────────────── */}
      <PopupAdModal screenName="home" serviceType="ALL" userId={user?.uid} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: Spacing.base,
    paddingBottom: Spacing.xs,
    zIndex: 10,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    gap: Spacing.sm,
  },
  locationBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  locationIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(21,128,61,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deliveryTo: {
    fontFamily: FontFamily.medium,
    fontSize: 10,
    color: Colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  locationText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  notifDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: Colors.error,
  },
  avatarBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#fff',
  },
  scrollContent: {
    paddingBottom: 40,
  },
  greetingSection: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.md,
    paddingBottom: Spacing.xs,
  },
  greetingTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xl,
    marginBottom: 2,
  },
  greetingSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },
  searchSection: {
    paddingHorizontal: Spacing.base,
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: BorderRadius.full,
    paddingHorizontal: Spacing.base,
    height: 48,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  searchPlaceholder: {
    flex: 1,
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },
  servicesContainer: {
    paddingHorizontal: Spacing.base,
    marginBottom: Spacing.base,
  },
  sectionHeading: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    marginBottom: Spacing.sm,
  },
  // ─── Clean 3-Column Services Grid (3x2) ──────────────────────────────
  servicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  serviceGridItem: {
    width: '31.8%',
  },
  serviceGridInner: {
    borderRadius: BorderRadius.lg,
    paddingVertical: 12,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    ...Shadow.sm,
    minHeight: 110,
    ...(Platform.OS === 'web' ? { backdropFilter: 'blur(8px)', WebkitBackdropFilter: 'blur(8px)' } : {}),
  },
  serviceIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 6,
  },
  serviceBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: Colors.primaryLight,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 6,
  },
  serviceBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 8,
    color: '#fff',
  },
  serviceTextCol: {
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 2,
  },
  serviceTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: Colors.text,
    textAlign: 'center',
    marginBottom: 2,
  },
  serviceSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 9,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 12,
  },
  activeOrderContainer: {
    paddingHorizontal: Spacing.base,
    marginBottom: Spacing.base,
  },
  activeOrderCard: {
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: Colors.primary + '30',
    ...Shadow.md,
  },
  activeOrderGradient: {
    padding: 14,
  },
  activeOrderTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  activeOrderIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activeOrderBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 2,
  },
  activeOrderBadge: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: Colors.primary,
    letterSpacing: 0.5,
  },
  activeOrderId: {
    fontFamily: FontFamily.regular,
    fontSize: 9,
    color: Colors.textSecondary,
  },
  activeOrderTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.text,
  },
  activeOrderDesc: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },
  trackBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: BorderRadius.full,
  },
  trackBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#fff',
  },
  bannerContainer: {
    paddingHorizontal: Spacing.base,
    marginBottom: Spacing.base,
    alignItems: 'center',
  },
  bannerSkeleton: {
    borderRadius: BorderRadius.lg,
    backgroundColor: '#F0FDF4',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  bannerSkeletonText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },
  bannerCard: {
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
    ...Shadow.sm,
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 8,
  },
  dot: {
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  quickActionsBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    marginBottom: Spacing.base,
  },
  quickActionItem: {
    alignItems: 'center',
    gap: 4,
  },
  quickActionIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(21,128,61,0.15)',
  },
  quickActionText: {
    fontFamily: FontFamily.medium,
    fontSize: 10,
    color: Colors.text,
  },
  sectionWrap: {
    marginBottom: Spacing.base,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    paddingHorizontal: Spacing.base,
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
  },
  sectionSub: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  viewAllText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.primary,
  },
  categoryCard: {
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: Colors.border,
    minWidth: 72,
  },
  categoryCardActive: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(21,128,61,0.08)',
  },
  categoryImageCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    backgroundColor: '#F8FAF8',
  },
  categoryCircleActive: {
    backgroundColor: 'rgba(21,128,61,0.15)',
  },
  categoryName: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: Colors.text,
    textAlign: 'center',
  },
  categoryNameActive: {
    color: Colors.primary,
    fontFamily: FontFamily.bold,
  },
  dishCard: {
    width: 160,
    borderRadius: BorderRadius.lg,
    backgroundColor: '#fff',
    ...Shadow.md,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
  },
  dishImage: {
    width: '100%',
    height: 110,
  },
  dishGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 110,
  },
  dishBestBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    backgroundColor: 'rgba(245,158,11,0.95)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  dishBestText: {
    fontFamily: FontFamily.bold,
    fontSize: 8,
    color: '#fff',
  },
  dishVegDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 14,
    height: 14,
    borderRadius: 2,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  dishVegInner: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dishInfo: {
    padding: 8,
    paddingBottom: 2,
  },
  dishName: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.text,
    marginBottom: 2,
  },
  dishPrice: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.primary,
  },
  dishAddContainer: {
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  dishAddBtn: {
    borderRadius: BorderRadius.sm,
    overflow: 'hidden',
    alignSelf: 'flex-start',
  },
  dishAddGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  dishAddText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#fff',
  },
  dishQtyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    borderWidth: 1.5,
    borderColor: Colors.primary,
    borderRadius: BorderRadius.sm,
  },
  dishQtyBtn: {
    padding: 3,
  },
  dishQtyText: {
    paddingHorizontal: 8,
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.primary,
  },
  restaurantCard: {
    width: 250,
    backgroundColor: '#fff',
    borderRadius: BorderRadius.lg,
    ...Shadow.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.05)',
  },
  restaurantImageContainer: {
    position: 'relative',
  },
  restaurantImage: {
    width: '100%',
    height: 140,
  },
  restaurantGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 50,
  },
  offerBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: Colors.success,
    borderRadius: BorderRadius.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  offerBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: '#fff',
  },
  statusChip: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  statusText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 9,
    color: '#fff',
  },
  restaurantInfo: {
    padding: Spacing.sm,
  },
  restaurantName: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: Colors.text,
    marginBottom: 2,
  },
  restaurantCuisine: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    marginBottom: 6,
  },
  restaurantMeta: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  metaText: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: Colors.textSecondary,
  },
  shopCard: {
    width: 200,
    height: 130,
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    backgroundColor: '#fff',
    ...Shadow.md,
    position: 'relative',
  },
  shopImage: {
    width: '100%',
    height: '100%',
  },
  shopGradient: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  shopBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(21,128,61,0.9)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  shopBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 8,
    color: '#fff',
  },
  shopInfo: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
  },
  shopName: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#fff',
  },
  shopCategory: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: 'rgba(255,255,255,0.85)',
  },
  groceryBannerWrap: {
    paddingHorizontal: Spacing.base,
    marginBottom: Spacing.base,
  },
  groceryBanner: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    flexDirection: 'row',
    alignItems: 'center',
    ...Shadow.md,
  },
  groceryTag: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginBottom: 4,
  },
  groceryTagText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: '#fff',
    letterSpacing: 0.5,
  },
  groceryTitle: {
    fontFamily: FontFamily.black,
    fontSize: FontSize.base,
    color: '#fff',
    marginBottom: 4,
  },
  grocerySubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: 'rgba(255,255,255,0.9)',
    marginBottom: 10,
    lineHeight: 16,
  },
  groceryBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#fff',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  groceryBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.primaryDark,
  },
  offerCard: {
    width: 170,
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    overflow: 'hidden',
    position: 'relative',
  },
  offerCircle: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.1)',
    top: -20,
    right: -20,
  },
  offerTitle: {
    fontFamily: FontFamily.black,
    fontSize: FontSize.lg,
    color: '#fff',
    marginBottom: 2,
  },
  offerDesc: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: 'rgba(255,255,255,0.85)',
    marginBottom: 10,
  },
  offerCodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  offerCode: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: '#fff',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
    borderStyle: 'dashed',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  copyBtn: {
    backgroundColor: 'rgba(255,255,255,0.25)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  copyBtnText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 10,
    color: '#fff',
  },
  cartBtn: {
    position: 'absolute',
    bottom: 12,
    left: 16,
    right: 16,
    ...Shadow.lg,
  },
  cartBtnInner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.base,
    height: 50,
  },
  cartBtnBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.3)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: Spacing.sm,
  },
  cartBtnBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#fff',
  },
  cartBtnText: {
    flex: 1,
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#fff',
  },
  cartBtnPrice: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#fff',
  },
  featuredBadgePill: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: '#FF6B00',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 4,
    zIndex: 10,
    elevation: 3,
  },
  featuredBadgePillText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
    textTransform: 'uppercase',
  },
  modalOverlayBottom: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  bottomSheetCard: {
    borderTopLeftRadius: BorderRadius.xxl,
    borderTopRightRadius: BorderRadius.xxl,
    padding: Spacing.lg,
    maxHeight: '80%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  sheetTitle: {
    fontSize: FontSize.lg,
    fontFamily: FontFamily.bold,
  },
  sheetSection: {
    marginTop: 14,
  },
  sheetSectionTitle: {
    fontSize: 12,
    fontFamily: FontFamily.bold,
    color: Colors.textSecondary,
    marginBottom: 8,
  },
  savedAddrItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderWidth: 1,
    borderRadius: BorderRadius.lg,
    marginBottom: 8,
  },
  savedAddrType: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.bold,
  },
  savedAddrText: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 2,
  },
  landmarkGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  landmarkGridBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
    borderRadius: BorderRadius.full,
  },
  landmarkGridText: {
    fontSize: 11,
    fontFamily: FontFamily.medium,
  },
});
