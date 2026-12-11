import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Image,
  ScrollView,
  Modal,
  ActivityIndicator,
  Alert,
  Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import { Toast } from '../../components/ui/Toast';
import { compressAndResizeImage, LocationField, pickImage } from '@fooddelivery/shared';
import {
  MERCHANT_STATUS,
  isRestaurantCurrentlyOpen,
  getRestaurants,
  listenToRestaurants,
  addRestaurant,
  updateRestaurant,
  deleteRestaurant,
  toggleRestaurantStatus,
  updateRestaurantTimings,
} from '@fooddelivery/shared/services/restaurantService';
import {
  getProducts,
  listenToProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  toggleProductAvailability,
  updateProductStock,
} from '@fooddelivery/shared/services/catalogService';
import {
  getFoodCategories,
  listenToFoodCategories,
  addFoodCategory,
  updateFoodCategory,
  deleteFoodCategory,
  toggleCategoryStatus,
} from '@fooddelivery/shared/services/categoryService';
import { CUISINE_OPTIONS, ADMIN_OVERRIDE } from '@fooddelivery/shared/services/merchantService';

const FOOD_TYPE = {
  VEG: 'VEG',
  NON_VEG: 'NON_VEG',
  EGG: 'EGG',
  VEGAN: 'VEGAN',
  JAIN: 'JAIN',
};

const PRODUCT_AVAILABILITY = {
  AVAILABLE: 'Available',
  OUT_OF_STOCK: 'Out of Stock',
  DISABLED: 'Disabled',
};

const PRODUCT_TYPES = {
  FOOD: 'FOOD',
  SHOP: 'SHOP',
};

const FILTER_TABS = [
  { id: 'all', label: 'All', icon: 'grid-outline' },
  { id: 'restaurants', label: 'Restaurants', icon: 'restaurant-outline' },
  { id: 'food_items', label: 'Food Items', icon: 'fast-food-outline' },
  { id: 'categories', label: 'Categories', icon: 'list-outline' },
  { id: 'available', label: 'Available', icon: 'checkmark-circle-outline' },
  { id: 'unavailable', label: 'Unavailable', icon: 'close-circle-outline' },
  { id: 'out_of_stock', label: 'Out of Stock', icon: 'alert-circle-outline' },
];

const DEFAULT_CUISINES = [
  'North Indian',
  'South Indian',
  'Biryani',
  'Chinese',
  'Fast Food',
  'Bakery & Cakes',
  'Beverages',
  'Desserts',
  'Street Food',
  'Pizza & Burger',
];

const FOOD_TYPE_OPTIONS = [
  { key: 'VEG', label: 'Veg', color: '#10B981' },
  { key: 'NON_VEG', label: 'Non-Veg', color: '#EF4444' },
  { key: 'EGG', label: 'Egg', color: '#F59E0B' },
  { key: 'VEGAN', label: 'Vegan', color: '#059669' },
  { key: 'JAIN', label: 'Jain', color: '#10B981' },
];

