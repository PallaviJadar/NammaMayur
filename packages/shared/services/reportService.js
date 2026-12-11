/**
 * NammaMayur Centralized Reporting & Analytics Service
 * Real-time, authoritative aggregation engine across Customer, Admin, and Rider modules.
 * Dual ESM/CJS compatibility.
 */

// Safe helper functions for order service resolution
function resolveOrderServiceType(order) {
  if (!order) return 'FOOD_ORDER';
  const raw = (order.serviceType || '').toUpperCase();
  if (raw === 'MEAT_AND_EGGS' || raw === 'MEAT_EGGS' || raw === 'MEAT') return 'MEAT_AND_EGGS';
  if (raw === 'PICKUP_DROP' || raw === 'PARCEL_DELIVERY' || raw === 'PARCEL' || raw === 'COURIER') return 'PICKUP_DROP';
  if (raw === 'SHOP_ORDER' || raw === 'SHOP' || raw === 'SHOPS' || raw === 'STORE_ORDER') return 'SHOP_ORDER';
  if (raw === 'GROCERY_REQUEST' || raw === 'GROCERY' || raw === 'GROCERY_ORDER' || raw === 'PERSONAL_SHOPPER') return 'GROCERY_REQUEST';
  if (raw === 'RIDE_BOOKING' || raw === 'RIDE' || raw === 'TAXI' || raw === 'TAXI_RIDES') return 'RIDE_BOOKING';

  const mId = order.merchantId || order.restaurantId || order.shopId || '';
  if (typeof mId === 'string' && (mId.startsWith('mch_meat_') || mId.startsWith('meat_'))) return 'MEAT_AND_EGGS';
  if (typeof mId === 'string' && (mId.startsWith('mch_groc_') || mId.startsWith('groc_'))) return 'GROCERY_REQUEST';
  if (typeof mId === 'string' && (mId.startsWith('mch_shop_') || mId.startsWith('shop_'))) return 'SHOP_ORDER';
  if (order.isParcel || order.parcelDetails || (typeof order.orderId === 'string' && order.orderId.startsWith('#PARCEL'))) return 'PICKUP_DROP';
  if (order.pickupAddress && order.dropAddress && !order.items && !order.itemsList) return 'RIDE_BOOKING';
  if (order.itemsList && Array.isArray(order.itemsList)) return 'GROCERY_REQUEST';

  return 'FOOD_ORDER';
}

function isOrderCancelled(order) {
  if (!order) return false;
  const status = String(order.status || '').toLowerCase();
  if (status === 'cancelled' || status === 'rejected') return true;
  return false;
}

function isTerminalOrder(order) {
  if (!order) return false;
  const status = String(order.status || '').toLowerCase();
  return ['cancelled', 'rejected', 'delivered', 'completed', 'ride_completed'].includes(status);
}

// Service Types & Labels
const REPORT_SERVICES = {
  ALL: 'ALL',
  FOOD_ORDER: 'FOOD_ORDER',
  SHOP_ORDER: 'SHOP_ORDER',
  GROCERY_REQUEST: 'GROCERY_REQUEST',
  RIDE_BOOKING: 'RIDE_BOOKING',
  PICKUP_DROP: 'PICKUP_DROP',
  MEAT_AND_EGGS: 'MEAT_AND_EGGS',
};

const SERVICE_DISPLAY_NAMES = {
  ALL: 'All Services',
  FOOD_ORDER: 'Food Delivery',
  SHOP_ORDER: 'Local Shops',
  GROCERY_REQUEST: 'Grocery & Shopper',
  RIDE_BOOKING: 'Taxi & Rides',
  PICKUP_DROP: 'Pickup & Drop',
  MEAT_AND_EGGS: 'Chicken & Mutton',
};

const DATE_RANGES = {
  TODAY: 'today',
  YESTERDAY: 'yesterday',
  LAST_7_DAYS: 'last_7_days',
  LAST_30_DAYS: 'last_30_days',
  THIS_MONTH: 'this_month',
  PREVIOUS_MONTH: 'previous_month',
  CUSTOM: 'custom',
};

/**
 * Parses timestamp from order safely
 */
function getOrderTimestamp(order) {
  if (!order) return 0;
  const raw = order.createdAt || order.timestamp || order.placedAt || order.timeline?.pending_admin_review || order.timeline?.placed;
  if (!raw) return 0;
  if (typeof raw === 'number') return raw;
  if (raw.seconds) return raw.seconds * 1000;
  const parsed = new Date(raw).getTime();
  return isNaN(parsed) ? 0 : parsed;
}

/**
 * Computes Date Range boundaries (startMs, endMs)
 */
