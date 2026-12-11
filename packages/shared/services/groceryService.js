/**
 * Grocery Shopping List & Fulfillment Service - NammaMayur Platform Engine
 * 100% Realtime Firestore Integration (Project: your-firebase-project-id)
 * Handles Custom Shopping Lists, Admin Price Quoting, Customer Acceptance, Delivery Staff Assignment, and Universal Handover OTP
 */

import { db } from '../firebaseConfig';
import {
  collection, doc, getDoc, setDoc, updateDoc, onSnapshot
} from 'firebase/firestore';
import { recordOrderEvent, generateDeliveryOtp, updateLocalOrderCache } from './orderService';
import {
  createCustomerNotification,
  createOtpNotification,
  syncOrderEventToCustomerNotification,
  NOTIFICATION_TYPES,
} from './notificationService';
import { createOrderBillingSnapshot } from './billingService';
import { createDeliveryAddressSnapshot } from './addressService';

export const GROCERY_STATUS = {
  PENDING_ADMIN_REVIEW: 'pending_admin_review',
  QUOTE_READY: 'quote_ready',
  CONFIRMED: 'confirmed',
  RIDER_ASSIGNED: 'rider_assigned',
  PICKED_UP: 'picked_up',
  OUT_FOR_DELIVERY: 'out_for_delivery',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};

let localGroceryRequestsStore = [];

/**
 * 1. Create Grocery Shopping List Request
 */
export async function createGroceryRequest(groceryData) {
  let newId = groceryData.id || groceryData.orderId;
  if (!newId) {
    newId = '#GROC' + Date.now().toString().slice(-6);
  } else if (typeof newId === 'string' && !newId.startsWith('#')) {
    newId = `#${newId}`;
  }
  const now = new Date().toISOString();

  const addressSnapshot = createDeliveryAddressSnapshot(
    groceryData.deliveryAddressSnapshot || groceryData.deliveryAddress || groceryData.address || groceryData.selectedAddress,
    {
      latitude: groceryData.latitude ?? groceryData.lat ?? groceryData.deliveryCoords?.latitude ?? groceryData.deliveryCoords?.lat ?? groceryData.deliveryLocation?.latitude,
      longitude: groceryData.longitude ?? groceryData.lng ?? groceryData.deliveryCoords?.longitude ?? groceryData.deliveryCoords?.lng ?? groceryData.deliveryLocation?.longitude,
      houseNumber: groceryData.houseNumber || groceryData.doorNumber,
      street: groceryData.street || groceryData.streetAddress,
      area: groceryData.area,
      landmark: groceryData.landmark,
      town: groceryData.town || groceryData.city,
      city: groceryData.city || groceryData.town,
      district: groceryData.district,
      state: groceryData.state,
      postalCode: groceryData.postalCode || groceryData.pincode,
    }
  );

  const rawLat = addressSnapshot.latitude;
  const rawLng = addressSnapshot.longitude;
  const hasCoords = typeof rawLat === 'number' && typeof rawLng === 'number' && !isNaN(rawLat) && !isNaN(rawLng) && (rawLat !== 0 || rawLng !== 0);

  const groceryRecord = {
    id: newId,
    orderId: newId,
    serviceType: 'GROCERY_REQUEST',
    customerId: groceryData.customerId || 'cust_guest',
    customerName: groceryData.customerName || 'Customer',
    customerPhone: groceryData.customerPhone || '+91 9876543210',
    deliveryAddress: addressSnapshot.formattedAddress || 'Customer Address, Banhatti',
    deliveryAddressSnapshot: addressSnapshot,
    deliveryLocation: hasCoords ? { latitude: rawLat, longitude: rawLng } : null,
    deliveryCoords: hasCoords ? { latitude: rawLat, longitude: rawLng } : null,
    dropCoords: hasCoords ? { latitude: rawLat, longitude: rawLng } : null,
    customerLat: hasCoords ? rawLat : null,
    customerLng: hasCoords ? rawLng : null,
    dropLat: hasCoords ? rawLat : null,
    dropLng: hasCoords ? rawLng : null,
    itemsList: groceryData.itemsList || [], // [{ name, qty, note }]
    notes: groceryData.notes || '',
    status: GROCERY_STATUS.PENDING_ADMIN_REVIEW,
    quote: null,
    totalAmount: 0,
    riderId: null,
    riderName: null,
    cancelReason: null,
    createdAt: now,
    updatedAt: now,
    timeline: {
      pending_admin_review: now,
    },
  };

  localGroceryRequestsStore.unshift(groceryRecord);
  updateLocalOrderCache(groceryRecord);

  if (db) {
    try {
      await setDoc(doc(db, 'groceryRequests', newId), groceryRecord, { merge: true });
      // Register in main orders collection for unified Admin view and Canonical Order State
      await setDoc(doc(db, 'orders', newId), groceryRecord, { merge: true });
    } catch (err) {
      console.warn('[NammaMayur Firebase] createGroceryRequest write notice:', err?.message);
    }
  }

  // Record immutable lifecycle event
  try {
    await recordOrderEvent(newId, {
      event: 'ORDER_CREATED',
      newStatus: GROCERY_STATUS.PENDING_ADMIN_REVIEW,
      actorId: groceryData.customerId || 'cust_guest',
      actorName: groceryData.customerName || 'Customer',
      actorRole: 'CUSTOMER',
      source: 'CUSTOMER_APP',
      metadata: {
        serviceType: 'GROCERY_REQUEST',
        itemCount: (groceryData.itemsList || []).length,
      },
    });
  } catch (e) {}

  // Dispatch Customer Notification (Personal Shopper Request Placed)
  try {
    syncOrderEventToCustomerNotification(groceryRecord, NOTIFICATION_TYPES.ORDER_PLACED).catch(() => {});
  } catch (e) {}

  return groceryRecord;
}

