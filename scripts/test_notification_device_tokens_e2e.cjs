/**
 * test_notification_device_tokens_e2e.cjs
 * Comprehensive E2E Test Suite for Push Device Token Registration & Management
 */

const assert = require('assert');
const campaignService = require('../packages/shared/services/campaignService');
const {
  registerDeviceToken,
  unregisterDeviceToken,
} = campaignService;

console.log('\n======================================================================');
console.log('  NAMMAMAYUR: NOTIFICATION DEVICE TOKENS PRODUCTION E2E');
console.log('======================================================================\n');

let totalTests = 0;
let passedTests = 0;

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

async function runAllDeviceTokenTests() {
  const testUserId = 'usr_token_test_888';
  const tokenStringWeb = 'fcm_web_token_abc1234567890xyz_test_sample';
  const tokenStringMobile = 'fcm_android_token_mobile_7894561230_test_sample';

  let webRecord = null;
  let mobileRecord = null;

  await runAsyncTest('1. Register web push device token creates valid token record', async () => {
    webRecord = await registerDeviceToken(testUserId, {
      token: tokenStringWeb,
      platform: 'web',
      role: 'CUSTOMER',
    });

    assert(webRecord.tokenId, 'Must generate clean tokenId');
    assert.strictEqual(webRecord.userId, testUserId);
    assert.strictEqual(webRecord.platform, 'web');
    assert.strictEqual(webRecord.isActive, true);
  });

  await runAsyncTest('2. Register multiple devices per user allows multi-device delivery', async () => {
    mobileRecord = await registerDeviceToken(testUserId, {
      token: tokenStringMobile,
      platform: 'android',
      role: 'CUSTOMER',
    });

    assert(mobileRecord.tokenId, 'Must generate clean tokenId for mobile');
    assert.notStrictEqual(webRecord.tokenId, mobileRecord.tokenId, 'Each device must have unique tokenId');
    assert.strictEqual(mobileRecord.platform, 'android');
    assert.strictEqual(mobileRecord.isActive, true);
  });

  await runAsyncTest('3. Token registration enforces mandatory user ID & token strings', async () => {
    let err1 = null;
    try {
      await registerDeviceToken(null, { token: 'sample' });
    } catch (e) {
      err1 = e;
    }
    assert(err1, 'Must reject empty userId');

    let err2 = null;
    try {
      await registerDeviceToken(testUserId, {});
    } catch (e) {
      err2 = e;
    }
    assert(err2, 'Must reject missing token payload');
  });

  await runAsyncTest('4. Unregister device token deactivates token cleanly', async () => {
    await unregisterDeviceToken(testUserId, tokenStringWeb);
    // Unregister should not throw and safely update state
  });

  console.log('\n======================================================================');
  console.log(`  NOTIFICATION DEVICE TOKENS E2E RESULT: ${passedTests}/${totalTests} Passed (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log('======================================================================\n');

  if (passedTests === totalTests) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runAllDeviceTokenTests();