function getDateRangeBounds(rangeType, customStart = null, customEnd = null) {
  const now = new Date();
  
  if (rangeType === DATE_RANGES.TODAY) {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    return { startMs: start.getTime(), endMs: now.getTime(), label: 'Today' };
  }

  if (rangeType === DATE_RANGES.YESTERDAY) {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 23, 59, 59, 999);
    return { startMs: start.getTime(), endMs: end.getTime(), label: 'Yesterday' };
  }

  if (rangeType === DATE_RANGES.LAST_7_DAYS) {
    const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    start.setHours(0, 0, 0, 0);
    return { startMs: start.getTime(), endMs: now.getTime(), label: 'Last 7 Days' };
  }

  if (rangeType === DATE_RANGES.LAST_30_DAYS) {
    const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    start.setHours(0, 0, 0, 0);
    return { startMs: start.getTime(), endMs: now.getTime(), label: 'Last 30 Days' };
  }

  if (rangeType === DATE_RANGES.THIS_MONTH) {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    return { startMs: start.getTime(), endMs: now.getTime(), label: 'This Month' };
  }

  if (rangeType === DATE_RANGES.PREVIOUS_MONTH) {
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
    return { startMs: start.getTime(), endMs: end.getTime(), label: 'Previous Month' };
  }

  if (rangeType === DATE_RANGES.CUSTOM && customStart) {
    const start = new Date(customStart);
    start.setHours(0, 0, 0, 0);
    const end = customEnd ? new Date(customEnd) : new Date(customStart);
    end.setHours(23, 59, 59, 999);
    return { startMs: start.getTime(), endMs: end.getTime(), label: 'Custom Range' };
  }

  // Default to 7 days
  const defaultStart = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  defaultStart.setHours(0, 0, 0, 0);
  return { startMs: defaultStart.getTime(), endMs: now.getTime(), label: 'Last 7 Days' };
}

/**
 * Filter orders by date range
 */
function filterOrdersByDateRange(orders = [], rangeType = DATE_RANGES.LAST_7_DAYS, customStart = null, customEnd = null) {
  if (!Array.isArray(orders)) return [];
  const { startMs, endMs } = getDateRangeBounds(rangeType, customStart, customEnd);
  return orders.filter(o => {
    const ts = getOrderTimestamp(o);
    if (!ts) return false;
    return ts >= startMs && ts <= endMs;
  });
}

/**
 * Filter orders by service
 */
function filterOrdersByService(orders = [], serviceType = REPORT_SERVICES.ALL) {
  if (!Array.isArray(orders)) return [];
  if (!serviceType || serviceType === REPORT_SERVICES.ALL) return orders;
  return orders.filter(o => {
    const resolved = resolveOrderServiceType(o);
    return resolved === serviceType;
  });
}

/**
 * Filter orders by payment method and status
 */
function filterOrdersByPayment(orders = [], paymentMethod = 'ALL', paymentStatus = 'ALL') {
  if (!Array.isArray(orders)) return [];
  return orders.filter(o => {
    // Payment Method Match
    if (paymentMethod !== 'ALL') {
      const pm = (o.paymentMethod || 'COD').toUpperCase();
      if (paymentMethod === 'CASH' && pm !== 'COD' && pm !== 'CASH') return false;
      if (paymentMethod === 'UPI' && pm !== 'MANUAL_UPI' && pm !== 'UPI' && pm !== 'ONLINE') return false;
      if (paymentMethod === 'ONLINE' && pm !== 'ONLINE' && pm !== 'MANUAL_UPI' && pm !== 'UPI') return false;
    }

    // Payment Status Match
    if (paymentStatus !== 'ALL') {
      const ps = (o.paymentStatus || 'pending').toLowerCase();
      if (paymentStatus === 'PAID' && ps !== 'paid' && ps !== 'verified' && ps !== 'completed') return false;
      if (paymentStatus === 'PENDING' && ps !== 'pending' && ps !== 'pending_verification') return false;
      if (paymentStatus === 'FAILED' && ps !== 'failed' && ps !== 'rejected') return false;
      if (paymentStatus === 'SETTLED' && !o.settled && ps !== 'settled') return false;
    }

    return true;
  });
}

/**
 * Apply composite filters to order dataset
 */
function applyReportFilters(orders = [], {
  dateRange = DATE_RANGES.LAST_7_DAYS,
  customStart = null,
  customEnd = null,
  service = REPORT_SERVICES.ALL,
  paymentMethod = 'ALL',
  paymentStatus = 'ALL',
  searchQuery = '',
} = {}) {
  let result = filterOrdersByDateRange(orders, dateRange, customStart, customEnd);
  result = filterOrdersByService(result, service);
  result = filterOrdersByPayment(result, paymentMethod, paymentStatus);

  if (searchQuery && searchQuery.trim()) {
    const q = searchQuery.toLowerCase().trim();
    result = result.filter(o => {
      const id = (o.orderId || o.id || '').toLowerCase();
      const cust = (o.customerName || '').toLowerCase();
      const phone = (o.customerPhone || '').toLowerCase();
      const merch = (o.merchantName || o.restaurantName || '').toLowerCase();
      const rider = (o.riderName || o.driverName || '').toLowerCase();
      return id.includes(q) || cust.includes(q) || phone.includes(q) || merch.includes(q) || rider.includes(q);
    });
  }

  return result;
}