/**
 * 2. Real-time listener for Grocery Requests
 */
export function listenToGroceryRequests(callback) {
  if (!db) {
    callback(localGroceryRequestsStore);
    return () => {};
  }
  try {
    const colRef = collection(db, 'groceryRequests');
    return onSnapshot(colRef, (snap) => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      localGroceryRequestsStore = list;
      list.forEach(r => updateLocalOrderCache(r));
      callback(list);
    }, (err) => {
      console.warn('[NammaMayur Firebase] Grocery requests listener notice:', err?.message);
      callback(localGroceryRequestsStore);
    });
  } catch (err) {
    callback(localGroceryRequestsStore);
    return () => {};
  }
}

/**
 * 3. Admin submits Price Quote to Customer
 */
export async function submitAdminQuote(requestId, quoteData = {}, adminId = 'admin_system', adminName = 'Admin Operations') {
  let existing = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'groceryRequests', requestId));
      if (snap.exists()) existing = snap.data();
    } catch (e) {}
    if (!existing) {
      try {
        const orderSnap = await getDoc(doc(db, 'orders', requestId));
        if (orderSnap.exists()) existing = orderSnap.data();
      } catch (e) {}
    }
  }
  if (!existing) {
    existing = localGroceryRequestsStore.find(r => r.id === requestId);
  }

  const currentStatus = (existing?.status || '').toLowerCase();
  if (currentStatus === 'cancelled' || currentStatus === 'rejected' || currentStatus === 'delivered') {
    throw new Error(`Cannot submit quote for grocery request ${requestId}: Request is in a terminal state ('${currentStatus}').`);
  }

  let itemP = 0;
  let servF = 20;
  let delF = 30;
  let disc = 0;
  let itemsBreakdown = [];
  let notes = '';

  if (typeof quoteData === 'number') {
    itemP = quoteData;
  } else if (typeof quoteData === 'object' && quoteData !== null) {
    itemP = parseFloat(quoteData.itemPrice || quoteData.itemsTotal || 0) || 0;
    servF = parseFloat(quoteData.serviceFee !== undefined ? quoteData.serviceFee : 20) || 0;
    delF = parseFloat(quoteData.deliveryFee !== undefined ? quoteData.deliveryFee : 30) || 0;
    disc = parseFloat(quoteData.discount || 0) || 0;
    itemsBreakdown = Array.isArray(quoteData.items) ? quoteData.items : [];
    notes = quoteData.notes || '';
  }

  const total = Math.max(0, itemP + servF + delF - disc);
  const now = new Date().toISOString();

  const quote = {
    itemPrice: itemP,
    serviceFee: servF,
    deliveryFee: delF,
    discount: disc,
    total,
    items: itemsBreakdown,
    notes,
    quotedAt: now,
    quotedBy: adminId,
    quotedByName: adminName,
  };

  const updates = {
    quote,
    confirmedPrice: total,
    totalAmount: total,
    billingSnapshot: createOrderBillingSnapshot('GROCERY_REQUEST', {
      baseAmount: itemP,
      itemTotal: itemP,
      serviceFee: servF,
      deliveryCharge: delF,
      discount: disc,
      total,
      grandTotal: total,
    }),
    status: GROCERY_STATUS.QUOTE_READY,
    adminQuotedAt: now,
    updatedAt: now,
    [`timeline.${GROCERY_STATUS.QUOTE_READY}`]: now,
  };

  if (itemsBreakdown.length > 0) {
    updates.itemsList = itemsBreakdown;
  }

  const idx = localGroceryRequestsStore.findIndex(r => r.id === requestId);
  if (idx !== -1) {
    localGroceryRequestsStore[idx] = { ...localGroceryRequestsStore[idx], ...updates };
  }
  updateLocalOrderCache({ id: requestId, orderId: requestId, ...updates });

  if (db) {
    try {
      await setDoc(doc(db, 'groceryRequests', requestId), updates, { merge: true });
      await setDoc(doc(db, 'orders', requestId), updates, { merge: true });
    } catch (err) {
      console.warn('[NammaMayur Firebase] submitAdminQuote notice:', err?.message);
    }
  }

  // Record immutable lifecycle event
  try {
    await recordOrderEvent(requestId, {
      event: 'QUOTE_CALCULATED',
      previousStatus: GROCERY_STATUS.PENDING_ADMIN_REVIEW,
      newStatus: GROCERY_STATUS.QUOTE_READY,
      actorId: adminId,
      actorName: adminName,
      actorRole: 'ADMIN',
      source: 'ADMIN_APP',
      metadata: { itemPrice: itemP, serviceFee: servF, deliveryFee: delF, discount: disc, grandTotal: total },
    });
  } catch (e) {}

  // Sync to Customer Notification Center (Quote Ready)
  try {
    const existingReq = localGroceryRequestsStore.find(r => r.id === requestId);
    const reqObj = { ...(existingReq || {}), ...updates, id: requestId, orderId: requestId };
    createCustomerNotification({
      id: `notif_${requestId.replace(/[^a-zA-Z0-9_-]/g, '')}_QUOTE_READY`,
      customerId: reqObj.customerId,
      orderId: requestId,
      serviceType: 'GROCERY_REQUEST',
      type: NOTIFICATION_TYPES.GENERAL_CUSTOMER_UPDATE,
      title: '🧺 Personal Shopper Quote Ready',
      message: `Your grocery request quote (₹${total}) is ready for review. Tap to view item breakdown and confirm order.`,
      icon: '🧺',
      category: 'order',
      deepLink: `/order-tracking/${encodeURIComponent(requestId)}`,
      metadata: { quote, total },
    }).catch(() => {});
  } catch (e) {}

  return { success: true, requestId, quote, total };
}

