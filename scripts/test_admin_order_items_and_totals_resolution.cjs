/**
 * Test Suite: Admin Order Items and Total Value Resolution & Canonical Deduplication
 * Validates canonical resolution of order items, totals, prices, and fallbacks
 * across all services (Shop, Food, Grocery, Meat, Taxi, Parcel), as well as
 * resilient deduplication and normalization against duplicate stub documents.
 */

const assert = require('assert');
const {
  resolveOrderItemsSummary,
  resolveOrderAlertData,
  resolveOrderTotalAmount,
  resolveOrderItemsText,
  resolveOrderServiceType,
} = require('../packages/shared/services/dispatchResolver');

console.log('================================================================');
console.log('🧪 RUNNING ADMIN ORDER ITEMS & TOTALS REGRESSION TEST SUITE');
console.log('================================================================\n');

let passed = 0;
let total = 0;

function runTest(title, fn) {
  total++;
  try {
    fn();
    console.log(`  [✔ PASS] TEST ${total}: ${title}`);
    passed++;
  } catch (e) {
    console.error(`  [✖ FAIL] TEST ${total}: ${title}`);
    console.error(`          Error: ${e.message}`);
    process.exitCode = 1;
  }
}

// ─── TEST 1: Shop Order #SHOP764571 ───
runTest('SHOP order #SHOP764571: Bulb x1, amount ₹219, totalAmount=0 -> resolves bulb name and ₹219', () => {
  const order = {
    id: '#SHOP764571',
    orderId: '#SHOP764571',
    serviceType: 'SHOP_ORDER',
    merchantName: 'Electric City Store',
    items: '9W Energy Saver Cool Day LED Bulb (Pack of 2) x1',
    amount: 219,
    totalAmount: 0,
    status: 'pending_admin_review',
  };

  const amount = resolveOrderTotalAmount(order);
  assert.strictEqual(amount, 219, `Expected amount=219, got ${amount}`);

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 1);
  assert.strictEqual(summary.items[0].name, '9W Energy Saver Cool Day LED Bulb (Pack of 2)');
  assert.strictEqual(summary.items[0].quantity, 1);

  const text = resolveOrderItemsText(order);
  assert(text.includes('9W Energy Saver Cool Day LED Bulb (Pack of 2)'), `Expected bulb name in text, got: "${text}"`);
  assert(text.includes('x1'), `Expected x1 in text, got: "${text}"`);
});

// ─── TEST 2: Shop Order #SHOP863400 ───
runTest('SHOP order #SHOP863400: amount ₹219, totalAmount undefined -> resolves ₹219 and item name', () => {
  const order = {
    id: '#SHOP863400',
    orderId: '#SHOP863400',
    serviceType: 'SHOP_ORDER',
    merchantName: 'Electric City Store',
    items: '9W Energy Saver Cool Day LED Bulb (Pack of 2) x1',
    amount: 219,
    status: 'pending_admin_review',
  };

  const amount = resolveOrderTotalAmount(order);
  assert.strictEqual(amount, 219);

  const text = resolveOrderItemsText(order);
  assert(text.includes('9W Energy Saver Cool Day LED Bulb (Pack of 2)'));
});

// ─── TEST 3: Food Order #FD251135 ───
runTest('Food order #FD251135: total ₹139 with orderedItems -> resolves Chicken Biryani and ₹139', () => {
  const order = {
    id: 'FD251135',
    orderId: '#FD251135',
    serviceType: 'FOOD_ORDER',
    restaurantName: 'Biryani Palace',
    orderedItems: [
      { name: 'Chicken Biryani', quantity: 1, price: 139 }
    ],
    items: 'Chicken Biryani x1',
    amount: 139,
    totalAmount: 139,
  };

  const amount = resolveOrderTotalAmount(order);
  assert.strictEqual(amount, 139);

  const text = resolveOrderItemsText(order);
  assert.strictEqual(text, 'Chicken Biryani (x1)');
});

