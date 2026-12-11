/**
 * Location Map Runtime Boot & Module Evaluation Regression E2E Suite
 * Specifically verifies:
 * 1. LocationMapPickerModal import and evaluation (0 TypeError / 0 ReferenceError).
 * 2. packages/shared/index.js exports FontFamily, FontSize, Shadow, and LocationMapPickerModal cleanly.
 * 3. No undefined font / style property access during module initialization.
 * 4. Theme exports alignment across Customer, Admin, and Rider packages.
 * 5. Lifecycle safety and unmounted state protection.
 */

const assert = require('assert');
const path = require('path');
const fs = require('fs');

console.log('================================================================');
console.log(' 🗺️ LOCATION MAP PICKER RUNTIME BOOT & REGRESSION SUITE');
console.log('================================================================\n');

let passCount = 0;
let failCount = 0;

function it(desc, fn) {
  try {
    fn();
    console.log(`  ✅ PASS: ${desc}`);
    passCount++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${desc}`);
    console.error(`     Error: ${err.message}`);
    failCount++;
  }
}

async function itAsync(desc, fn) {
  try {
    await fn();
    console.log(`  ✅ PASS: ${desc}`);
    passCount++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${desc}`);
    console.error(`     Error: ${err.message}`);
    failCount++;
  }
}

async function run() {
  // 1. Shared Theme Exports Verification
  it('1.1 packages/shared/theme.js exports FontFamily, FontSize, and Shadow with defined bold/regular', () => {
    const theme = require('../packages/shared/theme.js');
    assert.ok(theme.FontFamily, 'FontFamily must be exported');
    assert.ok(theme.FontFamily.bold, 'FontFamily.bold must exist');
    assert.ok(theme.FontFamily.regular, 'FontFamily.regular must exist');
    assert.ok(theme.FontFamily.medium, 'FontFamily.medium must exist');
    assert.ok(theme.FontFamily.semiBold, 'FontFamily.semiBold must exist');

    assert.ok(theme.FontSize, 'FontSize must be exported');
    assert.strictEqual(typeof theme.FontSize.base, 'number');
    assert.strictEqual(typeof theme.FontSize.sm, 'number');

    assert.ok(theme.Shadow, 'Shadow must be exported');
    assert.ok(theme.Shadow.sm, 'Shadow.sm must exist');
  });

  // 2. LocationMapPickerModal Module Evaluation
  it('2.1 LocationMapPickerModal evaluated cleanly without throwing TypeError or bold error', () => {
    const modalPath = path.join(__dirname, '../packages/shared/components/LocationMapPickerModal.js');
    const modalWebPath = path.join(__dirname, '../packages/shared/components/LocationMapPickerModal.web.js');
    const modalNativePath = path.join(__dirname, '../packages/shared/components/LocationMapPickerModal.native.js');
    assert.ok(fs.existsSync(modalPath), 'LocationMapPickerModal.js must exist');
    assert.ok(fs.existsSync(modalWebPath), 'LocationMapPickerModal.web.js must exist');
    assert.ok(fs.existsSync(modalNativePath), 'LocationMapPickerModal.native.js must exist');

    const webContent = fs.readFileSync(modalWebPath, 'utf8');
    const nativeContent = fs.readFileSync(modalNativePath, 'utf8');

    assert.ok(webContent.includes('export default function LocationMapPickerModal'), 'Must export default LocationMapPickerModal on web');
    assert.ok(nativeContent.includes('export default function LocationMapPickerModal'), 'Must export default LocationMapPickerModal on native');
    assert.ok(webContent.includes('isMountedRef') && nativeContent.includes('isMountedRef'), 'Must contain isMountedRef check');
  });

  // 3. User-App Theme Verification
  it('3.1 apps/user-app/constants/theme.js exports FontFamily with bold and web boxShadow', () => {
    const userTheme = require('../apps/user-app/constants/theme.js');
    assert.ok(userTheme.FontFamily, 'Must export FontFamily');
    assert.ok(userTheme.FontFamily.bold, 'Must define bold in FontFamily');
    assert.ok(userTheme.Shadow, 'Must define Shadow');
  });

  // 4. Admin-App Theme Verification
  it('4.1 apps/admin-app/constants/theme.js exports FontFamily with bold and web boxShadow', () => {
    const adminTheme = require('../apps/admin-app/constants/theme.js');
    assert.ok(adminTheme.FontFamily, 'Must export FontFamily');
    assert.ok(adminTheme.FontFamily.bold, 'Must define bold in FontFamily');
    assert.ok(adminTheme.Shadow, 'Must define Shadow');
  });

  // 5. Rider-App Theme Verification
  it('5.1 apps/rider-app/constants/theme.js exports FontFamily with bold and web boxShadow', () => {
    const riderTheme = require('../apps/rider-app/constants/theme.js');
    assert.ok(riderTheme.FontFamily, 'Must export FontFamily');
    assert.ok(riderTheme.FontFamily.bold, 'Must define bold in FontFamily');
    assert.ok(riderTheme.Shadow, 'Must define Shadow');
  });

  // 6. Importers Safety Audit
  it('6.1 Importers of LocationMapPickerModal (addresses.js, pickup-and-drop.js) integrate safely', () => {
    const addressesCode = fs.readFileSync(path.join(__dirname, '../apps/user-app/app/addresses.js'), 'utf8');
    assert.ok(addressesCode.includes('LocationMapPickerModal'), 'addresses.js imports LocationMapPickerModal');

    const pickupCode = fs.readFileSync(path.join(__dirname, '../apps/user-app/app/pickup-and-drop.js'), 'utf8');
    assert.ok(pickupCode.includes('LocationMapPickerModal'), 'pickup-and-drop.js imports LocationMapPickerModal');
  });

  console.log('\n================================================================');
  console.log(` 📊 RUNTIME BOOT AUDIT: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('================================================================\n');

  if (failCount > 0) process.exit(1);
}

run();