/**
 * 4. Customer accepts Quote
 */
export async function acceptGroceryQuote(requestId, options = {}) {
  let existing = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'groceryRequests', requestId));
      if (snap.exists()) existing = snap.data();
    } catch (e) {}
    if (!existing) {
      try {
        const orderSnap = await getDoc(doc(db, 'orders', requestId));
        if (orderSnap.exists()) existing = orderSnap.data();
      } catch (e) {}
    }
  }
  if (!existing) {
    existing = localGroceryRequestsStore.find(r => r.id === requestId);
  }

  const currentStatus = (existing?.status || '').toLowerCase();
  if (currentStatus === 'cancelled' || currentStatus === 'rejected') {
    throw new Error(`Cannot accept quote for grocery request ${requestId}: Request is cancelled.`);
  }

  const customerId = typeof options === 'string' ? options : (options.customerId || 'customer');
  const paymentMethod = typeof options === 'object' && options.paymentMethod ? options.paymentMethod : 'COD';

  // Authoritative Backend Validation: Grocery Payment Method Allowed
  const { validateServicePaymentMethod } = require('./paymentSettingsService');
  await validateServicePaymentMethod({
    serviceType: 'GROCERY_REQUEST',
    paymentMethod,
  });

  const paymentStatus = paymentMethod === 'MANUAL_UPI' ? 'pending_verification' : 'pending';
  const utrNumber = typeof options === 'object' && options.utrNumber ? options.utrNumber : null;
  const paymentProof = typeof options === 'object' && options.paymentProof ? options.paymentProof : null;

  const now = new Date().toISOString();
  const updates = {
    status: GROCERY_STATUS.CONFIRMED,
    paymentMethod,
    paymentStatus,
    customerAcceptedAt: now,
    updatedAt: now,
    [`timeline.${GROCERY_STATUS.CONFIRMED}`]: now,
    [`timeline.ready_for_pickup`]: now,
  };
  if (utrNumber) updates.utrNumber = utrNumber;
  if (paymentProof) updates.paymentProof = paymentProof;

  let deliveryOtp = null;

  const idx = localGroceryRequestsStore.findIndex(r => r.id === requestId);
  if (idx !== -1) {
    localGroceryRequestsStore[idx] = { ...localGroceryRequestsStore[idx], ...updates };
  }
  updateLocalOrderCache({ id: requestId, orderId: requestId, ...updates });

  if (db) {
    try {
      await setDoc(doc(db, 'groceryRequests', requestId), updates, { merge: true });
      await setDoc(doc(db, 'orders', requestId), updates, { merge: true });
      // Auto-generate canonical delivery OTP for the order handover
      deliveryOtp = await generateDeliveryOtp(requestId, 'HANDOVER_DELIVERY');
    } catch (err) {
      console.warn('[NammaMayur Firebase] acceptGroceryQuote notice:', err?.message);
    }
  }

  // Record immutable lifecycle event
  try {
    await recordOrderEvent(requestId, {
      event: 'QUOTE_ACCEPTED',
      previousStatus: GROCERY_STATUS.QUOTE_READY,
      newStatus: GROCERY_STATUS.CONFIRMED,
      actorId: customerId,
      actorName: 'Customer',
      actorRole: 'CUSTOMER',
      source: 'CUSTOMER_APP',
      metadata: { paymentMethod, paymentStatus },
    });
  } catch (e) {}

  // Dispatch Customer Notifications (Order Confirmed & Delivery OTP)
  try {
    const existingReq = localGroceryRequestsStore.find(r => r.id === requestId);
    const reqObj = { ...(existingReq || {}), ...updates, id: requestId, orderId: requestId, customerId };
    syncOrderEventToCustomerNotification(reqObj, NOTIFICATION_TYPES.ORDER_ACCEPTED).catch(() => {});
    if (deliveryOtp) {
      createOtpNotification({
        customerId,
        orderId: requestId,
        serviceType: 'GROCERY_REQUEST',
        otpCode: deliveryOtp,
      }).catch(() => {});
    }
  } catch (e) {}

  return updates;
}

