/**
 * Centralized Authoritative Offers, Promotions, Coupons & Advertising Engine
 * NammaMayur Platform (your-firebase-project-id)
 *
 * Provides realtime synchronization, coupon validation, dynamic discount calculation,
 * stacking rules, popup advertising frequency/cooldown management, and immutable audit trails.
 */

let db = null;
let isFirebaseConfigured = false;
let firestore = null;

function sanitizeFirestoreDocument(input, options = {}) {
  const { fallbackNumber = 0 } = options;

  function cleanValue(val) {
    if (val === undefined) return undefined;
    if (val === null) return null;
    if (typeof val === 'number') {
      return Number.isFinite(val) ? val : fallbackNumber;
    }
    if (typeof val === 'boolean' || typeof val === 'string') {
      return val;
    }
    if (val instanceof Date) {
      return val.toISOString();
    }
    if (typeof val?.toDate === 'function') {
      return val.toDate().toISOString();
    }
    if (Array.isArray(val)) {
      return val
        .map(item => cleanValue(item))
        .filter(item => item !== undefined);
    }
    if (typeof val === 'object') {
      const cleanObj = {};
      for (const [k, v] of Object.entries(val)) {
        if (v === undefined) continue;
        const cleaned = cleanValue(v);
        if (cleaned !== undefined) {
          cleanObj[k] = cleaned;
        }
      }
      return cleanObj;
    }
    return String(val);
  }

  const result = cleanValue(input);
  return result !== undefined && result !== null ? result : {};
}

try {
  const sanitizer = require('./firestoreSanitizer');
  const extSanitizer = sanitizer?.sanitizeFirestoreDocument || sanitizer?.default?.sanitizeFirestoreDocument;
  if (typeof extSanitizer === 'function') {
    const origSanitize = sanitizeFirestoreDocument;
    sanitizeFirestoreDocument = (doc, opts) => origSanitize(extSanitizer(doc, opts), opts);
  }
} catch (e) {}

try {
  const fbConfig = require('../firebaseConfig');
  db = fbConfig.db;
  isFirebaseConfigured = fbConfig.isFirebaseConfigured !== false;
  firestore = require('firebase/firestore');
} catch (e) {
  try {
    firestore = require('firebase/firestore');
  } catch (e2) {}
}

function setPromotionServiceDb(customDb) {
  if (customDb) {
    db = customDb;
    isFirebaseConfigured = true;
  }
}

const {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  increment,
  writeBatch
} = firestore || {};

// ---------------------------------------------------------------------------
// Canonical Constants & Enums
// ---------------------------------------------------------------------------

const PROMOTION_SERVICES = {
  ALL: 'ALL',
  FOOD_ORDER: 'FOOD_ORDER',
  SHOP_ORDER: 'SHOP_ORDER',
  GROCERY: 'GROCERY',
  MEAT_AND_EGGS: 'MEAT_AND_EGGS',
  TAXI_BOOKING: 'TAXI_BOOKING',
  PARCEL_DELIVERY: 'PARCEL_DELIVERY',
};

const PROMOTION_TYPES = {
  PERCENTAGE: 'PERCENTAGE',
  FLAT: 'FLAT',
  FREE_DELIVERY: 'FREE_DELIVERY',
  SERVICE_SPECIFIC: 'SERVICE_SPECIFIC',
  MERCHANT_SPECIFIC: 'MERCHANT_SPECIFIC',
  CATEGORY_SPECIFIC: 'CATEGORY_SPECIFIC',
  ITEM_SPECIFIC: 'ITEM_SPECIFIC',
  FIRST_ORDER: 'FIRST_ORDER',
  MIN_ORDER: 'MIN_ORDER',
};

const PROMOTION_STATUS = {
  DRAFT: 'draft',
  SCHEDULED: 'scheduled',
  ACTIVE: 'active',
  PAUSED: 'paused',
  EXPIRED: 'expired',
  DISABLED: 'disabled',
  ARCHIVED: 'archived',
};

const POPUP_FREQUENCY = {
  ONCE_PER_SESSION: 'once_per_session',
  ONCE_PER_DAY: 'once_per_day',
  ONCE_PER_USER: 'once_per_user',
  EVERY_VISIT: 'every_visit',
  CUSTOM_FREQUENCY: 'custom_frequency',
};

const POPUP_AUDIENCE = {
  ALL: 'ALL',
  NEW_USERS: 'NEW_USERS',
  RETURNING_USERS: 'RETURNING_USERS',
};

const FEATURED_BADGES = {
  FEATURED: 'Featured',
  POPULAR: 'Popular',
  RECOMMENDED: 'Recommended',
  SPECIAL_OFFER: 'Special Offer',
  CHEF_SPECIAL: 'Chef Special',
};

const DISCOUNT_TYPE = {
  PERCENTAGE: 'percentage',
  FLAT: 'flat',
  FREE_DELIVERY: 'free_delivery',
};

// ---------------------------------------------------------------------------
// Helpers: Safe Number & Timestamp Utilities
// ---------------------------------------------------------------------------

function safeNum(val, fallback = 0) {
  if (val === null || val === undefined || val === '') return fallback;
  const num = typeof val === 'number' ? val : parseFloat(String(val).replace(/[^0-9.-]+/g, ''));
  return isNaN(num) ? fallback : num;
}

function safePositiveNum(val, fallback = 0) {
  return Math.max(0, safeNum(val, fallback));
}

// ---------------------------------------------------------------------------
// Authoritative Status Derivation
// ---------------------------------------------------------------------------

/**
 * Safely derives authoritative status based on configuration, usage, and current time.
 */
function derivePromotionStatus(item, now = new Date()) {
  if (!item) return PROMOTION_STATUS.DISABLED;
  if (item.status === PROMOTION_STATUS.ARCHIVED) return PROMOTION_STATUS.ARCHIVED;
  if (item.status === PROMOTION_STATUS.DRAFT) return PROMOTION_STATUS.DRAFT;
  if (item.status === PROMOTION_STATUS.PAUSED) return PROMOTION_STATUS.PAUSED;
  if (item.active === false || item.isActive === false || item.status === PROMOTION_STATUS.DISABLED) {
    return PROMOTION_STATUS.DISABLED;
  }

  // Check Usage Limits
  const usageLimit = safePositiveNum(item.usageLimit, 0);
  const usageCount = safePositiveNum(item.usageCount, 0);
  if (usageLimit > 0 && usageCount >= usageLimit) {
    return PROMOTION_STATUS.EXPIRED;
  }

  // Check End Date/Time
  if (item.endDate || item.endAt) {
    const rawEnd = item.endDate || item.endAt;
    let endDateObj;
    if (typeof rawEnd === 'string' && rawEnd.includes('T')) {
      endDateObj = new Date(rawEnd);
    } else if (rawEnd) {
      const endDateTimeStr = item.endTime ? `${rawEnd}T${item.endTime}` : `${rawEnd}T23:59:59`;
      endDateObj = new Date(endDateTimeStr);
    }
    if (endDateObj && !isNaN(endDateObj.getTime()) && now > endDateObj) {
      return PROMOTION_STATUS.EXPIRED;
    }
  }

  // Check Start Date/Time
  if (item.startDate || item.startAt) {
    const rawStart = item.startDate || item.startAt;
    let startDateObj;
    if (typeof rawStart === 'string' && rawStart.includes('T')) {
      startDateObj = new Date(rawStart);
    } else if (rawStart) {
      const startDateTimeStr = item.startTime ? `${rawStart}T${item.startTime}` : `${rawStart}T00:00:00`;
      startDateObj = new Date(startDateTimeStr);
    }
    if (startDateObj && !isNaN(startDateObj.getTime()) && now < startDateObj) {
      return PROMOTION_STATUS.SCHEDULED;
    }
  }

  return PROMOTION_STATUS.ACTIVE;
}

/**
 * Resolves item status (alias for derivePromotionStatus).
 */
function resolveItemStatus(item, now = new Date()) {
  return derivePromotionStatus(item, now);
}

/**
 * Validates if an offer is currently applicable based on time/day restrictions.
 */
function isPromotionCurrentlyApplicable(item, now = new Date()) {
  const status = derivePromotionStatus(item, now);
  if (status !== PROMOTION_STATUS.ACTIVE) return false;

  // Day-of-week restriction
  if (item.dayRestrictions?.enabled && Array.isArray(item.dayRestrictions.days) && item.dayRestrictions.days.length > 0) {
    const currentDay = now.getDay(); // 0 = Sunday, 1 = Monday...
    if (!item.dayRestrictions.days.includes(currentDay)) {
      return false;
    }
  }

  // Time-of-day restriction
  if (item.timeRestrictions?.enabled) {
    const currentHour = now.getHours();
    const currentMin = now.getMinutes();
    const currentTotalMin = currentHour * 60 + currentMin;

    const startTotalMin = safeNum(item.timeRestrictions.startHour, 0) * 60 + safeNum(item.timeRestrictions.startMinute, 0);
    const endTotalMin = safeNum(item.timeRestrictions.endHour, 23) * 60 + safeNum(item.timeRestrictions.endMinute, 59);

    if (currentTotalMin < startTotalMin || currentTotalMin > endTotalMin) {
      return false;
    }
  }

  return true;
}

// ---------------------------------------------------------------------------
// Realtime Promotion Subscriptions (Client & Admin)
// ---------------------------------------------------------------------------

