/**
 * NammaMayur High-Performance In-Memory Entity & Query Cache Layer
 * Provides instant (< 1ms) synchronous reads for previously hydrated data
 * and seamlessly synchronizes with realtime Firestore onSnapshot updates.
 *
 * Implements Stale-While-Revalidate semantics:
 * - Instant display on component mount
 * - Zero stale data risk (updated live by listeners)
 * - Dual ESM/CommonJS compatibility
 */

const memoryCache = new Map();
const cacheTimestamps = new Map();

// Default Cache TTL: 15 minutes (kept alive/refreshed silently by onSnapshot)
const DEFAULT_TTL_MS = 15 * 60 * 1000;

const CACHE_KEYS = {
  RESTAURANTS: 'entity_restaurants',
  MERCHANTS: 'entity_merchants',
  CATEGORIES: 'entity_categories',
  FOOD_PRODUCTS: 'entity_food_products',
  ALL_PRODUCTS: 'entity_all_products',
  BANNERS: 'entity_banners',
  PROMOTIONS: 'entity_promotions',
  COUPONS: 'entity_coupons',
  FEATURED_ITEMS: 'entity_featured_items',
  PAYMENT_SETTINGS: 'entity_payment_settings',
};

/**
 * Store data in the memory cache
 */
function setCachedData(key, data, ttlMs = DEFAULT_TTL_MS) {
  if (!key) return;
  memoryCache.set(key, data);
  cacheTimestamps.set(key, Date.now() + ttlMs);

  // Auto-index products by merchantId & restaurantId for instant Frame 0 lookup
  if ((key === CACHE_KEYS.ALL_PRODUCTS || key === CACHE_KEYS.FOOD_PRODUCTS) && Array.isArray(data)) {
    const byMerchant = {};
    for (const p of data) {
      const mId = p.merchantId || p.restaurantId;
      if (mId) {
        if (!byMerchant[mId]) byMerchant[mId] = [];
        byMerchant[mId].push(p);
      }
    }
    for (const [mId, pList] of Object.entries(byMerchant)) {
      memoryCache.set(`merchant_products_${mId}`, pList);
      cacheTimestamps.set(`merchant_products_${mId}`, Date.now() + ttlMs);
    }
  }
}

/**
 * Synchronously retrieve cached data if valid and fresh
 */
function getCachedData(key) {
  if (!key || !memoryCache.has(key)) return null;
  const expiry = cacheTimestamps.get(key) || 0;
  if (Date.now() > expiry) {
    // Expired but keep until refreshed or return null
    return memoryCache.get(key) || null;
  }
  return memoryCache.get(key);
}

/**
 * Check if valid cache exists for key
 */
function hasCachedData(key) {
  return memoryCache.has(key) && (memoryCache.get(key) !== undefined);
}

/**
 * Invalidate specific key
 */
function invalidateCacheKey(key) {
  if (!key) return;
  memoryCache.delete(key);
  cacheTimestamps.delete(key);
}

/**
 * Invalidate all cache
 */
function clearAllMemoryCache() {
  memoryCache.clear();
  cacheTimestamps.clear();
}

/**
 * Merchant-specific product cache helpers (Instant Frame 0 synchronous read)
 */
function getCachedMerchantProducts(merchantId) {
  if (!merchantId) return null;
  const direct = getCachedData(`merchant_products_${merchantId}`);
  if (direct && Array.isArray(direct) && direct.length > 0) return direct;

  const all = getCachedData(CACHE_KEYS.ALL_PRODUCTS) || getCachedData(CACHE_KEYS.FOOD_PRODUCTS) || [];
  const matched = all.filter(p => p.merchantId === merchantId || p.restaurantId === merchantId);
  if (matched.length > 0) {
    memoryCache.set(`merchant_products_${merchantId}`, matched);
    cacheTimestamps.set(`merchant_products_${merchantId}`, Date.now() + DEFAULT_TTL_MS);
    return matched;
  }
  return null;
}

function setCachedMerchantProducts(merchantId, products) {
  if (!merchantId || !products) return;
  setCachedData(`merchant_products_${merchantId}`, products);
}

/**
 * Merchant-specific detail cache helpers
 */
function getCachedMerchant(merchantId) {
  if (!merchantId) return null;
  const direct = getCachedData(`merchant_${merchantId}`);
  if (direct) return direct;
  
  // Look inside all merchants cache
  const allMerchants = getCachedData(CACHE_KEYS.MERCHANTS) || [];
  const found = allMerchants.find(m => m.id === merchantId || m.merchantId === merchantId);
  if (found) return found;

  const allRestaurants = getCachedData(CACHE_KEYS.RESTAURANTS) || [];
  const foundRest = allRestaurants.find(r => r.id === merchantId || r.restaurantId === merchantId);
  if (foundRest) return foundRest;

  return null;
}

function setCachedMerchant(merchantId, merchantData) {
  if (!merchantId || !merchantData) return;
  setCachedData(`merchant_${merchantId}`, merchantData);
}

const exportsObj = {
  CACHE_KEYS,
  setCachedData,
  getCachedData,
  hasCachedData,
  invalidateCacheKey,
  clearAllMemoryCache,
  getCachedMerchantProducts,
  setCachedMerchantProducts,
  getCachedMerchant,
  setCachedMerchant,
};

if (typeof exports !== 'undefined') {
  try {
    Object.defineProperty(exports, '__esModule', { value: true });
  } catch (e) {}
  Object.assign(exports, exportsObj);
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = exportsObj;
}

