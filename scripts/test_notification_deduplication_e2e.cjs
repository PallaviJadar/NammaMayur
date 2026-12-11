/**
 * test_notification_deduplication_e2e.cjs
 * Comprehensive E2E Test Suite for Notification Deduplication, Idempotency & Sound Event Guards
 */

const assert = require('assert');
const notificationService = require('../packages/shared/services/notificationService');
const {
  getEventDedupeKey,
  isDuplicateEvent,
  formatDisplayOrderId,
  formatNotificationTime,
  NOTIFICATION_TYPES,
  NOTIFICATION_PRIORITY,
  createCustomerNotification,
  createRiderNotification,
  createAdminNotification,
} = notificationService;

console.log('\n======================================================================');
console.log('  NAMMAMAYUR: NOTIFICATION DEDUPLICATION & IDEMPOTENCY PRODUCTION E2E');
console.log('======================================================================\n');

let totalTests = 0;
let passedTests = 0;

function runTest(testName, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✅ [PASS] ${testName}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${testName}`);
    console.error(`         Error: ${err.message}`);
  }
}

async function runAsyncTest(testName, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`  ✅ [PASS] ${testName}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${testName}`);
    console.error(`         Error: ${err.message}`);
  }
}

async function runAllDedupeTests() {
  runTest('1. Deterministic event dedupe key generation generates stable canonical keys', () => {
    const key1 = getEventDedupeKey('FD_992182', 'CUSTOMER', NOTIFICATION_TYPES.ORDER_ACCEPTED);
    const key2 = getEventDedupeKey('FD_992182', 'CUSTOMER', NOTIFICATION_TYPES.ORDER_ACCEPTED);
    assert.strictEqual(key1, key2, 'Keys for identical event and recipient must be strictly equal');
    assert(key1.includes('FD_992182'), 'Key must contain order ID');
    assert(key1.includes('CUSTOMER'), 'Key must contain recipient role');
    assert(key1.includes(NOTIFICATION_TYPES.ORDER_ACCEPTED), 'Key must contain event type');
  });

  runTest('2. Role isolation generates unique keys for Customer, Rider, and Admin', () => {
    const custKey = getEventDedupeKey('FD_992182', 'CUSTOMER', NOTIFICATION_TYPES.ORDER_ACCEPTED);
    const riderKey = getEventDedupeKey('FD_992182', 'RIDER', NOTIFICATION_TYPES.ORDER_ACCEPTED);
    const adminKey = getEventDedupeKey('FD_992182', 'ADMIN', NOTIFICATION_TYPES.ORDER_ACCEPTED);

    assert.notStrictEqual(custKey, riderKey, 'Customer and Rider keys must differ');
    assert.notStrictEqual(custKey, adminKey, 'Customer and Admin keys must differ');
    assert.notStrictEqual(riderKey, adminKey, 'Rider and Admin keys must differ');
  });

  runTest('3. Idempotency checker returns false on first occurrence and true on duplicates', () => {
    const orderId = `TEST_${Date.now()}_DEDUPE`;
    const firstCheck = isDuplicateEvent(orderId, NOTIFICATION_TYPES.ORDER_CREATED, 'ADMIN');
    assert.strictEqual(firstCheck, false, 'First event occurrence must not be marked duplicate');

    const secondCheck = isDuplicateEvent(orderId, NOTIFICATION_TYPES.ORDER_CREATED, 'ADMIN');
    assert.strictEqual(secondCheck, true, 'Immediate duplicate event must be flagged as duplicate');
  });

  await runAsyncTest('4. Customer notification dispatcher deduplicates repeated triggers', async () => {
    const orderId = `CUST_DEDUPE_${Date.now()}`;
    const firstDispatch = await createCustomerNotification({
      customerId: 'usr_test_dedupe_1',
      orderId,
      eventType: NOTIFICATION_TYPES.DRIVER_ARRIVING,
      title: 'Driver is arriving!',
      message: 'Your rider is at the gate.',
    });

    assert(firstDispatch && firstDispatch.id, 'First dispatch must succeed');

    const secondDispatch = await createCustomerNotification({
      customerId: 'usr_test_dedupe_1',
      orderId,
      eventType: NOTIFICATION_TYPES.DRIVER_ARRIVING,
      title: 'Driver is arriving!',
      message: 'Your rider is at the gate.',
    });

    assert(secondDispatch && secondDispatch.deduplicated, 'Second identical dispatch must return deduplicated flag');
  });

  runTest('5. Canonical order ID formatter properly standardizes across all service types', () => {
    assert.strictEqual(formatDisplayOrderId('123456', 'FOOD_ORDER'), '#FD_123456');
    assert.strictEqual(formatDisplayOrderId('654321', 'TAXI_RIDES'), '#RIDE_654321');
    assert.strictEqual(formatDisplayOrderId('987654', 'GROCERY_REQUEST'), '#PERSONAL_987654');
    assert.strictEqual(formatDisplayOrderId('112233', 'GROCERY'), '#GROCERY_112233');
    assert.strictEqual(formatDisplayOrderId('445566', 'LOCAL_SHOPS'), '#SHOP_445566');
  });

  console.log('\n======================================================================');
  console.log(`  NOTIFICATION DEDUPLICATION E2E RESULT: ${passedTests}/${totalTests} Passed (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log('======================================================================\n');

  if (passedTests === totalTests) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runAllDedupeTests();
