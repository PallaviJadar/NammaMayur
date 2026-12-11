/**
 * NammaMayur & DevXign — Test Suite 3: Partial Settlement & Fractional Balance Tracking
 * Verifies full and partial payout calculations and boundary checks
 */

const assert = require('assert');
const {
  processRiderSettlement,
  resolveRiderFinancialSummary,
  PAYOUT_STATUS,
} = require('../packages/shared/services/riderSettlementService');

console.log('======================================================================');
console.log('  TEST: RIDER PARTIAL SETTLEMENT & BALANCE DYNAMICS');
console.log('======================================================================\n');

let totalPassed = 0;

async function runTest(name, fn) {
  try {
    await fn();
    console.log(`  ✅ [PASS] ${name}`);
    totalPassed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${name}`);
    console.error(`     ${err.message}`);
    process.exit(1);
  }
}

async function main() {
  // Initial dataset with ₹500 pending
  const mockOrders = [
    { id: 'ord_p_1', riderId: 'rider_partial_1', totalAmount: 500, driverPayout: 100, status: 'delivered', createdAt: new Date().toISOString() },
    { id: 'ord_p_2', riderId: 'rider_partial_1', totalAmount: 600, driverPayout: 150, status: 'delivered', createdAt: new Date().toISOString() },
    { id: 'ord_p_3', riderId: 'rider_partial_1', totalAmount: 400, driverPayout: 100, status: 'delivered', createdAt: new Date().toISOString() },
    { id: 'ord_p_4', riderId: 'rider_partial_1', totalAmount: 700, driverPayout: 150, status: 'delivered', createdAt: new Date().toISOString() },
  ];

  let settlements = [];

  await runTest('1. Initial balance check: Total ₹500, Settled ₹0, Pending ₹500', async () => {
    const summary = resolveRiderFinancialSummary('rider_partial_1', mockOrders, settlements);
    assert.strictEqual(summary.totalRecordedEarnings, 500);
    assert.strictEqual(summary.totalSettledAmount, 0);
    assert.strictEqual(summary.pendingSettlementAmount, 500);
  });

  await runTest('2. Scenario A: Settle partial amount ₹150 -> Pending ₹350, Settled ₹150', async () => {
    const res1 = await processRiderSettlement({
      riderId: 'rider_partial_1',
      amount: 150,
      paymentMethod: 'UPI',
      mockOrders,
      mockSettlements: settlements,
      skipFirestoreWrite: true,
    });

    assert.strictEqual(res1.amount, 150);
    assert.strictEqual(res1.newPending, 350);
    assert.strictEqual(res1.newSettled, 150);

    // Add to settlement history
    settlements.push(res1.settlementRecord);

    const summary = resolveRiderFinancialSummary('rider_partial_1', mockOrders, settlements);
    assert.strictEqual(summary.totalRecordedEarnings, 500);
    assert.strictEqual(summary.totalSettledAmount, 150);
    assert.strictEqual(summary.pendingSettlementAmount, 350);
  });

  await runTest('3. Scenario B: Settle second partial amount ₹200 -> Pending ₹150, Settled ₹350', async () => {
    const res2 = await processRiderSettlement({
      riderId: 'rider_partial_1',
      amount: 200,
      paymentMethod: 'BANK_TRANSFER',
      mockOrders,
      mockSettlements: settlements,
      skipFirestoreWrite: true,
    });

    assert.strictEqual(res2.amount, 200);
    assert.strictEqual(res2.newPending, 150);
    assert.strictEqual(res2.newSettled, 350);

    settlements.push(res2.settlementRecord);

    const summary = resolveRiderFinancialSummary('rider_partial_1', mockOrders, settlements);
    assert.strictEqual(summary.totalRecordedEarnings, 500);
    assert.strictEqual(summary.totalSettledAmount, 350);
    assert.strictEqual(summary.pendingSettlementAmount, 150);
  });

  await runTest('4. Scenario C: Attempt to settle ₹200 when only ₹150 is pending -> Safely REJECTED', async () => {
    await assert.rejects(
      async () => processRiderSettlement({
        riderId: 'rider_partial_1',
        amount: 200,
        mockOrders,
        mockSettlements: settlements,
        skipFirestoreWrite: true,
      }),
      /cannot exceed the current pending balance/
    );
  });

  await runTest('5. Scenario D: Settle remaining full ₹150 -> Pending ₹0, Settled ₹500', async () => {
    const res3 = await processRiderSettlement({
      riderId: 'rider_partial_1',
      amount: 150,
      paymentMethod: 'CASH',
      mockOrders,
      mockSettlements: settlements,
      skipFirestoreWrite: true,
    });

    assert.strictEqual(res3.amount, 150);
    assert.strictEqual(res3.newPending, 0);
    assert.strictEqual(res3.newSettled, 500);

    settlements.push(res3.settlementRecord);

    const summary = resolveRiderFinancialSummary('rider_partial_1', mockOrders, settlements);
    assert.strictEqual(summary.totalRecordedEarnings, 500);
    assert.strictEqual(summary.totalSettledAmount, 500);
    assert.strictEqual(summary.pendingSettlementAmount, 0);
  });

  console.log('\n======================================================================');
  console.log(`  PARTIAL SETTLEMENT TEST RESULT: ${totalPassed}/5 Passed (100%)`);
  console.log('======================================================================\n');
}

main();
