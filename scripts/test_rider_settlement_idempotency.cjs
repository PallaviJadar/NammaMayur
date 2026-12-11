/**
 * NammaMayur & DevXign — Test Suite 4: Rider Settlement Idempotency & Double-Click Protection
 * Verifies that duplicate requests and rapid clicks do not create duplicate settlement records
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const {
  processRiderSettlement,
  resolveRiderFinancialSummary,
} = require('../packages/shared/services/riderSettlementService');

console.log('======================================================================');
console.log('  TEST: RIDER SETTLEMENT IDEMPOTENCY & DOUBLE-CLICK SAFETY');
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
  const modalPath = path.resolve(__dirname, '../apps/admin-app/components/RiderDetailsModal.js');
  const modalContent = fs.readFileSync(modalPath, 'utf8');

  await runTest('1. RiderDetailsModal implements synchronous state lock isSubmittingSettlement', () => {
    assert(modalContent.includes('isSubmittingSettlement'), 'Must declare isSubmittingSettlement state');
    assert(modalContent.includes('setIsSubmittingSettlement(true)'), 'Must lock submission on trigger');
    assert(modalContent.includes('setIsSubmittingSettlement(false)'), 'Must unlock in finally block');
    assert(modalContent.includes('if (isSubmittingSettlement) return'), 'Must bail out immediately if already submitting');
  });

  await runTest('2. Settlement action button is disabled and shows loading indicator while submitting', () => {
    assert(modalContent.includes('disabled={isSubmittingSettlement'), 'Confirm button must be disabled during active submission');
    assert(modalContent.includes('<ActivityIndicator'), 'Must render loading spinner during active submission');
  });

  await runTest('3. processRiderSettlement supports deterministic operationId to guarantee idempotency', async () => {
    const mockOrders = [
      { id: 'ord_idem_1', riderId: 'rider_idem_1', totalAmount: 200, driverPayout: 40, status: 'delivered', createdAt: new Date().toISOString() },
    ];

    const deterministicOpId = 'SET-OPID-IDEMPOTENT-999';

    const res = await processRiderSettlement({
      riderId: 'rider_idem_1',
      amount: 40,
      operationId: deterministicOpId,
      mockOrders,
      skipFirestoreWrite: true,
    });

    assert.strictEqual(res.settlementId, deterministicOpId, 'Settlement ID must exactly match deterministic operationId');
    assert.strictEqual(res.settlementRecord.id, deterministicOpId, 'Settlement record ID must match deterministic operationId');
  });

  await runTest('4. Auto-generated settlement IDs have high entropy and unique timestamp prefix', async () => {
    const ids = new Set();
    const mockOrders = [
      { id: 'ord_idem_1', riderId: 'rider_idem_1', totalAmount: 200, driverPayout: 40, status: 'delivered', createdAt: new Date().toISOString() },
    ];

    for (let i = 0; i < 20; i++) {
      const res = await processRiderSettlement({
        riderId: 'rider_idem_1',
        amount: 40,
        mockOrders,
        skipFirestoreWrite: true,
      });
      assert(res.settlementId.startsWith('SET-'), 'Auto-generated ID must start with SET-');
      ids.add(res.settlementId);
    }

    assert.strictEqual(ids.size, 20, 'All 20 generated settlement IDs must be distinct');
  });

  console.log('\n======================================================================');
  console.log(`  IDEMPOTENCY TEST RESULT: ${totalPassed}/4 Passed (100%)`);
  console.log('======================================================================\n');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