function listenToActivePromotions(serviceType = null, callback) {
  if (!isFirebaseConfigured || !db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  try {
    const colRef = collection(db, 'promotions');
    return onSnapshot(colRef, (snap) => {
      const now = new Date();
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));

      const filtered = list.filter(item => {
        const derived = derivePromotionStatus(item, now);
        if (derived !== PROMOTION_STATUS.ACTIVE) return false;
        if (!isPromotionCurrentlyApplicable(item, now)) return false;
        if (serviceType && item.service && item.service !== PROMOTION_SERVICES.ALL && item.service !== serviceType) {
          return false;
        }
        return true;
      }).sort((a, b) => (safeNum(b.priority, 0) - safeNum(a.priority, 0)));

      if (typeof callback === 'function') callback(filtered);
    }, (err) => {
      console.warn('[promotionService] listenToActivePromotions warning:', err?.message);
      if (typeof callback === 'function') callback([]);
    });
  } catch (e) {
    console.warn('[promotionService] listenToActivePromotions error:', e?.message);
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
}

function listenToActiveCoupons(serviceType = null, callback) {
  if (!isFirebaseConfigured || !db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  try {
    const colRef = collection(db, 'coupons');
    return onSnapshot(colRef, (snap) => {
      const now = new Date();
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));

      const filtered = list.filter(item => {
        const derived = derivePromotionStatus(item, now);
        if (derived !== PROMOTION_STATUS.ACTIVE) return false;
        if (serviceType && item.service && item.service !== PROMOTION_SERVICES.ALL && item.service !== serviceType) {
          return false;
        }
        return true;
      }).sort((a, b) => (safeNum(b.priority, 0) - safeNum(a.priority, 0)));

      if (typeof callback === 'function') callback(filtered);
    }, (err) => {
      console.warn('[promotionService] listenToActiveCoupons warning:', err?.message);
      if (typeof callback === 'function') callback([]);
    });
  } catch (e) {
    console.warn('[promotionService] listenToActiveCoupons error:', e?.message);
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
}

function listenToActiveBanners(serviceType = null, callback) {
  if (!isFirebaseConfigured || !db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  try {
    const colRef = collection(db, 'banners');
    return onSnapshot(colRef, (snap) => {
      const now = new Date();
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));

      const filtered = list.filter(item => {
        const derived = derivePromotionStatus(item, now);
        if (derived !== PROMOTION_STATUS.ACTIVE) return false;
        if (serviceType && item.service && item.service !== PROMOTION_SERVICES.ALL && item.service !== serviceType) {
          return false;
        }
        return true;
      }).sort((a, b) => (safeNum(b.priority, 0) - safeNum(a.priority, 0)) || (safeNum(a.sortOrder, 0) - safeNum(b.sortOrder, 0)));

      if (typeof callback === 'function') callback(filtered);
    }, (err) => {
      console.warn('[promotionService] listenToActiveBanners warning:', err?.message);
      if (typeof callback === 'function') callback([]);
    });
  } catch (e) {
    console.warn('[promotionService] listenToActiveBanners error:', e?.message);
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
}

function listenToActivePopupAds(targetScreen = 'HOME', serviceType = null, callback) {
  if (!isFirebaseConfigured || !db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  try {
    const colRef = collection(db, 'popupAds');
    return onSnapshot(colRef, (snap) => {
      const now = new Date();
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));

      const filtered = list.filter(item => {
        const derived = derivePromotionStatus(item, now);
        if (derived !== PROMOTION_STATUS.ACTIVE) return false;
        if (!isPromotionCurrentlyApplicable(item, now)) return false;

        // Screen targeting
        if (item.targetScreen && item.targetScreen !== 'ALL' && item.targetScreen !== targetScreen) {
          return false;
        }
        // Service targeting
        if (serviceType && item.targetService && item.targetService !== PROMOTION_SERVICES.ALL && item.targetService !== serviceType) {
          return false;
        }
        return true;
      }).sort((a, b) => safeNum(b.priority, 0) - safeNum(a.priority, 0));

      if (typeof callback === 'function') callback(filtered);
    }, (err) => {
      console.warn('[promotionService] listenToActivePopupAds warning:', err?.message);
      if (typeof callback === 'function') callback([]);
    });
  } catch (e) {
    console.warn('[promotionService] listenToActivePopupAds error:', e?.message);
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
}

function listenToFeaturedItems(serviceType = null, callback) {
  if (!isFirebaseConfigured || !db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  try {
    const colRef = collection(db, 'featuredItems');
    return onSnapshot(colRef, (snap) => {
      const now = new Date();
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));

      const filtered = list.filter(item => {
        const derived = derivePromotionStatus(item, now);
        if (derived !== PROMOTION_STATUS.ACTIVE) return false;
        if (serviceType && item.service && item.service !== PROMOTION_SERVICES.ALL && item.service !== serviceType) {
          return false;
        }
        return true;
      }).sort((a, b) => safeNum(b.priority, 0) - safeNum(a.priority, 0));

      if (typeof callback === 'function') callback(filtered);
    }, (err) => {
      console.warn('[promotionService] listenToFeaturedItems warning:', err?.message);
      if (typeof callback === 'function') callback([]);
    });
  } catch (e) {
    console.warn('[promotionService] listenToFeaturedItems error:', e?.message);
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
}
// ---------------------------------------------------------------------------
// Admin Queries & Realtime Full-List Listeners
// ---------------------------------------------------------------------------

async function getPromotions() {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const colRef = collection(db, 'promotions');
    const snap = await getDocs(colRef);
    if (snap.empty) return [];
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return list.sort((a, b) => (safeNum(b.priority, 0) - safeNum(a.priority, 0)) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)));
  } catch (e) {
    console.warn('[promotionService] getPromotions error:', e?.message);
    return [];
  }
}

function listenToAllPromotions(callback) {
  if (!isFirebaseConfigured || !db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
  try {
    const colRef = collection(db, 'promotions');
    return onSnapshot(colRef, (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (safeNum(b.priority, 0) - safeNum(a.priority, 0)) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)));
      if (typeof callback === 'function') callback(list);
    }, (err) => {
      console.warn('[promotionService] listenToAllPromotions error:', err?.message);
      if (typeof callback === 'function') callback([]);
    });
  } catch (e) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
}

async function getCoupons() {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const colRef = collection(db, 'coupons');
    const snap = await getDocs(colRef);
    if (snap.empty) return [];
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return list.sort((a, b) => (safeNum(b.priority, 0) - safeNum(a.priority, 0)) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)));
  } catch (e) {
    console.warn('[promotionService] getCoupons error:', e?.message);
    return [];
  }
}

function listenToAllCoupons(callback) {
  if (!isFirebaseConfigured || !db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
  try {
    const colRef = collection(db, 'coupons');
    return onSnapshot(colRef, (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (safeNum(b.priority, 0) - safeNum(a.priority, 0)) || (new Date(b.createdAt || 0) - new Date(a.createdAt || 0)));
      if (typeof callback === 'function') callback(list);
    }, (err) => {
      console.warn('[promotionService] listenToAllCoupons error:', err?.message);
      if (typeof callback === 'function') callback([]);
    });
  } catch (e) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
}

async function getBanners() {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const colRef = collection(db, 'banners');
    const snap = await getDocs(colRef);
    if (snap.empty) return [];
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return list.sort((a, b) => (safeNum(b.priority, 0) - safeNum(a.priority, 0)) || (safeNum(a.sortOrder, 0) - safeNum(b.sortOrder, 0)));
  } catch (e) {
    console.warn('[promotionService] getBanners error:', e?.message);
    return [];
  }
}

function listenToAllBanners(callback) {
  if (!isFirebaseConfigured || !db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
  try {
    const colRef = collection(db, 'banners');
    return onSnapshot(colRef, (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (safeNum(b.priority, 0) - safeNum(a.priority, 0)) || (safeNum(a.sortOrder, 0) - safeNum(b.sortOrder, 0)));
      if (typeof callback === 'function') callback(list);
    }, (err) => {
      console.warn('[promotionService] listenToAllBanners error:', err?.message);
      if (typeof callback === 'function') callback([]);
    });
  } catch (e) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
}

async function getPopupAds() {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const colRef = collection(db, 'popupAds');
    const snap = await getDocs(colRef);
    if (snap.empty) return [];
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return list.sort((a, b) => safeNum(b.priority, 0) - safeNum(a.priority, 0));
  } catch (e) {
    console.warn('[promotionService] getPopupAds error:', e?.message);
    return [];
  }
}

function listenToAllPopupAds(callback) {
  if (!isFirebaseConfigured || !db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
  try {
    const colRef = collection(db, 'popupAds');
    return onSnapshot(colRef, (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => safeNum(b.priority, 0) - safeNum(a.priority, 0));
      if (typeof callback === 'function') callback(list);
    }, (err) => {
      console.warn('[promotionService] listenToAllPopupAds error:', err?.message);
      if (typeof callback === 'function') callback([]);
    });
  } catch (e) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
}

async function getFeaturedItems() {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const colRef = collection(db, 'featuredItems');
    const snap = await getDocs(colRef);
    if (snap.empty) return [];
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return list.sort((a, b) => safeNum(b.priority, 0) - safeNum(a.priority, 0));
  } catch (e) {
    console.warn('[promotionService] getFeaturedItems error:', e?.message);
    return [];
  }
}

function listenToAllFeaturedItems(callback) {
  if (!isFirebaseConfigured || !db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
  try {
    const colRef = collection(db, 'featuredItems');
    return onSnapshot(colRef, (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => safeNum(b.priority, 0) - safeNum(a.priority, 0));
      if (typeof callback === 'function') callback(list);
    }, (err) => {
      console.warn('[promotionService] listenToAllFeaturedItems error:', err?.message);
      if (typeof callback === 'function') callback([]);
    });
  } catch (e) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
}

// ---------------------------------------------------------------------------
// Authoritative Coupon Validation & Application
// ---------------------------------------------------------------------------

