/**
 * Order Engine & Central Admin Controller - NammaMayur Platform
 * 100% Realtime Firestore Integration (Project: your-firebase-project-id)
 * Strict Central Loop: Customer -> Firestore -> Admin -> Prep -> Admin -> Rider -> Delivery
 */

import { db } from '../firebaseConfig';
import {
  collection, doc, setDoc, updateDoc, getDoc, onSnapshot, query, where, getDocs, writeBatch
} from 'firebase/firestore';
import {
  notifyAdminNewOrder,
  createCustomerNotification,
  createOtpNotification,
  syncOrderEventToCustomerNotification,
  sanitizeFirestorePayload,
  NOTIFICATION_TYPES,
} from './notificationService';
import { createAssignmentPayload, formatDriverVehicleInfo } from './dispatchResolver';
import { completeDelivery } from './riderService';
import { isRestaurantCurrentlyOpen } from './restaurantService';
import { isMerchantOpen } from './merchantService';
import { isItemDisabled, isProductOutOfStock } from './catalogService';
import {
  createOrderBillingSnapshot,
  getActiveBillingConfig,
  calculateFoodBill,
  calculateShopBill,
  calculateMeatBill,
  calculateGroceryBill,
} from './billingService';
import { sanitizeFirestoreDocument, normalizeCoordinates } from './firestoreSanitizer';
import { calculateOrderRiderEarning } from './riderSettlementService';
import { submitOrderReview } from './reviewService';
import { createDeliveryAddressSnapshot } from './addressService';
import { GROCERY_STATUS } from './groceryService';

export const SERVICE_TYPE = {
  FOOD_ORDER: 'FOOD_ORDER',
  SHOP_ORDER: 'SHOP_ORDER',
  GROCERY_REQUEST: 'GROCERY_REQUEST',
  RIDE_BOOKING: 'RIDE_BOOKING',
  MEAT_AND_EGGS: 'MEAT_AND_EGGS',
  PICKUP_DROP: 'PICKUP_DROP',
};

/**
 * Canonical Order ID Normalizer
 * Standardizes ID with '#' prefix across all service prefixes (#GROC, #FOOD, #SHOP, #MEAT, #TAXI, #RIDE, #PARCEL)
 */
export function getCanonicalOrderId(rawId) {
  if (!rawId) return '';
  const s = String(rawId).trim();
  if (s.startsWith('#')) {
    const stripped = s.slice(1);
    if (/^(GROC|FOOD|FD|SHOP|MEAT|TAXI|RIDE|PARCEL)/i.test(stripped)) {
      return `#${stripped.toUpperCase()}`;
    }
    return s;
  }
  if (/^(GROC|FOOD|FD|SHOP|MEAT|TAXI|RIDE|PARCEL)/i.test(s)) {
    return `#${s.toUpperCase()}`;
  }
  return s;
}

/**
 * Helper to check if an order object contains populated items/cart content.
 */
export function hasOrderItems(record) {
  if (!record || typeof record !== 'object') return false;
  if (Array.isArray(record.orderedItems) && record.orderedItems.length > 0) return true;
  if (Array.isArray(record.orderItems) && record.orderItems.length > 0) return true;
  if (Array.isArray(record.items) && record.items.length > 0) return true;
  if (typeof record.items === 'string' && record.items.trim().length > 0) return true;
  if (record.items && typeof record.items === 'object' && Object.keys(record.items).length > 0) return true;
  if (Array.isArray(record.itemsList) && record.itemsList.length > 0) return true;
  if (Array.isArray(record.cartItems) && record.cartItems.length > 0) return true;
  if (Array.isArray(record.products) && record.products.length > 0) return true;
  if (Array.isArray(record.shoppingList) && record.shoppingList.length > 0) return true;
  if (typeof record.rawListText === 'string' && record.rawListText.trim().length > 0) return true;
  if (typeof record.itemDetails === 'string' && record.itemDetails.trim().length > 0) return true;
  return false;
}

/**
 * Helper to check if an order object contains populated amount/billing values.
 */
export function hasOrderAmount(record) {
  if (!record || typeof record !== 'object') return false;
  if (record.confirmedPrice !== undefined && record.confirmedPrice !== null) return true;
  if (record.totalAmount !== undefined && record.totalAmount !== null) return true;
  if (record.amount !== undefined && record.amount !== null) return true;
  if (record.grandTotal !== undefined && record.grandTotal !== null) return true;
  if (record.total !== undefined && record.total !== null) return true;
  if (record.billingSnapshot || record.billing) return true;
  return false;
}

/**
 * Inserts or safely merges an order into a canonical deduplication map without losing
 * populated items, billing details, customer info, or newer lifecycle state.
 */
export function mergeOrderIntoCanonicalMap(mergedMap, ord) {
  if (!ord || (!ord.id && !ord.orderId)) return;
  const canonicalKey = getCanonicalOrderId(ord.id || ord.orderId);
  const existing = mergedMap.get(canonicalKey);

  if (!existing) {
    mergedMap.set(canonicalKey, {
      ...ord,
      id: canonicalKey,
      orderId: canonicalKey,
      serviceType: resolveOrderServiceType(ord),
    });
    return;
  }

  const ordTime = new Date(ord.updatedAt || ord.createdAt || 0).getTime();
  const existTime = new Date(existing.updatedAt || existing.createdAt || 0).getTime();
  const newer = ordTime >= existTime ? ord : existing;
  const older = ordTime >= existTime ? existing : ord;

  const itemsSource = hasOrderItems(ord) ? ord : (hasOrderItems(existing) ? existing : newer);
  const amountSource = hasOrderAmount(ord) ? ord : (hasOrderAmount(existing) ? existing : newer);

  const merged = {
    ...older,
    ...newer,
    id: canonicalKey,
    orderId: canonicalKey,
    serviceType: resolveOrderServiceType(newer) || resolveOrderServiceType(older),
    status: newer.status || older.status,
    updatedAt: newer.updatedAt || older.updatedAt,
    timeline: { ...(older.timeline || {}), ...(newer.timeline || {}) },
    auditTrail: Array.isArray(newer.auditTrail) && newer.auditTrail.length > 0 ? newer.auditTrail : (older.auditTrail || []),
  };

  if (itemsSource.items !== undefined) merged.items = itemsSource.items;
  if (itemsSource.orderedItems !== undefined) merged.orderedItems = itemsSource.orderedItems;
  if (itemsSource.orderItems !== undefined) merged.orderItems = itemsSource.orderItems;
  if (itemsSource.itemsList !== undefined) merged.itemsList = itemsSource.itemsList;
  if (itemsSource.cartItems !== undefined) merged.cartItems = itemsSource.cartItems;
  if (itemsSource.cart !== undefined) merged.cart = itemsSource.cart;
  if (itemsSource.products !== undefined) merged.products = itemsSource.products;
  if (itemsSource.shoppingList !== undefined) merged.shoppingList = itemsSource.shoppingList;
  if (itemsSource.rawListText !== undefined) merged.rawListText = itemsSource.rawListText;
  if (itemsSource.itemDetails !== undefined) merged.itemDetails = itemsSource.itemDetails;
  if (itemsSource.itemTotal !== undefined) merged.itemTotal = itemsSource.itemTotal;

  if (amountSource.totalAmount !== undefined) merged.totalAmount = amountSource.totalAmount;
  if (amountSource.amount !== undefined) merged.amount = amountSource.amount;
  if (amountSource.confirmedPrice !== undefined) merged.confirmedPrice = amountSource.confirmedPrice;
  if (amountSource.total !== undefined) merged.total = amountSource.total;
  if (amountSource.grandTotal !== undefined) merged.grandTotal = amountSource.grandTotal;
  if (amountSource.billingSnapshot !== undefined) merged.billingSnapshot = amountSource.billingSnapshot;
  if (amountSource.billing !== undefined) merged.billing = amountSource.billing;
  if (amountSource.discount !== undefined) merged.discount = amountSource.discount;
  if (amountSource.deliveryCharge !== undefined) merged.deliveryCharge = amountSource.deliveryCharge;
  if (amountSource.taxes !== undefined) merged.taxes = amountSource.taxes;
  if (amountSource.platformFee !== undefined) merged.platformFee = amountSource.platformFee;
  if (amountSource.isFreeOrder !== undefined) merged.isFreeOrder = amountSource.isFreeOrder;

  if (!merged.customerName && (older.customerName || ord.customerName || existing.customerName)) {
    merged.customerName = older.customerName || ord.customerName || existing.customerName;
  }
  if (!merged.customerPhone && (older.customerPhone || ord.customerPhone || existing.customerPhone)) {
    merged.customerPhone = older.customerPhone || ord.customerPhone || existing.customerPhone;
  }
  if (!merged.customerId && (older.customerId || ord.customerId || existing.customerId)) {
    merged.customerId = older.customerId || ord.customerId || existing.customerId;
  }
  if (!merged.deliveryAddress && (older.deliveryAddress || ord.deliveryAddress || existing.deliveryAddress)) {
    merged.deliveryAddress = older.deliveryAddress || ord.deliveryAddress || existing.deliveryAddress;
  }
  if (!merged.restaurantName && !merged.merchantName && (older.restaurantName || older.merchantName)) {
    merged.restaurantName = older.restaurantName || older.merchantName;
    merged.merchantName = older.merchantName || older.restaurantName;
  }

  if (newer.riderId || newer.driverId) {
    merged.riderId = newer.riderId || newer.driverId;
    merged.driverId = newer.driverId || newer.riderId;
    merged.riderName = newer.riderName || newer.driverName;
    merged.driverName = newer.driverName || newer.riderName;
  } else if (older.riderId || older.driverId) {
    merged.riderId = older.riderId || older.driverId;
    merged.driverId = older.driverId || older.riderId;
    merged.riderName = older.riderName || older.driverName;
    merged.driverName = older.driverName || older.riderName;
  }

  mergedMap.set(canonicalKey, merged);
}

export const ORDER_STATUS = {
  PENDING_ADMIN_REVIEW: 'pending_admin_review', // Customer placed order
  ADMIN_ACCEPTED: 'admin_accepted',             // Admin reviewed & accepted
  PREPARING: 'preparing',                       // Merchant requested to prepare
  READY_FOR_PICKUP: 'ready_for_pickup',         // Merchant marked ready
  RIDER_ASSIGNED: 'rider_assigned',             // Admin assigned rider/driver
  RIDER_ACCEPTED: 'rider_accepted',             // Rider accepted assignment
  PICKED_UP: 'picked_up',                       // Rider picked up order
  OUT_FOR_DELIVERY: 'out_for_delivery',         // Out for delivery
  DELIVERED: 'delivered',                       // Order completed
  REJECTED: 'rejected',                         // Admin rejected with reason
  CANCELLED: 'cancelled',                       // Cancelled with reason
};

export const TERMINAL_STATUSES = [
  'cancelled',
  'rejected',
  'delivered',
  'completed',
  'ride_completed',
  'failed',
  'payment_failed',
  'customer_cancelled',
  'admin_cancelled',
  'rider_cancelled',
  'order_cancelled',
  'ride_cancelled',
  'expired',
];

/**
 * Checks if a status string represents a terminal lifecycle state.
 * Case-insensitive, trimmed, safely handles undefined/null.
 */
export const isTerminalStatus = (status) => {
  if (!status) return false;
  const s = String(status).toLowerCase().trim();
  if (
    TERMINAL_STATUSES.includes(s) ||
    s === ORDER_STATUS.CANCELLED ||
    s === ORDER_STATUS.REJECTED ||
    s === ORDER_STATUS.DELIVERED ||
    s === 'delivered' ||
    s === 'completed' ||
    s === 'ride_completed' ||
    s === 'cancelled' ||
    s === 'rejected' ||
    s === 'failed'
  ) {
    return true;
  }
  if (
    s.endsWith('_cancelled') ||
    s.endsWith('_completed') ||
    s.endsWith('_delivered') ||
    s.endsWith('_rejected') ||
    s.endsWith('_failed')
  ) {
    return true;
  }
  return false;
};

/**
 * Canonical helper: Checks if an order/ride is cancelled across any service.
 */
export const isOrderCancelled = (order) => {
  if (!order) return false;
  const s = String(order.status || order.orderStatus || '').toLowerCase().trim();
  if (
    s === 'cancelled' ||
    s === 'rejected' ||
    s === ORDER_STATUS.CANCELLED ||
    s === ORDER_STATUS.REJECTED ||
    s === 'customer_cancelled' ||
    s === 'admin_cancelled' ||
    s === 'rider_cancelled' ||
    s === 'order_cancelled' ||
    s === 'ride_cancelled' ||
    s.includes('cancel') ||
    s.includes('reject')
  ) {
    return true;
  }
  // For Taxi Rides: payment rejection or countdown timeout is non-recoverable and permanently cancelled
  const isRide = order.serviceType === 'RIDE_BOOKING' || (!!order.pickupAddress && !!order.dropAddress && !order.items && !order.itemsList);
  if (isRide && (order.paymentStatus === 'rejected' || order.paymentProofStatus === 'rejected')) {
    return true;
  }
  return false;
};

/**
 * Checks if an order object is in a canonical terminal/cancelled/rejected/delivered state.
 */
export const isTerminalOrder = (order) => {
  if (!order || typeof order !== 'object') return true;
  if (isOrderCancelled(order)) return true;
  const s = String(order.status || order.orderStatus || '').toLowerCase().trim();
  if (!s) return false;
  return isTerminalStatus(s);
};

/**
 * Canonical helper: Checks if an order/ride is genuinely in an active lifecycle state.
 * Returns TRUE only for non-terminal statuses requiring active customer tracking.
 * Returns FALSE for terminal states (delivered, completed, cancelled, rejected, failed, etc.).
 */
export const isActiveOrder = (order) => {
  if (!order || typeof order !== 'object') return false;
  if (isTerminalOrder(order)) return false;
  if (isOrderCancelled(order)) return false;

  const s = String(order.status || order.orderStatus || '').toLowerCase().trim();
  if (!s) return false;

  if (isTerminalStatus(s)) return false;

  const ACTIVE_STATUS_SET = new Set([
    'placed',
    'order_placed',
    'order_created',
    'pending',
    'pending_admin_review',
    'admin_accepted',
    'confirmed',
    'store_confirmed',
    'accepted',
    'preparing',
    'quote_ready',
    'ready',
    'ready_for_pickup',
    'assigned',
    'rider_assigned',
    'driver_assigned',
    'rider_accepted',
    'driver_accepted',
    'driver_arriving',
    'driver_arrived',
    'arrived',
    'picked_up',
    'out_for_delivery',
    'on_the_way',
    'in_transit',
    'ride_started',
    'in_progress',
    'requested',
  ]);

  if (ACTIVE_STATUS_SET.has(s)) return true;

  // Fallback: If not in terminal list and not cancelled, verify non-terminal status
  return !isTerminalStatus(s) && !isOrderCancelled(order);
};

/**
 * Canonical helper: Determines if an order/ride/request can be cancelled by a CUSTOMER.
 * Once accepted by Admin Operations, Merchant, or Driver, customer cancellation is strictly locked out.
 */
export function isOrderCancellableByCustomer(order) {
  if (!order) return false;
  if (isOrderCancelled(order) || isTerminalOrder(order)) return false;
  const s = String(order.status || '').toLowerCase().trim();

  // Strictly allowed pre-acceptance review statuses:
  const allowedPreAcceptanceStatuses = [
    'pending_admin_review',
    'placed',
    'order_placed',
    'requested',
    'pending_driver_assignment',
    'pending',
    'created',
    'new',
  ];

  return allowedPreAcceptanceStatuses.includes(s);
}

/**
 * Canonical helper: Checks if payment is verified for an order before allowing store acceptance or progression.
 * For Manual UPI: MUST be 'verified' or 'paid'.
 * For Cash on Delivery (COD) / CASH: returns true.
 */
export const isPaymentVerifiedForOrder = (order) => {
  if (!order) return false;
  const method = (order.paymentMethod || '').toUpperCase();
  if (method === 'MANUAL_UPI' || method === 'UPI') {
    return order.paymentStatus === 'verified' || order.paymentStatus === 'paid';
  }
  return true;
};

let localOrdersStore = [];
const singleOrderSubscribers = new Map();

/**
 * Synchronous local cache lookup for orders, rides, and grocery requests
 */