/**
 * Calculate Authoritative Executive Overview Metrics
 */
function calculateExecutiveOverview(orders = [], extra = {}) {
  if (!Array.isArray(orders)) return createZeroOverview();

  let totalOrders = orders.length;
  let activeOrders = 0;
  let completedOrders = 0;
  let cancelledOrders = 0;
  let pendingOrders = 0;

  let grossRevenue = 0;
  let deliveryFees = 0;
  let serviceFees = 0;
  let discounts = 0;
  let taxes = 0;
  let packagingFees = 0;
  let riderEarnings = 0;
  let merchantEarnings = 0;
  let platformEarnings = 0;

  let cashCollected = 0;
  let onlinePayments = 0;
  let pendingPayments = 0;
  let settledPayments = 0;

  const customerIdSet = new Set();

  for (const o of orders) {
    const status = (o.status || '').toLowerCase();
    const isCancelled = isOrderCancelled(o) || status === 'cancelled' || status === 'rejected';
    const isCompleted = status === 'delivered' || status === 'completed' || status === 'ride_completed';

    if (o.customerId || o.customerPhone || o.userId) {
      customerIdSet.add(o.customerId || o.customerPhone || o.userId);
    }

    if (isCancelled) {
      cancelledOrders++;
    } else if (isCompleted) {
      completedOrders++;
    } else {
      pendingOrders++;
      activeOrders++;
    }

    // Authoritative Amount extraction from stored billing snapshot or order fields
    const snapshot = o.billingSnapshot || o.billingResult || o.billing || {};
    const totalAmount = Number(o.totalAmount || snapshot.grandTotal || o.confirmedPrice || o.amount || 0);
    const delFee = Number(snapshot.deliveryCharge ?? o.deliveryFee ?? o.deliveryCharge ?? snapshot.distanceCharge ?? o.distanceCharge ?? 0);
    const srvFee = Number(snapshot.platformFee ?? o.serviceFee ?? o.platformFee ?? 0);
    const disc = Number(snapshot.discount ?? o.discount ?? o.discountAmount ?? 0);
    const tax = Number(snapshot.taxes ?? o.taxes ?? o.tax ?? 0);
    const pkg = Number(snapshot.packagingFee ?? o.packagingFee ?? 0);

    const pm = (o.paymentMethod || 'COD').toUpperCase();
    const ps = (o.paymentStatus || 'pending').toLowerCase();

    // Only count completed financial transactions into realized revenue
    if (isCompleted) {
      grossRevenue += totalAmount;
      deliveryFees += delFee;
      serviceFees += srvFee;
      discounts += disc;
      taxes += tax;
      packagingFees += pkg;

      // Rider Share
      const riderPayout = Number(o.driverEarnings || o.riderEarnings || o.riderPayout || delFee || (totalAmount * 0.7));
      riderEarnings += riderPayout;

      // Merchant Share
      const itemTotal = Number(snapshot.itemTotal ?? o.itemTotal ?? (totalAmount - delFee - srvFee - tax - pkg + disc));
      const commission = Number(snapshot.commission ?? o.commission ?? (itemTotal * 0.1));
      const merchPayout = Number(o.merchantEarnings || (itemTotal - commission));
      merchantEarnings += Math.max(0, merchPayout);

      // Platform Retained Share
      platformEarnings += Math.max(0, srvFee + commission);

      // Payment Method Breakdown
      if (pm === 'COD' || pm === 'CASH' || o.cashCollected) {
        cashCollected += totalAmount;
      } else {
        onlinePayments += totalAmount;
      }

      if (o.settled || ps === 'settled') {
        settledPayments += totalAmount;
      } else {
        pendingPayments += totalAmount;
      }
    }
  }

  const netRevenue = platformEarnings > 0 ? platformEarnings : Math.max(0, grossRevenue - merchantEarnings - riderEarnings);

  const activeMerchants = Array.isArray(extra.merchants) && extra.merchants.length > 0
    ? extra.merchants.filter(m => m.isActive !== false && m.status !== 'inactive').length
    : (extra.activeMerchants || 0);

  const activeRiders = Array.isArray(extra.riders) && extra.riders.length > 0
    ? extra.riders.filter(r => r.status === 'ACTIVE' || r.isOnline || r.isActive).length
    : (extra.activeRiders || 0);

  const registeredCustomers = Array.isArray(extra.users) && extra.users.length > 0
    ? extra.users.length
    : (extra.registeredCustomers || customerIdSet.size || 0);

  return {
    totalOrders,
    activeOrders,
    pendingOrders,
    completedOrders,
    cancelledOrders,
    totalRevenue: Math.round(grossRevenue),
    grossRevenue: Math.round(grossRevenue),
    netRevenue: Math.round(netRevenue),
    deliveryRevenue: Math.round(deliveryFees),
    deliveryFees: Math.round(deliveryFees),
    platformFees: Math.round(serviceFees),
    serviceFees: Math.round(serviceFees),
    discounts: Math.round(discounts),
    taxes: Math.round(taxes),
    packagingFees: Math.round(packagingFees),
    riderEarnings: Math.round(riderEarnings),
    merchantEarnings: Math.round(merchantEarnings),
    platformEarnings: Math.round(platformEarnings),
    cashCollected: Math.round(cashCollected),
    onlinePayments: Math.round(onlinePayments),
    pendingPayments: Math.round(pendingPayments),
    settledPayments: Math.round(settledPayments),
    activeMerchants,
    activeRiders,
    registeredCustomers,
    avgOrderValue: completedOrders > 0 ? Math.round(grossRevenue / completedOrders) : 0,
    completionRate: totalOrders > 0 ? Math.round((completedOrders / totalOrders) * 100) : 0,
    cancellationRate: totalOrders > 0 ? Math.round((cancelledOrders / totalOrders) * 100) : 0,
  };
}

