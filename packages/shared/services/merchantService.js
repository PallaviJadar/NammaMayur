/**
 * NammaMayur Merchant Service
 * 100% Realtime Firestore Integration (Project: your-firebase-project-id)
 * Supports RESTAURANT, SHOP, and OTHER BUSINESS with strict field isolation and operating hour calculations.
 */

import { db, storage } from '../firebaseConfig';
import {
  collection, getDocs, getDoc, doc, setDoc, updateDoc, deleteDoc, query, where, onSnapshot
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { compressAndResizeImage } from '../utils/imageOptimizer';
import { normalizeMerchantImages } from './imageResolver';

export const BUSINESS_TYPES = {
  RESTAURANT: 'RESTAURANT',
  SHOP: 'SHOP',
  GROCERY: 'GROCERY',
  MEAT_AND_EGGS: 'MEAT_AND_EGGS',
  OTHER: 'OTHER',
};

export const MEAT_EGGS_CATEGORIES = [
  'Fresh Chicken',
  'Fresh Mutton',
  'Fish & Seafood',
  'Farm Fresh Eggs',
  'Country Chicken & Nati Eggs',
  'Frozen & Ready to Cook',
  'Other Meat & Poultry',
];

export const GROCERY_CATEGORIES = [
  'Grocery & Supermarket',
  'Daily Kirana & Provisions',
  'Supermarket',
  'Organic & Gourmet',
  'Fruits & Vegetables',
  'Dairy & Cold Storage',
  'Wholesale Grocery',
  'Other Grocery & Staples',
];

export const SHOP_CATEGORIES = [
  'Clothing & Fashion',
  'Electronics & Mobiles',
  'Bakery & Confectionery',
  'Stationery & Books',
  'Footwear & Accessories',
  'Hardware & Tools',
  'Gift Shop & Toys',
  'Grocery & Supermarket',
  'Other Local Retail',
];

export const CUISINE_OPTIONS = [
  'North Indian',
  'South Indian',
  'Biryani',
  'Chinese',
  'Fast Food',
  'Bakery & Cakes',
  'Cafe & Beverages',
  'Desserts & Ice Cream',
  'Street Food',
];

export const ADMIN_OVERRIDE = {
  NONE: 'NONE',
  FORCE_OPEN: 'FORCE_OPEN',
  FORCE_CLOSE: 'FORCE_CLOSE',
  TEMPORARILY_CLOSED: 'TEMPORARILY_CLOSED',
};

let localMerchantsStore = [];

/**
 * Checks if a merchant is classified as a Local Shop or eligible Local Business (non-food, non-meat)
 */
export function isShopOrLocalBusiness(merchant) {
  if (!merchant) return false;
  const bType = (merchant.businessType || '').toUpperCase();
  const mId = merchant.id || merchant.merchantId || '';

  // Exclude restaurants
  if (bType === BUSINESS_TYPES.RESTAURANT || bType === 'RESTAURANT' || mId.startsWith('rest_')) {
    return false;
  }

  // Exclude meat & eggs merchants
  if (
    bType === BUSINESS_TYPES.MEAT_AND_EGGS ||
    bType === 'MEAT_AND_EGGS' ||
    bType === 'MEAT_EGGS' ||
    merchant.serviceType === 'MEAT_AND_EGGS' ||
    mId.startsWith('mch_meat_') ||
    mId.startsWith('meat_')
  ) {
    return false;
  }

  // Include standard shops and eligible other/local retail businesses
  return (
    bType === BUSINESS_TYPES.SHOP ||
    bType === 'SHOP' ||
    bType === BUSINESS_TYPES.OTHER ||
    bType === 'OTHER' ||
    bType === 'LOCAL_BUSINESS' ||
    bType === 'OTHER_BUSINESS' ||
    mId.startsWith('mch_shop_')
  );
}

/**
 * Check if merchant is currently open based on operating hours and Admin Overrides
 */
export function isMerchantOpen(merchant) {
  if (!merchant) return false;
  const status = (merchant.status || '').toLowerCase();
  if (status !== 'active' && merchant.isActive !== true) return false;

  // Emergency Admin Overrides
  if (merchant.adminOverride === ADMIN_OVERRIDE.FORCE_OPEN) return true;
  if (merchant.adminOverride === ADMIN_OVERRIDE.FORCE_CLOSE) return false;
  if (merchant.adminOverride === ADMIN_OVERRIDE.TEMPORARILY_CLOSED) return false;

  // Anchor to Indian Standard Time (IST - Asia/Kolkata)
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

    const todaySchedule = merchant.operatingHours?.[todayName];
    let openTimeStr = merchant.openingTime || '09:00 AM';
    let closeTimeStr = merchant.closingTime || '10:00 PM';

    if (todaySchedule) {
      if (todaySchedule.closed) return false;
      if (todaySchedule.open) openTimeStr = todaySchedule.open;
      if (todaySchedule.close) closeTimeStr = todaySchedule.close;
    }

    const parseTime = (tStr) => {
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

    const openMin = parseTime(openTimeStr);
    const closeMin = parseTime(closeTimeStr);

    if (openMin !== null && closeMin !== null) {
      if (openMin <= closeMin) {
        return currentMinutes >= openMin && currentMinutes < closeMin;
      } else {
        // Crosses midnight
        return currentMinutes >= openMin || currentMinutes < closeMin;
      }
    }
  } catch (e) {
    // Fallback to manual flag
  }

  return merchant.isOpen !== false;
}

/**
 * Real-time listener for all merchants
 */
export function listenToMerchants(callback) {
  if (!db) {
    callback(localMerchantsStore);
    return () => {};
  }

  try {
    const colRef = collection(db, 'merchants');
    const unsubscribe = onSnapshot(colRef, (snap) => {
      const merchants = snap.docs.map(docSnap => {
        const d = docSnap.data() || {};
        return normalizeMerchantImages({
          id: docSnap.id,
          merchantId: docSnap.id,
          ...d,
          isCurrentlyOpen: isMerchantOpen(d),
        });
      });
      merchants.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      localMerchantsStore = merchants;
      callback(merchants);
    }, (err) => {
      console.warn('[NammaMayur Firebase] Merchants listener notice:', err?.message);
      callback(localMerchantsStore.map(normalizeMerchantImages));
    });
    return unsubscribe;
  } catch (err) {
    console.warn('[NammaMayur Firebase] Merchants listener error:', err?.message);
    callback(localMerchantsStore.map(normalizeMerchantImages));
    return () => {};
  }
}

/**
 * Real-time listener for merchants filtered by businessType (e.g. MEAT_AND_EGGS, RESTAURANT, SHOP)
 */
export function listenToMerchantsByBusinessType(businessType, callback) {
  if (!db) {
    const filtered = localMerchantsStore.filter(m => m.businessType === businessType).map(normalizeMerchantImages);
    callback(filtered);
    return () => {};
  }

  try {
    const colRef = collection(db, 'merchants');
    const q = businessType ? query(colRef, where('businessType', '==', businessType)) : colRef;
    const unsubscribe = onSnapshot(q, (snap) => {
      const merchants = snap.docs.map(docSnap => {
        const d = docSnap.data() || {};
        return normalizeMerchantImages({
          id: docSnap.id,
          merchantId: docSnap.id,
          ...d,
          isCurrentlyOpen: isMerchantOpen(d),
        });
      });
      merchants.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      callback(merchants);
    }, (err) => {
      console.warn('[NammaMayur Firebase] Merchants by type listener notice:', err?.message);
      const filtered = localMerchantsStore.filter(m => m.businessType === businessType).map(normalizeMerchantImages);
      callback(filtered);
    });
    return unsubscribe;
  } catch (err) {
    console.warn('[NammaMayur Firebase] Merchants by type listener error:', err?.message);
    callback([]);
    return () => {};
  }
}

/**
 * Fetch all merchants with optional type filtering
 */
export async function getMerchants(businessType = null) {
  if (!db) {
    const list = businessType ? localMerchantsStore.filter(m => m.businessType === businessType) : localMerchantsStore;
    return list.map(normalizeMerchantImages);
  }

  try {
    const colRef = collection(db, 'merchants');
    const q = businessType ? query(colRef, where('businessType', '==', businessType)) : colRef;
    const snap = await getDocs(q);

    if (snap.empty) return [];
    return snap.docs.map(docSnap => {
      const d = docSnap.data() || {};
      return normalizeMerchantImages({
        id: docSnap.id,
        merchantId: docSnap.id,
        ...d,
        isCurrentlyOpen: isMerchantOpen(d),
      });
    });
  } catch (err) {
    console.warn('[NammaMayur Firebase] getMerchants notice:', err?.message);
    return localMerchantsStore.map(normalizeMerchantImages);
  }
}

/**
 * Fetch a single Merchant by ID
 */
export async function getMerchantById(merchantId) {
  if (!merchantId) return null;
  const local = localMerchantsStore.find(m => m.id === merchantId || m.merchantId === merchantId);
  if (local) return normalizeMerchantImages(local);

  if (!db) return null;

  try {
    let docSnap = await getDoc(doc(db, 'merchants', merchantId));
    if (!docSnap.exists()) {
      docSnap = await getDoc(doc(db, 'restaurants', merchantId));
    }
    if (!docSnap.exists()) return null;

    const data = docSnap.data() || {};
    return normalizeMerchantImages({
      id: docSnap.id,
      merchantId: docSnap.id,
      ...data,
      isCurrentlyOpen: isMerchantOpen(data),
    });
  } catch (err) {
    console.warn('[NammaMayur Firebase] getMerchantById error:', err?.message);
    return null;
  }
}

/**
 * Real-time listener for a single merchant document
 */
export function listenToMerchant(merchantId, callback) {
  if (!db || !merchantId) {
    const local = localMerchantsStore.find(m => m.id === merchantId || m.merchantId === merchantId);
    callback(local ? normalizeMerchantImages(local) : null);
    return () => {};
  }

  try {
    const docRef = doc(db, 'merchants', merchantId);
    const unsubscribe = onSnapshot(docRef, (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data() || {};
        callback(normalizeMerchantImages({
          id: docSnap.id,
          merchantId: docSnap.id,
          ...data,
          isCurrentlyOpen: isMerchantOpen(data),
        }));
      } else {
        callback(null);
      }
    }, (err) => {
      console.warn('[NammaMayur Firebase] listenToMerchant error:', err?.message);
      const local = localMerchantsStore.find(m => m.id === merchantId || m.merchantId === merchantId);
      callback(local ? normalizeMerchantImages(local) : null);
    });
    return unsubscribe;
  } catch (e) {
    callback(null);
    return () => {};
  }
}