export function getCachedOrder(orderId) {
  if (!orderId) return null;
  const cleanId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : String(orderId);
  const canonicalId = getCanonicalOrderId(cleanId);
  const strippedId = cleanId.replace(/^#/, '');
  const altId = cleanId.startsWith('#') ? cleanId.substring(1) : `#${cleanId}`;
  const numOnly = cleanId.replace(/\D/g, '');

  return localOrdersStore.find(o => {
    if (!o) return false;
    const oId = String(o.id || '');
    const oOrderId = String(o.orderId || '');
    const oDisplayId = String(o.displayId || '');
    const matchesId = (id) => id && (
      oId === id || oOrderId === id || oDisplayId === id ||
      oId.replace(/^#/, '') === id.replace(/^#/, '') ||
      oOrderId.replace(/^#/, '') === id.replace(/^#/, '')
    );
    return matchesId(cleanId) || matchesId(canonicalId) || matchesId(strippedId) || matchesId(altId) || (numOnly.length >= 4 && (oId.includes(numOnly) || oOrderId.includes(numOnly)));
  }) || null;
}

/**
 * Updates or unshifts an order record into the central in-memory store
 */
export function updateLocalOrderCache(record) {
  if (!record || typeof record !== 'object') return;
  const cleanId = record.id || record.orderId;
  if (!cleanId) return;

  const idx = localOrdersStore.findIndex(o => o && (o.id === cleanId || o.orderId === cleanId));
  if (idx !== -1) {
    localOrdersStore[idx] = { ...localOrdersStore[idx], ...record };
  } else {
    localOrdersStore.unshift({ ...record, id: cleanId, orderId: cleanId });
  }
}

function addAuditLog(order, action, adminId = 'admin_system', note = '') {
  if (!order) return;
  if (!order.auditTrail) order.auditTrail = [];
  order.auditTrail.push({
    action,
    adminId,
    timestamp: new Date().toISOString(),
    note,
  });
}

/**
 * Authoritative Central Event Logger (Subcollection: orders/{orderId}/events/{eventId})
 * Writes immutable, timestamped lifecycle and security audit events
 */
export const recordOrderEvent = async (orderId, {
  event,
  previousStatus = null,
  newStatus = null,
  actorId = 'system',
  actorName = 'System Engine',
  actorRole = 'SYSTEM',
  actorPhone = null,
  source = 'NAMMAMAYUR_CORE',
  metadata = {},
}) => {
  if (!orderId) return null;
  const cleanId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : orderId;
  const eventId = `evt_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const eventRecord = {
    eventId,
    orderId: cleanId,
    event,
    previousStatus,
    newStatus,
    actorId,
    actorName,
    actorRole,
    actorPhone,
    timestamp: new Date().toISOString(),
    source,
    metadata,
  };

  if (db && cleanId) {
    try {
      const cleanEventRecord = sanitizeFirestorePayload(eventRecord);
      const eventDocRef = doc(db, 'orders', cleanId, 'events', eventId);
      await setDoc(eventDocRef, cleanEventRecord);

      // Dual-write to taxiRides subcollection if mobility ride
      try {
        const taxiEventRef = doc(db, 'taxiRides', cleanId, 'events', eventId);
        await setDoc(taxiEventRef, cleanEventRecord);
      } catch (e) {}
    } catch (e) {
      if (e?.code !== 'permission-denied' && !e?.message?.includes('permission')) {
        console.warn('[NammaMayur Event Logger notice]:', e?.message);
      }
    }
  }

  return eventRecord;
};

/**
 * Real-time Listener for Immutable Order Audit Events
 */
export const listenToOrderEvents = (orderId, callback) => {
  if (!orderId || !db) {
    callback([]);
    return () => {};
  }
  try {
    const cleanId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : orderId;
    const colRef = collection(db, 'orders', cleanId, 'events');
    return onSnapshot(colRef, (snap) => {
      const events = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      events.sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
      callback(events);
    }, (err) => {
      console.warn('[listenToOrderEvents error]:', err?.message);
      callback([]);
    });
  } catch (e) {
    callback([]);
    return () => {};
  }
};

/**
 * Authoritative Service Origin Resolver with Backward Compatibility
 * Priority:
 * 1. Clean explicit serviceType field
 * 2. Merchant ID prefix / Merchant category / businessType
 * 3. Order source characteristics (rides, grocery lists, shop items)
 * 4. Fallback legacy
 */
export function resolveOrderServiceType(order) {
  if (!order) return SERVICE_TYPE.FOOD_ORDER;

  // 1. Explicit clean serviceType matching known enum
  const rawService = (order.serviceType || '').toUpperCase();
  if (rawService === SERVICE_TYPE.MEAT_AND_EGGS || rawService === 'MEAT_AND_EGGS' || rawService === 'MEAT_EGGS' || rawService === 'MEAT') {
    return SERVICE_TYPE.MEAT_AND_EGGS;
  }
  if (rawService === SERVICE_TYPE.PICKUP_DROP || rawService === 'PICKUP_DROP' || rawService === 'PARCEL_DELIVERY' || rawService === 'PARCEL' || rawService === 'COURIER') {
    return SERVICE_TYPE.PICKUP_DROP;
  }
  if (rawService === SERVICE_TYPE.SHOP_ORDER || rawService === 'SHOP' || rawService === 'SHOPS' || rawService === 'STORE_ORDER' || rawService === 'LOCAL_SHOP') {
    return SERVICE_TYPE.SHOP_ORDER;
  }
  if (rawService === SERVICE_TYPE.GROCERY_REQUEST || rawService === 'GROCERY' || rawService === 'GROCERY_ORDER' || rawService === 'PERSONAL_SHOPPER' || rawService === 'CUSTOM_SHOPPING') {
    return SERVICE_TYPE.GROCERY_REQUEST;
  }
  if (rawService === SERVICE_TYPE.RIDE_BOOKING || rawService === 'RIDE' || rawService === 'TAXI' || rawService === 'TAXI_RIDES' || rawService === 'CAB' || rawService === 'AUTO_RIDE') {
    return SERVICE_TYPE.RIDE_BOOKING;
  }

  // 2. Existing Merchant Relationship / ID prefix (Source of Truth for Local Shops, Grocery, and Meat Vendors)
  const mId = order.merchantId || order.restaurantId || order.shopId || '';
  if (typeof mId === 'string' && (mId.startsWith('mch_meat_') || mId.startsWith('meat_'))) {
    return SERVICE_TYPE.MEAT_AND_EGGS;
  }
  if (order.businessType === 'MEAT_AND_EGGS' || order.merchantCategory === 'Meat & Eggs') {
    return SERVICE_TYPE.MEAT_AND_EGGS;
  }
  if (typeof mId === 'string' && (mId.startsWith('mch_groc_') || mId.startsWith('groc_'))) {
    return SERVICE_TYPE.GROCERY_REQUEST;
  }
  if (order.businessType === 'GROCERY' || (order.merchantCategory && order.merchantCategory.toLowerCase().includes('grocery')) || (order.merchantCategory && order.merchantCategory.toLowerCase().includes('supermarket'))) {
    return SERVICE_TYPE.GROCERY_REQUEST;
  }
  if (typeof mId === 'string' && (mId.startsWith('mch_shop_') || mId.startsWith('shop_'))) {
    return SERVICE_TYPE.SHOP_ORDER;
  }
  if (order.businessType === 'SHOP' || order.shopCategory) {
    return SERVICE_TYPE.SHOP_ORDER;
  }

  // 3. Order Metadata & Payload characteristics
  if (order.isParcel || order.parcelDetails || (typeof order.orderId === 'string' && order.orderId.startsWith('#PARCEL')) || (typeof order.id === 'string' && order.id.startsWith('#PARCEL'))) {
    return SERVICE_TYPE.PICKUP_DROP;
  }
  if (order.pickupAddress && order.dropAddress && !order.isParcel && !order.items && !order.itemsList && !order.restaurantName && !order.merchantName) {
    return SERVICE_TYPE.RIDE_BOOKING;
  }
  if (order.itemsList && Array.isArray(order.itemsList)) {
    return SERVICE_TYPE.GROCERY_REQUEST;
  }
  if (Array.isArray(order.orderedItems) && order.orderedItems.some(i => i?.id?.startsWith('mch_shop_'))) {
    return SERVICE_TYPE.SHOP_ORDER;
  }
  if (Array.isArray(order.orderedItems) && order.orderedItems.some(i => i?.id?.startsWith('mch_meat_'))) {
    return SERVICE_TYPE.MEAT_AND_EGGS;
  }
  if (Array.isArray(order.orderedItems) && order.orderedItems.some(i => i?.id?.startsWith('mch_groc_'))) {
    return SERVICE_TYPE.GROCERY_REQUEST;
  }

  // 4. If explicit FOOD_ORDER was set, but merchant was a shop/meat/grocery vendor, override:
  if (typeof mId === 'string' && mId.startsWith('mch_shop_')) {
    return SERVICE_TYPE.SHOP_ORDER;
  }
  if (typeof mId === 'string' && mId.startsWith('mch_meat_')) {
    return SERVICE_TYPE.MEAT_AND_EGGS;
  }
  if (typeof mId === 'string' && mId.startsWith('mch_groc_')) {
    return SERVICE_TYPE.GROCERY_REQUEST;
  }

  if (rawService === SERVICE_TYPE.FOOD_ORDER || rawService === 'FOOD' || rawService === 'FOOD_ORDER' || rawService === 'RESTAURANT') {
    return SERVICE_TYPE.FOOD_ORDER;
  }

  // 5. Default Fallback
  return SERVICE_TYPE.FOOD_ORDER;
}

/**
 * Universal Pending Review Detector for Admin Hub & Dashboard
 * Identifies unreviewed customer requests across ALL 6 services + Payment Verification
 */
export function isOrderPendingAdminReview(order) {
  if (!order) return false;

  // 1. Terminal / cancelled / rejected orders are NEVER pending review!
  if (isTerminalOrder(order)) return false;
  if (order.paymentStatus === 'rejected') return false;

  const s = (order.status || '').toLowerCase().trim();

  // 2. Active orders that have already been reviewed, quoted, confirmed, or assigned are NOT pending review
  if (
    s === 'confirmed' ||
    s === 'quote_ready' ||
    s === 'admin_accepted' ||
    s === 'preparing' ||
    s === 'ready' ||
    s === 'ready_for_pickup' ||
    s === 'assigned' ||
    s === 'rider_assigned' ||
    s === 'rider_accepted' ||
    s === 'driver_assigned' ||
    s === 'driver_accepted' ||
    s === 'driver_arriving' ||
    s === 'driver_arrived' ||
    s === 'arrived' ||
    s === 'picked_up' ||
    s === 'out_for_delivery' ||
    s === 'on_the_way' ||
    s === 'ride_started' ||
    s === 'in_progress' ||
    s === 'delivered' ||
    s === 'completed' ||
    s === 'ride_completed'
  ) {
    return false;
  }

  // 3. Explicit pending review / creation statuses
  const isPendingStatus = (
    s === ORDER_STATUS.PENDING_ADMIN_REVIEW || // 'pending_admin_review'
    s === 'placed' ||
    s === 'order_placed' ||
    s === 'requested' ||
    s === 'pending_driver_assignment' ||
    s === 'pending' ||
    s === 'created' ||
    s === 'new' ||
    s === 'awaiting_verification' ||
    s === 'pending_verification' ||
    s === 'verification_pending' ||
    s === 'payment_pending'
  );

  if (isPendingStatus) return true;

  // 4. Manual UPI Payment Proof submitted / awaiting verification
  if (order.paymentStatus === 'pending_verification' || order.paymentProofStatus === 'submitted') {
    return true;
  }
  if ((order.paymentMethod === 'MANUAL_UPI' || (order.paymentMethod || '').includes('UPI')) &&
      order.paymentStatus !== 'verified' &&
      order.paymentStatus !== 'rejected' &&
      order.paymentProofUrl) {
    return true;
  }

  return false;
}

/**
 * Canonical Status Normalizer for Unified Multi-Service Dashboard
 */
export function getUnifiedDisplayStatus(order) {
  if (!order) return 'New Review';

  if (isOrderCancelled(order)) {
    return 'Cancelled/Rejected';
  }

  const rawStatus = (order.status || '').toLowerCase().trim();
  const hasRiderOrDriver = !!(order.riderId || order.driverId);

  if (rawStatus === 'delivered' || rawStatus === 'ride_completed' || rawStatus === 'completed' || rawStatus === ORDER_STATUS.DELIVERED) {
    return 'Delivered';
  }

  if (
    rawStatus === 'cancelled' ||
    rawStatus === 'rejected' ||
    rawStatus === ORDER_STATUS.CANCELLED ||
    rawStatus === ORDER_STATUS.REJECTED ||
    order.cancellationReason === 'payment_rejected' ||
    order.cancelReason === 'payment_rejected'
  ) {
    return 'Cancelled/Rejected';
  }
  if (
    rawStatus === 'picked_up' ||
    rawStatus === 'out_for_delivery' ||
    rawStatus === 'on_the_way' ||
    rawStatus === 'driver_arriving' ||
    rawStatus === 'arrived' ||
    rawStatus === 'ride_started' ||
    rawStatus === 'in_progress'
  ) {
    return 'Out for Delivery';
  }
  if (
    rawStatus === 'rider_assigned' ||
    rawStatus === 'driver_assigned' ||
    rawStatus === 'rider_accepted' ||
    rawStatus === 'driver_accepted' ||
    hasRiderOrDriver
  ) {
    return 'Assigned';
  }
  if (rawStatus === 'ready_for_pickup' || rawStatus === 'confirmed' || rawStatus === GROCERY_STATUS.CONFIRMED) {
    return 'Ready for Pickup';
  }
  if (rawStatus === 'admin_accepted' || rawStatus === 'preparing' || rawStatus === 'quote_ready') {
    return 'Preparing';
  }
  return 'New Review';
}

export function isOrderActiveForRider(order, driverRole = 'BOTH') {
  if (!order) return false;
  const s = (order.status || '').toLowerCase();
  const isActive = (
    s === 'rider_assigned' ||
    s === 'driver_assigned' ||
    s === 'rider_accepted' ||
    s === 'driver_accepted' ||
    s === 'driver_arriving' ||
    s === 'arrived' ||
    s === 'ride_started' ||
    s === 'in_progress' ||
    s === ORDER_STATUS.PICKED_UP ||
    s === ORDER_STATUS.OUT_FOR_DELIVERY ||
    s === 'on_the_way'
  );
  if (!isActive) return false;

  const isRide = resolveOrderServiceType(order) === SERVICE_TYPE.RIDE_BOOKING;
  if (driverRole === 'FOOD' && isRide) return false;
  if (driverRole === 'TAXI' && !isRide) return false;
  return true;
}

/**
 * 1. Create Food or Shop Order
 */
export const createOrder = async (orderData) => {
  const resolvedService = orderData.serviceType || resolveOrderServiceType(orderData);
  let prefix = '#FOOD';
  if (resolvedService === SERVICE_TYPE.SHOP_ORDER) prefix = '#SHOP';
  else if (resolvedService === SERVICE_TYPE.MEAT_AND_EGGS) prefix = '#MEAT';
  else if (resolvedService === SERVICE_TYPE.PICKUP_DROP) prefix = '#PARCEL';
  else if (resolvedService === SERVICE_TYPE.GROCERY_REQUEST) prefix = '#GROC';
  else if (resolvedService === SERVICE_TYPE.RIDE_BOOKING) prefix = '#TAXI';
  const generatedId = orderData.orderId || (prefix + Date.now().toString().slice(-6));
  const now = new Date().toISOString();

  // 1. Authoritative Backend Validation: Store / Merchant Operating State
  const merchantId = orderData.restaurantId || orderData.merchantId;
  if (merchantId && db) {
    try {
      let mDoc = await getDoc(doc(db, 'merchants', merchantId));
      if (!mDoc.exists()) {
        mDoc = await getDoc(doc(db, 'restaurants', merchantId));
      }
      if (mDoc.exists()) {
        const mData = { id: mDoc.id, ...mDoc.data() };
        if (resolvedService === SERVICE_TYPE.FOOD_ORDER || mData.businessType === 'RESTAURANT') {
          const openCheck = isRestaurantCurrentlyOpen(mData);
          if (!openCheck.isOpen) {
            throw new Error(
              openCheck.statusText === 'Disabled'
                ? `Cannot place order: ${mData.name || 'This restaurant'} is currently unavailable.`
                : `Cannot place order: ${mData.name || 'This restaurant'} is currently closed. (Normal hours: ${mData.openingTime || '12:00'} - ${mData.closingTime || '22:00'})`
            );
          }
        } else {
          if (!isMerchantOpen(mData)) {
            const isGrocery = (mData.category || '').toLowerCase().includes('grocery') || (mData.category || '').toLowerCase().includes('supermarket') || mData.businessType === 'GROCERY';
            const typeName = isGrocery ? 'store' : 'shop';
            throw new Error(
              `Cannot place order: ${mData.name || 'This ' + typeName} is currently closed. Please try again when it is open.`
            );
          }
        }
      }
    } catch (valErr) {
      if (valErr.message && valErr.message.startsWith('Cannot place order:')) {
        throw valErr;
      }
    }
  }

  // 2. Authoritative Backend Validation: Every Product Exists, Matches Merchant, Is Active, and Is In Stock
  const rawItemsToValidate = Array.isArray(orderData.orderedItems) && orderData.orderedItems.length > 0
    ? orderData.orderedItems
    : (Array.isArray(orderData.items) && orderData.items.length > 0 ? orderData.items : (Array.isArray(orderData.products) ? orderData.products : []));

  if (rawItemsToValidate.length > 0 && db) {
    try {
      for (const itm of rawItemsToValidate) {
        if (typeof itm === 'object' && itm !== null) {
          const prodId = itm.id || itm.productId;
          if (prodId) {
            const pDoc = await getDoc(doc(db, 'products', prodId));
            if (pDoc.exists()) {
              const pData = { id: pDoc.id, ...pDoc.data() };
              
              // Check merchant association if merchantId specified
              if (merchantId && pData.merchantId && pData.merchantId !== merchantId) {
                throw new Error(`Cannot place order: "${pData.name || itm.name}" does not belong to the selected store.`);
              }

              // Check active / disabled status
              if (isItemDisabled(pData)) {
                throw new Error(`Cannot place order: "${pData.name || itm.name || 'Product'}" is currently unavailable or disabled.`);
              }

              // Check out-of-stock status
              if (isProductOutOfStock(pData)) {
                throw new Error(`Cannot place order: "${pData.name || itm.name || 'Product'}" is currently out of stock.`);
              }

              // Check inventory quantity if stock is tracked
              const requestedQty = parseInt(itm.quantity || 1, 10);
              if (pData.stock !== undefined && pData.stock !== null && parseInt(pData.stock, 10) < requestedQty) {
                throw new Error(`Cannot place order: Insufficient stock for "${pData.name || itm.name}". Available: ${pData.stock}, Requested: ${requestedQty}.`);
              }
            }
          }
        }
      }
    } catch (prodValErr) {
      if (prodValErr.message && prodValErr.message.startsWith('Cannot place order:')) {
        throw prodValErr;
      }
    }
  }

  // 3. Authoritative Backend Validation: Service-Wise Payment Method Allowed
  const { validateServicePaymentMethod } = require('./paymentSettingsService');
  await validateServicePaymentMethod({
    serviceType: resolvedService,
    paymentMethod: orderData.paymentMethod || 'COD',
  });

  const addressSnapshot = createDeliveryAddressSnapshot(
    orderData.deliveryAddressSnapshot || orderData.deliveryAddress || orderData.address || orderData.selectedAddress,
    {
      latitude: orderData.latitude ?? orderData.lat ?? orderData.deliveryCoords?.latitude ?? orderData.deliveryCoords?.lat ?? orderData.dropCoords?.latitude ?? orderData.customerLat,
      longitude: orderData.longitude ?? orderData.lng ?? orderData.deliveryCoords?.longitude ?? orderData.deliveryCoords?.lng ?? orderData.dropCoords?.longitude ?? orderData.customerLng,
      houseNumber: orderData.houseNumber || orderData.doorNumber,
      street: orderData.street || orderData.streetAddress,
      area: orderData.area,
      landmark: orderData.landmark,
      town: orderData.town || orderData.city,
      city: orderData.city || orderData.town,
      district: orderData.district,
      state: orderData.state,
      postalCode: orderData.postalCode || orderData.pincode,
    }
  );

  const rawLat = addressSnapshot.latitude;
  const rawLng = addressSnapshot.longitude;
  const hasCoords = typeof rawLat === 'number' && typeof rawLng === 'number' && !isNaN(rawLat) && !isNaN(rawLng) && (rawLat !== 0 || rawLng !== 0);

  const newOrder = {
    id: generatedId,
    orderId: generatedId,
    serviceType: resolvedService,
    customerId: orderData.customerId || 'cust_guest',
    customerName: orderData.customerName || 'Customer',
    customerPhone: orderData.customerPhone || '+91 9876543210',
    restaurantId: orderData.restaurantId || orderData.merchantId || '',
    restaurantName: orderData.restaurantName || orderData.merchantName || 'Merchant Store',
    merchantId: orderData.merchantId || orderData.restaurantId || '',
    merchantName: orderData.merchantName || orderData.restaurantName || 'Merchant Store',
    items: orderData.items || [],
    totalAmount: parseFloat(orderData.totalAmount || orderData.grandTotal || 0),
    deliveryAddress: addressSnapshot.formattedAddress || 'Customer Address, Banhatti',
    deliveryAddressSnapshot: addressSnapshot,
    deliveryLocation: hasCoords ? { latitude: rawLat, longitude: rawLng } : null,
    deliveryCoords: hasCoords ? { latitude: rawLat, longitude: rawLng } : null,
    dropCoords: hasCoords ? { latitude: rawLat, longitude: rawLng } : null,
    customerLat: hasCoords ? rawLat : null,
    customerLng: hasCoords ? rawLng : null,
    dropLat: hasCoords ? rawLat : null,
    dropLng: hasCoords ? rawLng : null,
    paymentMethod: orderData.paymentMethod || 'COD',
    paymentStatus: orderData.paymentStatus || 'pending',
    status: ORDER_STATUS.PENDING_ADMIN_REVIEW,
    createdAt: now,
    updatedAt: now,
    timeline: { pending_admin_review: now },
    riderId: null,
    riderName: null,
    driverId: null,
    driverName: null,
    cancelReason: null,
    auditTrail: [],
    ...orderData,
    serviceType: resolvedService,
  };

  // Authoritative server-side calculation and immutable billing snapshot
  const activeBillingConfig = getActiveBillingConfig(resolvedService);
  let calcResult = null;
  if (resolvedService === SERVICE_TYPE.SHOP_ORDER) {
    calcResult = calculateShopBill({
      items: orderData.orderedItems || orderData.itemsList || orderData.items || [],
      coupon: orderData.appliedCoupon || (orderData.couponCode ? { code: orderData.couponCode, discount: orderData.discount } : null),
      config: activeBillingConfig,
    });
  } else if (resolvedService === SERVICE_TYPE.MEAT_AND_EGGS) {
    const isSpecialPackaging = orderData.specialPackaging !== undefined
      ? (orderData.specialPackaging !== false)
      : (orderData.packagingFee > 0 || orderData.billingSnapshot?.packagingFee > 0);
    calcResult = calculateMeatBill({
      items: orderData.orderedItems || orderData.itemsList || orderData.items || [],
      coupon: orderData.appliedCoupon || (orderData.couponCode ? { code: orderData.couponCode, discount: orderData.discount } : null),
      config: activeBillingConfig,
      specialPackaging: isSpecialPackaging,
    });
  } else if (resolvedService === SERVICE_TYPE.GROCERY_REQUEST) {
    calcResult = calculateGroceryBill({
      itemPrice: orderData.itemPrice || orderData.itemTotal || orderData.estimatedTotal || 0,
      serviceFee: orderData.serviceFee,
      deliveryFee: orderData.deliveryFee || orderData.deliveryCharge,
      discount: orderData.discount || 0,
      config: activeBillingConfig,
    });
  } else if (resolvedService === SERVICE_TYPE.FOOD_ORDER) {
    calcResult = calculateFoodBill({
      items: orderData.orderedItems || orderData.itemsList || orderData.items || [],
      distanceKm: orderData.distanceKm || 0,
      coupon: orderData.appliedCoupon || (orderData.couponCode ? { code: orderData.couponCode, discount: orderData.discount } : null),
      config: activeBillingConfig,
    });
  }

  // Generate immutable snapshot
  const immutableSnapshot = createOrderBillingSnapshot(
    resolvedService,
    calcResult || {
      ...orderData,
      totalAmount: parseFloat(orderData.totalAmount || orderData.grandTotal || 0),
      itemTotal: parseFloat(orderData.itemTotal || 0),
      deliveryCharge: parseFloat(orderData.deliveryCharge || 0),
      taxes: parseFloat(orderData.taxes || 0),
      discount: parseFloat(orderData.discount || 0),
    },
    activeBillingConfig
  );

  newOrder.billing = immutableSnapshot;
  newOrder.billingSnapshot = immutableSnapshot;
  newOrder.totalAmount = immutableSnapshot.grandTotal || newOrder.totalAmount || 0;
  newOrder.amount = immutableSnapshot.grandTotal || newOrder.amount || 0;
  newOrder.itemTotal = immutableSnapshot.itemTotal || newOrder.itemTotal || 0;
  newOrder.deliveryCharge = immutableSnapshot.deliveryCharge || 0;
  newOrder.platformFee = immutableSnapshot.platformFee || 0;
  newOrder.taxes = immutableSnapshot.taxes || 0;
  newOrder.discount = immutableSnapshot.discount || 0;

  // 3. Defensive Guard for Payment Proof: Upload data URL to Firebase Storage before writing to Firestore
  if (newOrder.paymentProofUrl && typeof newOrder.paymentProofUrl === 'string') {
    const isDataUrl = newOrder.paymentProofUrl.startsWith('data:image/') || newOrder.paymentProofUrl.startsWith('data:application/') || (newOrder.paymentProofUrl.length > 500 && !newOrder.paymentProofUrl.startsWith('http'));
    if (isDataUrl) {
      try {
        const { uploadPaymentProofToStorage } = require('./paymentSettingsService');
        const uploadRes = await uploadPaymentProofToStorage({
          imageSource: newOrder.paymentProofUrl,
          userId: newOrder.customerId || 'customer',
          orderId: generatedId,
        });
        newOrder.paymentProofUrl = uploadRes.downloadUrl;
        newOrder.paymentProofStoragePath = uploadRes.storagePath;
      } catch (storageErr) {
        console.error('[createOrder] Payment proof storage upload failed:', storageErr?.message);
        throw new Error(`Failed to upload payment screenshot to Firebase Storage: ${storageErr?.message || 'Storage upload error'}`);
      }
    }
  }

  addAuditLog(newOrder, 'ORDER_CREATED', orderData.customerId || 'customer', 'Customer placed order');

  localOrdersStore.unshift(newOrder);

  const sanitizedOrder = sanitizeFirestoreDocument(newOrder);
  if (db) {
    try {
      await setDoc(doc(db, 'orders', generatedId), sanitizedOrder);
    } catch (err) {
      console.error('[NammaMayur Firebase] createOrder write failed:', err);
      throw new Error(`Failed to place order: ${err?.message || 'Database write error'}`);
    }
  }

  // Record Immutable Lifecycle Event
  recordOrderEvent(generatedId, {
    event: 'ORDER_CREATED',
    newStatus: ORDER_STATUS.PENDING_ADMIN_REVIEW,
    actorId: orderData.customerId || 'customer',
    actorName: orderData.customerName || 'Customer',
    actorRole: 'CUSTOMER',
    actorPhone: orderData.customerPhone || null,
    source: 'CUSTOMER_APP',
    metadata: { serviceType: resolvedService, totalAmount: newOrder.totalAmount },
  }).catch(() => {});

  notifyAdminNewOrder(newOrder).catch(() => {});

  // Dispatch Customer Notifications (Order Placed & OTP Generated)
  try {
    syncOrderEventToCustomerNotification(newOrder, NOTIFICATION_TYPES.ORDER_PLACED).catch(() => {});
    if (newOrder.deliveryOtp || newOrder.otp?.code) {
      createOtpNotification({
        customerId: newOrder.customerId,
        orderId: generatedId,
        serviceType: resolvedService,
        otpCode: newOrder.deliveryOtp || newOrder.otp?.code,
        merchantName: newOrder.restaurantName || newOrder.merchantName,
      }).catch(() => {});
    }
  } catch (e) {}

  return newOrder.id;
};

/**
 * 2. Generic Order Status Updater with Audit Trail & Timestamped Event Subcollection
 */
export const updateOrderStatus = async (orderId, status, riderId = null, riderName = null, cancelReason = null, note = '') => {
  const now = new Date().toISOString();
  let existing = null;
  const cleanId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : String(orderId || '');
  const canonicalId = getCanonicalOrderId(cleanId);
  const strippedId = typeof cleanId === 'string' ? cleanId.replace(/^#/, '') : cleanId;
  let targetOrderId = cleanId;

  if (db) {
    try {
      let snap = await getDoc(doc(db, 'orders', cleanId));
      if (snap.exists()) {
        existing = { id: snap.id, ...snap.data() };
        targetOrderId = snap.id;
      } else if (canonicalId && canonicalId !== cleanId) {
        snap = await getDoc(doc(db, 'orders', canonicalId));
        if (snap.exists()) {
          existing = { id: snap.id, ...snap.data() };
          targetOrderId = snap.id;
        }
      } else if (strippedId && strippedId !== cleanId) {
        snap = await getDoc(doc(db, 'orders', strippedId));
        if (snap.exists()) {
          existing = { id: snap.id, ...snap.data() };
          targetOrderId = snap.id;
        }
      }
    } catch (e) {}
  }

  if (!existing) {
    existing = localOrdersStore.find(o => o.id === orderId || o.orderId === orderId || o.id === canonicalId || o.orderId === canonicalId || o.id === strippedId || o.orderId === strippedId) || {
      id: orderId,
      orderId: orderId,
      status,
      createdAt: now,
      updatedAt: now,
      timeline: {},
      auditTrail: [],
    };
  }

  // Data-layer safety gate: Terminal orders cannot advance, and Manual UPI orders MUST be payment verified before transitioning to active statuses
  const advancementStatuses = [
    ORDER_STATUS.ADMIN_ACCEPTED,
    ORDER_STATUS.PREPARING,
    ORDER_STATUS.READY_FOR_PICKUP,
    ORDER_STATUS.RIDER_ASSIGNED,
    ORDER_STATUS.OUT_FOR_DELIVERY,
    ORDER_STATUS.DELIVERED,
    'confirmed',
    'admin_accepted',
    'preparing',
    'ready_for_pickup',
    'rider_assigned',
    'out_for_delivery',
    'delivered'
  ];

  if (existing && advancementStatuses.includes(status)) {
    if (isTerminalOrder(existing)) {
      throw new Error(`Cannot advance order to '${status}': Order is cancelled or in a terminal state.`);
    }
    if (!isPaymentVerifiedForOrder(existing)) {
      throw new Error(`Cannot advance order to '${status}': Manual UPI payment verification is pending or rejected.`);
    }
  }

  const previousStatus = existing.status || 'placed';
  existing.status = status;
  existing.updatedAt = now;
  if (!existing.timeline) existing.timeline = {};
  existing.timeline[status] = now;
  if (riderId) { existing.riderId = riderId; existing.driverId = riderId; }
  if (riderName) { existing.riderName = riderName; existing.driverName = riderName; }
  if (cancelReason) existing.cancelReason = cancelReason;

  addAuditLog(existing, `STATUS_CHANGED_TO_${status.toUpperCase()}`, riderId || 'admin_system', note || cancelReason || '');

  // If order delivered, increment rider deliveries counter
  if (status === ORDER_STATUS.DELIVERED && (existing.riderId || riderId)) {
    completeDelivery(existing.riderId || riderId, orderId).catch(() => {});
  }

  const updates = {
    status,
    updatedAt: now,
    [`timeline.${status}`]: now,
    auditTrail: existing.auditTrail || [],
  };
  if (status === 'picked_up') updates.pickedUpAt = now;
  if (status === 'out_for_delivery' || status === 'on_the_way') updates.outForDeliveryAt = now;
  if (status === 'delivered') {
    updates.deliveredAt = now;
    updates.completedAt = now;
    if (existing?.paymentMethod === 'COD' || existing?.cashCollected) {
      updates.cashCollected = true;
      updates.cashCollectedAt = now;
      updates.paymentStatus = 'paid';
    }
  }

  // Qualifying Referral Reward Processing on Terminal Delivery/Completion
  if (['delivered', 'completed', 'ride_completed'].includes(status) || status === ORDER_STATUS.DELIVERED) {
    try {
      const { processQualifyingOrderReward } = require('./referralService');
      processQualifyingOrderReward({
        id: orderId,
        orderId,
        customerId: existing?.customerId || existing?.userId,
        customerPhone: existing?.customerPhone || existing?.phone,
        status,
        ...existing,
      }).catch((e) => console.warn('[orderService:updateOrderStatus] Referral reward notice:', e?.message));
    } catch (e) {}
  }

  // Active Telemetry Channel Cleanup on Terminal States
  if (['delivered', 'ride_completed', 'completed', 'cancelled', 'rejected'].includes(status)) {
    try {
      const { cleanupActiveOrderLocationChannel, cleanupActiveRideLocationChannel } = require('./riderService');
      cleanupActiveOrderLocationChannel(orderId);
      cleanupActiveRideLocationChannel(orderId);
    } catch (e) {}
  }

  if (status === ORDER_STATUS.RIDER_ASSIGNED) {
    updates.assignedAt = now;
    if (riderId) { updates.riderId = riderId; updates.driverId = riderId; }
    if (riderName) { updates.riderName = riderName; updates.driverName = riderName; }
  }
  if (cancelReason) updates.cancelReason = cancelReason;

  if (db) {
    try {
      await setDoc(doc(db, 'orders', targetOrderId), updates, { merge: true });
    } catch (err) {
      console.warn('[NammaMayur Firebase] updateOrderStatus orders write notice:', err?.message);
    }

    // Dual-sync to taxiRides collection if this order is a mobility ride
    const isRide = existing?.serviceType === 'RIDE_BOOKING' || (!!existing?.pickupAddress && !!existing?.dropAddress) || cleanId.includes('RIDE') || cleanId.includes('TAXI');
    if (isRide) {
      try {
        let rideTargetId = cleanId;
        let snap = await getDoc(doc(db, 'taxiRides', cleanId));
        if (snap.exists()) rideTargetId = snap.id;
        else if (canonicalId && canonicalId !== cleanId) {
          snap = await getDoc(doc(db, 'taxiRides', canonicalId));
          if (snap.exists()) rideTargetId = snap.id;
        }
        await setDoc(doc(db, 'taxiRides', rideTargetId), updates, { merge: true });
      } catch (e) {}
    }

    // Dual-sync to groceryRequests collection if this order is a grocery request
    const isGrocery = existing?.serviceType === 'GROCERY_REQUEST' || cleanId.includes('GROC') || Boolean(existing?.itemsList);
    if (isGrocery) {
      try {
        let grocTargetId = cleanId;
        let snap = await getDoc(doc(db, 'groceryRequests', cleanId));
        if (snap.exists()) grocTargetId = snap.id;
        else if (canonicalId && canonicalId !== cleanId) {
          snap = await getDoc(doc(db, 'groceryRequests', canonicalId));
          if (snap.exists()) grocTargetId = snap.id;
        } else if (strippedId && strippedId !== cleanId) {
          snap = await getDoc(doc(db, 'groceryRequests', strippedId));
          if (snap.exists()) grocTargetId = snap.id;
        }
        await setDoc(doc(db, 'groceryRequests', grocTargetId), updates, { merge: true });
      } catch (e) {}
    }
  }

  // Update in-memory store
  const idx = localOrdersStore.findIndex(o => o.id === orderId || o.orderId === orderId);
  if (idx !== -1) {
    localOrdersStore[idx] = { ...localOrdersStore[idx], ...updates };
  }

  // Record Immutable Lifecycle Event
  const actorRole = riderId ? 'RIDER' : 'ADMIN';
  recordOrderEvent(orderId, {
    event: `STATUS_${status.toUpperCase()}`,
    previousStatus,
    newStatus: status,
    actorId: riderId || 'admin_system',
    actorName: riderName || 'Admin Operations',
    actorRole,
    source: riderId ? 'RIDER_APP' : 'ADMIN_APP',
    metadata: { note: note || cancelReason || '' },
  }).catch(() => {});

  // Sync to Customer Notification Center
  try {
    const fullOrder = { ...(existing || {}), ...updates, id: orderId, orderId };
    syncOrderEventToCustomerNotification(fullOrder, status, {
      riderName: riderName || updates.riderName,
      riderId: riderId || updates.riderId,
      cancelReason,
      cancelledBy: actorRole === 'ADMIN' ? 'ADMIN' : 'RIDER',
      note,
    }).catch(() => {});
  } catch (e) {}
};

/**
 * 3. Central Authoritative OTP Engine (Canonical Single Source of Truth)
 */
const TRIVIAL_OTPS = new Set(['1234', '1111', '0000', '2222', '3333', '4444', '5555', '6666', '7777', '8888', '9999', '4321', '0123']);

export function generateSecureRandom4DigitOtp() {
  let otp = '';
  while (!otp || TRIVIAL_OTPS.has(otp) || otp.length !== 4) {
    const num = Math.floor(1000 + Math.random() * 9000);
    otp = String(num);
  }
  return otp;
}

/**
 * Generates or retrieves an active 4-digit handover OTP for an order
 * Canonical data structure: orders/{orderId}.otp
 */
export const generateDeliveryOtp = async (orderId, type = 'HANDOVER_DELIVERY') => {
  if (!orderId) throw new Error('Order ID is required to generate OTP');
  const now = new Date();

  let existing = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'orders', orderId));
      if (snap.exists()) existing = snap.data();
    } catch (e) {}
  }

  // If valid active OTP already present, return it
  const currentOtp = existing?.otp?.code || existing?.deliveryOtp;
  const isVerified = existing?.otp?.status === 'VERIFIED' || existing?.otpVerified === true;
  const isLocked = existing?.otp?.status === 'LOCKED' || existing?.otpLocked === true;
  const expiresAtDate = existing?.otp?.expiresAt ? new Date(existing.otp.expiresAt) : existing?.otpExpiresAt ? new Date(existing.otpExpiresAt) : null;
  const isExpired = expiresAtDate && expiresAtDate <= now;

  if (currentOtp && !isVerified && !isLocked && !isExpired) {
    return {
      deliveryOtp: currentOtp,
      otp: existing?.otp || {
        status: 'ACTIVE',
        verificationType: type === 'PASSENGER_PICKUP' ? 'TAXI_PASSENGER' : 'DELIVERY',
        code: currentOtp,
        expiresAt: expiresAtDate?.toISOString() || new Date(now.getTime() + 3 * 3600 * 1000).toISOString(),
        attempts: existing?.otpAttempts || 0,
        maxAttempts: 5,
      },
      otpAttempts: existing?.otpAttempts || 0,
      otpVerified: false,
      otpLocked: false,
      otpExpiresAt: expiresAtDate?.toISOString() || new Date(now.getTime() + 3 * 3600 * 1000).toISOString(),
      otpVerificationType: type,
    };
  }

  const newOtp = generateSecureRandom4DigitOtp();
  const expiresAt = new Date(now.getTime() + 3 * 3600 * 1000).toISOString(); // 3 hours validity
  const verificationType = type === 'PASSENGER_PICKUP' ? 'TAXI_PASSENGER' : 'DELIVERY';

  const canonicalOtpObj = {
    status: 'ACTIVE',
    verificationType,
    code: newOtp,
    otpHash: newOtp,
    expiresAt,
    attempts: 0,
    maxAttempts: 5,
    verifiedAt: null,
    verifiedBy: null,
    verifiedByRole: null,
  };

  const otpData = {
    otp: canonicalOtpObj,
    deliveryOtp: newOtp,
    otpAttempts: 0,
    otpVerified: false,
    otpLocked: false,
    otpExpiresAt: expiresAt,
    otpVerificationType: type,
    otpGeneratedAt: now.toISOString(),
    updatedAt: now.toISOString(),
  };

  if (db) {
    try {
      const orderRef = doc(db, 'orders', orderId);
      await updateDoc(orderRef, otpData);

      const isRide = existing?.serviceType === SERVICE_TYPE.RIDE_BOOKING || (existing?.pickupAddress && existing?.dropAddress);
      if (isRide) {
        try {
          const taxiRideRef = doc(db, 'taxiRides', orderId);
          await updateDoc(taxiRideRef, otpData);
        } catch (e) {}
      }
    } catch (e) {
      console.warn('[NammaMayur Firebase] generateDeliveryOtp write notice:', e?.message);
    }
  }

  // Record Immutable OTP Generated Event
  recordOrderEvent(orderId, {
    event: 'OTP_GENERATED',
    actorId: 'system_otp',
    actorName: 'NammaMayur Security Engine',
    actorRole: 'SYSTEM',
    source: 'SECURITY_ENGINE',
    metadata: { verificationType, expiresAt },
  }).catch(() => {});

  return otpData;
};

/**
 * Universal Authoritative OTP Verification Function
 * Verifies 4-digit code directly against Firestore canonical document
 */
export const verifyOrderOtp = async ({
  orderId,
  riderId = 'rider_main',
  riderRole = 'RIDER',
  riderName = 'Delivery Partner',
  enteredOtp,
  verificationType = null,
  expectedOtp = null,
}) => {
  if (!orderId) throw new Error('Order ID is required for verification');
  if (!enteredOtp) throw new Error('4-digit OTP is required');

  const cleanId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : orderId;
  const now = new Date();
  const nowIso = now.toISOString();

  let order = null;
  if (db && cleanId) {
    try {
      const snap = await getDoc(doc(db, 'orders', cleanId));
      if (snap.exists()) {
        order = { id: snap.id, ...snap.data() };
      } else {
        const taxiSnap = await getDoc(doc(db, 'taxiRides', cleanId));
        if (taxiSnap.exists()) {
          order = { id: taxiSnap.id, ...taxiSnap.data() };
        } else {
          const grocSnap = await getDoc(doc(db, 'groceryRequests', cleanId));
          if (grocSnap.exists()) {
            order = { id: grocSnap.id, ...grocSnap.data() };
          }
        }
      }
    } catch (e) {
      console.warn('[NammaMayur Firebase] verifyOrderOtp getDoc notice:', e?.message);
    }
  }

  if (!order) {
    order = localOrdersStore.find(o => o.id === cleanId || o.orderId === cleanId);
  }

  if (!order && !expectedOtp) {
    throw new Error(`Order ${cleanId} not found`);
  }

  const status = (order?.status || '').toLowerCase();
  if (status === 'cancelled' || status === 'rejected' || status === ORDER_STATUS.CANCELLED || status === ORDER_STATUS.REJECTED) {
    throw new Error('Order has been cancelled. Verification is permanently invalid.');
  }

  if (status === 'delivered' || status === 'ride_completed' || status === 'completed' || status === ORDER_STATUS.DELIVERED) {
    throw new Error('Order is already delivered/completed.');
  }

  if (order?.otp?.status === 'VERIFIED' || order?.otpVerified === true) {
    return {
      success: true,
      alreadyVerified: true,
      verifiedAt: order?.otp?.verifiedAt || order?.otpVerifiedAt || nowIso,
      verifiedBy: order?.otp?.verifiedBy || order?.otpVerifiedBy || riderId,
      verifiedByName: order?.otp?.verifiedByName || order?.otpVerifiedByName || riderName,
      verifiedByRole: order?.otp?.verifiedByRole || order?.otpVerifiedByRole || riderRole || 'RIDER',
    };
  }

  if (order?.otp?.status === 'LOCKED' || order?.otpLocked === true || (order?.otp?.attempts || order?.otpAttempts || 0) >= 5) {
    throw new Error('Too many incorrect attempts. Verification locked. Request a new OTP.');
  }

  const expiresAtDate = order?.otp?.expiresAt ? new Date(order.otp.expiresAt) : order?.otpExpiresAt ? new Date(order.otpExpiresAt) : null;
  if (expiresAtDate && expiresAtDate < now) {
    throw new Error('Verification code expired. Please request a new OTP.');
  }

  const cleanEntered = String(enteredOtp).trim();
  const cleanExpected = String(order?.otp?.code || order?.deliveryOtp || order?.passengerOtp || order?.handoverOtp || expectedOtp || '').trim();

  if (!cleanExpected) {
    throw new Error('No active OTP found for this order. Please request an OTP.');
  }

  // Record Immutable OTP Verify Attempt Event
  recordOrderEvent(cleanId, {
    event: 'OTP_VERIFY_ATTEMPT',
    actorId: riderId,
    actorName: riderName,
    actorRole: riderRole || 'RIDER',
    source: riderRole === 'DRIVER' ? 'DRIVER_APP' : 'RIDER_APP',
    metadata: { attempt: (order?.otp?.attempts || 0) + 1 },
  }).catch(() => {});

  // INCORRECT OTP ATTEMPT
  if (cleanEntered !== cleanExpected) {
    const newAttempts = (order?.otp?.attempts || order?.otpAttempts || 0) + 1;
    const isLocked = newAttempts >= 5;

    const updates = {
      'otp.attempts': newAttempts,
      'otp.status': isLocked ? 'LOCKED' : 'ACTIVE',
      otpAttempts: newAttempts,
      otpLocked: isLocked,
      updatedAt: nowIso,
    };

    if (db && cleanId) {
      try {
        await updateDoc(doc(db, 'orders', cleanId), updates);
        const isRide = order?.serviceType === SERVICE_TYPE.RIDE_BOOKING || (order?.pickupAddress && order?.dropAddress);
        if (isRide) {
          try {
            await updateDoc(doc(db, 'taxiRides', cleanId), updates);
          } catch (e) {}
        }
      } catch (e) {}
    }

    // Record Immutable OTP Failed / Locked Event
    recordOrderEvent(cleanId, {
      event: isLocked ? 'OTP_LOCKED' : 'OTP_FAILED',
      actorId: riderId,
      actorName: riderName,
      actorRole: riderRole || 'RIDER',
      source: riderRole === 'DRIVER' ? 'DRIVER_APP' : 'RIDER_APP',
      metadata: { attempt: newAttempts, maxAttempts: 5, isLocked },
      notes: isLocked
        ? `Verification locked after 5 failed attempts by ${riderName}.`
        : `Incorrect OTP attempt (${newAttempts}/5) by ${riderName}.`,
    }).catch(() => {});

    throw new Error(`Incorrect OTP (${newAttempts}/5 attempts used).${isLocked ? ' Verification locked.' : ''}`);
  }

  // SUCCESSFUL OTP VERIFICATION
  const isRide = order?.serviceType === SERVICE_TYPE.RIDE_BOOKING || (order?.pickupAddress && order?.dropAddress);
  const resolvedType = verificationType || (isRide ? 'TAXI_PASSENGER' : 'DELIVERY');

  const updates = {
    'otp.status': 'VERIFIED',
    'otp.verifiedAt': nowIso,
    'otp.verifiedBy': riderId || 'rider_system',
    'otp.verifiedByName': riderName || 'Delivery Staff',
    'otp.verifiedByRole': riderRole || 'RIDER',
    'otp.attempts': 0,
    otpVerified: true,
    otpVerifiedAt: nowIso,
    otpVerifiedBy: riderId || 'rider_system',
    otpVerifiedByName: riderName || 'Delivery Staff',
    otpVerifiedByRole: riderRole || 'RIDER',
    otpVerificationType: isRide ? 'PASSENGER_PICKUP' : 'HANDOVER_DELIVERY',
    otpAttempts: 0,
    otpLocked: false,
    updatedAt: nowIso,
    [`timeline.otp_verified`]: nowIso,
  };

  if (isRide) {
    updates.waitingTimerStopsAt = nowIso;
    updates.rideStartedAt = nowIso;
    updates.status = 'ride_started';
    updates['timeline.ride_started'] = nowIso;
  }

  if (db && cleanId) {
    try {
      await updateDoc(doc(db, 'orders', cleanId), updates);
      if (isRide) {
        try {
          await updateDoc(doc(db, 'taxiRides', cleanId), updates);
        } catch (e) {}
      }
    } catch (err) {
      console.warn('[NammaMayur Firebase] verifyOrderOtp write notice:', err?.message);
      try {
        await setDoc(doc(db, 'orders', cleanId), updates, { merge: true });
        if (isRide) {
          await setDoc(doc(db, 'taxiRides', cleanId), updates, { merge: true });
        }
      } catch (e) {}
    }
  }

  // Update in-memory store
  const idx = localOrdersStore.findIndex(o => o.id === cleanId || o.orderId === cleanId);
  if (idx !== -1) {
    localOrdersStore[idx] = { ...localOrdersStore[idx], ...updates, otpVerified: true };
  }

  // Record Immutable OTP Verified Event
  recordOrderEvent(cleanId, {
    event: isRide ? 'PASSENGER_OTP_VERIFIED' : 'OTP_VERIFIED',
    actorId: riderId,
    actorName: riderName,
    actorRole: riderRole || 'RIDER',
    source: riderRole === 'DRIVER' ? 'DRIVER_APP' : 'RIDER_APP',
    metadata: { verificationType: resolvedType, verifiedAt: nowIso },
    notes: `${isRide ? 'Passenger' : 'Customer'} OTP verified successfully by ${riderName}.`,
  }).catch(() => {});

  if (isRide) {
    recordOrderEvent(cleanId, {
      event: 'TRIP_STARTED',
      actorId: riderId,
      actorName: riderName,
      actorRole: 'DRIVER',
      source: 'DRIVER_APP',
      metadata: { rideStartedAt: nowIso },
      notes: `Driver ${riderName} started the trip towards destination.`,
    }).catch(() => {});
  }

  return {
    success: true,
    alreadyVerified: false,
    verifiedAt: nowIso,
    verifiedBy: riderId,
    verifiedByName: riderName,
    verifiedByRole: riderRole || 'RIDER',
  };
};

export const verifyHandoverOtp = (params) => {
  return verifyOrderOtp(params);
};

/**
 * 3.3 Request Fresh OTP (Rate-limited regeneration)
 */
export const requestNewOtp = async (orderId, customerId = 'cust_guest', customerName = 'Customer') => {
  if (!orderId) throw new Error('Order ID is required');
  const now = new Date();
  const nowIso = now.toISOString();

  let existing = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'orders', orderId));
      if (snap.exists()) existing = snap.data();
    } catch (e) {}
  }

  if (!existing) {
    existing = localOrdersStore.find(o => o.id === orderId || o.orderId === orderId);
  }

  const lastGen = existing?.otpGeneratedAt || existing?.otp?.expiresAt;
  if (lastGen) {
    const elapsedSeconds = (Date.now() - new Date(existing.otpGeneratedAt || 0).getTime()) / 1000;
    if (elapsedSeconds < 30) {
      throw new Error(`Please wait ${Math.ceil(30 - elapsedSeconds)}s before requesting another OTP.`);
    }
  }

  const newOtp = generateSecureRandom4DigitOtp();
  const expiresAt = new Date(now.getTime() + 3 * 3600 * 1000).toISOString();
  const isRide = existing?.serviceType === SERVICE_TYPE.RIDE_BOOKING || (existing?.pickupAddress && existing?.dropAddress);
  const verificationType = isRide ? 'TAXI_PASSENGER' : 'DELIVERY';

  const canonicalOtpObj = {
    status: 'ACTIVE',
    verificationType,
    code: newOtp,
    otpHash: newOtp,
    expiresAt,
    attempts: 0,
    maxAttempts: 5,
    verifiedAt: null,
    verifiedBy: null,
    verifiedByRole: null,
  };

  const updates = {
    otp: canonicalOtpObj,
    deliveryOtp: newOtp,
    otpAttempts: 0,
    otpVerified: false,
    otpLocked: false,
    otpExpiresAt: expiresAt,
    otpGeneratedAt: nowIso,
    updatedAt: nowIso,
  };

  if (db) {
    try {
      await updateDoc(doc(db, 'orders', orderId), updates);
      if (isRide) {
        await updateDoc(doc(db, 'taxiRides', orderId), updates);
      }
    } catch (e) {}
  }

  // Record Immutable OTP Regenerated Event
  recordOrderEvent(orderId, {
    event: 'OTP_REGENERATED',
    actorId: customerId || 'customer',
    actorName: customerName || 'Customer',
    actorRole: 'CUSTOMER',
    source: 'CUSTOMER_APP',
    metadata: { newExpiresAt: expiresAt },
  }).catch(() => {});

  return updates;
};

export const acceptOrderAndRequestPrep = async (orderId, adminId = 'admin_main', adminName = 'Admin Operations') => {
  let existing = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'orders', orderId));
      if (snap.exists()) existing = snap.data();
    } catch (e) {}
  }
  if (!existing) {
    existing = localOrdersStore.find(o => o.id === orderId || o.orderId === orderId);
  }

  if (existing && isTerminalOrder(existing)) {
    throw new Error('Cannot accept order: Order is cancelled or in a terminal state.');
  }

  if (existing && !isPaymentVerifiedForOrder(existing)) {
    throw new Error('Cannot accept order: Manual UPI payment proof must be verified by Admin first.');
  }

  await updateOrderStatus(orderId, ORDER_STATUS.ADMIN_ACCEPTED, null, null, null, `Accepted by Admin (${adminId})`);
  await updateOrderStatus(orderId, ORDER_STATUS.PREPARING, null, null, null, 'Merchant preparation requested');
};

export const markFoodReady = async (orderId) => {
  await updateOrderStatus(orderId, ORDER_STATUS.READY_FOR_PICKUP, null, null, null, 'Merchant marked order ready for pickup');
};

export const assignRiderToOrder = async (orderId, riderId, riderName, options = {}) => {
  if (!riderId || !riderName) throw new Error('Rider ID and Name are required for assignment');

  let vehicleNumber = options.vehicleNumber || null;
  let vehicleType = options.vehicleType || 'BIKE';
  let riderPhone = options.riderPhone || options.phone || null;
  let driverRating = options.rating || 5.0;
  let driverType = options.driverType || 'BOTH';

  // Try to lookup rider details from riders collection
  if (db && (!vehicleNumber || !riderPhone)) {
    try {
      const snap = await getDoc(doc(db, 'riders', riderId));
      if (snap.exists()) {
        const rData = snap.data();
        vehicleNumber = vehicleNumber || rData.vehicleNumber || null;
        vehicleType = vehicleType || rData.vehicleType || 'BIKE';
        riderPhone = riderPhone || rData.phone || '+91 98765 00000';
        driverRating = driverRating || rData.rating || 5.0;
        driverType = driverType || rData.driverType || 'BOTH';
      }
    } catch (e) {}
  }

  const now = new Date().toISOString();
  let existing = null;
  const cleanId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : String(orderId || '');
  const canonicalId = getCanonicalOrderId(cleanId);
  const strippedId = typeof cleanId === 'string' ? cleanId.replace(/^#/, '') : cleanId;
  let targetOrderId = cleanId;

  if (db) {
    try {
      let snap = await getDoc(doc(db, 'orders', cleanId));
      if (snap.exists()) {
        existing = snap.data();
        targetOrderId = snap.id;
      } else if (canonicalId && canonicalId !== cleanId) {
        snap = await getDoc(doc(db, 'orders', canonicalId));
        if (snap.exists()) {
          existing = snap.data();
          targetOrderId = snap.id;
        }
      } else if (strippedId && strippedId !== cleanId) {
        snap = await getDoc(doc(db, 'orders', strippedId));
        if (snap.exists()) {
          existing = snap.data();
          targetOrderId = snap.id;
        }
      }
    } catch (e) {}
  }

  if (!existing) {
    existing = localOrdersStore.find(o => o.id === orderId || o.orderId === orderId || o.id === canonicalId || o.orderId === canonicalId || o.id === strippedId || o.orderId === strippedId);
  }

  if (existing && isTerminalOrder(existing)) {
    throw new Error('Cannot assign delivery partner: Order is cancelled or in a terminal state.');
  }

  if (existing && !isPaymentVerifiedForOrder(existing)) {
    throw new Error('Cannot assign delivery partner: Manual UPI payment verification is pending or rejected.');
  }

  const prevDriverId = existing?.assignedDriver?.driverId || existing?.riderId || existing?.driverId;
  const prevDriverName = existing?.assignedDriver?.driverName || existing?.riderName || existing?.driverName;
  const isReassignment = prevDriverId && prevDriverId !== riderId;

  // Auto-generate 4-digit delivery OTP on rider assignment if not already set
  let deliveryOtp = existing?.otp?.code || existing?.deliveryOtp;
  if (!deliveryOtp) {
    deliveryOtp = generateSecureRandom4DigitOtp();
  }

  const isRide = existing?.serviceType === SERVICE_TYPE.RIDE_BOOKING || (existing?.pickupAddress && existing?.dropAddress);
  const verificationType = isRide ? 'TAXI_PASSENGER' : 'DELIVERY';
  const expiresAt = new Date(Date.now() + 3 * 3600 * 1000).toISOString();

  const canonicalOtpObj = {
    status: 'ACTIVE',
    verificationType,
    code: deliveryOtp,
    otpHash: deliveryOtp,
    expiresAt,
    attempts: 0,
    maxAttempts: 5,
    verifiedAt: null,
    verifiedBy: null,
    verifiedByRole: null,
  };

  const assignmentPayload = createAssignmentPayload(
    { id: riderId, name: riderName, phone: riderPhone, rating: driverRating, driverType, vehicleType, vehicleNumber },
    { uid: options.adminId || 'admin_ops', name: options.adminName || 'Admin Operations' },
    { vehicleType, vehicleNumber }
  );

  const updates = {
    ...assignmentPayload,
    status: ORDER_STATUS.RIDER_ASSIGNED,
    otp: canonicalOtpObj,
    deliveryOtp,
    otpAttempts: 0,
    otpVerified: false,
    otpLocked: false,
    otpExpiresAt: expiresAt,
    otpVerificationType: isRide ? 'PASSENGER_PICKUP' : 'HANDOVER_DELIVERY',
    updatedAt: now,
    [`timeline.${ORDER_STATUS.RIDER_ASSIGNED}`]: now,
  };

  if (existing) {
    Object.assign(existing, updates);
  }

  addAuditLog(existing || { auditTrail: [] }, isReassignment ? 'DRIVER_REASSIGNED' : 'STATUS_CHANGED_TO_RIDER_ASSIGNED', riderId, `${isReassignment ? `Reassigned from ${prevDriverName} to ` : 'Assigned to '}${riderName} (${updates.vehicleNumber})`);
  if (existing?.auditTrail) updates.auditTrail = existing.auditTrail;

  if (db) {
    try {
      await setDoc(doc(db, 'orders', targetOrderId), updates, { merge: true });
    } catch (e) {
      console.warn('[NammaMayur Firebase] assignRiderToOrder orders write notice:', e?.message);
    }

    if (isRide) {
      try {
        let rideTargetId = cleanId;
        let snap = await getDoc(doc(db, 'taxiRides', cleanId));
        if (snap.exists()) rideTargetId = snap.id;
        else if (canonicalId && canonicalId !== cleanId) {
          snap = await getDoc(doc(db, 'taxiRides', canonicalId));
          if (snap.exists()) rideTargetId = snap.id;
        }
        await setDoc(doc(db, 'taxiRides', rideTargetId), updates, { merge: true });
      } catch (e) {}
    }

    const isGrocery = existing?.serviceType === 'GROCERY_REQUEST' || cleanId.includes('GROC') || Boolean(existing?.itemsList);
    if (isGrocery) {
      try {
        let grocTargetId = cleanId;
        let snap = await getDoc(doc(db, 'groceryRequests', cleanId));
        if (snap.exists()) grocTargetId = snap.id;
        else if (canonicalId && canonicalId !== cleanId) {
          snap = await getDoc(doc(db, 'groceryRequests', canonicalId));
          if (snap.exists()) grocTargetId = snap.id;
        } else if (strippedId && strippedId !== cleanId) {
          snap = await getDoc(doc(db, 'groceryRequests', strippedId));
          if (snap.exists()) grocTargetId = snap.id;
        }
        await setDoc(doc(db, 'groceryRequests', grocTargetId), updates, { merge: true });
      } catch (e) {}
    }
  }

  // Record Immutable Rider Assigned Event
  recordOrderEvent(orderId, {
    event: isReassignment ? 'DRIVER_REASSIGNED' : (isRide ? 'DRIVER_ASSIGNED' : 'RIDER_ASSIGNED'),
    newStatus: ORDER_STATUS.RIDER_ASSIGNED,
    actorId: options.adminId || 'admin_ops',
    actorName: options.adminName || 'Admin Operations',
    actorRole: 'ADMIN',
    source: 'ADMIN_APP',
    metadata: {
      riderId,
      riderName,
      previousDriverId: prevDriverId || null,
      previousDriverName: prevDriverName || null,
      vehicleNumber: updates.vehicleNumber,
      vehicleType: updates.vehicleType,
      riderPhone: updates.riderPhone,
    },
    notes: isReassignment
      ? `Admin reassigned order from ${prevDriverName} to ${riderName} (${updates.vehicleNumber}).`
      : `Admin assigned ${riderName} (${updates.vehicleType} · ${updates.vehicleNumber}).`,
  }).catch(() => {});

  // Sync to Customer Notification Center
  try {
    const fullOrder = { ...(existing || {}), ...updates, id: orderId, orderId };
    syncOrderEventToCustomerNotification(fullOrder, isRide ? NOTIFICATION_TYPES.DRIVER_ASSIGNED : NOTIFICATION_TYPES.RIDER_ASSIGNED, {
      riderName,
      riderId,
      vehicleNumber: updates.vehicleNumber,
      vehicleType: updates.vehicleType,
    }).catch(() => {});
  } catch (e) {}

  const customerId = existing?.customerId || 'cust_guest';
  try {
    const { initActiveOrderLocationChannel } = require('./riderService');
    await initActiveOrderLocationChannel(orderId, customerId, riderId);
  } catch (e) {}

  return updates;
};

/**
 * 4. Complete Delivery & Confirm Payment (Rider Final Step)
 */
export const completeOrderDelivery = async (orderId, riderId, riderName, { paymentMethod = 'COD', cashCollected = false } = {}) => {
  if (!orderId) throw new Error('Order ID is required to complete delivery');
  const cleanId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : orderId;
  const now = new Date().toISOString();
  let existing = null;

  if (db) {
    try {
      const snap = await getDoc(doc(db, 'orders', cleanId));
      if (snap.exists()) {
        existing = { id: snap.id, ...snap.data() };
      } else {
        const taxiSnap = await getDoc(doc(db, 'taxiRides', cleanId));
        if (taxiSnap.exists()) {
          existing = { id: taxiSnap.id, ...taxiSnap.data() };
        } else {
          const grocerySnap = await getDoc(doc(db, 'groceryRequests', cleanId));
          if (grocerySnap.exists()) {
            existing = { id: grocerySnap.id, ...grocerySnap.data() };
          }
        }
      }
    } catch (e) {
      console.warn('[completeOrderDelivery] getDoc notice:', e?.message);
    }
  }

  if (!existing) {
    existing = localOrdersStore.find(o => o.id === cleanId || o.orderId === cleanId);
  }

  if (!existing) {
    throw new Error(`Order ${cleanId} not found`);
  }

  const currentStatus = (existing.status || '').toLowerCase();

  // 1. Idempotency Check: If already delivered/completed, return existing state safely
  if (currentStatus === 'delivered' || currentStatus === 'ride_completed' || currentStatus === 'completed' || currentStatus === ORDER_STATUS.DELIVERED) {
    return {
      success: true,
      alreadyDelivered: true,
      orderId: cleanId,
      status: existing.status,
      deliveredAt: existing.deliveredAt || existing.completedAt || now,
    };
  }

  // 2. Terminal State Check: Cannot complete cancelled or rejected orders
  if (isTerminalOrder(existing) && (currentStatus === 'cancelled' || currentStatus === 'rejected' || existing.cancellationReason === 'payment_rejected')) {
    throw new Error(`Cannot complete delivery: Order ${cleanId} is cancelled or in a terminal state.`);
  }

  const isRide = existing?.serviceType === SERVICE_TYPE.RIDE_BOOKING || 
                 existing?.serviceType === 'TAXI' || 
                 !!existing?.vehicleType || 
                 (existing?.pickupAddress && existing?.dropAddress && !existing?.restaurantName && !existing?.items && !existing?.isParcel);

  // 3. Security Lock: Customer OTP Verification Required (Authoritative Check)
  // For taxi rides, OTP is verified at pickup boarding (transition to ride_started).
  const isOtpVerified = (existing?.otp?.status === 'VERIFIED' && !!existing?.otp?.verifiedAt) || 
                        existing?.otpVerified === true ||
                        (isRide && (currentStatus === 'ride_started' || currentStatus === 'in_progress' || !!existing?.rideStartedAt || !!existing?.timeline?.ride_started));

  if (!isOtpVerified) {
    // Record Immutable Event
    recordOrderEvent(cleanId, {
      event: isRide ? 'RIDE_COMPLETION_BLOCKED' : 'DELIVERY_COMPLETION_BLOCKED',
      reason: 'OTP_VERIFICATION_REQUIRED',
      actorId: riderId,
      actorName: riderName,
      actorRole: isRide ? 'DRIVER' : 'RIDER',
      source: isRide ? 'DRIVER_APP' : 'RIDER_APP',
      metadata: {
        orderId: cleanId,
        status: existing?.status || (isRide ? 'arrived' : 'out_for_delivery'),
        otpStatus: existing?.otp?.status || 'UNVERIFIED',
        attempts: existing?.otp?.attempts || 0,
      },
      notes: isRide
        ? `Driver ${riderName} attempted ride completion before passenger boarding PIN verification. Action blocked by security guard.`
        : `Rider ${riderName} attempted completion before customer OTP verification. Action blocked by security guard.`,
    }).catch(() => {});

    const err = new Error(
      isRide
        ? 'Passenger boarding PIN verification is required before completing this ride.'
        : 'Customer verification is required before completing this delivery.'
    );
    err.code = 'OTP_VERIFICATION_REQUIRED';
    throw err;
  }

  // 4. Payment Verification Requirement for Manual UPI
  if (existing.paymentMethod === 'MANUAL_UPI' || existing.paymentMethod === 'upi') {
    if (!isPaymentVerifiedForOrder(existing)) {
      throw new Error('Cannot complete delivery: Manual UPI payment verification is pending or rejected.');
    }
  }

  // 5. Cash Collection for COD
  const method = paymentMethod || existing.paymentMethod || 'COD';
  if (method === 'COD' && !cashCollected && !existing.cashCollected) {
    throw new Error('Cash collection must be confirmed by the rider before completing delivery.');
  }

  const targetStatus = isRide ? 'ride_completed' : ORDER_STATUS.DELIVERED;
  const isCash = method === 'COD' || method === 'CASH' || method === 'cash_on_delivery';
  const riderPayout = calculateOrderRiderEarning(existing);

  const updates = {
    status: targetStatus,
    deliveredAt: now,
    completedAt: now,
    tripCompletedAt: now,
    cashCollected: isCash ? true : false,
    cashCollectedAt: isCash ? now : null,
    paymentStatus: 'paid',
    driverPayout: riderPayout,
    riderEarning: riderPayout,
    riderPayoutStatus: existing.riderPayoutStatus || 'PENDING',
    updatedAt: now,
    [`timeline.${targetStatus}`]: now,
  };

  // Add audit log
  addAuditLog(existing, `DELIVERY_COMPLETED_BY_${riderId || 'RIDER'}`, riderId || 'rider_system', `Order completed and delivered by ${riderName}`);
  if (existing.auditTrail) updates.auditTrail = existing.auditTrail;

  // Multi-collection Atomic Dual Sync
  if (db) {
    const sanitizedUpdates = sanitizeFirestorePayload(updates);
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', cleanId), sanitizedUpdates, { merge: true });
    if (isRide) {
      batch.set(doc(db, 'taxiRides', cleanId), sanitizedUpdates, { merge: true });
    }
    if (existing.serviceType === SERVICE_TYPE.GROCERY_REQUEST) {
      batch.set(doc(db, 'groceryRequests', cleanId), sanitizedUpdates, { merge: true });
    }
    await batch.commit();
  }

  const localIdx = localOrdersStore.findIndex(o => o.id === cleanId || o.orderId === cleanId);
  if (localIdx !== -1) {
    localOrdersStore[localIdx] = { ...localOrdersStore[localIdx], ...updates };
  }

  // Record Lifecycle Events
  if (method === 'COD' || cashCollected || isCash) {
    recordOrderEvent(cleanId, {
      event: 'CASH_COLLECTION_CONFIRMED',
      actorId: riderId,
      actorName: riderName,
      actorRole: isRide ? 'DRIVER' : 'RIDER',
      source: isRide ? 'DRIVER_APP' : 'RIDER_APP',
      metadata: { amount: existing?.totalAmount || existing?.amount || 0, method: 'COD' },
    }).catch(() => {});
  }

  recordOrderEvent(cleanId, {
    event: isRide ? 'TRIP_COMPLETED' : 'DELIVERY_COMPLETED',
    previousStatus: existing?.status || 'out_for_delivery',
    newStatus: targetStatus,
    actorId: riderId,
    actorName: riderName,
    actorRole: isRide ? 'DRIVER' : 'RIDER',
    source: isRide ? 'DRIVER_APP' : 'RIDER_APP',
    metadata: { completedAt: now, paymentStatus: 'paid', payout: riderPayout },
  }).catch(() => {});

  // Dispatch Customer Notifications (Order Delivered)
  try {
    const fullDeliveredOrder = { ...existing, ...updates, id: cleanId, orderId: cleanId };
    syncOrderEventToCustomerNotification(fullDeliveredOrder, isRide ? NOTIFICATION_TYPES.TRIP_COMPLETED : NOTIFICATION_TYPES.ORDER_DELIVERED, {
      riderName,
      riderId,
    }).catch(() => {});
  } catch (e) {}

  // Increment rider deliveries counter & earnings
  if (riderId) {
    try {
      const { completeDelivery } = require('./riderService');
      completeDelivery(riderId, cleanId, riderPayout).catch(() => {});
    } catch (e) {}
  }

  // Qualifying Referral Reward Processing
  try {
    const { processQualifyingOrderReward } = require('./referralService');
    processQualifyingOrderReward({
      id: cleanId,
      orderId: cleanId,
      customerId: existing?.customerId || existing?.userId,
      customerPhone: existing?.customerPhone || existing?.phone,
      status: targetStatus,
      ...existing,
    }).catch((e) => console.warn('[orderService:completeOrderDeliveryByRider] Referral reward notice:', e?.message));
  } catch (e) {}

  // Stop Rider GPS Telemetry & RTDB channels
  try {
    const { cleanupActiveOrderLocationChannel, cleanupActiveRideLocationChannel, stopRiderLocationWatcher } = require('./riderService');
    cleanupActiveOrderLocationChannel(cleanId);
    cleanupActiveRideLocationChannel(cleanId);
    if (riderId) stopRiderLocationWatcher(riderId);
  } catch (e) {}

  return { success: true, orderId: cleanId, status: targetStatus, deliveredAt: now, payout: riderPayout };
};

/**
 * 4B. Authoritative Rider Payment Settlement (CASH / ONLINE Clearance)
 * Allows the assigned delivery partner to authoritatively confirm payment collection in real time.
 */
export const settleOrderPaymentByRider = async ({
  orderId,
  riderId,
  riderName = 'Assigned Partner',
  settlementType = 'CASH', // 'CASH' | 'ONLINE'
  amountCollected = null,
  notes = '',
}) => {
  if (!orderId) throw new Error('Order ID is required to settle payment.');
  const cleanId = String(orderId).trim();
  const now = new Date().toISOString();

  let existing = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'orders', cleanId));
      if (snap.exists()) {
        existing = { id: snap.id, ...snap.data() };
      }
    } catch (e) {
      console.warn('[settleOrderPaymentByRider] Firestore fetch notice:', e?.message);
    }
  }

  if (!existing) {
    existing = localOrdersStore.find(o => o.id === cleanId || o.orderId === cleanId);
  }

  if (!existing) {
    throw new Error(`Order #${cleanId} not found.`);
  }

  // Idempotency: If already settled with payment verified/paid, return cleanly
  if (existing.paymentSettled && (existing.paymentStatus === 'paid' || existing.paymentStatus === 'verified')) {
    return {
      success: true,
      orderId: cleanId,
      alreadySettled: true,
      paymentStatus: existing.paymentStatus,
      settledAt: existing.settledAt,
    };
  }

  const numericAmount = typeof amountCollected === 'number' && !isNaN(amountCollected)
    ? amountCollected
    : Number(existing.totalAmount || existing.amount || existing.estimatedFare || existing.finalFare || 0);

  const updates = {
    paymentStatus: 'paid',
    paymentSettled: true,
    settlementStatus: 'settled',
    cashCollected: settlementType === 'CASH' ? true : false, // cashCollected: true
    amountCollected: numericAmount,
    settledAt: now,
    settledByRiderId: riderId || 'rider_system',
    settledByRiderName: riderName,
    settlementMethod: settlementType,
    settlementNotes: notes || '',
    updatedAt: now,
  };

  // Add audit log
  addAuditLog(existing, `PAYMENT_SETTLED_BY_RIDER_${settlementType}`, riderId || 'rider_system', `${settlementType} payment of ₹${numericAmount} confirmed by ${riderName}`);
  if (existing.auditTrail) updates.auditTrail = existing.auditTrail;

  // Multi-collection Dual Sync
  if (db) {
    const sanitizedUpdates = sanitizeFirestorePayload(updates);
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', cleanId), sanitizedUpdates, { merge: true });
    if (existing.serviceType === SERVICE_TYPE.RIDE_BOOKING || existing.isTaxi) {
      batch.set(doc(db, 'taxiRides', cleanId), sanitizedUpdates, { merge: true });
    }
    if (existing.serviceType === SERVICE_TYPE.GROCERY_REQUEST) {
      batch.set(doc(db, 'groceryRequests', cleanId), sanitizedUpdates, { merge: true });
    }
    await batch.commit();
  }

  const localIdx = localOrdersStore.findIndex(o => o.id === cleanId || o.orderId === cleanId);
  if (localIdx !== -1) {
    localOrdersStore[localIdx] = { ...localOrdersStore[localIdx], ...updates };
  }

  // Record Lifecycle Event
  recordOrderEvent(cleanId, {
    event: 'PAYMENT_SETTLED_BY_RIDER',
    actorId: riderId,
    actorName: riderName,
    actorRole: 'RIDER',
    source: 'RIDER_APP',
    metadata: {
      settlementType,
      amount: numericAmount,
      settledAt: now,
    },
  }).catch(() => {});

  return {
    success: true,
    orderId: cleanId,
    paymentStatus: 'paid',
    paymentSettled: true,
    settledAt: now,
    amountCollected: numericAmount,
  };
};

/**
 * 5. Customer Feedback / Rating Submission
 */
export const submitOrderFeedback = async (orderId, customerId, rating, feedback = '', restaurantId = null, extraMeta = {}) => {
  if (!orderId || !customerId) throw new Error('Order ID and Customer ID are required to submit feedback');
  if (!rating || rating < 1 || rating > 5) throw new Error('Rating must be between 1 and 5 stars');

  const now = new Date().toISOString();
  const cleanFeedback = (feedback || '').trim();

  // 1. Update order document with feedback
  let existing = localOrdersStore.find(o => o.id === orderId || o.orderId === orderId);
  if (existing) {
    existing.rating = rating;
    existing.feedback = cleanFeedback;
    existing.comment = cleanFeedback;
    existing.feedbackSubmittedAt = now;
    existing.updatedAt = now;
  }

  // 2. Also record in /reviews collection with full authoritative schema
  try {
    await submitOrderReview({
      orderId,
      customerId,
      customerName: extraMeta.customerName || existing?.customerName || existing?.customer?.name || 'Customer',
      rating,
      comment: cleanFeedback,
      feedback: cleanFeedback,
      serviceType: extraMeta.serviceType || existing?.serviceType || (existing?.restaurantId ? 'FOOD_DELIVERY' : 'GENERAL'),
      merchantId: restaurantId || extraMeta.merchantId || existing?.restaurantId || existing?.merchantId || existing?.storeId || null,
      merchantName: extraMeta.merchantName || existing?.restaurantName || existing?.merchantName || existing?.storeName || null,
      riderId: extraMeta.riderId || existing?.riderId || existing?.driverId || existing?.assignedRider?.id || null,
      riderName: extraMeta.riderName || existing?.riderName || existing?.driverName || existing?.assignedRider?.name || null,
      images: extraMeta.images || existing?.reviewImages || [],
      status: 'APPROVED',
    });
  } catch (e) {
    console.warn('[NammaMayur Firebase] reviews collection write notice:', e?.message);
  }

  if (db) {
    const orderRef = doc(db, 'orders', orderId);
    try {
      await updateDoc(orderRef, {
        rating,
        feedback: cleanFeedback,
        comment: cleanFeedback,
        feedbackSubmittedAt: now,
        updatedAt: now,
      });
    } catch (e) {}
  }

  recordOrderEvent(orderId, {
    event: 'REVIEW_SUBMITTED',
    actorId: customerId,
    actorName: 'Customer',
    actorRole: 'CUSTOMER',
    source: 'CUSTOMER_APP',
    metadata: { rating, feedback: cleanFeedback },
  }).catch(() => {});

  return { success: true, rating, feedback: cleanFeedback, feedbackSubmittedAt: now };
};

export const RIDER_CANCELLATION_REASONS = {
  CUSTOMER_REFUSED_DELIVERY_OTP: 'CUSTOMER_REFUSED_DELIVERY_OTP',
};

/**
 * Centralized Bidirectional Cancellation Engine
 * Handles cancellations initiated by CUSTOMER, ADMIN, or RIDER
 * Stops RTDB telemetry, updates Firestore with audit details, invalidates OTP, and notifies all parties
 */
export const cancelOrderByActor = async ({
  orderId,
  cancelledBy = 'CUSTOMER', // 'CUSTOMER' | 'ADMIN' | 'RIDER'
  cancelledByRole = 'customer',
  cancelReason = 'Cancelled by user',
  cancellationReasonCode = null,
  actorId = null,
  actorName = null,
}) => {
  if (!orderId) throw new Error('Order ID is required to cancel');
  const now = new Date().toISOString();

  let existing = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'orders', orderId));
      if (snap.exists()) existing = snap.data();
    } catch (e) {}
  }

  if (!existing) {
    existing = localOrdersStore.find(o => o.id === orderId || o.orderId === orderId);
  }

  const previousStatus = existing?.status || 'placed';
  const serviceType = existing?.serviceType || resolveOrderServiceType(existing);
  const cleanReason = (cancelReason || 'Cancelled').trim();
  const actorRoleUpper = (cancelledBy || 'CUSTOMER').toUpperCase();
  const resolvedReasonCode = cancellationReasonCode || (cleanReason.includes('CUSTOMER_REFUSED_DELIVERY_OTP') ? 'CUSTOMER_REFUSED_DELIVERY_OTP' : null);

  // Idempotency: If already cancelled or rejected, return safely
  if (isOrderCancelled(existing) || previousStatus === ORDER_STATUS.CANCELLED || previousStatus === 'rejected') {
    return { success: true, orderId, status: ORDER_STATUS.CANCELLED, alreadyCancelled: true };
  }

  // Strict Lockout: Once accepted by Admin Operations, Merchant, or Driver, Customer CANNOT cancel!
  if (actorRoleUpper === 'CUSTOMER' && existing && !isOrderCancellableByCustomer(existing)) {
    throw new Error(`Cannot cancel order: This order has already been accepted and is currently in fulfillment (${previousStatus}). Customer cancellation is locked.`);
  }

  const updates = {
    status: ORDER_STATUS.CANCELLED,
    cancellationActor: actorRoleUpper,
    cancelledBy: actorRoleUpper,
    cancelledByRole: (cancelledByRole || 'customer').toLowerCase(),
    cancelledByName: actorName || (actorRoleUpper === 'CUSTOMER' ? (existing?.customerName || 'Customer') : actorRoleUpper === 'RIDER' ? (existing?.riderName || 'Rider') : 'Admin Operations'),
    cancelledById: actorId || (existing?.customerId || 'cust_guest'),
    cancelReason: cleanReason,
    cancellationReason: cleanReason,
    rejectionReason: cleanReason,
    ...(resolvedReasonCode ? { cancellationReasonCode: resolvedReasonCode } : {}),
    cancelledAt: now,
    otp: {
      ...(existing?.otp || {}),
      status: 'INVALIDATED',
    },
    timeline: {
      ...(existing?.timeline || {}),
      cancelled: now,
    },
    updatedAt: now,
  };

  if (existing) {
    Object.assign(existing, updates);
  }

  addAuditLog(
    existing || { auditTrail: [] },
    `ORDER_CANCELLED_BY_${actorRoleUpper}`,
    actorId || cancelledByRole,
    `Reason: ${cleanReason} (Previous status: ${previousStatus})`
  );

  if (existing?.auditTrail) {
    updates.auditTrail = existing.auditTrail;
  }

  // 1. Update Firestore orders collection
  if (db) {
    try {
      await updateDoc(doc(db, 'orders', orderId), updates);
    } catch (e) {
      console.warn('[NammaMayur Firebase] cancelOrderByActor orders updateDoc notice:', e?.message);
      try {
        await setDoc(doc(db, 'orders', orderId), updates, { merge: true });
      } catch (e2) {}
    }

    // 2. Dual-sync to taxiRides collection if mobility
    if (serviceType === SERVICE_TYPE.RIDE_BOOKING || (existing?.pickupAddress && existing?.dropAddress)) {
      try {
        await updateDoc(doc(db, 'taxiRides', orderId), updates);
      } catch (e) {
        try {
          await setDoc(doc(db, 'taxiRides', orderId), updates, { merge: true });
        } catch (e2) {}
      }
    }

    // 3. Dual-sync to groceryRequests collection if grocery
    if (serviceType === SERVICE_TYPE.GROCERY_REQUEST || existing?.itemsList) {
      try {
        await updateDoc(doc(db, 'groceryRequests', orderId), updates);
      } catch (e) {
        try {
          await setDoc(doc(db, 'groceryRequests', orderId), updates, { merge: true });
        } catch (e2) {}
      }
    }
  }

  // 4. Record Immutable Cancellation Event
  recordOrderEvent(orderId, {
    event: `${actorRoleUpper}_CANCELLED`,
    previousStatus,
    newStatus: ORDER_STATUS.CANCELLED,
    actorId: actorId || cancelledByRole,
    actorName: updates.cancelledByName,
    actorRole: actorRoleUpper,
    source: actorRoleUpper === 'CUSTOMER' ? 'CUSTOMER_APP' : actorRoleUpper === 'RIDER' ? 'RIDER_APP' : 'ADMIN_APP',
    metadata: {
      reason: cleanReason,
      cancellationReasonCode: resolvedReasonCode || null,
      previousStatus,
      cancellationActor: actorRoleUpper
    },
    notes: `${actorRoleUpper} cancelled order: "${cleanReason}".`,
  }).catch(() => {});

  // 5. Clean up active RTDB channels and telemetry
  try {
    const { cleanupActiveOrderLocationChannel, cleanupActiveRideLocationChannel, stopRiderLocationWatcher } = require('./riderService');
    await cleanupActiveOrderLocationChannel(orderId);
    await cleanupActiveRideLocationChannel(orderId);
    if (existing?.riderId || existing?.driverId) {
      stopRiderLocationWatcher(existing.riderId || existing.driverId);
    }
  } catch (e) {}

  // 6. Sync to Customer Notification Center
  try {
    const fullCancelledOrder = { ...existing, ...updates, id: orderId, orderId };
    syncOrderEventToCustomerNotification(fullCancelledOrder, NOTIFICATION_TYPES.RIDE_CANCELLED, {
      cancelReason: cleanReason,
      cancelledBy: actorRoleUpper,
      cancellationActor: actorRoleUpper,
    }).catch(() => {});
  } catch (e) {}

  return updates;
};

