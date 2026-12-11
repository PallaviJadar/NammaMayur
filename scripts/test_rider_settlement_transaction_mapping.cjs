/**
 * NammaMayur & DevXign — Test Suite 6: Transaction-Level Mapping & Data Formatting
 * Verifies that every transaction returned to the UI has authentic, non-null, properly formatted fields
 */

const assert = require('assert');
const {
  resolveRiderFinancialSummary,
  PAYOUT_STATUS,
} = require('../packages/shared/services/riderSettlementService');

console.log('======================================================================');
console.log('  TEST: RIDER SETTLEMENT TRANSACTION-LEVEL MAPPING');
console.log('======================================================================\n');

let totalPassed = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`  ✅ [PASS] ${name}`);
    totalPassed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${name}`);
    console.error(`     ${err.message}`);
    process.exit(1);
  }
}

const mockOrders = [
  {
    id: 'ord_real_food_101',
    orderId: 'ord_real_food_101',
    riderId: 'rider_mapping_test',
    serviceType: 'FOOD_ORDER',
    restaurantName: 'Hotel Mayur Biryani',
    totalAmount: 250,
    paymentMethod: 'CASH',
    driverPayout: 40,
    status: 'delivered',
    createdAt: '2026-08-29T02:00:00.000Z',
    deliveredAt: '2026-08-29T02:30:00.000Z',
  },
  {
    id: 'ord_real_grocery_102',
    orderId: 'ord_real_grocery_102',
    riderId: 'rider_mapping_test',
    serviceType: 'GROCERY_ORDER',
    merchantName: 'Banhatti Supermarket',
    totalAmount: 480,
    paymentMethod: 'UPI',
    driverPayout: 60,
    status: 'delivered',
    createdAt: '2026-08-29T03:00:00.000Z',
    deliveredAt: '2026-08-29T03:45:00.000Z',
  },
  {
    id: 'ord_real_taxi_103',
    orderId: 'ord_real_taxi_103',
    driverId: 'rider_mapping_test',
    serviceType: 'TAXI_RIDE',
    pickupAddress: 'Market Chowk',
    dropAddress: 'Jamkhandi Road',
    totalAmount: 200,
    finalFare: 200,
    paymentMethod: 'ONLINE',
    driverPayout: 45,
    status: 'ride_completed',
    createdAt: '2026-08-29T04:00:00.000Z',
    completedAt: '2026-08-29T04:20:00.000Z',
  },
];

const summary = resolveRiderFinancialSummary('rider_mapping_test', mockOrders, []);
const txList = summary.transactions;

runTest('1. Transactions list returns real order IDs without dummy #TRIP-0 values', () => {
  assert.strictEqual(txList.length, 3);
  assert.strictEqual(txList[0].id, 'ord_real_food_101');
  assert.strictEqual(txList[0].orderId, 'ord_real_food_101');
  assert.strictEqual(txList[1].id, 'ord_real_grocery_102');
  assert.strictEqual(txList[2].id, 'ord_real_taxi_103');
});

runTest('2. Service badges map accurately across Food, Grocery, and Taxi', () => {
  assert.strictEqual(txList[0].service, 'FOOD');
  assert.strictEqual(txList[1].service, 'GROCERY');
  assert.strictEqual(txList[2].service, 'TAXI');
});

runTest('3. Real order total amounts and payouts are populated with valid numbers', () => {
  // Food
  assert.strictEqual(txList[0].orderTotal, 250);
  assert.strictEqual(txList[0].payout, 40);
  assert.strictEqual(txList[0].riderEarning, 40);

  // Grocery
  assert.strictEqual(txList[1].orderTotal, 480);
  assert.strictEqual(txList[1].payout, 60);

  // Taxi
  assert.strictEqual(txList[2].orderTotal, 200);
  assert.strictEqual(txList[2].payout, 45);
});

runTest('4. Real ISO dates are preserved and parseable by standard Date constructor', () => {
  txList.forEach((tx, i) => {
    assert(tx.date, `Transaction ${i} must have date`);
    const d = new Date(tx.date);
    assert(!isNaN(d.getTime()), `Date ${tx.date} must be a valid timestamp`);
  });
});

runTest('5. Cash vs Online breakdown correctly identifies payment collection responsibility', () => {
  assert.strictEqual(txList[0].isCash, true, 'Food COD must be cash');
  assert.strictEqual(txList[0].cashCollectedAmount, 250, 'Rider collected ₹250 cash');
  assert.strictEqual(txList[0].onlinePaidAmount, 0);

  assert.strictEqual(txList[1].isCash, false, 'Grocery UPI must be online');
  assert.strictEqual(txList[1].cashCollectedAmount, 0);
  assert.strictEqual(txList[1].onlinePaidAmount, 480);

  assert.strictEqual(txList[2].isCash, false, 'Taxi prepaid must be online');
  assert.strictEqual(txList[2].onlinePaidAmount, 200);
});

runTest('6. Financial values strictly exclude undefined, null, NaN, or string [object Object]', () => {
  txList.forEach((tx, idx) => {
    assert(typeof tx.orderTotal === 'number' && !isNaN(tx.orderTotal), `tx[${idx}].orderTotal must be a number`);
    assert(typeof tx.payout === 'number' && !isNaN(tx.payout), `tx[${idx}].payout must be a number`);
    assert(tx.service && typeof tx.service === 'string', `tx[${idx}].service must be non-empty string`);
    assert(tx.id && typeof tx.id === 'string', `tx[${idx}].id must be non-empty string`);
    assert(tx.payoutStatus === PAYOUT_STATUS.PENDING || tx.payoutStatus === PAYOUT_STATUS.SETTLED, `tx[${idx}].payoutStatus must be valid enum`);
  });
});

console.log('\n======================================================================');
console.log(`  TRANSACTION MAPPING TEST RESULT: ${totalPassed}/6 Passed (100%)`);
console.log('======================================================================\n');
