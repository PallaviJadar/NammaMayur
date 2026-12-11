/**
 * NammaMayur — Centralized Production Notification & Realtime Event Engine
 * 
 * Unified architecture serving:
 * - CUSTOMER
 * - RIDER / DRIVER
 * - ADMIN
 * - SUPER_ADMIN
 * 
 * Across ALL 5 services:
 * 1. Food Delivery
 * 2. Local Shops
 * 3. Grocery
 * 4. Personal Shopper
 * 5. Taxi & Rides
 */

let db = null;
let auth = null;
let firestore = null;
let sanitizeFirestoreDocument = (doc) => doc;
let recordAuditEvent = () => {};

try {
  const fbConfig = require('../firebaseConfig');
  db = fbConfig.db || fbConfig.default?.db;
  auth = fbConfig.auth || fbConfig.default?.auth;
  firestore = require('firebase/firestore');
  const sanitizer = require('./firestoreSanitizer');
  if (sanitizer?.sanitizeFirestoreDocument) sanitizeFirestoreDocument = sanitizer.sanitizeFirestoreDocument;
  const audit = require('./auditService');
  if (audit?.recordAuditEvent) recordAuditEvent = audit.recordAuditEvent;
} catch (e) {
  try {
    firestore = require('firebase/firestore');
  } catch (e2) {}
}

if (!db && typeof require !== 'undefined') {
  try {
    const { getApps } = require('firebase/app');
    const { getFirestore } = require('firebase/firestore');
    const { getAuth } = require('firebase/auth');
    const apps = getApps();
    if (apps.length > 0) {
      db = getFirestore(apps[0]);
      auth = getAuth(apps[0]);
    }
  } catch (e) {}
}

function setNotificationServiceDb(customDb, customAuth) {
  if (customDb) db = customDb;
  if (customAuth) auth = customAuth;
}

const {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit: firestoreLimit,
  onSnapshot,
  writeBatch,
} = firestore || {};

// Priority Tiers
const NOTIFICATION_PRIORITY = {
  CRITICAL: 'CRITICAL', // Sound + Vibration + Modal/Popup + Badge (New Order, Assignment, Cancel, Security)
  NORMAL: 'NORMAL',     // In-App Notification + Sound if enabled (Arriving, Arrived, Status Updates)
  SILENT: 'SILENT',     // Silent state sync (GPS telemetry, internal snapshots)
};

// Standardized Unified Event Types
const NOTIFICATION_TYPES = {
  // Lifecycle
  ORDER_PLACED: 'ORDER_PLACED',
  ORDER_CREATED: 'ORDER_CREATED',
  ORDER_ACCEPTED: 'ORDER_ACCEPTED',
  ORDER_CONFIRMED: 'ORDER_CONFIRMED',
  ORDER_PREPARING: 'ORDER_PREPARING',
  ORDER_READY: 'ORDER_READY',
  READY_FOR_PICKUP: 'READY_FOR_PICKUP',
  RIDER_ASSIGNED: 'RIDER_ASSIGNED',
  DRIVER_ASSIGNED: 'DRIVER_ASSIGNED',
  DRIVER_ACCEPTED: 'DRIVER_ACCEPTED',
  DRIVER_ARRIVING: 'DRIVER_ARRIVING',
  DRIVER_ARRIVED: 'DRIVER_ARRIVED',
  OTP_GENERATED: 'OTP_GENERATED',
  OTP_VERIFIED: 'OTP_VERIFIED',
  PASSENGER_OTP_VERIFIED: 'PASSENGER_OTP_VERIFIED',
  OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
  TRIP_STARTED: 'TRIP_STARTED',
  PAYMENT_CONFIRMED: 'PAYMENT_CONFIRMED',
  PAYMENT_SUCCESS: 'PAYMENT_SUCCESS',
  PAYMENT_FAILED: 'PAYMENT_FAILED',
  PAYMENT_INITIATED: 'PAYMENT_INITIATED',
  PAYMENT_REFUNDED: 'PAYMENT_REFUNDED',
  PAYMENT_PENDING: 'PAYMENT_PENDING',
  ORDER_DELIVERED: 'ORDER_DELIVERED',
  DELIVERY_COMPLETED: 'DELIVERY_COMPLETED',
  TRIP_COMPLETED: 'TRIP_COMPLETED',
  RIDE_COMPLETED: 'RIDE_COMPLETED',
  
  // Cancellations & Exceptions
  CUSTOMER_CANCELLED: 'CUSTOMER_CANCELLED',
  ORDER_CANCELLED: 'ORDER_CANCELLED',
  RIDE_CANCELLED: 'RIDE_CANCELLED',
  ADMIN_CANCELLED: 'ADMIN_CANCELLED',
  RIDER_CANCELLED: 'RIDER_CANCELLED',
  RIDER_REJECTED: 'RIDER_REJECTED',
  NO_RIDER_AVAILABLE: 'NO_RIDER_AVAILABLE',
  OTP_LOCKED: 'OTP_LOCKED',
  
  // Merchant Operations
  MERCHANT_OPENED: 'MERCHANT_OPENED',
  MERCHANT_CLOSED: 'MERCHANT_CLOSED',
  MERCHANT_FORCE_OPEN: 'MERCHANT_FORCE_OPEN',
  MERCHANT_FORCE_CLOSE: 'MERCHANT_FORCE_CLOSE',

  // Marketing & System
  BROADCAST: 'BROADCAST',
  PROMOTION: 'PROMOTION',
  OFFER: 'OFFER',
  COUPON: 'COUPON',
  SYSTEM: 'SYSTEM',
  ACCOUNT: 'ACCOUNT',
  SETTLEMENT: 'SETTLEMENT',
  IMPORTANT_ALERT: 'IMPORTANT_ALERT',

  // Fare & Billing
  FARE_ADJUSTED: 'FARE_ADJUSTED',
  WAITING_CHARGE_UPDATED: 'WAITING_CHARGE_UPDATED',
  REFUND_UPDATED: 'REFUND_UPDATED',
  
  // System / General
  GENERAL_UPDATE: 'GENERAL_UPDATE',
};

// Roles
const RECIPIENT_ROLES = {
  CUSTOMER: 'CUSTOMER',
  RIDER: 'RIDER',
  ADMIN: 'ADMIN',
  SUPER_ADMIN: 'SUPER_ADMIN',
};

// In-memory stores & Deduplication Set (1 EVENT = 1 NOTIFICATION = 1 SOUND)
const localCustomerNotifications = new Map();
const localAdminNotifications = [];
const localRiderNotifications = new Map();
const processedEventKeys = new Set();

/**
 * Format timestamp into exact human-readable display:
 * - Today: "08:54:21 PM"
 * - Older: "22 Aug 2026, 08:54:21 PM"
 */
function formatNotificationTime(timestamp) {
  if (!timestamp) return 'Just now';
  const date = new Date(timestamp);
  if (isNaN(date.getTime())) return 'Recently';

  const timeStr = date.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  const now = new Date();
  const isToday =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();

  if (isToday) {
    return timeStr;
  } else {
    const day = date.getDate().toString().padStart(2, '0');
    const month = date.toLocaleString('en-US', { month: 'short' });
    const year = date.getFullYear();
    return `${day} ${month} ${year}, ${timeStr}`;
  }
}

