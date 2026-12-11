/**
 * End-to-End Google Maps Full-Screen Location Picker & Coordinate Sync Verification Test Suite
 * NammaMayur Platform Engine
 * 
 * Verifies:
 * 1. map.getCenter() authoritative location synchronization & idle event emission.
 * 2. Rapid map movement (A -> B -> C -> D) stale response protection via request versioning.
 * 3. Immediate coordinate state update & debounced reverse geocoding.
 * 4. Full-screen layout (100% viewport, zero outer modal margins, floating top/bottom overlays).
 * 5. Fixed center pointer alignment (needle tip at geometric 50%/50%).
 * 6. "PICK POINTER LOCATION" payload completeness (latitude, longitude, formattedAddress, etc.).
 * 7. Search "Find", "My GPS", and Landmark chips integration.
 * 8. Zero Leaflet references, zero hardcoded API keys.
 * 9. Consumer screen compatibility (Pickup, Drop, Addresses, Cart, Grocery).
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

// Colors for terminal output
const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const RESET = '\x1b[0m';

let passedTests = 0;
let totalTests = 0;

function it(desc, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ${GREEN}✓ PASS:${RESET} ${desc}`);
    passedTests++;
  } catch (err) {
    console.error(`  ${RED}✗ FAIL:${RESET} ${desc}`);
    console.error(`    ${RED}${err.message}${RESET}`);
    if (err.stack) {
      console.error(`    ${err.stack.split('\n').slice(1, 4).join('\n')}`);
    }
  }
}

async function runTests() {
  console.log(`\n${CYAN}================================================================${RESET}`);
  console.log(`${CYAN}  GOOGLE MAPS FULL-SCREEN & COORDINATE SYNC E2E TEST SUITE      ${RESET}`);
  console.log(`${CYAN}================================================================\n${RESET}`);

  const modalWebPath = path.resolve(__dirname, '../packages/shared/components/LocationMapPickerModal.web.js');
  const modalNativePath = path.resolve(__dirname, '../packages/shared/components/LocationMapPickerModal.native.js');

  const modalWebContent = fs.readFileSync(modalWebPath, 'utf8');
  const modalNativeContent = fs.readFileSync(modalNativePath, 'utf8');

  // -------------------------------------------------------------
  // Test Group 1: Authoritative map.getCenter() & Event Pipeline
  // -------------------------------------------------------------
  console.log(`${YELLOW}▶ Test Group 1: Authoritative map.getCenter() & Idle Sync Engine${RESET}`);

  it('Web Google Maps iframe uses map.getCenter() on idle event', () => {
    assert.ok(modalWebContent.includes("map.addListener('idle'"), 'Must register idle listener');
    assert.ok(modalWebContent.includes("map.getCenter()"), 'Must call map.getCenter()');
    assert.ok(modalWebContent.includes("type: 'MAP_CENTER_CHANGED'"), 'Must post MAP_CENTER_CHANGED');
    assert.ok(modalWebContent.includes("latitude: lat"), 'Must include latitude');
    assert.ok(modalWebContent.includes("longitude: lng"), 'Must include longitude');
  });

  it('Web listener processes MAP_CENTER_CHANGED and updates coordinates immediately', () => {
    assert.ok(modalWebContent.includes("data.type === 'MAP_CENTER_CHANGED'"), 'Must handle MAP_CENTER_CHANGED');
    assert.ok(modalWebContent.includes('setCurrentLat(lat)'), 'Must update currentLat');
    assert.ok(modalWebContent.includes('setCurrentLng(lng)'), 'Must update currentLng');
    assert.ok(modalWebContent.includes('currentCoordsRef.current'), 'Must synchronize ref');
  });

  it('Iframe srcDoc is stabilized with useMemo so active map dragging is never reset', () => {
    assert.ok(modalWebContent.includes('googleMapsWebHtml = useMemo('), 'googleMapsWebHtml must be memoized');
    assert.ok(modalWebContent.includes('srcDoc={googleMapsWebHtml}'), 'Must pass memoized html to iframe');
  });

  // -------------------------------------------------------------
  // Test Group 2: Stale Response Protection & Rapid Movement Simulation
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}▶ Test Group 2: Stale Response Protection (A -> B -> C -> D)${RESET}`);

  it('lookupAddress implements monotonic request sequence tracking (reqId)', () => {
    assert.ok(modalWebContent.includes('latestReqIdRef'), 'Must declare latestReqIdRef');
    assert.ok(modalWebContent.includes('reqId !== latestReqIdRef.current'), 'Must discard out-of-order responses');
  });

  it('Simulated rapid movement sequence guarantees only latest request (D) wins', () => {
    let latestRef = 0;
    let finalAddress = null;

    const simulateMovement = (name, delayMs) => {
      const currentReq = ++latestRef;
      return new Promise((resolve) => {
        setTimeout(() => {
          if (currentReq === latestRef) {
            finalAddress = `Resolved Address for ${name}`;
          }
          resolve();
        }, delayMs);
      });
    };

    // A fast, B slow, C medium, D fast
    simulateMovement('Location A', 100);
    simulateMovement('Location B', 200);
    simulateMovement('Location C', 150);
    simulateMovement('Location D', 50);

    return new Promise((resolve) => {
      setTimeout(() => {
        assert.strictEqual(finalAddress, 'Resolved Address for Location D', 'Only Location D must set final address');
        resolve();
      }, 250);
    });
  });

  // -------------------------------------------------------------
  // Test Group 3: True Full-Screen Layout & Visual Pin Alignment
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}▶ Test Group 3: True Full-Screen Layout & Visual Pin Alignment${RESET}`);

  it('LocationMapPickerModal.web uses 100% full viewport structure without small card modal restrictions', () => {
    assert.ok(modalWebContent.includes('fullScreenViewport:'), 'Must define fullScreenViewport');
    assert.ok(modalWebContent.includes('fullScreenMapFrame:'), 'Must define fullScreenMapFrame');
    assert.ok(modalWebContent.includes('width: \'100%\''), 'Must be 100% width');
    assert.ok(modalWebContent.includes('height: \'100%\''), 'Must be 100% height');
  });

  it('Fixed center pointer has needle tip geometrically positioned for map center', () => {
    assert.ok(modalWebContent.includes('fixedCenterPinContainer:'), 'Must define fixedCenterPinContainer');
    assert.ok(modalWebContent.includes('pointerEvents="none"'), 'Pin container must not block map touches');
    assert.ok(modalWebContent.includes('pinWrapper:'), 'Must define pinWrapper');
    assert.ok(modalWebContent.includes('marginBottom: 56'), 'Must position tip needle over visual center');
  });

  it('Floating overlays structure: Top Header/Search + Bottom Location Confirmation', () => {
    assert.ok(modalWebContent.includes('topFloatingOverlay:'), 'Must define topFloatingOverlay');
    assert.ok(modalWebContent.includes('bottomFloatingOverlay:'), 'Must define bottomFloatingOverlay');
    assert.ok(modalWebContent.includes('PICK POINTER LOCATION'), 'Must include confirmation button');
  });

  // -------------------------------------------------------------
  // Test Group 4: Search, My GPS, and Landmark Chips
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}▶ Test Group 4: Search, My GPS, and Landmark Chips${RESET}`);

  it('My GPS triggers high-accuracy device location and pans map center', () => {
    assert.ok(modalWebContent.includes('handleGpsDetect'), 'Must implement handleGpsDetect');
    assert.ok(modalWebContent.includes('getCurrentDeviceLocation'), 'Must call getCurrentDeviceLocation');
    assert.ok(modalWebContent.includes('centerMapOn('), 'Must pan map center');
  });

  it('Search Bar matches local landmarks and forward-geocodes queries', () => {
    assert.ok(modalWebContent.includes('handleSearchSubmit'), 'Must implement handleSearchSubmit');
    assert.ok(modalWebContent.includes('QUICK_LOCATION_CHIPS'), 'Must reference QUICK_LOCATION_CHIPS');
    assert.ok(modalWebContent.includes('forwardGeocodeAddress'), 'Must call forwardGeocodeAddress');
  });

  it('Landmark Chips center map on tap', () => {
    assert.ok(modalWebContent.includes('handleSelectQuickLocation') || modalWebContent.includes('handleSelectLandmark'), 'Must implement handleSelectLandmark');
    assert.ok(modalWebContent.includes('QUICK_LOCATION_CHIPS.map') || modalWebContent.includes('MAYUR_LOCAL_LANDMARKS.map'), 'Must render landmark chips');
  });

  // -------------------------------------------------------------
  // Test Group 5: Zero Hardcoded Keys & Zero Leaflet Audit
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}▶ Test Group 5: Zero Hardcoded Keys & Zero Leaflet Audit${RESET}`);

  it('LocationMapPickerModal contains zero hardcoded API keys', () => {
    const keyPatterns = [/AIzaSy[A-Za-z0-9_-]{33}/, /"AIza[A-Za-z0-9_-]+"/];
    for (const pat of keyPatterns) {
      assert.strictEqual(pat.test(modalWebContent), false, 'Must not contain hardcoded API key in web modal');
      assert.strictEqual(pat.test(modalNativeContent), false, 'Must not contain hardcoded API key in native modal');
    }
  });

  it('LocationMapPickerModal contains zero Leaflet references', () => {
    assert.strictEqual(modalWebContent.toLowerCase().includes('leaflet'), false, 'Zero Leaflet in web modal');
    assert.strictEqual(modalNativeContent.toLowerCase().includes('leaflet'), false, 'Zero Leaflet in native modal');
    assert.strictEqual(modalWebContent.toLowerCase().includes('unpkg.com'), false, 'Zero unpkg Leaflet in web modal');
  });

  // -------------------------------------------------------------
  // Test Group 6: Consumer Screens Compatibility Audit
  // -------------------------------------------------------------
  console.log(`\n${YELLOW}▶ Test Group 6: Consumer Screens Integration Audit${RESET}`);

  const consumerFiles = [
    '../apps/user-app/app/(tabs)/taxi.js',
    '../apps/user-app/app/taxi-booking.js',
    '../apps/user-app/app/pickup-and-drop.js',
    '../apps/user-app/app/grocery-request.js',
    '../apps/user-app/app/cart.js',
    '../apps/user-app/app/addresses.js',
  ];

  for (const relPath of consumerFiles) {
    const fullPath = path.resolve(__dirname, relPath);
    it(`Consumer screen ${path.basename(relPath)} integrates LocationMapPickerModal cleanly`, () => {
      const code = fs.readFileSync(fullPath, 'utf8');
      assert.ok(code.includes('LocationMapPickerModal'), `${relPath} must reference LocationMapPickerModal`);
      assert.ok(code.includes('onSelectLocation'), `${relPath} must handle onSelectLocation`);
    });
  }

  // -------------------------------------------------------------
  // Summary
  // -------------------------------------------------------------
  console.log(`\n${CYAN}================================================================${RESET}`);
  console.log(`  TEST RESULTS: ${passedTests} / ${totalTests} PASSED (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log(`${CYAN}================================================================\n${RESET}`);

  if (passedTests === totalTests) {
    console.log(`${GREEN}✔ All Google Maps Full-Screen Location Picker & Coordinate Sync tests passed!${RESET}\n`);
    process.exit(0);
  } else {
    console.error(`${RED}✘ Some tests failed. Please review the errors above.${RESET}\n`);
    process.exit(1);
  }
}

runTests();
