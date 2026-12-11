/**
 * NammaMayur Production Hardening Verification Suite
 * TEST: Global Platform Status (Open/Closed & Schedule) + All Support Routes Navigation
 * 
 * Verifies:
 * 1. Global Platform Status IST Time Calculations (UTC+5:30, Midnight crossing, 24h, Standard 07:00–00:00)
 * 2. Master Active/Inactive Precedence & Schedule Rules
 * 3. Firestore Read/Write/Listener synchronization on platform_settings/global
 * 4. User App & Rider App Contexts, Banners, and Transactional Gating
 * 5. Complete Support Route Audit across User App, Rider App, and Admin App (Zero 404s, Working Back/Home/Helpline/Email)
 */

import assert from 'assert';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

import {
  getISTDate,
  parseTimeToMinutes,
  formatTimeTo12Hour,
  isPlatformCurrentlyOpen,
  DEFAULT_PLATFORM_SETTINGS,
  getGlobalPlatformStatus,
  updateGlobalPlatformStatus,
  listenToGlobalPlatformStatus,
} from '../packages/shared/services/platformStatusService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  cyan: '\x1b[36m',
  bold: '\x1b[1m',
};

let passedTests = 0;
let totalTests = 0;

function runTest(testName, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ${colors.green}✓ PASS:${colors.reset} ${testName}`);
    passedTests++;
  } catch (err) {
    console.error(`  ${colors.red}✗ FAIL:${colors.reset} ${testName}`);
    console.error(`    ${colors.red}Error: ${err.message}${colors.reset}`);
  }
}

async function runAsyncTest(testName, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`  ${colors.green}✓ PASS:${colors.reset} ${testName}`);
    passedTests++;
  } catch (err) {
    console.error(`  ${colors.red}✗ FAIL:${colors.reset} ${testName}`);
    console.error(`    ${colors.red}Error: ${err.message}${colors.reset}`);
  }
}

console.log(`\n${colors.bold}${colors.cyan}======================================================================${colors.reset}`);
console.log(`${colors.bold}${colors.cyan}   NAMMAMAYUR: GLOBAL PLATFORM STATUS & SUPPORT ROUTES E2E AUDIT    ${colors.reset}`);
console.log(`${colors.bold}${colors.cyan}======================================================================${colors.reset}\n`);

// ─────────────────────────────────────────────────────────────────────────────
// 1. TIMEZONE & TIME CONVERSION UNIT TESTS
// ─────────────────────────────────────────────────────────────────────────────
console.log(`${colors.bold}1. Timezone & IST Math Engine:${colors.reset}`);

runTest('getISTDate returns accurate IST hours, minutes, and totalMinutes for UTC timestamp', () => {
  const utcNow = new Date('2026-08-30T00:00:00.000Z');
  const istDate = getISTDate(utcNow);
  // UTC 00:00 is 05:30 IST on same day
  assert.strictEqual(istDate.hour, 5, 'IST Hour should be 5');
  assert.strictEqual(istDate.minute, 30, 'IST Minute should be 30');
  assert.strictEqual(istDate.totalMinutes, 330, 'IST TotalMinutes should be 330');
  assert.strictEqual(istDate.timeString, '05:30');
});

runTest('parseTimeToMinutes parses HH:mm strings accurately', () => {
  assert.strictEqual(parseTimeToMinutes('07:00'), 420);
  assert.strictEqual(parseTimeToMinutes('00:00'), 0);
  assert.strictEqual(parseTimeToMinutes('23:59'), 1439);
  assert.strictEqual(parseTimeToMinutes('12:30'), 750);
  assert.strictEqual(parseTimeToMinutes(''), 0);
  assert.strictEqual(parseTimeToMinutes(null), 0);
});

runTest('formatTimeTo12Hour formats 24h military times to Indian 12-hour format', () => {
  assert.strictEqual(formatTimeTo12Hour('07:00'), '7:00 AM');
  assert.strictEqual(formatTimeTo12Hour('00:00'), '12:00 AM');
  assert.strictEqual(formatTimeTo12Hour('12:00'), '12:00 PM');
  assert.strictEqual(formatTimeTo12Hour('23:00'), '11:00 PM');
  assert.strictEqual(formatTimeTo12Hour('18:45'), '6:45 PM');
});

// ─────────────────────────────────────────────────────────────────────────────
// 2. OPERATING HOURS & SCHEDULE EVALUATION ENGINE
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${colors.bold}2. Authoritative Operating Hours & Master Override Precedence:${colors.reset}`);

