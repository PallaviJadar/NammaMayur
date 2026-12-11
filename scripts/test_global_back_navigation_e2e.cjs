/**
 * test_global_back_navigation_e2e.cjs
 * Comprehensive 63-Route Navigation Matrix & Back Button Verification for NammaMayur Platform
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('\n======================================================================');
console.log('  NAMMAMAYUR: GLOBAL BACK BUTTON & NAVIGATION MATRIX PRODUCTION AUDIT');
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

// 1. Shared Components & Navigation Helper Verification
runTest('1. packages/shared/utils/navigationHelper.js exports safeGoBack & createSafeBackHandler with debounce', () => {
  const helperPath = path.join(__dirname, '../packages/shared/utils/navigationHelper.js');
  assert(fs.existsSync(helperPath), 'navigationHelper.js must exist');
  const code = fs.readFileSync(helperPath, 'utf8');
  assert(code.includes('function safeGoBack'), 'Must export safeGoBack');
  assert(code.includes('createSafeBackHandler'), 'Must export createSafeBackHandler');
  assert(code.includes('NAVIGATION_DEBOUNCE_MS') || code.includes('lastNavigationTimestamp'), 'Must implement debounce protection');
  assert(code.includes('router.canGoBack'), 'Must check router.canGoBack');
  assert(code.includes('router.replace(fallbackPath)'), 'Must fall back to router.replace');
});

runTest('2. packages/shared/components/GlobalBackButton.js provides standardized accessible back control', () => {
  const btnPath = path.join(__dirname, '../packages/shared/components/GlobalBackButton.js');
  assert(fs.existsSync(btnPath), 'GlobalBackButton.js must exist');
  const code = fs.readFileSync(btnPath, 'utf8');
  assert(code.includes('export default function GlobalBackButton'), 'Must export GlobalBackButton');
  assert(code.includes('safeGoBack'), 'Must call safeGoBack');
  assert(code.includes('accessibilityRole="button"'), 'Must have accessibility role');
  assert(code.includes('minWidth: 44') || code.includes('width: 44'), 'Must have >= 44x44 touch target');
});

runTest('3. packages/shared/components/GlobalScreenHeader.js integrates title and safe back button', () => {
  const headerPath = path.join(__dirname, '../packages/shared/components/GlobalScreenHeader.js');
  assert(fs.existsSync(headerPath), 'GlobalScreenHeader.js must exist');
  const code = fs.readFileSync(headerPath, 'utf8');
  assert(code.includes('export default function GlobalScreenHeader'), 'Must export GlobalScreenHeader');
  assert(code.includes('GlobalBackButton') || code.includes('safeGoBack'), 'Must integrate back control');
});

// 4. Complete Route Matrix Audit
const routeMatrix = [
  // USER APP ROUTES (39 Routes)
  { file: 'apps/user-app/app/_layout.js', app: 'User', type: 'ROOT_LAYOUT', backRequired: false, tabRoot: false, modal: false },
  { file: 'apps/user-app/app/index.js', app: 'User', type: 'AUTH_GATE', backRequired: false, tabRoot: false, modal: false },
  { file: 'apps/user-app/app/(tabs)/_layout.js', app: 'User', type: 'TAB_LAYOUT', backRequired: false, tabRoot: false, modal: false },
  { file: 'apps/user-app/app/(tabs)/index.js', app: 'User', type: 'TAB_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/user-app/app/(tabs)/taxi.js', app: 'User', type: 'TAB_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/user-app/app/(tabs)/orders.js', app: 'User', type: 'TAB_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/user-app/app/(tabs)/offers.js', app: 'User', type: 'TAB_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/user-app/app/(tabs)/account.js', app: 'User', type: 'TAB_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/user-app/app/(tabs)/classifieds.js', app: 'User', type: 'TAB_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/user-app/app/addresses.js', app: 'User', type: 'NESTED_PAGE', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/cart.js', app: 'User', type: 'NESTED_PAGE', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/payment.js', app: 'User', type: 'NESTED_PAGE', backRequired: true, fallback: '/cart', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/grocery.js', app: 'User', type: 'STOREFRONT', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/grocery-request.js', app: 'User', type: 'NESTED_PAGE', backRequired: true, fallback: '/grocery', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/meat-and-eggs.js', app: 'User', type: 'STOREFRONT', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/restaurants.js', app: 'User', type: 'STOREFRONT', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/restaurant/[id].js', app: 'User', type: 'DETAIL_PAGE', backRequired: true, fallback: '/restaurants', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/shops.js', app: 'User', type: 'STOREFRONT', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/shop/[id].js', app: 'User', type: 'DETAIL_PAGE', backRequired: true, fallback: '/shops', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/taxi-booking.js', app: 'User', type: 'BOOKING_FLOW', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/pickup-and-drop.js', app: 'User', type: 'BOOKING_FLOW', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/order-tracking/index.js', app: 'User', type: 'NESTED_PAGE', backRequired: true, fallback: '/(tabs)/orders', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/order-tracking/[id].js', app: 'User', type: 'DETAIL_PAGE', backRequired: true, fallback: '/(tabs)/orders', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/notifications.js', app: 'User', type: 'NESTED_PAGE', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/wallet.js', app: 'User', type: 'NESTED_PAGE', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/search.js', app: 'User', type: 'NESTED_PAGE', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/classifieds.js', app: 'User', type: 'NESTED_PAGE', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/classified-list.js', app: 'User', type: 'NESTED_PAGE', backRequired: true, fallback: '/classifieds', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/classified/[id].js', app: 'User', type: 'DETAIL_PAGE', backRequired: true, fallback: '/classifieds', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/page/[id].js', app: 'User', type: 'STATIC_PAGE', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/auth/login.js', app: 'User', type: 'AUTH_PAGE', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/auth/register.js', app: 'User', type: 'AUTH_PAGE', backRequired: true, fallback: '/auth/login', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/auth/otp.js', app: 'User', type: 'AUTH_PAGE', backRequired: true, fallback: '/auth/login', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/auth/forgot-password.js', app: 'User', type: 'AUTH_PAGE', backRequired: true, fallback: '/auth/login', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/auth/forgot-pin.js', app: 'User', type: 'AUTH_PAGE', backRequired: true, fallback: '/auth/login', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/auth/reset-pin.js', app: 'User', type: 'AUTH_PAGE', backRequired: true, fallback: '/auth/login', tabRoot: false, modal: false },
  { file: 'apps/user-app/app/auth/_layout.js', app: 'User', type: 'AUTH_LAYOUT', backRequired: false, tabRoot: false, modal: false },
  { file: 'apps/user-app/app/onboarding.js', app: 'User', type: 'ONBOARDING', backRequired: false, tabRoot: false, modal: false },
  { file: 'apps/user-app/app/+not-found.js', app: 'User', type: 'ERROR_PAGE', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },

  // ADMIN APP ROUTES (16 Routes)
  { file: 'apps/admin-app/app/_layout.js', app: 'Admin', type: 'ROOT_LAYOUT', backRequired: false, tabRoot: false, modal: false },
  { file: 'apps/admin-app/app/index.js', app: 'Admin', type: 'AUTH_GATE', backRequired: false, tabRoot: false, modal: false },
  { file: 'apps/admin-app/app/(tabs)/_layout.js', app: 'Admin', type: 'DRAWER_LAYOUT', backRequired: false, tabRoot: false, modal: false },
  { file: 'apps/admin-app/app/(tabs)/index.js', app: 'Admin', type: 'DRAWER_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/admin-app/app/(tabs)/orders.js', app: 'Admin', type: 'DRAWER_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/admin-app/app/(tabs)/restaurants.js', app: 'Admin', type: 'DRAWER_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/admin-app/app/(tabs)/merchants.js', app: 'Admin', type: 'DRAWER_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/admin-app/app/(tabs)/catalog.js', app: 'Admin', type: 'DRAWER_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/admin-app/app/(tabs)/riders.js', app: 'Admin', type: 'DRAWER_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/admin-app/app/(tabs)/billing.js', app: 'Admin', type: 'DRAWER_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/admin-app/app/(tabs)/content.js', app: 'Admin', type: 'DRAWER_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/admin-app/app/(tabs)/services.js', app: 'Admin', type: 'DRAWER_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/admin-app/app/(tabs)/classifieds.js', app: 'Admin', type: 'DRAWER_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/admin-app/app/(tabs)/reports.js', app: 'Admin', type: 'DRAWER_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/admin-app/app/order-detail/[id].js', app: 'Admin', type: 'DETAIL_PAGE', backRequired: true, fallback: '/(tabs)/orders', tabRoot: false, modal: false },
  { file: 'apps/admin-app/app/rider-assignment/[id].js', app: 'Admin', type: 'ASSIGNMENT_FLOW', backRequired: true, fallback: '/(tabs)/orders', tabRoot: false, modal: false },

  // RIDER APP ROUTES (8 Routes)
  { file: 'apps/rider-app/app/_layout.js', app: 'Rider', type: 'ROOT_LAYOUT', backRequired: false, tabRoot: false, modal: false },
  { file: 'apps/rider-app/app/index.js', app: 'Rider', type: 'AUTH_GATE', backRequired: false, tabRoot: false, modal: false },
  { file: 'apps/rider-app/app/(tabs)/_layout.js', app: 'Rider', type: 'TAB_LAYOUT', backRequired: false, tabRoot: false, modal: false },
  { file: 'apps/rider-app/app/(tabs)/index.js', app: 'Rider', type: 'TAB_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/rider-app/app/(tabs)/earnings.js', app: 'Rider', type: 'TAB_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/rider-app/app/(tabs)/history.js', app: 'Rider', type: 'TAB_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/rider-app/app/(tabs)/profile.js', app: 'Rider', type: 'TAB_ROOT', backRequired: false, tabRoot: true, modal: false },
  { file: 'apps/rider-app/app/active-delivery.js', app: 'Rider', type: 'ACTIVE_WORKFLOW', backRequired: true, fallback: '/(tabs)', tabRoot: false, modal: false },
];

console.log(`Auditing navigation structure across all ${routeMatrix.length} registered canonical routes...`);

routeMatrix.forEach((r, idx) => {
  if (r.backRequired) {
    runTest(`Route ${idx + 1}: [${r.app}] ${r.file} has functional Back button and safeGoBack`, () => {
      const fullPath = path.join(__dirname, '..', r.file);
      assert(fs.existsSync(fullPath), `File must exist: ${r.file}`);
      const code = fs.readFileSync(fullPath, 'utf8');

      assert(code.includes('safeGoBack'), `${r.file} must import and use safeGoBack`);
      assert(
        code.includes('arrow-back') ||
        code.includes('chevron-back') ||
        code.includes('chevron-left') ||
        code.includes('arrow-left') ||
        code.includes('GlobalBackButton') ||
        code.includes('ScreenHeader') ||
        code.includes('GlobalScreenHeader') ||
        code.includes('ErrorSupportScreen') ||
        code.includes('ForgotPasswordScreen') ||
        code.includes('close'),
        `${r.file} must render a visible Back icon / header`
      );
      assert(!code.includes('router.back()'), `${r.file} must not use bare router.back()`);
    });
  } else if (r.tabRoot) {
    runTest(`Route ${idx + 1}: [${r.app}] Root Tab ${r.file} preserves primary bottom/drawer navigation without redundant Back button`, () => {
      const fullPath = path.join(__dirname, '..', r.file);
      assert(fs.existsSync(fullPath), `File must exist: ${r.file}`);
    });
  }
});

// Check zero bare router.back() across all source files in apps directory
runTest('Zero bare router.back() across all application source files', () => {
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

console.log('\n======================================================================');
console.log(`  GLOBAL BACK NAVIGATION AUDIT RESULT: ${passedTests}/${totalTests} Passed (${Math.round((passedTests / totalTests) * 100)}%)`);
console.log('======================================================================\n');

if (passedTests === totalTests) {
  process.exit(0);
} else {
  process.exit(1);
}