function createZeroOverview() {
  return {
    totalOrders: 0,
    activeOrders: 0,
    pendingOrders: 0,
    completedOrders: 0,
    cancelledOrders: 0,
    totalRevenue: 0,
    grossRevenue: 0,
    netRevenue: 0,
    deliveryRevenue: 0,
    deliveryFees: 0,
    platformFees: 0,
    serviceFees: 0,
    discounts: 0,
    taxes: 0,
    packagingFees: 0,
    riderEarnings: 0,
    merchantEarnings: 0,
    platformEarnings: 0,
    cashCollected: 0,
    onlinePayments: 0,
    pendingPayments: 0,
    settledPayments: 0,
    activeMerchants: 0,
    activeRiders: 0,
    registeredCustomers: 0,
    avgOrderValue: 0,
    completionRate: 0,
    cancellationRate: 0,
  };
}

/**
 * Calculate Realtime Operational Queue Metrics
 */
function calculateOperationalMetrics(orders = []) {
  if (!Array.isArray(orders)) return {};

  const counts = {
    awaitingReview: 0,
    awaitingPricing: 0,
    preparing: 0,
    readyForPickup: 0,
    awaitingDriver: 0,
    outForDelivery: 0,
    otpPending: 0,
    paymentPending: 0,
    settlementPending: 0,
    cancelled: 0,
  };

  for (const o of orders) {
    const status = (o.status || '').toLowerCase();
    const ps = (o.paymentStatus || '').toLowerCase();

    if (status === 'pending_admin_review' || status === 'placed' || status === 'requested' || status === 'new') {
      counts.awaitingReview++;
    } else if (status === 'quote_ready' || status === 'awaiting_pricing') {
      counts.awaitingPricing++;
    } else if (status === 'admin_accepted' || status === 'preparing') {
      counts.preparing++;
    } else if (status === 'ready_for_pickup' || status === 'confirmed') {
      counts.readyForPickup++;
    } else if (status === 'pending_driver_assignment' || (!o.riderId && !o.driverId && !isTerminalOrder(o))) {
      counts.awaitingDriver++;
    } else if (status === 'picked_up' || status === 'out_for_delivery' || status === 'on_the_way' || status === 'in_progress' || status === 'ride_started') {
      counts.outForDelivery++;
    }

    if (!o.otpVerified && (o.deliveryOtp || o.passengerOtp) && !isTerminalOrder(o)) {
      counts.otpPending++;
    }

    if (ps === 'pending' || ps === 'pending_verification') {
      counts.paymentPending++;
    }

    if (!o.settled && (status === 'delivered' || status === 'completed')) {
      counts.settlementPending++;
    }

    if (status === 'cancelled' || status === 'rejected') {
      counts.cancelled++;
    }
  }

  return counts;
}

/**
 * Calculate Service Breakdown (Orders & Revenue by Service across all 6 services)
 */
