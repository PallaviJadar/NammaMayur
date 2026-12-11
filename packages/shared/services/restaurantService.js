/**
 * Restaurant & Food Service - NammaMayur Platform Engine
 * 100% Real Firebase Integration (your-firebase-project-id) - Zero Hardcoded Demo Fallbacks
 * Maps seamlessly to unified 'merchants' (where businessType == 'RESTAURANT') & 'products' collections.
 */

import { isFirebaseConfigured, db, storage } from '../firebaseConfig';
import {
  collection, doc, addDoc, setDoc, updateDoc, deleteDoc, getDocs, getDoc, query, where, onSnapshot
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { getProductsByMerchant, createProduct, PRODUCT_TYPES, FOOD_TYPE, PRODUCT_AVAILABILITY } from './catalogService';
import { isMerchantOpen, ADMIN_OVERRIDE, BUSINESS_TYPES } from './merchantService';
import { normalizeMerchantImages } from './imageResolver';

export const MERCHANT_STATUS = {
  PENDING: 'pending',
  ACTIVE: 'active',
  TEMPORARILY_CLOSED: 'temporarily_closed',
  SUSPENDED: 'suspended',
  INACTIVE: 'inactive',
  REJECTED: 'rejected',
};

/**
 * Check if restaurant is currently open based on operating hours, 7-day schedule, and Admin Overrides.
 * Returns an evaluation object: { isOpen: boolean, statusText: string }
 */
export function isRestaurantCurrentlyOpen(restaurant) {
  if (!restaurant) return { isOpen: false, statusText: 'Closed' };

  // 1. Check if disabled / inactive (Must not be open regardless of normal hours)
  const status = (restaurant.status || '').toLowerCase();
  const isEnabled = status === 'active' || restaurant.isActive === true;
  if (!isEnabled) {
    return { isOpen: false, statusText: 'Disabled' };
  }

  // 2. Emergency Admin Overrides
  if (restaurant.adminOverride === ADMIN_OVERRIDE.FORCE_OPEN) {
    return { isOpen: true, statusText: 'Open (Admin Override)' };
  }
  if (restaurant.adminOverride === ADMIN_OVERRIDE.FORCE_CLOSE || restaurant.adminOverride === ADMIN_OVERRIDE.TEMPORARILY_CLOSED) {
    return { isOpen: false, statusText: 'Temporarily Closed' };
  }

  // 3. Evaluate 7-day schedule & daily operating hours (Anchored to IST - Asia/Kolkata)
  try {
    const now = new Date();
    let todayName = 'Monday';
    let currentMinutes = now.getHours() * 60 + now.getMinutes();

    try {
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Kolkata',
        weekday: 'long',
        hour: 'numeric',
        minute: 'numeric',
        hour12: false,
      });
      const parts = formatter.formatToParts(now);
      todayName = parts.find(p => p.type === 'weekday')?.value || todayName;
      const rawHour = parseInt(parts.find(p => p.type === 'hour')?.value || '0', 10);
      const min = parseInt(parts.find(p => p.type === 'minute')?.value || '0', 10);
      currentMinutes = (rawHour % 24) * 60 + min;
    } catch (tzErr) {
      const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      todayName = days[now.getDay()];
    }

    const todaySchedule = restaurant.operatingHours?.[todayName];

    let openTimeStr = restaurant.openingTime || '09:00 AM';
    let closeTimeStr = restaurant.closingTime || '10:00 PM';

    if (todaySchedule) {
      if (todaySchedule.closed) {
        return { isOpen: false, statusText: 'Closed Today' };
      }
      if (todaySchedule.open) openTimeStr = todaySchedule.open;
      if (todaySchedule.close) closeTimeStr = todaySchedule.close;
    }

    const parseTimeToMinutes = (tStr) => {
      if (!tStr) return null;
      const str = tStr.toString().trim();
      const match = str.match(/^(\d{1,2}):(\d{2})(?:\s*(AM|PM))?$/i);
      if (!match) return null;

      let hours = parseInt(match[1], 10);
      const minutes = parseInt(match[2], 10);
      const meridian = match[3]?.toUpperCase();

      if (meridian === 'PM' && hours < 12) hours += 12;
      if (meridian === 'AM' && hours === 12) hours = 0;

      return hours * 60 + minutes;
    };

    const openMin = parseTimeToMinutes(openTimeStr);
    const closeMin = parseTimeToMinutes(closeTimeStr);

    if (openMin !== null && closeMin !== null) {
      let isWithinHours = false;
      if (openMin <= closeMin) {
        // Standard same-day window e.g. 12:00 (720) to 22:00 (1320)
        // 11:59 -> Closed | 12:00 -> Open | 21:59 -> Open | 22:00 -> Closed | 22:15 -> Closed
        isWithinHours = currentMinutes >= openMin && currentMinutes < closeMin;
      } else {
        // Midnight-crossing window e.g. 18:00 to 02:00
        isWithinHours = currentMinutes >= openMin || currentMinutes < closeMin;
      }

      return {
        isOpen: isWithinHours,
        statusText: isWithinHours ? 'Open Now' : 'Closed',
      };
    }
  } catch (err) {
    console.warn('[RestaurantService] Operating hours evaluator error:', err);
  }

  const manualOpen = restaurant.isOpen !== false;
  return {
    isOpen: manualOpen,
    statusText: manualOpen ? 'Open Now' : 'Closed',
  };
}