const DAYS_OF_WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export default function AdminRestaurantsScreen() {
  // Real-time Firestore State
  const [restaurants, setRestaurants] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);

  // Filters & Search
  const [activeFilter, setActiveFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected Restaurant for Menu Management
  const [activeRestaurantForMenu, setActiveRestaurantForMenu] = useState(null);
  const [menuFilterCategory, setMenuFilterCategory] = useState('All');

  // Restaurant Modal State
  const [showRestaurantModal, setShowRestaurantModal] = useState(false);
  const [editingRestaurant, setEditingRestaurant] = useState(null);
  const [restName, setRestName] = useState('');
  const [restCuisines, setRestCuisines] = useState(['North Indian', 'South Indian']);
  const [customCuisine, setCustomCuisine] = useState('');
  const [restPhone, setRestPhone] = useState('');
  const [restEmail, setRestEmail] = useState('');
  const [restAddress, setRestAddress] = useState('');
  const [restArea, setRestArea] = useState('Rabkavi Banhatti');
  const [restCity, setRestCity] = useState('Rabkavi Banhatti');
  const [restLatitude, setRestLatitude] = useState(null);
  const [restLongitude, setRestLongitude] = useState(null);
  const [restImage, setRestImage] = useState('');
  const [restPrepTime, setRestPrepTime] = useState('25-30 min');
  const [restMinOrder, setRestMinOrder] = useState('100');
  const [restIsVeg, setRestIsVeg] = useState(false);
  const [restOpenTime, setRestOpenTime] = useState('09:00 AM');
  const [restCloseTime, setRestCloseTime] = useState('10:00 PM');
  const [restStatus, setRestStatus] = useState(MERCHANT_STATUS.ACTIVE);
  const [savingRestaurant, setSavingRestaurant] = useState(false);

  // Food Item Modal State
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

  // Category Modal State
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [catName, setCatName] = useState('');
  const [catDescription, setCatDescription] = useState('');
  const [catImage, setCatImage] = useState('');
  const [catOrder, setCatOrder] = useState('0');
  const [catIsActive, setCatIsActive] = useState(true);
  const [savingCategory, setSavingCategory] = useState(false);

  // Timings Modal State
  const [activeTimingRestaurant, setActiveTimingRestaurant] = useState(null);
  const [timingSchedule, setTimingSchedule] = useState({});
  const [savingTimings, setSavingTimings] = useState(false);

  // Delete Confirmation Modal State
  const [deleteConfirmation, setDeleteConfirmation] = useState(null);

  // Image Upload Compression State
  const [compressingImage, setCompressingImage] = useState(false);

  // Real-time Firestore Listeners
  useEffect(() => {
    setLoading(true);
    const unsubscribe = listenToRestaurants((list) => {
      setRestaurants(list);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = listenToProducts((list) => {
      setProducts(list);
    });
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsubscribe = listenToFoodCategories((list) => {
      setCategories(list);
    });
    return () => unsubscribe();
  }, []);

  // Compute live metrics
  const metrics = useMemo(() => {
    const activeRestCount = restaurants.filter(r => r.status === MERCHANT_STATUS.ACTIVE).length;
    const totalFoodCount = products.length;
    const availableCount = products.filter(p => p.availability === PRODUCT_AVAILABILITY.AVAILABLE || p.isAvailable).length;
    const outOfStockCount = products.filter(p => p.availability === PRODUCT_AVAILABILITY.OUT_OF_STOCK || p.stock === 0).length;
    const pendingReviewsCount = restaurants.filter(r => r.status === MERCHANT_STATUS.PENDING).length;
    const featuredCount = products.filter(p => p.isFeatured || p.featured).length;

    return {
      activeRestaurants: activeRestCount,
      totalFoodItems: totalFoodCount,
      availableItems: availableCount,
      outOfStock: outOfStockCount,
      pendingReviews: pendingReviewsCount,
      featuredItems: featuredCount,
    };
  }, [restaurants, products]);

  // Image picker & compressor
  const handlePickAndCompressImage = async (onComplete) => {
    try {
      setCompressingImage(true);
      const picked = await pickImage({
        allowsEditing: false,
        quality: 0.8,
      });

      if (!picked) {
        setCompressingImage(false);
        return;
      }

      Toast.info('Compressing image for fast performance...');
      const compressedBase64 = await compressAndResizeImage(picked.dataUrl || picked.file || picked.uri, 600, 600, 0.75);
      onComplete(compressedBase64);
      Toast.success('Image compressed & attached!');
    } catch (err) {
      console.error('[NammaMayur Admin] Compression error:', err);
      Toast.error('Failed to process image: ' + (err?.message || 'Please try again.'));
    } finally {
      setCompressingImage(false);
    }
  };

  // ----------------------------------------------------
  // Restaurant Actions
  // ----------------------------------------------------
  const openAddRestaurantModal = () => {
    setEditingRestaurant(null);
    setRestName('');
    setRestCuisines(['North Indian', 'South Indian']);
    setCustomCuisine('');
    setRestPhone('');
    setRestEmail('');
    setRestAddress('');
    setRestArea('Rabkavi Banhatti');
    setRestCity('Rabkavi Banhatti');
    setRestLatitude(null);
    setRestLongitude(null);
    setRestImage('');
    setRestPrepTime('25-30 min');
    setRestMinOrder('100');
    setRestIsVeg(false);
    setRestOpenTime('09:00 AM');
    setRestCloseTime('10:00 PM');
    setRestStatus(MERCHANT_STATUS.ACTIVE);
    setShowRestaurantModal(true);
  };

  const openEditRestaurantModal = (r) => {
    setEditingRestaurant(r);
    setRestName(r.name || '');
    setRestCuisines(r.cuisine ? r.cuisine.split(',').map(s => s.trim()).filter(Boolean) : ['North Indian']);
    setCustomCuisine('');
    setRestPhone(r.phone || '');
    setRestEmail(r.email || '');
    setRestAddress(r.address || '');
    setRestArea(r.area || 'Rabkavi Banhatti');
    setRestCity(r.city || 'Rabkavi Banhatti');
    setRestLatitude(r.latitude ?? r.lat ?? null);
    setRestLongitude(r.longitude ?? r.lng ?? null);
    setRestImage(r.image || r.logo || '');
    setRestPrepTime(r.prepTime || '25-30 min');
    setRestMinOrder(r.minOrder?.toString() || '100');
    setRestIsVeg(r.isVeg || false);
    setRestOpenTime(r.openingTime || '09:00 AM');
    setRestCloseTime(r.closingTime || '10:00 PM');
    setRestStatus(r.status || MERCHANT_STATUS.ACTIVE);
    setShowRestaurantModal(true);
  };

  const handleSaveRestaurant = async () => {
    if (!restName.trim()) {
      Toast.error('Please enter restaurant name');
      return;
    }
    if (restCuisines.length === 0 && !customCuisine.trim()) {
      Toast.error('Please select at least one cuisine');
      return;
    }

    const finalCuisines = [...restCuisines];
    if (customCuisine.trim() && !finalCuisines.includes(customCuisine.trim())) {
      finalCuisines.push(customCuisine.trim());
    }

    const finalLat = restLatitude !== null && Number.isFinite(Number(restLatitude)) ? Number(restLatitude) : null;
    const finalLng = restLongitude !== null && Number.isFinite(Number(restLongitude)) ? Number(restLongitude) : null;

    setSavingRestaurant(true);
    const payload = {
      name: restName.trim(),
      cuisine: finalCuisines.join(', '),
      phone: restPhone.trim(),
      email: restEmail.trim(),
      address: restAddress.trim(),
      area: restArea.trim(),
      city: restCity.trim(),
      latitude: finalLat,
      longitude: finalLng,
      lat: finalLat,
      lng: finalLng,
      image: restImage || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800',
      imageUrl: restImage || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800',
      logo: restImage || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800',
      banner: restImage || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800',
      bannerImage: restImage || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800',
      bannerUrl: restImage || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800',
      bannerImageUrl: restImage || 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800',
      prepTime: restPrepTime.trim(),
      minOrder: parseFloat(restMinOrder) || 100,
      isVeg: restIsVeg,
      openingTime: restOpenTime,
      closingTime: restCloseTime,
      status: restStatus,
      isOpen: restStatus === MERCHANT_STATUS.ACTIVE,
    };

    try {
      if (editingRestaurant) {
        await updateRestaurant(editingRestaurant.id, payload);
        Toast.success(`Restaurant "${restName}" updated in Firestore!`);
      } else {
        await addRestaurant(payload);
        Toast.success(`New restaurant "${restName}" created in Firestore!`);
      }
      setShowRestaurantModal(false);
    } catch (err) {
      console.error('[NammaMayur Admin] Save restaurant error:', err);
      Toast.error('Failed to save restaurant: ' + (err?.message || 'Unknown error'));
    } finally {
      setSavingRestaurant(false);
    }
  };

  const handleToggleEmergencyOverride = async (r, newOverride) => {
    try {
      await toggleRestaurantStatus(r.id, r.isOpen !== false, newOverride);
      Toast.success(`Override updated to ${newOverride}`);
    } catch (err) {
      Toast.error('Failed to update override: ' + err.message);
    }
  };

  const handleToggleRestaurantActive = async (r) => {
    const isCurrentlyActive = r.status === MERCHANT_STATUS.ACTIVE || r.status === 'active';
    const newStatus = isCurrentlyActive ? MERCHANT_STATUS.INACTIVE : MERCHANT_STATUS.ACTIVE;
    try {
      await updateRestaurant(r.id, {
        status: newStatus,
        isActive: newStatus === MERCHANT_STATUS.ACTIVE,
        isOpen: newStatus === MERCHANT_STATUS.ACTIVE,
      });
      Toast.success(`Restaurant ${newStatus === MERCHANT_STATUS.ACTIVE ? 'Enabled (Live)' : 'Disabled (Hidden)'}`);
    } catch (err) {
      Toast.error('Failed to update restaurant status');
    }
  };

  const confirmDeleteRestaurant = (r) => {
    const rProducts = products.filter(p => p.merchantId === r.id);
    setDeleteConfirmation({
      type: 'Restaurant',
      id: r.id,
      name: r.name,
      details: rProducts.length > 0 ? `Warning: This restaurant has ${rProducts.length} food item(s) in its menu.` : 'Are you sure you want to delete this restaurant?',
      onConfirm: async () => {
        try {
          await deleteRestaurant(r.id, rProducts.length === 0);
          Toast.success(`Restaurant "${r.name}" removed from Firestore`);
          setDeleteConfirmation(null);
        } catch (err) {
          Toast.error(err.message || 'Cannot delete restaurant');
        }
      },
    });
  };

  // ----------------------------------------------------
  // Timings Modal
  // ----------------------------------------------------
  const openTimingsModal = (r) => {
    setActiveTimingRestaurant(r);
    const initialSchedule = {};
    DAYS_OF_WEEK.forEach(day => {
      initialSchedule[day] = r.operatingHours?.[day] || {
        open: r.openingTime || '09:00',
        close: r.closingTime || '22:00',
        closed: false,
      };
    });
    setTimingSchedule(initialSchedule);
  };

  const handleSaveTimings = async () => {
    if (!activeTimingRestaurant) return;
    setSavingTimings(true);
    try {
      await updateRestaurant(activeTimingRestaurant.id, {
        operatingHours: timingSchedule,
        openingTime: timingSchedule.Monday?.open || '09:00 AM',
        closingTime: timingSchedule.Monday?.close || '10:00 PM',
      });
      Toast.success('Operating hours saved to Firestore!');
      setActiveTimingRestaurant(null);
    } catch (err) {
      Toast.error('Failed to save operating hours');
    } finally {
      setSavingTimings(false);
    }
  };

  // ----------------------------------------------------
  // Food Item Actions
  // ----------------------------------------------------
  const openAddFoodModal = (preselectedRestaurantId = null) => {
    setEditingDish(null);
    setDishRestaurantId(preselectedRestaurantId || (restaurants.length > 0 ? restaurants[0].id : ''));
    setDishName('');
    setDishCategory(categories.length > 0 ? categories[0].name : 'Main Course');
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
    setDishRestaurantId(dish.merchantId || '');
    setDishName(dish.name || '');
    setDishCategory(dish.category || 'Main Course');
    setDishDescription(dish.description || '');
    setDishPrice(dish.price?.toString() || '');
    setDishDiscount(dish.discount?.toString() || '0');
    setDishUnit(dish.unit || dish.portion || '1 Plate');
    setDishFoodType(dish.foodType || (dish.isVeg ? 'VEG' : 'NON_VEG'));
    setDishAvailability(dish.availability || PRODUCT_AVAILABILITY.AVAILABLE);
    setDishStock(dish.stock?.toString() || '100');
    setDishPrepTime(dish.preparationTime || '20 min');
    setDishImage(dish.image || '');
    setDishIsFeatured(dish.isFeatured || dish.featured || false);
    setDishIsPopular(dish.isPopular || dish.popular || false);
    setShowFoodModal(true);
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
    const selectedRest = restaurants.find(r => r.id === dishRestaurantId);
    const isVeg = dishFoodType === 'VEG' || dishFoodType === 'VEGAN' || dishFoodType === 'JAIN';

    setSavingDish(true);
    const payload = {
      name: dishName.trim(),
      merchantId: dishRestaurantId,
      merchantName: selectedRest ? selectedRest.name : 'Restaurant',
      productType: PRODUCT_TYPES.FOOD,
      category: dishCategory.trim() || 'Main Course',
      description: dishDescription.trim(),
      price: priceNum,
      discount: discNum,
      finalPrice: Math.round(finalPrice),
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
    };

    try {
      if (editingDish) {
        await updateProduct(editingDish.id, payload);
        Toast.success(`Dish "${dishName}" updated in Catalog!`);
      } else {
        await createProduct(payload);
        Toast.success(`Dish "${dishName}" created in Catalog!`);
      }
      setShowFoodModal(false);
    } catch (err) {
      console.error('[NammaMayur Admin] Save food item error:', err);
      Toast.error('Failed to save food item: ' + (err?.message || 'Unknown error'));
    } finally {
      setSavingDish(false);
    }
  };

  const handleDuplicateDish = async (dish) => {
    try {
      const copyPayload = {
        ...dish,
        id: undefined,
        name: `${dish.name} (Copy)`,
        unit: dish.unit || dish.portion || '1 Plate',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await createProduct(copyPayload);
      Toast.success(`Duplicated "${dish.name}"`);
    } catch (err) {
      Toast.error('Failed to duplicate dish');
    }
  };

  const handleToggleDishActive = async (dish) => {
    const isCurrentlyActive = dish.status !== 'inactive' && dish.isActive !== false;
    const newStatus = isCurrentlyActive ? 'inactive' : 'active';
    const newIsActive = !isCurrentlyActive;
    try {
      await updateProduct(dish.id, {
        status: newStatus,
        isActive: newIsActive,
      });
      Toast.success(`Dish "${dish.name}" ${newIsActive ? 'Enabled (Live in menu)' : 'Disabled (Hidden from menu)'}`);
    } catch (err) {
      Toast.error('Failed to update dish visibility');
    }
  };

  const handleToggleDishAvailability = async (dish) => {
    const isCurrentlyAvailable = dish.availability === PRODUCT_AVAILABILITY.AVAILABLE || dish.isAvailable !== false;
    const newAvail = isCurrentlyAvailable
      ? PRODUCT_AVAILABILITY.OUT_OF_STOCK
      : PRODUCT_AVAILABILITY.AVAILABLE;
    try {
      await updateProduct(dish.id, {
        availability: newAvail,
        isAvailable: newAvail === PRODUCT_AVAILABILITY.AVAILABLE,
      });
      Toast.success(`Marked "${dish.name}" as ${newAvail}`);
    } catch (err) {
      Toast.error('Failed to toggle availability');
    }
  };

  const confirmDeleteDish = (dish) => {
    setDeleteConfirmation({
      type: 'Dish',
      id: dish.id,
      name: dish.name,
      details: `Are you sure you want to permanently delete "${dish.name}" from the menu?`,
      onConfirm: async () => {
        try {
          await deleteProduct(dish.id);
          Toast.success(`Deleted dish "${dish.name}"`);
          setDeleteConfirmation(null);
        } catch (err) {
          Toast.error('Failed to delete dish');
        }
      },
    });
  };

  // ----------------------------------------------------
  // Category Actions
  // ----------------------------------------------------
  const openAddCategoryModal = () => {
    setEditingCategory(null);
    setCatName('');
    setCatDescription('');
    setCatImage('https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300');
    setCatOrder(categories.length.toString());
    setCatIsActive(true);
    setShowCategoryModal(true);
  };

  const openEditCategoryModal = (cat) => {
    setEditingCategory(cat);
    setCatName(cat.name || '');
    setCatDescription(cat.description || '');
    setCatImage(cat.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300');
    setCatOrder(cat.displayOrder?.toString() || '0');
    setCatIsActive(cat.isActive !== false);
    setShowCategoryModal(true);
  };

  const handleSaveCategory = async () => {
    if (!catName.trim()) {
      Toast.error('Please enter category name');
      return;
    }

    setSavingCategory(true);
    const payload = {
      name: catName.trim(),
      description: catDescription.trim(),
      image: catImage.trim(),
      displayOrder: parseInt(catOrder, 10) || 0,
      isActive: catIsActive,
    };

    try {
      if (editingCategory) {
        await updateFoodCategory(editingCategory.id, payload);
        Toast.success(`Category "${catName}" updated!`);
      } else {
        await addFoodCategory(payload);
        Toast.success(`New category "${catName}" created!`);
      }
      setShowCategoryModal(false);
    } catch (err) {
      Toast.error('Failed to save category: ' + err.message);
    } finally {
      setSavingCategory(false);
    }
  };

  const confirmDeleteCategory = (cat) => {
    const attachedItems = products.filter(p => p.category?.toLowerCase() === cat.name?.toLowerCase());
    if (attachedItems.length > 0) {
      Alert.alert(
        'Cannot Delete Category',
        `This category contains ${attachedItems.length} food item(s). Please reassign or delete these items before removing the category.`,
        [{ text: 'OK' }]
      );
      return;
    }

    setDeleteConfirmation({
      type: 'Category',
      id: cat.id,
      name: cat.name,
      details: `Are you sure you want to delete the category "${cat.name}"?`,
      onConfirm: async () => {
        try {
          await deleteFoodCategory(cat.id, cat.name);
          Toast.success(`Category "${cat.name}" deleted`);
          setDeleteConfirmation(null);
        } catch (err) {
          Toast.error(err.message || 'Failed to delete category');
        }
      },
    });
  };

  // ----------------------------------------------------
  // Filtered Lists Computation
  // ----------------------------------------------------
  const filteredRestaurants = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return restaurants.filter(r => {
      const matchSearch = !q || (r.name || '').toLowerCase().includes(q) || (r.cuisine || '').toLowerCase().includes(q);
      if (!matchSearch) return false;

      if (activeFilter === 'available') return r.status === MERCHANT_STATUS.ACTIVE && isRestaurantCurrentlyOpen(r).isOpen;
      if (activeFilter === 'unavailable') return r.status !== MERCHANT_STATUS.ACTIVE || !isRestaurantCurrentlyOpen(r).isOpen;
      return true;
    });
  }, [restaurants, searchQuery, activeFilter]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return products.filter(p => {
      const matchSearch = !q ||
        (p.name || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q) ||
        (p.merchantName || '').toLowerCase().includes(q);
      if (!matchSearch) return false;

      if (activeFilter === 'available') return p.availability === PRODUCT_AVAILABILITY.AVAILABLE || p.isAvailable;
      if (activeFilter === 'unavailable') return p.availability === PRODUCT_AVAILABILITY.DISABLED || !p.isAvailable;
      if (activeFilter === 'out_of_stock') return p.availability === PRODUCT_AVAILABILITY.OUT_OF_STOCK || p.stock === 0;
      return true;
    });
  }, [products, searchQuery, activeFilter]);

  const filteredCategories = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return categories.filter(c => !q || (c.name || '').toLowerCase().includes(q));
  }, [categories, searchQuery]);

  // Dishes for the Active Restaurant Menu Manager
  const restaurantMenuDishes = useMemo(() => {
    if (!activeRestaurantForMenu) return [];
    return products.filter(p => {
      if (p.merchantId !== activeRestaurantForMenu.id) return false;
      if (menuFilterCategory !== 'All' && p.category !== menuFilterCategory) return false;
      return true;
    });
  }, [products, activeRestaurantForMenu, menuFilterCategory]);

  // ----------------------------------------------------
  // Render Main Content
  // ----------------------------------------------------
  return (
    <View style={styles.container}>
      {/* 1. ENTERPRISE HEADER */}
      <SafeAreaView edges={['top']} style={styles.safeHeader}>
        <View style={styles.header}>
          <View style={styles.headerTitleGroup}>
            <View style={styles.brandRow}>
              <Text style={styles.brandingText}>NAMMAMAYUR</Text>
              <View style={styles.headerBadge}>
                <Text style={styles.headerBadgeText}>FOOD & RESTAURANTS</Text>
              </View>
            </View>
            <Text style={styles.headerTitle}>Food Management</Text>
            <Text style={styles.headerSubtitle}>Live menus, restaurant catalog, dishes taxonomy & availability</Text>
          </View>

          <View style={styles.liveIndicator}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>Realtime Sync</Text>
          </View>
        </View>

        {/* Header Action Buttons */}
        <View style={styles.topActionButtons}>
          <TouchableOpacity onPress={openAddRestaurantModal} style={styles.topBtnPrimary} id="add-restaurant-btn" activeOpacity={0.8}>
            <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.btnGradient}>
              <Ionicons name="restaurant" size={13} color="#fff" />
              <Text style={styles.topBtnText}>+ Add Restaurant</Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => openAddFoodModal()} style={styles.topBtnSecondary} id="add-food-item-btn" activeOpacity={0.8}>
            <Ionicons name="fast-food" size={13} color={Colors.primary} />
            <Text style={styles.topBtnSecondaryText}>+ Add Food Item</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={openAddCategoryModal} style={styles.topBtnTertiary} id="add-category-btn" activeOpacity={0.8}>
            <Ionicons name="list" size={13} color="#38BDF8" />
            <Text style={styles.topBtnTertiaryText}>+ Add Category</Text>
          </TouchableOpacity>
        </View>

        {/* 2. KPI METRICS CARDS */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.metricsContainer}>
          <View style={[styles.metricCard, { borderTopColor: Colors.primary }]}>
            <View style={styles.metricIconBox}>
              <Ionicons name="restaurant" size={15} color={Colors.primary} />
            </View>
            <View>
              <Text style={styles.metricVal}>{metrics.activeRestaurants}</Text>
              <Text style={styles.metricLbl}>Active Restaurants</Text>
            </View>
          </View>

          <View style={[styles.metricCard, { borderTopColor: '#10B981' }]}>
            <View style={[styles.metricIconBox, { backgroundColor: 'rgba(16,185,129,0.12)' }]}>
              <Ionicons name="fast-food" size={15} color="#10B981" />
            </View>
            <View>
              <Text style={styles.metricVal}>{metrics.totalFoodItems}</Text>
              <Text style={styles.metricLbl}>Total Food Items</Text>
            </View>
          </View>

          <View style={[styles.metricCard, { borderTopColor: '#38BDF8' }]}>
            <View style={[styles.metricIconBox, { backgroundColor: 'rgba(56,189,248,0.12)' }]}>
              <Ionicons name="checkmark-circle" size={15} color="#38BDF8" />
            </View>
            <View>
              <Text style={styles.metricVal}>{metrics.availableItems}</Text>
              <Text style={styles.metricLbl}>Available Items</Text>
            </View>
          </View>

          <View style={[styles.metricCard, { borderTopColor: '#EF4444' }]}>
            <View style={[styles.metricIconBox, { backgroundColor: 'rgba(239,68,68,0.12)' }]}>
              <Ionicons name="alert-circle" size={15} color="#EF4444" />
            </View>
            <View>
              <Text style={styles.metricVal}>{metrics.outOfStock}</Text>
              <Text style={styles.metricLbl}>Out of Stock</Text>
            </View>
          </View>

          <View style={[styles.metricCard, { borderTopColor: '#F59E0B' }]}>
            <View style={[styles.metricIconBox, { backgroundColor: 'rgba(245,158,11,0.12)' }]}>
              <Ionicons name="star" size={15} color="#F59E0B" />
            </View>
            <View>
              <Text style={styles.metricVal}>{metrics.featuredItems}</Text>
              <Text style={styles.metricLbl}>Featured Items</Text>
            </View>
          </View>

          <View style={[styles.metricCard, { borderTopColor: '#A855F7' }]}>
            <View style={[styles.metricIconBox, { backgroundColor: 'rgba(168,85,247,0.12)' }]}>
              <Ionicons name="time" size={15} color="#A855F7" />
            </View>
            <View>
              <Text style={styles.metricVal}>{metrics.pendingReviews}</Text>
              <Text style={styles.metricLbl}>Pending Reviews</Text>
            </View>
          </View>
        </ScrollView>

        {/* 3. SEARCH & FILTER BAR */}
        <View style={styles.searchFilterWrapper}>
          <View style={styles.searchBox}>
            <Ionicons name="search" size={14} color="rgba(255,255,255,0.4)" />
            <TextInput
              style={styles.searchInput}
              placeholder="Search restaurants, dishes, categories, cuisines..."
              placeholderTextColor="rgba(255,255,255,0.3)"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            {!!searchQuery && (
              <TouchableOpacity onPress={() => setSearchQuery('')}>
                <Ionicons name="close-circle" size={14} color="rgba(255,255,255,0.5)" />
              </TouchableOpacity>
            )}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterTabsRow}>
            {FILTER_TABS.map(tab => {
              const active = activeFilter === tab.id;
              return (
                <TouchableOpacity
                  key={tab.id}
                  onPress={() => setActiveFilter(tab.id)}
                  style={[styles.filterTabChip, active && styles.filterTabChipActive]}
                  activeOpacity={0.8}
                >
                  <Ionicons name={tab.icon} size={12} color={active ? '#fff' : 'rgba(255,255,255,0.6)'} />
                  <Text style={[styles.filterTabLabel, active && styles.filterTabLabelActive]}>{tab.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      </SafeAreaView>

      {/* Main Content Body */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading Food Management data from Firestore...</Text>
        </View>
      ) : (
        <ScrollView style={styles.scrollContent} showsVerticalScrollIndicator={false}>
          {/* 4. RESTAURANTS VIEW */}
          {(activeFilter === 'all' || activeFilter === 'restaurants' || activeFilter === 'available' || activeFilter === 'unavailable') && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="restaurant" size={15} color={Colors.primary} />
                  <Text style={styles.sectionTitle}>Restaurants & Outlets ({filteredRestaurants.length})</Text>
                </View>
                <TouchableOpacity onPress={openAddRestaurantModal} style={styles.miniAddLink} activeOpacity={0.8}>
                  <Text style={styles.miniAddLinkText}>+ Add New</Text>
                </TouchableOpacity>
              </View>

              {filteredRestaurants.length === 0 ? (
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconWrap}>
                    <Ionicons name="restaurant-outline" size={26} color="rgba(255,255,255,0.3)" />
                  </View>
                  <Text style={styles.emptyTitle}>No restaurants found</Text>
                  <Text style={styles.emptySub}>Add a new restaurant to start listing food items</Text>
                  <TouchableOpacity onPress={openAddRestaurantModal} style={styles.emptyActionBtn} activeOpacity={0.8}>
                    <Text style={styles.emptyActionText}>+ Add First Restaurant</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.restaurantGrid}>
                  {filteredRestaurants.map(item => {
                    const statusInfo = isRestaurantCurrentlyOpen(item);
                    const restDishes = products.filter(p => p.merchantId === item.id);
                    const isActive = item.status === MERCHANT_STATUS.ACTIVE;

                    return (
                      <View key={item.id} style={[styles.restaurantCard, { borderTopColor: isActive ? '#10B981' : '#EF4444' }]}>
                        {/* Restaurant Header */}
                        <View style={styles.restaurantCardTop}>
                          <Image
                            source={{ uri: item.image || item.logo || 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=400' }}
                            style={styles.restaurantThumb}
                          />
                          <View style={{ flex: 1 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                              <Text style={styles.restCardTitle} numberOfLines={1}>{item.name}</Text>
                              <View style={[styles.badgePill, { backgroundColor: isActive ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)', borderColor: isActive ? 'rgba(16,185,129,0.25)' : 'rgba(239,68,68,0.25)' }]}>
                                <Text style={[styles.badgePillText, { color: isActive ? '#10B981' : '#EF4444' }]}>
                                  {item.status?.toUpperCase()}
                                </Text>
                              </View>
                            </View>

                            <Text style={styles.restCuisineText} numberOfLines={1}>{item.cuisine || 'Multi-Cuisine'}</Text>
                            <Text style={styles.restLocationText} numberOfLines={1}>
                              <Ionicons name="location-outline" size={10} color="rgba(255,255,255,0.45)" /> {item.address || item.area || 'Rabkavi Banhatti'}
                            </Text>

                            <View style={styles.restMetaRow}>
                              <View style={[styles.dotIndicator, { backgroundColor: statusInfo.isOpen ? '#10B981' : '#EF4444' }]} />
                              <Text style={[styles.restStatusLabel, { color: statusInfo.isOpen ? '#10B981' : '#EF4444' }]}>
                                {statusInfo.statusText}
                              </Text>
                              <Text style={styles.restMetaDivider}>•</Text>
                              <Text style={styles.restMetaSmall}>🍽️ {restDishes.length} items</Text>
                              <Text style={styles.restMetaDivider}>•</Text>
                              <Text style={styles.restMetaSmall}>⏱️ {item.prepTime || '25 min'}</Text>
                            </View>
                          </View>
                        </View>

                        {/* Operational Status & Override Controls */}
                        <View style={styles.overrideControlsRow}>
                          {/* Direct Enable / Disable Control */}
                          <TouchableOpacity
                            onPress={() => handleToggleRestaurantActive(item)}
                            style={[
                              styles.enableDisablePill,
                              isActive ? styles.enableDisablePillActive : styles.enableDisablePillInactive
                            ]}
                            activeOpacity={0.8}
                          >
                            <Ionicons name={isActive ? "power" : "power-outline"} size={11} color={isActive ? "#10B981" : "#EF4444"} />
                            <Text style={[styles.enableDisablePillText, { color: isActive ? "#10B981" : "#EF4444" }]}>
                              {isActive ? "Enabled (Live)" : "Disabled (Hidden)"}
                            </Text>
                          </TouchableOpacity>

                          <View style={{ height: 16, width: 1, backgroundColor: 'rgba(255,255,255,0.12)', marginHorizontal: 2 }} />

                          {/* Force Open & Temp Close Overrides */}
                          <TouchableOpacity
                            onPress={() => handleToggleEmergencyOverride(item, item.adminOverride === ADMIN_OVERRIDE.FORCE_OPEN ? ADMIN_OVERRIDE.NONE : ADMIN_OVERRIDE.FORCE_OPEN)}
                            style={[styles.overridePill, item.adminOverride === ADMIN_OVERRIDE.FORCE_OPEN && styles.overridePillOpenActive]}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.overridePillText}>Force Open</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            onPress={() => handleToggleEmergencyOverride(item, item.adminOverride === ADMIN_OVERRIDE.TEMPORARILY_CLOSED ? ADMIN_OVERRIDE.NONE : ADMIN_OVERRIDE.TEMPORARILY_CLOSED)}
                            style={[styles.overridePill, item.adminOverride === ADMIN_OVERRIDE.TEMPORARILY_CLOSED && styles.overridePillCloseActive]}
                            activeOpacity={0.8}
                          >
                            <Text style={styles.overridePillText}>Temp Close</Text>
                          </TouchableOpacity>
                        </View>

                        {/* Bottom Actions */}
                        <View style={styles.restCardActions}>
                          <TouchableOpacity
                            onPress={() => {
                              setActiveRestaurantForMenu(item);
                              setMenuFilterCategory('All');
                            }}
                            style={styles.manageMenuButton}
                            activeOpacity={0.8}
                          >
                            <Ionicons name="fast-food" size={13} color="#fff" />
                            <Text style={styles.manageMenuBtnText}>Manage Menu ({restDishes.length})</Text>
                          </TouchableOpacity>

                          <TouchableOpacity onPress={() => openTimingsModal(item)} style={styles.actionIconButton} activeOpacity={0.8}>
                            <Ionicons name="time-outline" size={14} color="#F59E0B" />
                          </TouchableOpacity>

                          <TouchableOpacity onPress={() => openEditRestaurantModal(item)} style={styles.actionIconButton} activeOpacity={0.8}>
                            <Ionicons name="create-outline" size={14} color="#38BDF8" />
                          </TouchableOpacity>

                          <TouchableOpacity onPress={() => confirmDeleteRestaurant(item)} style={[styles.actionIconButton, { backgroundColor: 'rgba(239,68,68,0.08)' }]} activeOpacity={0.8}>
                            <Ionicons name="trash-outline" size={14} color="#EF4444" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          )}

          {/* 5. FOOD ITEMS VIEW */}
          {(activeFilter === 'all' || activeFilter === 'food_items' || activeFilter === 'available' || activeFilter === 'unavailable' || activeFilter === 'out_of_stock') && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="fast-food" size={15} color="#10B981" />
                  <Text style={styles.sectionTitle}>Food Products & Menu Items ({filteredProducts.length})</Text>
                </View>
                <TouchableOpacity onPress={() => openAddFoodModal()} style={styles.miniAddLink} activeOpacity={0.8}>
                  <Text style={styles.miniAddLinkText}>+ Add Food Item</Text>
                </TouchableOpacity>
              </View>

              {filteredProducts.length === 0 ? (
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconWrap}>
                    <Ionicons name="fast-food-outline" size={26} color="rgba(255,255,255,0.3)" />
                  </View>
                  <Text style={styles.emptyTitle}>No food products found</Text>
                  <Text style={styles.emptySub}>Add menu items for your registered restaurants</Text>
                  <TouchableOpacity onPress={() => openAddFoodModal()} style={styles.emptyActionBtn} activeOpacity={0.8}>
                    <Text style={styles.emptyActionText}>+ Add Food Item</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.dishItemsGrid}>
                  {filteredProducts.map(dish => {
                    const isVeg = dish.foodType === 'VEG' || dish.foodType === 'VEGAN' || dish.foodType === 'JAIN' || dish.isVeg;
                    const isDishActive = dish.status !== 'inactive' && dish.isActive !== false;
                    const isAvailable = dish.availability === PRODUCT_AVAILABILITY.AVAILABLE || dish.isAvailable !== false;
                    return (
                      <View key={dish.id} style={[styles.dishCard, { borderTopColor: isDishActive ? '#38BDF8' : 'rgba(255,255,255,0.1)' }]}>
                        <Image
                          source={{ uri: dish.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400' }}
                          style={styles.dishImage}
                        />
                        <View style={styles.dishContentBox}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, flexShrink: 1 }}>
                              <View style={[styles.vegBadge, { borderColor: isVeg ? '#10B981' : '#EF4444' }]}>
                                <View style={[styles.vegBadgeDot, { backgroundColor: isVeg ? '#10B981' : '#EF4444' }]} />
                              </View>
                              <Text style={styles.dishCardName} numberOfLines={1}>{dish.name}</Text>
                            </View>
                            {dish.isFeatured && (
                              <View style={styles.featuredTag}>
                                <Ionicons name="star" size={9} color="#F59E0B" />
                                <Text style={styles.featuredTagText}>Featured</Text>
                              </View>
                            )}
                          </View>

                          <Text style={styles.dishCardRestaurant} numberOfLines={1}>🏪 {dish.merchantName || 'Restaurant'}</Text>
                          <Text style={styles.dishCardCategory} numberOfLines={1}>📁 {dish.category || 'General'} • ⚖️ {dish.unit || dish.portion || '1 Plate'} • ⏱️ {dish.preparationTime || '20 min'}</Text>

                          {/* Price, Stock & Visibility Row */}
                          <View style={styles.dishPriceRow}>
                            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                              <Text style={styles.dishFinalPrice}>₹{dish.finalPrice || dish.price}</Text>
                              {dish.discount > 0 && (
                                <Text style={styles.dishOriginalPrice}>₹{dish.price}</Text>
                              )}
                            </View>
                            <View style={{ flexDirection: 'row', gap: 4 }}>
                              <View style={[styles.availBadge, { backgroundColor: isDishActive ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)' }]}>
                                <Text style={[styles.availBadgeText, { color: isDishActive ? '#10B981' : '#EF4444' }]}>
                                  {isDishActive ? 'Live' : 'Disabled'}
                                </Text>
                              </View>
                              <View style={[styles.availBadge, { backgroundColor: isAvailable ? 'rgba(56,189,248,0.12)' : 'rgba(245,158,11,0.12)' }]}>
                                <Text style={[styles.availBadgeText, { color: isAvailable ? '#38BDF8' : '#F59E0B' }]}>
                                  {isAvailable ? 'In Stock' : 'Out of Stock'}
                                </Text>
                              </View>
                            </View>
                          </View>

                          {/* Action Row */}
                          <View style={styles.dishCardActions}>
                            {/* Visibility Toggle */}
                            <TouchableOpacity
                              onPress={() => handleToggleDishActive(dish)}
                              style={[styles.miniActionBtn, { backgroundColor: isDishActive ? 'rgba(239,68,68,0.1)' : 'rgba(16,185,129,0.1)' }]}
                              activeOpacity={0.8}
                            >
                              <Ionicons name={isDishActive ? 'eye-off-outline' : 'eye-outline'} size={12} color={isDishActive ? '#EF4444' : '#10B981'} />
                              <Text style={[styles.miniActionText, { color: isDishActive ? '#EF4444' : '#10B981' }]}>
                                {isDishActive ? 'Hide' : 'Show'}
                              </Text>
                            </TouchableOpacity>

                            {/* Stock Toggle */}
                            <TouchableOpacity
                              onPress={() => handleToggleDishAvailability(dish)}
                              style={[styles.miniActionBtn, { backgroundColor: isAvailable ? 'rgba(245,158,11,0.1)' : 'rgba(56,189,248,0.1)' }]}
                              activeOpacity={0.8}
                            >
                              <Ionicons name={isAvailable ? 'pause-circle-outline' : 'play-circle-outline'} size={12} color={isAvailable ? '#F59E0B' : '#38BDF8'} />
                              <Text style={[styles.miniActionText, { color: isAvailable ? '#F59E0B' : '#38BDF8' }]}>
                                {isAvailable ? 'Out of Stock' : 'In Stock'}
                              </Text>
                            </TouchableOpacity>

                            <TouchableOpacity onPress={() => handleDuplicateDish(dish)} style={styles.miniActionBtn} activeOpacity={0.8}>
                              <Ionicons name="copy-outline" size={12} color="#38BDF8" />
                              <Text style={[styles.miniActionText, { color: '#38BDF8' }]}>Duplicate</Text>
                            </TouchableOpacity>

                            <TouchableOpacity onPress={() => openEditFoodModal(dish)} style={styles.miniActionBtn} activeOpacity={0.8}>
                              <Ionicons name="create-outline" size={12} color="#F59E0B" />
                              <Text style={[styles.miniActionText, { color: '#F59E0B' }]}>Edit</Text>
                            </TouchableOpacity>

                            <TouchableOpacity onPress={() => confirmDeleteDish(dish)} style={[styles.miniActionBtn, { backgroundColor: 'rgba(239,68,68,0.08)' }]} activeOpacity={0.8}>
                              <Ionicons name="trash-outline" size={12} color="#EF4444" />
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          )}

          {/* 6. CATEGORIES VIEW */}
          {(activeFilter === 'all' || activeFilter === 'categories') && (
            <View style={styles.sectionBlock}>
              <View style={styles.sectionHeaderRow}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <Ionicons name="list" size={15} color="#38BDF8" />
                  <Text style={styles.sectionTitle}>Food Categories ({filteredCategories.length})</Text>
                </View>
                <TouchableOpacity onPress={openAddCategoryModal} style={styles.miniAddLink} activeOpacity={0.8}>
                  <Text style={styles.miniAddLinkText}>+ Add Category</Text>
                </TouchableOpacity>
              </View>

              {filteredCategories.length === 0 ? (
                <View style={styles.emptyCard}>
                  <View style={styles.emptyIconWrap}>
                    <Ionicons name="list-outline" size={26} color="rgba(255,255,255,0.3)" />
                  </View>
                  <Text style={styles.emptyTitle}>No food categories created</Text>
                  <Text style={styles.emptySub}>Organize food dishes into taxonomy categories</Text>
                  <TouchableOpacity onPress={openAddCategoryModal} style={styles.emptyActionBtn} activeOpacity={0.8}>
                    <Text style={styles.emptyActionText}>+ Add Food Category</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={styles.categoriesGrid}>
                  {filteredCategories.map(cat => {
                    const itemCount = products.filter(p => p.category?.toLowerCase() === cat.name?.toLowerCase()).length;
                    const isActive = cat.isActive !== false;
                    return (
                      <View key={cat.id} style={styles.categoryCard}>
                        <Image
                          source={{ uri: cat.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=300' }}
                          style={styles.categoryThumb}
                        />
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                            <Text style={styles.categoryName} numberOfLines={1}>{cat.name}</Text>
                            <View style={[styles.catStatusPill, { backgroundColor: isActive ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)' }]}>
                              <Text style={[styles.catStatusText, { color: isActive ? '#10B981' : '#EF4444' }]}>
                                {isActive ? 'Active' : 'Disabled'}
                              </Text>
                            </View>
                          </View>
                          <Text style={styles.categorySub}>{itemCount} dish(es) assigned • Order #{cat.displayOrder || 0}</Text>
                        </View>

                        <View style={styles.categoryActions}>
                          <TouchableOpacity onPress={() => openEditCategoryModal(cat)} style={styles.catActionBtn} activeOpacity={0.8}>
                            <Ionicons name="create-outline" size={14} color="#38BDF8" />
                          </TouchableOpacity>
                          <TouchableOpacity onPress={() => confirmDeleteCategory(cat)} style={[styles.catActionBtn, { backgroundColor: 'rgba(239,68,68,0.08)' }]} activeOpacity={0.8}>
                            <Ionicons name="trash-outline" size={14} color="#EF4444" />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          )}

          <View style={{ height: 60 }} />
        </ScrollView>
      )}

      {/* ---------------------------------------------------- */}
      {/* 7. PER-RESTAURANT MENU MANAGER MODAL */}
      {/* ---------------------------------------------------- */}
      {!!activeRestaurantForMenu && (
        <Modal visible transparent animationType="slide">
          <View style={styles.fullModalOverlay}>
            <View style={styles.menuManagerCard}>
              {/* Header */}
              <View style={styles.menuManagerHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.menuManagerRestName}>🍽️ Menu: {activeRestaurantForMenu.name}</Text>
                  <Text style={styles.menuManagerRestSub}>
                    {activeRestaurantForMenu.cuisine} • {restaurantMenuDishes.length} dishes in menu
                  </Text>
                </View>
                <TouchableOpacity onPress={() => setActiveRestaurantForMenu(null)} style={styles.closeCircle}>
                  <Ionicons name="close" size={18} color="#fff" />
                </TouchableOpacity>
              </View>

              {/* Action & Filter Bar */}
              <View style={styles.menuManagerActionBar}>
                <TouchableOpacity
                  onPress={() => openAddFoodModal(activeRestaurantForMenu.id)}
                  style={styles.addDishToRestBtn}
                  activeOpacity={0.8}
                >
                  <Ionicons name="add-circle" size={14} color="#fff" />
                  <Text style={styles.addDishToRestBtnText}>+ Add Dish to This Restaurant</Text>
                </TouchableOpacity>

                {/* Category filters */}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                  {['All', ...new Set(products.filter(p => p.merchantId === activeRestaurantForMenu.id).map(p => p.category).filter(Boolean))].map(cName => (
                    <TouchableOpacity
                      key={cName}
                      onPress={() => setMenuFilterCategory(cName)}
                      style={[styles.menuCatFilterChip, menuFilterCategory === cName && styles.menuCatFilterChipActive]}
                      activeOpacity={0.8}
                    >
                      <Text style={[styles.menuCatFilterText, menuFilterCategory === cName && styles.menuCatFilterTextActive]}>{cName}</Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              {/* Dishes list */}
              <ScrollView style={{ flex: 1, padding: Spacing.base }} showsVerticalScrollIndicator={false}>
                {restaurantMenuDishes.length === 0 ? (
                  <View style={styles.emptyCard}>
                    <View style={styles.emptyIconWrap}>
                      <Ionicons name="fast-food-outline" size={26} color="rgba(255,255,255,0.3)" />
                    </View>
                    <Text style={styles.emptyTitle}>No dishes for this restaurant</Text>
                    <Text style={styles.emptySub}>Click "+ Add Dish to This Restaurant" to add menu items</Text>
                  </View>
                ) : (
                  restaurantMenuDishes.map(dish => {
                    const isVeg = dish.foodType === 'VEG' || dish.foodType === 'VEGAN' || dish.foodType === 'JAIN' || dish.isVeg;
                    const isDishActive = dish.status !== 'inactive' && dish.isActive !== false;
                    const isAvailable = dish.availability === PRODUCT_AVAILABILITY.AVAILABLE || dish.isAvailable !== false;
                    return (
                      <View key={dish.id} style={[styles.menuManagerDishRow, { borderLeftWidth: 3, borderLeftColor: isDishActive ? '#10B981' : '#EF4444' }]}>
                        <Image
                          source={{ uri: dish.image || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=200' }}
                          style={styles.menuDishThumb}
                        />
                        <View style={{ flex: 1 }}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                            <View style={[styles.vegBadge, { borderColor: isVeg ? '#10B981' : '#EF4444' }]}>
                              <View style={[styles.vegBadgeDot, { backgroundColor: isVeg ? '#10B981' : '#EF4444' }]} />
                            </View>
                            <Text style={styles.menuDishName}>{dish.name}</Text>
                          </View>
                          <Text style={styles.menuDishCategory}>{dish.category} • {dish.unit || dish.portion || '1 Plate'} • ₹{dish.price} {dish.discount > 0 ? `(${dish.discount}% off → ₹${dish.finalPrice})` : ''}</Text>
                          <Text style={styles.menuDishDesc} numberOfLines={1}>{dish.description || 'Freshly prepared item'}</Text>
                        </View>

                        <View style={{ alignItems: 'flex-end', gap: 6 }}>
                          <View style={{ flexDirection: 'row', gap: 4 }}>
                            <View style={[styles.availBadge, { backgroundColor: isDishActive ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.12)' }]}>
                              <Text style={[styles.availBadgeText, { color: isDishActive ? '#10B981' : '#EF4444' }]}>
                                {isDishActive ? 'Live' : 'Disabled'}
                              </Text>
                            </View>
                            <View style={[styles.availBadge, { backgroundColor: isAvailable ? 'rgba(56,189,248,0.12)' : 'rgba(245,158,11,0.12)' }]}>
                              <Text style={[styles.availBadgeText, { color: isAvailable ? '#38BDF8' : '#F59E0B' }]}>
                                {isAvailable ? 'In Stock' : 'Out of Stock'}
                              </Text>
                            </View>
                          </View>

                          <View style={{ flexDirection: 'row', gap: 6 }}>
                            {/* Toggle Live Visibility */}
                            <TouchableOpacity
                              onPress={() => handleToggleDishActive(dish)}
                              style={[styles.menuActionPill, { backgroundColor: isDishActive ? 'rgba(239,68,68,0.12)' : 'rgba(16,185,129,0.12)' }]}
                              activeOpacity={0.8}
                            >
                              <Ionicons name={isDishActive ? 'eye-off' : 'eye'} size={13} color={isDishActive ? '#EF4444' : '#10B981'} />
                            </TouchableOpacity>

                            {/* Toggle Stock Availability */}
                            <TouchableOpacity
                              onPress={() => handleToggleDishAvailability(dish)}
                              style={[styles.menuActionPill, { backgroundColor: isAvailable ? 'rgba(245,158,11,0.12)' : 'rgba(56,189,248,0.12)' }]}
                              activeOpacity={0.8}
                            >
                              <Ionicons name={isAvailable ? 'pause-circle' : 'play-circle'} size={13} color={isAvailable ? '#F59E0B' : '#38BDF8'} />
                            </TouchableOpacity>

                            <TouchableOpacity onPress={() => openEditFoodModal(dish)} style={styles.menuActionPill} activeOpacity={0.8}>
                              <Ionicons name="create-outline" size={13} color="#F59E0B" />
                            </TouchableOpacity>
                            <TouchableOpacity onPress={() => confirmDeleteDish(dish)} style={[styles.menuActionPill, { backgroundColor: 'rgba(239,68,68,0.12)' }]} activeOpacity={0.8}>
                              <Ionicons name="trash-outline" size={13} color="#EF4444" />
                            </TouchableOpacity>
                          </View>
                        </View>
                      </View>
                    );
                  })
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
      )}

      {/* ---------------------------------------------------- */}
      {/* 8. ADD / EDIT RESTAURANT MODAL */}
      {/* ---------------------------------------------------- */}
      {showRestaurantModal && (
        <Modal visible transparent animationType="fade">
          <View style={styles.fullModalOverlay}>
            <View style={styles.formModalCard}>
              <View style={styles.formModalHeader}>
                <Text style={styles.formModalTitle}>{editingRestaurant ? 'Edit Restaurant Details' : 'Add New Restaurant'}</Text>
                <TouchableOpacity onPress={() => setShowRestaurantModal(false)} style={styles.closeCircle}>
                  <Ionicons name="close" size={16} color="#fff" />
                </TouchableOpacity>
              </View>

              <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
                {/* Logo / Image Picker */}
                <TouchableOpacity onPress={() => handlePickAndCompressImage(setRestImage)} style={styles.formImagePicker} activeOpacity={0.8}>
                  {restImage ? (
                    <Image source={{ uri: restImage }} style={styles.formPreviewImage} />
                  ) : (
                    <View style={{ alignItems: 'center', gap: 4 }}>
                      <Ionicons name="cloud-upload" size={24} color={Colors.primary} />
                      <Text style={styles.formImagePickerText}>{compressingImage ? 'Compressing...' : 'Upload & Compress Restaurant Banner/Logo'}</Text>
                    </View>
                  )}
                </TouchableOpacity>

                <Text style={styles.inputLabel}>Restaurant Name *</Text>
                <TextInput
                  style={styles.modalTextInput}
                  placeholder="e.g. Mayur Kitchen & Biryani"
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  value={restName}
                  onChangeText={setRestName}
                />

                <Text style={styles.inputLabel}>Cuisine Options</Text>
                <View style={styles.cuisineChipsRow}>
                  {DEFAULT_CUISINES.map(c => {
                    const selected = Array.isArray(restCuisines) && restCuisines.includes(c);
                    return (
                      <TouchableOpacity
                        key={c}
                        onPress={() => {
                          if (selected) setRestCuisines(restCuisines.filter(x => x !== c));
                          else setRestCuisines([...restCuisines, c]);
                        }}
                        style={[styles.cuisineChip, selected && styles.cuisineChipSelected]}
                        activeOpacity={0.8}
                      >
                        <Text style={[styles.cuisineChipText, selected && styles.cuisineChipTextSelected]}>{c}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
                <TextInput
                  style={[styles.modalTextInput, { marginTop: 6 }]}
                  placeholder="+ Add custom cuisine (press enter)"
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  value={customCuisine}
                  onChangeText={setCustomCuisine}
                />

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Phone Number</Text>
                    <TextInput
                      style={styles.modalTextInput}
                      placeholder="+91 9876543210"
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      value={restPhone}
                      onChangeText={setRestPhone}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Email</Text>
                    <TextInput
                      style={styles.modalTextInput}
                      placeholder="restaurant@example.com"
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      value={restEmail}
                      onChangeText={setRestEmail}
                    />
                  </View>
                </View>

                <LocationField
                  label="Street Address & Location"
                  value={restAddress}
                  latitude={restLatitude}
                  longitude={restLongitude}
                  onChangeText={setRestAddress}
                  onLocationSelected={(loc) => {
                    setRestAddress(loc.formattedAddress || loc.address || restAddress);
                    if (loc.area) setRestArea(loc.area);
                    if (loc.city) setRestCity(loc.city);
                    if (loc.latitude != null && loc.longitude != null) {
                      setRestLatitude(Number(loc.latitude));
                      setRestLongitude(Number(loc.longitude));
                    }
                  }}
                  placeholder="Enter street address, landmark, or select on map"
                  required
                  testID="admin-restaurant-location"
                />

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Average Prep Time</Text>
                    <TextInput
                      style={styles.modalTextInput}
                      placeholder="25-30 min"
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      value={restPrepTime}
                      onChangeText={setRestPrepTime}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Min Order (₹)</Text>
                    <TextInput
                      style={styles.modalTextInput}
                      placeholder="100"
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      keyboardType="numeric"
                      value={restMinOrder}
                      onChangeText={setRestMinOrder}
                    />
                  </View>
                </View>

                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Opening Time</Text>
                    <TextInput
                      style={styles.modalTextInput}
                      placeholder="09:00 AM"
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      value={restOpenTime}
                      onChangeText={setRestOpenTime}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.inputLabel}>Closing Time</Text>
                    <TextInput
                      style={styles.modalTextInput}
                      placeholder="10:00 PM"
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      value={restCloseTime}
                      onChangeText={setRestCloseTime}
                    />
                  </View>
                </View>
              </ScrollView>

              <View style={styles.formModalActions}>
                <TouchableOpacity onPress={() => setShowRestaurantModal(false)} style={styles.cancelBtn} activeOpacity={0.8}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleSaveRestaurant} disabled={savingRestaurant} style={styles.saveBtn} activeOpacity={0.8}>
                  <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.saveBtnGradient}>
                    {savingRestaurant ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.saveBtnText}>Save Restaurant</Text>}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* ---------------------------------------------------- */}
      {/* 9. ADD / EDIT FOOD ITEM MODAL */}
      {/* ---------------------------------------------------- */}
      {showFoodModal && (
        <Modal visible transparent animationType="fade">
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
                <TouchableOpacity onPress={() => handlePickAndCompressImage(setDishImage)} style={styles.formImagePicker} activeOpacity={0.8}>
                  {dishImage ? (
                    <Image source={{ uri: dishImage }} style={styles.formPreviewImage} />
                  ) : (
                    <View style={{ alignItems: 'center', gap: 4 }}>
                      <Ionicons name="fast-food-outline" size={24} color={Colors.primary} />
                      <Text style={styles.formImagePickerText}>{compressingImage ? 'Compressing...' : 'Upload & Compress Dish Photo'}</Text>
                    </View>
                  )}
                </TouchableOpacity>

                <Text style={styles.inputLabel}>Restaurant / Merchant *</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, marginBottom: 8 }}>
                  {restaurants.map(r => (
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
                  {(categories.length > 0 ? categories.map(c => c.name) : ['Main Course', 'Starters', 'Biryani', 'Fast Food', 'Beverages', 'Desserts']).map(cat => (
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

      {/* ---------------------------------------------------- */}
      {/* 10. ADD / EDIT CATEGORY MODAL */}
      {/* ---------------------------------------------------- */}
      {showCategoryModal && (
        <Modal visible transparent animationType="fade">
          <View style={styles.fullModalOverlay}>
            <View style={styles.formModalCard}>
              <View style={styles.formModalHeader}>
                <Text style={styles.formModalTitle}>{editingCategory ? 'Edit Food Category' : 'Add Food Category'}</Text>
                <TouchableOpacity onPress={() => setShowCategoryModal(false)} style={styles.closeCircle}>
                  <Ionicons name="close" size={16} color="#fff" />
                </TouchableOpacity>
              </View>

              <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
                <TouchableOpacity onPress={() => handlePickAndCompressImage(setCatImage)} style={styles.formImagePicker} activeOpacity={0.8}>
                  {catImage ? (
                    <Image source={{ uri: catImage }} style={styles.formPreviewImage} />
                  ) : (
                    <View style={{ alignItems: 'center', gap: 4 }}>
                      <Ionicons name="image-outline" size={24} color="#38BDF8" />
                      <Text style={[styles.formImagePickerText, { color: '#38BDF8' }]}>Upload Category Thumbnail</Text>
                    </View>
                  )}
                </TouchableOpacity>

                <Text style={styles.inputLabel}>Category Name *</Text>
                <TextInput
                  style={styles.modalTextInput}
                  placeholder="e.g. South Indian, Biryani, Starters"
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  value={catName}
                  onChangeText={setCatName}
                />

                <Text style={styles.inputLabel}>Display Order (Numeric)</Text>
                <TextInput
                  style={styles.modalTextInput}
                  placeholder="0"
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  keyboardType="numeric"
                  value={catOrder}
                  onChangeText={setCatOrder}
                />

                <Text style={styles.inputLabel}>Description</Text>
                <TextInput
                  style={styles.modalTextInput}
                  placeholder="Category description..."
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  value={catDescription}
                  onChangeText={setCatDescription}
                />
              </ScrollView>

              <View style={styles.formModalActions}>
                <TouchableOpacity onPress={() => setShowCategoryModal(false)} style={styles.cancelBtn} activeOpacity={0.8}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleSaveCategory} disabled={savingCategory} style={styles.saveBtn} activeOpacity={0.8}>
                  <LinearGradient colors={['#38BDF8', '#0284C7']} style={styles.saveBtnGradient}>
                    {savingCategory ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.saveBtnText}>Save Category</Text>}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* ---------------------------------------------------- */}
      {/* 11. TIMINGS MODAL */}
      {/* ---------------------------------------------------- */}
      {!!activeTimingRestaurant && (
        <Modal visible transparent animationType="fade">
          <View style={styles.fullModalOverlay}>
            <View style={styles.formModalCard}>
              <View style={styles.formModalHeader}>
                <Text style={styles.formModalTitle}>⏰ Timings: {activeTimingRestaurant.name}</Text>
                <TouchableOpacity onPress={() => setActiveTimingRestaurant(null)} style={styles.closeCircle}>
                  <Ionicons name="close" size={16} color="#fff" />
                </TouchableOpacity>
              </View>

              <ScrollView style={{ maxHeight: 360 }} showsVerticalScrollIndicator={false}>
                {DAYS_OF_WEEK.map(day => {
                  const sched = timingSchedule[day] || { open: '09:00', close: '22:00', closed: false };
                  return (
                    <View key={day} style={styles.dayTimingRow}>
                      <Text style={styles.dayTimingName}>{day}</Text>
                      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
                        <TextInput
                          style={styles.timeInput}
                          value={sched.open}
                          onChangeText={(txt) => setTimingSchedule({
                            ...timingSchedule,
                            [day]: { ...sched, open: txt }
                          })}
                        />
                        <Text style={{ color: 'rgba(255,255,255,0.4)', fontSize: 11 }}>to</Text>
                        <TextInput
                          style={styles.timeInput}
                          value={sched.close}
                          onChangeText={(txt) => setTimingSchedule({
                            ...timingSchedule,
                            [day]: { ...sched, close: txt }
                          })}
                        />
                      </View>
                    </View>
                  );
                })}
              </ScrollView>

              <View style={styles.formModalActions}>
                <TouchableOpacity onPress={() => setActiveTimingRestaurant(null)} style={styles.cancelBtn} activeOpacity={0.8}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={handleSaveTimings} disabled={savingTimings} style={styles.saveBtn} activeOpacity={0.8}>
                  <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.saveBtnGradient}>
                    {savingTimings ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.saveBtnText}>Save Operating Hours</Text>}
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}

      {/* ---------------------------------------------------- */}
      {/* 12. CONFIRMATION MODAL */}
      {/* ---------------------------------------------------- */}
      {!!deleteConfirmation && (
        <Modal visible transparent animationType="fade">
          <View style={styles.fullModalOverlay}>
            <View style={[styles.formModalCard, { maxWidth: 400 }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Ionicons name="warning" size={20} color="#EF4444" />
                <Text style={[styles.formModalTitle, { color: '#EF4444' }]}>Delete {deleteConfirmation.type}?</Text>
              </View>
              <Text style={{ color: '#fff', fontFamily: FontFamily.semiBold, fontSize: 13, marginBottom: 4 }}>
                "{deleteConfirmation.name}"
              </Text>
              <Text style={{ color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.regular, fontSize: 11, lineHeight: 16, marginBottom: 16 }}>
                {deleteConfirmation.details}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, justifyContent: 'flex-end' }}>
                <TouchableOpacity onPress={() => setDeleteConfirmation(null)} style={styles.cancelBtn} activeOpacity={0.8}>
                  <Text style={styles.cancelBtnText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={deleteConfirmation.onConfirm} style={[styles.saveBtn, { backgroundColor: '#EF4444' }]} activeOpacity={0.8}>
                  <Text style={[styles.saveBtnText, { paddingVertical: 8, paddingHorizontal: 14 }]}>Yes, Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0B18' },
  safeHeader: { backgroundColor: '#101124', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingTop: 10,
    paddingBottom: 6,
  },
  headerTitleGroup: { flex: 1 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  brandingText: {
    color: 'rgba(255,255,255,0.5)',
    fontFamily: FontFamily.bold,
    fontSize: 9.5,
    letterSpacing: 1.1,
  },
  headerBadge: {
    backgroundColor: 'rgba(255,107,53,0.12)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,107,53,0.25)',
  },
  headerBadgeText: {
    color: Colors.primary,
    fontFamily: FontFamily.bold,
    fontSize: 8.5,
  },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: 16, color: '#fff', letterSpacing: -0.2 },
  headerSubtitle: { fontFamily: FontFamily.regular, fontSize: 10, color: 'rgba(255,255,255,0.4)', marginTop: 1 },

  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16,185,129,0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.25)',
  },
  liveDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#10B981' },
  liveText: { color: '#10B981', fontFamily: FontFamily.bold, fontSize: 10 },

  topActionButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: Spacing.base, paddingVertical: 4 },
  topBtnPrimary: { borderRadius: BorderRadius.xs, overflow: 'hidden' },
  btnGradient: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6 },
  topBtnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10.5 },
  topBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,107,53,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,107,53,0.25)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.xs,
  },
  topBtnSecondaryText: { color: Colors.primary, fontFamily: FontFamily.bold, fontSize: 10.5 },
  topBtnTertiary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(56,189,248,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.25)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.xs,
  },
  topBtnTertiaryText: { color: '#38BDF8', fontFamily: FontFamily.bold, fontSize: 10.5 },

  // Metrics
  metricsContainer: { paddingHorizontal: Spacing.base, paddingVertical: 6, gap: 8 },
  metricCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#121324',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    borderTopWidth: 2,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm,
    minWidth: 130,
  },
  metricIconBox: { width: 28, height: 28, borderRadius: 6, backgroundColor: 'rgba(255,107,53,0.12)', alignItems: 'center', justifyContent: 'center' },
  metricVal: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 14 },
  metricLbl: { color: 'rgba(255,255,255,0.45)', fontFamily: FontFamily.medium, fontSize: 9.5 },

  // Search & Filter
  searchFilterWrapper: { paddingHorizontal: Spacing.base, paddingBottom: 6 },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#16172E',
    borderRadius: BorderRadius.xs,
    paddingHorizontal: 10,
    height: 32,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  searchInput: { flex: 1, color: '#fff', fontFamily: FontFamily.regular, fontSize: 11 },
  filterTabsRow: { gap: 5 },
  filterTabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.04)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  filterTabChipActive: { backgroundColor: 'rgba(255,107,53,0.18)', borderColor: Colors.primary },
  filterTabLabel: { color: 'rgba(255,255,255,0.65)', fontFamily: FontFamily.medium, fontSize: 10.5 },
  filterTabLabelActive: { color: '#fff', fontFamily: FontFamily.bold },

  // Body Content
  scrollContent: { flex: 1, paddingHorizontal: Spacing.base, paddingTop: Spacing.sm, paddingBottom: 100 },
  sectionBlock: { marginBottom: 20 },
  sectionHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  sectionTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 13 },
  miniAddLink: { backgroundColor: 'rgba(255,107,53,0.12)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: BorderRadius.xs },
  miniAddLinkText: { color: Colors.primary, fontFamily: FontFamily.bold, fontSize: 9.5 },

  // Loading & Empty
  loadingContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60, gap: 8 },
  loadingText: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.medium, fontSize: 11 },
  emptyCard: {
    backgroundColor: '#121324',
    borderRadius: BorderRadius.md,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    gap: 4,
  },
  emptyIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.04)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 13 },
  emptySub: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 10.5, textAlign: 'center' },
  emptyActionBtn: { backgroundColor: Colors.primary, paddingHorizontal: 12, paddingVertical: 6, borderRadius: BorderRadius.xs, marginTop: 8 },
  emptyActionText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10.5 },

  // Restaurant Cards
  restaurantGrid: { gap: 10 },
  restaurantCard: {
    backgroundColor: '#121324',
    borderRadius: BorderRadius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    borderTopWidth: 2,
    width: '100%',
    overflow: 'hidden',
  },
  restaurantCardTop: { flexDirection: 'row', gap: 10 },
  restaurantThumb: { width: 58, height: 58, borderRadius: BorderRadius.xs, backgroundColor: 'rgba(255,255,255,0.05)' },
  restCardTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 13, flex: 1, flexShrink: 1 },
  badgePill: { paddingHorizontal: 5, paddingVertical: 1.5, borderRadius: 3, borderWidth: 1 },
  badgePillText: { fontFamily: FontFamily.bold, fontSize: 8.5 },
  restCuisineText: { color: Colors.primary, fontFamily: FontFamily.semiBold, fontSize: 10.5, marginTop: 1 },
  restLocationText: { color: 'rgba(255,255,255,0.45)', fontFamily: FontFamily.regular, fontSize: 9.5, marginTop: 1 },
  restMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4, flexWrap: 'wrap' },
  dotIndicator: { width: 5, height: 5, borderRadius: 2.5 },
  restStatusLabel: { fontFamily: FontFamily.semiBold, fontSize: 9.5 },
  restMetaDivider: { color: 'rgba(255,255,255,0.2)', fontSize: 9 },
  restMetaSmall: { color: 'rgba(255,255,255,0.55)', fontFamily: FontFamily.regular, fontSize: 9.5 },

  // Override box
  overrideControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 5,
    backgroundColor: 'rgba(0,0,0,0.25)',
    padding: 6,
    borderRadius: BorderRadius.xs,
    marginTop: 8,
  },
  enableDisablePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3.5,
    borderRadius: 4,
    borderWidth: 1,
  },
  enableDisablePillActive: {
    backgroundColor: 'rgba(16,185,129,0.12)',
    borderColor: 'rgba(16,185,129,0.3)',
  },
  enableDisablePillInactive: {
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderColor: 'rgba(239,68,68,0.3)',
  },
  enableDisablePillText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  overridePrompt: { color: 'rgba(255,255,255,0.45)', fontFamily: FontFamily.medium, fontSize: 9.5 },
  overridePill: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 3,
  },
  overridePillOpenActive: { backgroundColor: '#10B981' },
  overridePillCloseActive: { backgroundColor: '#EF4444' },
  overridePillText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 8.5 },

  // Card Actions
  restCardActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
  },
  manageMenuButton: {
    flex: 1,
    minWidth: 120,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingVertical: 6,
    borderRadius: BorderRadius.xs,
  },
  manageMenuBtnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10.5 },
  actionIconButton: {
    width: 28,
    height: 28,
    borderRadius: BorderRadius.xs,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Dish Items Grid
  dishItemsGrid: { gap: 8 },
  dishCard: {
    flexDirection: 'row',
    backgroundColor: '#121324',
    borderRadius: BorderRadius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
    gap: 10,
    width: '100%',
    overflow: 'hidden',
  },
  dishImage: { width: 58, height: 58, borderRadius: BorderRadius.xs, backgroundColor: 'rgba(255,255,255,0.05)' },
  dishContentBox: { flex: 1, minWidth: 0 },
  vegBadge: {
    width: 12,
    height: 12,
    borderRadius: 2,
    borderWidth: 1.2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff',
  },
  vegBadgeDot: { width: 4.5, height: 4.5, borderRadius: 2.25 },
  dishCardName: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 12, flex: 1, flexShrink: 1 },
  featuredTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: 'rgba(245,158,11,0.12)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 2,
  },
  featuredTagText: { color: '#F59E0B', fontFamily: FontFamily.bold, fontSize: 8.5 },
  dishCardRestaurant: { color: 'rgba(255,255,255,0.55)', fontFamily: FontFamily.medium, fontSize: 9.5, marginTop: 1 },
  dishCardCategory: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 9.5, marginTop: 1 },
  dishPriceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 4, marginTop: 4 },
  dishFinalPrice: { color: Colors.primary, fontFamily: FontFamily.bold, fontSize: 12 },
  dishOriginalPrice: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 9.5, textDecorationLine: 'line-through' },
  availBadge: { paddingHorizontal: 5, paddingVertical: 1.5, borderRadius: 3 },
  availBadgeText: { fontFamily: FontFamily.bold, fontSize: 8.5 },
  dishCardActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.05)',
  },
  miniActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255,255,255,0.05)',
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 3,
  },
  miniActionText: { fontFamily: FontFamily.semiBold, fontSize: 9.5 },

  // Categories Grid
  categoriesGrid: { gap: 6 },
  categoryCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#121324',
    padding: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  categoryThumb: { width: 38, height: 38, borderRadius: BorderRadius.xs, backgroundColor: 'rgba(255,255,255,0.05)' },
  categoryName: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 12 },
  categorySub: { color: 'rgba(255,255,255,0.45)', fontFamily: FontFamily.regular, fontSize: 9.5, marginTop: 1 },
  catStatusPill: { paddingHorizontal: 5, paddingVertical: 1.5, borderRadius: 3 },
  catStatusText: { fontFamily: FontFamily.bold, fontSize: 8.5 },
  categoryActions: { flexDirection: 'row', gap: 5 },
  catActionBtn: {
    width: 26,
    height: 26,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Modals & Overlay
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

  // Form elements
  inputLabel: { color: 'rgba(255,255,255,0.75)', fontFamily: FontFamily.semiBold, fontSize: 10.5, marginBottom: 3, marginTop: 6 },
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
  cuisineChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  cuisineChip: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  cuisineChipSelected: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  cuisineChipText: { color: 'rgba(255,255,255,0.65)', fontFamily: FontFamily.medium, fontSize: 9.5 },
  cuisineChipTextSelected: { color: '#fff', fontFamily: FontFamily.bold },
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
  cancelBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: BorderRadius.xs, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  cancelBtnText: { color: '#fff', fontFamily: FontFamily.medium, fontSize: 10.5 },
  saveBtn: { borderRadius: BorderRadius.xs, overflow: 'hidden' },
  saveBtnGradient: { paddingHorizontal: 14, paddingVertical: 7, alignItems: 'center', justifyContent: 'center' },
  saveBtnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10.5 },

  // Menu Manager Modal
  menuManagerCard: {
    width: '100%',
    maxWidth: 700,
    height: '85%',
    backgroundColor: '#121324',
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  menuManagerHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.base,
    backgroundColor: '#16172E',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  menuManagerRestName: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 14 },
  menuManagerRestSub: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: 10, marginTop: 1 },
  menuManagerActionBar: {
    padding: Spacing.base,
    backgroundColor: '#101124',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
    gap: 8,
  },
  addDishToRestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: Colors.primary,
    padding: 8,
    borderRadius: BorderRadius.xs,
  },
  addDishToRestBtnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 11 },
  menuCatFilterChip: { backgroundColor: 'rgba(255,255,255,0.05)', paddingHorizontal: 9, paddingVertical: 4, borderRadius: BorderRadius.full },
  menuCatFilterChipActive: { backgroundColor: 'rgba(255,107,53,0.2)', borderWidth: 1, borderColor: Colors.primary },
  menuCatFilterText: { color: 'rgba(255,255,255,0.65)', fontFamily: FontFamily.medium, fontSize: 9.5 },
  menuCatFilterTextActive: { color: Colors.primary, fontFamily: FontFamily.bold },
  menuManagerDishRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#16172E',
    padding: 10,
    borderRadius: BorderRadius.md,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  menuDishThumb: { width: 44, height: 44, borderRadius: BorderRadius.xs, backgroundColor: 'rgba(255,255,255,0.05)' },
  menuDishName: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 11 },
  menuDishCategory: { color: 'rgba(255,255,255,0.55)', fontFamily: FontFamily.medium, fontSize: 9.5, marginTop: 1 },
  menuDishDesc: { color: 'rgba(255,255,255,0.35)', fontFamily: FontFamily.regular, fontSize: 8.5, marginTop: 1 },
  menuActionPill: {
    width: 24,
    height: 24,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Timings Day Row
  dayTimingRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
  },
  dayTimingName: { color: '#fff', fontFamily: FontFamily.medium, fontSize: 11, width: 85 },
  timeInput: {
    backgroundColor: '#16172E',
    borderRadius: 4,
    color: Colors.primary,
    fontFamily: FontFamily.bold,
    fontSize: 10.5,
    paddingHorizontal: 6,
    paddingVertical: 3,
    width: 70,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
});
