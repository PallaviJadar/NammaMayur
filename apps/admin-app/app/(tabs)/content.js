import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Modal, ActivityIndicator, FlatList, Dimensions, Alert, Image, Switch, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import { Toast } from '../../components/ui/Toast';
import { auth, db } from '@fooddelivery/shared/firebaseConfig';
import { collection, getDocs } from 'firebase/firestore';
import ImageUploader from '@fooddelivery/shared/components/ImageUploader';
import { getOptimizedImageUrl } from '@fooddelivery/shared/utils/imageOptimizer';
import {
  getPromotions, createPromotion, updatePromotion, togglePromotionStatus, deletePromotion, duplicatePromotion, archivePromotion,
  getCoupons, createCoupon, updateCoupon, toggleCouponStatus, deleteCoupon, duplicateCoupon, archiveCoupon,
  getPopupAds, createPopupAd, updatePopupAd, togglePopupAdStatus, deletePopupAd, archivePopupAd,
  getBanners, createBanner, updateBanner, toggleBannerStatus, deleteBanner, archiveBanner,
  getFeaturedItems, createFeaturedItem, updateFeaturedItem, toggleFeaturedItemStatus, deleteFeaturedItem, archiveFeaturedItem,
  getCampaigns, createCampaign, updateCampaign, toggleCampaignStatus, deleteCampaign,
  listenToAllPromotions, listenToAllCoupons, listenToAllBanners, listenToAllPopupAds, listenToAllFeaturedItems,
  PROMOTION_STATUS, DISCOUNT_TYPE, POPUP_FREQUENCY, resolveItemStatus
} from '@fooddelivery/shared/services/promotionService';
import {
  getFoodCategories, getClassifiedCategories,
  addFoodCategory, addClassifiedCategory,
  updateFoodCategory,
  toggleCategoryStatus, deleteCategory,
  listenToFoodCategories
} from '@fooddelivery/shared/services/categoryService';
import {
  createCampaign as createAdminCampaign,
  updateCampaign as updateAdminCampaign,
  activateCampaign as activateAdminCampaign,
  pauseCampaign as pauseAdminCampaign,
  archiveCampaign as archiveAdminCampaign,
  createBroadcast,
  updateBroadcast,
  sendBroadcast,
  cancelBroadcast,
  deleteBroadcast,
  listenToAdminBroadcasts,
  listenToAdminCampaigns,
  TARGET_AUDIENCE,
  BROADCAST_STATUS,
  BROADCAST_PRIORITY,
  CAMPAIGN_TYPE,
} from '@fooddelivery/shared/services/campaignService';

const { width } = Dimensions.get('window');

const MODULE_TABS = [
  { id: 'offers', label: 'Offers & Discounts', icon: 'flame-outline', badge: 'DEALS' },
  { id: 'coupons', label: 'Coupons & Promo', icon: 'ticket-outline', badge: 'PROMO' },
  { id: 'banners', label: 'Banners & Hero', icon: 'megaphone-outline', badge: 'HERO' },
  { id: 'popups', label: 'Popup Ads', icon: 'browsers-outline', badge: 'NEW' },
  { id: 'broadcasts', label: 'Broadcasts & Push', icon: 'paper-plane-outline', badge: 'PUSH' },
  { id: 'featured', label: 'Featured Items', icon: 'star-outline', badge: 'ITEMS' },
  { id: 'campaigns', label: 'Campaigns', icon: 'ribbon-outline', badge: 'HUBS' },
  { id: 'categories', label: 'Categories', icon: 'folder-outline', badge: 'CORE' },
];

const SERVICE_OPTIONS = [
  { id: 'ALL', label: '🌐 All Services', color: '#38BDF8' },
  { id: 'FOOD', label: '🍔 Food Delivery', color: Colors.primary },
  { id: 'GROCERY', label: '🛒 Grocery Hub', color: '#F59E0B' },
  { id: 'SHOP', label: '🏪 Local Shops', color: '#C084FC' },
  { id: 'MEAT_AND_EGGS', label: '🥩 Chicken & Mutton', color: '#EF4444' },
  { id: 'TAXI', label: '🚕 Taxi & Auto', color: '#38BDF8' },
  { id: 'PICKUP_DROP', label: '📦 Pickup & Drop', color: '#0284C7' },
];

const STATUS_OPTIONS = ['ALL', 'active', 'paused', 'scheduled', 'expired', 'disabled'];

