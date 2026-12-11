/**
 * test_universal_back_navigation_e2e.cjs
 * Comprehensive verification for NammaMayur Universal Back Button & Navigation Hardening
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('\n===============================================================');
console.log('  NAMMAMAYUR UNIVERSAL BACK NAVIGATION & ROUTE AUDIT');
console.log('===============================================================\n');

let totalTests = 0;
let passedTests = 0;

function runTest(testName, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  [PASS] ${testName}`);
    passedTests++;
  } catch (err) {
    console.error(`  [FAIL] ${testName}`);
    console.error(`         Error: ${err.message}`);
  }
}

// 1. Navigation Helper Verification
runTest('packages/shared/utils/navigationHelper.js is canonical, safe, and handles web/native fallbacks', () => {
  const navHelperPath = path.join(__dirname, '../packages/shared/utils/navigationHelper.js');
  assert(fs.existsSync(navHelperPath), 'navigationHelper.js must exist');
  const content = fs.readFileSync(navHelperPath, 'utf8');
  assert(content.includes('function safeGoBack'), 'Must declare safeGoBack function');
  assert(content.includes('router.canGoBack'), 'Must check router.canGoBack');
  assert(content.includes('router.replace(fallbackPath)'), 'Must fall back to router.replace');
  assert(content.includes('window.history'), 'Must support browser history fallback on web');
});

runTest('packages/shared/components/ScreenHeader.js provides standard back button with fallback', () => {
  const headerPath = path.join(__dirname, '../packages/shared/components/ScreenHeader.js');
  assert(fs.existsSync(headerPath), 'ScreenHeader.js must exist');
  const content = fs.readFileSync(headerPath, 'utf8');
  assert(content.includes('safeGoBack'), 'Must use safeGoBack');
  assert(content.includes('handleBackPress'), 'Must have back press handler');
});

// 2. Customer Screens Back Navigation Audit
const customerRoutes = [
  { file: 'apps/user-app/app/addresses.js', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/auth/login.js', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/auth/register.js', fallback: '/auth/login' },
  { file: 'apps/user-app/app/auth/otp.js', fallback: '/auth/login' },
  { file: 'apps/user-app/app/auth/forgot-password.js', fallback: '/auth/login' },
  { file: 'apps/user-app/app/cart.js', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/classified/[id].js', fallback: '/classifieds' },
  { file: 'apps/user-app/app/classified-list.js', fallback: '/classifieds' },
  { file: 'apps/user-app/app/classifieds.js', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/grocery.js', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/grocery-request.js', fallback: '/grocery' },
  { file: 'apps/user-app/app/meat-and-eggs.js', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/notifications.js', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/order-tracking/index.js', fallback: '/(tabs)/orders' },
  { file: 'apps/user-app/app/order-tracking/[id].js', fallback: '/(tabs)/orders' },
  { file: 'apps/user-app/app/page/[id].js', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/payment.js', fallback: '/cart' },
  { file: 'apps/user-app/app/pickup-and-drop.js', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/restaurant/[id].js', fallback: '/restaurants' },
  { file: 'apps/user-app/app/restaurants.js', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/search.js', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/shop/[id].js', fallback: '/shops' },
  { file: 'apps/user-app/app/shops.js', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/taxi-booking.js', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/wallet.js', fallback: '/(tabs)' },
];

customerRoutes.forEach((route) => {
  runTest(`Customer Route: ${route.file} has safeGoBack and functional Back control`, () => {
    const fullPath = path.join(__dirname, '..', route.file);
    assert(fs.existsSync(fullPath), `${route.file} must exist`);
    const code = fs.readFileSync(fullPath, 'utf8');
    assert(code.includes('safeGoBack'), `${route.file} must import and use safeGoBack`);
    assert(
      code.includes('arrow-back') || code.includes('chevron-back') || code.includes('chevron-left') || code.includes('arrow-left') || code.includes('close'),
      `${route.file} must have a visible back/close icon`
    );
    assert(!code.includes('router.back()'), `${route.file} must not use bare router.back()`);
  });
});

// 3. Admin Screens Back Navigation Audit
const adminRoutes = [
  { file: 'apps/admin-app/app/order-detail/[id].js', fallback: '/(tabs)/orders' },
  { file: 'apps/admin-app/app/rider-assignment/[id].js', fallback: '/(tabs)/orders' },
];

adminRoutes.forEach((route) => {
  runTest(`Admin Route: ${route.file} has safeGoBack and functional Back control`, () => {
    const fullPath = path.join(__dirname, '..', route.file);
    assert(fs.existsSync(fullPath), `${route.file} must exist`);
    const code = fs.readFileSync(fullPath, 'utf8');
    assert(code.includes('safeGoBack'), `${route.file} must import and use safeGoBack`);
    assert(
      code.includes('arrow-back') || code.includes('chevron-back') || code.includes('chevron-left') || code.includes('arrow-left'),
      `${route.file} must have a visible back icon`
    );
    assert(!code.includes('router.back()'), `${route.file} must not use bare router.back()`);
  });
});

// 4. Rider Screens Back Navigation Audit
const riderRoutes = [
  { file: 'apps/rider-app/app/active-delivery.js', fallback: '/(tabs)' },
];

riderRoutes.forEach((route) => {
  runTest(`Rider Route: ${route.file} has safeGoBack and functional Back control`, () => {
    const fullPath = path.join(__dirname, '..', route.file);
    assert(fs.existsSync(fullPath), `${route.file} must exist`);
    const code = fs.readFileSync(fullPath, 'utf8');
    assert(code.includes('safeGoBack'), `${route.file} must import and use safeGoBack`);
    assert(
      code.includes('arrow-back') || code.includes('chevron-back') || code.includes('chevron-left') || code.includes('arrow-left'),
      `${route.file} must have a visible back icon`
    );
    assert(!code.includes('router.back()'), `${route.file} must not use bare router.back()`);
  });
});

// 5. Zero Bare router.back() check across all source files
runTest('Zero bare router.back() across all source files in apps directory', () => {
  function scanDir(dir) {
    let results = [];
    const list = fs.readdirSync(dir);
    list.forEach(file => {
      const full = path.join(dir, file);
      const stat = fs.statSync(full);
      if (stat && stat.isDirectory()) {
        if (!file.startsWith('.') && file !== 'node_modules' && !file.startsWith('dist')) {
          results = results.concat(scanDir(full));
        }
      } else if (file.endsWith('.js') || file.endsWith('.jsx')) {
        results.push(full);
      }
    });
    return results;
  }

  const allAppFiles = scanDir(path.join(__dirname, '../apps'));
  const bareBackFiles = [];
  allAppFiles.forEach(f => {
    const content = fs.readFileSync(f, 'utf8');
    if (content.includes('router.back()')) {
      bareBackFiles.push(path.relative(path.join(__dirname, '..'), f));
    }
  });

  assert.strictEqual(bareBackFiles.length, 0, `Found bare router.back() in: ${bareBackFiles.join(', ')}`);
});

console.log('\n===============================================================');
console.log(`  UNIVERSAL BACK NAVIGATION AUDIT RESULT: ${passedTests}/${totalTests} Passed (${Math.round((passedTests/totalTests)*100)}%)`);
console.log('===============================================================\n');

if (passedTests === totalTests) {
  process.exit(0);
} else {
  process.exit(1);
}