/**
 * Validates a coupon code against Firestore rules, user limits, and cart context.
 */
async function validateAndApplyCoupon(param1, param2 = {}) {
  const options = (typeof param1 === 'string')
    ? { couponCode: param1, ...(param2 || {}) }
    : (param1 || {});

  const couponCode = options.couponCode || options.code || '';
  const userId = options.userId || null;
  const serviceType = options.serviceType || PROMOTION_SERVICES.FOOD_ORDER;
  const merchantId = options.merchantId || null;
  const cartItems = options.cartItems || [];
  const subtotal = safePositiveNum(options.subtotal, 0);
  const isFirstOrder = options.isFirstOrder || false;

  const code = (couponCode || '').trim().toUpperCase();
  if (!code) {
    return { valid: false, success: false, error: 'Please enter a coupon code', message: 'Please enter a coupon code' };
  }

  if (!isFirebaseConfigured || !db) {
    return { valid: false, success: false, error: 'Payment engine currently offline', message: 'Payment engine currently offline' };
  }

  try {
    // 1. Query Firestore for exact code
    const q = query(collection(db, 'coupons'), where('code', '==', code));
    const snap = await getDocs(q);

    if (snap.empty) {
      return { valid: false, success: false, error: `Invalid coupon "${code}"`, message: `Invalid coupon "${code}"` };
    }

    const couponDoc = snap.docs[0];
    const coupon = { id: couponDoc.id, ...couponDoc.data() };
    const now = new Date();

    // 2. Authoritative Status
    const status = derivePromotionStatus(coupon, now);
    if (status === PROMOTION_STATUS.EXPIRED) {
      return { valid: false, success: false, error: `Coupon "${code}" has expired`, message: `Coupon "${code}" has expired` };
    }
    if (status === PROMOTION_STATUS.SCHEDULED) {
      return { valid: false, success: false, error: `Coupon "${code}" is not active yet`, message: `Coupon "${code}" is not active yet` };
    }
    if (status !== PROMOTION_STATUS.ACTIVE) {
      return { valid: false, success: false, error: `Coupon "${code}" is inactive`, message: `Coupon "${code}" is inactive` };
    }

    // 3. Global usage limit check
    if (coupon.usageLimit) {
      const maxUses = safePositiveNum(coupon.usageLimit, 0);
      const curUses = safePositiveNum(coupon.usageCount, 0);
      if (maxUses > 0 && curUses >= maxUses) {
        return { valid: false, success: false, error: `Coupon "${code}" usage limit reached`, message: `Coupon "${code}" usage limit reached` };
      }
    }

    // 4. Service Scope Check
    if (coupon.service && coupon.service !== PROMOTION_SERVICES.ALL && coupon.service !== serviceType) {
      return { valid: false, success: false, error: `Offer "${code}" not available for this service`, message: `Offer "${code}" not available for this service` };
    }

    // 5. Merchant Restriction Check
    if (coupon.merchantId && merchantId && coupon.merchantId !== merchantId) {
      return { valid: false, success: false, error: `Offer "${code}" not applicable for this merchant`, message: `Offer "${code}" not applicable for this merchant` };
    }

    // 6. Minimum Order Value Check
    const minOrder = safePositiveNum(coupon.minOrder || coupon.minOrderValue, 0);
    if (minOrder > 0 && subtotal < minOrder) {
      return { valid: false, success: false, error: `Requires minimum order of ₹${minOrder}`, message: `Requires minimum order of ₹${minOrder}` };
    }

    // 7. First-order only restriction
    if (coupon.firstOrderOnly && !isFirstOrder) {
      return { valid: false, success: false, error: `Offer "${code}" is valid on first order only`, message: `Offer "${code}" is valid on first order only` };
    }

    // 8. Per-user usage limit check
    if (userId && coupon.perUserLimit) {
      const userLimit = safePositiveNum(coupon.perUserLimit, 1);
      const usageDocId = `${userId}_${coupon.id}`;
      const usageSnap = await getDoc(doc(db, 'promotionUsage', usageDocId));
      if (usageSnap.exists()) {
        const userUsageCount = safePositiveNum(usageSnap.data()?.count, 0);
        if (userUsageCount >= userLimit) {
          return { valid: false, success: false, error: `You have already used coupon "${code}"`, message: `You have already used coupon "${code}"` };
        }
      }
    }

    // 9. Calculate Discount Amount
    let discountAmount = 0;
    let isFreeDelivery = false;

    const discountType = (coupon.discountType || coupon.type || 'FLAT').toUpperCase();
    const discountVal = safePositiveNum(coupon.discount || coupon.discountValue, 0);
    const maxDiscount = safePositiveNum(coupon.maxDiscount, 0);

    if (discountType === 'PERCENT' || discountType === 'PERCENTAGE') {
      discountAmount = Math.round(subtotal * (discountVal / 100));
      if (maxDiscount > 0 && discountAmount > maxDiscount) {
        discountAmount = maxDiscount;
      }
    } else if (discountType === 'FREE_DELIVERY') {
      isFreeDelivery = true;
      discountAmount = 0; // Handled as waived delivery charge in billing
    } else {
      // FLAT
      discountAmount = Math.min(subtotal, discountVal);
    }

    discountAmount = Math.max(0, discountAmount);

    return {
      valid: true,
      success: true,
      coupon: {
        id: coupon.id,
        code: coupon.code,
        name: coupon.name || coupon.code,
        discountType,
        discount: discountVal,
        maxDiscount,
        minOrder,
        description: coupon.description || `${coupon.code} Applied`,
        isFreeDelivery,
      },
      discount: discountAmount,
      discountAmount,
      isFreeDelivery,
      message: `Coupon "${coupon.code}" applied successfully!`,
    };
  } catch (err) {
    console.error('[promotionService] validateAndApplyCoupon error:', err);
    return { valid: false, success: false, error: 'Could not validate coupon. Please try again.', message: 'Could not validate coupon. Please try again.' };
  }
}

/**
 * Records coupon redemption in Firestore promotionUsage collection and updates usage count.
 */
async function recordCouponRedemption(param1, param2 = null, param3 = null, param4 = 0, param5 = null) {
  let couponId = null;
  let couponCode = '';
  let userId = null;
  let orderId = null;
  let discountAmount = 0;
  let serviceType = null;

  if (param1 && typeof param1 === 'object' && !param1.id && !param1.code && param1.couponId) {
    couponId = param1.couponId;
    couponCode = param1.couponCode || '';
    userId = param1.userId;
    orderId = param1.orderId || null;
    discountAmount = param1.discountAmount || 0;
    serviceType = param1.serviceType || null;
  } else if (param1 && typeof param1 === 'object' && (param1.id || param1.code)) {
    couponId = param1.id || param1.couponId;
    couponCode = param1.code || param1.couponCode || '';
    userId = typeof param2 === 'string' ? param2 : param2?.userId;
    orderId = param3 || null;
    discountAmount = safePositiveNum(param4, 0);
  } else if (typeof param1 === 'string') {
    couponId = param1;
    userId = typeof param2 === 'string' ? param2 : param2?.userId;
    orderId = param3 || null;
    discountAmount = safePositiveNum(param4, 0);
  }

  if (!isFirebaseConfigured || !db || !couponId || !userId) return;
  const now = new Date().toISOString();
  const usageDocId = `${userId}_${couponId}`;
  const usageRef = doc(db, 'promotionUsage', usageDocId);

  try {
    const usageSnap = await getDoc(usageRef);
    if (usageSnap.exists()) {
      const existingData = usageSnap.data() || {};
      const existingOrders = Array.isArray(existingData.orderIds) ? existingData.orderIds : [];
      await updateDoc(usageRef, {
        count: increment(1),
        lastUsedAt: now,
        discountTotal: increment(safePositiveNum(discountAmount, 0)),
        orderIds: orderId ? [...existingOrders, orderId] : existingOrders,
        updatedAt: now,
      });
    } else {
      await setDoc(usageRef, {
        id: usageDocId,
        userId,
        couponId,
        couponCode: (couponCode || '').toUpperCase(),
        count: 1,
        firstUsedAt: now,
        lastUsedAt: now,
        discountTotal: safePositiveNum(discountAmount, 0),
        orderIds: orderId ? [orderId] : [],
        serviceType: serviceType || 'FOOD_ORDER',
        createdAt: now,
        updatedAt: now,
      });
    }

    try {
      await updateDoc(doc(db, 'coupons', couponId), {
        usageCount: increment(1),
        lastRedeemedAt: now,
      });
    } catch (e) {
      // Graceful fallback if caller is non-admin
    }
  } catch (err) {
    console.warn('[promotionService] recordCouponRedemption warning:', err?.message);
  }
}

// ---------------------------------------------------------------------------
// Authoritative Promotional Discount Evaluation
// ---------------------------------------------------------------------------

/**
 * Calculates promotional discounts for active offers on the cart.
 */