export default function ContentManager() {
  const params = useLocalSearchParams();
  const initialTab = params?.tab || 'offers';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedService, setSelectedService] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');

  // Data lists
  const [promotions, setPromotions] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [banners, setBanners] = useState([]);
  const [popupAds, setPopupAds] = useState([]);
  const [featuredItems, setFeaturedItems] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [broadcasts, setBroadcasts] = useState([]);
  const [foodCategories, setFoodCategories] = useState([]);
  const [classifiedCategories, setClassifiedCategories] = useState([]);

  // Modals
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [previewModalVisible, setPreviewModalVisible] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [previewItem, setPreviewItem] = useState(null);

  // Form State
  const [formData, setFormData] = useState({});

  // Product Picker State (For Featured Items)
  const [availableProducts, setAvailableProducts] = useState([]);
  const [productPickerVisible, setProductPickerVisible] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [pickerLoading, setPickerLoading] = useState(false);

  const loadProductsForPicker = async () => {
    setPickerLoading(true);
    try {
      const snap = await getDocs(collection(db, 'products'));
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      setAvailableProducts(list);
    } catch (e) {
      console.warn('Error loading products for picker:', e);
    } finally {
      setPickerLoading(false);
    }
  };

  const handleSelectProduct = (dish) => {
    setFormData((prev) => ({
      ...prev,
      productId: dish.id,
      title: dish.name,
      name: dish.name,
      image: dish.image || dish.imageUrl || '',
      imageUrl: dish.image || dish.imageUrl || '',
      price: Number(dish.price) || 0,
      merchantId: dish.merchantId || dish.restaurantId || '',
      merchantName: dish.restaurantName || dish.merchantName || '',
      serviceType: 'FOOD',
      service: 'FOOD_ORDER',
      badge: prev.badge || 'Featured',
    }));
    setProductPickerVisible(false);
  };

  useEffect(() => {
    if (params?.tab && params.tab !== activeTab) {
      setActiveTab(params.tab);
    }
  }, [params?.tab]);

  useEffect(() => {
    let unsub = () => {};
    setLoading(true);

    if (activeTab === 'offers') {
      unsub = listenToAllPromotions((list) => {
        setPromotions(list);
        setLoading(false);
      });
    } else if (activeTab === 'coupons') {
      unsub = listenToAllCoupons((list) => {
        setCoupons(list);
        setLoading(false);
      });
    } else if (activeTab === 'banners') {
      unsub = listenToAllBanners((list) => {
        setBanners(list);
        setLoading(false);
      });
    } else if (activeTab === 'popups') {
      unsub = listenToAllPopupAds((list) => {
        setPopupAds(list);
        setLoading(false);
      });
    } else if (activeTab === 'featured') {
      unsub = listenToAllFeaturedItems((list) => {
        setFeaturedItems(list);
        setLoading(false);
      });
    } else if (activeTab === 'broadcasts') {
      unsub = listenToAdminBroadcasts((list) => {
        setBroadcasts(list);
        setLoading(false);
      });
    } else if (activeTab === 'campaigns') {
      unsub = listenToAdminCampaigns((list) => {
        setCampaigns(list);
        setLoading(false);
      });
    } else if (activeTab === 'categories') {
      const unsubCats = listenToFoodCategories((list) => {
        setFoodCategories(list);
        setLoading(false);
      });
      getClassifiedCategories().then((cCats) => setClassifiedCategories(cCats)).catch(() => {});
      unsub = unsubCats;
    } else {
      fetchModuleData();
    }
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [activeTab]);

  const fetchModuleData = async () => {
    setLoading(true);
    try {
      if (activeTab === 'offers') {
        const data = await getPromotions();
        setPromotions(data);
      } else if (activeTab === 'coupons') {
        const data = await getCoupons();
        setCoupons(data);
      } else if (activeTab === 'banners') {
        const data = await getBanners();
        setBanners(data);
      } else if (activeTab === 'popups') {
        const data = await getPopupAds();
        setPopupAds(data);
      } else if (activeTab === 'featured') {
        const data = await getFeaturedItems();
        setFeaturedItems(data);
      } else if (activeTab === 'categories') {
        const [fCats, cCats] = await Promise.all([
          getFoodCategories(),
          getClassifiedCategories(),
        ]);
        setFoodCategories(fCats);
        setClassifiedCategories(cCats);
      }
    } catch (error) {
      console.error('Error fetching marketing module data:', error);
      Toast.error('Failed to load marketing configurations');
    } finally {
      setLoading(false);
    }
  };

  const getAdminContext = () => {
    const user = auth?.currentUser;
    return {
      adminUid: user?.uid || 'admin_console',
      adminEmail: user?.email || 'admin@example.com',
    };
  };

  // Filtered lists
  const filteredList = useMemo(() => {
    let source = [];
    if (activeTab === 'offers') source = promotions;
    else if (activeTab === 'coupons') source = coupons;
    else if (activeTab === 'banners') source = banners;
    else if (activeTab === 'popups') source = popupAds;
    else if (activeTab === 'featured') source = featuredItems;
    else if (activeTab === 'campaigns') source = campaigns;
    else if (activeTab === 'broadcasts') source = broadcasts;

    return source.filter((item) => {
      // Search
      const textMatch =
        !searchQuery ||
        (item.title && item.title.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (item.body && item.body.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (item.code && item.code.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (item.name && item.name.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (item.subtitle && item.subtitle.toLowerCase().includes(searchQuery.toLowerCase()));

      // Service
      const itemSrv = item.serviceType || item.service || item.targetService || 'ALL';
      const serviceMatch =
        selectedService === 'ALL' ||
        itemSrv === selectedService ||
        itemSrv === 'ALL' ||
        (selectedService === 'MEAT_AND_EGGS' && (itemSrv === 'MEAT' || itemSrv === 'MEAT_AND_EGGS'));

      // Status
      const currentStatus = resolveItemStatus(item);
      const statusMatch = selectedStatus === 'ALL' || currentStatus === selectedStatus;

      return textMatch && serviceMatch && statusMatch;
    });
  }, [activeTab, promotions, coupons, banners, popupAds, featuredItems, campaigns, broadcasts, searchQuery, selectedService, selectedStatus]);

  // Open Create Modal
  const handleOpenCreate = () => {
    setEditingItem(null);
    if (activeTab === 'offers') {
      setFormData({
        title: '',
        subtitle: '',
        discountType: DISCOUNT_TYPE.PERCENTAGE,
        discountValue: 20,
        maxDiscount: 100,
        minOrderValue: 249,
        serviceType: 'ALL',
        merchantId: '',
        status: PROMOTION_STATUS.ACTIVE,
        priority: 10,
        allowStacking: false,
        startDate: '',
        endDate: '',
        imageUrl: '',
      });
    } else if (activeTab === 'coupons') {
      setFormData({
        code: '',
        title: '',
        description: '',
        discountType: DISCOUNT_TYPE.FLAT,
        discountValue: 50,
        maxDiscount: 50,
        minOrderValue: 199,
        totalUsageLimit: 1000,
        perUserLimit: 1,
        isFirstOrderOnly: false,
        serviceType: 'ALL',
        status: PROMOTION_STATUS.ACTIVE,
        startDate: '',
        endDate: '',
      });
    } else if (activeTab === 'banners') {
      setFormData({
        title: '',
        subtitle: '',
        imageUrl: '',
        targetRoute: '/food',
        serviceType: 'ALL',
        priority: 10,
        status: PROMOTION_STATUS.ACTIVE,
        startDate: '',
        endDate: '',
      });
    } else if (activeTab === 'popups') {
      setFormData({
        title: 'Special Celebration Offer! 🎉',
        subtitle: 'Save up to ₹150 on your orders',
        description: 'Use code CELEBRATE at checkout to claim your limited-time discount.',
        imageUrl: '',
        ctaText: 'Claim Offer Now',
        ctaAction: '/cart',
        targetScreen: 'home',
        serviceType: 'ALL',
        frequency: POPUP_FREQUENCY.ONCE_PER_SESSION,
        cooldownHours: 2,
        maxDisplaysPerUser: 3,
        priority: 10,
        status: PROMOTION_STATUS.ACTIVE,
      });
    } else if (activeTab === 'featured') {
      setFormData({
        title: '',
        badge: 'Featured',
        productId: '',
        merchantId: '',
        serviceType: 'FOOD',
        priority: 10,
        status: PROMOTION_STATUS.ACTIVE,
      });
    } else if (activeTab === 'campaigns') {
      setFormData({
        name: '',
        description: '',
        bannerImage: '',
        status: PROMOTION_STATUS.ACTIVE,
        priority: 10,
      });
    } else if (activeTab === 'categories') {
      setFormData({
        name: '',
        description: '',
        image: '',
        emoji: '🍔',
        displayOrder: 0,
        categoryType: 'FOOD',
        isActive: true,
      });
    }
    setEditModalVisible(true);
  };

  // Open Edit Modal
  const handleOpenEdit = (item) => {
    setEditingItem(item);
    const cleanItem = { ...item };
    setFormData({
      ...cleanItem,
      discountValue: (item.discountValue !== undefined && item.discountValue !== null && item.discountValue !== '') ? Number(item.discountValue) : ((item.discount !== undefined && item.discount !== null && item.discount !== '') ? Number(item.discount) : 0),
      maxDiscount: (item.maxDiscount !== undefined && item.maxDiscount !== null && item.maxDiscount !== '') ? Number(item.maxDiscount) : null,
      minOrderValue: (item.minOrderValue !== undefined && item.minOrderValue !== null && item.minOrderValue !== '') ? Number(item.minOrderValue) : ((item.minOrder !== undefined && item.minOrder !== null && item.minOrder !== '') ? Number(item.minOrder) : 0),
      priority: (item.priority !== undefined && item.priority !== null && item.priority !== '') ? Number(item.priority) : 10,
      totalUsageLimit: (item.totalUsageLimit !== undefined && item.totalUsageLimit !== null && item.totalUsageLimit !== '') ? Number(item.totalUsageLimit) : ((item.usageLimit !== undefined && item.usageLimit !== null && item.usageLimit !== '') ? Number(item.usageLimit) : null),
      perUserLimit: (item.perUserLimit !== undefined && item.perUserLimit !== null && item.perUserLimit !== '') ? Number(item.perUserLimit) : ((item.perUserUsageLimit !== undefined && item.perUserUsageLimit !== null && item.perUserUsageLimit !== '') ? Number(item.perUserUsageLimit) : 1),
    });
    setEditModalVisible(true);
  };

  // Save Item (Create or Update)
  const handleSaveItem = async () => {
    if (!formData.title && !formData.code && !formData.name) {
      Toast.error('Title, Code or Name is required');
      return;
    }

    // Duplicate check for new coupons
    if (!editingItem && activeTab === 'coupons') {
      const inputCode = (formData.code || '').trim().toUpperCase();
      const existing = coupons.find(
        (c) => c.code && c.code.toUpperCase() === inputCode && c.status !== PROMOTION_STATUS.ARCHIVED
      );
      if (existing) {
        Toast.error(`Coupon code "${inputCode}" is already in use.`);
        return;
      }
    }

    setSaving(true);
    const adminCtx = getAdminContext();

    const normalizedService = (formData.serviceType === 'MEAT' || formData.serviceType === 'MEAT_AND_EGGS' || formData.service === 'MEAT_AND_EGGS' || formData.targetService === 'MEAT' || formData.targetService === 'MEAT_AND_EGGS')
      ? 'MEAT_AND_EGGS'
      : (formData.serviceType || formData.service || formData.targetService || 'ALL');

    const rawPayload = {
      ...formData,
      service: normalizedService,
      serviceType: normalizedService,
      targetService: normalizedService,
    };

    const payload = {};
    for (const [k, v] of Object.entries(rawPayload)) {
      if (v !== undefined) {
        payload[k] = v;
      }
    }

    try {
      if (editingItem) {
        if (activeTab === 'offers') {
          await updatePromotion(editingItem.id, payload, adminCtx);
        } else if (activeTab === 'coupons') {
          await updateCoupon(editingItem.id, { ...payload, code: (formData.code || '').trim().toUpperCase() }, adminCtx);
        } else if (activeTab === 'banners') {
          await updateBanner(editingItem.id, payload, adminCtx);
        } else if (activeTab === 'popups') {
          await updatePopupAd(editingItem.id, payload, adminCtx);
        } else if (activeTab === 'featured') {
          await updateFeaturedItem(editingItem.id, payload, adminCtx);
        } else if (activeTab === 'campaigns') {
          await updateAdminCampaign(editingItem.id, payload, adminCtx);
        } else if (activeTab === 'broadcasts') {
          await updateBroadcast(editingItem.id, payload, adminCtx);
        } else if (activeTab === 'categories') {
          await updateFoodCategory(editingItem.id, payload);
        }
        Toast.success('Configuration updated successfully!');
      } else {
        if (activeTab === 'offers') {
          await createPromotion(payload, adminCtx);
        } else if (activeTab === 'coupons') {
          await createCoupon({ ...payload, code: (formData.code || '').trim().toUpperCase() }, adminCtx);
        } else if (activeTab === 'banners') {
          await createBanner(payload, adminCtx);
        } else if (activeTab === 'popups') {
          await createPopupAd(payload, adminCtx);
        } else if (activeTab === 'featured') {
          await createFeaturedItem(payload, adminCtx);
        } else if (activeTab === 'campaigns') {
          await createAdminCampaign(payload, adminCtx);
        } else if (activeTab === 'broadcasts') {
          await createBroadcast(payload, adminCtx);
        } else if (activeTab === 'categories') {
          if (formData.categoryType === 'CLASSIFIED') {
            await addClassifiedCategory(payload);
          } else {
            await addFoodCategory(payload);
          }
        }
        Toast.success('Created new marketing configuration!');
      }

      setEditModalVisible(false);
      fetchModuleData();
    } catch (err) {
      console.error('Error saving item:', err);
      Toast.error(err?.message || 'Failed to save configuration');
    } finally {
      setSaving(false);
    }
  };

  const handleSendBroadcastNow = async (item) => {
    try {
      setLoading(true);
      const adminCtx = getAdminContext();
      const result = await sendBroadcast(item.id, adminCtx);
      Toast.success(`Broadcast sent to ${result.successfulDeliveries} recipients!`);
    } catch (err) {
      Toast.error(err?.message || 'Failed to send broadcast');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelBroadcastNow = async (item) => {
    try {
      setLoading(true);
      const adminCtx = getAdminContext();
      await cancelBroadcast(item.id, adminCtx);
      Toast.success('Scheduled broadcast cancelled');
    } catch (err) {
      Toast.error(err?.message || 'Failed to cancel broadcast');
    } finally {
      setLoading(false);
    }
  };

  // Toggle Status
  const handleToggleStatus = async (item) => {
    const adminCtx = getAdminContext();
    const currentStatus = resolveItemStatus(item);
    const nextStatus = currentStatus === PROMOTION_STATUS.ACTIVE ? PROMOTION_STATUS.PAUSED : PROMOTION_STATUS.ACTIVE;

    try {
      if (activeTab === 'offers') {
        await togglePromotionStatus(item.id, nextStatus, adminCtx);
      } else if (activeTab === 'coupons') {
        await toggleCouponStatus(item.id, nextStatus, adminCtx);
      } else if (activeTab === 'banners') {
        await toggleBannerStatus(item.id, nextStatus === PROMOTION_STATUS.ACTIVE, adminCtx);
      } else if (activeTab === 'popups') {
        await togglePopupAdStatus(item.id, nextStatus, adminCtx);
      } else if (activeTab === 'featured') {
        await toggleFeaturedItemStatus(item.id, nextStatus, adminCtx);
      } else if (activeTab === 'campaigns') {
        await toggleCampaignStatus(item.id, nextStatus, adminCtx);
      }
      Toast.success(`Status set to ${nextStatus.toUpperCase()}`);
      fetchModuleData();
    } catch (err) {
      Toast.error('Failed to toggle status');
    }
  };

  // Duplicate Item
  const handleDuplicate = async (item) => {
    const adminCtx = getAdminContext();
    try {
      setLoading(true);
      if (activeTab === 'offers') {
        await duplicatePromotion(item.id, adminCtx);
      } else if (activeTab === 'coupons') {
        await duplicateCoupon(item.id, adminCtx);
      }
      fetchModuleData();
      Toast.success('Item duplicated as a draft!');
    } catch (err) {
      Toast.error('Failed to duplicate item');
    } finally {
      setLoading(false);
    }
  };

  // Archive Item
  const handleArchive = async (item) => {
    const adminCtx = getAdminContext();
    try {
      setLoading(true);
      if (activeTab === 'offers') await archivePromotion(item.id, adminCtx);
      else if (activeTab === 'coupons') await archiveCoupon(item.id, adminCtx);
      else if (activeTab === 'banners') await archiveBanner(item.id, adminCtx);
      else if (activeTab === 'popups') await archivePopupAd(item.id, adminCtx);
      else if (activeTab === 'featured') await archiveFeaturedItem(item.id, adminCtx);
      fetchModuleData();
      Toast.success('Item archived successfully');
    } catch (err) {
      Toast.error('Failed to archive item');
    } finally {
      setLoading(false);
    }
  };

  // Delete Item
  const handleDelete = (item) => {
    const doDelete = async () => {
      const adminCtx = getAdminContext();
      try {
        setLoading(true);
        if (activeTab === 'offers') await deletePromotion(item.id, adminCtx);
        else if (activeTab === 'coupons') await deleteCoupon(item.id, adminCtx);
        else if (activeTab === 'banners') await deleteBanner(item.id, adminCtx);
        else if (activeTab === 'popups') await deletePopupAd(item.id, adminCtx);
        else if (activeTab === 'featured') await deleteFeaturedItem(item.id, adminCtx);
        else if (activeTab === 'campaigns') await deleteCampaign(item.id, adminCtx);
        else if (activeTab === 'broadcasts') await deleteBroadcast(item.id, adminCtx);
        fetchModuleData();
        Toast.success('Deleted item permanently');
      } catch (err) {
        Toast.error('Failed to delete item');
      } finally {
        setLoading(false);
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm(`Are you sure you want to delete "${item.title || item.code || item.name}"?`)) {
        doDelete();
      }
    } else {
      Alert.alert('Confirm Deletion', `Delete "${item.title || item.code || item.name}"?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  const handlePreview = (item) => {
    setPreviewItem(item);
    setPreviewModalVisible(true);
  };

  const renderStatusBadge = (item) => {
    const st = resolveItemStatus(item);
    let bg = 'rgba(16, 185, 129, 0.15)';
    let color = '#10B981';
    let text = 'ACTIVE';

    if (st === PROMOTION_STATUS.PAUSED) {
      bg = 'rgba(245, 158, 11, 0.15)';
      color = '#F59E0B';
      text = 'PAUSED';
    } else if (st === PROMOTION_STATUS.SCHEDULED) {
      bg = 'rgba(56, 189, 248, 0.15)';
      color = '#38BDF8';
      text = 'SCHEDULED';
    } else if (st === PROMOTION_STATUS.EXPIRED) {
      bg = 'rgba(100, 116, 139, 0.15)';
      color = '#94A3B8';
      text = 'EXPIRED';
    } else if (st === PROMOTION_STATUS.DISABLED) {
      bg = 'rgba(239, 68, 68, 0.15)';
      color = '#EF4444';
      text = 'DISABLED';
    }

    return (
      <View style={[styles.statusBadge, { backgroundColor: bg, borderColor: color + '40' }]}>
        <View style={[styles.statusDot, { backgroundColor: color }]} />
        <Text style={[styles.statusText, { color }]}>{text}</Text>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* ─── 1. SAFE HEADER BAR ────────────────────────────────────── */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={styles.headerTitle}>🎯 Marketing & Promotions Hub</Text>
            <View style={styles.liveIndicator}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          </View>
          <Text style={styles.headerSub}>Offers, Coupons, Banners, Popup Ads & Campaigns</Text>
        </View>

        <TouchableOpacity style={styles.createMainBtn} onPress={handleOpenCreate} activeOpacity={0.8} id="admin-create-marketing-item-btn">
          <Ionicons name="add" size={16} color="#fff" />
          <Text style={styles.createMainBtnText}>+ New</Text>
        </TouchableOpacity>
      </View>

      {/* ─── 2. HORIZONTAL MODULE TABS ───────────────────────────────── */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.tabScroll} contentContainerStyle={styles.tabScrollContent}>
        {MODULE_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={[styles.moduleTab, isActive && styles.moduleTabActive]}
              onPress={() => setActiveTab(tab.id)}
              activeOpacity={0.8}
              id={`admin-marketing-tab-${tab.id}`}
            >
              <Ionicons name={tab.icon} size={15} color={isActive ? Colors.primary : 'rgba(255,255,255,0.6)'} />
              <Text style={[styles.moduleTabText, isActive && styles.moduleTabTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* ─── 3. SEARCH & SERVICE FILTER BAR ──────────────────────────── */}
      {activeTab !== 'categories' && (
        <View style={styles.filterSection}>
          <View style={styles.searchBox}>
            <Ionicons name="search-outline" size={16} color="rgba(255,255,255,0.4)" style={{ marginRight: 6 }} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by title, code, keyword..."
              placeholderTextColor="rgba(255,255,255,0.4)"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.5)" />
              </TouchableOpacity>
            )}
          </View>

          {/* Quick Service Filters */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterPills}>
            {SERVICE_OPTIONS.map((srv) => (
              <TouchableOpacity
                key={srv.id}
                style={[styles.pill, selectedService === srv.id && styles.pillActive]}
                onPress={() => setSelectedService(srv.id)}
              >
                <Text style={[styles.pillText, selectedService === srv.id && styles.pillTextActive]}>{srv.label}</Text>
              </TouchableOpacity>
            ))}

            <View style={{ width: 1, backgroundColor: 'rgba(255,255,255,0.1)', height: 20, marginHorizontal: 4 }} />

            {STATUS_OPTIONS.map((st) => (
              <TouchableOpacity
                key={st}
                style={[styles.pill, selectedStatus === st && styles.pillActive]}
                onPress={() => setSelectedStatus(st)}
              >
                <Text style={[styles.pillText, selectedStatus === st && styles.pillTextActive]}>{st.toUpperCase()}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      )}

      {/* ─── 4. MAIN LIST CONTAINER ──────────────────────────────────── */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading Marketing Configurations...</Text>
        </View>
      ) : activeTab === 'categories' ? (
        <ScrollView style={styles.categoriesContent}>
          <Text style={styles.sectionHeader}>🍔 Food Delivery Categories ({foodCategories.length})</Text>
          <View style={styles.catGrid}>
            {foodCategories.map((c) => (
              <View key={c.id} style={styles.catCard}>
                <Text style={styles.catEmoji}>{c.emoji || '🍔'}</Text>
                <Text style={styles.catName}>{c.name}</Text>
              </View>
            ))}
          </View>
          <Text style={[styles.sectionHeader, { marginTop: 24 }]}>📦 Classified Categories ({classifiedCategories.length})</Text>
          <View style={styles.catGrid}>
            {classifiedCategories.map((c) => (
              <View key={c.id} style={styles.catCard}>
                <Text style={styles.catEmoji}>{c.icon || '📦'}</Text>
                <Text style={styles.catName}>{c.name}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      ) : filteredList.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="pricetags-outline" size={44} color="rgba(255,255,255,0.2)" />
          <Text style={styles.emptyTitle}>No configurations found</Text>
          <Text style={styles.emptySubtitle}>Try adjusting your filter or create a new marketing item</Text>
          <TouchableOpacity style={styles.createBtn} onPress={handleOpenCreate}>
            <Text style={styles.createBtnText}>+ Create {activeTab.toUpperCase()}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredList}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContainer}
          renderItem={({ item }) => {
            const currentStatus = resolveItemStatus(item);
            const isActive = currentStatus === PROMOTION_STATUS.ACTIVE;
            const itemImg = item.imageUrl || item.image || item.bannerImage;
            const srvColor = item.serviceType === 'MEAT_AND_EGGS' ? '#EF4444' : item.serviceType === 'GROCERY' ? '#F59E0B' : Colors.primary;

            return (
              <View style={styles.card}>
                {/* Top Row: Service Pill & Status Badge */}
                <View style={styles.cardTopRow}>
                  <View style={styles.cardBadges}>
                    <View style={[styles.servicePill, { backgroundColor: srvColor + '20', borderColor: srvColor + '40' }]}>
                      <Text style={[styles.servicePillText, { color: srvColor }]}>
                        {item.serviceType === 'MEAT_AND_EGGS' ? '🥩 CHICKEN & MUTTON' : item.serviceType || 'ALL SERVICES'}
                      </Text>
                    </View>
                    {item.discountType && (
                      <View style={styles.typePill}>
                        <Text style={styles.typePillText}>{item.discountType.toUpperCase()}</Text>
                      </View>
                    )}
                    {item.badge && (
                      <View style={[styles.typePill, { backgroundColor: 'rgba(245,158,11,0.2)' }]}>
                        <Text style={[styles.typePillText, { color: '#F59E0B' }]}>{item.badge}</Text>
                      </View>
                    )}
                  </View>
                  {renderStatusBadge(item)}
                </View>

                {/* Main Details Body */}
                <View style={styles.cardBody}>
                  {itemImg ? (
                    <Image source={{ uri: getOptimizedImageUrl(itemImg, { width: 140, quality: 70 }) }} style={styles.itemImageThumb} resizeMode="cover" />
                  ) : null}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.itemTitle}>{item.title || item.name || item.code}</Text>
                    {item.code && (
                      <View style={styles.codeContainer}>
                        <Text style={styles.codeLabel}>COUPON:</Text>
                        <Text style={styles.codeText}>{item.code}</Text>
                      </View>
                    )}
                    {item.subtitle ? <Text style={styles.itemSubtitle}>{item.subtitle}</Text> : null}
                    {item.description ? <Text style={styles.itemDesc} numberOfLines={2}>{item.description}</Text> : null}

                    {/* Numeric Statistics */}
                    <View style={styles.statsRow}>
                      {activeTab === 'popups' ? (
                        <>
                          <Text style={styles.statPill}>
                            {item.frequency === 'every_visit' || item.frequency === 'every_refresh' ? '🔄 Every Refresh' : item.frequency === 'once_per_user' ? '👤 Once Per User' : item.frequency === 'once_per_session' ? '🕒 Per Session' : '📅 Once Per Day'}
                          </Text>
                          <Text style={styles.statPill}>⏱️ {item.delaySeconds || item.triggerDelaySeconds || 0}s delay</Text>
                          <Text style={styles.statPill}>⭐ Priority: {item.priority || 10}</Text>
                          <Text style={styles.statPill}>📱 Screen: {item.targetScreen || 'home'}</Text>
                          {item.ctaAction ? <Text style={styles.statPill}>🔗 {item.ctaAction}</Text> : null}
                          <Text style={styles.statPill}>👁️ Views: {item.impressionsCount || item.impressions || 0}</Text>
                          <Text style={styles.statPill}>👆 Clicks: {item.clicksCount || item.clicks || 0}</Text>
                        </>
                      ) : activeTab === 'broadcasts' ? (
                        <>
                          <Text style={styles.statPill}>Audience: {item.targetAudience || 'ALL'}</Text>
                          <Text style={styles.statPill}>Delivered: {item.successfulDeliveries || 0}</Text>
                          {item.deepLink ? <Text style={styles.statPill}>🔗 {item.deepLink}</Text> : null}
                        </>
                      ) : (
                        <>
                          {item.discountValue !== undefined && (
                            <Text style={styles.statPill}>
                              Discount: {item.discountType === 'percentage' ? `${item.discountValue}%` : `₹${item.discountValue}`}
                            </Text>
                          )}
                          {item.minOrderValue ? (
                            <Text style={styles.statPill}>Min: ₹{item.minOrderValue}</Text>
                          ) : null}
                          {item.maxDiscount ? (
                            <Text style={styles.statPill}>Max Cap: ₹{item.maxDiscount}</Text>
                          ) : null}
                          <Text style={styles.statPill}>Used: {item.usageCount || 0}</Text>
                        </>
                      )}
                    </View>
                  </View>
                </View>

                {/* Bottom Actions Row */}
                <View style={styles.cardActions}>
                  {activeTab === 'broadcasts' ? (
                    <>
                      {item.status !== 'SENT' && (
                        <TouchableOpacity
                          style={[styles.actionBtn, { backgroundColor: Colors.primary }]}
                          onPress={() => handleSendBroadcastNow(item)}
                        >
                          <Ionicons name="paper-plane" size={13} color="#fff" />
                          <Text style={styles.actionBtnText}>Send Now</Text>
                        </TouchableOpacity>
                      )}
                      {item.status === 'SCHEDULED' && (
                        <TouchableOpacity
                          style={[styles.actionBtn, { backgroundColor: '#EF4444' }]}
                          onPress={() => handleCancelBroadcastNow(item)}
                        >
                          <Ionicons name="close" size={13} color="#fff" />
                          <Text style={styles.actionBtnText}>Cancel</Text>
                        </TouchableOpacity>
                      )}
                    </>
                  ) : (
                    <TouchableOpacity
                      style={[styles.actionBtn, isActive ? styles.pauseBtn : styles.activateBtn]}
                      onPress={() => handleToggleStatus(item)}
                    >
                      <Ionicons name={isActive ? 'pause-outline' : 'play-outline'} size={13} color="#fff" />
                      <Text style={styles.actionBtnText}>{isActive ? 'Pause' : 'Activate'}</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity style={styles.actionIconBtn} onPress={() => handlePreview(item)}>
                    <Ionicons name="eye-outline" size={14} color="rgba(255,255,255,0.7)" />
                    <Text style={styles.iconBtnLabel}>Preview</Text>
                  </TouchableOpacity>

                  {(activeTab === 'offers' || activeTab === 'coupons') && (
                    <TouchableOpacity style={styles.actionIconBtn} onPress={() => handleDuplicate(item)}>
                      <Ionicons name="copy-outline" size={14} color="rgba(255,255,255,0.7)" />
                      <Text style={styles.iconBtnLabel}>Duplicate</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity style={styles.actionIconBtn} onPress={() => handleOpenEdit(item)}>
                    <Ionicons name="pencil-outline" size={14} color="rgba(255,255,255,0.7)" />
                    <Text style={styles.iconBtnLabel}>Edit</Text>
                  </TouchableOpacity>

                  {activeTab !== 'broadcasts' && (
                    <TouchableOpacity style={styles.actionIconBtn} onPress={() => handleArchive(item)}>
                      <Ionicons name="archive-outline" size={14} color="rgba(255,255,255,0.5)" />
                      <Text style={styles.iconBtnLabel}>Archive</Text>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity style={[styles.actionIconBtn, { marginLeft: 'auto' }]} onPress={() => handleDelete(item)}>
                    <Ionicons name="trash-outline" size={14} color="#EF4444" />
                    <Text style={[styles.iconBtnLabel, { color: '#EF4444' }]}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* ─── 5. CREATE / EDIT MODAL ──────────────────────────────────── */}
      <Modal visible={editModalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingItem ? 'Edit ' : 'Create New '}
                {MODULE_TABS.find((t) => t.id === activeTab)?.label}
              </Text>
              <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                <Ionicons name="close-circle" size={24} color="#fff" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              {/* Product Picker Trigger for Featured items */}
              {activeTab === 'featured' && (
                <TouchableOpacity
                  style={styles.pickerTriggerBtn}
                  onPress={() => {
                    loadProductsForPicker();
                    setProductPickerVisible(true);
                  }}
                >
                  <Ionicons name="search" size={16} color={Colors.primary} />
                  <Text style={styles.pickerTriggerText}>
                    {formData.title ? `Selected: ${formData.title}` : '🔍 Choose Product from Catalog'}
                  </Text>
                </TouchableOpacity>
              )}

              {/* Title / Name */}
              {activeTab !== 'coupons' && (
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>{activeTab === 'campaigns' ? 'Campaign Name *' : 'Title *'}</Text>
                  <TextInput
                    style={styles.formInput}
                    placeholder="e.g. Festival 50% Off Feast"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    value={formData.title || formData.name || ''}
                    onChangeText={(val) => setFormData((prev) => ({ ...prev, title: val, name: val }))}
                  />
                </View>
              )}

              {/* Coupon Code */}
              {activeTab === 'coupons' && (
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>Coupon Code *</Text>
                  <TextInput
                    style={[styles.formInput, { letterSpacing: 1, fontWeight: 'bold', color: Colors.primary }]}
                    placeholder="e.g. NAMMA50"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    autoCapitalize="characters"
                    value={formData.code || ''}
                    onChangeText={(val) => setFormData((prev) => ({ ...prev, code: val.toUpperCase() }))}
                  />
                </View>
              )}

              {/* Subtitle / Description */}
              {/* Subtitle / Description / Body */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>
                  {activeTab === 'broadcasts' ? 'Notification Message / Body *' : 'Subtitle / Short Description'}
                </Text>
                <TextInput
                  style={[styles.formInput, activeTab === 'broadcasts' && { minHeight: 60, textAlignVertical: 'top' }]}
                  placeholder={activeTab === 'broadcasts' ? 'e.g. Get 20% off on all local restaurants today only!' : 'e.g. Valid on all orders above ₹249'}
                  placeholderTextColor="rgba(255,255,255,0.4)"
                  multiline={activeTab === 'broadcasts'}
                  value={formData.body || formData.subtitle || formData.description || ''}
                  onChangeText={(val) => setFormData((prev) => ({ ...prev, body: val, subtitle: val, description: val, message: val }))}
                />
              </View>

              {/* Broadcast Target Audience & Priority */}
              {activeTab === 'broadcasts' && (
                <>
                  <View style={styles.formGroup}>
                    <Text style={styles.formLabel}>Target Audience</Text>
                    <View style={styles.toggleRow}>
                      {[
                        { id: TARGET_AUDIENCE.ALL_CUSTOMERS, label: '👥 All Customers' },
                        { id: TARGET_AUDIENCE.ALL_RIDERS, label: '🛵 All Riders' },
                        { id: TARGET_AUDIENCE.NEW_CUSTOMERS, label: '✨ New Users' },
                      ].map((aud) => (
                        <TouchableOpacity
                          key={aud.id}
                          style={[styles.typeBtn, (formData.targetAudience || TARGET_AUDIENCE.ALL_CUSTOMERS) === aud.id && styles.typeBtnActive]}
                          onPress={() => setFormData((prev) => ({ ...prev, targetAudience: aud.id }))}
                        >
                          <Text style={[styles.typeBtnText, (formData.targetAudience || TARGET_AUDIENCE.ALL_CUSTOMERS) === aud.id && styles.typeBtnTextActive]}>
                            {aud.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  <View style={styles.rowTwo}>
                    <View style={[styles.formGroup, { flex: 1 }]}>
                      <Text style={styles.formLabel}>Priority</Text>
                      <View style={styles.toggleRow}>
                        <TouchableOpacity
                          style={[styles.typeBtn, (formData.priority || BROADCAST_PRIORITY.NORMAL) === BROADCAST_PRIORITY.NORMAL && styles.typeBtnActive]}
                          onPress={() => setFormData((prev) => ({ ...prev, priority: BROADCAST_PRIORITY.NORMAL }))}
                        >
                          <Text style={[styles.typeBtnText, (formData.priority || BROADCAST_PRIORITY.NORMAL) === BROADCAST_PRIORITY.NORMAL && styles.typeBtnTextActive]}>Normal</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.typeBtn, formData.priority === BROADCAST_PRIORITY.CRITICAL && styles.typeBtnActive]}
                          onPress={() => setFormData((prev) => ({ ...prev, priority: BROADCAST_PRIORITY.CRITICAL }))}
                        >
                          <Text style={[styles.typeBtnText, formData.priority === BROADCAST_PRIORITY.CRITICAL && styles.typeBtnTextActive]}>🚨 Critical</Text>
                        </TouchableOpacity>
                      </View>
                    </View>

                    <View style={[styles.formGroup, { flex: 1 }]}>
                      <Text style={styles.formLabel}>Deep Link Target</Text>
                      <TextInput
                        style={styles.formInput}
                        placeholder="e.g. /(tabs)/offers"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                        value={formData.deepLink || ''}
                        onChangeText={(val) => setFormData((prev) => ({ ...prev, deepLink: val, route: val }))}
                      />
                    </View>
                  </View>
                </>
              )}

              {/* Service Target Selector */}
              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Target Service</Text>
                <View style={styles.servicePicker}>
                  {SERVICE_OPTIONS.map((srv) => {
                    const isSelected = (formData.serviceType || 'ALL') === srv.id;
                    return (
                      <TouchableOpacity
                        key={srv.id}
                        style={[styles.pickerPill, isSelected && styles.pickerPillActive]}
                        onPress={() => setFormData((prev) => ({ ...prev, serviceType: srv.id, targetService: srv.id }))}
                      >
                        <Text style={[styles.pickerPillText, isSelected && styles.pickerPillTextActive]}>
                          {srv.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              {/* Universal Image Upload */}
              {(activeTab === 'banners' || activeTab === 'popups' || activeTab === 'offers' || activeTab === 'campaigns' || activeTab === 'broadcasts') && (
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>Banner / Notification Image</Text>
                  <ImageUploader
                    value={formData.imageUrl || formData.bannerImage || formData.image || ''}
                    onChangeImage={(url) => setFormData((prev) => ({
                      ...prev,
                      imageUrl: url,
                      image: url,
                      bannerImage: url,
                    }))}
                    folder={activeTab === 'banners' ? 'banners' : activeTab === 'popups' ? 'popupAds' : activeTab === 'broadcasts' ? 'broadcasts' : activeTab === 'campaigns' ? 'campaigns' : 'offers'}
                    presetKey={activeTab === 'banners' ? 'BANNER' : activeTab === 'popups' ? 'POPUP_AD' : 'PRODUCT'}
                    label=""
                    hint="Click to upload optimized image asset"
                  />
                </View>
              )}

              {/* Discounts & Caps */}
              {(activeTab === 'offers' || activeTab === 'coupons') && (
                <View style={styles.rowTwo}>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.formLabel}>Discount Type</Text>
                    <View style={styles.toggleRow}>
                      <TouchableOpacity
                        style={[styles.typeBtn, formData.discountType === DISCOUNT_TYPE.PERCENTAGE && styles.typeBtnActive]}
                        onPress={() => setFormData((prev) => ({ ...prev, discountType: DISCOUNT_TYPE.PERCENTAGE }))}
                      >
                        <Text style={[styles.typeBtnText, formData.discountType === DISCOUNT_TYPE.PERCENTAGE && styles.typeBtnTextActive]}>% Off</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.typeBtn, formData.discountType === DISCOUNT_TYPE.FLAT && styles.typeBtnActive]}
                        onPress={() => setFormData((prev) => ({ ...prev, discountType: DISCOUNT_TYPE.FLAT }))}
                      >
                        <Text style={[styles.typeBtnText, formData.discountType === DISCOUNT_TYPE.FLAT && styles.typeBtnTextActive]}>Flat ₹</Text>
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.formLabel}>Value *</Text>
                    <TextInput
                      style={styles.formInput}
                      keyboardType="numeric"
                      placeholder="e.g. 20"
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      value={formData.discountValue ? String(formData.discountValue) : ''}
                      onChangeText={(val) => setFormData((prev) => ({ ...prev, discountValue: Number(val) || 0 }))}
                    />
                  </View>
                </View>
              )}

              {/* Order Minimum & Max Discount */}
              {(activeTab === 'offers' || activeTab === 'coupons') && (
                <View style={styles.rowTwo}>
                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.formLabel}>Min Order (₹)</Text>
                    <TextInput
                      style={styles.formInput}
                      keyboardType="numeric"
                      placeholder="e.g. 199"
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      value={formData.minOrderValue ? String(formData.minOrderValue) : ''}
                      onChangeText={(val) => setFormData((prev) => ({ ...prev, minOrderValue: Number(val) || 0 }))}
                    />
                  </View>

                  <View style={[styles.formGroup, { flex: 1 }]}>
                    <Text style={styles.formLabel}>Max Cap (₹)</Text>
                    <TextInput
                      style={styles.formInput}
                      keyboardType="numeric"
                      placeholder="e.g. 100"
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      value={formData.maxDiscount ? String(formData.maxDiscount) : ''}
                      onChangeText={(val) => setFormData((prev) => ({ ...prev, maxDiscount: Number(val) || 0 }))}
                    />
                  </View>
                </View>
              )}

              {/* Banner Target Route & Shortcuts */}
              {activeTab === 'banners' && (
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>Target Route / Deep Link</Text>
                  <TextInput
                    style={styles.formInput}
                    placeholder="e.g. /restaurants or /meat-and-eggs"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    value={formData.targetRoute || ''}
                    onChangeText={(val) => setFormData((prev) => ({ ...prev, targetRoute: val, link: val }))}
                  />
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }}>
                    {[
                      { label: '🍔 Food Delivery', route: '/restaurants' },
                      { label: '🥩 Chicken & Mutton', route: '/meat-and-eggs' },
                      { label: '🛒 Grocery Hub', route: '/grocery' },
                      { label: '🏪 Local Shops', route: '/shops' },
                      { label: '🚕 Taxi Booking', route: '/taxi-booking' },
                      { label: '📦 Pickup & Drop', route: '/pickup-and-drop' },
                      { label: '🔥 Offers Tab', route: '/(tabs)/offers' },
                    ].map((s) => (
                      <TouchableOpacity
                        key={s.route}
                        style={[styles.typeBtn, { marginRight: 6, paddingVertical: 4 }, formData.targetRoute === s.route && styles.typeBtnActive]}
                        onPress={() => setFormData((prev) => ({ ...prev, targetRoute: s.route, link: s.route }))}
                      >
                        <Text style={[styles.typeBtnText, formData.targetRoute === s.route && styles.typeBtnTextActive]}>{s.label}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* Coupon Advanced Limits */}
              {activeTab === 'coupons' && (
                <>
                  <View style={styles.rowTwo}>
                    <View style={[styles.formGroup, { flex: 1 }]}>
                      <Text style={styles.formLabel}>Total Usage Limit</Text>
                      <TextInput
                        style={styles.formInput}
                        keyboardType="numeric"
                        placeholder="e.g. 1000 (0 for unlimited)"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                        value={formData.totalUsageLimit ? String(formData.totalUsageLimit) : ''}
                        onChangeText={(val) => setFormData((prev) => ({ ...prev, totalUsageLimit: Number(val) || 0, usageLimit: Number(val) || 0 }))}
                      />
                    </View>

                    <View style={[styles.formGroup, { flex: 1 }]}>
                      <Text style={styles.formLabel}>Per-User Limit</Text>
                      <TextInput
                        style={styles.formInput}
                        keyboardType="numeric"
                        placeholder="e.g. 1"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                        value={formData.perUserLimit ? String(formData.perUserLimit) : '1'}
                        onChangeText={(val) => setFormData((prev) => ({ ...prev, perUserLimit: Number(val) || 1, perUserUsageLimit: Number(val) || 1 }))}
                      />
                    </View>
                  </View>

                  <View style={[styles.formGroup, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }]}>
                    <View>
                      <Text style={styles.formLabel}>First Order Only</Text>
                      <Text style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)' }}>Restrict code to new customers with zero orders</Text>
                    </View>
                    <Switch
                      value={!!(formData.isFirstOrderOnly || formData.firstOrderOnly)}
                      onValueChange={(val) => setFormData((prev) => ({ ...prev, isFirstOrderOnly: val, firstOrderOnly: val }))}
                      trackColor={{ false: 'rgba(255,255,255,0.2)', true: Colors.primary }}
                    />
                  </View>
                </>
              )}

              {/* Featured Badge Selector */}
              {activeTab === 'featured' && (
                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>Feature Badge</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 4 }}>
                    {['Featured', 'Popular', 'Chef Special', 'Bestseller', 'Special Offer', 'Recommended'].map((b) => (
                      <TouchableOpacity
                        key={b}
                        style={[styles.typeBtn, { marginRight: 6 }, (formData.badge || 'Featured') === b && styles.typeBtnActive]}
                        onPress={() => setFormData((prev) => ({ ...prev, badge: b }))}
                      >
                        <Text style={[styles.typeBtnText, (formData.badge || 'Featured') === b && styles.typeBtnTextActive]}>{b}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </View>
              )}

              {/* Popup Frequency & Display Rules */}
              {activeTab === 'popups' && (
                <>
                  {/* Target Screen */}
                  <View style={styles.formGroup}>
                    <Text style={styles.formLabel}>Target Screen (Where to Show)</Text>
                    <View style={styles.toggleRow}>
                      {[
                        { id: 'home', label: '🏠 Home' },
                        { id: 'restaurants', label: '🍔 Food' },
                        { id: 'grocery', label: '🛒 Grocery' },
                        { id: 'shops', label: '🏪 Shops' },
                        { id: 'ALL', label: '🌐 All Screens' },
                      ].map((scr) => (
                        <TouchableOpacity
                          key={scr.id}
                          style={[styles.typeBtn, (formData.targetScreen || 'home') === scr.id && styles.typeBtnActive]}
                          onPress={() => setFormData((prev) => ({ ...prev, targetScreen: scr.id }))}
                        >
                          <Text style={[styles.typeBtnText, (formData.targetScreen || 'home') === scr.id && styles.typeBtnTextActive]}>
                            {scr.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  {/* Display Frequency */}
                  <View style={styles.formGroup}>
                    <Text style={styles.formLabel}>Display Frequency (When to Show)</Text>
                    <View style={styles.toggleRow}>
                      {[
                        { id: POPUP_FREQUENCY.EVERY_VISIT, label: '🔄 Every Refresh' },
                        { id: POPUP_FREQUENCY.ONCE_PER_SESSION, label: '🕒 Per Session' },
                        { id: POPUP_FREQUENCY.ONCE_PER_DAY, label: '📅 Per Day' },
                        { id: POPUP_FREQUENCY.ONCE_PER_USER, label: '👤 Per User' },
                      ].map((fq) => (
                        <TouchableOpacity
                          key={fq.id}
                          style={[styles.typeBtn, (formData.frequency || POPUP_FREQUENCY.EVERY_VISIT) === fq.id && styles.typeBtnActive]}
                          onPress={() => setFormData((prev) => ({ ...prev, frequency: fq.id, displayFrequency: fq.id }))}
                        >
                          <Text style={[styles.typeBtnText, (formData.frequency || POPUP_FREQUENCY.EVERY_VISIT) === fq.id && styles.typeBtnTextActive]}>
                            {fq.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>

                  {/* Delay in Seconds & Order / Priority */}
                  <View style={styles.rowTwo}>
                    <View style={[styles.formGroup, { flex: 1 }]}>
                      <Text style={styles.formLabel}>Trigger Delay (Seconds)</Text>
                      <TextInput
                        style={styles.formInput}
                        keyboardType="numeric"
                        placeholder="e.g. 0 (Immediate) or 3"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                        value={formData.delaySeconds !== undefined && formData.delaySeconds !== null ? String(formData.delaySeconds) : '0'}
                        onChangeText={(val) => setFormData((prev) => ({ ...prev, delaySeconds: Number(val) || 0, triggerDelaySeconds: Number(val) || 0 }))}
                      />
                    </View>

                    <View style={[styles.formGroup, { flex: 1 }]}>
                      <Text style={styles.formLabel}>Display Priority / Order</Text>
                      <TextInput
                        style={styles.formInput}
                        keyboardType="numeric"
                        placeholder="e.g. 10 (Higher first)"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                        value={formData.priority !== undefined && formData.priority !== null ? String(formData.priority) : '10'}
                        onChangeText={(val) => setFormData((prev) => ({ ...prev, priority: Number(val) || 10 }))}
                      />
                    </View>
                  </View>

                  {/* Cooldown Hours */}
                  <View style={styles.formGroup}>
                    <Text style={styles.formLabel}>Cooldown Repeat Interval (Hours)</Text>
                    <TextInput
                      style={styles.formInput}
                      keyboardType="numeric"
                      placeholder="e.g. 0 (No Cooldown), 2, 24"
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      value={formData.cooldownHours !== undefined && formData.cooldownHours !== null ? String(formData.cooldownHours) : '0'}
                      onChangeText={(val) => setFormData((prev) => ({ ...prev, cooldownHours: Number(val) || 0 }))}
                    />
                  </View>

                  {/* Popup CTA Config */}
                  <View style={styles.rowTwo}>
                    <View style={[styles.formGroup, { flex: 1 }]}>
                      <Text style={styles.formLabel}>CTA Button Text</Text>
                      <TextInput
                        style={styles.formInput}
                        placeholder="e.g. Order Now"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                        value={formData.ctaText || ''}
                        onChangeText={(val) => setFormData((prev) => ({ ...prev, ctaText: val }))}
                      />
                    </View>
                    <View style={[styles.formGroup, { flex: 1 }]}>
                      <Text style={styles.formLabel}>Target Route</Text>
                      <TextInput
                        style={styles.formInput}
                        placeholder="e.g. /cart or /restaurants"
                        placeholderTextColor="rgba(255,255,255,0.4)"
                        value={formData.ctaAction || ''}
                        onChangeText={(val) => setFormData((prev) => ({ ...prev, ctaAction: val, targetRoute: val }))}
                      />
                    </View>
                  </View>

                  {/* Quick Route Shortcuts for Popups */}
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                    {[
                      { label: '🛒 Cart', route: '/cart' },
                      { label: '🍔 Food', route: '/restaurants' },
                      { label: '🥩 Chicken & Mutton', route: '/meat-and-eggs' },
                      { label: '🛒 Grocery', route: '/grocery' },
                      { label: '🏪 Shops', route: '/shops' },
                      { label: '🚕 Taxi', route: '/taxi-booking' },
                      { label: '🔥 Offers', route: '/(tabs)/offers' },
                    ].map((btn) => (
                      <TouchableOpacity
                        key={btn.route}
                        style={[styles.typeBtn, { marginRight: 6, paddingVertical: 4 }, formData.ctaAction === btn.route && styles.typeBtnActive]}
                        onPress={() => setFormData((prev) => ({ ...prev, ctaAction: btn.route, targetRoute: btn.route }))}
                      >
                        <Text style={[styles.typeBtnText, formData.ctaAction === btn.route && styles.typeBtnTextActive]}>
                          {btn.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </>
              )}

              {/* Save Button */}
              <TouchableOpacity
                style={[styles.modalSaveBtn, saving && { opacity: 0.7 }]}
                onPress={handleSaveItem}
                disabled={saving}
                id="admin-save-marketing-item-btn"
              >
                {saving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.modalSaveBtnText}>
                    {editingItem ? 'Save Changes' : 'Publish Configuration'}
                  </Text>
                )}
              </TouchableOpacity>

              <View style={{ height: 40 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ─── 6. PRODUCT PICKER MODAL (FOR FEATURED DISHES) ───────────── */}
      <Modal visible={productPickerVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { height: '80%' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Product to Feature</Text>
              <TouchableOpacity onPress={() => setProductPickerVisible(false)}>
                <Ionicons name="close-circle" size={24} color="#fff" />
              </TouchableOpacity>
            </View>

            <View style={{ padding: 12 }}>
              <TextInput
                style={styles.formInput}
                placeholder="Search dish or product..."
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={productSearch}
                onChangeText={setProductSearch}
              />
            </View>

            {pickerLoading ? (
              <ActivityIndicator size="large" color={Colors.primary} style={{ marginTop: 40 }} />
            ) : (
              <FlatList
                data={availableProducts.filter((p) => !productSearch || p.name?.toLowerCase().includes(productSearch.toLowerCase()))}
                keyExtractor={(p) => p.id}
                renderItem={({ item: p }) => (
                  <TouchableOpacity style={styles.productPickerRow} onPress={() => handleSelectProduct(p)}>
                    {p.image ? (
                      <Image source={{ uri: getOptimizedImageUrl(p.image, { width: 80, quality: 60 }) }} style={styles.pickerThumb} />
                    ) : null}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pickerTitle}>{p.name}</Text>
                      <Text style={styles.pickerSub}>₹{p.price} • {p.category || 'Food'}</Text>
                    </View>
                    <Ionicons name="checkmark-circle-outline" size={20} color={Colors.primary} />
                  </TouchableOpacity>
                )}
              />
            )}
          </View>
        </View>
      </Modal>

      {/* ─── 7. PREVIEW MODAL ────────────────────────────────────────── */}
      <Modal visible={previewModalVisible} animationType="fade" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContainer, { maxHeight: '60%', alignItems: 'center', padding: 20 }]}>
            <Text style={[styles.modalTitle, { marginBottom: 12 }]}>Asset Preview</Text>
            {previewItem?.imageUrl || previewItem?.image || previewItem?.bannerImage ? (
              <Image
                source={{ uri: previewItem.imageUrl || previewItem.image || previewItem.bannerImage }}
                style={{ width: width - 80, height: 200, borderRadius: 12, marginBottom: 12 }}
                resizeMode="cover"
              />
            ) : null}
            <Text style={[styles.itemTitle, { textAlign: 'center' }]}>{previewItem?.title || previewItem?.name || previewItem?.code}</Text>
            {previewItem?.subtitle ? <Text style={[styles.itemSubtitle, { textAlign: 'center', marginTop: 4 }]}>{previewItem.subtitle}</Text> : null}
            <TouchableOpacity style={[styles.modalSaveBtn, { marginTop: 16, width: '100%' }]} onPress={() => setPreviewModalVisible(false)}>
              <Text style={styles.modalSaveBtnText}>Close Preview</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0B18',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: 12,
    backgroundColor: '#101124',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 15,
  },
  headerSub: {
    color: 'rgba(255, 255, 255, 0.55)',
    fontFamily: FontFamily.regular,
    fontSize: 11,
    marginTop: 2,
  },
  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#10B981',
  },
  liveText: {
    color: '#10B981',
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  createMainBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
  },
  createMainBtnText: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  tabScroll: {
    maxHeight: 46,
    backgroundColor: '#101124',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  tabScrollContent: {
    paddingHorizontal: Spacing.base,
    gap: 8,
    alignItems: 'center',
  },
  moduleTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  moduleTabActive: {
    backgroundColor: 'rgba(255, 107, 53, 0.2)',
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  moduleTabText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontFamily: FontFamily.medium,
    fontSize: 11,
  },
  moduleTabTextActive: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
  },
  filterSection: {
    paddingHorizontal: Spacing.base,
    paddingVertical: 10,
    backgroundColor: '#0B0B18',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
    gap: 8,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: BorderRadius.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  searchInput: {
    flex: 1,
    color: '#fff',
    fontFamily: FontFamily.regular,
    fontSize: 12,
    padding: 0,
  },
  filterPills: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  pillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  pillText: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontFamily: FontFamily.medium,
    fontSize: 10,
  },
  pillTextActive: {
    color: '#fff',
    fontFamily: FontFamily.bold,
  },
  listContainer: {
    padding: Spacing.base,
    gap: 12,
  },
  card: {
    backgroundColor: '#121324',
    borderRadius: BorderRadius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  cardTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  cardBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  servicePill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  servicePillText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    letterSpacing: 0.3,
  },
  typePill: {
    backgroundColor: 'rgba(192, 132, 252, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  typePillText: {
    color: '#C084FC',
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  cardBody: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  itemImageThumb: {
    width: 60,
    height: 60,
    borderRadius: BorderRadius.md,
    backgroundColor: '#0F0F23',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  itemTitle: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 14,
  },
  codeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  codeLabel: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontFamily: FontFamily.medium,
    fontSize: 10,
  },
  codeText: {
    color: '#F59E0B',
    fontFamily: FontFamily.bold,
    fontSize: 12,
    letterSpacing: 0.5,
  },
  itemSubtitle: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontFamily: FontFamily.regular,
    fontSize: 11,
    marginTop: 2,
  },
  itemDesc: {
    color: 'rgba(255, 255, 255, 0.45)',
    fontFamily: FontFamily.regular,
    fontSize: 10,
    marginTop: 4,
  },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  statPill: {
    color: 'rgba(255, 255, 255, 0.7)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    fontFamily: FontFamily.medium,
    fontSize: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    paddingTop: 10,
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 4,
  },
  activateBtn: {
    backgroundColor: Colors.success,
  },
  pauseBtn: {
    backgroundColor: '#F59E0B',
  },
  actionBtnText: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 10,
  },
  actionIconBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  iconBtnLabel: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontFamily: FontFamily.medium,
    fontSize: 10,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
    gap: 12,
  },
  loadingText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontFamily: FontFamily.medium,
    fontSize: 12,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
    gap: 8,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 15,
  },
  emptySubtitle: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontFamily: FontFamily.regular,
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 12,
  },
  createBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: BorderRadius.md,
  },
  createBtnText: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  categoriesContent: {
    padding: Spacing.base,
  },
  sectionHeader: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 14,
    marginBottom: 10,
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catCard: {
    width: (width - 48) / 3,
    backgroundColor: '#121324',
    borderRadius: BorderRadius.md,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  catEmoji: {
    fontSize: 22,
    marginBottom: 4,
  },
  catName: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontFamily: FontFamily.medium,
    fontSize: 11,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#121324',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
    paddingBottom: 24,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  modalTitle: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 15,
  },
  modalBody: {
    padding: 16,
  },
  formGroup: {
    marginBottom: 12,
  },
  formLabel: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontFamily: FontFamily.medium,
    fontSize: 11,
    marginBottom: 4,
  },
  formInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 8,
    color: '#fff',
    padding: 10,
    fontFamily: FontFamily.regular,
    fontSize: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  rowTwo: {
    flexDirection: 'row',
    gap: 10,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: 6,
  },
  typeBtn: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  typeBtnActive: {
    backgroundColor: 'rgba(255, 107, 53, 0.2)',
    borderColor: Colors.primary,
  },
  typeBtnText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontFamily: FontFamily.medium,
    fontSize: 11,
  },
  typeBtnTextActive: {
    color: Colors.primary,
    fontFamily: FontFamily.bold,
  },
  servicePicker: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  pickerPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  pickerPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  pickerPillText: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontFamily: FontFamily.medium,
    fontSize: 10,
  },
  pickerPillTextActive: {
    color: '#fff',
    fontFamily: FontFamily.bold,
  },
  modalSaveBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    marginTop: 12,
  },
  modalSaveBtnText: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  pickerTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 10,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 107, 53, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 53, 0.3)',
    marginBottom: 12,
  },
  pickerTriggerText: {
    color: '#fff',
    fontFamily: FontFamily.medium,
    fontSize: 12,
  },
  productPickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  pickerThumb: {
    width: 40,
    height: 40,
    borderRadius: 6,
  },
  pickerTitle: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  pickerSub: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontFamily: FontFamily.regular,
    fontSize: 10,
    marginTop: 2,
  },
});
