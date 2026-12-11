const fs = require('fs');
const path = require('path');

const ROOT_DIR = path.resolve(__dirname, '..');

const CUSTOMER_ROUTES = [
  // Root tabs (NO back button required)
  { file: 'apps/user-app/app/(tabs)/index.js', isRoot: true, name: 'Customer Home Tab' },
  { file: 'apps/user-app/app/(tabs)/taxi.js', isRoot: true, name: 'Customer Rides Root Tab' },
  { file: 'apps/user-app/app/(tabs)/orders.js', isRoot: true, name: 'Customer Orders Root Tab' },
  { file: 'apps/user-app/app/(tabs)/offers.js', isRoot: true, name: 'Customer Offers Root Tab' },
  { file: 'apps/user-app/app/(tabs)/account.js', isRoot: true, name: 'Customer Account Root Tab' },
  { file: 'apps/user-app/app/(tabs)/classifieds.js', isRoot: true, name: 'Customer Classifieds Tab' },
  { file: 'apps/user-app/app/index.js', isRoot: true, name: 'Customer Root Landing' },
  { file: 'apps/user-app/app/onboarding.js', isRoot: true, name: 'Customer Onboarding' },

  // Secondary pages (MUST have Back button)
  { file: 'apps/user-app/app/restaurants.js', isRoot: false, name: 'Restaurants List', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/restaurant/[id].js', isRoot: false, name: 'Restaurant Menu Detail', fallback: '/restaurants' },
  { file: 'apps/user-app/app/shops.js', isRoot: false, name: 'Shops List', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/shop/[id].js', isRoot: false, name: 'Shop Product Detail', fallback: '/shops' },
  { file: 'apps/user-app/app/grocery.js', isRoot: false, name: 'Grocery Main Store', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/grocery-request.js', isRoot: false, name: 'Grocery Personal Shopper', fallback: '/grocery' },
  { file: 'apps/user-app/app/meat-and-eggs.js', isRoot: false, name: 'Chicken & Mutton / Meat', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/pickup-and-drop.js', isRoot: false, name: 'Pickup & Drop Courier', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/taxi-booking.js', isRoot: false, name: 'Taxi & Rides Booking Workflow', fallback: '/(tabs)/taxi' },
  { file: 'apps/user-app/app/cart.js', isRoot: false, name: 'Shopping Cart', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/payment.js', isRoot: false, name: 'Checkout / Payment', fallback: '/cart' },
  { file: 'apps/user-app/app/order-tracking/[id].js', isRoot: false, name: 'Live Order Tracking', fallback: '/(tabs)/orders' },
  { file: 'apps/user-app/app/order-tracking/index.js', isRoot: false, name: 'Order Tracking Index', fallback: '/(tabs)/orders' },
  { file: 'apps/user-app/app/addresses.js', isRoot: false, name: 'Manage Saved Addresses', fallback: '/(tabs)/account' },
  { file: 'apps/user-app/app/notifications.js', isRoot: false, name: 'Notification Center', fallback: '/(tabs)/account' },
  { file: 'apps/user-app/app/wallet.js', isRoot: false, name: 'Mayur Wallet', fallback: '/(tabs)/account' },
  { file: 'apps/user-app/app/search.js', isRoot: false, name: 'Global Search', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/classifieds.js', isRoot: false, name: 'Classifieds Hub', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/classified-list.js', isRoot: false, name: 'Classified Category List', fallback: '/classifieds' },
  { file: 'apps/user-app/app/classified/[id].js', isRoot: false, name: 'Classified Ad Detail', fallback: '/classifieds' },
  { file: 'apps/user-app/app/page/[id].js', isRoot: false, name: 'CMS Policy Page (FAQ/About)', fallback: '/(tabs)/account' },
  { file: 'apps/user-app/app/auth/login.js', isRoot: false, name: 'Customer Login', fallback: '/(tabs)' },
  { file: 'apps/user-app/app/auth/register.js', isRoot: false, name: 'Customer Register', fallback: '/auth/login' },
  { file: 'apps/user-app/app/auth/otp.js', isRoot: false, name: 'OTP Verification', fallback: '/auth/login' },
  { file: 'apps/user-app/app/auth/forgot-password.js', isRoot: false, name: 'Forgot Password', fallback: '/auth/login' },
  { file: 'apps/user-app/app/auth/forgot-pin.js', isRoot: false, name: 'Forgot PIN', fallback: '/auth/login' },
  { file: 'apps/user-app/app/auth/reset-pin.js', isRoot: false, name: 'Reset PIN', fallback: '/auth/login' },
];

const ADMIN_ROUTES = [
  // Root tabs
  { file: 'apps/admin-app/app/(tabs)/index.js', isRoot: true, name: 'Admin Dashboard Tab' },
  { file: 'apps/admin-app/app/(tabs)/orders.js', isRoot: true, name: 'Admin Orders Hub' },
  { file: 'apps/admin-app/app/(tabs)/restaurants.js', isRoot: true, name: 'Admin Restaurants Hub' },
  { file: 'apps/admin-app/app/(tabs)/merchants.js', isRoot: true, name: 'Admin Merchants Hub' },
  { file: 'apps/admin-app/app/(tabs)/catalog.js', isRoot: true, name: 'Admin Catalog Hub' },
  { file: 'apps/admin-app/app/(tabs)/riders.js', isRoot: true, name: 'Admin Riders Hub' },
  { file: 'apps/admin-app/app/(tabs)/billing.js', isRoot: true, name: 'Admin Billing Hub' },
  { file: 'apps/admin-app/app/(tabs)/content.js', isRoot: true, name: 'Admin Content Hub' },
  { file: 'apps/admin-app/app/(tabs)/services.js', isRoot: true, name: 'Admin Services Hub' },
  { file: 'apps/admin-app/app/(tabs)/classifieds.js', isRoot: true, name: 'Admin Classifieds Hub' },
  { file: 'apps/admin-app/app/(tabs)/reports.js', isRoot: true, name: 'Admin Reports Hub' },
  { file: 'apps/admin-app/app/index.js', isRoot: true, name: 'Admin Login / Root' },

  // Secondary
  { file: 'apps/admin-app/app/order-detail/[id].js', isRoot: false, name: 'Admin Order Detail', fallback: '/(tabs)/orders' },
  { file: 'apps/admin-app/app/rider-assignment/[id].js', isRoot: false, name: 'Admin Rider Assignment', fallback: '/(tabs)/orders' },
];

const RIDER_ROUTES = [
  // Root tabs
  { file: 'apps/rider-app/app/(tabs)/index.js', isRoot: true, name: 'Rider Home Tab' },
  { file: 'apps/rider-app/app/(tabs)/earnings.js', isRoot: true, name: 'Rider Earnings Tab' },
  { file: 'apps/rider-app/app/(tabs)/history.js', isRoot: true, name: 'Rider History Tab' },
  { file: 'apps/rider-app/app/(tabs)/profile.js', isRoot: true, name: 'Rider Profile Tab' },
  { file: 'apps/rider-app/app/index.js', isRoot: true, name: 'Rider Login / Root' },

  // Secondary
  { file: 'apps/rider-app/app/active-delivery.js', isRoot: false, name: 'Rider Active Delivery Workflow', fallback: '/(tabs)' },
];

const ALL = [...CUSTOMER_ROUTES, ...ADMIN_ROUTES, ...RIDER_ROUTES];

console.log('================================================================');
console.log(' 🧭 AUDITING ALL ROUTES FOR VISIBLE BACK BUTTONS & SAFE NAVIGATION');
console.log('================================================================\n');

const results = [];

for (const item of ALL) {
  const fullPath = path.join(ROOT_DIR, item.file);
  if (!fs.existsSync(fullPath)) {
    console.log(`⚠️ Missing file: ${item.file}`);
    continue;
  }

  let content = fs.readFileSync(fullPath, 'utf8');

  // If thin re-export/wrapper, read target file
  const reExportMatch = content.match(/import\s+\w+\s+from\s+['"]\.\/([^'"]+)['"]/);
  if (reExportMatch && content.length < 300) {
    const targetFile = path.resolve(path.dirname(fullPath), reExportMatch[1].endsWith('.js') ? reExportMatch[1] : `${reExportMatch[1]}.js`);
    if (fs.existsSync(targetFile)) {
      content = fs.readFileSync(targetFile, 'utf8');
    }
  }

  // Check for Back button presence
  const hasBackButton =
    /arrow-back|chevron-back|arrow-left|chevron-left|backBtn|backButton|headerBack|Go back|safeGoBack/.test(content) ||
    /router\.back\(\)/.test(content);

  const usesSafeGoBack = /safeGoBack\(/.test(content);
  const usesRawRouterBack = /router\.back\(\)/.test(content) && !usesSafeGoBack;
  const usesRawRouterReplace = /router\.replace\(['"]\/['"]\)/.test(content);

  results.push({
    ...item,
    hasBackButton,
    usesSafeGoBack,
    usesRawRouterBack,
    usesRawRouterReplace,
  });
}

console.log('--- SECONDARY PAGES AUDIT (MUST HAVE WORKING BACK BUTTON) ---');
const secondaryItems = results.filter(r => !r.isRoot);
let missingBackCount = 0;
let rawBackCount = 0;

for (const s of secondaryItems) {
  const status = s.hasBackButton ? (s.usesSafeGoBack ? '✅ SAFE BACK' : '⚠️ RAW BACK/UNSAFE') : '❌ NO BACK BUTTON';
  console.log(`[${s.file}] (${s.name}): ${status}`);
  if (!s.hasBackButton) missingBackCount++;
  if (s.usesRawRouterBack) rawBackCount++;
}

console.log('\n--- ROOT/TAB PAGES AUDIT (SHOULD NOT HAVE BACK BUTTON) ---');
const rootItems = results.filter(r => r.isRoot);
for (const r of rootItems) {
  const status = r.hasBackButton ? '⚠️ HAS BACK BUTTON (Check if needed)' : '✅ CLEAN ROOT';
  console.log(`[${r.file}] (${r.name}): ${status}`);
}

console.log('\n================================================================');
console.log(` SUMMARY: ${secondaryItems.length} Secondary Pages Audited`);
console.log(`   - Missing Back Button: ${missingBackCount}`);
console.log(`   - Raw router.back() needing safeGoBack upgrade: ${rawBackCount}`);
console.log('================================================================\n');
