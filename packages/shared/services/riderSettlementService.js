/**
 * NammaMayur & DevXign — Canonical Production Rider Payment & Settlement Engine
 * Dual ESM & CommonJS compatible
 * 
 * Provides:
 * 1. Authoritative Rider Earning computation across Food, Grocery, Parcel, Taxi, and Shops
 * 2. Strict Cash vs Online customer payment accounting (Rider cash collection vs Platform digital collection)
 * 3. On-demand manual Admin settlements (Full and Partial) anytime (no weekly locks)
 * 4. Immutable settlement history records in 'rider_settlements' collection
 * 5. Realtime synchronization across Admin and Rider applications
 * 6. Audit trail logging and reports integration
 */

let db = null;
let auth = null;
let firestore = null;

try {
  const cfg = require('../firebaseConfig');
  if (cfg?.db) db = cfg.db;
  if (cfg?.auth) auth = cfg.auth;
} catch (e) {}

try {
  const fbApp = require('firebase/app');
  const fbFs = require('firebase/firestore');
  const fbAuth = require('firebase/auth');
  firestore = fbFs;

  if (!db) {
    const existingApps = fbApp.getApps();
    if (existingApps.length > 0) {
      db = fbFs.getFirestore(existingApps[0]);
      if (!auth) auth = fbAuth.getAuth(existingApps[0]);
    } else {
      const defaultApp = fbApp.initializeApp({
        apiKey: "<YOUR_FIREBASE_API_KEY>",
        authDomain: "your-firebase-project-id.firebaseapp.com",
        databaseURL: "https://your-firebase-project-id-default-rtdb.firebaseio.com",
        projectId: "your-firebase-project-id",
        storageBucket: "your-firebase-project-id.firebasestorage.app",
        messagingSenderId: "<YOUR_FIREBASE_SENDER_ID>",
        appId: "<YOUR_FIREBASE_APP_ID>"
      });
      db = fbFs.getFirestore(defaultApp);
      if (!auth) auth = fbAuth.getAuth(defaultApp);
    }
  }
} catch (e) {}

const {
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
  writeBatch,
} = firestore || {};

let recordAuditEvent = async () => {};
try {
  const audit = require('./auditService');
  if (audit?.recordAuditEvent) recordAuditEvent = audit.recordAuditEvent;
} catch (e) {}

// Payment Methods
const PAYMENT_METHODS = {
  CASH: 'CASH',
  ONLINE: 'ONLINE',
  UPI: 'UPI',
  CARD: 'CARD',
  OTHER: 'OTHER',
};

const SETTLEMENT_PAYMENT_METHODS = {
  BANK_TRANSFER: 'BANK_TRANSFER',
  BANK: 'BANK_TRANSFER',
  UPI: 'UPI',
  CASH: 'CASH',
  OTHER: 'OTHER',
};

// Payout Status
const PAYOUT_STATUS = {
  PENDING: 'PENDING',
  SETTLED: 'SETTLED',
  PARTIALLY_SETTLED: 'PARTIALLY_SETTLED',
};

// Order Types
const ORDER_TYPES = {
  FOOD_ORDER: 'FOOD_ORDER',
  GROCERY_ORDER: 'GROCERY_ORDER',
  PARCEL: 'PARCEL',
  TAXI_RIDE: 'TAXI_RIDE',
  LOCAL_SHOP: 'LOCAL_SHOP',
  MEAT_AND_EGGS: 'MEAT_AND_EGGS',
};

/**
 * Normalizes payment method string into standard enum
 */
function normalizePaymentMethod(pm) {
  if (!pm) return PAYMENT_METHODS.CASH;
  const s = String(pm).trim().toUpperCase();
  if (s === 'COD' || s === 'CASH' || s === 'CASH_ON_DELIVERY' || s === 'OFFLINE') return PAYMENT_METHODS.CASH;
  if (s === 'UPI' || s === 'GPAY' || s === 'PHONEPE' || s === 'PAYTM') return PAYMENT_METHODS.UPI;
  if (s === 'CARD' || s === 'CREDIT_CARD' || s === 'DEBIT_CARD') return PAYMENT_METHODS.CARD;
  if (s === 'ONLINE' || s === 'PREPAID' || s === 'NET_BANKING') return PAYMENT_METHODS.ONLINE;
  return PAYMENT_METHODS.OTHER;
}