function calculateBestPromotionalDiscount({
  promotions = [],
  cartItems = [],
  subtotal = 0,
  deliveryFee = 0,
  serviceType = PROMOTION_SERVICES.FOOD_ORDER,
  merchantId = null,
  userId = null,
  appliedCoupon = null,
  allowStacking = false,
  now = new Date(),
}) {
  const result = {
    offerDiscount: 0,
    appliedOffer: null,
    isFreeDeliveryFromOffer: false,
    eligiblePromotions: [],
  };

  if (!promotions || promotions.length === 0 || subtotal <= 0) {
    return result;
  }

  // Filter eligible promotions
  const eligible = promotions.filter(promo => {
    if (derivePromotionStatus(promo, now) !== PROMOTION_STATUS.ACTIVE) return false;
    if (!isPromotionCurrentlyApplicable(promo, now)) return false;

    // Service restriction
    if (promo.service && promo.service !== PROMOTION_SERVICES.ALL && promo.service !== serviceType) {
      return false;
    }

    // Merchant restriction
    if (promo.merchantId && merchantId && promo.merchantId !== merchantId) {
      return false;
    }

    // Minimum cart value
    const minVal = safePositiveNum(promo.minOrderValue || promo.minOrder, 0);
    if (minVal > 0 && subtotal < minVal) {
      return false;
    }

    return true;
  });

  result.eligiblePromotions = eligible;
  if (eligible.length === 0) return result;

  // Stacking check: If coupon is already applied and stacking is disabled, skip offer
  if (appliedCoupon && !allowStacking) {
    return result;
  }

  // Evaluate saving for each eligible offer
  let bestOffer = null;
  let maxSavings = 0;
  let freeDeliveryGranted = false;

  for (const promo of eligible) {
    let savings = 0;
    const pType = (promo.discountType || promo.offerType || 'FLAT').toUpperCase();
    const pVal = safePositiveNum(promo.discountValue || promo.discountPercentage || promo.discount, 0);
    const pCap = safePositiveNum(promo.maxDiscount, 0);

    if (pType === 'PERCENT' || pType === 'PERCENTAGE') {
      savings = Math.round(subtotal * (pVal / 100));
      if (pCap > 0 && savings > pCap) savings = pCap;
    } else if (pType === 'FREE_DELIVERY' || promo.freeDelivery === true) {
      savings = deliveryFee;
      freeDeliveryGranted = true;
    } else {
      savings = Math.min(subtotal, pVal);
    }

    if (savings > maxSavings) {
      maxSavings = savings;
      bestOffer = promo;
    }
  }

  if (bestOffer && maxSavings > 0) {
    result.offerDiscount = Math.min(subtotal, maxSavings);
    result.appliedOffer = bestOffer;
    if (bestOffer.discountType === 'FREE_DELIVERY' || bestOffer.freeDelivery === true) {
      result.isFreeDeliveryFromOffer = true;
    }
  }

  return result;
}

// ---------------------------------------------------------------------------
// Admin Audit Trail Logging
// ---------------------------------------------------------------------------

async function recordPromotionAudit({
  adminUid = 'system',
  adminEmail = 'admin@example.com',
  role = 'ADMIN',
  action,
  entityType,
  entityId,
  previousValue = null,
  newValue = null,
  reason = 'Admin promotion management action',
}) {
  if (!isFirebaseConfigured || !db) return;
  const auditId = `audit_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const now = new Date().toISOString();
  try {
    const auditRecord = {
      id: auditId,
      adminUid,
      adminEmail,
      role,
      action,
      entityType,
      entityId,
      previousValue: previousValue ? JSON.parse(JSON.stringify(previousValue)) : null,
      newValue: newValue ? JSON.parse(JSON.stringify(newValue)) : null,
      reason,
      timestamp: now,
    };
    await setDoc(doc(db, 'promotionAudits', auditId), auditRecord);

    // Also mirror to platform-wide audit_logs
    try {
      await setDoc(doc(db, 'audit_logs', auditId), {
        id: auditId,
        eventId: auditId,
        eventType: action,
        serviceType: 'MARKETING',
        actorId: adminUid,
        actorEmail: adminEmail,
        actorRole: role,
        targetId: entityId,
        metadata: {
          entityType,
          reason,
          previousValue: previousValue ? JSON.parse(JSON.stringify(previousValue)) : null,
          newValue: newValue ? JSON.parse(JSON.stringify(newValue)) : null,
        },
        timestamp: now,
        createdAt: now,
      });
    } catch (auditErr) {
      // Non-blocking fallback
    }
  } catch (err) {
    console.warn('[promotionService] recordPromotionAudit warning:', err?.message);
  }
}

// ---------------------------------------------------------------------------
// Admin CRUD Operations
// ---------------------------------------------------------------------------

// --- 1. PROMOTIONS & DISCOUNT OFFERS ---
async function createPromotion(promoData, adminContext = {}) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not initialized');

  const id = promoData.id || `promo_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();

  const titleVal = promoData.title || promoData.name || 'New Promotion';
  const descVal = promoData.customerDescription || promoData.subtitle || promoData.description || promoData.body || '';
  const serviceVal = promoData.serviceType || promoData.service || promoData.targetService || PROMOTION_SERVICES.ALL;
  const imageVal = promoData.bannerImage || promoData.imageUrl || promoData.image || null;
  const discountVal = safePositiveNum(promoData.discountValue !== undefined ? promoData.discountValue : (promoData.discount !== undefined ? promoData.discount : promoData.discountPercentage), 0);
  const minOrderVal = safePositiveNum(promoData.minOrderValue !== undefined ? promoData.minOrderValue : promoData.minOrder, 0);
  const maxDiscountVal = (promoData.maxDiscount !== undefined && promoData.maxDiscount !== null && promoData.maxDiscount !== '') ? safePositiveNum(promoData.maxDiscount, 0) : null;
  const usageLimitVal = (promoData.usageLimit !== undefined && promoData.usageLimit !== null && promoData.usageLimit !== '' && promoData.usageLimit !== 0)
    ? safePositiveNum(promoData.usageLimit, 0)
    : ((promoData.totalUsageLimit !== undefined && promoData.totalUsageLimit !== null && promoData.totalUsageLimit !== '' && promoData.totalUsageLimit !== 0) ? safePositiveNum(promoData.totalUsageLimit, 0) : null);
  const perUserLimitVal = safePositiveNum(promoData.perUserUsageLimit !== undefined ? promoData.perUserUsageLimit : (promoData.perUserLimit !== undefined ? promoData.perUserLimit : 1), 1);
  const activeVal = promoData.active !== undefined ? Boolean(promoData.active) : (promoData.isActive !== undefined ? Boolean(promoData.isActive) : true);
  const statusVal = promoData.status || (activeVal ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED);

  const record = sanitizeFirestoreDocument({
    id,
    name: titleVal,
    title: titleVal,
    internalDescription: promoData.internalDescription || '',
    customerDescription: descVal,
    subtitle: descVal,
    description: descVal,
    offerType: promoData.offerType || PROMOTION_TYPES.FLAT,
    service: serviceVal,
    serviceType: serviceVal,
    targetService: serviceVal,
    merchantId: promoData.merchantId || null,
    merchantName: promoData.merchantName || null,
    categoryId: promoData.categoryId || null,
    categoryName: promoData.categoryName || null,
    productId: promoData.productId || null,
    productName: promoData.productName || null,
    discountType: promoData.discountType || 'FLAT',
    discountValue: discountVal,
    discount: discountVal,
    discountPercentage: discountVal,
    maxDiscount: maxDiscountVal,
    minOrderValue: minOrderVal,
    minOrder: minOrderVal,
    freeDelivery: Boolean(promoData.freeDelivery),
    newUserOnly: Boolean(promoData.newUserOnly),
    firstOrderOnly: Boolean(promoData.firstOrderOnly || promoData.isFirstOrderOnly),
    isFirstOrderOnly: Boolean(promoData.isFirstOrderOnly || promoData.firstOrderOnly),
    usageLimit: usageLimitVal,
    totalUsageLimit: usageLimitVal,
    usageCount: safeNum(promoData.usageCount, 0),
    perUserUsageLimit: perUserLimitVal,
    perUserLimit: perUserLimitVal,
    allowStacking: Boolean(promoData.allowStacking),
    timeRestrictions: promoData.timeRestrictions || { enabled: false },
    dayRestrictions: promoData.dayRestrictions || { enabled: false },
    startDate: promoData.startDate || null,
    startTime: promoData.startTime || null,
    endDate: promoData.endDate || null,
    endTime: promoData.endTime || null,
    active: activeVal,
    isActive: activeVal,
    status: statusVal,
    priority: safeNum(promoData.priority, 1),
    bannerImage: imageVal,
    imageUrl: imageVal,
    image: imageVal,
    thumbnail: promoData.thumbnail || null,
    termsAndConditions: promoData.termsAndConditions || promoData.terms || '',
    adminNotes: promoData.adminNotes || '',
    campaignId: promoData.campaignId || null,
    version: 1,
    createdAt: now,
    updatedAt: now,
    createdBy: adminContext.uid || 'admin',
  });

  await setDoc(doc(db, 'promotions', id), record);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'CREATE_PROMOTION',
    entityType: 'PROMOTION',
    entityId: id,
    newValue: record,
    reason: promoData.auditReason || 'Created new promotion',
  });

  return record;
}

