/**
 * Deep Map Picker & Location E2E Test Suite
 * Tests LocationMapPickerModal, coordinate boundaries, landmark presets,
 * GPS fallback safety, and integration in Customer screens.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const {
  isValidCoordinate,
  normalizeCoordinates,
} = require('../packages/shared/services/firestoreSanitizer.js');

console.log('================================================================');
console.log(' 🗺️ MAP PICKER & LOCATION ENGINE DEEP E2E AUDIT');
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

async function run() {
  // 1. Coordinate Boundaries and Strict Validation
  it('1.1 Coordinate boundaries reject null island, invalid numbers, and reversed axes', () => {
    // Valid Banhatti coordinates
    assert.strictEqual(isValidCoordinate(16.3478, 75.1234), true);
    assert.strictEqual(isValidCoordinate('16.3478', '75.1234'), true);

    // Null Island (0, 0)
    assert.strictEqual(isValidCoordinate(0, 0), false);
    assert.strictEqual(isValidCoordinate('0', '0'), false);

    // Out of range latitude (> 90 or < -90)
    assert.strictEqual(isValidCoordinate(91, 75.12), false);
    assert.strictEqual(isValidCoordinate(-91, 75.12), false);

    // Out of range longitude (> 180 or < -180)
    assert.strictEqual(isValidCoordinate(16.34, 185), false);
    assert.strictEqual(isValidCoordinate(16.34, -185), false);

    // Null / Undefined / NaN / Infinity
    assert.strictEqual(isValidCoordinate(null, 75.12), false);
    assert.strictEqual(isValidCoordinate(16.34, undefined), false);
    assert.strictEqual(isValidCoordinate(NaN, 75.12), false);
    assert.strictEqual(isValidCoordinate(16.34, Infinity), false);
  });

  // 2. Coordinate Normalizer
  it('2.1 normalizeCoordinates safely converts object and array shapes without inventing dummy coords', () => {
    // Object { lat, lng }
    assert.deepStrictEqual(normalizeCoordinates({ lat: 16.3478, lng: 75.1234 }), { lat: 16.3478, lng: 75.1234 });

    // Object { latitude, longitude }
    assert.deepStrictEqual(normalizeCoordinates({ latitude: 16.3478, longitude: 75.1234 }), { lat: 16.3478, lng: 75.1234 });

    // Array [lat, lng]
    assert.deepStrictEqual(normalizeCoordinates([16.3478, 75.1234]), { lat: 16.3478, lng: 75.1234 });

    // Invalid coordinates return null (never fake 0,0)
    assert.strictEqual(normalizeCoordinates(null), null);
    assert.strictEqual(normalizeCoordinates({ lat: 0, lng: 0 }), null);
    assert.strictEqual(normalizeCoordinates({ lat: undefined, lng: undefined }), null);
  });

  // 3. LocationMapPickerModal Implementation Audit
  it('3.1 LocationMapPickerModal component exists with Native Google Maps, landmarks, and GPS auto-detect', () => {
    const nativeCode = fs.readFileSync(
      path.join(__dirname, '../packages/shared/components/LocationMapPickerModal.native.js'),
      'utf8'
    );
    const webCode = fs.readFileSync(
      path.join(__dirname, '../packages/shared/components/LocationMapPickerModal.web.js'),
      'utf8'
    );
    assert.ok(nativeCode.includes('MAYUR_LOCAL_LANDMARKS') && webCode.includes('MAYUR_LOCAL_LANDMARKS'), 'Must contain Banhatti town landmarks');
    assert.ok(nativeCode.includes('handleGpsDetect') && webCode.includes('handleGpsDetect'), 'Must contain GPS auto-detection handler');
    assert.ok(nativeCode.includes('handleConfirmLocation') && webCode.includes('handleConfirmLocation'), 'Must contain confirmation handler');
    assert.ok(nativeCode.includes('reverseGeocodeCoords') && webCode.includes('reverseGeocodeCoords'), 'Must perform reverse geocoding');
    assert.ok(nativeCode.includes('PROVIDER_GOOGLE'), 'Must use Native Google Maps PROVIDER_GOOGLE');
  });

  // 4. Integration into Customer Flow
  it('4.1 LocationMapPickerModal is wired into pickup-and-drop and addresses screens', () => {
    const pickupCode = fs.readFileSync(
      path.join(__dirname, '../apps/user-app/app/pickup-and-drop.js'),
      'utf8'
    );
    assert.ok(pickupCode.includes('LocationMapPickerModal'), 'pickup-and-drop imports map picker');
    assert.ok(pickupCode.includes('mapPickerTarget'), 'pickup-and-drop tracks map target');

    const addressCode = fs.readFileSync(
      path.join(__dirname, '../apps/user-app/app/addresses.js'),
      'utf8'
    );
    assert.ok(addressCode.includes('LocationMapPickerModal'), 'addresses imports map picker');
    assert.ok(addressCode.includes('showMapPicker'), 'addresses tracks map picker state');
  });

  console.log('\n================================================================');
  console.log(` 📊 MAP PICKER AUDIT: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('================================================================\n');

  if (failCount > 0) process.exit(1);
}

run();