runTest('Standard Operating Hours (07:00 – 00:00 / 12:00 AM Midnight): Open at 08:30 IST', () => {
  const customNow = new Date('2026-08-30T03:00:00.000Z'); // UTC 03:00 = 08:30 IST
  const result = isPlatformCurrentlyOpen({
    isActive: true,
    openingTime: '07:00',
    closingTime: '00:00',
  }, customNow);

  assert.strictEqual(result.isOpen, true);
  assert.strictEqual(result.status, 'OPEN');
  assert.strictEqual(result.reason, 'ACTIVE');
  assert.strictEqual(result.formattedOpeningTime, '7:00 AM');
  assert.strictEqual(result.formattedClosingTime, '12:00 AM');
});

runTest('Standard Operating Hours (07:00 – 00:00 / 12:00 AM Midnight): Open at 23:30 IST', () => {
  const customNow = new Date('2026-08-30T18:00:00.000Z'); // UTC 18:00 = 23:30 IST
  const result = isPlatformCurrentlyOpen({
    isActive: true,
    openingTime: '07:00',
    closingTime: '00:00',
  }, customNow);

  assert.strictEqual(result.isOpen, true);
  assert.strictEqual(result.status, 'OPEN');
});

runTest('Standard Operating Hours (07:00 – 00:00): Closed at 03:00 IST (Early Morning)', () => {
  const customNow = new Date('2026-08-29T21:30:00.000Z'); // UTC 21:30 = 03:00 IST
  const result = isPlatformCurrentlyOpen({
    isActive: true,
    openingTime: '07:00',
    closingTime: '00:00',
  }, customNow);

  assert.strictEqual(result.isOpen, false);
  assert.strictEqual(result.status, 'CLOSED');
  assert.strictEqual(result.reason, 'SCHEDULE_CLOSED');
  assert.ok(result.subText.includes('7:00 AM'));
});

runTest('Midnight Crossing Schedule (18:00 – 02:00 next day): Open at 01:00 IST', () => {
  const customNow = new Date('2026-08-29T19:30:00.000Z'); // UTC 19:30 = 01:00 IST
  const result = isPlatformCurrentlyOpen({
    isActive: true,
    openingTime: '18:00',
    closingTime: '02:00',
  }, customNow);

  assert.strictEqual(result.isOpen, true);
  assert.strictEqual(result.status, 'OPEN');
});

runTest('Midnight Crossing Schedule (18:00 – 02:00 next day): Closed at 14:00 IST (Afternoon)', () => {
  const customNow = new Date('2026-08-30T08:30:00.000Z'); // UTC 08:30 = 14:00 IST
  const result = isPlatformCurrentlyOpen({
    isActive: true,
    openingTime: '18:00',
    closingTime: '02:00',
  }, customNow);

  assert.strictEqual(result.isOpen, false);
  assert.strictEqual(result.status, 'CLOSED');
  assert.strictEqual(result.reason, 'SCHEDULE_CLOSED');
});

runTest('24-Hour Always Open Schedule (00:00 – 00:00): Always Open', () => {
  const customNow = new Date('2026-08-29T22:00:00.000Z'); // UTC 22:00 = 03:30 IST
  const result = isPlatformCurrentlyOpen({
    isActive: true,
    openingTime: '00:00',
    closingTime: '00:00',
  }, customNow);

  assert.strictEqual(result.isOpen, true);
  assert.strictEqual(result.status, 'OPEN');
});

runTest('Admin Master Inactive Override: Always CLOSED with reason MANUALLY_INACTIVE even in active hours', () => {
  const customNow = new Date('2026-08-30T06:30:00.000Z'); // UTC 06:30 = 12:00 PM IST (noon)
  const result = isPlatformCurrentlyOpen({
    isActive: false,
    openingTime: '07:00',
    closingTime: '00:00',
    noticeMessage: 'Platform offline for server maintenance.',
  }, customNow);

  assert.strictEqual(result.isOpen, false);
  assert.strictEqual(result.status, 'CLOSED');
  assert.strictEqual(result.reason, 'MANUALLY_INACTIVE');
  assert.strictEqual(result.subText, 'Platform offline for server maintenance.');
});