function calculateServiceBreakdown(orders = []) {
  const result = {
    FOOD_ORDER: { orders: 0, count: 0, completed: 0, cancelled: 0, pending: 0, grossSales: 0, revenue: 0, discounts: 0, deliveryCharges: 0, platformFees: 0, packagingFees: 0, taxes: 0, netRevenue: 0 },
    SHOP_ORDER: { orders: 0, count: 0, completed: 0, cancelled: 0, pending: 0, grossSales: 0, revenue: 0, discounts: 0, deliveryCharges: 0, platformFees: 0, packagingFees: 0, taxes: 0, netRevenue: 0 },
    GROCERY_REQUEST: { orders: 0, count: 0, completed: 0, cancelled: 0, pending: 0, grossSales: 0, revenue: 0, discounts: 0, deliveryCharges: 0, platformFees: 0, packagingFees: 0, taxes: 0, netRevenue: 0 },
    RIDE_BOOKING: { orders: 0, count: 0, completed: 0, cancelled: 0, pending: 0, grossSales: 0, revenue: 0, discounts: 0, deliveryCharges: 0, platformFees: 0, packagingFees: 0, taxes: 0, netRevenue: 0 },
    PICKUP_DROP: { orders: 0, count: 0, completed: 0, cancelled: 0, pending: 0, grossSales: 0, revenue: 0, discounts: 0, deliveryCharges: 0, platformFees: 0, packagingFees: 0, taxes: 0, netRevenue: 0 },
    MEAT_AND_EGGS: { orders: 0, count: 0, completed: 0, cancelled: 0, pending: 0, grossSales: 0, revenue: 0, discounts: 0, deliveryCharges: 0, platformFees: 0, packagingFees: 0, taxes: 0, netRevenue: 0 },
  };

  for (const o of orders) {
    const s = resolveOrderServiceType(o);
    if (!result[s]) continue;

    result[s].orders++;
    result[s].count++;

    const status = (o.status || '').toLowerCase();
    const isCompleted = status === 'delivered' || status === 'completed' || status === 'ride_completed';
    const isCancelled = isOrderCancelled(o) || status === 'cancelled' || status === 'rejected';

    const snapshot = o.billingSnapshot || o.billingResult || o.billing || {};
    const totalAmount = Number(o.totalAmount || snapshot.grandTotal || o.confirmedPrice || 0);
    const delCharge = Number(snapshot.deliveryCharge ?? o.deliveryCharge ?? o.deliveryFee ?? snapshot.distanceCharge ?? o.distanceCharge ?? 0);
    const platFee = Number(snapshot.platformFee ?? o.platformFee ?? o.serviceFee ?? 0);
    const disc = Number(snapshot.discount ?? o.discount ?? o.discountAmount ?? 0);
    const tax = Number(snapshot.taxes ?? o.taxes ?? o.tax ?? 0);
    const pkg = Number(snapshot.packagingFee ?? o.packagingFee ?? 0);

    if (isCompleted) {
      result[s].completed++;
      result[s].grossSales += totalAmount;
      result[s].revenue += totalAmount;
      result[s].discounts += disc;
      result[s].deliveryCharges += delCharge;
      result[s].platformFees += platFee;
      result[s].packagingFees += pkg;
      result[s].taxes += tax;
      
      const itemTotal = Number(snapshot.itemTotal ?? o.itemTotal ?? (totalAmount - delCharge - platFee - tax - pkg + disc));
      const commission = Number(snapshot.commission ?? o.commission ?? (itemTotal * 0.1));
      result[s].netRevenue += Math.max(0, platFee + commission);
    } else if (isCancelled) {
      result[s].cancelled++;
    } else {
      result[s].pending++;
    }
  }

  // Round values cleanly
  for (const key of Object.keys(result)) {
    const item = result[key];
    item.grossSales = Math.round(item.grossSales);
    item.revenue = Math.round(item.revenue);
    item.discounts = Math.round(item.discounts);
    item.deliveryCharges = Math.round(item.deliveryCharges);
    item.platformFees = Math.round(item.platformFees);
    item.packagingFees = Math.round(item.packagingFees);
    item.taxes = Math.round(item.taxes);
    item.netRevenue = Math.round(item.netRevenue);
  }

  return result;
}

/**
 * Calculate Revenue Breakdown hierarchy
 */
function calculateRevenueBreakdown(orders = []) {
  let grossOrderValue = 0;
  let discounts = 0;
  let deliveryCharges = 0;
  let platformFees = 0;
  let packagingCharges = 0;
  let taxes = 0;
  let netCollectedAmount = 0;

  for (const o of orders) {
    const status = (o.status || '').toLowerCase();
    const isCompleted = status === 'delivered' || status === 'completed' || status === 'ride_completed';
    if (!isCompleted) continue;

    const snapshot = o.billingSnapshot || o.billingResult || o.billing || {};
    const totalAmount = Number(o.totalAmount || snapshot.grandTotal || o.confirmedPrice || 0);
    const delCharge = Number(snapshot.deliveryCharge ?? o.deliveryCharge ?? o.deliveryFee ?? snapshot.distanceCharge ?? o.distanceCharge ?? 0);
    const platFee = Number(snapshot.platformFee ?? o.platformFee ?? o.serviceFee ?? 0);
    const disc = Number(snapshot.discount ?? o.discount ?? o.discountAmount ?? 0);
    const tax = Number(snapshot.taxes ?? o.taxes ?? o.tax ?? 0);
    const pkg = Number(snapshot.packagingFee ?? o.packagingFee ?? 0);
    const itemTotal = Number(snapshot.itemTotal ?? o.itemTotal ?? (totalAmount - delCharge - platFee - tax - pkg + disc));

    grossOrderValue += itemTotal + delCharge + platFee + pkg + tax;
    discounts += disc;
    deliveryCharges += delCharge;
    platformFees += platFee;
    packagingCharges += pkg;
    taxes += tax;
    netCollectedAmount += totalAmount;
  }

  return {
    grossOrderValue: Math.round(grossOrderValue),
    discounts: Math.round(discounts),
    deliveryCharges: Math.round(deliveryCharges),
    platformFees: Math.round(platformFees),
    packagingCharges: Math.round(packagingCharges),
    taxes: Math.round(taxes),
    netCollectedAmount: Math.round(netCollectedAmount),
  };
}

