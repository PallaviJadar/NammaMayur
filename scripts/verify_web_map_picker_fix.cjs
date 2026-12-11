/**
 * Verification Test Suite: NammaMayur Admin Web Map Picker Fix
 *
 * Verifies:
 * 1. packages/shared/components/LocationMapPickerModal.web.js does NOT load Google Maps in srcDoc iframes
 * 2. Uses top-level DOM container ("google-maps-web-canvas") with proper key resolver and script loader
 * 3. Has clean loading and error states without iframe error artifacts
 * 4. Preserves all picker controls: search, Find, GPS, draggable center pin, reverse geocoding, coordinates, and confirm
 * 5. loadGoogleMapsScript script loader prevents duplicate injection
 * 6. LocationMapPickerModal.native.js is completely untouched
 * 7. Merchant catalog fix in apps/admin-app/app/(tabs)/merchants.js is preserved
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { execSync } = require('child_process');

console.log('================================================================');
console.log('🧪 NAMMAMAYUR ADMIN WEB MAP PICKER VERIFICATION SUITE');
console.log('================================================================\n');

let passedTests = 0;
let totalTests = 0;

function test(name, fn) {
  totalTests++;
  try {
    fn();
    passedTests++;
    console.log(`  ✅ [PASS] ${name}`);
  } catch (err) {
    console.error(`  ❌ [FAIL] ${name}`);
    console.error(`     Error: ${err.message}`);
  }
}

const webModalPath = path.resolve('packages/shared/components/LocationMapPickerModal.web.js');
const nativeModalPath = path.resolve('packages/shared/components/LocationMapPickerModal.native.js');
const merchantsPath = path.resolve('apps/admin-app/app/(tabs)/merchants.js');

const webContent = fs.readFileSync(webModalPath, 'utf8');

// 1. Verify srcDoc and iframe duplicate loader removal
test('1. No srcDoc or iframe loading Google Maps SDK in LocationMapPickerModal.web.js', () => {
  assert(!webContent.includes('srcDoc={googleMapsWebHtml}'), 'Must not render srcDoc={googleMapsWebHtml}');
  assert(!webContent.includes('googleMapsWebHtml'), 'Must not declare googleMapsWebHtml template');
  assert(!webContent.includes('<iframe'), 'Must not render any iframe elements');
});

// 2. Verify top-level DOM container and ref assignment
test('2. Top-level DOM canvas container and callback ref are configured', () => {
  assert(webContent.includes('id="google-maps-web-canvas"'), 'Must have id="google-maps-web-canvas"');
  assert(webContent.includes('ref={setMapContainerRef}'), 'Must use setMapContainerRef callback ref');
  assert(webContent.includes('new window.google.maps.Map'), 'Must instantiate new window.google.maps.Map on container');
});

// 3. Verify key resolver and script loader
test('3. Key resolver and singleton script loader exist and prevent duplicate loads', () => {
  assert(webContent.includes('export const resolveWebGoogleMapsApiKey'), 'Must export resolveWebGoogleMapsApiKey');
  assert(webContent.includes('export const loadGoogleMapsScript'), 'Must export loadGoogleMapsScript');
  assert(webContent.includes("id = 'google-maps-web-sdk-script'"), 'Must assign unique ID to script');
  assert(webContent.includes("document.getElementById('google-maps-web-sdk-script')"), 'Must check for existing script tag');
  assert(webContent.includes('isScriptLoading'), 'Must guard against concurrent script loads');
});

// 4. Verify clean loading and error states
test('4. Clean loading and error states are rendered without iframe errors', () => {
  assert(webContent.includes('mapLoadingOverlay'), 'Must have mapLoadingOverlay style');
  assert(webContent.includes('Loading interactive map...'), 'Must show clean loading message');
  assert(webContent.includes('mapErrorCard'), 'Must have mapErrorCard style');
  assert(webContent.includes('Unable to Load Map'), 'Must display clean error title on failure');
  assert(webContent.includes('retry-load-map-btn'), 'Must provide retry button');
  assert(webContent.includes('window.gm_authFailure'), 'Must hook into window.gm_authFailure');
});

// 5. Verify modal reopening and cleanup logic
test('5. Modal reopening and cleanup resets mapInstance and handles visibility toggle', () => {
  assert(webContent.includes('mapInstanceRef.current = null'), 'Must reset mapInstanceRef on close');
  assert(webContent.includes('setIsMapLoaded(false)'), 'Must reset isMapLoaded on close');
  assert(webContent.includes('initTimerRef'), 'Must clear retry timer on close');
});

// 6. Verify interactive controls are preserved
test('6. Location picker controls are preserved (search, Find, GPS, drag, pin, reverse geocoding, confirm)', () => {
  assert(webContent.includes('handleSearchSubmit'), 'Must preserve search submit handler');
  assert(webContent.includes('handleGpsDetect'), 'Must preserve GPS auto-detect handler');
  assert(webContent.includes('lookupAddress'), 'Must preserve reverse geocoding lookup');
  assert(webContent.includes('handleConfirmLocation'), 'Must preserve location confirmation handler');
  assert(webContent.includes('confirm-map-location-btn'), 'Must preserve confirm button ID');
  assert(webContent.includes('map-recenter-gps-btn'), 'Must preserve GPS button ID');
  assert(webContent.includes('map.addListener(\'dragstart\''), 'Must preserve dragstart listener');
  assert(webContent.includes('map.addListener(\'dragend\''), 'Must preserve dragend listener');
  assert(webContent.includes('map.addListener(\'idle\''), 'Must preserve camera idle listener');
  assert(webContent.includes('fixedCenterPinContainer'), 'Must preserve fixed center pin container');
});

// 7. Verify native implementation is untouched
test('7. LocationMapPickerModal.native.js is completely untouched', () => {
  const diff = execSync('git diff -- packages/shared/components/LocationMapPickerModal.native.js', { encoding: 'utf8' });
  assert.strictEqual(diff.trim(), '', 'Native modal implementation must have zero git diff');
});

// 8. Verify merchants catalog fix is preserved
test('8. Merchant catalog fix in merchants.js is preserved', () => {
  const merchantsContent = fs.readFileSync(merchantsPath, 'utf8');
  assert(merchantsContent.includes('!isRestaurant && ('), 'merchants.js must preserve !isRestaurant catalog action condition');
  const status = execSync('git status --short -- "apps/admin-app/app/(tabs)/merchants.js"', { encoding: 'utf8' });
  assert(status.includes('merchants.js'), 'merchants.js changes must be preserved');
});

console.log('\n================================================================');
console.log(`📊 SUMMARY: ${passedTests}/${totalTests} Tests Passed (${Math.round((passedTests/totalTests)*100)}%)`);
console.log('================================================================\n');

if (passedTests !== totalTests) {
  process.exit(1);
} else {
  console.log('🎉 All verification checks passed!\n');
  process.exit(0);
}