/**
 * Get all active food restaurants with real-time status evaluation
 */
export const getRestaurants = async (filters = {}) => {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const colRef = collection(db, 'merchants');
    const q = query(colRef, where('businessType', '==', BUSINESS_TYPES.RESTAURANT));
    const snap = await getDocs(q);

    if (snap.empty) {
      // Check legacy restaurants collection if merchants is empty
      const legacySnap = await getDocs(collection(db, 'restaurants'));
      return legacySnap.docs.map(d => {
        const dData = d.data() || {};
        const openEval = isRestaurantCurrentlyOpen(dData);
        return normalizeMerchantImages({
          id: d.id,
          merchantId: d.id,
          ...dData,
          isCurrentlyOpen: openEval.isOpen,
          openStatus: openEval,
        });
      });
    }

    const list = snap.docs.map(d => {
      const dData = d.data() || {};
      const openEval = isRestaurantCurrentlyOpen(dData);
      return normalizeMerchantImages({
        id: d.id,
        merchantId: d.id,
        ...dData,
        isCurrentlyOpen: openEval.isOpen,
        openStatus: openEval,
      });
    });

    if (filters.category) {
      return list.filter(r => (r.cuisine || '').toLowerCase().includes(filters.category.toLowerCase()));
    }
    return list;
  } catch (error) {
    console.warn('[NammaMayur Firebase] Error fetching restaurants:', error?.message);
    return [];
  }
};

/**
 * Real-time listener for restaurants
 */
export const listenToRestaurants = (callback) => {
  if (!isFirebaseConfigured || !db) {
    callback([]);
    return () => {};
  }
  try {
    const colRef = collection(db, 'merchants');
    const q = query(colRef, where('businessType', '==', BUSINESS_TYPES.RESTAURANT));
    return onSnapshot(q, (snap) => {
      const list = snap.docs.map(d => {
        const dData = d.data() || {};
        const openEval = isRestaurantCurrentlyOpen(dData);
        return normalizeMerchantImages({
          id: d.id,
          merchantId: d.id,
          ...dData,
          isCurrentlyOpen: openEval.isOpen,
          openStatus: openEval,
        });
      });
      callback(list);
    }, (err) => {
      console.warn('[NammaMayur Firebase] Restaurants listener notice:', err?.message);
      callback([]);
    });
  } catch (e) {
    callback([]);
    return () => {};
  }
};

/**
 * Get restaurant by ID with its menu products
 */
export const getRestaurantWithMenu = async (restaurantId) => {
  if (!isFirebaseConfigured || !db || !restaurantId) return null;
  try {
    let restaurantDoc = await getDoc(doc(db, 'merchants', restaurantId));
    if (!restaurantDoc.exists()) {
      restaurantDoc = await getDoc(doc(db, 'restaurants', restaurantId));
    }
    if (!restaurantDoc.exists()) return null;

    const restaurantData = restaurantDoc.data();
    const openEval = isRestaurantCurrentlyOpen(restaurantData);
    const menuProducts = await getProductsByMerchant(restaurantId);

    return normalizeMerchantImages({
      id: restaurantDoc.id,
      merchantId: restaurantDoc.id,
      ...restaurantData,
      isCurrentlyOpen: openEval.isOpen,
      openStatus: openEval,
      menuItems: menuProducts,
    });
  } catch (error) {
    console.error('[NammaMayur Firebase] Error fetching restaurant menu:', error?.message);
    return null;
  }
};

/**
 * Toggle restaurant open/closed or Admin override
 */
