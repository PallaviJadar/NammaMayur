/**
 * NammaMayur & DevXign — Test Suite 5: Rider Settlement Realtime Synchronicity
 * Verifies realtime subscription management, listener unsubscriptions, and instant balance updates
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  resolveRiderFinancialSummary,
  listenToRiderFinancials,
} = require('../packages/shared/services/riderSettlementService');

console.log('======================================================================');
console.log('  TEST: RIDER SETTLEMENT REALTIME SYNCHRONIZATION');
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

const modalPath = path.resolve(__dirname, '../apps/admin-app/components/RiderDetailsModal.js');
const modalContent = fs.readFileSync(modalPath, 'utf8');

const riderEarningsPath = path.resolve(__dirname, '../apps/rider-app/app/(tabs)/earnings.js');
const riderEarningsContent = fs.readFileSync(riderEarningsPath, 'utf8');

runTest('1. RiderDetailsModal mounts real-time listener for rider_settlements collection', () => {
  assert(modalContent.includes("collection(db, 'rider_settlements')"), 'Must listen to rider_settlements collection');
  assert(modalContent.includes("where('riderId', '==', rider.id)"), 'Must scope listener by rider.id');
  assert(modalContent.includes('onSnapshot(q,'), 'Must use onSnapshot for live subscription');
});

runTest('2. RiderDetailsModal cleans up realtime subscriptions on unmount / dismiss', () => {
  assert(modalContent.includes('return () => {'), 'Must return cleanup function in useEffect');
  assert(modalContent.includes('if (unsub) unsub()'), 'Must call unsubscribe handler');
});

runTest('3. Rider App earnings screen uses listenToRiderFinancials with live unmount cleanup', () => {
  assert(riderEarningsContent.includes('listenToRiderFinancials(currentUid,'), 'Must listen to rider financials');
  assert(riderEarningsContent.includes('return () => {'), 'Must return cleanup function in useEffect');
  assert(riderEarningsContent.includes('if (unsub) unsub()'), 'Must unsubscribe on screen unmount');
});

runTest('4. Reactive financial summary recalculates immediately upon receiving updated settlement state', () => {
  const initialOrders = [
    { id: 'ord_rt_1', riderId: 'rider_rt', totalAmount: 300, driverPayout: 50, status: 'delivered', createdAt: new Date().toISOString() },
  ];

  // Before settlement
  const summary1 = resolveRiderFinancialSummary('rider_rt', initialOrders, []);
  assert.strictEqual(summary1.pendingSettlementAmount, 50);
  assert.strictEqual(summary1.totalSettledAmount, 0);

  // New settlement pushed by real-time snapshot
  const updatedSettlements = [
    { id: 'SET-RT-01', riderId: 'rider_rt', amount: 50, paymentMethod: 'UPI', status: 'COMPLETED', createdAt: new Date().toISOString() }
  ];

  const summary2 = resolveRiderFinancialSummary('rider_rt', initialOrders, updatedSettlements);
  assert.strictEqual(summary2.pendingSettlementAmount, 0);
  assert.strictEqual(summary2.totalSettledAmount, 50);
  assert.strictEqual(summary2.settlementHistory.length, 1);
});

console.log('\n======================================================================');
console.log(`  REALTIME TEST RESULT: ${totalPassed}/4 Passed (100%)`);
console.log('======================================================================\n');