/**
 * Upload and compress store / merchant image to Firebase Storage
 */
export async function uploadMerchantImage(fileOrBlob, identifier = 'merchant') {
  if (!fileOrBlob) return null;
  try {
    let compressed = fileOrBlob;
    if (typeof compressAndResizeImage === 'function') {
      try {
        compressed = await compressAndResizeImage(fileOrBlob, 800, 600, 0.75);
      } catch (cErr) {
        console.warn('[MerchantService] Compression notice:', cErr?.message);
      }
    }

    if (storage) {
      try {
        const cleanId = String(identifier).replace(/[^a-zA-Z0-9_-]/g, '_');
        const fileName = `${cleanId}_${Date.now()}.jpg`;
        const storageRef = ref(storage, `merchants/${fileName}`);

        if (typeof compressed === 'string' && compressed.startsWith('data:')) {
          const res = await fetch(compressed);
          const blob = await res.blob();
          await uploadBytes(storageRef, blob, { contentType: 'image/jpeg' });
          const downloadUrl = await getDownloadURL(storageRef);
          return downloadUrl;
        } else if (fileOrBlob instanceof Blob || fileOrBlob instanceof File) {
          await uploadBytes(storageRef, fileOrBlob, { contentType: fileOrBlob.type || 'image/jpeg' });
          const downloadUrl = await getDownloadURL(storageRef);
          return downloadUrl;
        }
      } catch (storageErr) {
        console.warn('[MerchantService] Storage upload notice, using compressed image fallback:', storageErr?.message);
        if (typeof compressed === 'string') return compressed;
      }
    }

    return typeof compressed === 'string' ? compressed : null;
  } catch (err) {
    console.error('[MerchantService] uploadMerchantImage error:', err);
    throw err;
  }
}