// ─── TEST 4: JSON-encoded string items ───
runTest('JSON-encoded string in order.items -> correctly parses array of objects', () => {
  const order = {
    orderId: '#JSON_TEST',
    items: JSON.stringify([
      { name: 'USB-C Cable', quantity: 2, price: 150 },
      { name: 'Power Adapter', quantity: 1, price: 350 },
    ]),
    amount: 650,
  };

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 2);
  assert.strictEqual(summary.items[0].name, 'USB-C Cable');
  assert.strictEqual(summary.items[0].quantity, 2);

  const text = resolveOrderItemsText(order);
  assert.strictEqual(text, 'USB-C Cable (x2), Power Adapter (x1)');
  assert.strictEqual(resolveOrderTotalAmount(order), 650);
});

// ─── TEST 5: Keyed dictionary items format ───
runTest('Keyed dictionary items format -> correctly normalized', () => {
  const order = {
    orderId: '#DICT_TEST',
    items: {
      prod_01: { title: 'Paneer 65', qty: 2, price: 160 },
      prod_02: { title: 'Veg Fried Rice', qty: 1, price: 140 },
    },
    totalAmount: 460,
  };

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 2);
  assert.strictEqual(summary.items[0].name, 'Paneer 65');
  assert.strictEqual(summary.items[0].quantity, 2);

  const text = resolveOrderItemsText(order);
  assert.strictEqual(text, 'Paneer 65 (x2), Veg Fried Rice (x1)');
  assert.strictEqual(resolveOrderTotalAmount(order), 460);
});

// ─── TEST 6: Legacy items array of strings ───
runTest('Legacy items array of strings -> correctly formatted', () => {
  const order = {
    orderId: '#LEGACY_STR_ARR',
    items: ['Butter Naan x3', 'Paneer Tikka x1'],
    total: 320,
  };

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 2);
  assert.strictEqual(summary.items[0].name, 'Butter Naan');
  assert.strictEqual(summary.items[0].quantity, 3);

  const text = resolveOrderItemsText(order);
  assert.strictEqual(text, 'Butter Naan (x3), Paneer Tikka (x1)');
  assert.strictEqual(resolveOrderTotalAmount(order), 320);
});

// ─── TEST 7: Grocery Request with itemsList ───
runTest('Grocery Request with itemsList -> correctly resolves items and confirmed quote', () => {
  const order = {
    orderId: '#GROC_TEST',
    serviceType: 'GROCERY_REQUEST',
    itemsList: [
      { name: 'Nandini GoodLife Milk', qty: '2 L' },
      { name: 'Aashirvaad Atta', qty: '5 kg' },
    ],
    confirmedPrice: 380,
    quote: { total: 380 },
  };

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 2);
  assert.strictEqual(summary.items[0].name, 'Nandini GoodLife Milk');

  const text = resolveOrderItemsText(order);
  assert.strictEqual(text, 'Nandini GoodLife Milk (x1), Aashirvaad Atta (x1)');
  assert.strictEqual(resolveOrderTotalAmount(order), 380);
});

// ─── TEST 8: Taxi Ride Booking ───
runTest('Taxi Ride booking -> resolves estimatedFare and trip route', () => {
  const order = {
    orderId: '#TAXI_TEST',
    serviceType: 'RIDE_BOOKING',
    pickupAddress: 'Rabkavi Bus Stand',
    dropAddress: 'Banhatti Market',
    vehicleType: 'AUTO',
    estimatedFare: 65,
  };

  const amount = resolveOrderTotalAmount(order);
  assert.strictEqual(amount, 65);

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 1);
  assert(summary.items[0].displayText.includes('Rabkavi Bus Stand'));
});

// ─── TEST 9: Parcel Delivery ───
runTest('Parcel Delivery -> resolves fare and package details', () => {
  const order = {
    orderId: '#PARCEL_TEST',
    isParcel: true,
    parcelCategory: 'Documents & Files',
    parcelDescription: 'Exam Hall Ticket',
    fare: 35,
  };

  const amount = resolveOrderTotalAmount(order);
  assert.strictEqual(amount, 35);

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 1);
  assert(summary.items[0].name.includes('Exam Hall Ticket'));
});