/**
 * Calculate Time Series Revenue & Order Trend
 */
function calculateTimeSeriesTrend(orders = [], days = 7) {
  const dataMap = new Map();
  const now = new Date();

  // Initialize slots
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const label = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
    dataMap.set(key, { key, label, orders: 0, completed: 0, revenue: 0 });
  }

  for (const o of orders) {
    const ts = getOrderTimestamp(o);
    if (!ts) continue;
    const d = new Date(ts);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

    if (dataMap.has(key)) {
      const entry = dataMap.get(key);
      entry.orders++;
      const status = (o.status || '').toLowerCase();
      if (status === 'delivered' || status === 'completed' || status === 'ride_completed') {
        entry.completed++;
        entry.revenue += Number(o.totalAmount || o.billing?.grandTotal || o.confirmedPrice || 0);
      }
    }
  }

  return Array.from(dataMap.values());
}

/**
 * Calculate Rider Performance Report
 */
function calculateRiderPerformanceReport(orders = [], riders = []) {
  const riderMap = new Map();

  // Initialize from known riders list
  if (Array.isArray(riders)) {
    for (const r of riders) {
      if (r && r.id) {
        riderMap.set(r.id, {
          riderId: r.id,
          riderName: r.name || 'Driver Staff',
          riderPhone: r.phone || r.mobile || '-',
          vehicleType: r.vehicleType || 'BIKE',
          assignedCount: 0,
          acceptedCount: 0,
          pickedUpCount: 0,
          deliveredCount: 0,
          cancelledCount: 0,
          earnings: 0,
          cashCollected: 0,
          onlineSettlements: 0,
          pendingSettlement: 0,
        });
      }
    }
  }

  for (const o of orders) {
    const rId = o.riderId || o.driverId;
    if (!rId) continue;

    if (!riderMap.has(rId)) {
      riderMap.set(rId, {
        riderId: rId,
        riderName: o.riderName || o.driverName || 'Staff Partner',
        riderPhone: o.riderPhone || o.driverPhone || '-',
        vehicleType: o.vehicleType || 'BIKE',
        assignedCount: 0,
        acceptedCount: 0,
        pickedUpCount: 0,
        deliveredCount: 0,
        cancelledCount: 0,
        earnings: 0,
        cashCollected: 0,
        onlineSettlements: 0,
        pendingSettlement: 0,
      });
    }

    const r = riderMap.get(rId);
    r.assignedCount++;

    const status = (o.status || '').toLowerCase();
    const amount = Number(o.totalAmount || o.billing?.grandTotal || 0);
    const payout = Number(o.driverEarnings || o.riderEarnings || o.deliveryFee || (amount * 0.7));

    if (status === 'rider_accepted' || status === 'driver_accepted') {
      r.acceptedCount++;
    } else if (status === 'picked_up' || status === 'out_for_delivery' || status === 'in_progress') {
      r.acceptedCount++;
      r.pickedUpCount++;
    } else if (status === 'delivered' || status === 'completed' || status === 'ride_completed') {
      r.acceptedCount++;
      r.pickedUpCount++;
      r.deliveredCount++;
      r.earnings += payout;

      const pm = (o.paymentMethod || 'COD').toUpperCase();
      if (pm === 'COD' || pm === 'CASH' || o.cashCollected) {
        r.cashCollected += amount;
      } else {
        r.onlineSettlements += amount;
      }

      if (!o.settled) {
        r.pendingSettlement += payout;
      }
    } else if (status === 'cancelled' || status === 'rejected') {
      r.cancelledCount++;
    }
  }

  const list = Array.from(riderMap.values());
  list.forEach(r => {
    r.completionRate = r.assignedCount > 0 ? Math.round((r.deliveredCount / r.assignedCount) * 100) : 0;
  });

  list.sort((a, b) => b.deliveredCount - a.deliveredCount);
  return list;
}

/**
 * Calculate Merchant / Vendor Performance Report
 */