/**
 * Create a new Merchant with strict field scoping
 */
export async function createMerchant(merchantData) {
  const newId = merchantData.id || `mch_${Date.now()}`;
  const now = new Date().toISOString();
  const bType = merchantData.businessType || BUSINESS_TYPES.SHOP;
  const storeImg = merchantData.image || merchantData.imageUrl || merchantData.banner || merchantData.logo || 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=600&q=60';
  const bannerImg = merchantData.customBannerImageUrl || merchantData.banner || merchantData.bannerImage || merchantData.bannerUrl || merchantData.bannerImageUrl || storeImg;
  const finalLat = merchantData.latitude !== undefined && merchantData.latitude !== null && Number.isFinite(Number(merchantData.latitude)) ? Number(merchantData.latitude) : (merchantData.lat !== undefined && merchantData.lat !== null && Number.isFinite(Number(merchantData.lat)) ? Number(merchantData.lat) : null);
  const finalLng = merchantData.longitude !== undefined && merchantData.longitude !== null && Number.isFinite(Number(merchantData.longitude)) ? Number(merchantData.longitude) : (merchantData.lng !== undefined && merchantData.lng !== null && Number.isFinite(Number(merchantData.lng)) ? Number(merchantData.lng) : null);

  const baseRecord = {
    id: newId,
    merchantId: newId,
    name: merchantData.name || 'New Merchant',
    businessType: bType,
    description: merchantData.description || '',
    phone: merchantData.phone || '',
    email: merchantData.email || '',
    address: merchantData.address || '',
    area: merchantData.area || 'Rabkavi Banhatti',
    city: merchantData.city || 'Rabkavi Banhatti',
    latitude: finalLat,
    longitude: finalLng,
    lat: finalLat,
    lng: finalLng,
    image: storeImg,
    imageUrl: storeImg,
    logo: storeImg,
    banner: bannerImg,
    bannerImage: bannerImg,
    bannerUrl: bannerImg,
    bannerImageUrl: bannerImg,
    customBannerImageUrl: bannerImg,
    openingTime: merchantData.openingTime || '09:00 AM',
    closingTime: merchantData.closingTime || '09:00 PM',
    status: merchantData.status || 'active',
    isActive: merchantData.isActive !== undefined ? merchantData.isActive : (merchantData.status !== 'inactive'),
    isOpen: merchantData.isOpen !== undefined ? merchantData.isOpen : true,
    adminOverride: merchantData.adminOverride || ADMIN_OVERRIDE.NONE,
    rating: merchantData.rating || 5.0,
    reviewCount: merchantData.reviewCount || 0,
    createdAt: now,
    updatedAt: now,
  };

  // Scoped classification by Business Type
  if (bType === BUSINESS_TYPES.RESTAURANT) {
    baseRecord.category = 'FOOD';
    baseRecord.cuisine = merchantData.cuisine || 'North Indian, South Indian';
    baseRecord.prepTime = merchantData.prepTime || '25-30 min';
    baseRecord.minOrder = parseFloat(merchantData.minOrder) || 100;
    baseRecord.isVeg = merchantData.isVeg || false;
  } else if (bType === BUSINESS_TYPES.GROCERY) {
    baseRecord.category = merchantData.category || 'Grocery & Supermarket';
    baseRecord.serviceType = 'GROCERY';
  } else if (bType === BUSINESS_TYPES.MEAT_AND_EGGS || bType === 'MEAT_AND_EGGS' || bType === 'MEAT_EGGS') {
    baseRecord.category = merchantData.category || 'Fresh Chicken';
    baseRecord.serviceType = 'MEAT_AND_EGGS';
  } else if (bType === BUSINESS_TYPES.SHOP) {
    // SHOP: Shop Category only
    baseRecord.category = merchantData.category || 'Clothing & Fashion';
  } else {
    // OTHER
    baseRecord.category = merchantData.category || 'General Business';
  }

  baseRecord.isCurrentlyOpen = isMerchantOpen(baseRecord);

  localMerchantsStore.unshift(baseRecord);

  if (db) {
    try {
      await setDoc(doc(db, 'merchants', newId), baseRecord);
    } catch (err) {
      console.warn('[NammaMayur Firebase] createMerchant write notice:', err?.message);
    }
  }

  return baseRecord;
}