async function updatePromotion(id, updates, adminContext = {}) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not initialized');
  const ref = doc(db, 'promotions', id);
  const snap = await getDoc(ref);
  const prev = snap.exists() ? snap.data() : null;

  const now = new Date().toISOString();
  const normalized = { ...updates };

  if (normalized.title !== undefined || normalized.name !== undefined) {
    const val = normalized.title || normalized.name || '';
    normalized.title = val;
    normalized.name = val;
  }
  if (normalized.customerDescription !== undefined || normalized.subtitle !== undefined || normalized.description !== undefined) {
    const val = normalized.customerDescription || normalized.subtitle || normalized.description || '';
    normalized.customerDescription = val;
    normalized.subtitle = val;
    normalized.description = val;
  }
  if (normalized.bannerImage !== undefined || normalized.imageUrl !== undefined || normalized.image !== undefined) {
    const val = normalized.bannerImage || normalized.imageUrl || normalized.image || null;
    normalized.bannerImage = val;
    normalized.imageUrl = val;
    normalized.image = val;
  }
  if (normalized.serviceType !== undefined || normalized.service !== undefined || normalized.targetService !== undefined) {
    const val = normalized.serviceType || normalized.service || normalized.targetService || PROMOTION_SERVICES.ALL;
    normalized.service = val;
    normalized.serviceType = val;
    normalized.targetService = val;
  }
  if (normalized.discountValue !== undefined || normalized.discount !== undefined || normalized.discountPercentage !== undefined) {
    const val = safePositiveNum(normalized.discountValue !== undefined ? normalized.discountValue : (normalized.discount !== undefined ? normalized.discount : normalized.discountPercentage), 0);
    normalized.discountValue = val;
    normalized.discount = val;
    normalized.discountPercentage = val;
  }
  if (normalized.maxDiscount !== undefined) {
    normalized.maxDiscount = (normalized.maxDiscount !== null && normalized.maxDiscount !== '') ? safePositiveNum(normalized.maxDiscount, 0) : null;
  }
  if (normalized.minOrderValue !== undefined || normalized.minOrder !== undefined) {
    const val = safePositiveNum(normalized.minOrderValue !== undefined ? normalized.minOrderValue : normalized.minOrder, 0);
    normalized.minOrderValue = val;
    normalized.minOrder = val;
  }
  if (normalized.usageLimit !== undefined || normalized.totalUsageLimit !== undefined) {
    const raw = normalized.usageLimit !== undefined ? normalized.usageLimit : normalized.totalUsageLimit;
    const val = (raw !== null && raw !== '' && raw !== 0) ? safePositiveNum(raw, 0) : null;
    normalized.usageLimit = val;
    normalized.totalUsageLimit = val;
  }
  if (normalized.perUserUsageLimit !== undefined || normalized.perUserLimit !== undefined) {
    const raw = normalized.perUserUsageLimit !== undefined ? normalized.perUserUsageLimit : normalized.perUserLimit;
    const val = (raw !== null && raw !== '') ? safePositiveNum(raw, 1) : 1;
    normalized.perUserUsageLimit = val;
    normalized.perUserLimit = val;
  }
  if (normalized.status !== undefined) {
    normalized.active = normalized.status === PROMOTION_STATUS.ACTIVE;
    normalized.isActive = normalized.status === PROMOTION_STATUS.ACTIVE;
  } else if (normalized.active !== undefined || normalized.isActive !== undefined) {
    const isActive = Boolean(normalized.active !== undefined ? normalized.active : normalized.isActive);
    normalized.active = isActive;
    normalized.isActive = isActive;
    normalized.status = isActive ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED;
  }

  const cleanedUpdates = sanitizeFirestoreDocument({
    ...normalized,
    updatedAt: now,
    updatedBy: adminContext.uid || 'admin',
    version: (prev?.version || 1) + 1,
  });

  await updateDoc(ref, cleanedUpdates);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'UPDATE_PROMOTION',
    entityType: 'PROMOTION',
    entityId: id,
    previousValue: prev,
    newValue: cleanedUpdates,
    reason: updates.auditReason || 'Updated promotion parameters',
  });

  return { id, ...prev, ...cleanedUpdates };
}

async function togglePromotionStatus(id, activeOrStatus, adminContext = {}) {
  const isBool = typeof activeOrStatus === 'boolean';
  const isActive = isBool ? activeOrStatus : (activeOrStatus === PROMOTION_STATUS.ACTIVE);
  const status = isBool
    ? (activeOrStatus ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED)
    : activeOrStatus;

  return updatePromotion(id, {
    active: isActive,
    status: status,
    auditReason: `Admin toggled promotion status to ${String(status).toUpperCase()}`
  }, adminContext);
}

async function duplicatePromotion(id, adminContext = {}) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not initialized');
  const promoRef = doc(db, 'promotions', id);
  const snap = await getDoc(promoRef);
  if (!snap.exists()) throw new Error('Promotion not found');
  const orig = snap.data();
  const newId = `promo_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();

  const cloned = sanitizeFirestoreDocument({
    ...orig,
    id: newId,
    name: `${orig.name || orig.title || 'Promotion'} (Copy)`,
    title: `${orig.title || orig.name || 'Promotion'} (Copy)`,
    status: PROMOTION_STATUS.DRAFT,
    active: false,
    isActive: false,
    usageCount: 0,
    createdAt: now,
    updatedAt: now,
    createdBy: adminContext.uid || 'admin',
  });

  await setDoc(doc(db, 'promotions', newId), cloned);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'DUPLICATE_PROMOTION',
    entityType: 'PROMOTION',
    entityId: newId,
    previousValue: { originalId: id },
    newValue: cloned,
    reason: `Duplicated from promotion ${id}`,
  });
  return cloned;
}

async function archivePromotion(id, adminContext = {}) {
  return updatePromotion(id, {
    status: PROMOTION_STATUS.ARCHIVED,
    active: false,
    isActive: false,
    auditReason: 'Admin archived promotion',
  }, adminContext);
}

async function deletePromotion(id, adminContext = {}) {
  if (!isFirebaseConfigured || !db) return;
  const ref = doc(db, 'promotions', id);
  const snap = await getDoc(ref);
  const prev = snap.exists() ? snap.data() : null;

  await deleteDoc(ref);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'DELETE_PROMOTION',
    entityType: 'PROMOTION',
    entityId: id,
    previousValue: prev,
    reason: 'Deleted promotion',
  });
}

// --- 2. COUPONS & PROMO CODES ---
async function createCoupon(couponData, adminContext = {}) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not initialized');
  const code = (couponData.code || '').trim().toUpperCase();
  if (!code) throw new Error('Coupon code is required');

  const id = couponData.id || `coupon_${Date.now()}_${code}`;
  const now = new Date().toISOString();

  const titleVal = couponData.name || couponData.title || code;
  const descVal = couponData.description || couponData.subtitle || '';
  const serviceVal = couponData.service || couponData.serviceType || couponData.targetService || PROMOTION_SERVICES.ALL;
  const discountVal = safePositiveNum(couponData.discountValue !== undefined ? couponData.discountValue : (couponData.discount !== undefined ? couponData.discount : 0), 0);
  const minOrderVal = safePositiveNum(couponData.minOrderValue !== undefined ? couponData.minOrderValue : (couponData.minOrder !== undefined ? couponData.minOrder : 0), 0);
  const maxDiscountVal = (couponData.maxDiscount !== undefined && couponData.maxDiscount !== null && couponData.maxDiscount !== '') ? safePositiveNum(couponData.maxDiscount, 0) : null;
  const usageLimitVal = (couponData.totalUsageLimit !== undefined && couponData.totalUsageLimit !== null && couponData.totalUsageLimit !== '' && couponData.totalUsageLimit !== 0)
    ? safePositiveNum(couponData.totalUsageLimit, 0)
    : ((couponData.usageLimit !== undefined && couponData.usageLimit !== null && couponData.usageLimit !== '' && couponData.usageLimit !== 0) ? safePositiveNum(couponData.usageLimit, 0) : null);
  const perUserLimitVal = safePositiveNum(couponData.perUserLimit !== undefined && couponData.perUserLimit !== null && couponData.perUserLimit !== '' ? couponData.perUserLimit : (couponData.perUserUsageLimit !== undefined && couponData.perUserUsageLimit !== null && couponData.perUserUsageLimit !== '' ? couponData.perUserUsageLimit : 1), 1);
  const activeVal = couponData.active !== undefined ? Boolean(couponData.active) : (couponData.isActive !== undefined ? Boolean(couponData.isActive) : true);
  const statusVal = couponData.status || (activeVal ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED);

  const record = sanitizeFirestoreDocument({
    id,
    code,
    name: titleVal,
    title: titleVal,
    description: descVal,
    subtitle: descVal,
    discountType: couponData.discountType || 'PERCENT',
    discount: discountVal,
    discountValue: discountVal,
    maxDiscount: maxDiscountVal,
    minOrder: minOrderVal,
    minOrderValue: minOrderVal,
    service: serviceVal,
    serviceType: serviceVal,
    targetService: serviceVal,
    merchantId: couponData.merchantId || null,
    categoryId: couponData.categoryId || null,
    productId: couponData.productId || null,
    firstOrderOnly: Boolean(couponData.firstOrderOnly || couponData.isFirstOrderOnly),
    isFirstOrderOnly: Boolean(couponData.isFirstOrderOnly || couponData.firstOrderOnly),
    newUserOnly: Boolean(couponData.newUserOnly),
    usageLimit: usageLimitVal,
    totalUsageLimit: usageLimitVal,
    usageCount: safeNum(couponData.usageCount, 0),
    perUserLimit: perUserLimitVal,
    perUserUsageLimit: perUserLimitVal,
    startDate: couponData.startDate || null,
    endDate: couponData.endDate || null,
    active: activeVal,
    isActive: activeVal,
    status: statusVal,
    priority: safeNum(couponData.priority, 1),
    campaignId: couponData.campaignId || null,
    terms: couponData.terms || '',
    createdAt: now,
    updatedAt: now,
    createdBy: adminContext.uid || 'admin',
  });

  await setDoc(doc(db, 'coupons', id), record);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'CREATE_COUPON',
    entityType: 'COUPON',
    entityId: id,
    newValue: record,
    reason: couponData.auditReason || `Created coupon ${code}`,
  });

  return record;
}

async function updateCoupon(id, updates, adminContext = {}) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not initialized');
  const ref = doc(db, 'coupons', id);
  const snap = await getDoc(ref);
  const prev = snap.exists() ? snap.data() : null;

  const now = new Date().toISOString();
  const normalized = { ...updates };

  if (normalized.code !== undefined) {
    normalized.code = (normalized.code || '').trim().toUpperCase();
  }
  if (normalized.name !== undefined || normalized.title !== undefined) {
    const val = normalized.name || normalized.title || '';
    normalized.name = val;
    normalized.title = val;
  }
  if (normalized.description !== undefined || normalized.subtitle !== undefined) {
    const val = normalized.description || normalized.subtitle || '';
    normalized.description = val;
    normalized.subtitle = val;
  }
  if (normalized.discountValue !== undefined || normalized.discount !== undefined) {
    const val = safePositiveNum(normalized.discountValue !== undefined ? normalized.discountValue : normalized.discount, 0);
    normalized.discountValue = val;
    normalized.discount = val;
  }
  if (normalized.maxDiscount !== undefined) {
    normalized.maxDiscount = (normalized.maxDiscount !== null && normalized.maxDiscount !== '') ? safePositiveNum(normalized.maxDiscount, 0) : null;
  }
  if (normalized.minOrderValue !== undefined || normalized.minOrder !== undefined) {
    const val = safePositiveNum(normalized.minOrderValue !== undefined ? normalized.minOrderValue : normalized.minOrder, 0);
    normalized.minOrderValue = val;
    normalized.minOrder = val;
  }
  if (normalized.totalUsageLimit !== undefined || normalized.usageLimit !== undefined) {
    const rawVal = normalized.totalUsageLimit !== undefined ? normalized.totalUsageLimit : normalized.usageLimit;
    const val = (rawVal !== null && rawVal !== '' && rawVal !== 0) ? safePositiveNum(rawVal, 0) : null;
    normalized.totalUsageLimit = val;
    normalized.usageLimit = val;
  }
  if (normalized.perUserLimit !== undefined || normalized.perUserUsageLimit !== undefined) {
    const rawVal = normalized.perUserLimit !== undefined ? normalized.perUserLimit : normalized.perUserUsageLimit;
    const val = (rawVal !== null && rawVal !== '') ? safePositiveNum(rawVal, 1) : 1;
    normalized.perUserLimit = val;
    normalized.perUserUsageLimit = val;
  }
  if (normalized.isFirstOrderOnly !== undefined || normalized.firstOrderOnly !== undefined) {
    const val = Boolean(normalized.isFirstOrderOnly || normalized.firstOrderOnly);
    normalized.isFirstOrderOnly = val;
    normalized.firstOrderOnly = val;
  }
  if (normalized.serviceType !== undefined || normalized.service !== undefined || normalized.targetService !== undefined) {
    const val = normalized.serviceType || normalized.service || normalized.targetService || PROMOTION_SERVICES.ALL;
    normalized.serviceType = val;
    normalized.service = val;
    normalized.targetService = val;
  }
  if (normalized.status !== undefined) {
    normalized.active = normalized.status === PROMOTION_STATUS.ACTIVE;
    normalized.isActive = normalized.status === PROMOTION_STATUS.ACTIVE;
  } else if (normalized.active !== undefined || normalized.isActive !== undefined) {
    const isActive = Boolean(normalized.active !== undefined ? normalized.active : normalized.isActive);
    normalized.active = isActive;
    normalized.isActive = isActive;
    normalized.status = isActive ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED;
  }

  const cleanedUpdates = sanitizeFirestoreDocument({
    ...normalized,
    updatedAt: now,
    updatedBy: adminContext.uid || 'admin',
  });

  await updateDoc(ref, cleanedUpdates);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'UPDATE_COUPON',
    entityType: 'COUPON',
    entityId: id,
    previousValue: prev,
    newValue: cleanedUpdates,
    reason: updates.auditReason || 'Updated coupon configuration',
  });

  return { id, ...prev, ...cleanedUpdates };
}

async function toggleCouponStatus(id, activeOrStatus, adminContext = {}) {
  const isBool = typeof activeOrStatus === 'boolean';
  const isActive = isBool ? activeOrStatus : (activeOrStatus === PROMOTION_STATUS.ACTIVE);
  const status = isBool
    ? (activeOrStatus ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED)
    : activeOrStatus;

  return updateCoupon(id, {
    active: isActive,
    status: status,
    auditReason: `Admin toggled coupon status to ${String(status).toUpperCase()}`
  }, adminContext);
}

async function duplicateCoupon(id, adminContext = {}) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not initialized');
  const ref = doc(db, 'coupons', id);
  const snap = await getDoc(ref);
  if (!snap.exists()) throw new Error('Coupon not found');
  const orig = snap.data();
  const newId = `coupon_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();
  const baseCode = (orig.code || 'COUPON').replace(/_COPY\d*$/, '');
  const newCode = `${baseCode}_COPY${Math.floor(10 + Math.random() * 90)}`;

  const cloned = {
    ...orig,
    id: newId,
    code: newCode,
    name: `${orig.name || orig.code} (Copy)`,
    status: PROMOTION_STATUS.DRAFT,
    active: false,
    isActive: false,
    usageCount: 0,
    createdAt: now,
    updatedAt: now,
    createdBy: adminContext.uid || 'admin',
  };

  await setDoc(doc(db, 'coupons', newId), cloned);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'DUPLICATE_COUPON',
    entityType: 'COUPON',
    entityId: newId,
    previousValue: { originalId: id },
    newValue: cloned,
    reason: `Duplicated from coupon ${id}`,
  });
  return cloned;
}