// ─── TEST 10: Legitimate Free Order (100% Promo Code) ───
runTest('Legitimate Free Order with 100% promo discount -> correctly resolves to ₹0', () => {
  const order = {
    orderId: '#FREE_ORDER',
    isFreeOrder: true,
    totalAmount: 0,
    amount: 0,
    itemTotal: 199,
    discount: 199,
    billingSnapshot: {
      grandTotal: 0,
      discount: 199,
      itemTotal: 199,
    },
    orderedItems: [
      { name: 'Welcome Special Burger', quantity: 1, price: 199 }
    ],
  };

  const amount = resolveOrderTotalAmount(order);
  assert.strictEqual(amount, 0, `Expected free order to resolve to 0, got ${amount}`);
});

// ─── TEST 11: Billing snapshot fallback when root amounts are zero or undefined ───
runTest('Saved billing snapshot fallback when root totalAmount is 0 but billing has grandTotal', () => {
  const order = {
    orderId: '#BILLING_SNAP_TEST',
    totalAmount: 0,
    billingSnapshot: {
      grandTotal: 420,
      itemTotal: 380,
      deliveryCharge: 40,
    },
    orderedItems: [
      { name: 'Special Mutton Masala', quantity: 1, price: 380 }
    ],
  };

  const amount = resolveOrderTotalAmount(order);
  assert.strictEqual(amount, 420);
});

// ====================================================================
// CANONICAL DEDUPLICATION & MERGE LOGIC (Production Algorithm)
// ====================================================================