/**
 * Returns true if customer paid cash directly to the rider
 */
function isCashPayment(pm) {
  return normalizePaymentMethod(pm) === PAYMENT_METHODS.CASH;
}

/**
 * Returns true if customer paid online to the platform
 */
function isOnlinePayment(pm) {
  return !isCashPayment(pm);
}

/**
 * Resolves standard order service type
 */
function resolveOrderType(order) {
  if (!order) return ORDER_TYPES.FOOD_ORDER;
  const raw = String(order.serviceType || '').toUpperCase();
  if (raw.includes('GROCERY') || raw.includes('SHOPPER')) return ORDER_TYPES.GROCERY_ORDER;
  if (raw.includes('PARCEL') || raw.includes('PICKUP')) return ORDER_TYPES.PARCEL;
  if (raw.includes('RIDE') || raw.includes('TAXI') || (order.pickupAddress && !order.restaurantName)) return ORDER_TYPES.TAXI_RIDE;
  if (raw.includes('MEAT')) return ORDER_TYPES.MEAT_AND_EGGS;
  if (raw.includes('SHOP') || raw.includes('STORE')) return ORDER_TYPES.LOCAL_SHOP;
  return ORDER_TYPES.FOOD_ORDER;
}

/**
 * Resolves friendly service badge text
 */
function resolveServiceLabel(order) {
  const oType = resolveOrderType(order);
  switch (oType) {
    case ORDER_TYPES.GROCERY_ORDER: return 'GROCERY';
    case ORDER_TYPES.PARCEL: return 'PARCEL';
    case ORDER_TYPES.TAXI_RIDE: return 'TAXI';
    case ORDER_TYPES.LOCAL_SHOP: return 'SHOPS';
    case ORDER_TYPES.MEAT_AND_EGGS: return 'MEAT';
    case ORDER_TYPES.FOOD_ORDER:
    default:
      return 'FOOD';
  }
}

/**
 * 1. Canonical Rider Earning Calculator
 * Determines the authoritative rider earning for any completed order or ride
 */
function calculateOrderRiderEarning(order) {
  if (!order) return 0;

  // 1. Check explicit driverPayout or riderEarning
  if (typeof order.driverPayout === 'number' && order.driverPayout > 0) {
    return order.driverPayout;
  }
  if (typeof order.riderEarning === 'number' && order.riderEarning > 0) {
    return order.riderEarning;
  }
  if (typeof order.driverEarnings === 'number' && order.driverEarnings > 0) {
    return order.driverEarnings;
  }

  const sType = resolveOrderType(order);
  const totalAmount = Number(order.totalAmount || order.finalFare || order.estimatedFare || order.amount || 0);

  // 2. Service-Specific Business Rules
  if (sType === ORDER_TYPES.TAXI_RIDE) {
    // Taxi / Mobility: 80% of fare goes to driver, 20% platform commission
    return Math.max(30, Math.round(totalAmount * 0.8));
  }

  if (sType === ORDER_TYPES.PARCEL) {
    // Parcel Delivery: explicit fee or standard ₹35
    return typeof order.deliveryFee === 'number' && order.deliveryFee > 0 ? order.deliveryFee : 35;
  }

  if (sType === ORDER_TYPES.GROCERY_ORDER) {
    // Personal Grocery Shopper: delivery fee or standard ₹60
    return typeof order.deliveryFee === 'number' && order.deliveryFee > 0 ? order.deliveryFee : 60;
  }

  // Food Order / Local Shop: delivery fee or standard ₹40
  if (typeof order.deliveryFee === 'number' && order.deliveryFee > 0) {
    return order.deliveryFee;
  }

  return 40;
}

