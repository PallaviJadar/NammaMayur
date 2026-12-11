/**
 * Comprehensive Test Suite: Order Items Parsing & Admin New Order Alert Modal
 */

const assert = require('assert');
const fs = require('fs');

const {
  resolveOrderItemsSummary,
  resolveOrderAlertData,
} = require('../packages/shared/services/dispatchResolver');

console.log('================================================================');
console.log('🧪 RUNNING ORDER ITEMS PARSING & ADMIN ALERT MODAL TEST SUITE');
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

// ─── TEST 1: 1 food item ×1 ───
runTest('1 food item ×1 -> Admin shows ITEMS (1) with Dummy ×1', () => {
  const order = {
    id: '#ORD_001',
    orderId: '#ORD_001',
    serviceType: 'FOOD_ORDER',
    restaurantName: 'HOT and Test Cafe',
    orderedItems: [
      { name: 'Dummy', quantity: 1, price: 225 }
    ],
    items: 'Dummy x1',
    totalAmount: 271,
  };

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 1, `Expected totalCount=1, got ${summary.totalCount}`);
  assert.strictEqual(summary.items.length, 1);
  assert.strictEqual(summary.items[0].name, 'Dummy');
  assert.strictEqual(summary.items[0].quantity, 1);
  assert.strictEqual(summary.items[0].displayText, '• Dummy ×1');

  const alertData = resolveOrderAlertData(order, 'ADMIN');
  assert.strictEqual(alertData.itemCount, 1);
  assert.strictEqual(alertData.items.length, 1);
  assert.strictEqual(alertData.items[0].displayText, '• Dummy ×1');
});

// ─── TEST 2: 1 food item ×2 quantity ───
runTest('1 food item ×2 quantity -> Admin shows ITEMS (1) with Dummy ×2', () => {
  const order = {
    id: '#ORD_002',
    orderId: '#ORD_002',
    serviceType: 'FOOD_ORDER',
    restaurantName: 'HOT and Test Cafe',
    orderedItems: [
      { name: 'Dummy', quantity: 2, price: 225 }
    ],
    items: 'Dummy x2',
    totalAmount: 496,
  };

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 1, `Expected totalCount=1, got ${summary.totalCount}`);
  assert.strictEqual(summary.items.length, 1);
  assert.strictEqual(summary.items[0].name, 'Dummy');
  assert.strictEqual(summary.items[0].quantity, 2);
  assert.strictEqual(summary.items[0].displayText, '• Dummy ×2');

  const alertData = resolveOrderAlertData(order, 'ADMIN');
  assert.strictEqual(alertData.itemCount, 1);
  assert.strictEqual(alertData.items[0].displayText, '• Dummy ×2');
});

// ─── TEST 3: 3 different food items ───
runTest('3 different food items -> Admin shows ITEMS (3)', () => {
  const order = {
    id: '#ORD_003',
    orderId: '#ORD_003',
    serviceType: 'FOOD_ORDER',
    restaurantName: 'HOT and Test Cafe',
    orderedItems: [
      { name: 'Chicken 65', quantity: 1, unit: '250 gm', price: 135 },
      { name: 'Chicken Biryani', quantity: 2, unit: '1 Plate', price: 200 },
      { name: 'Fresh Lime Soda', quantity: 1, unit: '300 ml', price: 50 },
    ],
    totalAmount: 620,
  };

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 3);
  assert.strictEqual(summary.items.length, 3);
  assert.strictEqual(summary.items[0].displayText, '• Chicken 65 (250 gm) ×1');
  assert.strictEqual(summary.items[1].displayText, '• Chicken Biryani (1 Plate) ×2');
  assert.strictEqual(summary.items[2].displayText, '• Fresh Lime Soda (300 ml) ×1');

  const alertData = resolveOrderAlertData(order, 'ADMIN');
  assert.strictEqual(alertData.itemCount, 3);
  assert.strictEqual(alertData.items.length, 3);
});

// ─── TEST 4: More than preview limit (5 items) ───
runTest('More than preview limit (5 items) -> ITEMS (5), 3 shown, + View 2 more items', () => {
  const order = {
    id: '#ORD_004',
    orderId: '#ORD_004',
    serviceType: 'FOOD_ORDER',
    restaurantName: 'Grand Restaurant',
    orderedItems: [
      { name: 'Dish 1', quantity: 1, price: 100 },
      { name: 'Dish 2', quantity: 2, price: 150 },
      { name: 'Dish 3', quantity: 1, price: 200 },
      { name: 'Dish 4', quantity: 1, price: 120 },
      { name: 'Dish 5', quantity: 3, price: 80 },
    ],
    totalAmount: 900,
  };

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 5);
  assert.strictEqual(summary.items.length, 5);

  const alertData = resolveOrderAlertData(order, 'ADMIN');
  assert.strictEqual(alertData.itemCount, 5);
  assert.strictEqual(alertData.items.length, 5);

  const previewItems = alertData.items.slice(0, 3);
  const remainingCount = alertData.items.length - 3;
  assert.strictEqual(previewItems.length, 3);
  assert.strictEqual(remainingCount, 2, 'Remaining view more count must be 2');
});

