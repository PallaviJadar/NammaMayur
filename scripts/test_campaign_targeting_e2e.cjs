/**
 * test_campaign_targeting_e2e.cjs
 * Comprehensive E2E Test Suite for Campaign Audience Targeting & Segmentation
 */

const assert = require('assert');
const campaignService = require('../packages/shared/services/campaignService');
const {
  TARGET_AUDIENCE,
  CAMPAIGN_STATUS,
  isUserEligibleForCampaign,
} = campaignService;

console.log('\n======================================================================');
console.log('  NAMMAMAYUR: CAMPAIGN AUDIENCE TARGETING & SEGMENTATION PRODUCTION E2E');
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

function runAllTargetingTests() {
  runTest('1. ALL_CUSTOMERS targeting includes customers and excludes riders', () => {
    const campaign = {
      status: CAMPAIGN_STATUS.ACTIVE,
      targetAudience: TARGET_AUDIENCE.ALL_CUSTOMERS,
    };
    const customer = { role: 'CUSTOMER', orderCount: 3 };
    const rider = { role: 'RIDER', orderCount: 20 };

    assert.strictEqual(isUserEligibleForCampaign(campaign, customer), true, 'Customer must be eligible');
    assert.strictEqual(isUserEligibleForCampaign(campaign, rider), false, 'Rider must be ineligible');
  });

  runTest('2. ALL_RIDERS targeting includes riders and excludes customers', () => {
    const campaign = {
      status: CAMPAIGN_STATUS.ACTIVE,
      targetAudience: TARGET_AUDIENCE.ALL_RIDERS,
    };
    const customer = { role: 'CUSTOMER', orderCount: 3 };
    const rider = { role: 'RIDER', orderCount: 20 };

    assert.strictEqual(isUserEligibleForCampaign(campaign, rider), true, 'Rider must be eligible');
    assert.strictEqual(isUserEligibleForCampaign(campaign, customer), false, 'Customer must be ineligible');
  });

  runTest('3. NEW_CUSTOMERS targeting selects users with zero previous orders only', () => {
    const campaign = {
      status: CAMPAIGN_STATUS.ACTIVE,
      targetAudience: TARGET_AUDIENCE.NEW_CUSTOMERS,
    };
    const newUser = { role: 'CUSTOMER', orderCount: 0 };
    const repeatUser = { role: 'CUSTOMER', orderCount: 5 };

    assert.strictEqual(isUserEligibleForCampaign(campaign, newUser), true, 'New user (0 orders) must be eligible');
    assert.strictEqual(isUserEligibleForCampaign(campaign, repeatUser), false, 'Repeat user must be ineligible');
  });

  runTest('4. EXISTING_CUSTOMERS targeting selects users with at least 1 previous order', () => {
    const campaign = {
      status: CAMPAIGN_STATUS.ACTIVE,
      targetAudience: TARGET_AUDIENCE.EXISTING_CUSTOMERS,
    };
    const newUser = { role: 'CUSTOMER', orderCount: 0 };
    const repeatUser = { role: 'CUSTOMER', orderCount: 2 };

    assert.strictEqual(isUserEligibleForCampaign(campaign, repeatUser), true, 'Repeat user must be eligible');
    assert.strictEqual(isUserEligibleForCampaign(campaign, newUser), false, 'New user must be ineligible');
  });

  runTest('5. CATEGORY targeting matches active product category filter', () => {
    const campaign = {
      status: CAMPAIGN_STATUS.ACTIVE,
      targetAudience: TARGET_AUDIENCE.CATEGORY,
      targetCategories: ['FOOD', 'MEAT_AND_EGGS'],
    };

    assert.strictEqual(isUserEligibleForCampaign(campaign, { role: 'CUSTOMER', currentCategory: 'FOOD' }), true);
    assert.strictEqual(isUserEligibleForCampaign(campaign, { role: 'CUSTOMER', currentCategory: 'TAXI' }), false);
  });

  runTest('6. LOCATION targeting matches customer delivery zone', () => {
    const campaign = {
      status: CAMPAIGN_STATUS.ACTIVE,
      targetAudience: TARGET_AUDIENCE.LOCATION,
      targetLocations: ['Mayiladuthurai Town', 'Koranad'],
    };

    assert.strictEqual(isUserEligibleForCampaign(campaign, { role: 'CUSTOMER', currentLocation: 'Mayiladuthurai Town Centre' }), true);
    assert.strictEqual(isUserEligibleForCampaign(campaign, { role: 'CUSTOMER', currentLocation: 'Chennai' }), false);
  });

  runTest('7. Inactive or Paused campaigns reject all targeting matching', () => {
    const pausedCampaign = {
      status: CAMPAIGN_STATUS.PAUSED,
      targetAudience: TARGET_AUDIENCE.ALL_CUSTOMERS,
    };
    assert.strictEqual(isUserEligibleForCampaign(pausedCampaign, { role: 'CUSTOMER', orderCount: 0 }), false);
  });

  console.log('\n======================================================================');
  console.log(`  CAMPAIGN TARGETING E2E RESULT: ${passedTests}/${totalTests} Passed (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log('======================================================================\n');

  if (passedTests === totalTests) {
    process.exit(0);
  } else {
    process.exit(1);
  }
}

runAllTargetingTests();