/**
 * 2. Transaction Level Accounting Breakdown
 * Distinguishes Customer Payment vs Rider Cash Collection vs Rider Earnings
 */
function calculateTransactionAccounting(order) {
  const orderAmount = Number(order.totalAmount || order.finalFare || order.amount || 0);
  const riderEarning = calculateOrderRiderEarning(order);
  const pm = normalizePaymentMethod(order.paymentMethod);
  const isCash = isCashPayment(pm);

  return {
    orderAmount,
    riderEarning,
    paymentMethod: pm,
    isCash,
    // CASE A: Customer paid cash to rider (COD)
    riderCollectedAmount: isCash ? orderAmount : 0,
    // CASE B: Customer paid online to platform
    onlinePaidToPlatform: isCash ? 0 : orderAmount,
    platformShare: isCash ? Math.max(0, orderAmount - riderEarning) : orderAmount,
  };
}

/**
 * 3. Authoritative Financial Summary Resolver
 * Aggregates all completed orders and settlements for a rider into a clean, audited balance model
 */
function resolveRiderFinancialSummary(riderId, orders = [], settlements = []) {
  let totalRecordedEarnings = 0;
  let totalCashCollected = 0;
  let totalOnlinePaid = 0;
  let totalSettledFromTransactions = 0;
  let completedTripsCount = 0;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  let todayEarnings = 0;

  // Filter completed orders for this rider
  const completedOrders = (Array.isArray(orders) ? orders : []).filter(o => {
    const rId = o.riderId || o.driverId || o.assignedDriver?.id || o.assignedRider?.id;
    if (riderId && rId && rId !== riderId) return false;
    const s = String(o.status || '').toLowerCase();
    return s === 'delivered' || s === 'completed' || s === 'ride_completed';
  });

  const earningsList = completedOrders.map((o, idx) => {
    const acct = calculateTransactionAccounting(o);
    const realId = o.id || o.orderId || `ORD-${idx}`;
    const earningId = o.earningId || `earn_${realId}`;
    const dateStr = o.deliveredAt || o.tripCompletedAt || o.completedAt || o.createdAt;
    const dateMs = dateStr ? new Date(dateStr).getTime() : 0;
    const serviceLabel = resolveServiceLabel(o);

    totalRecordedEarnings += acct.riderEarning;
    totalCashCollected += acct.riderCollectedAmount;
    totalOnlinePaid += acct.onlinePaidToPlatform;
    completedTripsCount++;

    if (dateMs >= startOfToday) {
      todayEarnings += acct.riderEarning;
    }

    const isOrderSettled = o.riderPayoutStatus === PAYOUT_STATUS.SETTLED || o.settled === true;
    if (isOrderSettled) {
      totalSettledFromTransactions += acct.riderEarning;
    }

    return {
      // Identifiers
      id: realId,
      orderId: realId,
      earningId,
      rideId: o.rideId || null,

      // Service & Metadata
      service: serviceLabel,
      orderType: resolveOrderType(o),
      notes: o.payoutNotes || o.notes || '',
      customerName: o.customerName || 'Customer',
      pickupAddress: o.restaurantName || o.merchantName || o.pickupAddress || 'Merchant pickup',
      dropAddress: o.dropAddress || o.deliveryAddress?.address || 'Customer doorstep',

      // Financial Amounts
      orderTotal: acct.orderAmount,
      orderAmount: acct.orderAmount,
      payout: acct.riderEarning,
      riderEarning: acct.riderEarning,
      amount: acct.riderEarning,

      // Cash vs Online Accounting
      isCash: acct.isCash,
      paymentMethod: acct.paymentMethod,
      cashCollectedAmount: acct.riderCollectedAmount,
      onlinePaidAmount: acct.onlinePaidToPlatform,
      customerPaymentStatus: o.paymentStatus || 'paid',

      // Payout & Settlement Status
      payoutStatus: isOrderSettled ? PAYOUT_STATUS.SETTLED : PAYOUT_STATUS.PENDING,
      riderPayoutStatus: isOrderSettled ? PAYOUT_STATUS.SETTLED : PAYOUT_STATUS.PENDING,

      // Dates
      date: dateStr || o.createdAt || new Date().toISOString(),
      createdAt: o.createdAt || dateStr || new Date().toISOString(),
      completedAt: dateStr || null,
      settledAt: o.settledAt || null,
      settlementId: o.settlementId || null,
    };
  });

  // Calculate settlements from immutable settlement history
  let totalSettledFromRecords = 0;
  const settlementHistory = (Array.isArray(settlements) ? settlements : []).map(s => {
    const amt = Number(s.amount || 0);
    if (s.status !== 'REVERSED') {
      totalSettledFromRecords += amt;
    }
    return {
      id: s.id || s.settlementId,
      settlementId: s.id || s.settlementId,
      riderId: s.riderId || riderId,
      riderName: s.riderName || 'Rider',
      amount: amt,
      paymentMethod: s.paymentMethod || SETTLEMENT_PAYMENT_METHODS.UPI,
      reference: s.reference || '',
      notes: s.notes || '',
      adminName: s.adminName || 'Admin',
      adminId: s.adminId || '',
      status: s.status || 'COMPLETED',
      settledAt: s.settledAt || s.createdAt || new Date().toISOString(),
      createdAt: s.createdAt || new Date().toISOString(),
      previousPending: s.previousPending,
      newPending: s.newPending,
    };
  });

  settlementHistory.sort((a, b) => new Date(b.settledAt || 0) - new Date(a.settledAt || 0));

  // Determine authoritative settled amount: use settlement records if present, else transaction sum
  const totalSettledAmount = settlementHistory.length > 0 ? totalSettledFromRecords : totalSettledFromTransactions;
  const pendingSettlementAmount = Math.max(0, totalRecordedEarnings - totalSettledAmount);

  return {
    riderId,
    totalRecordedEarnings,
    totalSettledAmount,
    pendingSettlementAmount,
    todayEarnings,
    totalCashCollected,
    totalOnlinePaid,
    totalOnlineOrderValue: totalOnlinePaid,
    totalTripsWithPayout: completedTripsCount,
    tripsWithRecordedPayout: completedTripsCount,
    earningsList,
    transactions: earningsList,
    settlementHistory,
  };
}