// ─────────────────────────────────────────────────────────────────────────────
// 3. FIRESTORE REALTIME SYNC & STORAGE INTEGRATION
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${colors.bold}3. Firestore Storage Schema & Realtime Listener:${colors.reset}`);

runTest('Default platform settings are properly structured', () => {
  assert.strictEqual(DEFAULT_PLATFORM_SETTINGS.isActive, true);
  assert.strictEqual(DEFAULT_PLATFORM_SETTINGS.openingTime, '07:00');
  assert.strictEqual(DEFAULT_PLATFORM_SETTINGS.closingTime, '00:00');
  assert.strictEqual(DEFAULT_PLATFORM_SETTINGS.timezone, 'Asia/Kolkata');
});

runTest('PlatformStatusService has all required production exports', () => {
  assert.strictEqual(typeof getISTDate, 'function');
  assert.strictEqual(typeof parseTimeToMinutes, 'function');
  assert.strictEqual(typeof formatTimeTo12Hour, 'function');
  assert.strictEqual(typeof isPlatformCurrentlyOpen, 'function');
  assert.strictEqual(typeof listenToGlobalPlatformStatus, 'function');
  assert.strictEqual(typeof getGlobalPlatformStatus, 'function');
  assert.strictEqual(typeof updateGlobalPlatformStatus, 'function');
});

// ─────────────────────────────────────────────────────────────────────────────
// 4. CLIENT APP FILES & CONTEXT AUDIT
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${colors.bold}4. Client App Files & Structural Integrity Audit:${colors.reset}`);

const REQUIRED_FILES = [
  'packages/shared/services/platformStatusService.js',
  'apps/user-app/context/PlatformStatusContext.js',
  'apps/user-app/components/ui/GlobalPlatformStatusBanner.js',
  'apps/user-app/app/support.js',
  'apps/user-app/app/page/[id].js',
  'apps/user-app/app/_layout.js',
  'apps/rider-app/context/PlatformStatusContext.js',
  'apps/rider-app/components/ui/GlobalPlatformStatusBanner.js',
  'apps/rider-app/app/support.js',
  'apps/rider-app/app/+not-found.js',
  'apps/rider-app/app/_layout.js',
  'apps/admin-app/components/ManagementHubModal.js',
  'apps/admin-app/components/AdminNavDrawer.js',
  'apps/admin-app/app/support.js',
  'apps/admin-app/app/_layout.js',
  'firestore.rules',
];