/**
 * Canonical Order ID Formatter
 * Guarantees minimum: #FD123456, #SHOP123456, #GROCERY123456, #PERSONAL123456, #RIDE228201
 */
function formatDisplayOrderId(orderId, serviceType) {
  if (!orderId) return '#ORDER';
  const clean = String(orderId).replace(/^#/, '').trim();
  if (clean.startsWith('FD') || clean.startsWith('SHOP') || clean.startsWith('GROCERY') || clean.startsWith('PERSONAL') || clean.startsWith('RIDE')) {
    return `#${clean}`;
  }
  const cleanService = (serviceType || '').toUpperCase();
  if (cleanService.includes('TAXI') || cleanService.includes('RIDE')) {
    return `#RIDE_${clean.slice(-6).toUpperCase()}`;
  }
  if (cleanService.includes('GROCERY_REQUEST') || cleanService.includes('PERSONAL')) {
    return `#PERSONAL_${clean.slice(-6).toUpperCase()}`;
  }
  if (cleanService.includes('GROCERY')) {
    return `#GROCERY_${clean.slice(-6).toUpperCase()}`;
  }
  if (cleanService.includes('SHOP')) {
    return `#SHOP_${clean.slice(-6).toUpperCase()}`;
  }
  return `#FD_${clean.slice(-6).toUpperCase()}`;
}

/**
 * Deterministic Idempotency Key Generator
 */
function getEventDedupeKey(orderId, recipientRole, eventType, extraSuffix = '') {
  const cleanId = String(orderId || 'GEN').replace(/[^a-zA-Z0-9_-]/g, '');
  return `evt_${cleanId}_${recipientRole}_${eventType}${extraSuffix ? '_' + extraSuffix : ''}`;
}

/**
 * Checks and marks event idempotency to prevent duplicate notifications & sounds.
 */
function isDuplicateEvent(orderId, eventType, recipientRole = 'ADMIN', extraSuffix = '') {
  const key = getEventDedupeKey(orderId, recipientRole, eventType, extraSuffix);
  if (processedEventKeys.has(key)) return true;
  processedEventKeys.add(key);
  // Cap set size to prevent memory leaks
  if (processedEventKeys.size > 2000) {
    const it = processedEventKeys.values();
    for (let i = 0; i < 500; i++) {
      processedEventKeys.delete(it.next().value);
    }
  }
  return false;
}

function sanitizeFirestorePayload(obj) {
  return sanitizeFirestoreDocument(obj);
}

// =============================================================================
// 1. CUSTOMER NOTIFICATION CREATOR
// =============================================================================

async function createCustomerNotification(data) {
  if (!data?.customerId) {
    console.warn('[NotificationService] createCustomerNotification missing customerId');
    return null;
  }

  const customerId = data.customerId;
  const orderId = data.orderId || 'GENERAL';
  const eventType = data.eventType || data.type || NOTIFICATION_TYPES.GENERAL_UPDATE;
  const dedupeKey = data.id || data.notificationId || getEventDedupeKey(orderId, RECIPIENT_ROLES.CUSTOMER, eventType, data.dedupeSuffix);

  if (data.id ? processedEventKeys.has(dedupeKey) : isDuplicateEvent(orderId, eventType, RECIPIENT_ROLES.CUSTOMER, data.dedupeSuffix)) {
    return { id: dedupeKey, deduplicated: true };
  }

  const nowIso = new Date().toISOString();
  const cleanOrderId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : orderId;

  const notificationDoc = {
    id: dedupeKey,
    notificationId: dedupeKey,
    recipientId: customerId,
    recipientType: RECIPIENT_ROLES.CUSTOMER,
    recipientRole: RECIPIENT_ROLES.CUSTOMER,
    customerId,
    userId: customerId, // Firestore rules dual-compat
    orderId: cleanOrderId,
    paymentId: data.paymentId || null,
    serviceType: data.serviceType || 'FOOD_ORDER',
    category: data.category || (data.eventType || 'ORDER'),
    eventType,
    type: eventType,
    title: data.title || 'NammaMayur Update',
    body: data.body || data.message || 'You have an update on your order.',
    message: data.body || data.message || 'You have an update on your order.',
    imageUrl: data.imageUrl || data.image || '',
    image: data.imageUrl || data.image || '',
    icon: data.icon || '🔔',
    priority: data.priority || NOTIFICATION_PRIORITY.NORMAL,
    soundRequired: data.soundRequired !== undefined ? data.soundRequired : (data.priority === NOTIFICATION_PRIORITY.CRITICAL),
    vibrationRequired: data.vibrationRequired !== undefined ? data.vibrationRequired : (data.priority === NOTIFICATION_PRIORITY.CRITICAL),
    isRead: false,
    read: false,
    readAt: null,
    deleted: false,
    createdAt: data.createdAt || nowIso,
    updatedAt: nowIso,
    deepLink: data.deepLink || `/order-tracking/${encodeURIComponent(cleanOrderId)}`,
    metadata: data.metadata || {},
  };

  // Update in-memory
  const existingList = localCustomerNotifications.get(customerId) || [];
  const idx = existingList.findIndex((n) => n.id === dedupeKey);
  if (idx !== -1) {
    existingList[idx] = { ...existingList[idx], ...notificationDoc };
  } else {
    existingList.unshift(notificationDoc);
  }
  localCustomerNotifications.set(customerId, existingList);

  // Write to Firestore if authenticated
  if (db && auth?.currentUser) {
    try {
      await setDoc(doc(db, 'notifications', dedupeKey), sanitizeFirestorePayload(notificationDoc), { merge: true });
    } catch (err) {
      console.warn('[NotificationService] Customer notification write notice:', err?.message);
    }
  }

  return notificationDoc;
}

// =============================================================================
// 2. RIDER / DRIVER NOTIFICATION CREATOR
// =============================================================================

async function createRiderNotification(data) {
  if (!data?.riderId) {
    console.warn('[NotificationService] createRiderNotification missing riderId');
    return null;
  }

  const riderId = data.riderId;
  const orderId = data.orderId || 'GENERAL';
  const eventType = data.eventType || data.type || NOTIFICATION_TYPES.RIDER_ASSIGNED;
  const dedupeKey = data.id || data.notificationId || getEventDedupeKey(orderId, RECIPIENT_ROLES.RIDER, eventType, data.dedupeSuffix);

  if (data.id ? processedEventKeys.has(dedupeKey) : isDuplicateEvent(orderId, eventType, RECIPIENT_ROLES.RIDER, data.dedupeSuffix)) {
    return { id: dedupeKey, deduplicated: true };
  }

  const nowIso = new Date().toISOString();
  const cleanOrderId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : orderId;

  const rawMetadata = { ...(data.metadata || {}) };
  // Plaintext OTP is NEVER passed to Rider notification
  delete rawMetadata.otp;
  delete rawMetadata.deliveryOtp;

  const notificationDoc = {
    id: dedupeKey,
    notificationId: dedupeKey,
    recipientId: riderId,
    recipientType: RECIPIENT_ROLES.RIDER,
    recipientRole: RECIPIENT_ROLES.RIDER,
    riderId,
    userId: riderId,
    orderId: cleanOrderId,
    settlementId: data.settlementId || null,
    paymentId: data.paymentId || null,
    serviceType: data.serviceType || 'FOOD_ORDER',
    category: data.category || (data.eventType || 'OPERATIONAL'),
    eventType,
    type: eventType,
    title: data.title || '🛵 New Assignment',
    body: data.body || data.message || 'You have received a new assignment.',
    message: data.body || data.message || 'You have received a new assignment.',
    imageUrl: data.imageUrl || data.image || '',
    image: data.imageUrl || data.image || '',
    icon: data.icon || '🛵',
    priority: data.priority || NOTIFICATION_PRIORITY.CRITICAL,
    soundRequired: data.soundRequired !== undefined ? data.soundRequired : true,
    vibrationRequired: data.vibrationRequired !== undefined ? data.vibrationRequired : true,
    isRead: false,
    read: false,
    readAt: null,
    deleted: false,
    createdAt: data.createdAt || nowIso,
    updatedAt: nowIso,
    deepLink: data.deepLink || `/active-delivery`,
    metadata: rawMetadata,
  };

  // Update in-memory
  const existingRiderList = localRiderNotifications.get(riderId) || [];
  const rIdx = existingRiderList.findIndex((n) => n.id === dedupeKey);
  if (rIdx !== -1) {
    existingRiderList[rIdx] = { ...existingRiderList[rIdx], ...notificationDoc };
  } else {
    existingRiderList.unshift(notificationDoc);
  }
  localRiderNotifications.set(riderId, existingRiderList);

  // Write to notifications collection (scoped with recipientId)
  if (db && auth?.currentUser) {
    try {
      await setDoc(doc(db, 'notifications', dedupeKey), sanitizeFirestorePayload(notificationDoc), { merge: true });
    } catch (err) {
      console.warn('[NotificationService] Rider notification write notice:', err?.message);
    }
  }

  return notificationDoc;
}

// =============================================================================
// 3. ADMIN & SUPER ADMIN NOTIFICATION CREATOR
// =============================================================================

async function createAdminNotification(data) {
  const orderId = data.orderId || 'GENERAL';
  const eventType = data.eventType || data.type || NOTIFICATION_TYPES.ORDER_CREATED;
  const role = data.recipientRole || RECIPIENT_ROLES.ADMIN;
  const dedupeKey = data.id || data.notificationId || getEventDedupeKey(orderId, role, eventType, data.dedupeSuffix);

  if (data.id ? processedEventKeys.has(dedupeKey) : isDuplicateEvent(orderId, eventType, role, data.dedupeSuffix)) {
    return { id: dedupeKey, deduplicated: true };
  }

  const nowIso = new Date().toISOString();
  const cleanOrderId = typeof orderId === 'string' ? decodeURIComponent(orderId).trim() : orderId;

  const rawMetadata = { ...(data.metadata || {}) };
  // Plaintext OTP is NEVER stored in Admin notifications
  delete rawMetadata.otp;
  delete rawMetadata.deliveryOtp;

  const notificationDoc = {
    id: dedupeKey,
    notificationId: dedupeKey,
    recipientRole: role,
    orderId: cleanOrderId,
    serviceType: data.serviceType || 'GENERAL',
    category: data.category || (data.eventType || 'ADMIN_ALERT'),
    eventType,
    type: eventType,
    title: data.title || 'Operational Alert',
    body: data.body || data.message || 'New order / event requiring attention.',
    message: data.body || data.message || 'New order / event requiring attention.',
    imageUrl: data.imageUrl || data.image || '',
    image: data.imageUrl || data.image || '',
    icon: data.icon || '🔔',
    priority: data.priority || NOTIFICATION_PRIORITY.CRITICAL,
    soundRequired: data.soundRequired !== undefined ? data.soundRequired : true,
    vibrationRequired: data.vibrationRequired !== undefined ? data.vibrationRequired : true,
    isRead: false,
    read: false,
    readAt: null,
    createdAt: data.createdAt || nowIso,
    updatedAt: nowIso,
    deepLink: data.deepLink || `/order-detail/${encodeURIComponent(cleanOrderId)}`,
    metadata: rawMetadata,
  };

  localAdminNotifications.unshift(notificationDoc);
  if (localAdminNotifications.length > 200) localAdminNotifications.pop();

  if (db && auth?.currentUser) {
    try {
      await setDoc(doc(db, 'admin_notifications', dedupeKey), sanitizeFirestorePayload(notificationDoc), { merge: true });
    } catch (err) {
      console.warn('[NotificationService] Admin notification write notice:', err?.message);
    }
  }

  // Trigger Android OS System Tray Notification on Native Mobile
  try {
    let Notifications = null;
    try {
      Notifications = require('expo-notifications');
    } catch (e) {}

    if (Notifications && typeof Notifications.scheduleNotificationAsync === 'function') {
      Notifications.scheduleNotificationAsync({
        identifier: dedupeKey,
        content: {
          title: notificationDoc.title,
          body: notificationDoc.body,
          sound: notificationDoc.soundRequired ? 'ring.wav' : undefined,
          vibrate: notificationDoc.vibrationRequired ? [0, 500, 250, 500] : undefined,
          data: {
            orderId: cleanOrderId,
            deepLink: notificationDoc.deepLink,
            type: eventType,
          },
        },
        trigger: null,
      }).catch((err) => console.warn('[NotificationService] scheduleNotificationAsync notice:', err?.message));
    }
  } catch (err) {
    // Non-fatal fallback
  }

  return notificationDoc;
}

// =============================================================================
// 4. CENTRALIZED GLOBAL EVENT DISPATCHER
// =============================================================================

/**
 * Dispatches an authoritative platform event to Customer, Rider, Admin, and Super Admin.
 * Handles deduplication, exact ID formatting, metadata hygiene, and audit recording.
 */
async function dispatchGlobalNotificationEvent({
  orderData,
  eventType,
  actor = { id: 'SYSTEM', role: 'SYSTEM', name: 'System' },
  extraData = {},
}) {
  if (!orderData) return null;

  const rawOrderId = orderData.orderId || orderData.id || '#ORDER';
  const serviceType = orderData.serviceType || 'FOOD_ORDER';
  const displayId = formatDisplayOrderId(rawOrderId, serviceType);
  const customerId = orderData.customerId;
  const riderId = orderData.riderId || orderData.driverId || extraData.riderId || extraData.driverId;
  const customerName = orderData.customerName || orderData.customer || 'Customer';
  const customerPhone = orderData.customerPhone || orderData.phone || '';
  const pickup = orderData.pickupAddress || orderData.restaurantName || orderData.merchantName || 'Pickup Location';
  const drop = orderData.dropAddress || orderData.deliveryAddress || 'Delivery Address';
  const vehicleType = orderData.vehicleType || extraData.vehicleType || 'BIKE';
  const vehicleNumber = orderData.vehicleNumber || extraData.vehicleNumber || '';
  const fare = orderData.finalFare || orderData.estimatedFare || orderData.totalAmount || orderData.amount || 0;

  const isRide = serviceType === 'RIDE_BOOKING' || serviceType === 'TAXI_RIDES' || !!orderData.vehicleType;
  const isGrocery = serviceType === 'GROCERY_ORDER';
  const isPersonalShopper = serviceType === 'GROCERY_REQUEST';
  const isShop = serviceType === 'SHOP_ORDER';

  let customerNotif = null;
  let riderNotif = null;
  let adminNotif = null;
  let auditEventType = 'NOTIFICATION_SENT';

  switch (eventType) {
    case NOTIFICATION_TYPES.ORDER_CREATED:
    case NOTIFICATION_TYPES.ORDER_PLACED: {
      auditEventType = 'NEW_ORDER_ALERT_SENT';

      // 1. Admin Alert (Critical)
      const serviceLabel = isRide ? '🚕 NEW TAXI RIDE' : isPersonalShopper ? '🧺 NEW PERSONAL SHOPPER REQUEST' : isGrocery ? '🛒 NEW GROCERY ORDER' : isShop ? '🏪 NEW SHOP ORDER' : '🍔 NEW FOOD ORDER';
      adminNotif = await createAdminNotification({
        orderId: rawOrderId,
        serviceType,
        eventType: NOTIFICATION_TYPES.ORDER_CREATED,
        title: serviceLabel,
        message: isRide
          ? `Ride: ${displayId}\nCustomer: ${customerName}\nPickup: ${pickup}\nDrop: ${drop}\nVehicle: ${vehicleType}\nEstimated Fare: ₹${fare}`
          : `Order: ${displayId}\nCustomer: ${customerName}\nPickup: ${pickup}\nDelivery: ${drop}\nAmount: ₹${fare}`,
        priority: NOTIFICATION_PRIORITY.CRITICAL,
        metadata: { displayId, customerName, customerPhone, pickup, drop, fare, vehicleType },
      });

      // 2. Customer Confirmation
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.ORDER_PLACED,
          title: isRide ? '🚕 Ride Requested' : '📦 Order Placed Successfully',
          message: isRide
            ? `Your ride request ${displayId} is placed. Admin is assigning a driver.`
            : `Your order ${displayId} has been received and is awaiting confirmation.`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.ORDER_ACCEPTED:
    case NOTIFICATION_TYPES.ORDER_CONFIRMED: {
      auditEventType = 'ORDER_CONFIRMED_ALERT_SENT';
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.ORDER_ACCEPTED,
          title: '✅ Order Confirmed',
          message: `Your order ${displayId} has been accepted and confirmed.`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.ORDER_PREPARING: {
      auditEventType = 'ORDER_PREPARING_ALERT_SENT';
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.ORDER_PREPARING,
          title: '🍳 Preparing Your Order',
          message: `Your order ${displayId} is currently being prepared.`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.READY_FOR_PICKUP:
    case NOTIFICATION_TYPES.ORDER_READY: {
      auditEventType = 'READY_FOR_PICKUP_ALERT_SENT';
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.READY_FOR_PICKUP,
          title: '📦 Order Ready',
          message: `Your order ${displayId} is prepared and ready for pickup.`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      if (riderId) {
        riderNotif = await createRiderNotification({
          riderId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.READY_FOR_PICKUP,
          title: '📍 Ready for Pickup',
          message: `Order ${displayId} is ready at ${pickup}. Please proceed to collect.`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.RIDER_ASSIGNED:
    case NOTIFICATION_TYPES.DRIVER_ASSIGNED: {
      auditEventType = 'RIDER_ASSIGNMENT_ALERT_SENT';
      const riderName = extraData.riderName || orderData.riderName || orderData.driverName || 'Delivery Partner';

      // 1. Rider Assignment Alert (Critical)
      if (riderId) {
        const isMeat = serviceType === 'MEAT_AND_EGGS' || serviceType === 'MEAT_EGGS';
        const isParcel = serviceType === 'PICKUP_DROP' || serviceType === 'PARCEL_DELIVERY' || serviceType === 'PARCEL';
        const isGrocery = serviceType === 'GROCERY_ORDER' || serviceType === 'GROCERY_REQUEST' || serviceType === 'GROCERY';
        const isShop = serviceType === 'SHOP_ORDER' || serviceType === 'SHOP';

        const assignmentTitle = isRide
          ? '🚕 NEW TAXI RIDE ASSIGNMENT'
          : isMeat
          ? '🥩 NEW CHICKEN & MUTTON DELIVERY ASSIGNMENT'
          : isParcel
          ? '📦 NEW PARCEL DELIVERY ASSIGNMENT'
          : isGrocery
          ? '🛒 NEW GROCERY DELIVERY ASSIGNMENT'
          : isShop
          ? '🏪 NEW LOCAL SHOP ASSIGNMENT'
          : '🍔 NEW DELIVERY ASSIGNMENT';

        riderNotif = await createRiderNotification({
          riderId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.RIDER_ASSIGNED,
          title: assignmentTitle,
          message: isRide
            ? `Ride: ${displayId}\nPassenger: ${customerName}\nPickup: ${pickup}\nDestination: ${drop}\nVehicle: ${vehicleType} ${vehicleNumber}\nEstimated Fare: ₹${fare}`
            : `Order: ${displayId}\nPickup: ${pickup}\nCustomer: ${customerName}\nDelivery Area: ${drop}\nFee: ₹${fare}`,
          priority: NOTIFICATION_PRIORITY.CRITICAL,
          metadata: { displayId, customerName, customerPhone, pickup, drop, fare, vehicleType, vehicleNumber },
        });
      }

      // 2. Customer Notification
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.RIDER_ASSIGNED,
          title: isRide ? '🚕 Driver Assigned' : '🛵 Delivery Partner Assigned',
          message: `${riderName} ${vehicleNumber ? `(${vehicleNumber}) ` : ''}has been assigned to your ${isRide ? 'ride' : 'order'} ${displayId}.`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.DRIVER_ARRIVING: {
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.DRIVER_ARRIVING,
          title: isRide ? '🚕 Driver is Arriving' : '🛵 Delivery Partner Arriving',
          message: isRide ? `Your driver is arriving at ${pickup}.` : `Your order ${displayId} is arriving shortly.`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.DRIVER_ARRIVED: {
      auditEventType = 'DRIVER_ARRIVED_ALERT_SENT';
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.DRIVER_ARRIVED,
          title: isRide ? '🚕 Driver Has Arrived' : '🛵 Delivery Partner at Location',
          message: isRide
            ? `Your driver has arrived at ${pickup}. Please board and provide the 4-digit PIN.`
            : `Your delivery partner has arrived with order ${displayId}.`,
          priority: NOTIFICATION_PRIORITY.CRITICAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.OTP_GENERATED: {
      auditEventType = 'OTP_NOTIFICATION_SENT';
      const otpCode = extraData.otpCode || orderData.deliveryOtp || orderData.otp?.code;
      if (customerId && otpCode) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.OTP_GENERATED,
          title: isRide ? '🚕 Passenger Verification Code' : '🔐 Delivery Verification Code',
          message: isRide
            ? `Your 4-digit code for Ride ${displayId} is: ${otpCode}\n"Share this code with your driver only when boarding."`
            : `Your 4-digit code for Order ${displayId} is: ${otpCode}\n"Share this code with your delivery partner when receiving your items."`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
          metadata: { otp: otpCode, displayId },
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.OTP_VERIFIED:
    case NOTIFICATION_TYPES.PASSENGER_OTP_VERIFIED: {
      auditEventType = 'OTP_VERIFIED_ALERT_SENT';
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.OTP_VERIFIED,
          title: isRide ? '✓ Passenger Verified' : '✓ Delivery Verified',
          message: `Verification complete for ${displayId} at ${formatNotificationTime(new Date())}.`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.CUSTOMER_CANCELLED: {
      auditEventType = 'CUSTOMER_CANCELLATION_ALERT_SENT';
      const cancelReason = extraData.cancelReason || orderData.cancelReason || 'Cancelled by customer';

      // 1. Admin Alert (Critical)
      adminNotif = await createAdminNotification({
        orderId: rawOrderId,
        serviceType,
        eventType: NOTIFICATION_TYPES.CUSTOMER_CANCELLED,
        title: `🚨 CUSTOMER CANCELLED ${displayId}`,
        message: `Order: ${displayId}\nCustomer: ${customerName}\nReason: ${cancelReason}\nTime: ${formatNotificationTime(new Date())}`,
        priority: NOTIFICATION_PRIORITY.CRITICAL,
      });

      // 2. Rider Alert if assigned (Critical)
      if (riderId) {
        riderNotif = await createRiderNotification({
          riderId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.CUSTOMER_CANCELLED,
          title: `🚫 Assignment Cancelled: ${displayId}`,
          message: `Customer ${customerName} has cancelled this order. You are now free for new assignments.`,
          priority: NOTIFICATION_PRIORITY.CRITICAL,
        });
      }

      // 3. Customer Confirmation
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.CUSTOMER_CANCELLED,
          title: '✓ Cancellation Confirmed',
          message: `Your ${isRide ? 'ride' : 'order'} ${displayId} was cancelled successfully.`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.ADMIN_CANCELLED: {
      auditEventType = 'ADMIN_CANCELLATION_ALERT_SENT';
      const cancelReason = extraData.cancelReason || 'Cancelled by Admin Operations';

      // 1. Customer Alert
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.ADMIN_CANCELLED,
          title: `🚫 ${isRide ? 'Ride' : 'Order'} Cancelled by Admin`,
          message: `Your ${isRide ? 'ride' : 'order'} ${displayId} was cancelled. Reason: ${cancelReason}`,
          priority: NOTIFICATION_PRIORITY.CRITICAL,
        });
      }

      // 2. Rider Alert if assigned
      if (riderId) {
        riderNotif = await createRiderNotification({
          riderId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.ADMIN_CANCELLED,
          title: `🚫 Assignment Cancelled: ${displayId}`,
          message: `Admin cancelled order ${displayId}. Reason: ${cancelReason}`,
          priority: NOTIFICATION_PRIORITY.CRITICAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.RIDER_CANCELLED:
    case NOTIFICATION_TYPES.RIDER_REJECTED: {
      auditEventType = 'RIDER_REJECTION_ALERT_SENT';
      const reason = extraData.cancelReason || extraData.reason || 'Rider declined or cancelled';

      // 1. Admin Alert
      adminNotif = await createAdminNotification({
        orderId: rawOrderId,
        serviceType,
        eventType: NOTIFICATION_TYPES.RIDER_CANCELLED,
        title: `⚠️ RIDER CANCELLED/DECLINED: ${displayId}`,
        message: `Order: ${displayId}\nRider: ${orderData.riderName || 'Rider'}\nReason: ${reason}\nImmediate reassignment required.`,
        priority: NOTIFICATION_PRIORITY.CRITICAL,
      });

      // 2. Customer Notification
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.RIDER_CANCELLED,
          title: '🔄 Searching for Another Partner',
          message: `Your previous driver was unavailable. We are finding another partner for ${displayId}.`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.PAYMENT_CONFIRMED:
    case NOTIFICATION_TYPES.PAYMENT_SUCCESS: {
      auditEventType = 'PAYMENT_SUCCESS_ALERT_SENT';
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          paymentId: extraData.paymentId || orderData.paymentId,
          eventType: NOTIFICATION_TYPES.PAYMENT_SUCCESS,
          title: '💳 Payment Successful',
          message: `Payment of ₹${fare} for ${displayId} received successfully.`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.PAYMENT_FAILED: {
      auditEventType = 'PAYMENT_FAILED_ALERT_SENT';
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          paymentId: extraData.paymentId || orderData.paymentId,
          eventType: NOTIFICATION_TYPES.PAYMENT_FAILED,
          title: '❌ Payment Failed',
          message: `Payment for ${displayId} could not be completed. Please retry.`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.PAYMENT_REFUNDED: {
      auditEventType = 'PAYMENT_REFUNDED_ALERT_SENT';
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          paymentId: extraData.paymentId || orderData.paymentId,
          eventType: NOTIFICATION_TYPES.PAYMENT_REFUNDED,
          title: '↩️ Refund Processed',
          message: `A refund of ₹${fare} for ${displayId} has been initiated.`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.FARE_ADJUSTED: {
      auditEventType = 'FARE_ADJUSTED_ALERT_SENT';
      const newFare = extraData.finalFare || fare;
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.FARE_ADJUSTED,
          title: '💰 Fare Updated',
          message: `The fare for ${displayId} was adjusted to ₹${newFare}. Reason: ${extraData.reason || 'Admin Adjustment'}`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.OUT_FOR_DELIVERY:
    case 'out_for_delivery': {
      auditEventType = 'OUT_FOR_DELIVERY_ALERT_SENT';
      const isMeat = serviceType === 'MEAT_AND_EGGS' || serviceType === 'MEAT_EGGS';
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.OUT_FOR_DELIVERY,
          title: isMeat ? '🥩 Out for Delivery' : (isRide ? '🚕 On the Way' : '🛵 Out for Delivery'),
          message: isMeat
            ? 'Your Chicken & Mutton order is out for delivery.'
            : (isRide ? `Your ride ${displayId} is in progress.` : `Your order ${displayId} is on the way.`),
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    case NOTIFICATION_TYPES.DELIVERY_COMPLETED:
    case NOTIFICATION_TYPES.ORDER_DELIVERED:
    case NOTIFICATION_TYPES.TRIP_COMPLETED:
    case NOTIFICATION_TYPES.RIDE_COMPLETED: {
      auditEventType = 'COMPLETION_ALERT_SENT';
      const isMeat = serviceType === 'MEAT_AND_EGGS' || serviceType === 'MEAT_EGGS';
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType: NOTIFICATION_TYPES.ORDER_DELIVERED,
          title: isRide ? '🏁 Trip Completed' : (isMeat ? '🥩 Chicken & Mutton Order Delivered' : '🎉 Order Delivered'),
          message: isMeat
            ? `Your Chicken & Mutton order ${displayId} was delivered successfully.`
            : `Thank you for choosing NammaMayur! ${displayId} was completed at ${formatNotificationTime(new Date())}.`,
          priority: NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      break;
    }

    default: {
      if (customerId) {
        customerNotif = await createCustomerNotification({
          customerId,
          orderId: rawOrderId,
          serviceType,
          eventType,
          title: extraData.title || '📦 Order Update',
          message: extraData.message || `Status update for ${displayId}`,
          priority: extraData.priority || NOTIFICATION_PRIORITY.NORMAL,
        });
      }
      if (riderId && (extraData.notifyRider || extraData.forRider)) {
        riderNotif = await createRiderNotification({
          riderId,
          orderId: rawOrderId,
          serviceType,
          eventType,
          title: extraData.title || '🛵 Operational Update',
          message: extraData.message || `Update on ${displayId}`,
          priority: extraData.priority || NOTIFICATION_PRIORITY.NORMAL,
        });
      }
    }
  }

  // Record immutable audit event
  await recordAuditEvent({
    eventType: auditEventType,
    orderId: rawOrderId,
    serviceType,
    actorId: actor.id || 'SYSTEM',
    actorRole: actor.role || 'SYSTEM',
    actorName: actor.name || 'System',
    targetId: customerId || riderId || null,
    targetRole: customerId ? 'CUSTOMER' : riderId ? 'RIDER' : 'ADMIN',
    channel: 'IN_APP',
    soundPlayed: !!(adminNotif?.soundRequired || riderNotif?.soundRequired || customerNotif?.soundRequired),
    metadata: {
      displayId,
      eventType,
      hasAdminNotif: !!adminNotif,
      hasRiderNotif: !!riderNotif,
      hasCustomerNotif: !!customerNotif,
    },
  });

  return { customerNotif, riderNotif, adminNotif };
}

// =============================================================================
// 5. REALTIME LISTENERS & READ/UNREAD MANAGEMENT
// =============================================================================

/**
 * Realtime listener for Admin Notifications
 */
function listenToAdminNotifications(callback, limitCount = 50) {
  if (!db) {
    callback([...localAdminNotifications]);
    return () => {};
  }

  const q = query(
    collection(db, 'admin_notifications'),
    orderBy('createdAt', 'desc'),
    firestoreLimit(limitCount)
  );

  return onSnapshot(
    q,
    (snap) => {
      const notifs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      callback(notifs);
    },
    (err) => {
      console.warn('[NotificationService] listenToAdminNotifications error:', err?.message);
      callback([...localAdminNotifications]);
    }
  );
}

/**
 * Realtime listener for Rider Notifications
 */
function listenToRiderNotifications(riderId, callback) {
  if (!riderId || riderId === 'rider_guest') {
    callback([], { isInitial: false });
    return () => {};
  }

  if (!db) {
    callback(localRiderNotifications.get(riderId) || [], { isInitial: false });
    return () => {};
  }

  try {
    const q = query(
      collection(db, 'notifications'),
      where('recipientId', '==', riderId)
    );

    let isInitial = true;

    return onSnapshot(
      q,
      (snap) => {
        const notifs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        notifs.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        localRiderNotifications.set(riderId, notifs);

        const docChanges = typeof snap.docChanges === 'function' ? snap.docChanges() : [];
        const addedChanges = docChanges
          .filter((c) => c.type === 'added')
          .map((c) => ({ id: c.doc.id, ...c.doc.data() }));
        const modifiedChanges = docChanges
          .filter((c) => c.type === 'modified')
          .map((c) => ({ id: c.doc.id, ...c.doc.data() }));
        const removedChanges = docChanges
          .filter((c) => c.type === 'removed')
          .map((c) => ({ id: c.doc.id, ...c.doc.data() }));

        const metadata = {
          isInitial,
          docChanges,
          added: addedChanges,
          modified: modifiedChanges,
          removed: removedChanges,
          snapshot: snap,
        };

        callback(notifs, metadata);
        isInitial = false;
      },
      (err) => {
        console.warn('[NotificationService] listenToRiderNotifications notice:', err?.message);
        callback(localRiderNotifications.get(riderId) || [], { isInitial: false, error: err });
      }
    );
  } catch (e) {
    console.warn('[NotificationService] listenToRiderNotifications error:', e?.message);
    callback(localRiderNotifications.get(riderId) || [], { isInitial: false, error: e });
    return () => {};
  }
}

/**
 * Realtime listener for Customer Notifications
 */
function listenToCustomerNotifications(customerId, callback) {
  if (!customerId || customerId === 'cust_guest' || customerId === 'guest') {
    callback([], { isInitial: false });
    return () => {};
  }

  if (!db) {
    callback(localCustomerNotifications.get(customerId) || [], { isInitial: false });
    return () => {};
  }

  try {
    const q = query(
      collection(db, 'notifications'),
      where('customerId', '==', customerId)
    );

    let isInitial = true;

    return onSnapshot(
      q,
      (snap) => {
        const notifs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        notifs.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
        localCustomerNotifications.set(customerId, notifs);

        const docChanges = typeof snap.docChanges === 'function' ? snap.docChanges() : [];
        const addedChanges = docChanges
          .filter((c) => c.type === 'added')
          .map((c) => ({ id: c.doc.id, ...c.doc.data() }));
        const modifiedChanges = docChanges
          .filter((c) => c.type === 'modified')
          .map((c) => ({ id: c.doc.id, ...c.doc.data() }));
        const removedChanges = docChanges
          .filter((c) => c.type === 'removed')
          .map((c) => ({ id: c.doc.id, ...c.doc.data() }));

        const metadata = {
          isInitial,
          docChanges,
          added: addedChanges,
          modified: modifiedChanges,
          removed: removedChanges,
          snapshot: snap,
        };

        callback(notifs, metadata);
        isInitial = false;
      },
      (err) => {
        console.warn('[NotificationService] listenToCustomerNotifications notice:', err?.message);
        callback(localCustomerNotifications.get(customerId) || [], { isInitial: false, error: err });
      }
    );
  } catch (e) {
    console.warn('[NotificationService] listenToCustomerNotifications error:', e?.message);
    callback(localCustomerNotifications.get(customerId) || [], { isInitial: false, error: e });
    return () => {};
  }
}

function listenToCustomerUnreadCount(customerId, callback) {
  if (!customerId) {
    callback(0);
    return () => {};
  }
  return listenToCustomerNotifications(customerId, (notifs) => {
    const unread = notifs.filter((n) => !n.isRead && !n.read).length;
    callback(unread);
  });
}

async function markNotificationAsRead(notificationId, targetCollection = 'notifications') {
  if (!notificationId || !db) return;
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, targetCollection, notificationId), {
      isRead: true,
      read: true,
      readAt: nowIso,
      updatedAt: nowIso,
    });
  } catch (e) {
    console.warn('[NotificationService] markNotificationAsRead notice:', e?.message);
  }
}

async function markAllNotificationsAsRead(recipientId, targetCollection = 'notifications', fieldName = 'customerId') {
  if (!recipientId || !db) return;
  const nowIso = new Date().toISOString();
  try {
    const q = query(collection(db, targetCollection), where(fieldName, '==', recipientId));
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    let count = 0;
    snap.forEach((d) => {
      const data = d.data();
      if (!data.isRead && !data.read) {
        batch.update(d.ref, { isRead: true, read: true, readAt: nowIso, updatedAt: nowIso });
        count++;
      }
    });
    if (count > 0) {
      await batch.commit();
    }
  } catch (e) {
    console.warn('[NotificationService] markAllNotificationsAsRead notice:', e?.message);
  }
}

async function markAllAdminNotificationsAsRead() {
  if (!db) return;
  const nowIso = new Date().toISOString();
  try {
    const q = query(collection(db, 'admin_notifications'));
    const snap = await getDocs(q);
    const batch = writeBatch(db);
    let count = 0;
    snap.forEach((d) => {
      const data = d.data();
      if (!data.isRead && !data.read) {
        batch.update(d.ref, { isRead: true, read: true, readAt: nowIso, updatedAt: nowIso });
        count++;
      }
    });
    if (count > 0) {
      await batch.commit();
    }
  } catch (e) {
    console.warn('[NotificationService] markAllAdminNotificationsAsRead notice:', e?.message);
  }
}

async function deleteAdminNotification(notificationId) {
  if (!notificationId) return;
  const idx = localAdminNotifications.findIndex((n) => n.id === notificationId);
  if (idx !== -1) {
    localAdminNotifications.splice(idx, 1);
  }
  if (db) {
    try {
      await deleteDoc(doc(db, 'admin_notifications', notificationId));
    } catch (e) {
      console.warn('[NotificationService] deleteAdminNotification notice:', e?.message);
    }
  }
}

async function deleteCustomerNotification(notificationId, customerId) {
  if (!notificationId) return;
  if (customerId && localCustomerNotifications.has(customerId)) {
    const list = localCustomerNotifications.get(customerId);
    localCustomerNotifications.set(customerId, list.filter((n) => n.id !== notificationId));
  }
  if (db) {
    try {
      await deleteDoc(doc(db, 'notifications', notificationId));
    } catch (e) {}
  }
}

async function deleteRiderNotification(notificationId, riderId) {
  if (!notificationId) return;
  if (riderId && localRiderNotifications.has(riderId)) {
    const list = localRiderNotifications.get(riderId);
    localRiderNotifications.set(riderId, list.filter((n) => n.id !== notificationId));
  }
  if (db) {
    try {
      await deleteDoc(doc(db, 'notifications', notificationId));
    } catch (e) {}
  }
}

async function deleteNotification(notificationId, recipientId) {
  if (!notificationId) return;
  if (recipientId) {
    if (localCustomerNotifications.has(recipientId)) {
      const list = localCustomerNotifications.get(recipientId);
      localCustomerNotifications.set(recipientId, list.filter((n) => n.id !== notificationId));
    }
    if (localRiderNotifications.has(recipientId)) {
      const list = localRiderNotifications.get(recipientId);
      localRiderNotifications.set(recipientId, list.filter((n) => n.id !== notificationId));
    }
  }
  if (db) {
    try {
      await deleteDoc(doc(db, 'notifications', notificationId));
    } catch (e) {}
  }
}

/**
 * Safely Clear All Customer Notifications using chunked Firestore batched deletion
 */
async function clearAllCustomerNotifications(customerId) {
  if (!customerId) return;
  // 1. Clear local in-memory store immediately
  localCustomerNotifications.set(customerId, []);

  // 2. Batched delete from Firestore /notifications where customerId == customerId
  if (db) {
    try {
      const q = query(
        collection(db, 'notifications'),
        where('customerId', '==', customerId)
      );
      const snap = await getDocs(q);
      const docs = snap.docs;
      
      const chunkSize = 450;
      for (let i = 0; i < docs.length; i += chunkSize) {
        const chunk = docs.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        chunk.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (e) {
      console.warn('[NotificationService] clearAllCustomerNotifications notice:', e?.message);
    }
  }
}

/**
 * Safely Clear All Rider Notifications using chunked Firestore batched deletion
 */
async function clearAllRiderNotifications(riderId) {
  if (!riderId) return;
  // 1. Clear local in-memory store immediately
  localRiderNotifications.set(riderId, []);

  // 2. Batched delete from Firestore /notifications where riderId == riderId
  if (db) {
    try {
      const q = query(
        collection(db, 'notifications'),
        where('riderId', '==', riderId)
      );
      const snap = await getDocs(q);
      const docs = snap.docs;
      
      const chunkSize = 450;
      for (let i = 0; i < docs.length; i += chunkSize) {
        const chunk = docs.slice(i, i + chunkSize);
        const batch = writeBatch(db);
        chunk.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (e) {
      console.warn('[NotificationService] clearAllRiderNotifications notice:', e?.message);
    }
  }
}

/**
 * Unified Clear All Notifications
 */
async function clearAllNotifications(recipientId, recipientType = 'CUSTOMER') {
  if (recipientType === 'RIDER' || recipientType === 'DRIVER') {
    return clearAllRiderNotifications(recipientId);
  }
  return clearAllCustomerNotifications(recipientId);
}

// Backward compatibility helper
async function createOtpNotification(params) {
  return dispatchGlobalNotificationEvent({
    orderData: {
      orderId: params.orderId,
      customerId: params.customerId,
      serviceType: params.serviceType,
      vehicleType: params.vehicleType,
      merchantName: params.merchantName,
      deliveryOtp: params.otpCode,
    },
    eventType: NOTIFICATION_TYPES.OTP_GENERATED,
    extraData: { otpCode: params.otpCode },
  });
}

async function syncOrderEventToCustomerNotification(orderData, eventType, extraData = {}) {
  return dispatchGlobalNotificationEvent({
    orderData,
    eventType,
    extraData,
  });
}

async function setupNotificationChannels() {
  if (typeof window !== 'undefined' && !navigator?.product?.includes?.('ReactNative')) {
    return;
  }
  try {
    let Notifications = null;
    try {
      Notifications = require('expo-notifications');
    } catch (e) {}
    if (!Notifications?.setNotificationChannelAsync) return;

    // Clean up legacy channel
    if (Notifications.deleteNotificationChannelAsync) {
      await Notifications.deleteNotificationChannelAsync('admin_order_alerts_v1').catch(() => {});
    }

    // 1. Authoritative Admin Orders & Alarms Channel
    await Notifications.setNotificationChannelAsync('admin_order_alerts_v2', {
      name: 'New Order Alarms',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'ring.wav',
      vibrationPattern: [0, 1000, 500, 1000, 500, 1000],
      lightColor: '#FF6B35',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      bypassDnd: true,
      enableLights: true,
      enableVibrate: true,
      showBadge: true,
    });

    // 2. Orders Channel (Legacy/Rider compatibility)
    await Notifications.setNotificationChannelAsync('orders', {
      name: 'Order Alerts',
      importance: Notifications.AndroidImportance.MAX,
      sound: 'ring.wav',
      vibrationPattern: [0, 500, 250, 500, 250, 500],
      lightColor: '#FF6B35',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      bypassDnd: true,
      enableLights: true,
      enableVibrate: true,
      showBadge: true,
    });

    // 3. Default & Broadcast Channel
    await Notifications.setNotificationChannelAsync('default', {
      name: 'General Updates',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#FF6B35',
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
      showBadge: true,
    });
  } catch (err) {
    console.warn('[NotificationService] setupNotificationChannels notice:', err?.message);
  }
}

async function registerForPushNotifications(userId, role = 'ADMIN') {
  if (!userId) {
    console.warn('[NotificationService] registerForPushNotifications missing userId');
    return null;
  }

  let token = null;
  let platform = 'android';

  // 1. Prioritize Native Android FCM Module bridge (for Admin and Rider apps with OrderMessagingService)
  try {
    const { NativeModules, Platform } = require('react-native');
    if (Platform.OS === 'android') {
      const fcmBridge = NativeModules?.RiderFcmModule || NativeModules?.AdminFcmModule;
      if (fcmBridge?.getFcmToken) {
        try {
          const nativeToken = await fcmBridge.getFcmToken();
          if (nativeToken && typeof nativeToken === 'string' && nativeToken.trim().length > 10) {
            token = nativeToken.trim();
          }
        } catch (eNative) {
          console.warn('[NotificationService] NativeFcmModule getFcmToken notice:', eNative?.message);
        }
      }
    }
  } catch (errNative) {}

  // 2. Fallback to Expo Notifications if native bridge not available or on other platforms
  if (!token) {
    try {
      let Notifications = null;
      try {
        Notifications = require('expo-notifications');
      } catch (e) {}

      if (Notifications) {
        // Setup channels first
        await setupNotificationChannels().catch(() => {});

        // Request/Check permissions
        const { status: existingStatus } = await Notifications.getPermissionsAsync().catch(() => ({ status: 'undetermined' }));
        let finalStatus = existingStatus;
        if (existingStatus !== 'granted') {
          const { status } = await Notifications.requestPermissionsAsync().catch(() => ({ status: 'denied' }));
          finalStatus = status;
        }

        // Acquire token
        if (finalStatus === 'granted' || finalStatus === 'authorized') {
          try {
            const deviceTokenResult = await Notifications.getDevicePushTokenAsync();
            if (deviceTokenResult?.data) {
              token = typeof deviceTokenResult.data === 'string' ? deviceTokenResult.data : JSON.stringify(deviceTokenResult.data);
            }
          } catch (eDevice) {
            try {
              const expoTokenResult = await Notifications.getExpoPushTokenAsync();
              if (expoTokenResult?.data) {
                token = expoTokenResult.data;
              }
            } catch (eExpo) {}
          }
        }
      }
    } catch (err) {
      console.warn('[NotificationService] Native token fetch notice:', err?.message);
    }
  }

  // Strict Rule: Never generate or write dummy fcm_dev_* tokens for Admin or Rider role
  const upperRole = String(role || '').toUpperCase();
  const isOperationalRole = upperRole.includes('ADMIN') || upperRole === 'RIDER' || upperRole === 'DRIVER';

  if (!token) {
    if (isOperationalRole) {
      console.warn(`[NotificationService] No native FCM token retrieved for ${role} (${userId}) - skipping Firestore write to prevent dummy fcm_dev_* tokens.`);
      return null;
    }
    token = `fcm_dev_${userId}_${Date.now()}`;
  }

  const nowIso = new Date().toISOString();

  // Write token to targeted Firestore role document
  if (db && doc && setDoc) {
    try {
      const tokenPayload = {
        fcmToken: token,
        pushToken: token,
        role: role,
        devicePlatform: platform,
        lastTokenUpdate: nowIso,
        updatedAt: nowIso,
      };

      if (upperRole.includes('ADMIN')) {
        await setDoc(doc(db, 'admins', userId), tokenPayload, { merge: true });
        try {
          const deviceIdKey = token.substring(0, 20).replace(/[^a-zA-Z0-9_-]/g, '_');
          await setDoc(doc(db, 'admins', userId, 'devices', deviceIdKey), {
            token: token,
            platform: platform,
            role: role,
            isActive: true,
            updatedAt: nowIso,
          }, { merge: true });
        } catch (eDev) {}
      } else if (upperRole === 'RIDER' || upperRole === 'DRIVER') {
        await setDoc(doc(db, 'riders', userId), tokenPayload, { merge: true });
        try {
          const deviceIdKey = token.substring(0, 20).replace(/[^a-zA-Z0-9_-]/g, '_');
          await setDoc(doc(db, 'riders', userId, 'devices', deviceIdKey), {
            token: token,
            platform: platform,
            role: role,
            isActive: true,
            updatedAt: nowIso,
          }, { merge: true });
        } catch (eDev) {}
      } else {
        await setDoc(doc(db, 'users', userId), tokenPayload, { merge: true });
      }

      // Also register in campaignService device token registry
      try {
        const campaignSvc = require('./campaignService');
        if (campaignSvc?.registerDeviceToken) {
          await campaignSvc.registerDeviceToken(userId, {
            token,
            platform,
            role,
          });
        }
      } catch (eCamp) {}

      const masked = token ? `${token.substring(0, 8)}...${token.substring(token.length - 6)}` : 'null';
      console.log(`[ADMIN-FCM] Real push token registered for ${role} (${userId}): ${masked}`);
    } catch (err) {
      console.warn('[NotificationService] Token Firestore write notice:', err?.message);
    }
  }

  return token;
}

const sendFCMDataMessage = async () => {};
const notifyAdminNewOrder = async (order) => dispatchGlobalNotificationEvent({ orderData: order, eventType: NOTIFICATION_TYPES.ORDER_CREATED });
const notifyRiderNewDelivery = async (order) => dispatchGlobalNotificationEvent({ orderData: order, eventType: NOTIFICATION_TYPES.RIDER_ASSIGNED });
const notifyUserOrderUpdate = async (userId, status, orderId) => dispatchGlobalNotificationEvent({ orderData: { id: orderId, customerId: userId }, eventType: status });
const saveNotification = async (userId, notification) => createCustomerNotification({ customerId: userId, ...notification });

const exportsObj = {
  NOTIFICATION_PRIORITY,
  NOTIFICATION_TYPES,
  RECIPIENT_ROLES,
  formatNotificationTime,
  formatDisplayOrderId,
  getEventDedupeKey,
  isDuplicateEvent,
  sanitizeFirestorePayload,
  createCustomerNotification,
  createRiderNotification,
  createAdminNotification,
  dispatchGlobalNotificationEvent,
  listenToCustomerNotifications,
  listenToRiderNotifications,
  listenToAdminNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  listenToCustomerUnreadCount,
  markAllAdminNotificationsAsRead,
  deleteAdminNotification,
  deleteCustomerNotification,
  deleteRiderNotification,
  deleteNotification,
  clearAllCustomerNotifications,
  clearAllRiderNotifications,
  clearAllNotifications,
  createOtpNotification,
  syncOrderEventToCustomerNotification,
  registerForPushNotifications,
  sendFCMDataMessage,
  notifyAdminNewOrder,
  notifyRiderNewDelivery,
  notifyUserOrderUpdate,
  saveNotification,
  setupNotificationChannels,
  setNotificationServiceDb,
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
