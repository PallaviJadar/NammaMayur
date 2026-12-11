/**
 * NammaMayur Tab Screen Back Button Verification Suite
 * Verifies presence of functional back arrow buttons on:
 * - Rides / Taxi (apps/user-app/app/(tabs)/taxi.js)
 * - Orders (apps/user-app/app/(tabs)/orders.js)
 * - Offers (apps/user-app/app/(tabs)/offers.js)
 * - Account (apps/user-app/app/(tabs)/account.js)
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('======================================================================');
console.log('  🔙 VERIFYING TAB SCREENS BACK ARROW BUTTON INTEGRATION');
console.log('======================================================================\n');

let passedTests = 0;

function runTest(description, testFn) {
  try {
    testFn();
    console.log(`  ✅ [PASS] ${description}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${description}`);
    console.error(`     Error: ${err.message}\n`);
    process.exit(1);
  }
}

// 1. Taxi & Rides screen back button
runTest('1. Taxi & Rides tab (taxi.js) has safeGoBack import, functional back button and test ID', () => {
  const filePath = path.join(__dirname, '../apps/user-app/app/(tabs)/taxi.js');
  assert.ok(fs.existsSync(filePath), 'taxi.js must exist');
  const code = fs.readFileSync(filePath, 'utf8');
  assert.ok(code.includes('safeGoBack'), 'Must import safeGoBack');
  assert.ok(code.includes('id="taxi-back-btn"'), 'Must define id="taxi-back-btn"');
  assert.ok(code.includes('safeGoBack(router, \'/(tabs)\')'), 'Must navigate back to tabs on press');
  assert.ok(code.includes('name="arrow-back"'), 'Must render arrow-back icon');
});

// 2. Orders screen back button
runTest('2. Orders tab (orders.js) has safeGoBack import, functional back button and test ID', () => {
  const filePath = path.join(__dirname, '../apps/user-app/app/(tabs)/orders.js');
  assert.ok(fs.existsSync(filePath), 'orders.js must exist');
  const code = fs.readFileSync(filePath, 'utf8');
  assert.ok(code.includes('safeGoBack'), 'Must import safeGoBack');
  assert.ok(code.includes('id="orders-back-btn"'), 'Must define id="orders-back-btn"');
  assert.ok(code.includes('safeGoBack(router, \'/(tabs)\')'), 'Must navigate back to tabs on press');
  assert.ok(code.includes('name="arrow-back"'), 'Must render arrow-back icon');
});

// 3. Offers screen back button
runTest('3. Offers tab (offers.js) has safeGoBack import, functional back button and test ID', () => {
  const filePath = path.join(__dirname, '../apps/user-app/app/(tabs)/offers.js');
  assert.ok(fs.existsSync(filePath), 'offers.js must exist');
  const code = fs.readFileSync(filePath, 'utf8');
  assert.ok(code.includes('safeGoBack'), 'Must import safeGoBack');
  assert.ok(code.includes('id="offers-back-btn"'), 'Must define id="offers-back-btn"');
  assert.ok(code.includes('safeGoBack(router, \'/(tabs)\')'), 'Must navigate back to tabs on press');
  assert.ok(code.includes('name="arrow-back"'), 'Must render arrow-back icon');
});

// 4. Account screen back button
runTest('4. Account tab (account.js) has safeGoBack import, functional back button and test ID', () => {
  const filePath = path.join(__dirname, '../apps/user-app/app/(tabs)/account.js');
  assert.ok(fs.existsSync(filePath), 'account.js must exist');
  const code = fs.readFileSync(filePath, 'utf8');
  assert.ok(code.includes('safeGoBack'), 'Must import safeGoBack');
  assert.ok(code.includes('id="account-back-btn"'), 'Must define id="account-back-btn"');
  assert.ok(code.includes('safeGoBack(router, \'/(tabs)\')'), 'Must navigate back to tabs on press');
  assert.ok(code.includes('name="arrow-back"'), 'Must render arrow-back icon');
});

console.log('\n======================================================================');
console.log(`  TAB SCREENS BACK BUTTON AUDIT: ${passedTests}/4 Passed (100%)`);
console.log('======================================================================\n');