export const toggleRestaurantStatus = async (restaurantId, isOpen, adminOverride = ADMIN_OVERRIDE.NONE) => {
  if (!isFirebaseConfigured || !db) return;
  try {
    await updateDoc(doc(db, 'merchants', restaurantId), {
      isOpen,
      adminOverride,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    try {
      await updateDoc(doc(db, 'restaurants', restaurantId), {
        isOpen,
        adminOverride,
        updatedAt: new Date().toISOString()
      });
    } catch (e) {
      console.error('Error toggling restaurant status:', error);
    }
  }
};

/**
 * Update restaurant details (Admin)
 */
export const updateRestaurant = async (restaurantId, updateFields) => {
  if (!isFirebaseConfigured || !db || !restaurantId) return;
  try {
    const payload = {
      ...updateFields,
      updatedAt: new Date().toISOString(),
    };
    await updateDoc(doc(db, 'merchants', restaurantId), payload);
  } catch (error) {
    try {
      await updateDoc(doc(db, 'restaurants', restaurantId), {
        ...updateFields,
        updatedAt: new Date().toISOString(),
      });
    } catch (e) {
      console.error('[NammaMayur Firebase] Error updating restaurant:', error);
      throw error;
    }
  }
};

/**
 * Delete restaurant with safety check for existing menu products
 */
export const deleteRestaurant = async (restaurantId, force = false) => {
  if (!isFirebaseConfigured || !db || !restaurantId) return;
  if (!force) {
    try {
      const q = query(collection(db, 'products'), where('merchantId', '==', restaurantId));
      const snap = await getDocs(q);
      if (!snap.empty) {
        throw new Error(`Cannot delete restaurant: ${snap.size} food item(s) exist in menu. Please delete or reassign food items first.`);
      }
    } catch (err) {
      if (err.message.includes('Cannot delete restaurant')) throw err;
      console.warn('[NammaMayur Firebase] Product check warning:', err?.message);
    }
  }

  try {
    await deleteDoc(doc(db, 'merchants', restaurantId));
  } catch (error) {
    try {
      await deleteDoc(doc(db, 'restaurants', restaurantId));
    } catch (e) {
      console.error('[NammaMayur Firebase] Error deleting restaurant:', error);
      throw error;
    }
  }
};

/**
 * Update Restaurant Operating Timings
 */
export const updateRestaurantTimings = async (restaurantId, openingTime, closingTime) => {
  if (!isFirebaseConfigured || !db) return;
  try {
    await updateDoc(doc(db, 'merchants', restaurantId), {
      openingTime,
      closingTime,
      updatedAt: new Date().toISOString()
    });
  } catch (error) {
    console.error('Error updating operating hours:', error);
  }
};

/**
 * Add new restaurant (Admin)
 */
export const addRestaurant = async (restaurantData, imageFile) => {
  if (!isFirebaseConfigured || !db) return null;
  try {
    let imageUrl = restaurantData.image || restaurantData.logo || '';
    if (imageFile && storage) {
      const storageRef = ref(storage, `restaurants/${Date.now()}_${imageFile.name}`);
      await uploadBytes(storageRef, imageFile);
      imageUrl = await getDownloadURL(storageRef);
    }

    const newId = restaurantData.id || `mch_rest_${Date.now()}`;
    const docData = {
      id: newId,
      merchantId: newId,
      name: restaurantData.name || 'New Restaurant',
      businessType: BUSINESS_TYPES.RESTAURANT,
      category: 'FOOD',
      cuisine: restaurantData.cuisine || 'North Indian, South Indian',
      prepTime: restaurantData.prepTime || '25-30 min',
      minOrder: parseFloat(restaurantData.minOrder) || 100,
      isVeg: restaurantData.isVeg || false,
      logo: imageUrl,
      banner: imageUrl,
      openingTime: restaurantData.openingTime || '09:00 AM',
      closingTime: restaurantData.closingTime || '10:00 PM',
      phone: restaurantData.phone || '',
      email: restaurantData.email || '',
      address: restaurantData.address || '',
      area: restaurantData.area || 'Rabkavi Banhatti',
      city: restaurantData.city || 'Rabkavi Banhatti',
      isOpen: restaurantData.isOpen !== undefined ? restaurantData.isOpen : true,
      status: restaurantData.status || MERCHANT_STATUS.ACTIVE,
      adminOverride: restaurantData.adminOverride || ADMIN_OVERRIDE.NONE,
      rating: 5.0,
      reviewCount: 0,
      operatingHours: restaurantData.operatingHours || {
        Monday: { open: '09:00', close: '22:00', closed: false },
        Tuesday: { open: '09:00', close: '22:00', closed: false },
        Wednesday: { open: '09:00', close: '22:00', closed: false },
        Thursday: { open: '09:00', close: '22:00', closed: false },
        Friday: { open: '09:00', close: '22:00', closed: false },
        Saturday: { open: '09:00', close: '22:30', closed: false },
        Sunday: { open: '09:00', close: '22:30', closed: false },
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await setDoc(doc(db, 'merchants', newId), docData);
    return newId;
  } catch (error) {
    console.error('Error adding restaurant:', error);
    throw error;
  }
};

/**
 * Add menu item to restaurant (delegates to catalogService)
 */
export const addMenuItem = async (restaurantId, itemData) => {
  return createProduct({
    ...itemData,
    merchantId: restaurantId,
    productType: PRODUCT_TYPES.FOOD,
  });
};

/**
 * Search restaurants by name or cuisine
 */
export const searchRestaurants = async (searchQuery) => {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const list = await getRestaurants();
    const q = (searchQuery || '').toLowerCase();
    return list.filter(r => (r.name || '').toLowerCase().includes(q) || (r.cuisine || '').toLowerCase().includes(q));
  } catch (error) {
    console.warn('[NammaMayur Firebase] Error searching restaurants:', error?.message);
    return [];
  }
};