/**
 * 4B. Customer cancels / rejects Grocery Request
 */
export async function cancelGroceryRequestByCustomer(requestId, reason = 'Cancelled by customer', customerId = 'customer', customerName = 'Customer') {
  const { cancelOrderByActor } = require('./orderService');
  return cancelOrderByActor({
    orderId: requestId,
    cancelledBy: 'CUSTOMER',
    cancelledByRole: 'customer',
    cancelReason: reason,
    actorId: customerId,
    actorName: customerName,
  });
}

export async function cancelGroceryRequestByAdmin(requestId, reason = 'Cancelled by Admin Operations', adminId = 'admin_ops', adminName = 'Admin Operations') {
  const { cancelOrderByActor } = require('./orderService');
  return cancelOrderByActor({
    orderId: requestId,
    cancelledBy: 'ADMIN',
    cancelledByRole: 'admin',
    cancelReason: reason,
    actorId: adminId,
    actorName: adminName,
  });
}

export async function rejectGroceryQuote(requestId, reason = 'Quote rejected by customer', customerId = 'customer') {
  return cancelGroceryRequestByCustomer(requestId, reason, customerId);
}

/**
 * 5. Admin assigns Delivery Staff / Rider to Grocery Request
 */
export async function assignGroceryRider(requestId, riderId, riderName, vehicleDetails = {}) {
  let existing = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'groceryRequests', requestId));
      if (snap.exists()) existing = snap.data();
    } catch (e) {}
    if (!existing) {
      try {
        const orderSnap = await getDoc(doc(db, 'orders', requestId));
        if (orderSnap.exists()) existing = orderSnap.data();
      } catch (e) {}
    }
  }
  if (!existing) {
    existing = localGroceryRequestsStore.find(r => r.id === requestId);
  }

  const currentStatus = (existing?.status || '').toLowerCase();
  if (currentStatus === 'cancelled' || currentStatus === 'rejected') {
    throw new Error(`Cannot assign rider to grocery request ${requestId}: Request is cancelled.`);
  }

  const now = new Date().toISOString();
  const updates = {
    riderId,
    riderName,
    driverId: riderId,
    driverName: riderName,
    vehicleNumber: vehicleDetails.vehicleNumber || 'KA-29-M-5055',
    vehicleType: vehicleDetails.vehicleType || 'BIKE',
    status: GROCERY_STATUS.RIDER_ASSIGNED,
    assignedAt: now,
    updatedAt: now,
    [`timeline.${GROCERY_STATUS.RIDER_ASSIGNED}`]: now,
  };

  const idx = localGroceryRequestsStore.findIndex(r => r.id === requestId);
  if (idx !== -1) {
    localGroceryRequestsStore[idx] = { ...localGroceryRequestsStore[idx], ...updates };
  }
  updateLocalOrderCache({ id: requestId, orderId: requestId, ...updates });

  if (db) {
    try {
      await setDoc(doc(db, 'groceryRequests', requestId), updates, { merge: true });
      await setDoc(doc(db, 'orders', requestId), updates, { merge: true });
    } catch (err) {
      console.warn('[NammaMayur Firebase] assignGroceryRider notice:', err?.message);
    }
  }

  try {
    await recordOrderEvent(requestId, {
      event: 'RIDER_ASSIGNED',
      newStatus: GROCERY_STATUS.RIDER_ASSIGNED,
      actorId: 'admin_dispatch',
      actorName: 'Admin Dispatch',
      actorRole: 'ADMIN',
      source: 'ADMIN_APP',
      metadata: { riderId, riderName, vehicleDetails },
    });
  } catch (e) {}

  return updates;
}

/**
 * 6. Update Grocery Fulfillment Status
 */
export async function updateGroceryStatus(requestId, status, riderId = null, riderName = null, cancelReason = null) {
  const now = new Date().toISOString();
  const updates = {
    status,
    updatedAt: now,
    [`timeline.${status}`]: now,
  };
  if (riderId) { updates.riderId = riderId; updates.driverId = riderId; }
  if (riderName) { updates.riderName = riderName; updates.driverName = riderName; }
  if (cancelReason) updates.cancelReason = cancelReason;

  const idx = localGroceryRequestsStore.findIndex(r => r.id === requestId);
  if (idx !== -1) {
    localGroceryRequestsStore[idx] = { ...localGroceryRequestsStore[idx], ...updates };
  }
  updateLocalOrderCache({ id: requestId, orderId: requestId, ...updates });

  if (db) {
    try {
      await setDoc(doc(db, 'groceryRequests', requestId), updates, { merge: true });
      await setDoc(doc(db, 'orders', requestId), updates, { merge: true });
    } catch (err) {
      console.warn('[NammaMayur Firebase] updateGroceryStatus notice:', err?.message);
    }
  }

  return updates;
}