function calculateMerchantPerformanceReport(orders = [], merchants = [], sortBy = 'sales') {
  const merchantMap = new Map();

  if (Array.isArray(merchants)) {
    for (const m of merchants) {
      if (m && m.id) {
        merchantMap.set(m.id, {
          merchantId: m.id,
          merchantName: m.name || m.restaurantName || 'Merchant Partner',
          category: m.businessType || m.category || 'Store',
          ordersCount: 0,
          completedCount: 0,
          cancelledCount: 0,
          grossSales: 0,
          platformCommission: 0,
          merchantPayable: 0,
          isActive: m.isOpen !== false && m.status !== 'inactive',
        });
      }
    }
  }

  for (const o of orders) {
    const mId = o.merchantId || o.restaurantId || o.shopId;
    if (!mId) continue;

    if (!merchantMap.has(mId)) {
      merchantMap.set(mId, {
        merchantId: mId,
        merchantName: o.merchantName || o.restaurantName || 'Partner Store',
        category: o.serviceType || 'Store',
        ordersCount: 0,
        completedCount: 0,
        cancelledCount: 0,
        grossSales: 0,
        platformCommission: 0,
        merchantPayable: 0,
        isActive: true,
      });
    }

    const m = merchantMap.get(mId);
    m.ordersCount++;

    const status = (o.status || '').toLowerCase();
    const snapshot = o.billingSnapshot || o.billingResult || o.billing || {};
    const amount = Number(o.totalAmount || snapshot.grandTotal || o.confirmedPrice || 0);
    const itemTotal = Number(snapshot.itemTotal ?? o.itemTotal ?? amount);
    const commission = Number(snapshot.commission ?? o.commission ?? (itemTotal * 0.1));

    if (status === 'delivered' || status === 'completed' || status === 'ride_completed') {
      m.completedCount++;
      m.grossSales += amount;
      m.platformCommission += commission;
      m.merchantPayable += Math.max(0, itemTotal - commission);
    } else if (status === 'cancelled' || status === 'rejected') {
      m.cancelledCount++;
    }
  }

  const list = Array.from(merchantMap.values());
  list.forEach(m => {
    m.grossSales = Math.round(m.grossSales);
    m.platformCommission = Math.round(m.platformCommission);
    m.merchantPayable = Math.round(m.merchantPayable);
    m.avgOrderValue = m.completedCount > 0 ? Math.round(m.grossSales / m.completedCount) : 0;
    m.completionRate = m.ordersCount > 0 ? Math.round((m.completedCount / m.ordersCount) * 100) : 0;
    // aliases for flexible caller access
    m.orders = m.ordersCount;
    m.sales = m.grossSales;
    m.aov = m.avgOrderValue;
    m.completed = m.completedCount;
    m.cancelled = m.cancelledCount;
  });

  // Sorting
  if (sortBy === 'orders') {
    list.sort((a, b) => b.ordersCount - a.ordersCount);
  } else if (sortBy === 'aov') {
    list.sort((a, b) => b.avgOrderValue - a.avgOrderValue);
  } else if (sortBy === 'cancellations') {
    list.sort((a, b) => b.cancelledCount - a.cancelledCount);
  } else {
    // Default 'sales'
    list.sort((a, b) => b.grossSales - a.grossSales);
  }

  return list;
}

/**
 * Calculate Customer Activity Report
 */
function calculateCustomerActivityReport(orders = []) {
  const custMap = new Map();

  for (const o of orders) {
    const cId = o.customerId || o.customerPhone || 'guest_user';
    if (!custMap.has(cId)) {
      custMap.set(cId, {
        customerId: cId,
        customerName: o.customerName || 'Customer',
        customerPhone: o.customerPhone || '-',
        totalOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        totalSpent: 0,
        lastOrderAt: o.createdAt || o.timestamp || null,
        favoriteService: resolveOrderServiceType(o),
      });
    }

    const c = custMap.get(cId);
    c.totalOrders++;

    const status = (o.status || '').toLowerCase();
    if (status === 'delivered' || status === 'completed' || status === 'ride_completed') {
      c.completedOrders++;
      c.totalSpent += Number(o.totalAmount || o.billing?.grandTotal || o.confirmedPrice || 0);
    } else if (status === 'cancelled' || status === 'rejected') {
      c.cancelledOrders++;
    }

    const orderTs = getOrderTimestamp(o);
    const lastTs = getOrderTimestamp({ createdAt: c.lastOrderAt });
    if (orderTs > lastTs) {
      c.lastOrderAt = o.createdAt;
      c.favoriteService = resolveOrderServiceType(o);
    }
  }

  const list = Array.from(custMap.values());
  list.forEach(c => {
    c.avgOrderValue = c.completedOrders > 0 ? Math.round(c.totalSpent / c.completedOrders) : 0;
  });

  list.sort((a, b) => b.totalSpent - a.totalSpent);
  return list;
}

/**
 * Generate CSV data export string
 */