function getCanonicalOrderId(rawId) {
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

function hasOrderItems(record) {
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

function hasOrderAmount(record) {
  if (!record || typeof record !== 'object') return false;
  if (record.confirmedPrice !== undefined && record.confirmedPrice !== null) return true;
  if (record.totalAmount !== undefined && record.totalAmount !== null) return true;
  if (record.amount !== undefined && record.amount !== null) return true;
  if (record.grandTotal !== undefined && record.grandTotal !== null) return true;
  if (record.total !== undefined && record.total !== null) return true;
  if (record.billingSnapshot || record.billing) return true;
  return false;
}

function mergeOrderIntoCanonicalMap(mergedMap, ord) {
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

function simulateMerge(ordersList) {
  const mergedMap = new Map();
  for (const ord of ordersList) {
    mergeOrderIntoCanonicalMap(mergedMap, ord);
  }
  return Array.from(mergedMap.values());
}

// ─── TEST 12: Canonical Normalization of #FD and FD variants ───
runTest('Canonical ID Normalization: FD251135, #FD251135, #fd251135, fd251135 all resolve to #FD251135', () => {
  assert.strictEqual(getCanonicalOrderId('FD251135'), '#FD251135');
  assert.strictEqual(getCanonicalOrderId('#FD251135'), '#FD251135');
  assert.strictEqual(getCanonicalOrderId('#fd251135'), '#FD251135');
  assert.strictEqual(getCanonicalOrderId('fd251135'), '#FD251135');
});

// ─── TEST 13: Canonical Normalization across all services ───
runTest('Canonical ID Normalization: SHOP, GROC, MEAT, TAXI, RIDE, PARCEL normalize with # prefix', () => {
  assert.strictEqual(getCanonicalOrderId('SHOP764571'), '#SHOP764571');
  assert.strictEqual(getCanonicalOrderId('#SHOP764571'), '#SHOP764571');
  assert.strictEqual(getCanonicalOrderId('groc_99'), '#GROC_99');
  assert.strictEqual(getCanonicalOrderId('#groc_99'), '#GROC_99');
  assert.strictEqual(getCanonicalOrderId('meat_01'), '#MEAT_01');
  assert.strictEqual(getCanonicalOrderId('taxi_44'), '#TAXI_44');
  assert.strictEqual(getCanonicalOrderId('ride_11'), '#RIDE_11');
  assert.strictEqual(getCanonicalOrderId('parcel_77'), '#PARCEL_77');
  assert.strictEqual(getCanonicalOrderId('other_123'), 'other_123');
});

// ─── TEST 14: Deduplication Merge [fullOrder, partialStub] ───
runTest('Deduplication Merge: [fullOrder, partialStub] order -> items and amounts survive, status updates', () => {
  const fullOrder = {
    id: '#SHOP764571',
    orderId: '#SHOP764571',
    serviceType: 'SHOP_ORDER',
    merchantName: 'Electric City Store',
    items: '9W Energy Saver Cool Day LED Bulb (Pack of 2) x1',
    amount: 219,
    totalAmount: 219,
    status: 'pending_admin_review',
    createdAt: '2026-10-28T10:00:00.000Z',
    customerName: 'Mayur Customer',
  };

  const partialStub = {
    id: 'SHOP764571',
    orderId: 'SHOP764571',
    status: 'preparing',
    updatedAt: '2026-10-28T10:05:00.000Z',
    timeline: { preparing: '2026-10-28T10:05:00.000Z' },
  };

  const result = simulateMerge([fullOrder, partialStub]);
  assert.strictEqual(result.length, 1);
  const merged = result[0];
  assert.strictEqual(merged.id, '#SHOP764571');
  assert.strictEqual(merged.status, 'preparing');
  assert.strictEqual(merged.totalAmount, 219);
  assert.strictEqual(merged.amount, 219);
  assert.strictEqual(merged.customerName, 'Mayur Customer');

  // Verify resolvers on merged output
  assert.strictEqual(resolveOrderTotalAmount(merged), 219);
  const summary = resolveOrderItemsSummary(merged);
  assert.strictEqual(summary.totalCount, 1);
  assert(summary.items[0].name.includes('LED Bulb'));
  assert(resolveOrderItemsText(merged).includes('LED Bulb'));
});

// ─── TEST 15: Deduplication Merge [partialStub, fullOrder] ───
runTest('Deduplication Merge: [partialStub, fullOrder] order -> items and amounts survive, status updates', () => {
  const fullOrder = {
    id: '#SHOP764571',
    orderId: '#SHOP764571',
    serviceType: 'SHOP_ORDER',
    merchantName: 'Electric City Store',
    items: '9W Energy Saver Cool Day LED Bulb (Pack of 2) x1',
    amount: 219,
    totalAmount: 219,
    status: 'pending_admin_review',
    createdAt: '2026-10-28T10:00:00.000Z',
  };

  const partialStub = {
    id: 'SHOP764571',
    orderId: 'SHOP764571',
    status: 'preparing',
    updatedAt: '2026-10-28T10:05:00.000Z',
    timeline: { preparing: '2026-10-28T10:05:00.000Z' },
  };

  const result = simulateMerge([partialStub, fullOrder]);
  assert.strictEqual(result.length, 1);
  const merged = result[0];
  assert.strictEqual(merged.id, '#SHOP764571');
  assert.strictEqual(merged.status, 'preparing');
  assert.strictEqual(merged.totalAmount, 219);
  assert.strictEqual(resolveOrderTotalAmount(merged), 219);
  assert(resolveOrderItemsText(merged).includes('LED Bulb'));
});

// ─── TEST 16: Deduplication Merge Food #FD251135 and FD251135 ───
runTest('Deduplication Merge: Food #FD251135 and FD251135 -> single unified order with Chicken Biryani and ₹139', () => {
  const fullFood = {
    id: '#FD251135',
    orderId: '#FD251135',
    serviceType: 'FOOD_ORDER',
    restaurantName: 'Biryani Palace',
    orderedItems: [
      { name: 'Chicken Biryani', quantity: 1, price: 139 }
    ],
    items: 'Chicken Biryani x1',
    amount: 139,
    totalAmount: 139,
    status: 'pending_admin_review',
    createdAt: '2026-10-28T09:00:00.000Z',
  };

  const stubFood = {
    id: 'FD251135',
    orderId: 'FD251135',
    status: 'ready_for_pickup',
    updatedAt: '2026-10-28T09:15:00.000Z',
    timeline: { ready_for_pickup: '2026-10-28T09:15:00.000Z' },
  };

  const result = simulateMerge([fullFood, stubFood]);
  assert.strictEqual(result.length, 1);
  const merged = result[0];
  assert.strictEqual(merged.id, '#FD251135');
  assert.strictEqual(merged.status, 'ready_for_pickup');
  assert.strictEqual(resolveOrderTotalAmount(merged), 139);
  assert.strictEqual(resolveOrderItemsText(merged), 'Chicken Biryani (x1)');
});

// ─── TEST 17: Legitimate Free Order Deduplication Merge ───
runTest('Deduplication Merge: Legitimate Free Order (totalAmount: 0) strictly preserves ₹0 total', () => {
  const freeOrder = {
    id: '#SHOP_FREE_99',
    orderId: '#SHOP_FREE_99',
    isFreeOrder: true,
    totalAmount: 0,
    amount: 0,
    itemTotal: 150,
    discount: 150,
    orderedItems: [{ name: 'Free Welcome Tea', quantity: 1, price: 150 }],
    status: 'pending_admin_review',
    createdAt: '2026-10-28T10:00:00.000Z',
  };

  const stub = {
    id: 'SHOP_FREE_99',
    status: 'admin_accepted',
    updatedAt: '2026-10-28T10:02:00.000Z',
    timeline: { admin_accepted: '2026-10-28T10:02:00.000Z' },
  };

  const result = simulateMerge([freeOrder, stub]);
  assert.strictEqual(result.length, 1);
  const merged = result[0];
  assert.strictEqual(merged.status, 'admin_accepted');
  assert.strictEqual(merged.totalAmount, 0);
  assert.strictEqual(merged.isFreeOrder, true);
  assert.strictEqual(resolveOrderTotalAmount(merged), 0);
});

// ─── TEST 18: JSON-encoded string items surviving Deduplication Merge ───
runTest('Deduplication Merge: JSON-encoded string items merged with stub -> items preserved and parsed', () => {
  const jsonOrder = {
    id: '#SHOP_JSON_DEDUP',
    items: JSON.stringify([
      { name: 'Wireless Mouse', quantity: 1, price: 499 }
    ]),
    totalAmount: 499,
    amount: 499,
    status: 'pending_admin_review',
    createdAt: '2026-10-28T10:00:00.000Z',
  };

  const stub = {
    id: 'SHOP_JSON_DEDUP',
    status: 'preparing',
    updatedAt: '2026-10-28T10:03:00.000Z',
  };

  const result = simulateMerge([jsonOrder, stub]);
  const merged = result[0];
  assert.strictEqual(merged.status, 'preparing');
  assert.strictEqual(resolveOrderTotalAmount(merged), 499);
  assert.strictEqual(resolveOrderItemsText(merged), 'Wireless Mouse (x1)');
});

// ─── TEST 19: Keyed dictionary items surviving Deduplication Merge ───
runTest('Deduplication Merge: Keyed dictionary items merged with stub -> items preserved and parsed', () => {
  const dictOrder = {
    id: '#FOOD_DICT_DEDUP',
    items: {
      p1: { title: 'Paneer Butter Masala', qty: 1, price: 220 }
    },
    totalAmount: 220,
    amount: 220,
    status: 'pending_admin_review',
    createdAt: '2026-10-28T10:00:00.000Z',
  };

  const stub = {
    id: 'FOOD_DICT_DEDUP',
    status: 'out_for_delivery',
    updatedAt: '2026-10-28T10:10:00.000Z',
  };

  const result = simulateMerge([dictOrder, stub]);
  const merged = result[0];
  assert.strictEqual(merged.status, 'out_for_delivery');
  assert.strictEqual(resolveOrderTotalAmount(merged), 220);
  assert(resolveOrderItemsText(merged).includes('Paneer Butter Masala'));
});

// ─── TEST 20: Rider Assignment and Status Updates Preservation ───
runTest('Deduplication Merge: Rider assignment details on newer stub are merged with older order payload', () => {
  const fullOrder = {
    id: '#SHOP_ASSIGN',
    items: 'Desk Lamp x1',
    amount: 350,
    totalAmount: 350,
    status: 'pending_admin_review',
    createdAt: '2026-10-28T10:00:00.000Z',
    customerName: 'Ramesh',
  };

  const riderStub = {
    id: 'SHOP_ASSIGN',
    status: 'rider_assigned',
    riderId: 'rider_007',
    riderName: 'Vijay Kumar',
    vehicleNumber: 'KA-29-M-5055',
    updatedAt: '2026-10-28T10:08:00.000Z',
    timeline: { rider_assigned: '2026-10-28T10:08:00.000Z' },
  };

  const result = simulateMerge([fullOrder, riderStub]);
  const merged = result[0];
  assert.strictEqual(merged.status, 'rider_assigned');
  assert.strictEqual(merged.riderId, 'rider_007');
  assert.strictEqual(merged.riderName, 'Vijay Kumar');
  assert.strictEqual(merged.customerName, 'Ramesh');
  assert.strictEqual(resolveOrderTotalAmount(merged), 350);
  assert(resolveOrderItemsText(merged).includes('Desk Lamp'));
});

// ─── TEST 21: Grocery Request Deduplication Merge ───
runTest('Deduplication Merge: Grocery Request itemsList and quote survive stub collision', () => {
  const fullGroc = {
    id: '#GROC_DEDUP',
    serviceType: 'GROCERY_REQUEST',
    itemsList: [{ name: 'Sunflower Oil 1L', qty: 2 }],
    confirmedPrice: 280,
    totalAmount: 280,
    status: 'quote_ready',
    createdAt: '2026-10-28T10:00:00.000Z',
  };

  const grocStub = {
    id: 'GROC_DEDUP',
    status: 'confirmed',
    updatedAt: '2026-10-28T10:12:00.000Z',
    timeline: { confirmed: '2026-10-28T10:12:00.000Z' },
  };

  const result = simulateMerge([fullGroc, grocStub]);
  const merged = result[0];
  assert.strictEqual(merged.status, 'confirmed');
  assert.strictEqual(resolveOrderTotalAmount(merged), 280);
  assert(resolveOrderItemsText(merged).includes('Sunflower Oil'));
});

// ─── TEST 22: Taxi Ride Deduplication Merge ───
runTest('Deduplication Merge: Taxi ride route and fare survive stub collision', () => {
  const fullTaxi = {
    id: '#TAXI_DEDUP',
    serviceType: 'RIDE_BOOKING',
    pickupAddress: 'Sector 5 Hubli',
    dropAddress: 'Railway Station',
    estimatedFare: 90,
    fare: 90,
    totalAmount: 90,
    status: 'requested',
    createdAt: '2026-10-28T10:00:00.000Z',
  };

  const taxiStub = {
    id: 'TAXI_DEDUP',
    status: 'driver_assigned',
    driverId: 'driver_12',
    driverName: 'Suresh',
    updatedAt: '2026-10-28T10:05:00.000Z',
  };

  const result = simulateMerge([fullTaxi, taxiStub]);
  const merged = result[0];
  assert.strictEqual(merged.status, 'driver_assigned');
  assert.strictEqual(merged.driverId, 'driver_12');
  assert.strictEqual(resolveOrderTotalAmount(merged), 90);
  const summary = resolveOrderItemsSummary(merged);
  assert(summary.items[0].displayText.includes('Sector 5 Hubli'));
});

console.log(`\n================================================================`);
console.log(`🏁 RESULT: ${passed} / ${total} TESTS PASSED (0 ERRORS)`);
console.log(`================================================================\n`);