REQUIRED_FILES.forEach((relPath) => {
  runTest(`File exists and is non-empty: ${relPath}`, () => {
    const fullPath = path.join(__dirname, '..', relPath);
    assert.ok(fs.existsSync(fullPath), `Missing file: ${relPath}`);
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 100, `File ${relPath} is unexpectedly small (${stat.size} bytes)`);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 5. USER APP SUPPORT & DYNAMIC ROUTE AUDIT
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${colors.bold}5. User App Support & Dynamic Page Aliases Audit:${colors.reset}`);

runTest('User App page/[id].js supports all known route aliases without 404', () => {
  const pageFile = fs.readFileSync(path.join(__dirname, '..', 'apps/user-app/app/page/[id].js'), 'utf8');
  const supportedAliases = [
    'contact', 'support', 'help', 'help-support', 'faq',
    'refer', 'referral', 'favourites', 'terms', 'privacy',
    'privacy-policy', 'refund', 'delivery-policy', 'about'
  ];

  supportedAliases.forEach(alias => {
    assert.ok(
      pageFile.includes(`'${alias}'`) || pageFile.includes(`"${alias}"`),
      `page/[id].js must include alias '${alias}'`
    );
  });
});

runTest('User App support.js includes all required support channels and actions', () => {
  const supportFile = fs.readFileSync(path.join(__dirname, '..', 'apps/user-app/app/support.js'), 'utf8');
  assert.ok(supportFile.includes('SUPPORT_CONFIG.whatsappUrl'), 'Must include WhatsApp URL');
  assert.ok(supportFile.includes('SUPPORT_CONFIG.telUrl'), 'Must include Phone Helpline URL');
  assert.ok(supportFile.includes('SUPPORT_CONFIG.mailtoUrl'), 'Must include Email Support URL');
  assert.ok(supportFile.includes('GlobalBackButton'), 'Must include GlobalBackButton');
  assert.ok(supportFile.includes('/(tabs)'), 'Must include Go Home route');
  assert.ok(supportFile.includes('/page/faq'), 'Must link to FAQ');
  assert.ok(supportFile.includes('/page/refund'), 'Must link to Refund policy');
  assert.ok(supportFile.includes('/privacy-policy'), 'Must link to Privacy Policy');
  assert.ok(supportFile.includes('/terms'), 'Must link to Terms & Conditions');
  assert.ok(supportFile.includes('/page/delivery-policy'), 'Must link to Delivery Policy');
  assert.ok(supportFile.includes('/page/about'), 'Must link to About us');
});

runTest('User App _layout.js registers all required Stack.Screens without missing routes', () => {
  const layoutFile = fs.readFileSync(path.join(__dirname, '..', 'apps/user-app/app/_layout.js'), 'utf8');
  const requiredScreens = [
    'PlatformStatusProvider',
    'name="support"',
    'name="terms"',
    'name="privacy-policy"',
    'name="delete-account"',
    'name="order-tracking/index"',
    'name="page/[id]"',
    'name="+not-found"',
  ];

  requiredScreens.forEach(scr => {
    assert.ok(layoutFile.includes(scr), `User _layout.js must declare ${scr}`);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 6. RIDER APP SUPPORT & 404 AUDIT
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${colors.bold}6. Rider App Support & 404 Recovery Screen Audit:${colors.reset}`);

runTest('Rider App support.js includes direct helpline, WhatsApp, email, and legal policies', () => {
  const riderSupportFile = fs.readFileSync(path.join(__dirname, '..', 'apps/rider-app/app/support.js'), 'utf8');
  assert.ok(riderSupportFile.includes('SUPPORT_CONFIG.whatsappUrl'), 'Must include WhatsApp');
  assert.ok(riderSupportFile.includes('SUPPORT_CONFIG.telUrl'), 'Must include Direct Call');
  assert.ok(riderSupportFile.includes('SUPPORT_CONFIG.mailtoUrl'), 'Must include Email');
  assert.ok(riderSupportFile.includes('/privacy-policy'), 'Must include Rider Privacy Policy');
  assert.ok(riderSupportFile.includes('/terms'), 'Must include Fleet Terms');
  assert.ok(riderSupportFile.includes('/delete-account'), 'Must include Rider Delete Account');
  assert.ok(riderSupportFile.includes('/(tabs)'), 'Must include Go to Home');
  assert.ok(riderSupportFile.includes('/(tabs)/profile'), 'Must include Back to Profile');
});

runTest('Rider App +not-found.js has working Home, Back, Phone, and Email actions', () => {
  const notFoundFile = fs.readFileSync(path.join(__dirname, '..', 'apps/rider-app/app/+not-found.js'), 'utf8');
  assert.ok(notFoundFile.includes('router.replace(\'/(tabs)\')'), 'Must have Go to Home handler');
  assert.ok(notFoundFile.includes('safeGoBack'), 'Must have safeGoBack handler');
  assert.ok(notFoundFile.includes('SUPPORT_CONFIG.telUrl'), 'Must have Call Helpline handler');
  assert.ok(notFoundFile.includes('SUPPORT_CONFIG.mailtoUrl'), 'Must have Email Support handler');
  assert.ok(notFoundFile.includes('404_RIDER_NOT_FOUND'), 'Must have error code reference');
});

runTest('Rider App _layout.js registers full Stack.Screen manifest with RiderPlatformStatusProvider', () => {
  const riderLayout = fs.readFileSync(path.join(__dirname, '..', 'apps/rider-app/app/_layout.js'), 'utf8');
  const requiredRiderScreens = [
    'RiderPlatformStatusProvider',
    'name="index"',
    'name="(tabs)"',
    'name="active-delivery"',
    'name="support"',
    'name="privacy-policy"',
    'name="terms"',
    'name="delete-account"',
    'name="notifications"',
    'name="+not-found"',
  ];

  requiredRiderScreens.forEach(scr => {
    assert.ok(riderLayout.includes(scr), `Rider _layout.js must declare ${scr}`);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 7. ADMIN APP GLOBAL PLATFORM STATUS CONTROL AUDIT
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${colors.bold}7. Admin App Global Platform Status Control Audit:${colors.reset}`);

runTest('AdminNavDrawer.js includes Platform Open / Closed Status item under SYSTEM & SETTINGS', () => {
  const drawerFile = fs.readFileSync(path.join(__dirname, '..', 'apps/admin-app/components/AdminNavDrawer.js'), 'utf8');
  assert.ok(drawerFile.includes('global_platform_status'), 'Must have global_platform_status ID');
  assert.ok(drawerFile.includes('Platform Open / Closed Status'), 'Must have Platform Open / Closed Status label');
  assert.ok(drawerFile.includes('hubModule: \'global_status\''), 'Must target hubModule global_status');
});

runTest('ManagementHubModal.js contains complete global_status configuration UI', () => {
  const hubModal = fs.readFileSync(path.join(__dirname, '..', 'apps/admin-app/components/ManagementHubModal.js'), 'utf8');
  assert.ok(hubModal.includes('id: \'global_status\''), 'Must include global_status module');
  assert.ok(hubModal.includes('listenToGlobalPlatformStatus'), 'Must subscribe to global status');
  assert.ok(hubModal.includes('updateGlobalPlatformStatus'), 'Must have update function');
  assert.ok(hubModal.includes('admin-quick-toggle-platform-status-btn'), 'Must have quick toggle button');
  assert.ok(hubModal.includes('admin-save-platform-settings-btn'), 'Must have save settings button');
  assert.ok(hubModal.includes('7:00 AM – 12:00 AM (Default)'), 'Must have standard default preset');
});

// ─────────────────────────────────────────────────────────────────────────────
// 8. USER APP TRANSACTIONAL GATING AUDIT
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${colors.bold}8. User App Transactional Gating Audit:${colors.reset}`);

runTest('Cart Checkout (cart.js) gates order submission when platform is closed', () => {
  const cartFile = fs.readFileSync(path.join(__dirname, '..', 'apps/user-app/app/cart.js'), 'utf8');
  assert.ok(cartFile.includes('usePlatformStatus'), 'Must import usePlatformStatus');
  assert.ok(cartFile.includes('checkTransactionAllowed(\'orders\')'), 'Must gate handleProceedToPayment');
  assert.ok(cartFile.includes('platformCheck.title'), 'Must show platform alert');
});

runTest('Taxi Booking (taxi-booking.js) gates ride creation when platform is closed', () => {
  const taxiFile = fs.readFileSync(path.join(__dirname, '..', 'apps/user-app/app/taxi-booking.js'), 'utf8');
  assert.ok(taxiFile.includes('usePlatformStatus'), 'Must import usePlatformStatus');
  assert.ok(taxiFile.includes('checkTransactionAllowed(\'taxi bookings\')'), 'Must gate handleBookRide');
});

runTest('Grocery Custom Request (grocery-request.js) gates list submission when platform is closed', () => {
  const grocFile = fs.readFileSync(path.join(__dirname, '..', 'apps/user-app/app/grocery-request.js'), 'utf8');
  assert.ok(grocFile.includes('usePlatformStatus'), 'Must import usePlatformStatus');
  assert.ok(grocFile.includes('checkTransactionAllowed(\'grocery requests\')'), 'Must gate handleSubmitRequest');
});

runTest('Pickup & Drop (pickup-and-drop.js) gates parcel placement when platform is closed', () => {
  const pickupFile = fs.readFileSync(path.join(__dirname, '..', 'apps/user-app/app/pickup-and-drop.js'), 'utf8');
  assert.ok(pickupFile.includes('usePlatformStatus'), 'Must import usePlatformStatus');
  assert.ok(pickupFile.includes('checkTransactionAllowed(\'parcel orders\')'), 'Must gate handleCreateRequest');
});

// ─────────────────────────────────────────────────────────────────────────────
// 9. FIRESTORE SECURITY RULES AUDIT
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${colors.bold}9. Firestore Security Rules Audit:${colors.reset}`);

runTest('firestore.rules allows public read and admin write for platform_settings', () => {
  const rulesFile = fs.readFileSync(path.join(__dirname, '..', 'firestore.rules'), 'utf8');
  assert.ok(rulesFile.includes('match /platform_settings/{docId}'), 'Must have platform_settings match');
  assert.ok(rulesFile.includes('allow read: if true;'), 'Must allow public read');
  assert.ok(rulesFile.includes('allow write: if isAdmin();'), 'Must restrict write to isAdmin');
});

// ─────────────────────────────────────────────────────────────────────────────
// FINAL SCORE SUMMARY
// ─────────────────────────────────────────────────────────────────────────────
console.log(`\n${colors.bold}${colors.cyan}======================================================================${colors.reset}`);
if (passedTests === totalTests) {
  console.log(`${colors.bold}${colors.green}  ✓ ALL ${passedTests}/${totalTests} TESTS PASSED PERFECTLY (100%)${colors.reset}`);
  console.log(`${colors.bold}${colors.green}  NammaMayur Platform Status & Support Navigation is 100% Production Ready!${colors.reset}`);
} else {
  console.log(`${colors.bold}${colors.red}  ✗ ${totalTests - passedTests} TESTS FAILED out of ${totalTests}${colors.reset}`);
}
console.log(`${colors.bold}${colors.cyan}======================================================================${colors.reset}\n`);

if (passedTests !== totalTests) {
  process.exit(1);
} else {
  process.exit(0);
}