/**
 * 4. Process On-Demand Rider Settlement (Full or Partial)
 * Atomically writes immutable settlement document, marks orders, and updates rider balance
 */
async function processRiderSettlement({
  riderId,
  riderName = '',
  adminId = '',
  adminName = '',
  amount,
  paymentMethod = SETTLEMENT_PAYMENT_METHODS.UPI,
  reference = '',
  notes = '',
  operationId = null,
  isTestData = false,
  orders = null,
  settlements = null,
  mockOrders = null,
  mockSettlements = null,
  skipFirestoreWrite = false,
}) {
  if (!riderId) throw new Error('Rider ID is required to process settlement.');
  const settleAmount = Number(amount);
  if (isNaN(settleAmount) || settleAmount <= 0) {
    throw new Error('Settlement amount must be a valid positive number greater than 0.');
  }

  const now = new Date().toISOString();
  const settlementId = operationId || `SET-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;

  // 1. Resolve Authenticated Admin Identity
  const currentAuthUser = auth?.currentUser;
  const resolvedAdminUid = currentAuthUser?.uid || adminId || 'admin_console';
  const resolvedAdminEmail = currentAuthUser?.email || 'admin@example.com';
  const resolvedAdminName = adminName || currentAuthUser?.displayName || resolvedAdminEmail || 'Administrator';

  // 2. Fetch current orders & settlements to calculate authoritative pending balance
  let currentOrders = Array.isArray(orders) ? orders : (Array.isArray(mockOrders) ? mockOrders : []);
  let currentSettlements = Array.isArray(settlements) ? settlements : (Array.isArray(mockSettlements) ? mockSettlements : []);

  if (currentOrders.length === 0 && db && getDocs && collection && query && where) {
    try {
      const qOrders1 = query(collection(db, 'orders'), where('riderId', '==', riderId));
      const qOrders2 = query(collection(db, 'orders'), where('driverId', '==', riderId));
      const [snapO1, snapO2] = await Promise.all([getDocs(qOrders1), getDocs(qOrders2)]);
      
      const oMap = new Map();
      snapO1.docs.forEach(d => oMap.set(d.id, { id: d.id, ...d.data() }));
      snapO2.docs.forEach(d => oMap.set(d.id, { id: d.id, ...d.data() }));
      currentOrders = Array.from(oMap.values());

      if (currentSettlements.length === 0) {
        const qSet = query(collection(db, 'rider_settlements'), where('riderId', '==', riderId));
        const snapSet = await getDocs(qSet);
        currentSettlements = snapSet.docs.map(d => ({ id: d.id, ...d.data() }));
      }
    } catch (err) {
      console.warn('[RiderSettlement] Diagnostic read note:', err?.message);
    }
  }

  const summary = resolveRiderFinancialSummary(riderId, currentOrders, currentSettlements);
  const currentPending = summary.pendingSettlementAmount;
  const currentSettled = summary.totalSettledAmount;

  if (settleAmount > currentPending) {
    throw new Error(`Settlement amount (₹${settleAmount}) cannot exceed the current pending balance (₹${currentPending}).`);
  }

  const newPending = Math.max(0, currentPending - settleAmount);
  const newSettled = currentSettled + settleAmount;

  // Allocate settlement across matching pending orders
  let allocatedAmount = 0;
  const affectedOrderIds = [];
  const ordersToUpdate = [];

  for (const o of currentOrders) {
    if (allocatedAmount >= settleAmount) break;
    const s = String(o.status || '').toLowerCase();
    if (s === 'delivered' || s === 'completed' || s === 'ride_completed') {
      if (o.riderPayoutStatus !== PAYOUT_STATUS.SETTLED && o.settled !== true) {
        const earning = calculateOrderRiderEarning(o);
        affectedOrderIds.push(o.id);
        ordersToUpdate.push(o);
        allocatedAmount += earning;
      }
    }
  }

  const settlementRecord = {
    id: settlementId,
    settlementId,
    riderId,
    riderName: riderName || summary.riderName || 'Staff Rider',
    adminId: resolvedAdminUid,
    adminEmail: resolvedAdminEmail,
    adminName: resolvedAdminName,
    adminRole: 'SUPER_ADMIN',
    amount: settleAmount,
    paymentMethod: paymentMethod || SETTLEMENT_PAYMENT_METHODS.UPI,
    reference: reference.trim() || `REF-${Date.now()}`,
    notes: notes.trim() || 'Settlement processed by admin',
    status: 'COMPLETED',
    previousPending: currentPending,
    newPending,
    previousSettled: currentSettled,
    newSettled,
    affectedOrderIds,
    settledAt: now,
    createdAt: now,
    updatedAt: now,
    environment: isTestData ? 'test' : 'production',
    isTestData: Boolean(isTestData),
  };

  // Write atomically to Firestore
  if (!skipFirestoreWrite && db && writeBatch) {
    try {
      const batch = writeBatch(db);

      // 1. Create immutable settlement record in rider_settlements
      batch.set(doc(db, 'rider_settlements', settlementId), settlementRecord);

      // 2. Update rider profile document
      batch.set(doc(db, 'riders', riderId), {
        totalSettled: newSettled,
        pendingSettlement: newPending,
        lastSettlementId: settlementId,
        lastSettledAt: now,
        updatedAt: now,
      }, { merge: true });

      // 3. Mark matching pending orders as settled
      ordersToUpdate.forEach(o => {
        batch.update(doc(db, 'orders', o.id), {
          riderPayoutStatus: PAYOUT_STATUS.SETTLED,
          settled: true,
          settlementId,
          settledAt: now,
          updatedAt: now,
        });
      });

      // 4. Immutable platform audit log
      batch.set(doc(db, 'audit_logs', `audit_settle_${settlementId}`), {
        action: 'RIDER_SETTLEMENT',
        eventType: 'SETTLEMENT_COMPLETED',
        actorId: resolvedAdminUid,
        actorEmail: resolvedAdminEmail,
        actorRole: 'SUPER_ADMIN',
        actorName: resolvedAdminName,
        targetRiderId: riderId,
        settlementId,
        amount: settleAmount,
        paymentMethod: settlementRecord.paymentMethod,
        reference: settlementRecord.reference,
        previousPending: currentPending,
        newPending,
        affectedOrderCount: affectedOrderIds.length,
        timestamp: now,
        createdAt: now,
      });

      await batch.commit();
    } catch (err) {
      console.error('[RiderSettlement] Failed to commit settlement write:', err);
      throw new Error(`Failed to commit settlement: ${err.message}`);
    }
  }

  // Record Compliance Audit Event via audit service
  try {
    await recordAuditEvent({
      eventType: 'SETTLEMENT_COMPLETED',
      actorId: resolvedAdminUid,
      actorRole: 'SUPER_ADMIN',
      actorName: resolvedAdminName,
      metadata: {
        settlementId,
        riderId,
        riderName: settlementRecord.riderName,
        amount: settleAmount,
        paymentMethod,
        reference: settlementRecord.reference,
        previousPending: currentPending,
        newPending,
        settledAt: now,
      },
    });
  } catch (e) {}

  return {
    success: true,
    settlementId,
    amount: settleAmount,
    newPending,
    newSettled,
    affectedOrderCount: affectedOrderIds.length,
    settlementRecord,
  };
}

/**
 * 5. Real-Time Rider Settlement Listener
 */
function listenToRiderFinancials(riderId, onUpdate) {
  if (!riderId || typeof onUpdate !== 'function') return () => {};

  if (!db || !collection || !query || !where || !onSnapshot) {
    return () => {};
  }

  let latestOrders = [];
  let latestSettlements = [];

  const triggerUpdate = () => {
    try {
      const summary = resolveRiderFinancialSummary(riderId, latestOrders, latestSettlements);
      onUpdate(summary);
    } catch (e) {
      console.warn('[listenToRiderFinancials] Error computing summary:', e);
    }
  };

  let unsubOrders1 = () => {};
  let unsubOrders2 = () => {};
  let unsubSettlements = () => {};

  try {
    const qO1 = query(collection(db, 'orders'), where('riderId', '==', riderId));
    unsubOrders1 = onSnapshot(qO1, snap => {
      const oMap = new Map();
      latestOrders.forEach(o => oMap.set(o.id, o));
      snap.docs.forEach(d => oMap.set(d.id, { id: d.id, ...d.data() }));
      latestOrders = Array.from(oMap.values());
      triggerUpdate();
    }, () => {});

    const qO2 = query(collection(db, 'orders'), where('driverId', '==', riderId));
    unsubOrders2 = onSnapshot(qO2, snap => {
      const oMap = new Map();
      latestOrders.forEach(o => oMap.set(o.id, o));
      snap.docs.forEach(d => oMap.set(d.id, { id: d.id, ...d.data() }));
      latestOrders = Array.from(oMap.values());
      triggerUpdate();
    }, () => {});

    const qS = query(collection(db, 'rider_settlements'), where('riderId', '==', riderId));
    unsubSettlements = onSnapshot(qS, snap => {
      latestSettlements = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      triggerUpdate();
    }, () => {});
  } catch (err) {
    console.warn('[listenToRiderFinancials] Listener error:', err);
  }

  return () => {
    unsubOrders1();
    unsubOrders2();
    unsubSettlements();
  };
}

/**
 * 6. Historical Settlements Getter
 */
async function getSettlementHistory(riderId) {
  if (!db || !getDocs || !collection || !query || !where) return [];
  try {
    const q = query(
      collection(db, 'rider_settlements'),
      where('riderId', '==', riderId)
    );
    const snap = await getDocs(q);
    const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return list;
  } catch (e) {
    console.warn('[getSettlementHistory] error:', e);
    return [];
  }
}

/**
 * 7. Development Helper: Seed Comprehensive Multi-Service Test Payout Data
 * Clearly flagged with environment: 'test' and isTestData: true
 */
async function seedTestRiderEarnings(riderId = 'test_rider_payout_1') {
  if (!db || !writeBatch) {
    throw new Error('Firestore not initialized to seed test data.');
  }

  const now = new Date();
  const dateStr = (minsAgo) => new Date(now.getTime() - minsAgo * 60000).toISOString();

  const testOrders = [
    {
      id: `test_food_cash_${riderId}`,
      orderId: `test_food_cash_${riderId}`,
      riderId,
      driverId: riderId,
      serviceType: 'FOOD_ORDER',
      restaurantName: 'Hotel Mayur Biryani & North Indian',
      totalAmount: 250,
      paymentMethod: 'CASH',
      cashCollected: true,
      paymentStatus: 'paid',
      driverPayout: 40,
      riderPayoutStatus: PAYOUT_STATUS.PENDING,
      settled: false,
      status: 'delivered',
      createdAt: dateStr(180),
      deliveredAt: dateStr(150),
      environment: 'test',
      isTestData: true,
    },
    {
      id: `test_food_online_${riderId}`,
      orderId: `test_food_online_${riderId}`,
      riderId,
      driverId: riderId,
      serviceType: 'FOOD_ORDER',
      restaurantName: 'Basaveshwar Khanavali',
      totalAmount: 320,
      paymentMethod: 'ONLINE',
      cashCollected: false,
      paymentStatus: 'paid',
      driverPayout: 55,
      riderPayoutStatus: PAYOUT_STATUS.PENDING,
      settled: false,
      status: 'delivered',
      createdAt: dateStr(120),
      deliveredAt: dateStr(90),
      environment: 'test',
      isTestData: true,
    },
    {
      id: `test_grocery_upi_${riderId}`,
      orderId: `test_grocery_upi_${riderId}`,
      riderId,
      driverId: riderId,
      serviceType: 'GROCERY_ORDER',
      merchantName: 'Banhatti Fresh Supermarket',
      totalAmount: 480,
      paymentMethod: 'UPI',
      cashCollected: false,
      paymentStatus: 'paid',
      driverPayout: 60,
      riderPayoutStatus: PAYOUT_STATUS.PENDING,
      settled: false,
      status: 'delivered',
      createdAt: dateStr(80),
      deliveredAt: dateStr(50),
      environment: 'test',
      isTestData: true,
    },
    {
      id: `test_parcel_cash_${riderId}`,
      orderId: `test_parcel_cash_${riderId}`,
      riderId,
      driverId: riderId,
      serviceType: 'PARCEL',
      pickupAddress: 'Saraf Bazaar Parcel Hub',
      dropAddress: 'KSRTC Bus Stand Rabkavi',
      totalAmount: 180,
      paymentMethod: 'CASH',
      cashCollected: true,
      paymentStatus: 'paid',
      driverPayout: 35,
      riderPayoutStatus: PAYOUT_STATUS.SETTLED,
      settled: true,
      settlementId: `settlement_init_${riderId}`,
      status: 'delivered',
      createdAt: dateStr(240),
      deliveredAt: dateStr(210),
      environment: 'test',
      isTestData: true,
    },
    {
      id: `test_taxi_online_${riderId}`,
      orderId: `test_taxi_online_${riderId}`,
      riderId,
      driverId: riderId,
      serviceType: 'TAXI_RIDE',
      pickupAddress: 'Rabkavi Market Chowk',
      dropAddress: 'Jamkhandi Road Bypass',
      totalAmount: 220,
      finalFare: 220,
      paymentMethod: 'ONLINE',
      cashCollected: false,
      paymentStatus: 'paid',
      driverPayout: 45,
      riderPayoutStatus: PAYOUT_STATUS.PENDING,
      settled: false,
      status: 'ride_completed',
      createdAt: dateStr(40),
      deliveredAt: dateStr(10),
      tripCompletedAt: dateStr(10),
      completedAt: dateStr(10),
      environment: 'test',
      isTestData: true,
    },
  ];

  const initialSettlement = {
    id: `settlement_init_${riderId}`,
    settlementId: `SET-INIT-${riderId.slice(-4).toUpperCase()}`,
    riderId,
    riderName: 'Verified Test Rider',
    adminId: 'super_admin',
    adminName: 'Super Admin',
    adminRole: 'SUPER_ADMIN',
    amount: 35,
    paymentMethod: 'UPI',
    reference: 'UPI-REF-TEST-INIT',
    notes: 'Initial parcel payout settlement',
    status: 'COMPLETED',
    previousPending: 35,
    newPending: 0,
    previousSettled: 0,
    newSettled: 35,
    affectedOrderIds: [`test_parcel_cash_${riderId}`],
    settledAt: dateStr(140),
    createdAt: dateStr(140),
    environment: 'test',
    isTestData: true,
  };

  const batch = writeBatch(db);

  // Ensure rider doc exists
  batch.set(doc(db, 'riders', riderId), {
    id: riderId,
    driverId: riderId,
    name: 'Verified Test Rider',
    phone: '9876500000',
    status: 'online',
    isAvailable: true,
    totalSettled: 35,
    pendingSettlement: 200,
    updatedAt: now.toISOString(),
  }, { merge: true });

  // Write test orders
  testOrders.forEach(o => {
    batch.set(doc(db, 'orders', o.id), o, { merge: true });
  });

  // Write test settlement
  batch.set(doc(db, 'rider_settlements', initialSettlement.id), initialSettlement, { merge: true });

  await batch.commit();

  return {
    success: true,
    riderId,
    totalEarnings: 235,
    settled: 35,
    pending: 200,
    message: 'Test rider earnings seeded: Total ₹235 (Settled: ₹35, Pending: ₹200).',
  };
}

/**
 * 8. Development Helper: Clear Test Rider Earnings
 */
async function clearTestRiderSettlements(riderId = 'test_rider_payout_1') {
  if (!db || !writeBatch) return { success: true };

  const testIds = [
    `test_food_cash_${riderId}`,
    `test_food_online_${riderId}`,
    `test_grocery_upi_${riderId}`,
    `test_parcel_cash_${riderId}`,
    `test_taxi_online_${riderId}`,
  ];

  try {
    const batch = writeBatch(db);
    testIds.forEach(id => batch.delete(doc(db, 'orders', id)));
    batch.delete(doc(db, 'rider_settlements', `settlement_init_${riderId}`));
    await batch.commit();
  } catch (e) {
    console.warn('[clearTestRiderSettlements notice]:', e?.message);
  }

  return { success: true, message: 'Test rider settlements cleared.' };
}

module.exports = {
  PAYMENT_METHODS,
  SETTLEMENT_PAYMENT_METHODS,
  PAYOUT_STATUS,
  ORDER_TYPES,
  normalizePaymentMethod,
  isCashPayment,
  isOnlinePayment,
  resolveOrderType,
  resolveServiceLabel,
  calculateOrderRiderEarning,
  calculateTransactionAccounting,
  resolveRiderFinancialSummary,
  processRiderSettlement,
  listenToRiderFinancials,
  getSettlementHistory,
  seedTestRiderEarnings,
  clearTestRiderSettlements,
  clearTestRiderEarnings: clearTestRiderSettlements,
};