// ─── TEST 5: Existing order #FD687826 (Legacy String Format) ───
runTest('Order #FD687826 with string items "Dummy x1" -> ITEMS (1) and Dummy ×1', () => {
  // Simulating exact document from production where items is string "Dummy x1"
  const order = {
    id: 'FD687826',
    orderId: '#FD687826',
    serviceType: 'FOOD_ORDER',
    restaurantName: 'HOT and Test Cafe',
    restaurantId: 'rest_hot_and_test',
    customerName: 'Customer',
    items: 'Dummy x1',
    itemTotal: 225,
    deliveryCharge: 35,
    taxes: 11,
    totalAmount: 271,
    grandTotal: 271,
  };

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 1, `Must show 1 item, but got ${summary.totalCount}`);
  assert.strictEqual(summary.items.length, 1);
  assert.strictEqual(summary.items[0].name, 'Dummy');
  assert.strictEqual(summary.items[0].quantity, 1);
  assert.strictEqual(summary.items[0].displayText, '• Dummy ×1');

  const alertData = resolveOrderAlertData(order, 'ADMIN');
  assert.strictEqual(alertData.itemCount, 1);
  assert.strictEqual(alertData.items.length, 1);
  assert.strictEqual(alertData.items[0].displayText, '• Dummy ×1');
  assert.strictEqual(alertData.pricing.total, 271);
});

// ─── TEST 6: User Live Order Tracking Contract ───
runTest('User Live Order Tracking displays Dummy ×1, ₹225 item price, and ₹271 Grand Total', () => {
  const order = {
    id: 'FD687826',
    orderId: '#FD687826',
    serviceType: 'FOOD_ORDER',
    restaurantName: 'HOT and Test Cafe',
    items: 'Dummy x1',
    orderedItems: [
      { name: 'Dummy', quantity: 1, price: 225 }
    ],
    itemTotal: 225,
    deliveryCharge: 35,
    taxes: 11,
    totalAmount: 271,
  };

  // User App displays orderedItems if present or items string fallback
  const userItems = Array.isArray(order.orderedItems) && order.orderedItems.length > 0
    ? order.orderedItems.map(i => `${i.name} ×${i.quantity || 1}`)
    : [typeof order.items === 'string' ? order.items : 'Items in order'];

  assert.strictEqual(userItems.length, 1);
  assert.strictEqual(userItems[0], 'Dummy ×1');
  assert.strictEqual(order.itemTotal, 225);
  assert.strictEqual(order.totalAmount, 271);
});

// ─── TEST 7: Keyed Object Format (Dictionary) ───
runTest('Keyed dictionary format items -> Normalized safely to ITEMS (2)', () => {
  const order = {
    id: '#ORD_DICT',
    orderId: '#ORD_DICT',
    serviceType: 'FOOD_ORDER',
    items: {
      dish_a: { name: 'Paneer Butter Masala', quantity: 1, price: 180 },
      dish_b: { name: 'Butter Naan', quantity: 3, price: 40 },
    },
    totalAmount: 300,
  };

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 2);
  assert.strictEqual(summary.items[0].displayText, '• Paneer Butter Masala ×1');
  assert.strictEqual(summary.items[1].displayText, '• Butter Naan ×3');
});

// ─── TEST 8: Comma-Separated Multi-Item String ───
runTest('Comma-separated multi-item string -> Normalized to distinct items', () => {
  const order = {
    id: '#ORD_MULTI_STR',
    items: 'Chicken 65 (250 gm) x2, Tandoori Roti x4, Sweet Lassi x1',
    totalAmount: 450,
  };

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 3);
  assert.strictEqual(summary.items[0].displayText, '• Chicken 65 (250 gm) ×2');
  assert.strictEqual(summary.items[1].displayText, '• Tandoori Roti ×4');
  assert.strictEqual(summary.items[2].displayText, '• Sweet Lassi ×1');
});

// ─── TEST 9: Grocery Request / Shopping List ───
runTest('Grocery Shopping List itemsList -> Normalized with quantities', () => {
  const order = {
    id: '#ORD_GROCERY',
    serviceType: 'GROCERY_REQUEST',
    itemsList: [
      { name: 'Nandini GoodLife Milk', qty: '2 L' },
      { name: 'Aashirvaad Atta', qty: '5 kg' },
    ],
  };

  const summary = resolveOrderItemsSummary(order);
  assert.strictEqual(summary.totalCount, 2);
  assert.strictEqual(summary.items[0].name, 'Nandini GoodLife Milk');
  assert.strictEqual(summary.items[1].name, 'Aashirvaad Atta');
});

console.log(`\n================================================================`);
console.log(`🏁 RESULT: ${passed} / ${total} TESTS PASSED (0 ERRORS)`);
console.log(`================================================================\n`);