export const rejectOrder = async (orderId, reason = 'Service unavailable', adminId = 'admin_main') => {
  if (!reason || !reason.trim()) throw new Error('Mandatory rejection reason required');
  return cancelOrderByActor({
    orderId,
    cancelledBy: 'ADMIN',
    cancelledByRole: 'admin',
    cancelReason: reason,
    actorId: adminId,
  });
};

export const cancelOrder = async (orderId, reason = 'Cancelled by Customer', customerId = null) => {
  if (!reason || !reason.trim()) throw new Error('Mandatory cancellation reason required');
  return cancelOrderByActor({
    orderId,
    cancelledBy: 'CUSTOMER',
    cancelledByRole: 'customer',
    cancelReason: reason,
    actorId: customerId,
  });
};

/**
 * 4. Real-time Single Order Listener
 * Inspects orders, taxiRides, and groceryRequests to ensure unified single-document resolution
 */
export const listenToOrder = (orderId, callback) => {
  if (!orderId) {
    if (typeof callback === 'function') callback(null);
    return () => {};
  }

  const cleanId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : String(orderId);
  const canonicalId = getCanonicalOrderId(cleanId) || cleanId;
  const strippedId = cleanId.replace(/^#/, '');
  const altId = cleanId.startsWith('#') ? cleanId.substring(1) : `#${cleanId}`;
  const possibleIds = Array.from(new Set([cleanId, canonicalId, strippedId, altId].filter(Boolean)));

  if (__DEV__) {
    console.log(`[TRACKING_ROUTE_ID] ${cleanId}`);
    console.log(`[TRACKING_NORMALIZED_ID] ${canonicalId}`);
  }

  if (!singleOrderSubscribers.has(cleanId)) {
    singleOrderSubscribers.set(cleanId, new Set());
  }
  singleOrderSubscribers.get(cleanId).add(callback);

  // 1. Check local cache for immediate synchronous return (0ms)
  const existing = getCachedOrder(cleanId);
  if (existing) {
    if (__DEV__) {
      console.log(`[TRACKING_CACHE_HIT] Synchronous memory cache hit for ${cleanId} (status: ${existing.status})`);
    }
    callback({ ...existing });
  }

  let unsubOrders = () => {};
  let unsubOrdersCanonical = () => {};
  let unsubTaxi = () => {};
  let unsubGrocery = () => {};
  let unsubGroceryCanonical = () => {};

  if (db) {
    try {
      const isExplicitTaxi = possibleIds.some(id =>
        id.startsWith('#RIDE') || id.startsWith('RIDE') || id.startsWith('#TAXI') || id.startsWith('TAXI') ||
        id.startsWith('ride_') || id.startsWith('taxi_') || id.toLowerCase().includes('taxi') || id.toLowerCase().includes('ride')
      );
      const isExplicitGroceryReq = possibleIds.some(id =>
        id.startsWith('#GROC') || id.startsWith('GROC') || id.startsWith('groc_') || id.startsWith('grocery_') ||
        id.startsWith('#GROC_REQ') || id.toLowerCase().includes('groc')
      );

      if (__DEV__) {
        console.log(`[TRACKING_LISTENER_REGISTERED] Listening across collections for IDs:`, possibleIds);
      }

      if (isExplicitTaxi) {
        let taxiDoc = null;
        let orderDoc = null;
        const emitMergedTaxi = () => {
          if (taxiDoc || orderDoc) {
            const resolvedId = canonicalId || cleanId;
            const merged = {
              serviceType: SERVICE_TYPE.RIDE_BOOKING,
              ...(orderDoc || {}),
              ...(taxiDoc || {}),
              id: resolvedId,
              orderId: resolvedId,
              serviceType: SERVICE_TYPE.RIDE_BOOKING,
            };
            updateLocalOrderCache(merged);
            if (__DEV__) {
              console.log(`[TRACKING_ORDER_RESOLVED] Taxi ride resolved for ${cleanId} (status: ${merged.status})`);
            }
            callback(merged);
          }
        };

        const taxiRef = doc(db, 'taxiRides', cleanId);
        unsubTaxi = onSnapshot(taxiRef, (snap) => {
          if (snap.exists()) {
            taxiDoc = { id: snap.id, ...snap.data() };
            emitMergedTaxi();
          }
        }, () => {});

        const orderRef = doc(db, 'orders', cleanId);
        unsubOrders = onSnapshot(orderRef, (snap) => {
          if (snap.exists()) {
            orderDoc = { id: snap.id, ...snap.data() };
            emitMergedTaxi();
          }
        }, () => {});
      } else if (isExplicitGroceryReq) {
        let grocDoc = null;
        let orderDoc = null;

        const emitMergedGrocery = (sourceTag = 'UNKNOWN') => {
          if (grocDoc || orderDoc) {
            const resolvedId = canonicalId || cleanId;
            const merged = {
              serviceType: SERVICE_TYPE.GROCERY_REQUEST,
              ...(grocDoc || {}),
              ...(orderDoc || {}),
              id: resolvedId,
              orderId: resolvedId,
              serviceType: SERVICE_TYPE.GROCERY_REQUEST,
            };

            // Intelligently merge newer lifecycle fields
            if (grocDoc && orderDoc) {
              const grocTime = new Date(grocDoc.updatedAt || grocDoc.adminQuotedAt || grocDoc.createdAt || 0).getTime();
              const orderTime = new Date(orderDoc.updatedAt || orderDoc.adminQuotedAt || orderDoc.createdAt || 0).getTime();
              const newer = grocTime >= orderTime ? grocDoc : orderDoc;
              merged.status = newer.status || merged.status;
              if (newer.quote) merged.quote = newer.quote;
              if (newer.confirmedPrice) merged.confirmedPrice = newer.confirmedPrice;
              if (newer.totalAmount) merged.totalAmount = newer.totalAmount;
              if (newer.timeline) merged.timeline = { ...(orderDoc.timeline || {}), ...(grocDoc.timeline || {}) };
              if (newer.riderId || orderDoc.riderId || grocDoc.riderId) {
                merged.riderId = newer.riderId || orderDoc.riderId || grocDoc.riderId;
                merged.riderName = newer.riderName || orderDoc.riderName || grocDoc.riderName;
              }
              if (newer.deliveryAddressSnapshot || orderDoc.deliveryAddressSnapshot || grocDoc.deliveryAddressSnapshot) {
                merged.deliveryAddressSnapshot = newer.deliveryAddressSnapshot || orderDoc.deliveryAddressSnapshot || grocDoc.deliveryAddressSnapshot;
              }
            }

            updateLocalOrderCache(merged);
            if (__DEV__) {
              console.log(`[TRACKING_ORDER_RESOLVED] Grocery order resolved via ${sourceTag} for ${cleanId} (status: ${merged.status})`);
            }
            callback(merged);
          }
        };

        // 1. Direct doc listener on groceryRequests/{cleanId}
        const grocRef = doc(db, 'groceryRequests', cleanId);
        unsubGrocery = onSnapshot(grocRef, (snap) => {
          if (snap.exists()) {
            if (__DEV__) console.log(`[TRACKING_GROCERY_SNAPSHOT] Received doc on groceryRequests/${cleanId}`);
            grocDoc = { id: snap.id, ...snap.data() };
            emitMergedGrocery('groceryRequests_cleanId');
          } else if (strippedId && strippedId !== cleanId) {
            // Also check stripped ID without #
            getDoc(doc(db, 'groceryRequests', strippedId)).then(altSnap => {
              if (altSnap.exists()) {
                if (__DEV__) console.log(`[TRACKING_GROCERY_SNAPSHOT] Fallback doc on groceryRequests/${strippedId}`);
                grocDoc = { id: altSnap.id, ...altSnap.data() };
                emitMergedGrocery('groceryRequests_strippedId');
              }
            }).catch(() => {});
          }
        }, (err) => {
          if (__DEV__) console.warn('[TRACKING_ERROR] groceryRequests listener error:', err?.message);
        });

        // 2. Direct doc listener on orders/{cleanId}
        const orderRef = doc(db, 'orders', cleanId);
        unsubOrders = onSnapshot(orderRef, (snap) => {
          if (snap.exists()) {
            if (__DEV__) console.log(`[TRACKING_ORDERS_SNAPSHOT] Received doc on orders/${cleanId}`);
            orderDoc = { id: snap.id, ...snap.data() };
            emitMergedGrocery('orders_cleanId');
          } else if (strippedId && strippedId !== cleanId) {
            getDoc(doc(db, 'orders', strippedId)).then(altSnap => {
              if (altSnap.exists()) {
                if (__DEV__) console.log(`[TRACKING_ORDERS_SNAPSHOT] Fallback doc on orders/${strippedId}`);
                orderDoc = { id: altSnap.id, ...altSnap.data() };
                emitMergedGrocery('orders_strippedId');
              }
            }).catch(() => {});
          }
        }, (err) => {
          if (__DEV__) console.warn('[TRACKING_ERROR] orders listener error:', err?.message);
        });

        // 3. Fallback Query across collection where orderId matches any possible format
        setTimeout(() => {
          if (!grocDoc && !orderDoc) {
            const queryIds = possibleIds.slice(0, 10);
            try {
              const qGroc = query(collection(db, 'groceryRequests'), where('orderId', 'in', queryIds));
              getDocs(qGroc).then((qSnap) => {
                if (!qSnap.empty) {
                  const d = qSnap.docs[0];
                  grocDoc = { id: d.id, ...d.data() };
                  emitMergedGrocery('groceryRequests_query');
                }
              }).catch(() => {});

              const qOrders = query(collection(db, 'orders'), where('orderId', 'in', queryIds));
              getDocs(qOrders).then((qSnap) => {
                if (!qSnap.empty) {
                  const d = qSnap.docs[0];
                  orderDoc = { id: d.id, ...d.data() };
                  emitMergedGrocery('orders_query');
                }
              }).catch(() => {});
            } catch (e) {}
          }
        }, 300);
      } else {
        // Standard orders collection listener (Food, Shop, Meat, Parcel)
        let resolved = false;
        const orderRef = doc(db, 'orders', cleanId);
        unsubOrders = onSnapshot(orderRef, (snap) => {
          if (snap.exists()) {
            resolved = true;
            const data = { id: snap.id, ...snap.data() };
            updateLocalOrderCache(data);
            if (__DEV__) {
              console.log(`[TRACKING_ORDERS_SNAPSHOT] Received doc on orders/${cleanId} (status: ${data.status})`);
              console.log(`[TRACKING_ORDER_RESOLVED] Order resolved for ${cleanId}`);
            }
            callback(data);
          } else {
            // Check canonical and stripped doc IDs
            const checkIds = possibleIds.filter(id => id !== cleanId);
            Promise.all(checkIds.map(id => getDoc(doc(db, 'orders', id)).catch(() => null))).then((snaps) => {
              const found = snaps.find(s => s && s.exists());
              if (found) {
                resolved = true;
                const data = { id: found.id, ...found.data() };
                updateLocalOrderCache(data);
                if (__DEV__) {
                  console.log(`[TRACKING_ORDERS_SNAPSHOT] Resolved via fallback doc ID ${found.id}`);
                  console.log(`[TRACKING_ORDER_RESOLVED] Order resolved for ${cleanId}`);
                }
                callback(data);
              } else {
                // Fallback query if document ID differs from orderId field
                const colRef = collection(db, 'orders');
                const q = query(colRef, where('orderId', 'in', possibleIds.slice(0, 10)));
                getDocs(q).then((querySnap) => {
                  if (!querySnap.empty) {
                    resolved = true;
                    const d = querySnap.docs[0];
                    const data = { id: d.id, ...d.data() };
                    updateLocalOrderCache(data);
                    if (__DEV__) {
                      console.log(`[TRACKING_ORDERS_SNAPSHOT] Resolved via orderId query: ${d.id}`);
                      console.log(`[TRACKING_ORDER_RESOLVED] Order resolved for ${cleanId}`);
                    }
                    callback(data);
                  }
                }).catch(() => {});
              }
            }).catch(() => {});
          }
        }, (err) => {
          if (__DEV__) console.warn('[TRACKING_ERROR] orders listener error:', err?.message);
        });
      }
    } catch (e) {
      if (__DEV__) console.error('[TRACKING_ERROR] listenToOrder exception:', e);
    }
  }

  return () => {
    if (singleOrderSubscribers.has(cleanId)) {
      singleOrderSubscribers.get(cleanId).delete(callback);
    }
    try { unsubOrders(); } catch (e) {}
    try { unsubOrdersCanonical(); } catch (e) {}
    try { unsubTaxi(); } catch (e) {}
    try { unsubGrocery(); } catch (e) {}
    try { unsubGroceryCanonical(); } catch (e) {}
  };
};

/**
 * 5. Real-time Active Orders & Universal Operational Transactions Listener (Admin Operations Stream)
 * Consumes ALL operational transactions across ALL 6 services (orders, taxiRides, groceryRequests)
 * Deduplicates and unifies by canonical ID into a single real-time stream.
 */
export const listenToActiveOrders = (callback) => {
  if (Array.isArray(localOrdersStore) && localOrdersStore.length > 0) {
    callback([...localOrdersStore]);
  }

  if (!db) {
    return () => {};
  }

  let ordersList = [];
  let taxiList = [];
  let groceryList = [];

  const emitUnified = () => {
    const mergedMap = new Map();

    // 1. Process base orders collection with resilient canonical deduplication
    for (const ord of ordersList) {
      mergeOrderIntoCanonicalMap(mergedMap, ord);
    }

    // 2. Merge taxi rides
    for (const ride of taxiList) {
      if (ride && (ride.id || ride.orderId)) {
        const canonicalKey = getCanonicalOrderId(ride.id || ride.orderId);
        const existing = mergedMap.get(canonicalKey);
        const isCancelled = isOrderCancelled(existing) || isOrderCancelled(ride);
        const resolvedRide = {
          serviceType: SERVICE_TYPE.RIDE_BOOKING,
          ...(existing || {}),
          ...ride,
          id: canonicalKey,
          orderId: canonicalKey,
          serviceType: SERVICE_TYPE.RIDE_BOOKING,
          ...(isCancelled ? {
            status: 'cancelled',
            cancellationActor: ride.cancellationActor || existing?.cancellationActor || 'CUSTOMER',
            cancelledBy: ride.cancelledBy || existing?.cancelledBy || 'CUSTOMER',
            cancelledByRole: ride.cancelledByRole || existing?.cancelledByRole || 'customer',
            cancelReason: ride.cancelReason || existing?.cancelReason || 'Cancelled',
            cancellationReason: ride.cancellationReason || existing?.cancellationReason || 'Cancelled',
            rejectionReason: ride.rejectionReason || existing?.rejectionReason || 'Cancelled',
          } : {})
        };
        mergedMap.set(canonicalKey, resolvedRide);
      }
    }

    // 3. Merge grocery requests with deduplication and state preservation
    for (const req of groceryList) {
      if (req && (req.id || req.orderId)) {
        const canonicalKey = getCanonicalOrderId(req.id || req.orderId);
        const existing = mergedMap.get(canonicalKey);
        const isCancelled = isOrderCancelled(existing) || isOrderCancelled(req);
        
        let mergedObj = {
          serviceType: SERVICE_TYPE.GROCERY_REQUEST,
          ...(req || {}),
          ...(existing || {}),
          id: canonicalKey,
          orderId: canonicalKey,
          serviceType: SERVICE_TYPE.GROCERY_REQUEST,
        };

        if (existing && req) {
          const reqTime = new Date(req.updatedAt || req.adminQuotedAt || req.createdAt || 0).getTime();
          const existTime = new Date(existing.updatedAt || existing.adminQuotedAt || existing.createdAt || 0).getTime();
          const newer = reqTime > existTime ? req : existing;
          mergedObj.status = newer.status || mergedObj.status;
          if (newer.quote) mergedObj.quote = newer.quote;
          if (newer.confirmedPrice) mergedObj.confirmedPrice = newer.confirmedPrice;
          if (newer.totalAmount) mergedObj.totalAmount = newer.totalAmount;
          if (newer.timeline) mergedObj.timeline = { ...(req.timeline || {}), ...(existing.timeline || {}) };
          if (newer.riderId || existing.riderId || req.riderId) {
            mergedObj.riderId = newer.riderId || existing.riderId || req.riderId;
            mergedObj.riderName = newer.riderName || existing.riderName || req.riderName;
          }
          if (newer.deliveryAddressSnapshot || existing.deliveryAddressSnapshot || req.deliveryAddressSnapshot) {
            mergedObj.deliveryAddressSnapshot = newer.deliveryAddressSnapshot || existing.deliveryAddressSnapshot || req.deliveryAddressSnapshot;
          }
        }

        if (isCancelled) {
          mergedObj = {
            ...mergedObj,
            status: 'cancelled',
            cancellationActor: req.cancellationActor || existing?.cancellationActor || 'CUSTOMER',
            cancelledBy: req.cancelledBy || existing?.cancelledBy || 'CUSTOMER',
            cancelledByRole: req.cancelledByRole || existing?.cancelledByRole || 'customer',
            cancelReason: req.cancelReason || existing?.cancelReason || 'Cancelled',
            cancellationReason: req.cancellationReason || existing?.cancellationReason || 'Cancelled',
            rejectionReason: req.rejectionReason || existing?.rejectionReason || 'Cancelled',
          };
        }
        mergedMap.set(canonicalKey, mergedObj);
      }
    }

    const unified = Array.from(mergedMap.values());
    unified.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    localOrdersStore = unified;
    callback(unified);
  };

  let unsubOrders = () => {};
  let unsubTaxi = () => {};
  let unsubGrocery = () => {};

  try {
    const ordersRef = collection(db, 'orders');
    unsubOrders = onSnapshot(ordersRef, (snap) => {
      ordersList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      emitUnified();
    }, (err) => {
      console.warn('[NammaMayur Firebase] Orders listener notice:', err?.message);
    });
  } catch (e) {}

  try {
    const taxiRef = collection(db, 'taxiRides');
    unsubTaxi = onSnapshot(taxiRef, (snap) => {
      taxiList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      emitUnified();
    }, (err) => {
      console.warn('[NammaMayur Firebase] Taxi listener notice:', err?.message);
    });
  } catch (e) {}

  try {
    const groceryRef = collection(db, 'groceryRequests');
    unsubGrocery = onSnapshot(groceryRef, (snap) => {
      groceryList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      emitUnified();
    }, (err) => {
      console.warn('[NammaMayur Firebase] Grocery requests listener notice:', err?.message);
    });
  } catch (e) {}

  return () => {
    try { unsubOrders(); } catch (e) {}
    try { unsubTaxi(); } catch (e) {}
    try { unsubGrocery(); } catch (e) {}
  };
};

/**
 * 6. Real-time Listener for Rider's Assigned Orders & Rides
 */
export const listenToRiderAssignedOrders = (riderId, callback) => {
  if (!riderId) {
    callback([]);
    return () => {};
  }

  let ordersList = [];
  let taxiList = [];

  const emitAssigned = () => {
    const mergedMap = new Map();
    for (const ord of ordersList) {
      mergeOrderIntoCanonicalMap(mergedMap, ord);
    }
    for (const ride of taxiList) {
      if (ride && (ride.id || ride.orderId)) {
        const canonicalKey = getCanonicalOrderId(ride.id || ride.orderId);
        const existing = mergedMap.get(canonicalKey);
        mergedMap.set(canonicalKey, { serviceType: SERVICE_TYPE.RIDE_BOOKING, ...(existing || {}), ...ride, id: canonicalKey, orderId: canonicalKey, serviceType: SERVICE_TYPE.RIDE_BOOKING });
      }
    }
    const combined = Array.from(mergedMap.values());
    combined.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    callback(combined);
  };

  let unsubOrders = () => {};
  let unsubTaxi = () => {};

  if (db) {
    try {
      const colRef = collection(db, 'orders');
      const q = query(colRef, where('riderId', '==', riderId));
      unsubOrders = onSnapshot(q, (snap) => {
        ordersList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        emitAssigned();
      }, (err) => {
        console.warn('[NammaMayur Firebase] Rider orders listener notice:', err?.message);
      });
    } catch (e) {}

    try {
      const taxiRef = collection(db, 'taxiRides');
      const qTaxi = query(taxiRef, where('driverId', '==', riderId));
      unsubTaxi = onSnapshot(qTaxi, (snap) => {
        taxiList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        emitAssigned();
      }, (err) => {
        console.warn('[NammaMayur Firebase] Driver taxi listener notice:', err?.message);
      });
    } catch (e) {}
  }

  return () => {
    try { unsubOrders(); } catch (e) {}
    try { unsubTaxi(); } catch (e) {}
  };
};

/**
 * 7. Real-time Listener for Customer Orders, Rides & Requests
 */
export const listenToCustomerOrders = (customerId, callback) => {
  if (!customerId) {
    callback([]);
    return () => {};
  }

  let ordersList = [];
  let taxiList = [];
  let groceryList = [];

  const emitCustomerTransactions = () => {
    const mergedMap = new Map();
    for (const ord of ordersList) {
      mergeOrderIntoCanonicalMap(mergedMap, ord);
    }
    for (const ride of taxiList) {
      if (ride && (ride.id || ride.orderId)) {
        const canonicalKey = getCanonicalOrderId(ride.id || ride.orderId);
        const existing = mergedMap.get(canonicalKey);
        mergedMap.set(canonicalKey, { serviceType: SERVICE_TYPE.RIDE_BOOKING, ...(existing || {}), ...ride, id: canonicalKey, orderId: canonicalKey, serviceType: SERVICE_TYPE.RIDE_BOOKING });
      }
    }
    for (const req of groceryList) {
      if (req && (req.id || req.orderId)) {
        const canonicalKey = getCanonicalOrderId(req.id || req.orderId);
        const existing = mergedMap.get(canonicalKey);
        mergedMap.set(canonicalKey, { serviceType: SERVICE_TYPE.GROCERY_REQUEST, ...(existing || {}), ...req, id: canonicalKey, orderId: canonicalKey, serviceType: SERVICE_TYPE.GROCERY_REQUEST });
      }
    }
    const combined = Array.from(mergedMap.values());
    combined.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    callback(combined);
  };

  let unsubOrders = () => {};
  let unsubTaxi = () => {};
  let unsubGrocery = () => {};

  if (db) {
    try {
      const colRef = collection(db, 'orders');
      const qOrders = query(colRef, where('customerId', '==', customerId));
      unsubOrders = onSnapshot(qOrders, (snap) => {
        ordersList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        emitCustomerTransactions();
      }, (err) => {
        console.warn('[NammaMayur Firebase] Customer orders listener notice:', err?.message);
      });
    } catch (e) {}

    try {
      const taxiRef = collection(db, 'taxiRides');
      const qTaxi = query(taxiRef, where('customerId', '==', customerId));
      unsubTaxi = onSnapshot(qTaxi, (snap) => {
        taxiList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        emitCustomerTransactions();
      }, (err) => {
        console.warn('[NammaMayur Firebase] Customer taxi listener notice:', err?.message);
      });
    } catch (e) {}

    try {
      const groceryRef = collection(db, 'groceryRequests');
      const qGroc = query(groceryRef, where('customerId', '==', customerId));
      unsubGrocery = onSnapshot(qGroc, (snap) => {
        groceryList = snap.docs.map(d => ({ id: d.id, ...d.data() }));
        emitCustomerTransactions();
      }, (err) => {
        console.warn('[NammaMayur Firebase] Customer grocery listener notice:', err?.message);
      });
    } catch (e) {}
  }

  return () => {
    try { unsubOrders(); } catch (e) {}
    try { unsubTaxi(); } catch (e) {}
    try { unsubGrocery(); } catch (e) {}
  };
};

/**
 * 8. Admin Confirms Grocery Price Quote & Fulfills
 * Handles item price calculation, fees breakdown, and transitions grocery request / order into quote_ready state
 */
export async function confirmGroceryPriceAndFulfill(orderId, quoteData, adminId = 'admin_system', adminName = 'Admin Operations') {
  if (!orderId) throw new Error('Order ID is required');

  const cleanId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : orderId;
  const canonicalId = getCanonicalOrderId(cleanId);
  const strippedId = typeof cleanId === 'string' ? cleanId.replace(/^#/, '') : cleanId;

  const now = new Date().toISOString();
  let itemPrice = 0;
  let serviceFee = 20;
  let deliveryFee = 30;
  let discount = 0;
  let itemsBreakdown = [];
  let notes = '';

  if (typeof quoteData === 'number') {
    itemPrice = quoteData;
  } else if (typeof quoteData === 'object' && quoteData !== null) {
    itemPrice = parseFloat(quoteData.itemPrice || quoteData.itemsTotal || 0) || 0;
    serviceFee = parseFloat(quoteData.serviceFee !== undefined ? quoteData.serviceFee : 20) || 0;
    deliveryFee = parseFloat(quoteData.deliveryFee !== undefined ? quoteData.deliveryFee : 30) || 0;
    discount = parseFloat(quoteData.discount || 0) || 0;
    itemsBreakdown = Array.isArray(quoteData.items) ? quoteData.items : [];
    notes = quoteData.notes || '';
  }

  const grandTotal = Math.max(0, itemPrice + serviceFee + deliveryFee - discount);

  const quote = {
    itemPrice,
    serviceFee,
    deliveryFee,
    discount,
    total: grandTotal,
    items: itemsBreakdown,
    notes,
    quotedAt: now,
    quotedBy: adminId,
    quotedByName: adminName,
  };

  const updates = {
    quote,
    confirmedPrice: grandTotal,
    totalAmount: grandTotal,
    billingSnapshot: createOrderBillingSnapshot('GROCERY_REQUEST', {
      baseAmount: itemPrice,
      itemTotal: itemPrice,
      serviceFee,
      deliveryCharge: deliveryFee,
      discount,
      total: grandTotal,
      grandTotal,
    }),
    status: GROCERY_STATUS.QUOTE_READY, // 'quote_ready'
    adminQuotedAt: now,
    updatedAt: now,
    [`timeline.${GROCERY_STATUS.QUOTE_READY}`]: now,
  };

  if (itemsBreakdown.length > 0) {
    updates.itemsList = itemsBreakdown;
  }

  if (db) {
    try {
      let orderTargetId = cleanId;
      let snap = await getDoc(doc(db, 'orders', cleanId));
      if (snap.exists()) orderTargetId = snap.id;
      else if (canonicalId && canonicalId !== cleanId) {
        snap = await getDoc(doc(db, 'orders', canonicalId));
        if (snap.exists()) orderTargetId = snap.id;
      }
      await setDoc(doc(db, 'orders', orderTargetId), updates, { merge: true });
    } catch (e) {
      console.warn('[confirmGroceryPriceAndFulfill orders write notice]:', e?.message);
    }

    try {
      let grocTargetId = cleanId;
      let snap = await getDoc(doc(db, 'groceryRequests', cleanId));
      if (snap.exists()) grocTargetId = snap.id;
      else if (canonicalId && canonicalId !== cleanId) {
        snap = await getDoc(doc(db, 'groceryRequests', canonicalId));
        if (snap.exists()) grocTargetId = snap.id;
      } else if (strippedId && strippedId !== cleanId) {
        snap = await getDoc(doc(db, 'groceryRequests', strippedId));
        if (snap.exists()) grocTargetId = snap.id;
      }
      await setDoc(doc(db, 'groceryRequests', grocTargetId), updates, { merge: true });
    } catch (e) {
      console.warn('[confirmGroceryPriceAndFulfill groceryRequests write notice]:', e?.message);
    }
  }

  // Update in-memory store
  const idx = localOrdersStore.findIndex(o => o.id === cleanId || o.orderId === cleanId || o.id === canonicalId || o.orderId === canonicalId);
  if (idx !== -1) {
    localOrdersStore[idx] = { ...localOrdersStore[idx], ...updates };
  } else {
    localOrdersStore.unshift({ id: canonicalId || cleanId, orderId: canonicalId || cleanId, ...updates });
  }

  // Record immutable audit event
  await recordOrderEvent(orderId, {
    event: 'QUOTE_CALCULATED',
    previousStatus: 'pending_admin_review',
    newStatus: 'quote_ready',
    actorId: adminId,
    actorName: adminName,
    actorRole: 'ADMIN',
    source: 'ADMIN_APP',
    metadata: {
      itemPrice,
      serviceFee,
      deliveryFee,
      discount,
      grandTotal,
      itemCount: itemsBreakdown.length,
      notes,
    },
  });

  // Sync to Customer Notification Center (Quote Ready)
  try {
    const existingOrder = localOrdersStore.find(o => o.id === orderId || o.orderId === orderId);
    const customerId = existingOrder?.customerId || 'cust_guest';
    createCustomerNotification({
      id: `notif_${orderId.replace(/[^a-zA-Z0-9_-]/g, '')}_QUOTE_READY`,
      customerId,
      orderId,
      serviceType: 'GROCERY_REQUEST',
      type: NOTIFICATION_TYPES.GENERAL_CUSTOMER_UPDATE,
      title: '🧺 Personal Shopper Quote Ready',
      message: `Your grocery request quote (₹${grandTotal}) is ready for review. Tap to view item breakdown and confirm order.`,
      icon: '🧺',
      category: 'order',
      deepLink: `/order-tracking/${encodeURIComponent(orderId)}`,
      metadata: { quote, total: grandTotal },
    }).catch(() => {});
  } catch (e) {}

  return { success: true, orderId, quote, grandTotal };
}