async function archiveCoupon(id, adminContext = {}) {
  return updateCoupon(id, {
    status: PROMOTION_STATUS.ARCHIVED,
    active: false,
    isActive: false,
    auditReason: 'Admin archived coupon',
  }, adminContext);
}

async function deleteCoupon(id, adminContext = {}) {
  if (!isFirebaseConfigured || !db) return;
  const ref = doc(db, 'coupons', id);
  const snap = await getDoc(ref);
  const prev = snap.exists() ? snap.data() : null;

  await deleteDoc(ref);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'DELETE_COUPON',
    entityType: 'COUPON',
    entityId: id,
    previousValue: prev,
    reason: 'Deleted coupon',
  });
}

// --- 3. POPUP ADVERTISEMENTS ---
async function createPopupAd(popupData, adminContext = {}) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not initialized');
  const id = popupData.id || `popup_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();

  const titleVal = popupData.title || popupData.name || 'New Popup Ad';
  const subtitleVal = popupData.subtitle || '';
  const descVal = popupData.description || popupData.body || '';
  const imageVal = popupData.imageUrl || popupData.image || 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=600';
  const ctaActionVal = popupData.ctaAction || popupData.targetRoute || popupData.ctaPayload || '/restaurants';
  const serviceVal = popupData.serviceType || popupData.targetService || popupData.service || PROMOTION_SERVICES.ALL;
  const activeVal = popupData.active !== undefined ? Boolean(popupData.active) : (popupData.isActive !== undefined ? Boolean(popupData.isActive) : true);
  const statusVal = popupData.status || (activeVal ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED);
  const frequencyVal = popupData.frequency || popupData.displayFrequency || POPUP_FREQUENCY.ONCE_PER_DAY;

  const record = sanitizeFirestoreDocument({
    id,
    name: titleVal,
    title: titleVal,
    subtitle: subtitleVal,
    description: descVal,
    body: descVal,
    image: imageVal,
    imageUrl: imageVal,
    ctaText: popupData.ctaText || 'Order Now',
    ctaAction: ctaActionVal,
    ctaPayload: ctaActionVal,
    targetRoute: ctaActionVal,
    service: serviceVal,
    serviceType: serviceVal,
    targetService: serviceVal,
    targetScreen: popupData.targetScreen || 'HOME',
    startDate: popupData.startDate || null,
    endDate: popupData.endDate || null,
    startTime: popupData.startTime || null,
    endTime: popupData.endTime || null,
    priority: safeNum(popupData.priority, 10),
    active: activeVal,
    isActive: activeVal,
    status: statusVal,
    frequency: frequencyVal,
    displayFrequency: frequencyVal,
    cooldownHours: safePositiveNum(popupData.cooldownHours, 12),
    maxDisplaysPerUser: safePositiveNum(popupData.maxDisplaysPerUser, 3),
    audience: popupData.audience || POPUP_AUDIENCE.ALL,
    dismissible: popupData.dismissible !== false,
    showCloseButton: popupData.showCloseButton !== false,
    minAppVersion: popupData.minAppVersion || null,
    adminNotes: popupData.adminNotes || '',
    campaignId: popupData.campaignId || null,
    impressions: 0,
    clicks: 0,
    dismissals: 0,
    createdAt: now,
    updatedAt: now,
    createdBy: adminContext.uid || 'admin',
  });

  await setDoc(doc(db, 'popupAds', id), record);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'CREATE_POPUP',
    entityType: 'POPUP_AD',
    entityId: id,
    newValue: record,
    reason: popupData.auditReason || 'Created popup ad',
  });

  return record;
}

async function updatePopupAd(id, updates, adminContext = {}) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not initialized');
  const ref = doc(db, 'popupAds', id);
  const snap = await getDoc(ref);
  const prev = snap.exists() ? snap.data() : null;

  const now = new Date().toISOString();
  const normalized = { ...updates };

  if (normalized.title !== undefined || normalized.name !== undefined) {
    const val = normalized.title || normalized.name || '';
    normalized.title = val;
    normalized.name = val;
  }
  if (normalized.subtitle !== undefined) {
    normalized.subtitle = normalized.subtitle || '';
  }
  if (normalized.description !== undefined || normalized.body !== undefined) {
    const val = normalized.description || normalized.body || '';
    normalized.description = val;
    normalized.body = val;
  }
  if (normalized.imageUrl !== undefined || normalized.image !== undefined) {
    const val = normalized.imageUrl || normalized.image || '';
    normalized.image = val;
    normalized.imageUrl = val;
  }
  if (normalized.ctaAction !== undefined || normalized.targetRoute !== undefined || normalized.ctaPayload !== undefined) {
    const val = normalized.ctaAction || normalized.targetRoute || normalized.ctaPayload || '/restaurants';
    normalized.ctaAction = val;
    normalized.ctaPayload = val;
    normalized.targetRoute = val;
  }
  if (normalized.serviceType !== undefined || normalized.targetService !== undefined || normalized.service !== undefined) {
    const val = normalized.serviceType || normalized.targetService || normalized.service || PROMOTION_SERVICES.ALL;
    normalized.service = val;
    normalized.serviceType = val;
    normalized.targetService = val;
  }
  if (normalized.frequency !== undefined || normalized.displayFrequency !== undefined) {
    const val = normalized.frequency || normalized.displayFrequency || POPUP_FREQUENCY.ONCE_PER_DAY;
    normalized.frequency = val;
    normalized.displayFrequency = val;
  }
  if (normalized.priority !== undefined) {
    normalized.priority = safeNum(normalized.priority, 10);
  }
  if (normalized.status !== undefined) {
    normalized.active = normalized.status === PROMOTION_STATUS.ACTIVE;
    normalized.isActive = normalized.status === PROMOTION_STATUS.ACTIVE;
  } else if (normalized.active !== undefined || normalized.isActive !== undefined) {
    const isActive = Boolean(normalized.active !== undefined ? normalized.active : normalized.isActive);
    normalized.active = isActive;
    normalized.isActive = isActive;
    normalized.status = isActive ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED;
  }

  const cleanedUpdates = sanitizeFirestoreDocument({
    ...normalized,
    updatedAt: now,
    updatedBy: adminContext.uid || 'admin',
  });

  await updateDoc(ref, cleanedUpdates);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'UPDATE_POPUP',
    entityType: 'POPUP_AD',
    entityId: id,
    previousValue: prev,
    newValue: cleanedUpdates,
    reason: updates.auditReason || 'Updated popup configuration',
  });

  return { id, ...prev, ...cleanedUpdates };
}

async function togglePopupAdStatus(id, activeOrStatus, adminContext = {}) {
  const isBool = typeof activeOrStatus === 'boolean';
  const isActive = isBool ? activeOrStatus : (activeOrStatus === PROMOTION_STATUS.ACTIVE);
  const status = isBool
    ? (activeOrStatus ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED)
    : activeOrStatus;

  return updatePopupAd(id, {
    active: isActive,
    status: status,
    auditReason: `Admin toggled popup status to ${String(status).toUpperCase()}`
  }, adminContext);
}

async function archivePopupAd(id, adminContext = {}) {
  return updatePopupAd(id, {
    status: PROMOTION_STATUS.ARCHIVED,
    active: false,
    isActive: false,
    auditReason: 'Admin archived popup ad',
  }, adminContext);
}

async function deletePopupAd(id, adminContext = {}) {
  if (!isFirebaseConfigured || !db) return;
  const ref = doc(db, 'popupAds', id);
  const snap = await getDoc(ref);
  const prev = snap.exists() ? snap.data() : null;

  await deleteDoc(ref);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'DELETE_POPUP',
    entityType: 'POPUP_AD',
    entityId: id,
    previousValue: prev,
    reason: 'Deleted popup ad',
  });
}

// In-memory deduplication cache for impression tracking: adId -> timestamp
const _recentPopupImpressionMap = new Map();

async function recordPopupImpression(id, metadata = {}) {
  if (!id) return;
  const now = Date.now();
  const lastRecorded = _recentPopupImpressionMap.get(id);
  // Debounce duplicate impression tracking within 5 seconds for the same ad in this client session
  if (lastRecorded && (now - lastRecorded < 5000)) {
    return;
  }
  _recentPopupImpressionMap.set(id, now);

  if (!isFirebaseConfigured || !db) return;
  try {
    const ref = doc(db, 'popupAds', id);
    await updateDoc(ref, { 
      impressions: increment(1),
      lastImpressionAt: new Date().toISOString()
    });
  } catch (e) {
    console.warn('[promotionService] recordPopupImpression notice:', e?.message);
  }
}

async function recordPopupClick(id, metadata = {}) {
  if (!id) return;
  if (!isFirebaseConfigured || !db) return;
  try {
    const ref = doc(db, 'popupAds', id);
    await updateDoc(ref, { 
      clicks: increment(1),
      lastClickedAt: new Date().toISOString()
    });
  } catch (e) {
    console.warn('[promotionService] recordPopupClick notice:', e?.message);
  }
}

async function recordPopupDismissal(id, metadata = {}) {
  if (!id) return;
  if (!isFirebaseConfigured || !db) return;
  try {
    const ref = doc(db, 'popupAds', id);
    await updateDoc(ref, { 
      dismissals: increment(1),
      lastDismissedAt: new Date().toISOString()
    });
  } catch (e) {
    console.warn('[promotionService] recordPopupDismissal notice:', e?.message);
  }
}

// Canonical Aliases matching caller expectations
const recordPopupAdImpression = recordPopupImpression;
const recordPopupAdClick = recordPopupClick;
const recordPopupAdDismissal = recordPopupDismissal;

// --- 4. BANNERS & MARKETING ADS ---
async function createBanner(bannerData, adminContext = {}) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not initialized');
  const id = bannerData.id || `banner_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();

  const titleVal = bannerData.title || bannerData.name || 'Special Promotion';
  const subtitleVal = bannerData.subtitle || bannerData.description || '';
  const imageVal = bannerData.imageUrl || bannerData.image || bannerData.bannerImage || 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800';
  const targetRouteVal = bannerData.targetRoute || bannerData.link || bannerData.ctaAction || '/restaurants';
  const serviceVal = bannerData.serviceType || bannerData.service || bannerData.targetService || PROMOTION_SERVICES.ALL;
  const activeVal = bannerData.active !== undefined ? Boolean(bannerData.active) : (bannerData.isActive !== undefined ? Boolean(bannerData.isActive) : true);
  const statusVal = bannerData.status || (activeVal ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED);
  const priorityVal = safeNum(bannerData.priority !== undefined ? bannerData.priority : bannerData.sortOrder, 1);

  const record = sanitizeFirestoreDocument({
    id,
    title: titleVal,
    name: titleVal,
    subtitle: subtitleVal,
    description: subtitleVal,
    image: imageVal,
    imageUrl: imageVal,
    bannerImage: imageVal,
    ctaText: bannerData.ctaText || 'Explore',
    ctaAction: targetRouteVal,
    targetRoute: targetRouteVal,
    link: targetRouteVal,
    service: serviceVal,
    serviceType: serviceVal,
    targetService: serviceVal,
    startDate: bannerData.startDate || null,
    endDate: bannerData.endDate || null,
    priority: priorityVal,
    sortOrder: priorityVal,
    active: activeVal,
    isActive: activeVal,
    status: statusVal,
    audience: bannerData.audience || 'ALL',
    campaignId: bannerData.campaignId || null,
    impressions: 0,
    clicks: 0,
    createdAt: now,
    updatedAt: now,
    createdBy: adminContext.uid || 'admin',
  });

  await setDoc(doc(db, 'banners', id), record);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'CREATE_BANNER',
    entityType: 'BANNER',
    entityId: id,
    newValue: record,
    reason: bannerData.auditReason || 'Created promotional banner',
  });

  return record;
}