function generateReportCsv(reportType = 'orders', dataset = [], filters = {}) {
  if (!Array.isArray(dataset) || dataset.length === 0) {
    return 'No data available for export.\n';
  }

  const escapeCsv = (str) => {
    if (str === null || str === undefined) return '""';
    const s = String(str).replace(/"/g, '""');
    return `"${s}"`;
  };

  let headers = [];
  let rows = [];

  if (reportType === 'services') {
    headers = [
      'Service Key', 'Service Name', 'Total Orders', 'Completed Orders', 'Cancelled Orders',
      'Pending Orders', 'Gross Sales (INR)', 'Discounts (INR)', 'Delivery Charges (INR)',
      'Platform Fees (INR)', 'Packaging Charges (INR)', 'Taxes / GST (INR)', 'Net Revenue (INR)'
    ];

    rows = dataset.map(s => [
      escapeCsv(s.key || s.serviceKey),
      escapeCsv(s.name || SERVICE_DISPLAY_NAMES[s.key] || s.key),
      s.orders ?? s.count ?? 0,
      s.completed ?? 0,
      s.cancelled ?? 0,
      s.pending ?? 0,
      s.grossSales ?? s.revenue ?? 0,
      s.discounts ?? 0,
      s.deliveryCharges ?? 0,
      s.platformFees ?? 0,
      s.packagingFees ?? 0,
      s.taxes ?? 0,
      s.netRevenue ?? 0,
    ]);
  } else if (reportType === 'orders') {
    headers = [
      'Order ID', 'Service', 'Customer Name', 'Customer Phone', 'Merchant', 'Rider / Driver',
      'Total Amount (INR)', 'Delivery Fee', 'Service Fee', 'Discount', 'Payment Method',
      'Payment Status', 'Order Status', 'Created At'
    ];

    rows = dataset.map(o => [
      escapeCsv(o.orderId || o.id),
      escapeCsv(SERVICE_DISPLAY_NAMES[resolveOrderServiceType(o)] || o.serviceType),
      escapeCsv(o.customerName || 'Customer'),
      escapeCsv(o.customerPhone || '-'),
      escapeCsv(o.merchantName || o.restaurantName || '-'),
      escapeCsv(o.riderName || o.driverName || '-'),
      o.totalAmount || o.billing?.grandTotal || 0,
      o.deliveryFee || o.deliveryCharge || 0,
      o.serviceFee || o.platformFee || 0,
      o.discount || 0,
      escapeCsv(o.paymentMethod || 'COD'),
      escapeCsv(o.paymentStatus || 'pending'),
      escapeCsv(o.status || 'placed'),
      escapeCsv(o.createdAt || o.timestamp || '-')
    ]);
  } else if (reportType === 'riders') {
    headers = [
      'Rider ID', 'Rider Name', 'Phone', 'Vehicle Type', 'Assigned Deliveries',
      'Completed Deliveries', 'Cancelled', 'Completion Rate (%)', 'Total Earnings (INR)',
      'Cash Collected (INR)', 'Online Settlements (INR)', 'Pending Payout (INR)'
    ];

    rows = dataset.map(r => [
      escapeCsv(r.riderId),
      escapeCsv(r.riderName),
      escapeCsv(r.riderPhone),
      escapeCsv(r.vehicleType),
      r.assignedCount,
      r.deliveredCount,
      r.cancelledCount,
      `${r.completionRate}%`,
      r.earnings,
      r.cashCollected,
      r.onlineSettlements,
      r.pendingSettlement
    ]);
  } else if (reportType === 'merchants') {
    headers = [
      'Merchant ID', 'Merchant Name', 'Category', 'Total Orders', 'Completed Orders',
      'Cancelled Orders', 'Completion Rate (%)', 'Gross Sales (INR)', 'Platform Fee (INR)',
      'Merchant Payable (INR)', 'Avg Order Value (INR)'
    ];

    rows = dataset.map(m => [
      escapeCsv(m.merchantId),
      escapeCsv(m.merchantName),
      escapeCsv(m.category),
      m.ordersCount,
      m.completedCount,
      m.cancelledCount,
      `${m.completionRate}%`,
      m.grossSales,
      m.platformCommission,
      m.merchantPayable,
      m.avgOrderValue
    ]);
  } else if (reportType === 'customers') {
    headers = [
      'Customer ID', 'Customer Name', 'Phone', 'Total Orders', 'Completed Orders',
      'Total Spending (INR)', 'Avg Order Value (INR)', 'Favorite Service', 'Last Order Date'
    ];

    rows = dataset.map(c => [
      escapeCsv(c.customerId),
      escapeCsv(c.customerName),
      escapeCsv(c.customerPhone),
      c.totalOrders,
      c.completedOrders,
      c.totalSpent,
      c.avgOrderValue,
      escapeCsv(SERVICE_DISPLAY_NAMES[c.favoriteService] || c.favoriteService),
      escapeCsv(c.lastOrderAt || '-')
    ]);
  }

  const csvContent = [
    headers.join(','),
    ...rows.map(r => r.join(','))
  ].join('\n');

  return csvContent;
}

// Dual ESM/CJS compatibility exports
const exportsObj = {
  REPORT_SERVICES,
  SERVICE_DISPLAY_NAMES,
  DATE_RANGES,
  getOrderTimestamp,
  getDateRangeBounds,
  filterOrdersByDateRange,
  filterOrdersByService,
  filterOrdersByPayment,
  applyReportFilters,
  calculateExecutiveOverview,
  calculateOperationalMetrics,
  calculateServiceBreakdown,
  calculateRevenueBreakdown,
  calculateTimeSeriesTrend,
  calculateRiderPerformanceReport,
  calculateMerchantPerformanceReport,
  calculateCustomerActivityReport,
  generateReportCsv,
};

if (typeof exports !== 'undefined') {
  try {
    Object.defineProperty(exports, '__esModule', { value: true });
  } catch (e) {}
  Object.assign(exports, exportsObj);
}
module.exports = exportsObj;