/**
 * Update Merchant details or emergency override
 */
export async function updateMerchant(id, updateFields) {
  const index = localMerchantsStore.findIndex(m => m.id === id);
  if (index !== -1) {
    localMerchantsStore[index] = {
      ...localMerchantsStore[index],
      ...updateFields,
      updatedAt: new Date().toISOString(),
    };
    localMerchantsStore[index].isCurrentlyOpen = isMerchantOpen(localMerchantsStore[index]);
  }

  if (db) {
    try {
      await updateDoc(doc(db, 'merchants', id), {
        ...updateFields,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('[NammaMayur Firebase] updateMerchant notice:', err?.message);
    }
  }
}

/**
 * Delete Merchant with validation against existing catalog products
 */
export async function deleteMerchant(id, force = false) {
  if (!force && db) {
    try {
      const q = query(collection(db, 'products'), where('merchantId', '==', id));
      const snap = await getDocs(q);
      if (!snap.empty) {
        throw new Error(`Cannot delete merchant: ${snap.size} product(s) exist in catalog for this store. Please reassign or delete the products first.`);
      }
    } catch (err) {
      if (err.message.includes('Cannot delete merchant')) throw err;
      console.warn('[NammaMayur Firebase] Product check warning:', err?.message);
    }
  }

  const index = localMerchantsStore.findIndex(m => m.id === id);
  if (index !== -1) {
    localMerchantsStore.splice(index, 1);
  }

  if (db) {
    try {
      await deleteDoc(doc(db, 'merchants', id));
    } catch (err) {
      console.warn('[NammaMayur Firebase] deleteMerchant notice:', err?.message);
    }
  }
}