async function updateBanner(id, updates, adminContext = {}) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not initialized');
  const ref = doc(db, 'banners', id);
  const snap = await getDoc(ref);
  const prev = snap.exists() ? snap.data() : null;

  const now = new Date().toISOString();
  const normalized = { ...updates };

  if (normalized.title !== undefined || normalized.name !== undefined) {
    const val = normalized.title || normalized.name || '';
    normalized.title = val;
    normalized.name = val;
  }
  if (normalized.subtitle !== undefined || normalized.description !== undefined) {
    const val = normalized.subtitle || normalized.description || '';
    normalized.subtitle = val;
    normalized.description = val;
  }
  if (normalized.imageUrl !== undefined || normalized.image !== undefined || normalized.bannerImage !== undefined) {
    const val = normalized.imageUrl || normalized.image || normalized.bannerImage || '';
    normalized.image = val;
    normalized.imageUrl = val;
    normalized.bannerImage = val;
  }
  if (normalized.targetRoute !== undefined || normalized.link !== undefined || normalized.ctaAction !== undefined) {
    const val = normalized.targetRoute || normalized.link || normalized.ctaAction || '/restaurants';
    normalized.targetRoute = val;
    normalized.link = val;
    normalized.ctaAction = val;
  }
  if (normalized.serviceType !== undefined || normalized.service !== undefined || normalized.targetService !== undefined) {
    const val = normalized.serviceType || normalized.service || normalized.targetService || PROMOTION_SERVICES.ALL;
    normalized.service = val;
    normalized.serviceType = val;
    normalized.targetService = val;
  }
  if (normalized.priority !== undefined || normalized.sortOrder !== undefined) {
    const val = safeNum(normalized.priority !== undefined ? normalized.priority : normalized.sortOrder, 1);
    normalized.priority = val;
    normalized.sortOrder = val;
  }
  if (normalized.status !== undefined) {
    normalized.active = normalized.status === PROMOTION_STATUS.ACTIVE;
    normalized.isActive = normalized.status === PROMOTION_STATUS.ACTIVE;
  } else if (normalized.active !== undefined || normalized.isActive !== undefined) {
    const isActive = Boolean(normalized.active !== undefined ? normalized.active : normalized.isActive);
    normalized.active = isActive;
    normalized.isActive = isActive;
    normalized.status = isActive ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED;
  }

  const cleanedUpdates = sanitizeFirestoreDocument({
    ...normalized,
    updatedAt: now,
    updatedBy: adminContext.uid || 'admin',
  });

  await updateDoc(ref, cleanedUpdates);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'UPDATE_BANNER',
    entityType: 'BANNER',
    entityId: id,
    previousValue: prev,
    newValue: cleanedUpdates,
    reason: updates.auditReason || 'Updated banner configuration',
  });

  return { id, ...prev, ...cleanedUpdates };
}

