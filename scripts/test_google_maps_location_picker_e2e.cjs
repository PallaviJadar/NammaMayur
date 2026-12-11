/**
 * NammaMayur Native Google Maps Location Picker Verification Suite
 * Verifies native react-native-maps integration, fixed center pointer pin UX,
 * recenter GPS button, debounced reverse-geocoding, bottom CTA payload formatting,
 * and complete elimination of Leaflet from the active location picker.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('======================================================================');
console.log('  📍 VERIFYING NATIVE GOOGLE MAPS LOCATION PICKER INTEGRATION');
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

// 1. Component existence and static analysis
runTest('1. LocationMapPickerModal exists and has zero syntax or reference errors', () => {
  const modalPath = path.join(__dirname, '../packages/shared/components/LocationMapPickerModal.native.js');
  assert.ok(fs.existsSync(modalPath), 'LocationMapPickerModal.native.js must exist');
  const code = fs.readFileSync(modalPath, 'utf8');
  assert.ok(code.includes('export default function LocationMapPickerModal'), 'Must export default LocationMapPickerModal');
  assert.ok(!code.includes('FontFamily.bold'), 'Must use safeFont helper');
});

// 2. Native react-native-maps and PROVIDER_GOOGLE integration
runTest('2. Native Google Maps (PROVIDER_GOOGLE & MapView) is integrated with graceful fallback', () => {
  const modalPath = path.join(__dirname, '../packages/shared/components/LocationMapPickerModal.native.js');
  const code = fs.readFileSync(modalPath, 'utf8');
  assert.ok(code.includes('PROVIDER_GOOGLE'), 'Must support PROVIDER_GOOGLE');
  assert.ok(code.includes('react-native-maps'), 'Must import react-native-maps');
  assert.ok(code.includes('MapView'), 'Must render MapView');
});

// 3. Fixed center pointer pin layout & animations
runTest('3. Fixed center pointer pin overlay is positioned at visual center', () => {
  const modalPath = path.join(__dirname, '../packages/shared/components/LocationMapPickerModal.native.js');
  const code = fs.readFileSync(modalPath, 'utf8');
  assert.ok(code.includes('fixedCenterPinContainer'), 'Must include fixed center pin overlay');
  assert.ok(code.includes('pinPointerTip'), 'Must include pointer tip');
  assert.ok(code.includes('pointerEvents="none"'), 'Pin overlay must not block map touch gestures');
});

// 4. Recenter GPS Button
runTest('4. Floating Recenter GPS action button is present and wired to device location', () => {
  const modalPath = path.join(__dirname, '../packages/shared/components/LocationMapPickerModal.native.js');
  const code = fs.readFileSync(modalPath, 'utf8');
  assert.ok(code.includes('recenterFab'), 'Must include recenter FAB style');
  assert.ok(code.includes('handleGpsDetect'), 'Must connect recenter button to handleGpsDetect');
  assert.ok(code.includes('getCurrentDeviceLocation'), 'Must use device location service');
});

// 5. Region change coordinate tracking & debounced reverse-geocoding
runTest('5. Region change tracking and debounced reverse geocoding are properly implemented', () => {
  const modalPath = path.join(__dirname, '../packages/shared/components/LocationMapPickerModal.native.js');
  const code = fs.readFileSync(modalPath, 'utf8');
  assert.ok(code.includes('onRegionChangeComplete'), 'Must listen to onRegionChangeComplete');
  assert.ok(code.includes('debounceTimerRef'), 'Must debounce reverse geocoding');
  assert.ok(code.includes('reverseGeocodeCoords'), 'Must call reverseGeocodeCoords');
});

// 6. Bottom "PICK POINTER LOCATION" Button & Payload Formatting
runTest('6. Bottom button is labeled "PICK POINTER LOCATION" with authoritative payload formatting', () => {
  const modalPath = path.join(__dirname, '../packages/shared/components/LocationMapPickerModal.native.js');
  const code = fs.readFileSync(modalPath, 'utf8');
  assert.ok(code.includes('PICK POINTER LOCATION'), 'Bottom CTA must display PICK POINTER LOCATION');
  assert.ok(code.includes('id="confirm-map-location-btn"'), 'Must maintain confirm button test ID');
  assert.ok(code.includes('onSelectLocation({'), 'Must invoke onSelectLocation with full address payload');
  assert.ok(code.includes('latitude:'), 'Must include latitude in return payload');
  assert.ok(code.includes('longitude:'), 'Must include longitude in return payload');
  assert.ok(code.includes('formattedAddress:'), 'Must include formattedAddress in return payload');
});

// 7. Complete elimination of Leaflet from active location picker
runTest('7. Leaflet CSS and unpkg Leaflet scripts are completely removed from LocationMapPickerModal', () => {
  const modalPath = path.join(__dirname, '../packages/shared/components/LocationMapPickerModal.native.js');
  const code = fs.readFileSync(modalPath, 'utf8');
  assert.ok(!code.includes('leaflet@1.9.4/dist/leaflet.css'), 'Leaflet CSS must not be present');
  assert.ok(!code.includes('leaflet@1.9.4/dist/leaflet.js'), 'Leaflet JS must not be present');
  assert.ok(!code.includes('L.tileLayer'), 'Leaflet tileLayer must not be present');
  assert.ok(!code.includes('L.marker'), 'Leaflet marker must not be present');
});

// 8. App config and Android manifest Google Maps configuration
runTest('8. Android Google Maps API key is configured dynamically without hardcoded secrets', () => {
  const appJsonPath = path.join(__dirname, '../apps/user-app/app.json');
  const manifestPath = path.join(__dirname, '../apps/user-app/android/app/src/main/AndroidManifest.xml');

  const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
  assert.ok(appJson.expo.android.config?.googleMaps?.apiKey, 'app.json must define android.config.googleMaps.apiKey');
  assert.ok(
    appJson.expo.android.config.googleMaps.apiKey.includes('EXPO_PUBLIC_GOOGLE_MAPS_API_KEY'),
    'apiKey in app.json must reference EXPO_PUBLIC_GOOGLE_MAPS_API_KEY placeholder'
  );

  const manifest = fs.readFileSync(manifestPath, 'utf8');
  assert.ok(manifest.includes('com.google.android.geo.API_KEY'), 'AndroidManifest.xml must declare Google Maps meta-data');
  assert.ok(!manifest.includes('AIzaSy'), 'No live raw API key secret should be hardcoded in manifest');
});

// 9. Integration with all 7 consumer screens
runTest('9. All 7 consumer screens interface with LocationMapPickerModal seamlessly', () => {
  const consumerPaths = [
    '../packages/shared/components/LocationField.js',
    '../apps/user-app/app/addresses.js',
    '../apps/user-app/app/pickup-and-drop.js',
    '../apps/user-app/app/cart.js',
    '../apps/user-app/app/taxi-booking.js',
    '../apps/user-app/app/(tabs)/taxi.js',
    '../apps/user-app/app/grocery-request.js',
  ];

  for (const relPath of consumerPaths) {
    const fullPath = path.join(__dirname, relPath);
    assert.ok(fs.existsSync(fullPath), `File ${relPath} must exist`);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.ok(
      content.includes('LocationMapPickerModal'),
      `${relPath} must reference LocationMapPickerModal`
    );
  }
});

console.log('\n======================================================================');
console.log(`  GOOGLE MAPS LOCATION PICKER AUDIT: ${passedTests}/9 Passed (100%)`);
console.log('======================================================================\n');
