import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Modal, ScrollView, ActivityIndicator, Alert, Platform, Image, useWindowDimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import { Toast } from '../../components/ui/Toast';
import {
  listenToMerchants, createMerchant, updateMerchant, deleteMerchant, BUSINESS_TYPES, SHOP_CATEGORIES, GROCERY_CATEGORIES, MEAT_EGGS_CATEGORIES, CUISINE_OPTIONS, ADMIN_OVERRIDE, isMerchantOpen, uploadMerchantImage
} from '@fooddelivery/shared/services/merchantService';
import { ImageUploader, LocationField, pickImage } from '@fooddelivery/shared';
import {
  listenToProducts, createProduct, updateProduct, deleteProduct, uploadProductImage, PRODUCT_AVAILABILITY, PRODUCT_TYPES
} from '@fooddelivery/shared/services/catalogService';

const FILTER_TYPES = ['All', '🏪 Shops', '🛒 Grocery', '🥩 Chicken & Mutton', '🍽️ Restaurants', '✨ Other Businesses'];

export default function AdminMerchantsScreen() {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;

  const [merchants, setMerchants] = useState([]);
  const [allProducts, setAllProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('All');
  const [searchText, setSearchText] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMerchant, setEditingMerchant] = useState(null);
  const [savingMerchant, setSavingMerchant] = useState(false);

  // Form State (Merchant)
  const [name, setName] = useState('');
  const [businessType, setBusinessType] = useState(BUSINESS_TYPES.SHOP);
  const [category, setCategory] = useState(SHOP_CATEGORIES[0]);
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [area, setArea] = useState('Rabkavi Banhatti');
  const [city, setCity] = useState('Rabkavi Banhatti');
  const [latitude, setLatitude] = useState(null);
  const [longitude, setLongitude] = useState(null);
  const [logo, setLogo] = useState('');
  const [banner, setBanner] = useState('');
  const [merchantImage, setMerchantImage] = useState('');
  const [uploadingMerchantImage, setUploadingMerchantImage] = useState(false);
  const [openingTime, setOpeningTime] = useState('09:00 AM');
  const [closingTime, setClosingTime] = useState('09:00 PM');
  const [isActiveStatus, setIsActiveStatus] = useState(true);
  const [adminOverride, setAdminOverride] = useState(ADMIN_OVERRIDE.NONE);

  // Scoped Restaurant Fields
  const [selectedCuisines, setSelectedCuisines] = useState(['North Indian', 'Biryani']);
  const [customCuisineInput, setCustomCuisineInput] = useState('');
  const [isVeg, setIsVeg] = useState(false);
  const [prepTime, setPrepTime] = useState('20-30 min');
  const [minOrder, setMinOrder] = useState('100');

  // Dedicated Shop Catalog / Restaurant Menu Modal State
  const [isCatalogModalOpen, setIsCatalogModalOpen] = useState(false);
  const [activeCatalogMerchant, setActiveCatalogMerchant] = useState(null);
  const [catalogSearchText, setCatalogSearchText] = useState('');

  // ─── RESTAURANT FOOD ITEM MODAL STATE (EXACT IMG2 MATCH) ──────────────
  const [showFoodModal, setShowFoodModal] = useState(false);
  const [editingDish, setEditingDish] = useState(null);
  const [dishRestaurantId, setDishRestaurantId] = useState('');
  const [dishName, setDishName] = useState('');
  const [dishCategory, setDishCategory] = useState('Main Course');
  const [dishDescription, setDishDescription] = useState('');
  const [dishPrice, setDishPrice] = useState('');
  const [dishDiscount, setDishDiscount] = useState('0');
  const [dishUnit, setDishUnit] = useState('1 Plate');
  const [dishFoodType, setDishFoodType] = useState('VEG');
  const [dishAvailability, setDishAvailability] = useState(PRODUCT_AVAILABILITY.AVAILABLE);
  const [dishStock, setDishStock] = useState('100');
  const [dishPrepTime, setDishPrepTime] = useState('20 min');
  const [dishImage, setDishImage] = useState('');
  const [dishIsFeatured, setDishIsFeatured] = useState(false);
  const [dishIsPopular, setDishIsPopular] = useState(false);
  const [savingDish, setSavingDish] = useState(false);
  const [compressingDishImage, setCompressingDishImage] = useState(false);

  // ─── LOCAL SHOP PRODUCT MODAL STATE ────────────────────────────────────
  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [savingProduct, setSavingProduct] = useState(false);

  // Shop Product Form Fields
  const [prodName, setProdName] = useState('');
  const [prodCategory, setProdCategory] = useState('');
  const [prodDescription, setProdDescription] = useState('');
  const [prodImage, setProdImage] = useState('');
  const [prodSellingPrice, setProdSellingPrice] = useState('');
  const [prodMrp, setProdMrp] = useState('');
  const [prodDiscount, setProdDiscount] = useState('0');
  const [prodUnit, setProdUnit] = useState('1 Unit');
  const [prodStock, setProdStock] = useState('100');
  const [prodAvailability, setProdAvailability] = useState(PRODUCT_AVAILABILITY.AVAILABLE);
  const [prodStatus, setProdStatus] = useState('active');
  const [uploadingProdImage, setUploadingProdImage] = useState(false);

  useEffect(() => {
    const unsubMerchants = listenToMerchants((updatedMerchants) => {
      setMerchants(updatedMerchants || []);
      setLoading(false);
    });
    const unsubProducts = listenToProducts((updatedProducts) => {
      setAllProducts(updatedProducts || []);
    });
    return () => {
      unsubMerchants();
      unsubProducts();
    };
  }, []);

  // Prevent background scrolling on web when any modal is open
  useEffect(() => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      if (isModalOpen || isCatalogModalOpen || showFoodModal || isProductModalOpen) {
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
          document.body.style.overflow = prevOverflow;
        };
      }
    }
  }, [isModalOpen, isCatalogModalOpen, showFoodModal, isProductModalOpen]);

  const totalShops = merchants.filter(m => m.businessType === BUSINESS_TYPES.SHOP).length;
  const totalRestaurants = merchants.filter(m => m.businessType === BUSINESS_TYPES.RESTAURANT).length;
  const activeCount = merchants.filter(m => m.status === 'active').length;

  const FOOD_TYPE_OPTIONS = [
    { key: 'VEG', label: 'Veg', color: '#10B981' },
    { key: 'NON_VEG', label: 'Non-Veg', color: '#EF4444' },
    { key: 'EGG', label: 'Egg', color: '#F59E0B' },
    { key: 'VEGAN', label: 'Vegan', color: '#059669' },
    { key: 'JAIN', label: 'Jain', color: '#10B981' },
  ];

  const openAddModal = () => {
    setEditingMerchant(null);
    setName('');
    setBusinessType(BUSINESS_TYPES.SHOP);
    setCategory(SHOP_CATEGORIES[0]);
    setDescription('');
    setPhone('');
    setEmail('');
    setAddress('');
    setArea('Rabkavi Banhatti');
    setCity('Rabkavi Banhatti');
    setLatitude(null);
    setLongitude(null);
    setLogo('');
    setBanner('');
    setMerchantImage('');
    setOpeningTime('09:00 AM');
    setClosingTime('09:00 PM');
    setIsActiveStatus(true);
    setAdminOverride(ADMIN_OVERRIDE.NONE);
    setSelectedCuisines(['North Indian', 'Biryani']);
    setCustomCuisineInput('');
    setIsVeg(false);
    setPrepTime('20-30 min');
    setMinOrder('100');
    setIsModalOpen(true);
  };

  const openEditModal = (m) => {
    setEditingMerchant(m);
    setName(m.name || '');
    const currentBType = m.businessType || ((m.category || '').toLowerCase().includes('grocery') ? BUSINESS_TYPES.GROCERY : BUSINESS_TYPES.SHOP);
    setBusinessType(currentBType);
    setCategory(m.category || (currentBType === BUSINESS_TYPES.GROCERY ? GROCERY_CATEGORIES[0] : SHOP_CATEGORIES[0]));
    setDescription(m.description || '');
    setPhone(m.phone || '');
    setEmail(m.email || '');
    setAddress(m.address || '');
    setArea(m.area || 'Rabkavi Banhatti');
    setCity(m.city || 'Rabkavi Banhatti');
    setLatitude(m.latitude ?? m.lat ?? null);
    setLongitude(m.longitude ?? m.lng ?? null);
    const existingStoreImg = m.image || m.imageUrl || m.logo || '';
    const existingBannerImg = m.banner || m.customBannerImageUrl || m.bannerUrl || m.bannerImage || '';
    setLogo(existingStoreImg);
    setMerchantImage(existingStoreImg);
    setBanner(existingBannerImg);
    setOpeningTime(m.openingTime || '09:00 AM');
    setClosingTime(m.closingTime || '09:00 PM');
    setIsActiveStatus(m.status === 'active');
    setAdminOverride(m.adminOverride || ADMIN_OVERRIDE.NONE);
    setSelectedCuisines(m.cuisine ? m.cuisine.split(',').map(s => s.trim()) : ['North Indian']);
    setCustomCuisineInput('');
    setIsVeg(!!m.isVeg);
    setPrepTime(m.prepTime || '20-30 min');
    setMinOrder(m.minOrder?.toString() || '100');
    setIsModalOpen(true);
  };

  const handlePickMerchantImage = async () => {
    try {
      setUploadingMerchantImage(true);
      const picked = await pickImage({
        allowsEditing: false,
        quality: 0.8,
      });

      if (!picked) {
        setUploadingMerchantImage(false);
        return;
      }

      Toast.info('Compressing & uploading store image...');
      const identifier = editingMerchant?.id || name.trim().toLowerCase().replace(/[^a-z0-9]/g, '_') || 'merchant';
      const uploadedUrl = await uploadMerchantImage(picked.dataUrl || picked.file || picked.uri, identifier);
      if (uploadedUrl) {
        setMerchantImage(uploadedUrl);
        setLogo(uploadedUrl);
        Toast.success('Store image uploaded successfully!');
      } else {
        Toast.error('Could not process image.');
      }
    } catch (err) {
      console.error('[NammaMayur Admin] Merchant image upload error:', err);
      Toast.error('Upload failed: ' + (err?.message || 'Please try again.'));
    } finally {
      setUploadingMerchantImage(false);
    }
  };

  const toggleCuisineSelection = (c) => {
    if (Array.isArray(selectedCuisines) && selectedCuisines.includes(c)) {
      setSelectedCuisines(selectedCuisines.filter(item => item !== c));
    } else {
      setSelectedCuisines([...(Array.isArray(selectedCuisines) ? selectedCuisines : []), c]);
    }
  };

  const handleAddCustomCuisine = () => {
    if (customCuisineInput.trim() && Array.isArray(selectedCuisines) && !selectedCuisines.includes(customCuisineInput.trim())) {
      setSelectedCuisines([...selectedCuisines, customCuisineInput.trim()]);
      setCustomCuisineInput('');
    }
  };

  const handleSaveMerchant = async () => {
    if (!name.trim()) {
      Toast.error('Please enter business name');
      return;
    }

    const finalStoreImg = (merchantImage || logo || '').trim();
    if (!finalStoreImg) {
      Toast.error('Store / Business image is required.');
      return;
    }

    const finalBannerImg = (banner || '').trim() || finalStoreImg;

    setSavingMerchant(true);
    let finalCategory = category;
    if (businessType === BUSINESS_TYPES.RESTAURANT) {
      finalCategory = 'FOOD';
    } else if (businessType === BUSINESS_TYPES.GROCERY) {
      finalCategory = category || 'Grocery & Supermarket';
    } else if (businessType === BUSINESS_TYPES.SHOP) {
      finalCategory = category || SHOP_CATEGORIES[0];
    } else {
      finalCategory = category || 'General Business';
    }

    const finalLat = latitude !== null && Number.isFinite(Number(latitude)) ? Number(latitude) : null;
    const finalLng = longitude !== null && Number.isFinite(Number(longitude)) ? Number(longitude) : null;

    const payload = {
      name: name.trim(),
      businessType,
      category: finalCategory,
      description: description.trim(),
      phone: phone.trim(),
      email: email.trim(),
      address: address.trim(),
      area: area.trim() || 'Rabkavi Banhatti',
      city: city.trim() || 'Rabkavi Banhatti',
      latitude: finalLat,
      longitude: finalLng,
      lat: finalLat,
      lng: finalLng,
      image: finalStoreImg,
      imageUrl: finalStoreImg,
      logo: finalStoreImg,
      banner: finalBannerImg,
      bannerImage: finalBannerImg,
      bannerUrl: finalBannerImg,
      bannerImageUrl: finalBannerImg,
      openingTime,
      closingTime,
      status: isActiveStatus ? 'active' : 'inactive',
      isActive: isActiveStatus,
      isOpen: isActiveStatus,
      adminOverride,
    };

    if (businessType === BUSINESS_TYPES.GROCERY) {
      payload.serviceType = 'GROCERY';
    }

    if (businessType === BUSINESS_TYPES.RESTAURANT) {
      payload.cuisine = selectedCuisines.join(', ');
      payload.isVeg = isVeg;
      payload.prepTime = prepTime.trim();
      payload.minOrder = parseFloat(minOrder) || 100;
    }

    try {
      if (editingMerchant) {
        await updateMerchant(editingMerchant.id, payload);
        Toast.success('Merchant updated in Firebase!');
      } else {
        await createMerchant(payload);
        Toast.success('Merchant registered in Firebase!');
      }
      setIsModalOpen(false);
    } catch (err) {
      console.error(err);
      Toast.error('Failed to save merchant: ' + err.message);
    } finally {
      setSavingMerchant(false);
    }
  };

  const handleToggleEmergency = async (merchant) => {
    const nextOverride = merchant.adminOverride === ADMIN_OVERRIDE.FORCE_CLOSE
      ? ADMIN_OVERRIDE.FORCE_OPEN
      : ADMIN_OVERRIDE.FORCE_CLOSE;
    try {
      await updateMerchant(merchant.id, {
        adminOverride: nextOverride,
        isOpen: nextOverride === ADMIN_OVERRIDE.FORCE_OPEN,
      });
      Toast.success(`Override updated: ${nextOverride}`);
    } catch (err) {
      Toast.error('Failed to update status');
    }
  };

  const handleDeleteMerchant = (id, merchantName) => {
    const doDelete = async () => {
      try {
        await deleteMerchant(id);
        Toast.success('Merchant deleted from Firebase');
      } catch (err) {
        console.warn(err);
        Toast.error(err.message || 'Cannot delete merchant: Active products exist');
      }
    };

    if (Platform.OS === 'web') {
      const confirmed = typeof window !== 'undefined' && window.confirm
        ? window.confirm(`Are you sure you want to delete "${merchantName}"? This action cannot be undone.`)
        : true;
      if (confirmed) doDelete();
    } else {
      Alert.alert('Delete Merchant', `Are you sure you want to delete "${merchantName}"?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  // ─── SHOP & RESTAURANT CATALOG MANAGEMENT HANDLERS ─────────────
  const handleOpenCatalog = (merchant) => {
    setActiveCatalogMerchant(merchant);
    setCatalogSearchText('');
    setIsCatalogModalOpen(true);
  };

  // ─── RESTAURANT DISH ACTIONS (EXACT IMG2 MATCH) ────────────────────────
  const openAddFoodModal = (preselectedRestaurantId = null) => {
    setEditingDish(null);
    const restId = preselectedRestaurantId || activeCatalogMerchant?.id || (merchants.find(m => m.businessType === BUSINESS_TYPES.RESTAURANT)?.id || '');
    setDishRestaurantId(restId);
    setDishName('');
    setDishCategory('Main Course');
    setDishDescription('');
    setDishPrice('');
    setDishDiscount('0');
    setDishUnit('1 Plate');
    setDishFoodType('VEG');
    setDishAvailability(PRODUCT_AVAILABILITY.AVAILABLE);
    setDishStock('100');
    setDishPrepTime('20 min');
    setDishImage('');
    setDishIsFeatured(false);
    setDishIsPopular(false);
    setShowFoodModal(true);
  };

  const openEditFoodModal = (dish) => {
    setEditingDish(dish);
    setDishRestaurantId(dish.merchantId || activeCatalogMerchant?.id || '');
    setDishName(dish.name || '');
    setDishCategory(dish.category || 'Main Course');
    setDishDescription(dish.description || '');
    setDishPrice(dish.price !== undefined ? String(dish.price) : '');
    setDishDiscount(dish.discount !== undefined ? String(dish.discount) : '0');
    setDishUnit(dish.unit || dish.portion || '1 Plate');
    setDishFoodType(dish.foodType || (dish.isVeg ? 'VEG' : 'NON_VEG'));
    setDishAvailability(dish.availability || PRODUCT_AVAILABILITY.AVAILABLE);
    setDishStock(dish.stock !== undefined ? String(dish.stock) : '100');
    setDishPrepTime(dish.preparationTime || '20 min');
    setDishImage(dish.image || dish.imageUrl || '');
    setDishIsFeatured(dish.isFeatured || dish.featured || false);
    setDishIsPopular(dish.isPopular || dish.popular || false);
    setShowFoodModal(true);
  };

  const handlePickDishImage = async () => {
    try {
      setCompressingDishImage(true);
      const picked = await pickImage({
        allowsEditing: false,
        quality: 0.8,
      });

      if (!picked) {
        setCompressingDishImage(false);
        return;
      }

      Toast.info('Compressing dish photo...');
      const identifier = dishRestaurantId ? `rest_${dishRestaurantId}` : 'dish';
      const uploadedUrl = await uploadProductImage(picked.dataUrl || picked.file || picked.uri, identifier);
      if (uploadedUrl) {
        setDishImage(uploadedUrl);
        Toast.success('Dish photo uploaded!');
      } else {
        Toast.error('Could not process image.');
      }
    } catch (err) {
      console.error('[NammaMayur Admin] Dish image upload error:', err);
      Toast.error('Failed to upload image: ' + (err?.message || 'Please try again.'));
    } finally {
      setCompressingDishImage(false);
    }
  };

  const handleSaveFoodItem = async () => {
    if (!dishName.trim()) {
      Toast.error('Please enter dish name');
      return;
    }
    const priceNum = parseFloat(dishPrice);
    if (isNaN(priceNum) || priceNum <= 0) {
      Toast.error('Please enter a valid price greater than ₹0');
      return;
    }
    if (!dishRestaurantId) {
      Toast.error('Please select a restaurant');
      return;
    }

    const discNum = parseFloat(dishDiscount) || 0;
    const finalPrice = Math.max(0, priceNum - (priceNum * (discNum / 100)));
    const isVeg = dishFoodType === 'VEG' || dishFoodType === 'VEGAN' || dishFoodType === 'JAIN';

    setSavingDish(true);
    const payload = {
      name: dishName.trim(),
      merchantId: dishRestaurantId,
      productType: PRODUCT_TYPES.FOOD,
      category: dishCategory.trim() || 'Main Course',
      description: dishDescription.trim(),
      price: priceNum,
      finalPrice: Math.round(finalPrice),
      discount: discNum,
      foodType: dishFoodType,
      isVeg,
      availability: dishAvailability,
      isAvailable: dishAvailability === PRODUCT_AVAILABILITY.AVAILABLE,
      stock: parseInt(dishStock, 10) || 100,
      unit: dishUnit.trim() || '1 Plate',
      preparationTime: dishPrepTime.trim() || '20 min',
      image: dishImage || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400',
      isFeatured: dishIsFeatured,
      isPopular: dishIsPopular,
      status: editingDish?.status || 'active',
      isActive: editingDish ? (editingDish.isActive !== false && editingDish.status !== 'inactive') : true,
    };

    try {
      if (editingDish) {
        await updateProduct(editingDish.id, payload);
        Toast.success(`Dish "${dishName}" updated!`);
      } else {
        await createProduct(payload);
        Toast.success(`Dish "${dishName}" added to menu!`);
      }
      setShowFoodModal(false);
    } catch (err) {
      console.error('[NammaMayur Admin] Save food item error:', err);
      Toast.error('Failed to save food item: ' + (err?.message || 'Unknown error'));
    } finally {
      setSavingDish(false);
    }
  };

  // ─── LOCAL SHOP PRODUCT ACTIONS ────────────────────────────────────────
  const handleOpenAddProduct = () => {
    if (!activeCatalogMerchant) return;
    setEditingProduct(null);
    setProdName('');
    const isMeatMerchant = activeCatalogMerchant.businessType === BUSINESS_TYPES.MEAT_AND_EGGS ||
      activeCatalogMerchant.businessType === 'MEAT_AND_EGGS' ||
      activeCatalogMerchant.businessType === 'MEAT_EGGS' ||
      (activeCatalogMerchant.id && (activeCatalogMerchant.id.startsWith('mch_meat_') || activeCatalogMerchant.id.startsWith('meat_')));
    setProdCategory(isMeatMerchant ? MEAT_EGGS_CATEGORIES[0] : (activeCatalogMerchant.category || 'General'));
    setProdDescription('');
    setProdImage('');
    setProdSellingPrice('');
    setProdMrp('');
    setProdDiscount('0');
    setProdUnit(isMeatMerchant ? '1 kg' : '1 Unit');
    setProdStock('100');
    setProdAvailability(PRODUCT_AVAILABILITY.AVAILABLE);
    setProdStatus('active');
    setIsProductModalOpen(true);
  };

  const handleOpenEditProduct = (prod) => {
    setEditingProduct(prod);
    setProdName(prod.name || '');
    setProdCategory(prod.category || activeCatalogMerchant?.category || 'General');
    setProdDescription(prod.description || '');
    setProdImage(prod.image || '');
    const sPrice = prod.finalPrice !== undefined ? String(prod.finalPrice) : (prod.price !== undefined ? String(prod.price) : '');
    const mPrice = prod.mrp !== undefined ? String(prod.mrp) : (prod.originalPrice !== undefined ? String(prod.originalPrice) : sPrice);
    setProdSellingPrice(sPrice);
    setProdMrp(mPrice);
    setProdDiscount(prod.discount !== undefined ? String(prod.discount) : '0');
    setProdUnit(prod.unit || prod.portion || '1 Unit');
    setProdStock(prod.stock !== undefined ? String(prod.stock) : '100');
    setProdAvailability(prod.availability || PRODUCT_AVAILABILITY.AVAILABLE);
    setProdStatus(prod.status || (prod.isActive === false ? 'inactive' : 'active'));
    setIsProductModalOpen(true);
  };

  const handlePickProductImage = async () => {
    try {
      setUploadingProdImage(true);
      const picked = await pickImage({
        allowsEditing: false,
        quality: 0.8,
      });

      if (!picked) {
        setUploadingProdImage(false);
        return;
      }

      if (picked.fileSize && picked.fileSize > 10 * 1024 * 1024) {
        Toast.error('Image size exceeds 10MB limit. Please choose a smaller file.');
        setUploadingProdImage(false);
        return;
      }

      Toast.info('Optimizing & uploading image...');
      const identifier = activeCatalogMerchant?.id ? `mch_${activeCatalogMerchant.id}` : 'prod';
      const uploadedUrl = await uploadProductImage(picked.dataUrl || picked.file || picked.uri, identifier);
      if (uploadedUrl) {
        setProdImage(uploadedUrl);
        Toast.success('Image uploaded successfully!');
      } else {
        Toast.error('Could not process image.');
      }
    } catch (err) {
      console.error('[NammaMayur Admin] Product image upload error:', err);
      Toast.error('Upload failed: ' + (err?.message || 'Please try again.'));
    } finally {
      setUploadingProdImage(false);
    }
  };

  const handleSellingPriceChange = (val) => {
    setProdSellingPrice(val);
    const sNum = parseFloat(val) || 0;
    const mNum = parseFloat(prodMrp) || 0;
    if (mNum > sNum && mNum > 0) {
      setProdDiscount(String(Math.round(((mNum - sNum) / mNum) * 100)));
    }
  };

  const handleMrpChange = (val) => {
    setProdMrp(val);
    const mNum = parseFloat(val) || 0;
    const sNum = parseFloat(prodSellingPrice) || 0;
    if (mNum > sNum && mNum > 0) {
      setProdDiscount(String(Math.round(((mNum - sNum) / mNum) * 100)));
    }
  };

  const handleDiscountChange = (val) => {
    setProdDiscount(val);
    const dNum = parseFloat(val) || 0;
    const mNum = parseFloat(prodMrp) || 0;
    if (mNum > 0 && dNum >= 0 && dNum <= 100) {
      const calculatedSelling = Math.round(mNum - (mNum * (dNum / 100)));
      setProdSellingPrice(String(calculatedSelling));
    }
  };

  const handleSaveProduct = async () => {
    if (!activeCatalogMerchant) return;
    if (!prodName.trim()) {
      Toast.error('Please enter product name');
      return;
    }
    const sellNum = parseFloat(prodSellingPrice);
    if (isNaN(sellNum) || sellNum < 0) {
      Toast.error('Please enter a valid selling price');
      return;
    }
    const mrpNum = parseFloat(prodMrp) || sellNum;
    const discNum = parseFloat(prodDiscount) || (mrpNum > sellNum ? Math.round(((mrpNum - sellNum) / mrpNum) * 100) : 0);

    setSavingProduct(true);
    const finalImage = prodImage.trim() || (editingProduct?.image || editingProduct?.imageUrl || undefined);

    const isMeatMerchant = activeCatalogMerchant.businessType === BUSINESS_TYPES.MEAT_AND_EGGS ||
      activeCatalogMerchant.businessType === 'MEAT_AND_EGGS' ||
      activeCatalogMerchant.businessType === 'MEAT_EGGS' ||
      (activeCatalogMerchant.id && (activeCatalogMerchant.id.startsWith('mch_meat_') || activeCatalogMerchant.id.startsWith('meat_')));

    const isFoodMerchant = activeCatalogMerchant.businessType === BUSINESS_TYPES.RESTAURANT ||
      activeCatalogMerchant.businessType === 'RESTAURANT';

    const isGroceryMerchant = activeCatalogMerchant.businessType === BUSINESS_TYPES.GROCERY ||
      activeCatalogMerchant.businessType === 'GROCERY';

    const resolvedProductType = isMeatMerchant
      ? (PRODUCT_TYPES.MEAT_AND_EGGS || 'MEAT_AND_EGGS')
      : isFoodMerchant
      ? PRODUCT_TYPES.FOOD
      : isGroceryMerchant
      ? (PRODUCT_TYPES.GROCERY || 'GROCERY')
      : PRODUCT_TYPES.SHOP;

    const payload = {
      name: prodName.trim(),
      merchantId: activeCatalogMerchant.id,
      merchantName: activeCatalogMerchant.name,
      productType: resolvedProductType,
      businessType: isMeatMerchant ? 'MEAT_AND_EGGS' : (isFoodMerchant ? 'RESTAURANT' : (isGroceryMerchant ? 'GROCERY' : (activeCatalogMerchant.businessType || 'SHOP'))),
      category: prodCategory.trim() || (activeCatalogMerchant.category || 'General'),
      description: prodDescription.trim(),
      price: sellNum,
      finalPrice: sellNum,
      mrp: mrpNum,
      originalPrice: mrpNum,
      discount: discNum,
      unit: prodUnit.trim() || '1 Unit',
      stock: parseInt(prodStock, 10) || 0,
      availability: prodAvailability,
      isAvailable: prodAvailability === PRODUCT_AVAILABILITY.AVAILABLE,
      status: prodStatus,
      isActive: prodStatus !== 'inactive',
      image: finalImage,
    };

    try {
      if (editingProduct) {
        await updateProduct(editingProduct.id, payload);
        Toast.success(`"${payload.name}" updated!`);
      } else {
        await createProduct(payload);
        Toast.success(`"${payload.name}" added to shop catalog!`);
      }
      setIsProductModalOpen(false);
    } catch (err) {
      console.error('[NammaMayur Admin] Save product error:', err);
      Toast.error('Failed to save: ' + (err?.message || 'Permission denied'));
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleProductAvail = async (prod) => {
    const isAvail = prod.availability === PRODUCT_AVAILABILITY.AVAILABLE || (prod.availability !== PRODUCT_AVAILABILITY.OUT_OF_STOCK && prod.isAvailable !== false);
    const nextAvail = isAvail ? PRODUCT_AVAILABILITY.OUT_OF_STOCK : PRODUCT_AVAILABILITY.AVAILABLE;
    const nextIsAvailable = !isAvail;

    // Optimistic local state update
    setAllProducts(prev => prev.map(p => p.id === prod.id ? { ...p, availability: nextAvail, isAvailable: nextIsAvailable } : p));

    try {
      await updateProduct(prod.id, { availability: nextAvail, isAvailable: nextIsAvailable });
      Toast.success(`${prod.name}: ${nextAvail}`);
    } catch (err) {
      console.error('[NammaMayur Admin] Toggle product availability error:', err);
      // Revert on failure
      setAllProducts(prev => prev.map(p => p.id === prod.id ? { ...p, availability: prod.availability, isAvailable: prod.isAvailable } : p));
      Toast.error('Failed to update availability: ' + (err?.message || 'Permission denied'));
    }
  };

  const handleToggleProductStatus = async (prod) => {
    const isCurrentlyActive = (prod.status ? prod.status === 'active' : true) && prod.isActive !== false && prod.availability !== 'Disabled';
    const nextStatus = isCurrentlyActive ? 'inactive' : 'active';
    const nextIsActive = !isCurrentlyActive;

    // Optimistic local state update
    setAllProducts(prev => prev.map(p => p.id === prod.id ? { ...p, status: nextStatus, isActive: nextIsActive } : p));

    try {
      await updateProduct(prod.id, { status: nextStatus, isActive: nextIsActive });
      Toast.success(`${prod.name} marked ${nextIsActive ? 'Active' : 'Disabled'}`);
    } catch (err) {
      console.error('[NammaMayur Admin] Toggle product status error:', err);
      // Revert on failure
      setAllProducts(prev => prev.map(p => p.id === prod.id ? { ...p, status: prod.status, isActive: prod.isActive } : p));
      Toast.error('Failed to update status: ' + (err?.message || 'Permission denied'));
    }
  };

  const handleDeleteProduct = (id, pName) => {
    const doDelete = async () => {
      // Optimistic remove
      const previousProducts = [...allProducts];
      setAllProducts(prev => prev.filter(p => p.id !== id));

      try {
        await deleteProduct(id);
        Toast.success(`"${pName}" removed from catalog`);
      } catch (err) {
        console.error('[NammaMayur Admin] Delete product error:', err);
        setAllProducts(previousProducts);
        Toast.error('Failed to remove product: ' + (err?.message || 'Permission denied'));
      }
    };
    if (Platform.OS === 'web') {
      const confirmed = typeof window !== 'undefined' && window.confirm
        ? window.confirm(`Delete "${pName}" from ${activeCatalogMerchant?.name || 'this merchant'}?`)
        : true;
      if (confirmed) doDelete();
    } else {
      Alert.alert('Delete Product', `Delete "${pName}"?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  const filteredMerchants = merchants.filter(m => {
    let matchType = true;
    if (activeFilter === '🏪 Shops') {
      matchType = m.businessType === BUSINESS_TYPES.SHOP || m.businessType === 'SHOP';
    } else if (activeFilter === '🛒 Grocery') {
      const isGrocType = m.businessType === 'GROCERY' || m.serviceType === 'GROCERY';
      const cat = (m.category || '').toLowerCase();
      const isGrocCat = cat.includes('grocery') || cat.includes('supermarket') || cat.includes('kirana') || cat.includes('provisions');
      matchType = isGrocType || isGrocCat;
    } else if (activeFilter === '🥩 Chicken & Mutton' || activeFilter === '🥩 Meat & Eggs') {
      const isMeatType = m.businessType === BUSINESS_TYPES.MEAT_AND_EGGS || m.businessType === 'MEAT_AND_EGGS' || m.businessType === 'MEAT_EGGS' || m.serviceType === 'MEAT_AND_EGGS';
      const cat = (m.category || '').toLowerCase();
      const isMeatCat = cat.includes('meat') || cat.includes('chicken') || cat.includes('mutton') || cat.includes('fish') || cat.includes('egg') || cat.includes('poultry');
      matchType = isMeatType || isMeatCat;
    } else if (activeFilter === '🍽️ Restaurants') {
      matchType = m.businessType === BUSINESS_TYPES.RESTAURANT || m.businessType === 'RESTAURANT';
    } else if (activeFilter === '✨ Other Businesses') {
      matchType = m.businessType === BUSINESS_TYPES.OTHER || m.businessType === 'OTHER';
    }

    const matchSearch = !searchText ||
      (m.name && m.name.toLowerCase().includes(searchText.toLowerCase())) ||
      (m.category && m.category.toLowerCase().includes(searchText.toLowerCase())) ||
      (m.cuisine && m.cuisine.toLowerCase().includes(searchText.toLowerCase()));

    return matchType && matchSearch;
  });

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: '#131326' }}>
        <View style={styles.header}>
          <View>
            <Text style={styles.brandingText}>NammaMayur Admin</Text>
            <Text style={styles.headerTitle}>Merchant & Shop Control</Text>
          </View>
          <TouchableOpacity onPress={openAddModal} style={styles.addBtn}>
            <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.addBtnGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Ionicons name="add" size={18} color="#fff" />
              <Text style={styles.addBtnText}>Add Merchant</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* Live Metrics Bar */}
        <View style={styles.metricsBar}>
          <View style={styles.metricItem}>
            <Text style={styles.metricVal}>{merchants.length}</Text>
            <Text style={styles.metricLabel}>Total Merchants</Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <Text style={[styles.metricVal, { color: '#38BDF8' }]}>{totalShops}</Text>
            <Text style={styles.metricLabel}>Shops</Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <Text style={[styles.metricVal, { color: '#10B981' }]}>{totalRestaurants}</Text>
            <Text style={styles.metricLabel}>Restaurants</Text>
          </View>
          <View style={styles.metricDivider} />
          <View style={styles.metricItem}>
            <Text style={[styles.metricVal, { color: activeCount > 0 ? '#10B981' : Colors.error }]}>{activeCount}</Text>
            <Text style={styles.metricLabel}>Active / Open</Text>
          </View>
        </View>

        {/* Filter Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterBar} contentContainerStyle={{ gap: 8, paddingHorizontal: Spacing.base }}>
          {FILTER_TYPES.map((f) => (
            <TouchableOpacity
              key={f}
              onPress={() => setActiveFilter(f)}
              style={[styles.filterChip, activeFilter === f && styles.filterChipActive]}
            >
              <Text style={[styles.filterText, activeFilter === f && styles.filterTextActive]}>{f}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Search */}
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={16} color="rgba(255,255,255,0.4)" style={{ marginRight: 8 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search merchants, shops, categories, cuisine..."
            placeholderTextColor="rgba(255,255,255,0.4)"
            value={searchText}
            onChangeText={setSearchText}
          />
          {searchText.length > 0 && (
            <TouchableOpacity onPress={() => setSearchText('')}>
              <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.6)" />
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>

      {loading ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading Merchants from Firebase...</Text>
        </View>
      ) : (
        <FlatList
          data={filteredMerchants}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const isForceClosed = item.adminOverride === ADMIN_OVERRIDE.FORCE_CLOSE;
            const isForceOpen = item.adminOverride === ADMIN_OVERRIDE.FORCE_OPEN;
            const isOpen = isMerchantOpen(item);
            const isShop = item.businessType === BUSINESS_TYPES.SHOP || item.businessType === 'SHOP';
            const isGrocery = item.businessType === BUSINESS_TYPES.GROCERY || item.businessType === 'GROCERY' || (isShop && (item.category || '').toLowerCase().includes('grocery'));
            const isMeatEggs = item.businessType === BUSINESS_TYPES.MEAT_AND_EGGS || item.businessType === 'MEAT_AND_EGGS' || item.businessType === 'MEAT_EGGS';
            const isRestaurant = item.businessType === BUSINESS_TYPES.RESTAURANT || item.businessType === 'RESTAURANT';
            const productCount = allProducts.filter(p => p.merchantId === item.id).length;

            return (
              <View style={styles.merchantCard} id={`merchant-card-${item.id}`}>
                <View style={styles.merchantCardHeader}>
                  <View style={styles.merchantTypeTag}>
                    <Text style={styles.merchantTypeText}>
                      {isRestaurant ? '🍽️ RESTAURANT' : isMeatEggs ? '🥩 CHICKEN & MUTTON' : isGrocery ? '🛒 GROCERY' : isShop ? '🏪 SHOP' : '✨ LOCAL BUSINESS'}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                    {isForceClosed && (
                      <View style={[styles.statusBadge, { backgroundColor: 'rgba(239,68,68,0.2)' }]}>
                        <Text style={[styles.statusText, { color: Colors.error }]}>OVERRIDE CLOSED</Text>
                      </View>
                    )}
                    {isForceOpen && (
                      <View style={[styles.statusBadge, { backgroundColor: 'rgba(16,185,129,0.2)' }]}>
                        <Text style={[styles.statusText, { color: '#10B981' }]}>OVERRIDE OPEN</Text>
                      </View>
                    )}
                    {/* Live Open / Closed indicator */}
                    <View style={[styles.statusBadge, { backgroundColor: isOpen ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)' }]}>
                      <Text style={[styles.statusText, { color: isOpen ? '#10B981' : Colors.error }]}>
                        {isOpen ? '● Open Now' : '● Closed'}
                      </Text>
                    </View>
                    {/* Active/Inactive Status */}
                    <View style={[styles.statusBadge, { backgroundColor: item.status === 'active' ? 'rgba(56,189,248,0.15)' : 'rgba(100,116,139,0.2)' }]}>
                      <Text style={[styles.statusText, { color: item.status === 'active' ? '#38BDF8' : '#94A3B8' }]}>
                        {item.status === 'active' ? 'Active' : 'Inactive'}
                      </Text>
                    </View>
                  </View>
                </View>

                <View style={styles.merchantBody}>
                  <Text style={styles.merchantName}>{item.name}</Text>
                  <Text style={styles.merchantCategory}>
                    {item.category || (isShop ? 'General Retail' : isMeatEggs ? 'Fresh Meat & Poultry' : 'Food')} • {item.area || 'Rabkavi Banhatti'}
                    {!isRestaurant ? ` • 📦 ${productCount} items` : ` • 🍽️ ${productCount} dishes`}
                  </Text>
                  {isRestaurant && item.cuisine && (
                    <Text style={styles.merchantCuisine}>🍲 Cuisine: {item.cuisine}</Text>
                  )}
                  <Text style={styles.merchantTiming}>⏰ Timings: {item.openingTime || '09:00 AM'} - {item.closingTime || '09:00 PM'}</Text>
                  {item.address ? <Text style={styles.merchantAddress}>📍 {item.address}</Text> : null}
                  {item.phone && <Text style={styles.merchantPhone}>📞 +91 {item.phone}</Text>}
                </View>

                <View style={styles.merchantActions}>
                  {/* Dedicated Catalog Action Button for Shops, Grocery, Meat & Other Non-Restaurant Stores */}
                  {!isRestaurant && (
                    <TouchableOpacity
                      onPress={() => handleOpenCatalog(item)}
                      style={styles.catalogBtn}
                      activeOpacity={0.85}
                      id={`shop-catalog-btn-${item.id}`}
                    >
                      <LinearGradient colors={['#10B981', '#059669']} style={styles.catalogBtnGradient}>
                        <Ionicons name="cube-outline" size={13} color="#fff" />
                        <Text style={styles.catalogBtnText}>Catalog ({productCount})</Text>
                      </LinearGradient>
                    </TouchableOpacity>
                  )}

                  {/* Dedicated Menu Action Button for Restaurants */}
                  {isRestaurant && (
                    <TouchableOpacity
                      onPress={() => handleOpenCatalog(item)}
                      style={styles.catalogBtn}
                      activeOpacity={0.85}
                      id={`restaurant-menu-btn-${item.id}`}
                    >
                      <LinearGradient colors={['#10B981', '#059669']} style={styles.catalogBtnGradient}>
                        <Ionicons name="fast-food-outline" size={13} color="#fff" />
                        <Text style={styles.catalogBtnText}>Menu ({productCount})</Text>
                      </LinearGradient>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    onPress={() => handleToggleEmergency(item)}
                    style={styles.overrideBtn}
                    id={`shop-override-btn-${item.id}`}
                  >
                    <Ionicons name={isForceClosed ? "flash" : "power-outline"} size={13} color={isForceClosed ? '#10B981' : '#F59E0B'} />
                    <Text style={[styles.overrideText, { color: isForceClosed ? '#10B981' : '#F59E0B' }]}>
                      {isForceClosed ? 'Force Open' : 'Temp Close'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => openEditModal(item)}
                    style={styles.editBtn}
                    id={`shop-edit-btn-${item.id}`}
                  >
                    <Ionicons name="create-outline" size={14} color={Colors.primary} />
                    <Text style={styles.editText}>Edit</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={() => handleDeleteMerchant(item.id, item.name)}
                    style={styles.deleteBtn}
                    id={`shop-delete-btn-${item.id}`}
                  >
                    <Ionicons name="trash-outline" size={14} color={Colors.error} />
                    <Text style={styles.deleteText}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="storefront-outline" size={48} color="rgba(255,255,255,0.4)" />
              <Text style={styles.emptyTitle}>No merchants found.</Text>
              <Text style={styles.emptySub}>Click "+ Add Merchant" to register a local shop or restaurant.</Text>
            </View>
          }
        />
      )}

      {/* ─── 1. DYNAMIC ADD / EDIT MERCHANT MODAL ───────────────────────── */}
      <Modal
        visible={isModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setIsModalOpen(false)}
      >
        <View style={[styles.modalOverlay, isMobile ? styles.modalOverlayMobile : styles.modalOverlayDesktop]}>
          <View style={[styles.modalContent, isMobile ? styles.modalContentMobile : styles.modalContentDesktop]}>
            {/* Sticky Fixed Header */}
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, marginRight: 8 }}>
                <TouchableOpacity
                  onPress={() => setIsModalOpen(false)}
                  style={styles.modalBackBtn}
                  activeOpacity={0.7}
                  accessibilityLabel="Back to merchant list"
                  id="merchant-modal-back-btn"
                >
                  <Ionicons name="arrow-back" size={22} color="#fff" />
                </TouchableOpacity>
                <Text style={styles.modalHeaderTitle} numberOfLines={1}>
                  {editingMerchant ? 'Edit Merchant / Shop' : 'Add New Merchant / Shop'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsModalOpen(false)}
                style={styles.modalCloseBtn}
                activeOpacity={0.7}
                accessibilityLabel="Close merchant modal"
                id="merchant-modal-close-btn"
              >
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
            </View>

            {/* Independently Scrollable Form Body */}
            <ScrollView
              showsVerticalScrollIndicator={true}
              style={styles.modalBodyScroll}
              contentContainerStyle={styles.modalBodyContent}
              keyboardShouldPersistTaps="handled"
              bounces={false}
            >
              <Text style={styles.formSectionTitle}>1. Business Type Scoping</Text>
              <View style={styles.typeSelectorRow}>
                {[
                  { key: BUSINESS_TYPES.SHOP, label: '🏪 Local Shop' },
                  { key: BUSINESS_TYPES.GROCERY, label: '🛒 Grocery' },
                  { key: BUSINESS_TYPES.MEAT_AND_EGGS, label: '🥩 Chicken & Mutton' },
                  { key: BUSINESS_TYPES.RESTAURANT, label: '🍽️ Restaurant' },
                  { key: BUSINESS_TYPES.OTHER, label: '✨ Other Business' },
                ].map(t => (
                  <TouchableOpacity
                    key={t.key}
                    onPress={() => {
                      setBusinessType(t.key);
                      if (t.key === BUSINESS_TYPES.GROCERY) {
                        setCategory(GROCERY_CATEGORIES[0]);
                      } else if (t.key === BUSINESS_TYPES.MEAT_AND_EGGS) {
                        setCategory(MEAT_EGGS_CATEGORIES[0]);
                      } else if (t.key === BUSINESS_TYPES.SHOP) {
                        setCategory(SHOP_CATEGORIES[0]);
                      }
                    }}
                    style={[styles.typeChip, businessType === t.key && styles.typeChipActive]}
                  >
                    <Text style={[styles.typeText, businessType === t.key && styles.typeTextActive]}>{t.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.formSectionTitle}>2. Business Information</Text>
              <Text style={styles.inputLabel}>{businessType === BUSINESS_TYPES.RESTAURANT ? 'Restaurant Name *' : businessType === BUSINESS_TYPES.GROCERY ? 'Grocery / Supermarket Name *' : businessType === BUSINESS_TYPES.MEAT_AND_EGGS ? 'Chicken & Mutton Store Name *' : businessType === BUSINESS_TYPES.SHOP ? 'Shop Name *' : 'Business Name *'}</Text>
              <TextInput style={styles.formInput} placeholder="e.g. Fresh Chicken Centre / Mayura Mutton & Fish" placeholderTextColor="rgba(255,255,255,0.4)" value={name} onChangeText={setName} />

              {/* RENDER SHOP CATEGORIES WHEN BUSINESS_TYPE === SHOP */}
              {businessType === BUSINESS_TYPES.SHOP && (
                <>
                  <Text style={styles.inputLabel}>Shop Category *</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                    {SHOP_CATEGORIES.map(c => (
                      <TouchableOpacity
                        key={c}
                        onPress={() => setCategory(c)}
                        style={[styles.catChip, category === c && styles.catChipActive]}
                      >
                        <Text style={[styles.catText, category === c && styles.catTextActive]}>{c}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </>
              )}

              {/* RENDER GROCERY CATEGORIES WHEN BUSINESS_TYPE === GROCERY */}
              {businessType === BUSINESS_TYPES.GROCERY && (
                <>
                  <Text style={styles.inputLabel}>Grocery Category *</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                    {GROCERY_CATEGORIES.map(c => (
                      <TouchableOpacity
                        key={c}
                        onPress={() => setCategory(c)}
                        style={[styles.catChip, category === c && styles.catChipActive]}
                      >
                        <Text style={[styles.catText, category === c && styles.catTextActive]}>{c}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </>
              )}

              {/* RENDER CHICKEN & MUTTON CATEGORIES WHEN BUSINESS_TYPE === MEAT_AND_EGGS */}
              {businessType === BUSINESS_TYPES.MEAT_AND_EGGS && (
                <>
                  <Text style={styles.inputLabel}>Chicken & Mutton Category *</Text>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                    {MEAT_EGGS_CATEGORIES.map(c => (
                      <TouchableOpacity
                        key={c}
                        onPress={() => setCategory(c)}
                        style={[styles.catChip, category === c && styles.catChipActive]}
                      >
                        <Text style={[styles.catText, category === c && styles.catTextActive]}>{c}</Text>
                      </TouchableOpacity>
                    ))}
                  </ScrollView>
                </>
              )}

              {/* MANDATORY STORE / BUSINESS IMAGE UPLOAD FOR ALL BUSINESS TYPES */}
              <Text style={styles.inputLabel}>Store / Business Image *</Text>
              <View style={styles.imageUploadContainer}>
                {merchantImage ? (
                  <View style={styles.imagePreviewRow}>
                    <Image source={{ uri: merchantImage }} style={styles.uploadedImagePreview} resizeMode="cover" />
                    <View style={{ flex: 1, gap: 8, justifyContent: 'center' }}>
                      <TouchableOpacity
                        onPress={handlePickMerchantImage}
                        disabled={uploadingMerchantImage}
                        style={styles.replaceImageBtn}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="camera-outline" size={14} color="#fff" />
                        <Text style={styles.replaceImageBtnText}>Change Image</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => {
                          setMerchantImage('');
                          setLogo('');
                        }}
                        style={styles.removeImageBtn}
                        activeOpacity={0.7}
                      >
                        <Ionicons name="trash-outline" size={13} color={Colors.error} />
                        <Text style={styles.removeImageBtnText}>Remove Image</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity
                    onPress={handlePickMerchantImage}
                    disabled={uploadingMerchantImage}
                    style={styles.uploadImageCard}
                    activeOpacity={0.8}
                  >
                    {uploadingMerchantImage ? (
                      <View style={{ alignItems: 'center', gap: 6, paddingVertical: 10 }}>
                        <ActivityIndicator size="small" color={Colors.primary} />
                        <Text style={styles.uploadingText}>Compressing & uploading to Firebase...</Text>
                      </View>
                    ) : (
                      <View style={{ alignItems: 'center', gap: 6, paddingVertical: 8 }}>
                        <View style={styles.uploadIconCircle}>
                          <Ionicons name="cloud-upload-outline" size={22} color={Colors.primary} />
                        </View>
                        <Text style={styles.uploadCardTitle}>Upload Store / Business Image *</Text>
                        <Text style={styles.uploadCardSub}>JPG, PNG, WebP • Mandatory for store registration</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                )}
              </View>

              <Text style={styles.inputLabel}>Phone Number</Text>
              <TextInput style={styles.formInput} placeholder="e.g. 9876543210" placeholderTextColor="rgba(255,255,255,0.4)" keyboardType="phone-pad" value={phone} onChangeText={setPhone} />

              <LocationField
                label="Full Address & Location"
                value={address}
                latitude={latitude}
                longitude={longitude}
                onChangeText={setAddress}
                onLocationSelected={(loc) => {
                  setAddress(loc.formattedAddress || loc.address || address);
                  if (loc.area) setArea(loc.area);
                  if (loc.city) setCity(loc.city);
                  if (loc.latitude != null && loc.longitude != null) {
                    setLatitude(Number(loc.latitude));
                    setLongitude(Number(loc.longitude));
                  }
                }}
                placeholder="Enter street address, shop number, or select on map"
                required
                testID="admin-merchant-location"
              />

              <View style={{ flexDirection: 'row', gap: 12 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Opening Time</Text>
                  <TextInput style={styles.formInput} value={openingTime} onChangeText={setOpeningTime} placeholder="09:00 AM" placeholderTextColor="rgba(255,255,255,0.4)" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Closing Time</Text>
                  <TextInput style={styles.formInput} value={closingTime} onChangeText={setClosingTime} placeholder="09:00 PM" placeholderTextColor="rgba(255,255,255,0.4)" />
                </View>
              </View>

              {/* 3. OPERATING STATUS & OVERRIDE CONTROLS */}
              <Text style={styles.formSectionTitle}>3. Operating Status & Emergency Controls</Text>
              <Text style={styles.inputLabel}>Operating Status</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
                <TouchableOpacity
                  onPress={() => setIsActiveStatus(true)}
                  style={[styles.typeChip, isActiveStatus && { backgroundColor: '#10B981' }]}
                >
                  <Text style={[styles.typeText, isActiveStatus && { color: '#fff', fontFamily: FontFamily.bold }]}>● Active Status</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setIsActiveStatus(false)}
                  style={[styles.typeChip, !isActiveStatus && { backgroundColor: Colors.error }]}
                >
                  <Text style={[styles.typeText, !isActiveStatus && { color: '#fff', fontFamily: FontFamily.bold }]}>● Inactive / Closed</Text>
                </TouchableOpacity>
              </View>

              <Text style={styles.inputLabel}>Emergency / Temporary Override</Text>
              <View style={{ flexDirection: 'row', gap: 6, marginBottom: 12 }}>
                {[
                  { key: ADMIN_OVERRIDE.NONE, label: 'Normal Hours' },
                  { key: ADMIN_OVERRIDE.FORCE_OPEN, label: 'Force Open' },
                  { key: ADMIN_OVERRIDE.FORCE_CLOSE, label: 'Force Close' },
                ].map(o => (
                  <TouchableOpacity
                    key={o.key}
                    onPress={() => setAdminOverride(o.key)}
                    style={[styles.catChip, adminOverride === o.key && styles.catChipActive]}
                  >
                    <Text style={[styles.catText, adminOverride === o.key && styles.catTextActive]}>{o.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={{ marginTop: 10, marginBottom: 8 }}>
                <Text style={styles.inputLabel}>Custom Banner Image</Text>
                <ImageUploader
                  value={banner}
                  onChangeImage={(url) => setBanner(url)}
                  folder="merchants"
                  presetKey="BANNER"
                  label=""
                  hint="Upload Banner Image (JPG, PNG, WebP • 1200x500)"
                  testID="merchant-custom-banner-uploader"
                />
              </View>

              {/* RENDER RESTAURANT SPECIFIC FIELDS ONLY WHEN BUSINESS_TYPE === RESTAURANT */}
              {businessType === BUSINESS_TYPES.RESTAURANT && (
                <>
                  <Text style={[styles.formSectionTitle, { color: Colors.primary }]}>4. Restaurant Cuisine & Operations</Text>

                  <Text style={styles.inputLabel}>Cuisine Selections</Text>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {CUISINE_OPTIONS.map(c => {
                      const isSelected = Array.isArray(selectedCuisines) && selectedCuisines.includes(c);
                      return (
                        <TouchableOpacity
                          key={c}
                          onPress={() => toggleCuisineSelection(c)}
                          style={[styles.cuisineChip, isSelected && styles.cuisineChipActive]}
                        >
                          <Text style={[styles.cuisineText, isSelected && styles.cuisineTextActive]}>{c}</Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                    <TextInput
                      style={[styles.formInput, { flex: 1, marginBottom: 0 }]}
                      placeholder="Add custom cuisine..."
                      placeholderTextColor="rgba(255,255,255,0.4)"
                      value={customCuisineInput}
                      onChangeText={setCustomCuisineInput}
                    />
                    <TouchableOpacity onPress={handleAddCustomCuisine} style={styles.addCuisineBtn}>
                      <Text style={styles.addCuisineText}>+ Add</Text>
                    </TouchableOpacity>
                  </View>

                  <View style={{ flexDirection: 'row', gap: 12 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Average Prep Time</Text>
                      <TextInput style={styles.formInput} value={prepTime} onChangeText={setPrepTime} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.inputLabel}>Minimum Order (₹)</Text>
                      <TextInput style={styles.formInput} keyboardType="numeric" value={minOrder} onChangeText={setMinOrder} />
                    </View>
                  </View>
                </>
              )}

              <View style={{ height: 30 }} />
            </ScrollView>

            {/* Sticky Modal Action Footer */}
            <View style={styles.modalFooter}>
              <TouchableOpacity
                onPress={() => setIsModalOpen(false)}
                style={styles.cancelBtn}
                activeOpacity={0.8}
                id="merchant-modal-cancel-btn"
              >
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSaveMerchant}
                disabled={savingMerchant || uploadingMerchantImage}
                style={styles.saveBtn}
                activeOpacity={0.85}
                id="merchant-modal-save-btn"
              >
                <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.saveBtnGradient}>
                  {savingMerchant ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.saveBtnText}>{editingMerchant ? 'Update Merchant' : 'Save Merchant'}</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── 2. DEDICATED SHOP / RESTAURANT CATALOG MODAL ───────────────── */}
      <Modal visible={isCatalogModalOpen} animationType="slide" transparent>
        <View style={[styles.modalOverlay, isMobile ? styles.modalOverlayMobile : styles.modalOverlayDesktop]}>
          <View style={[styles.modalContent, isMobile ? styles.modalContentMobile : [styles.modalContentDesktop, { maxWidth: 750 }]]}>
            {/* Modal Header */}
            {(() => {
              const isRestModal = activeCatalogMerchant?.businessType === BUSINESS_TYPES.RESTAURANT;
              const merchantProducts = allProducts.filter(p => p.merchantId === activeCatalogMerchant?.id);

              return (
                <>
                  <View style={styles.modalHeader}>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={styles.modalHeaderTitle} numberOfLines={1}>
                          {isRestModal ? '🍽️ ' : '🏪 '}
                          {activeCatalogMerchant?.name || (isRestModal ? 'Restaurant Menu' : 'Shop Catalog')}
                        </Text>
                        <View style={[styles.statusBadge, { backgroundColor: 'rgba(16,185,129,0.15)' }]}>
                          <Text style={[styles.statusText, { color: '#10B981' }]}>
                            {merchantProducts.length} {isRestModal ? 'Dishes' : 'Items'}
                          </Text>
                        </View>
                      </View>
                      <Text style={{ color: 'rgba(255,255,255,0.5)', fontSize: 11, marginTop: 2 }}>
                        {isRestModal ? (activeCatalogMerchant?.cuisine || 'Food & Dining') : (activeCatalogMerchant?.category || 'Retail Shop')} • {activeCatalogMerchant?.area || 'Rabkavi Banhatti'}
                      </Text>
                    </View>

                    <TouchableOpacity
                      onPress={() => setIsCatalogModalOpen(false)}
                      style={{ padding: 4 }}
                      id="close-catalog-modal-btn"
                    >
                      <Ionicons name="close" size={24} color="#fff" />
                    </TouchableOpacity>
                  </View>

                  {/* Catalog Sub-header: Search + Add Product Button */}
                  <View style={styles.catalogSubHeader}>
                    <View style={styles.catalogSearchBox}>
                      <Ionicons name="search" size={15} color="rgba(255,255,255,0.4)" style={{ marginRight: 6 }} />
                      <TextInput
                        style={styles.catalogSearchInput}
                        placeholder={isRestModal ? "Search dishes in this menu..." : "Search products in this shop..."}
                        placeholderTextColor="rgba(255,255,255,0.4)"
                        value={catalogSearchText}
                        onChangeText={setCatalogSearchText}
                      />
                      {catalogSearchText.length > 0 && (
                        <TouchableOpacity onPress={() => setCatalogSearchText('')}>
                          <Ionicons name="close-circle" size={14} color="rgba(255,255,255,0.6)" />
                        </TouchableOpacity>
                      )}
                    </View>

                    <TouchableOpacity
                      onPress={() => {
                        if (isRestModal) {
                          openAddFoodModal(activeCatalogMerchant?.id);
                        } else {
                          handleOpenAddProduct();
                        }
                      }}
                      style={styles.addProductBtn}
                      activeOpacity={0.85}
                      id="open-add-product-modal-btn"
                    >
                      <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.addProductBtnGradient}>
                        <Ionicons name="add-circle-outline" size={16} color="#fff" />
                        <Text style={styles.addProductBtnText}>{isRestModal ? '+ Add Dish' : '+ Add Product'}</Text>
                      </LinearGradient>
                    </TouchableOpacity>
                  </View>
                </>
              );
            })()}

            {/* Products List */}
            <FlatList
              data={allProducts.filter(p => {
                if (p.merchantId !== activeCatalogMerchant?.id) return false;
                if (!catalogSearchText) return true;
                const q = catalogSearchText.toLowerCase();
                return (p.name && p.name.toLowerCase().includes(q)) ||
                       (p.category && p.category.toLowerCase().includes(q)) ||
                       (p.description && p.description.toLowerCase().includes(q));
              })}
              keyExtractor={item => item.id}
              contentContainerStyle={{ padding: Spacing.base, gap: 10 }}
              renderItem={({ item }) => {
                const isAvail = item.availability === PRODUCT_AVAILABILITY.AVAILABLE || (item.availability !== PRODUCT_AVAILABILITY.OUT_OF_STOCK && item.isAvailable !== false);
                const isActive = (item.status ? item.status === 'active' : true) && item.isActive !== false && item.availability !== 'Disabled';
                const selling = item.finalPrice || item.price || 0;
                const mrp = item.mrp || item.originalPrice || selling;
                const hasDiscount = mrp > selling;
                const isVeg = item.foodType === 'VEG' || item.foodType === 'VEGAN' || item.foodType === 'JAIN' || item.isVeg;
                const isFood = item.productType === PRODUCT_TYPES.FOOD || activeCatalogMerchant?.businessType === BUSINESS_TYPES.RESTAURANT;

                return (
                  <View style={styles.catalogItemCard} id={`catalog-item-${item.id}`}>
                    <View style={{ flexDirection: 'row', gap: 12 }}>
                      {/* Product Thumbnail */}
                      <View style={styles.catalogThumbWrap}>
                        {item.image ? (
                          <Image source={{ uri: item.image }} style={styles.catalogThumb} resizeMode="cover" />
                        ) : (
                          <View style={[styles.catalogThumb, styles.catalogThumbFallback]}>
                            <Ionicons name={isFood ? "fast-food-outline" : "cube-outline"} size={24} color="rgba(255,255,255,0.4)" />
                          </View>
                        )}
                      </View>

                      {/* Product Details */}
                      <View style={{ flex: 1, gap: 2 }}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                            {isFood && (
                              <View style={[styles.vegBadgeIcon, { borderColor: isVeg ? '#10B981' : '#EF4444' }]}>
                                <View style={[styles.vegBadgeDot, { backgroundColor: isVeg ? '#10B981' : '#EF4444' }]} />
                              </View>
                            )}
                            <Text style={styles.catalogItemName} numberOfLines={1}>{item.name}</Text>
                          </View>
                          <Text style={styles.catalogItemId}>ID: {item.id.slice(-6)}</Text>
                        </View>

                        <Text style={styles.catalogItemMeta}>
                          {item.category || (isFood ? 'Main Course' : 'General')} {item.unit ? `• ${item.unit}` : ''}
                        </Text>

                        {item.description ? (
                          <Text style={styles.catalogItemDesc} numberOfLines={2}>{item.description}</Text>
                        ) : null}

                        {/* Price & Stock Row */}
                        <View style={styles.catalogPriceRow}>
                          <Text style={styles.catalogSellPrice}>₹{selling}</Text>
                          {hasDiscount && (
                            <Text style={styles.catalogMrpPrice}>MRP ₹{mrp}</Text>
                          )}
                          {item.discount > 0 && (
                            <View style={styles.catalogDiscBadge}>
                              <Text style={styles.catalogDiscText}>{item.discount}% OFF</Text>
                            </View>
                          )}
                          <Text style={styles.catalogStockText}>Stock: {item.stock !== undefined ? item.stock : 100}</Text>
                        </View>
                      </View>
                    </View>

                    {/* Actions & Toggles Row */}
                    <View style={styles.catalogItemActions}>
                      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                        {/* Quick Availability Toggle Button */}
                        <TouchableOpacity
                          onPress={() => handleToggleProductAvail(item)}
                          style={[styles.quickAvailBtn, { backgroundColor: isAvail ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)' }]}
                          id={`toggle-avail-btn-${item.id}`}
                        >
                          <View style={[styles.availDot, { backgroundColor: isAvail ? '#10B981' : Colors.error }]} />
                          <Text style={[styles.quickAvailText, { color: isAvail ? '#10B981' : Colors.error }]}>
                            {isAvail ? 'In Stock' : 'Out of Stock'}
                          </Text>
                        </TouchableOpacity>

                        {/* Quick Active Status Toggle */}
                        <TouchableOpacity
                          onPress={() => handleToggleProductStatus(item)}
                          style={[
                            styles.quickStatusBtn,
                            {
                              backgroundColor: isActive ? 'rgba(56,189,248,0.15)' : 'rgba(245,158,11,0.15)',
                              borderColor: isActive ? 'rgba(56,189,248,0.35)' : 'rgba(245,158,11,0.35)',
                              borderWidth: 1,
                            }
                          ]}
                          id={`toggle-status-btn-${item.id}`}
                          activeOpacity={0.7}
                        >
                          <Ionicons
                            name={isActive ? "checkmark-circle" : "eye-off-outline"}
                            size={12}
                            color={isActive ? "#38BDF8" : "#F59E0B"}
                            style={{ marginRight: 4 }}
                          />
                          <Text style={[styles.quickStatusText, { color: isActive ? '#38BDF8' : '#F59E0B' }]}>
                            {isActive ? 'Active' : 'Disabled'}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
                        <TouchableOpacity
                          onPress={() => {
                            if (isFood) {
                              openEditFoodModal(item);
                            } else {
                              handleOpenEditProduct(item);
                            }
                          }}
                          style={styles.catalogEditBtn}
                          id={`edit-prod-btn-${item.id}`}
                        >
                          <Ionicons name="create-outline" size={13} color={Colors.primary} />
                          <Text style={styles.catalogEditText}>Edit</Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          onPress={() => handleDeleteProduct(item.id, item.name)}
                          style={styles.catalogDeleteBtn}
                          id={`delete-prod-btn-${item.id}`}
                        >
                          <Ionicons name="trash-outline" size={13} color={Colors.error} />
                          <Text style={styles.catalogDeleteText}>Delete</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                );
              }}
              ListEmptyComponent={
                <View style={styles.catalogEmptyBox}>
                  <Ionicons name="basket-outline" size={42} color="rgba(255,255,255,0.3)" />
                  <Text style={styles.catalogEmptyTitle}>
                    {activeCatalogMerchant?.businessType === BUSINESS_TYPES.RESTAURANT ? 'No dishes found in this menu' : 'No products found in this shop'}
                  </Text>
                  <Text style={styles.catalogEmptySub}>
                    Click {activeCatalogMerchant?.businessType === BUSINESS_TYPES.RESTAURANT ? '"+ Add Dish"' : '"+ Add Product"'} to add the first item.
                  </Text>
                </View>
              }
            />

            {/* Catalog Modal Footer */}
            <View style={styles.catalogModalFooter}>
              <TouchableOpacity
                onPress={() => setIsCatalogModalOpen(false)}
                style={styles.catalogCloseBtn}
              >
                <Text style={styles.catalogCloseBtnText}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─── 3. RESTAURANT EDIT / ADD FOOD ITEM MODAL (EXACT IMG2 MATCH) ── */}
      {showFoodModal && (
        <Modal visible transparent animationType="fade" onRequestClose={() => setShowFoodModal(false)}>
          <View style={styles.fullModalOverlay}>
            <View style={styles.formModalCard}>
              <View style={styles.formModalHeader}>
                <Text style={styles.formModalTitle}>{editingDish ? 'Edit Food Item' : 'Add New Food Item'}</Text>
                <TouchableOpacity onPress={() => setShowFoodModal(false)} style={styles.closeCircle}>
                  <Ionicons name="close" size={16} color="#fff" />
                </TouchableOpacity>
              </View>

              <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
                {/* Dish Photo Picker */}
                <TouchableOpacity onPress={handlePickDishImage} style={styles.formImagePicker} activeOpacity={0.8}>
                  {dishImage ? (
                    <Image source={{ uri: dishImage }} style={styles.formPreviewImage} />
                  ) : (
                    <View style={{ alignItems: 'center', gap: 4 }}>
                      <Ionicons name="fast-food-outline" size={24} color={Colors.primary} />
                      <Text style={styles.formImagePickerText}>{compressingDishImage ? 'Compressing...' : 'Upload & Compress Dish Photo'}</Text>
                    </View>
                  )}
                </TouchableOpacity>

                <Text style={styles.inputLabel}>Restaurant / Merchant *</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
                  {merchants.filter(m => m.businessType === BUSINESS_TYPES.RESTAURANT).map(r => (
                    <TouchableOpacity
                      key={r.id}
                      onPress={() => setDishRestaurantId(r.id)}
                      style={[styles.radioChip, dishRestaurantId === r.id && styles.radioChipSelected]}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.radioChipText, dishRestaurantId === r.id && styles.radioChipTextSelected]}>{r.name}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <Text style={styles.inputLabel}>Dish Name *</Text>
                <TextInput
                  style={styles.modalTextInput}
                  placeholder="e.g. Special Chicken Dum Biryani"
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  value={dishName}
                  onChangeText={setDishName}
                />

                <Text style={styles.inputLabel}>Category *</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
                  {['Main Course', 'Starters', 'Biryani', 'Fast Food', 'Beverages', 'Desserts', 'Breads', 'Chinese', 'Snacks'].map(cat => (
                    <TouchableOpacity
                      key={cat}
                      onPress={() => setDishCategory(cat)}
                      style={[styles.radioChip, dishCategory === cat && styles.radioChipSelected]}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.radioChipText, dishCategory === cat && styles.radioChipTextSelected]}>{cat}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Price in ₹ *</Text>
                    <TextInput
                      style={styles.modalTextInput}
                      placeholder="250"
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      keyboardType="numeric"
                      value={dishPrice}
                      onChangeText={setDishPrice}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Discount (%)</Text>
                    <TextInput
                      style={styles.modalTextInput}
                      placeholder="0"
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      keyboardType="numeric"
                      value={dishDiscount}
                      onChangeText={setDishDiscount}
                    />
                  </View>
                </View>

                <Text style={styles.inputLabel}>Food Type</Text>
                <View style={{ flexDirection: 'row', gap: 6, marginBottom: 8 }}>
                  {FOOD_TYPE_OPTIONS.map(opt => (
                    <TouchableOpacity
                      key={opt.key}
                      onPress={() => setDishFoodType(opt.key)}
                      style={[styles.foodTypePill, dishFoodType === opt.key && { backgroundColor: opt.color + '25', borderColor: opt.color }]}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.foodTypePillText, { color: opt.color }]}>{opt.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Serving Size / Quantity</Text>
                    <TextInput
                      style={styles.modalTextInput}
                      placeholder="e.g. 250 gm, 1 Plate, 1 Pc"
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      value={dishUnit}
                      onChangeText={setDishUnit}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Prep Time</Text>
                    <TextInput
                      style={styles.modalTextInput}
                      placeholder="20 min"
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      value={dishPrepTime}
                      onChangeText={setDishPrepTime}
                    />
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Initial Stock</Text>
                    <TextInput
                      style={styles.modalTextInput}
                      placeholder="100"
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      keyboardType="numeric"
                      value={dishStock}
                      onChangeText={setDishStock}
                    />
                  </View>
                </View>

                <Text style={styles.inputLabel}>Description</Text>
                <TextInput
                  style={[styles.modalTextInput, { height: 55 }]}
                  multiline
                  placeholder="Ingredients, serving size, preparation notes..."
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  value={dishDescription}
                  onChangeText={setDishDescription}
                />

                <View style={{ flexDirection: 'row', gap: 16, marginTop: 4 }}>
                  <TouchableOpacity onPress={() => setDishIsFeatured(!dishIsFeatured)} style={styles.checkboxRow} activeOpacity={0.8}>
                    <Ionicons name={dishIsFeatured ? 'checkbox' : 'square-outline'} size={16} color={dishIsFeatured ? Colors.primary : 'rgba(255,255,255,0.4)'} />
                    <Text style={styles.checkboxLabel}>Featured Item</Text>
                  </TouchableOpacity>
                  <TouchableOpacity onPress={() => setDishIsPopular(!dishIsPopular)} style={styles.checkboxRow} activeOpacity={0.8}>
                    <Ionicons name={dishIsPopular ? 'checkbox' : 'square-outline'} size={16} color={dishIsPopular ? Colors.primary : 'rgba(255,255,255,0.4)'} />
                    <Text style={styles.checkboxLabel}>Popular Item</Text>
                  </TouchableOpacity>
                </View>
              </ScrollView>

              <View style={styles.formModalActions}>
                <TouchableOpacity onPress={() => setShowFoodModal(false)} style={styles.cancelBtn} activeOpacity={0.8}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleSaveFoodItem} disabled={savingDish} style={styles.saveBtn} activeOpacity={0.8}>
                  <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.saveBtnGradient}>
                    {savingDish ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.saveBtnText}>Save Food Item</Text>}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* ─── 4. ADD / EDIT LOCAL SHOP PRODUCT MODAL ───────────────────── */}
      <Modal
        visible={isProductModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setIsProductModalOpen(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { maxHeight: '90%' }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingProduct ? 'Edit Product' : 'Add Product to Catalog'}
              </Text>
              <TouchableOpacity onPress={() => setIsProductModalOpen(false)} style={{ padding: 4 }}>
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: Spacing.base }} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Product Name *</Text>
              <TextInput
                style={styles.formInput}
                placeholder="e.g. 9W LED Energy Saver Bulb"
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={prodName}
                onChangeText={setProdName}
              />

              <Text style={styles.inputLabel}>Category *</Text>
              {(activeCatalogMerchant?.businessType === BUSINESS_TYPES.MEAT_AND_EGGS ||
                activeCatalogMerchant?.businessType === 'MEAT_AND_EGGS' ||
                activeCatalogMerchant?.businessType === 'MEAT_EGGS' ||
                (activeCatalogMerchant?.id && (activeCatalogMerchant.id.startsWith('mch_meat_') || activeCatalogMerchant.id.startsWith('meat_')))) ? (
                <View style={{ marginBottom: 10 }}>
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 4 }}>
                    {MEAT_EGGS_CATEGORIES.map((cat) => {
                      const isSelected = prodCategory === cat;
                      return (
                        <TouchableOpacity
                          key={cat}
                          onPress={() => setProdCategory(cat)}
                          style={[
                            styles.catChip,
                            isSelected && styles.catChipActive,
                            { paddingHorizontal: 12, paddingVertical: 7, borderRadius: BorderRadius.full }
                          ]}
                          activeOpacity={0.8}
                          id={`cat-chip-${cat.replace(/[^a-zA-Z0-9]/g, '-')}`}
                        >
                          <Text style={[styles.catText, isSelected && styles.catTextActive]}>
                            {cat}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </ScrollView>
                </View>
              ) : (
                <TextInput
                  style={styles.formInput}
                  placeholder="e.g. Electrical, Hardware, Clothing, Daily Staples"
                  placeholderTextColor="rgba(255,255,255,0.4)"
                  value={prodCategory}
                  onChangeText={setProdCategory}
                />
              )}

              <Text style={styles.inputLabel}>Description / Details</Text>
              <TextInput
                style={[styles.formInput, { height: 60, textAlignVertical: 'top' }]}
                placeholder="e.g. Pack of 2, 6500K B22 base with 1 year warranty."
                placeholderTextColor="rgba(255,255,255,0.4)"
                multiline
                value={prodDescription}
                onChangeText={setProdDescription}
              />

              <Text style={styles.inputLabel}>Unit / Pack Size</Text>
              <TextInput
                style={styles.formInput}
                placeholder="e.g. Pack of 2 / 1 Piece / 1 kg"
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={prodUnit}
                onChangeText={setProdUnit}
              />

              <Text style={styles.formSectionTitle}>Pricing & Inventory</Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>MRP (₹)</Text>
                  <TextInput
                    style={styles.formInput}
                    keyboardType="numeric"
                    placeholder="240"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    value={prodMrp}
                    onChangeText={handleMrpChange}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Selling Price * (₹)</Text>
                  <TextInput
                    style={styles.formInput}
                    keyboardType="numeric"
                    placeholder="170"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    value={prodSellingPrice}
                    onChangeText={handleSellingPriceChange}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Discount (%)</Text>
                  <TextInput
                    style={styles.formInput}
                    keyboardType="numeric"
                    placeholder="29"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    value={prodDiscount}
                    onChangeText={handleDiscountChange}
                  />
                </View>
              </View>

              <View style={{ flexDirection: 'row', gap: 10, marginBottom: 4 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Stock Quantity</Text>
                  <TextInput
                    style={styles.formInput}
                    keyboardType="numeric"
                    placeholder="100"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    value={prodStock}
                    onChangeText={setProdStock}
                  />
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Stock Availability</Text>
                  <TouchableOpacity
                    onPress={() => setProdAvailability(prodAvailability === PRODUCT_AVAILABILITY.AVAILABLE ? PRODUCT_AVAILABILITY.OUT_OF_STOCK : PRODUCT_AVAILABILITY.AVAILABLE)}
                    style={[styles.formInput, { justifyContent: 'center', alignItems: 'center', backgroundColor: prodAvailability === PRODUCT_AVAILABILITY.AVAILABLE ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)' }]}
                    id="form-toggle-avail-btn"
                  >
                    <Text style={{ color: prodAvailability === PRODUCT_AVAILABILITY.AVAILABLE ? '#10B981' : Colors.error, fontFamily: FontFamily.bold, fontSize: 11 }}>
                      {prodAvailability === PRODUCT_AVAILABILITY.AVAILABLE ? '✓ In Stock' : '✗ Out of Stock'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Catalog Status</Text>
                  <TouchableOpacity
                    onPress={() => setProdStatus(prodStatus === 'active' ? 'inactive' : 'active')}
                    style={[styles.formInput, { justifyContent: 'center', alignItems: 'center', backgroundColor: prodStatus === 'active' ? 'rgba(56,189,248,0.15)' : 'rgba(245,158,11,0.15)' }]}
                    id="form-toggle-status-btn"
                  >
                    <Text style={{ color: prodStatus === 'active' ? '#38BDF8' : '#F59E0B', fontFamily: FontFamily.bold, fontSize: 11 }}>
                      {prodStatus === 'active' ? '✓ Active' : '⊘ Disabled'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Product Photo Upload & Preview Section */}
              <Text style={styles.inputLabel}>Product Photo / Image</Text>
              <View style={styles.imageUploadContainer}>
                {prodImage ? (
                  <View style={styles.imagePreviewRow}>
                    <Image source={{ uri: prodImage }} style={styles.uploadedImagePreview} resizeMode="cover" />
                    <View style={{ flex: 1, gap: 8, justifyContent: 'center' }}>
                      <TouchableOpacity
                        onPress={handlePickProductImage}
                        disabled={uploadingProdImage}
                        style={styles.replaceImageBtn}
                        id="replace-prod-img-btn"
                      >
                        {uploadingProdImage ? (
                          <ActivityIndicator size="small" color="#fff" />
                        ) : (
                          <>
                            <Ionicons name="camera-reverse-outline" size={15} color="#fff" />
                            <Text style={styles.replaceImageBtnText}>Change Photo</Text>
                          </>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => setProdImage('')}
                        style={styles.removeImageBtn}
                        id="remove-prod-img-btn"
                      >
                        <Ionicons name="trash-outline" size={13} color={Colors.error} />
                        <Text style={styles.removeImageBtnText}>Remove Photo</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <TouchableOpacity
                    onPress={handlePickProductImage}
                    disabled={uploadingProdImage}
                    style={styles.uploadImageCard}
                    activeOpacity={0.8}
                    id="upload-prod-img-btn"
                  >
                    {uploadingProdImage ? (
                      <View style={{ alignItems: 'center', gap: 6 }}>
                        <ActivityIndicator size="small" color={Colors.primary} />
                        <Text style={styles.uploadingText}>Optimizing & Uploading Image...</Text>
                      </View>
                    ) : (
                      <View style={{ alignItems: 'center', gap: 6 }}>
                        <View style={styles.uploadIconCircle}>
                          <Ionicons name="cloud-upload-outline" size={22} color={Colors.primary} />
                        </View>
                        <Text style={styles.uploadCardTitle}>Click to Upload Product Image</Text>
                        <Text style={styles.uploadCardSub}>PNG, JPG, WebP up to 10MB (Auto-compressed)</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                )}

                {/* Direct URL input fallback */}
                <TextInput
                  style={[styles.formInput, { fontSize: 11, height: 36, marginTop: 6 }]}
                  placeholder="Or paste direct image URL (https://...)"
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  value={prodImage}
                  onChangeText={setProdImage}
                />
              </View>

              <View style={{ height: 20 }} />
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity onPress={() => setIsProductModalOpen(false)} style={styles.cancelBtn}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={handleSaveProduct} disabled={savingProduct || uploadingProdImage} style={styles.saveBtn}>
                <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.saveBtnGradient}>
                  {savingProduct ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <Text style={styles.saveBtnText}>{editingProduct ? 'Update Product' : 'Save Product'}</Text>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F0F23' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  brandingText: { color: Colors.primary, fontFamily: FontFamily.semiBold, fontSize: 10 },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#fff' },

  addBtn: { borderRadius: BorderRadius.md, overflow: 'hidden' },
  addBtnGradient: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8 },
  addBtnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 11 },

  metricsBar: { flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', backgroundColor: '#181830', marginHorizontal: Spacing.base, marginBottom: Spacing.xs, paddingVertical: 8, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  metricItem: { alignItems: 'center' },
  metricVal: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 14 },
  metricLabel: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.medium, fontSize: 10, marginTop: 1 },
  metricDivider: { width: 1, height: 20, backgroundColor: 'rgba(255,255,255,0.1)' },

  filterBar: { marginVertical: Spacing.xs },
  filterChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: BorderRadius.full, backgroundColor: '#181830', borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  filterChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  filterText: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.medium, fontSize: 11 },
  filterTextActive: { color: '#fff', fontFamily: FontFamily.bold },

  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#181830', marginHorizontal: Spacing.base, marginVertical: Spacing.xs, paddingHorizontal: 12, borderRadius: BorderRadius.md, height: 38, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  searchInput: { flex: 1, color: '#fff', fontFamily: FontFamily.regular, fontSize: FontSize.xs },

  listContent: { padding: Spacing.base, gap: Spacing.md, paddingBottom: 100 },
  merchantCard: { backgroundColor: '#181830', borderRadius: BorderRadius.lg, padding: Spacing.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  merchantCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  merchantTypeTag: { backgroundColor: 'rgba(255,107,53,0.15)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 4 },
  merchantTypeText: { color: Colors.primary, fontFamily: FontFamily.bold, fontSize: 10 },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: BorderRadius.full },
  statusText: { fontFamily: FontFamily.bold, fontSize: 10 },

  merchantBody: { gap: 3 },
  merchantName: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.base },
  merchantCategory: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.medium, fontSize: 11 },
  merchantCuisine: { color: '#38BDF8', fontFamily: FontFamily.regular, fontSize: 11 },
  merchantTiming: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: 11 },
  merchantAddress: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: 11 },
  merchantPhone: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.medium, fontSize: 11 },

  merchantActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 10, paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)', alignItems: 'center', flexWrap: 'wrap' },
  catalogBtn: { borderRadius: BorderRadius.sm, overflow: 'hidden' },
  catalogBtnGradient: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6 },
  catalogBtnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 11 },

  overrideBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: BorderRadius.sm, backgroundColor: 'rgba(255,255,255,0.05)' },
  overrideText: { fontFamily: FontFamily.bold, fontSize: 10 },
  editBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: BorderRadius.sm, backgroundColor: 'rgba(255,107,53,0.15)' },
  editText: { color: Colors.primary, fontFamily: FontFamily.bold, fontSize: 11 },
  deleteBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, borderRadius: BorderRadius.sm, backgroundColor: 'rgba(239,68,68,0.15)' },
  deleteText: { color: Colors.error, fontFamily: FontFamily.bold, fontSize: 11 },

  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 80, gap: 12 },
  loadingText: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.medium, fontSize: 12 },

  emptyState: { backgroundColor: '#181830', borderRadius: BorderRadius.lg, padding: 30, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  emptyText: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.medium, fontSize: FontSize.sm },
  emptyTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 14, marginTop: 8 },
  emptySub: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: FontSize.xs, marginTop: 4, textAlign: 'center' },

  // Merchant Modal Styles
  modalOverlay: {
    position: Platform.OS === 'web' ? 'fixed' : 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    width: '100%',
    height: Platform.OS === 'web' ? '100vh' : '100%',
    zIndex: 99999,
    display: 'flex',
    flexDirection: 'column',
  },
  modalOverlayDesktop: {
    backgroundColor: 'rgba(0,0,0,0.88)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.base,
  },
  modalOverlayMobile: {
    backgroundColor: '#0F0F23',
    justifyContent: 'flex-start',
    alignItems: 'stretch',
    padding: 0,
  },
  modalContent: {
    backgroundColor: '#16162C',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
  modalContentDesktop: {
    width: '100%',
    maxWidth: 680,
    height: Platform.OS === 'web' ? '90vh' : '90%',
    maxHeight: Platform.OS === 'web' ? '90vh' : '90%',
    borderRadius: BorderRadius.xl,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    flexShrink: 1,
    ...Platform.select({
      web: {
        boxShadow: '0 24px 60px rgba(0,0,0,0.95)',
      },
      default: {
        elevation: 20,
      },
    }),
  },
  modalContentMobile: {
    width: '100%',
    maxWidth: '100%',
    height: Platform.OS === 'web' ? '100vh' : '100%',
    maxHeight: Platform.OS === 'web' ? '100vh' : '100%',
    borderRadius: 0,
    borderWidth: 0,
    flex: 1,
    flexShrink: 1,
    backgroundColor: '#0F0F23',
  },
  modalCard: {
    backgroundColor: '#16162C',
    borderRadius: BorderRadius.xl,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
    display: 'flex',
    flexDirection: 'column',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    backgroundColor: '#131326',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    flexShrink: 0,
    minHeight: 56,
    zIndex: 10,
  },
  modalBackBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
  },
  modalHeaderTitle: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    flexShrink: 1,
  },
  modalBodyScroll: {
    flex: 1,
    flexGrow: 1,
    flexShrink: 1,
    width: '100%',
    ...Platform.select({
      web: {
        overflowY: 'auto',
        overflowX: 'hidden',
        WebkitOverflowScrolling: 'touch',
        overscrollBehavior: 'contain',
      },
    }),
  },
  modalBodyContent: {
    padding: Spacing.base,
    paddingBottom: 60,
  },
  formSectionTitle: { color: Colors.primary, fontFamily: FontFamily.bold, fontSize: FontSize.xs, marginTop: 10, marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 },
  typeSelector: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  typeSelectorRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 },
  typeChip: { flex: 1, minWidth: 100, paddingVertical: 10, paddingHorizontal: 6, borderRadius: BorderRadius.md, backgroundColor: 'rgba(255,255,255,0.05)', alignItems: 'center' },
  typeChipActive: { backgroundColor: Colors.primary },
  typeText: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.medium, fontSize: 11 },
  typeTextActive: { color: '#fff', fontFamily: FontFamily.bold },
  inputLabel: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.medium, fontSize: 11, marginBottom: 4 },
  formInput: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: BorderRadius.md, padding: 10, color: '#fff', fontFamily: FontFamily.regular, fontSize: FontSize.xs, marginBottom: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  catChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: BorderRadius.full, backgroundColor: 'rgba(255,255,255,0.05)', marginRight: 6 },
  catChipActive: { backgroundColor: Colors.primary },
  catText: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.medium, fontSize: 10 },
  catTextActive: { color: '#fff', fontFamily: FontFamily.bold },
  cuisineChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: BorderRadius.sm, backgroundColor: 'rgba(255,255,255,0.05)' },
  cuisineChipActive: { backgroundColor: '#38BDF8' },
  cuisineText: { color: 'rgba(255,255,255,0.6)', fontSize: 10 },
  cuisineTextActive: { color: '#000', fontWeight: 'bold' },
  modalFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    backgroundColor: '#131326',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
    flexShrink: 0,
    minHeight: 64,
    zIndex: 10,
    ...Platform.select({
      web: {
        paddingBottom: Math.max(Spacing.md, 16),
      },
    }),
  },
  cancelBtn: {
    flex: 1,
    minHeight: 44,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: BorderRadius.md,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  cancelBtnText: { color: '#fff', fontFamily: FontFamily.medium, fontSize: 13 },
  saveBtn: {
    flex: 2,
    minHeight: 44,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
  },
  saveBtnGradient: {
    minHeight: 44,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 13 },

  // Catalog Management Styles
  catalogSubHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: Spacing.base, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  catalogSearchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: BorderRadius.md, paddingHorizontal: 10, height: 36, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  catalogSearchInput: { flex: 1, color: '#fff', fontSize: FontSize.xs, fontFamily: FontFamily.regular },
  addProductBtn: { borderRadius: BorderRadius.md, overflow: 'hidden' },
  addProductBtnGradient: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8 },
  addProductBtnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 11 },

  catalogItemCard: { backgroundColor: 'rgba(255,255,255,0.03)', borderRadius: BorderRadius.lg, padding: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)', gap: 10 },
  catalogThumbWrap: { width: 56, height: 56, borderRadius: BorderRadius.md, overflow: 'hidden' },
  catalogThumb: { width: '100%', height: '100%' },
  catalogThumbFallback: { backgroundColor: 'rgba(255,255,255,0.08)', alignItems: 'center', justifyContent: 'center' },
  catalogItemName: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.sm, flex: 1 },
  catalogItemId: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.mono || FontFamily.regular, fontSize: 10 },
  catalogItemMeta: { color: '#38BDF8', fontFamily: FontFamily.medium, fontSize: 11 },
  catalogItemDesc: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: 10 },

  catalogPriceRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  catalogSellPrice: { color: Colors.primary, fontFamily: FontFamily.bold, fontSize: 13 },
  catalogMrpPrice: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 11, textDecorationLine: 'line-through' },
  catalogDiscBadge: { backgroundColor: 'rgba(255,107,53,0.15)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  catalogDiscText: { color: Colors.primary, fontFamily: FontFamily.bold, fontSize: 9 },
  catalogStockText: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.medium, fontSize: 11, marginLeft: 'auto' },

  catalogItemActions: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.05)' },
  quickAvailBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: BorderRadius.sm },
  availDot: { width: 6, height: 6, borderRadius: 3 },
  quickAvailText: { fontFamily: FontFamily.bold, fontSize: 10 },
  quickStatusBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: BorderRadius.sm },
  quickStatusText: { fontFamily: FontFamily.bold, fontSize: 10 },

  catalogEditBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: BorderRadius.sm, backgroundColor: 'rgba(255,107,53,0.15)' },
  catalogEditText: { color: Colors.primary, fontFamily: FontFamily.bold, fontSize: 11 },
  catalogDeleteBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: BorderRadius.sm, backgroundColor: 'rgba(239,68,68,0.15)' },
  catalogDeleteText: { color: Colors.error, fontFamily: FontFamily.bold, fontSize: 11 },

  catalogEmptyBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 8 },
  catalogEmptyTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 13 },
  catalogEmptySub: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: 11, textAlign: 'center' },

  catalogModalFooter: { padding: Spacing.base, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', alignItems: 'center' },
  catalogCloseBtn: { paddingVertical: 8, paddingHorizontal: 20, borderRadius: BorderRadius.md, backgroundColor: 'rgba(255,255,255,0.08)' },
  catalogCloseBtnText: { color: '#fff', fontFamily: FontFamily.medium, fontSize: 11 },

  vegBadgeIcon: { width: 12, height: 12, borderWidth: 1, alignItems: 'center', justifyContent: 'center', borderRadius: 2 },
  vegBadgeDot: { width: 6, height: 6, borderRadius: 3 },

  // Image Upload Styles
  imageUploadContainer: { gap: 6, marginBottom: 10 },
  imagePreviewRow: { flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.04)', padding: 10, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  uploadedImagePreview: { width: 70, height: 70, borderRadius: BorderRadius.md, backgroundColor: 'rgba(255,255,255,0.08)' },
  replaceImageBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: Colors.primary, paddingHorizontal: 12, paddingVertical: 8, borderRadius: BorderRadius.md, alignSelf: 'flex-start' },
  replaceImageBtnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 11 },
  removeImageBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, alignSelf: 'flex-start' },
  removeImageBtnText: { color: Colors.error, fontFamily: FontFamily.medium, fontSize: 11 },
  uploadImageCard: { backgroundColor: 'rgba(255,255,255,0.04)', borderWidth: 1.5, borderColor: 'rgba(255,107,53,0.3)', borderStyle: 'dashed', borderRadius: BorderRadius.lg, paddingVertical: 18, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  uploadIconCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,107,53,0.12)', alignItems: 'center', justifyContent: 'center' },
  uploadCardTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 12 },
  uploadCardSub: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 10 },
  uploadingText: { color: Colors.primary, fontFamily: FontFamily.medium, fontSize: 11 },

  // Restaurant Food Item Modal Styles (Exact IMG2 Match)
  fullModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    zIndex: 99999,
  },
  formModalCard: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: '#121324',
    borderRadius: BorderRadius.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  formModalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  formModalTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 14 },
  closeCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTextInput: {
    backgroundColor: '#16172E',
    borderRadius: BorderRadius.xs,
    color: '#fff',
    paddingHorizontal: 8,
    paddingVertical: 6,
    fontFamily: FontFamily.regular,
    fontSize: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  formImagePicker: {
    height: 85,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
    overflow: 'hidden',
  },
  formPreviewImage: { width: '100%', height: '100%' },
  formImagePickerText: { color: Colors.primary, fontFamily: FontFamily.medium, fontSize: 10 },
  radioChip: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  radioChipSelected: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  radioChipText: { color: 'rgba(255,255,255,0.65)', fontFamily: FontFamily.medium, fontSize: 10 },
  radioChipTextSelected: { color: '#fff', fontFamily: FontFamily.bold },
  foodTypePill: {
    flex: 1,
    paddingVertical: 5,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
  },
  foodTypePillText: { fontFamily: FontFamily.bold, fontSize: 9.5 },
  checkboxRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  checkboxLabel: { color: '#fff', fontFamily: FontFamily.medium, fontSize: 10.5 },
  formModalActions: {
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'flex-end',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
});