async function toggleBannerStatus(id, activeOrStatus, adminContext = {}) {
  const isBool = typeof activeOrStatus === 'boolean';
  const isActive = isBool ? activeOrStatus : (activeOrStatus === PROMOTION_STATUS.ACTIVE);
  const status = isBool
    ? (activeOrStatus ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED)
    : activeOrStatus;

  return updateBanner(id, {
    active: isActive,
    status: status,
    auditReason: `Admin toggled banner status to ${String(status).toUpperCase()}`
  }, adminContext);
}

async function archiveBanner(id, adminContext = {}) {
  return updateBanner(id, {
    status: PROMOTION_STATUS.ARCHIVED,
    active: false,
    isActive: false,
    auditReason: 'Admin archived banner',
  }, adminContext);
}

async function deleteBanner(id, adminContext = {}) {
  if (!isFirebaseConfigured || !db) return;
  const ref = doc(db, 'banners', id);
  const snap = await getDoc(ref);
  const prev = snap.exists() ? snap.data() : null;

  await deleteDoc(ref);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'DELETE_BANNER',
    entityType: 'BANNER',
    entityId: id,
    previousValue: prev,
    reason: 'Deleted banner',
  });
}

// --- 5. FEATURED ITEMS & DISHES ---
async function createFeaturedItem(itemData, adminContext = {}) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not initialized');
  const id = itemData.id || `featured_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const now = new Date().toISOString();

  const titleVal = itemData.title || itemData.name || 'Featured Item';
  const subtitleVal = itemData.subtitle || itemData.description || '';
  const imageVal = itemData.imageUrl || itemData.image || '';
  const serviceVal = itemData.serviceType || itemData.service || itemData.targetService || PROMOTION_SERVICES.FOOD_ORDER;
  const activeVal = itemData.active !== undefined ? Boolean(itemData.active) : (itemData.isActive !== undefined ? Boolean(itemData.isActive) : true);
  const statusVal = itemData.status || (activeVal ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED);

  const record = sanitizeFirestoreDocument({
    id,
    service: serviceVal,
    serviceType: serviceVal,
    targetService: serviceVal,
    merchantId: itemData.merchantId || '',
    merchantName: itemData.merchantName || '',
    categoryId: itemData.categoryId || null,
    productId: itemData.productId || '',
    title: titleVal,
    name: titleVal,
    subtitle: subtitleVal,
    description: subtitleVal,
    image: imageVal,
    imageUrl: imageVal,
    price: safePositiveNum(itemData.price, 0),
    badge: itemData.badge || FEATURED_BADGES.FEATURED,
    startDate: itemData.startDate || null,
    endDate: itemData.endDate || null,
    priority: safeNum(itemData.priority, 10),
    active: activeVal,
    isActive: activeVal,
    status: statusVal,
    campaignId: itemData.campaignId || null,
    createdAt: now,
    updatedAt: now,
    createdBy: adminContext.uid || 'admin',
  });

  await setDoc(doc(db, 'featuredItems', id), record);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'CREATE_FEATURED',
    entityType: 'FEATURED_ITEM',
    entityId: id,
    newValue: record,
    reason: itemData.auditReason || 'Created featured item tag',
  });

  return record;
}

async function updateFeaturedItem(id, updates, adminContext = {}) {
  if (!isFirebaseConfigured || !db) throw new Error('Firebase not initialized');
  const ref = doc(db, 'featuredItems', id);
  const snap = await getDoc(ref);
  const prev = snap.exists() ? snap.data() : null;

  const now = new Date().toISOString();
  const normalized = { ...updates };

  if (normalized.title !== undefined || normalized.name !== undefined) {
    const val = normalized.title || normalized.name || '';
    normalized.title = val;
    normalized.name = val;
  }
  if (normalized.subtitle !== undefined || normalized.description !== undefined) {
    const val = normalized.subtitle || normalized.description || '';
    normalized.subtitle = val;
    normalized.description = val;
  }
  if (normalized.imageUrl !== undefined || normalized.image !== undefined) {
    const val = normalized.imageUrl || normalized.image || '';
    normalized.image = val;
    normalized.imageUrl = val;
  }
  if (normalized.price !== undefined) {
    normalized.price = safePositiveNum(normalized.price, 0);
  }
  if (normalized.serviceType !== undefined || normalized.service !== undefined || normalized.targetService !== undefined) {
    const val = normalized.serviceType || normalized.service || normalized.targetService || PROMOTION_SERVICES.FOOD_ORDER;
    normalized.service = val;
    normalized.serviceType = val;
    normalized.targetService = val;
  }
  if (normalized.priority !== undefined) {
    normalized.priority = safeNum(normalized.priority, 10);
  }
  if (normalized.status !== undefined) {
    normalized.active = normalized.status === PROMOTION_STATUS.ACTIVE;
    normalized.isActive = normalized.status === PROMOTION_STATUS.ACTIVE;
  } else if (normalized.active !== undefined || normalized.isActive !== undefined) {
    const isActive = Boolean(normalized.active !== undefined ? normalized.active : normalized.isActive);
    normalized.active = isActive;
    normalized.isActive = isActive;
    normalized.status = isActive ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED;
  }

  const cleanedUpdates = sanitizeFirestoreDocument({
    ...normalized,
    updatedAt: now,
    updatedBy: adminContext.uid || 'admin',
  });

  await updateDoc(ref, cleanedUpdates);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'UPDATE_FEATURED',
    entityType: 'FEATURED_ITEM',
    entityId: id,
    previousValue: prev,
    newValue: cleanedUpdates,
    reason: updates.auditReason || 'Updated featured item configuration',
  });

  return { id, ...prev, ...cleanedUpdates };
}

async function toggleFeaturedItemStatus(id, activeOrStatus, adminContext = {}) {
  const isBool = typeof activeOrStatus === 'boolean';
  const isActive = isBool ? activeOrStatus : (activeOrStatus === PROMOTION_STATUS.ACTIVE);
  const status = isBool
    ? (activeOrStatus ? PROMOTION_STATUS.ACTIVE : PROMOTION_STATUS.DISABLED)
    : activeOrStatus;

  return updateFeaturedItem(id, {
    active: isActive,
    status: status,
    auditReason: `Admin toggled featured item status to ${String(status).toUpperCase()}`
  }, adminContext);
}

async function archiveFeaturedItem(id, adminContext = {}) {
  return updateFeaturedItem(id, {
    status: PROMOTION_STATUS.ARCHIVED,
    active: false,
    isActive: false,
    auditReason: 'Admin archived featured item',
  }, adminContext);
}

async function deleteFeaturedItem(id, adminContext = {}) {
  if (!isFirebaseConfigured || !db) return;
  const ref = doc(db, 'featuredItems', id);
  const snap = await getDoc(ref);
  const prev = snap.exists() ? snap.data() : null;

  await deleteDoc(ref);
  await recordPromotionAudit({
    adminUid: adminContext.uid,
    adminEmail: adminContext.email,
    action: 'DELETE_FEATURED',
    entityType: 'FEATURED_ITEM',
    entityId: id,
    previousValue: prev,
    reason: 'Deleted featured item tag',
  });
}

module.exports = {
  setPromotionServiceDb,
  PROMOTION_SERVICES,
  PROMOTION_TYPES,
  PROMOTION_STATUS,
  POPUP_FREQUENCY,
  POPUP_AUDIENCE,
  FEATURED_BADGES,
  DISCOUNT_TYPE,
  derivePromotionStatus,
  resolveItemStatus,
  isPromotionCurrentlyApplicable,
  listenToActivePromotions,
  listenToActiveCoupons,
  listenToActiveBanners,
  listenToActivePopupAds,
  listenToFeaturedItems,
  getPromotions,
  listenToAllPromotions,
  getCoupons,
  listenToAllCoupons,
  getBanners,
  listenToAllBanners,
  getPopupAds,
  listenToAllPopupAds,
  getFeaturedItems,
  listenToAllFeaturedItems,
  validateAndApplyCoupon,
  recordCouponRedemption,
  calculateBestPromotionalDiscount,
  recordPromotionAudit,
  createPromotion,
  updatePromotion,
  togglePromotionStatus,
  duplicatePromotion,
  archivePromotion,
  deletePromotion,
  createCoupon,
  updateCoupon,
  toggleCouponStatus,
  duplicateCoupon,
  archiveCoupon,
  deleteCoupon,
  createPopupAd,
  updatePopupAd,
  togglePopupAdStatus,
  archivePopupAd,
  deletePopupAd,
  recordPopupImpression,
  recordPopupClick,
  recordPopupDismissal,
  recordPopupAdImpression,
  recordPopupAdClick,
  recordPopupAdDismissal,
  createBanner,
  updateBanner,
  toggleBannerStatus,
  archiveBanner,
  deleteBanner,
  createFeaturedItem,
  updateFeaturedItem,
  toggleFeaturedItemStatus,
  archiveFeaturedItem,
  deleteFeaturedItem,
};
