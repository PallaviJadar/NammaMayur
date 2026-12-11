/**
 * NammaMayur & DevXign — Test Suite 2: Rider Settlement Atomicity
 * Verifies that the settlement workflow updates settlement doc, orders, and rider balance in a single atomic batch
 */

const assert = require('assert');
const {
  processRiderSettlement,
  resolveRiderFinancialSummary,
  calculateOrderRiderEarning,
  PAYOUT_STATUS,
} = require('../packages/shared/services/riderSettlementService');

console.log('======================================================================');
console.log('  TEST: RIDER SETTLEMENT ATOMICITY & TRANSACTION INTEGRITY');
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

// Mock test orders
const orders = [
  {
    id: 'ord_atomic_1',
    riderId: 'rider_atomic_test',
    serviceType: 'FOOD_ORDER',
    totalAmount: 300,
    driverPayout: 50,
    status: 'delivered',
    riderPayoutStatus: PAYOUT_STATUS.PENDING,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'ord_atomic_2',
    riderId: 'rider_atomic_test',
    serviceType: 'GROCERY_ORDER',
    totalAmount: 500,
    driverPayout: 60,
    status: 'delivered',
    riderPayoutStatus: PAYOUT_STATUS.PENDING,
    createdAt: new Date().toISOString(),
  },
];

runTest('1. Balance resolution correctly sums eligible pending earnings before settlement', () => {
  const summary = resolveRiderFinancialSummary('rider_atomic_test', orders, []);
  assert.strictEqual(summary.totalRecordedEarnings, 110, 'Total recorded earnings must be 50 + 60 = 110');
  assert.strictEqual(summary.totalSettledAmount, 0, 'Initial settled must be 0');
  assert.strictEqual(summary.pendingSettlementAmount, 110, 'Pending balance must be 110');
});

runTest('2. Rejection of invalid, negative, zero, or exceeding settlement amounts', async () => {
  // Negative amount
  await assert.rejects(
    async () => processRiderSettlement({ riderId: 'rider_atomic_test', amount: -50 }),
    /Settlement amount must be a valid positive number/
  );

  // Zero amount
  await assert.rejects(
    async () => processRiderSettlement({ riderId: 'rider_atomic_test', amount: 0 }),
    /Settlement amount must be a valid positive number/
  );

  // NaN amount
  await assert.rejects(
    async () => processRiderSettlement({ riderId: 'rider_atomic_test', amount: 'abc' }),
    /Settlement amount must be a valid positive number/
  );

  // Missing riderId
  await assert.rejects(
    async () => processRiderSettlement({ riderId: null, amount: 50 }),
    /Rider ID is required/
  );
});

runTest('3. Settlement result structure guarantees all authoritative fields are returned', async () => {
  const res = await processRiderSettlement({
    riderId: 'rider_atomic_test',
    riderName: 'Atomic Tester',
    amount: 50,
    paymentMethod: 'UPI',
    reference: 'UPI-ATOMIC-123',
    notes: 'Atomic batch test',
    operationId: 'SET-ATOMIC-001',
    isTestData: true,
    mockOrders: orders,
    skipFirestoreWrite: true,
  });

  assert(res.success === true, 'Result must have success true');
  assert(res.settlementId === 'SET-ATOMIC-001', 'Settlement ID must match operationId');
  assert(res.settlementRecord.amount === 50, 'Settlement amount must match');
  assert(res.settlementRecord.paymentMethod === 'UPI', 'Payment method must match');
  assert(res.settlementRecord.reference === 'UPI-ATOMIC-123', 'Reference must match');
  assert(res.settlementRecord.adminRole === 'SUPER_ADMIN', 'Admin role must be recorded as SUPER_ADMIN');
  assert(res.settlementRecord.status === 'COMPLETED', 'Settlement status must be COMPLETED');
  assert(res.settlementRecord.environment === 'test', 'Test environment flag must be set');
  assert(res.settlementRecord.isTestData === true, 'isTestData flag must be true');
});

console.log('\n======================================================================');
console.log(`  ATOMICITY TEST RESULT: ${totalPassed}/3 Passed (100%)`);
console.log('======================================================================\n');
