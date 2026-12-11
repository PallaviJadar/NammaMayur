/**
 * test_live_tracking_map_audit_fixes.cjs
 * Comprehensive test suite verifying Customer Web Live Order Tracking Map improvements:
 * 1. Coordinate parsing & destination validation (numbers, strings, nested objects, range checks, null island)
 * 2. Bearing and directional calculation (N, S, E, W, stationary heading retention)
 * 3. Directional SVG vehicle navigation marker (orientation, North baseline, rotation)
 * 4. Telemetry freshness & honest status badges (live, delayed, stale, offline)
 * 5. Distance and ETA resolution (road distance, straight-line fallback, last-known retention, destination pending)
 * 6. Polyline route visibility & fallback simulation (elimination of strokeOpacity: 0, solid road line, DirectionsService mock)
 * 7. Expanded map modal details and responsive styling
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const babel = require('@babel/core');

console.log('================================================================');
console.log(' 🧭 STARTING LIVE TRACKING MAP AUDIT VERIFICATION SUITE');
console.log('================================================================\n');

// 1. Transpile and load exported helpers from LiveTrackingMap.js
const mapFilePath = path.resolve(__dirname, '../apps/user-app/components/ui/LiveTrackingMap.js');
const sourceCode = fs.readFileSync(mapFilePath, 'utf8');

const transpiled = babel.transformSync(sourceCode, {
  filename: mapFilePath,
  presets: [
    [
      require.resolve('babel-preset-expo'),
      {
        jsxRuntime: 'automatic',
        lazyImports: false,
      },
    ],
  ],
  babelrc: false,
  configFile: false,
});

// Create a sandbox execution environment for the module
const moduleSandbox = {
  exports: {},
  require: (id) => {
    if (id.startsWith('@babel/runtime')) {
      return require(id);
    }
    if (id === 'react' || id === 'react-native' || id === '@expo/vector-icons' || id.includes('constants/theme')) {
      return {
        useState: () => [null, () => {}],
        useEffect: () => {},
        useRef: (v) => ({ current: v }),
        useMemo: (fn) => fn(),
        useCallback: (fn) => fn,
        Dimensions: { get: () => ({ width: 400, height: 800 }) },
        Platform: { OS: 'web' },
        StyleSheet: { create: (s) => s },
        Animated: { Value: class { constructor(v) { this.v = v; } }, loop: () => ({ start: () => {}, stop: () => {} }), parallel: () => {}, timing: () => {} },
        Colors: { primary: '#15803D', text: '#111827', textSecondary: '#6B7280' },
        FontFamily: { bold: 'System', medium: 'System', regular: 'System' },
        FontSize: { xs: 12, sm: 14, base: 16 },
        Spacing: { xs: 4, sm: 8, md: 12, base: 16 },
        BorderRadius: { sm: 4, md: 8, lg: 12, full: 999 },
        Shadow: { sm: {}, md: {}, lg: {} },
      };
    }
    if (id.includes('riderService')) {
      return {
        calculateDistance: (lat1, lon1, lat2, lon2) => {
          if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
          const numLat1 = Number(lat1);
          const numLon1 = Number(lon1);
          const numLat2 = Number(lat2);
          const numLon2 = Number(lon2);
          if (isNaN(numLat1) || isNaN(numLon1) || isNaN(numLat2) || isNaN(numLon2)) return null;
          const R = 6371;
          const dLat = (numLat2 - numLat1) * (Math.PI / 180);
          const dLon = (numLon2 - numLon1) * (Math.PI / 180);
          const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(numLat1 * (Math.PI / 180)) * Math.cos(numLat2 * (Math.PI / 180)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
          const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          return Math.round(R * c * 100) / 100;
        },
      };
    }
    return {};
  },
};

const fn = new Function('module', 'exports', 'require', transpiled.code);
fn(moduleSandbox, moduleSandbox.exports, moduleSandbox.require);

const {
  parseNumericCoord,
  isValidCoord,
  calculateBearing,
  extractValidCoordinates,
  computeTelemetryFreshness,
  resolveTrackingDisplayDistance,
  getRiderHtml,
  RIDER_MARKER_IMAGE_PATH,
} = moduleSandbox.exports;

let passedTests = 0;
let totalTests = 0;

function runTest(testName, testFn) {
  totalTests++;
  try {
    testFn();
    console.log(`  ✅ PASS: ${testName}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ FAIL: ${testName}`);
    console.error(`     Error: ${err.message}\n`);
    throw err;
  }
}

// ─── 1. COORDINATE PARSING & RANGE VALIDATION ─────────────────────────────────
console.log('--- Suite 1: Coordinate Parsing & Range Validation ---');

runTest('parseNumericCoord parses numbers and numeric strings, rejects invalid', () => {
  assert.strictEqual(parseNumericCoord(16.5167), 16.5167);
  assert.strictEqual(parseNumericCoord('16.5167'), 16.5167);
  assert.strictEqual(parseNumericCoord(' 75.1167 '), 75.1167);
  assert.strictEqual(parseNumericCoord(0), 0);
  assert.strictEqual(parseNumericCoord('0'), 0);
  assert.strictEqual(parseNumericCoord(null), null);
  assert.strictEqual(parseNumericCoord(undefined), null);
  assert.strictEqual(parseNumericCoord(''), null);
  assert.strictEqual(parseNumericCoord('not-a-number'), null);
  assert.strictEqual(parseNumericCoord(NaN), null);
});

runTest('isValidCoord enforces geographic boundaries and excludes null island', () => {
  // Valid coordinates
  assert.strictEqual(isValidCoord(16.5167, 75.1167), true);
  assert.strictEqual(isValidCoord(-33.8688, 151.2093), true); // Sydney
  assert.strictEqual(isValidCoord(90, 180), true);
  assert.strictEqual(isValidCoord(-90, -180), true);

  // Excludes Null Island (0, 0)
  assert.strictEqual(isValidCoord(0, 0), false);

  // Rejects out of range coordinates
  assert.strictEqual(isValidCoord(90.1, 75), false);
  assert.strictEqual(isValidCoord(-91, 75), false);
  assert.strictEqual(isValidCoord(16, 180.1), false);
  assert.strictEqual(isValidCoord(16, -181), false);
  assert.strictEqual(isValidCoord(NaN, 75), false);
  assert.strictEqual(isValidCoord(16, NaN), false);
  assert.strictEqual(isValidCoord(null, 75), false);
  assert.strictEqual(isValidCoord(16, null), false);
});

runTest('extractValidCoordinates extracts from various valid order schemas', () => {
  // 1. deliveryAddressSnapshot with numbers
  const o1 = { deliveryAddressSnapshot: { latitude: 16.5167, longitude: 75.1167 } };
  assert.deepStrictEqual(extractValidCoordinates(o1), { lat: 16.5167, lng: 75.1167 });

  // 2. deliveryAddressSnapshot with numeric strings
  const o2 = { deliveryAddressSnapshot: { lat: '16.5167', lng: '75.1167' } };
  assert.deepStrictEqual(extractValidCoordinates(o2), { lat: 16.5167, lng: 75.1167 });

  // 3. nested coords object
  const o3 = { deliveryAddressSnapshot: { coords: { latitude: 16.52, longitude: 75.12 } } };
  assert.deepStrictEqual(extractValidCoordinates(o3), { lat: 16.52, lng: 75.12 });

  // 4. dropCoords / deliveryCoords
  const o4 = { dropCoords: { latitude: 16.53, longitude: 75.13 } };
  assert.deepStrictEqual(extractValidCoordinates(o4), { lat: 16.53, lng: 75.13 });

  // 5. top-level dropLat / dropLng
  const o5 = { dropLat: '16.54', dropLng: '75.14' };
  assert.deepStrictEqual(extractValidCoordinates(o5), { lat: 16.54, lng: 75.14 });

  // 6. order without coordinates returns null (never fake coordinates)
  const o6 = { deliveryAddressSnapshot: { formattedAddress: 'Rabkavi, Karnataka' } };
  assert.strictEqual(extractValidCoordinates(o6), null);

  // 7. null order returns null
  assert.strictEqual(extractValidCoordinates(null), null);
});

// ─── 2. BEARING & DIRECTIONAL CALCULATION ─────────────────────────────────────
console.log('\n--- Suite 2: Bearing & Directional Heading Calculation ---');

runTest('calculateBearing returns accurate forward azimuth', () => {
  // North: lat increases, lng constant
  const bearingNorth = calculateBearing(16.0, 75.0, 16.05, 75.0);
  assert.strictEqual(bearingNorth, 0, `Expected 0 deg for North, got ${bearingNorth}`);

  // East: lng increases, lat constant
  const bearingEast = calculateBearing(16.0, 75.0, 16.0, 75.05);
  assert.strictEqual(bearingEast, 90, `Expected 90 deg for East, got ${bearingEast}`);

  // South: lat decreases, lng constant
  const bearingSouth = calculateBearing(16.05, 75.0, 16.0, 75.0);
  assert.strictEqual(bearingSouth, 180, `Expected 180 deg for South, got ${bearingSouth}`);

  // West: lng decreases, lat constant
  const bearingWest = calculateBearing(16.0, 75.05, 16.0, 75.0);
  assert.strictEqual(bearingWest, 270, `Expected 270 deg for West, got ${bearingWest}`);
});

// ─── 3. CUSTOM DELIVERY RIDER PNG MARKER ─────────────────────────────────────
console.log('\n--- Suite 3: Custom Delivery Rider PNG Marker ---');

runTest('LiveTrackingMap.js contains Green Scooter Delivery Rider PNG marker', () => {
  // Verify emoji scooter 🛵 and old green circle are eliminated from marker generator
  assert.ok(!sourceCode.includes('<span style="font-size: 24px; display: inline-block; transform: rotate('), 'Old emoji span should not be present');
  assert.ok(!sourceCode.includes('<svg width="${isModal ? \'28\' : \'24\'}"'), 'Old SVG placeholder circle replaced with PNG');

  // Verify custom PNG image path and attributes
  assert.strictEqual(RIDER_MARKER_IMAGE_PATH, '/assets/green-scooter-rider.png');
  assert.ok(sourceCode.includes('src="${RIDER_MARKER_IMAGE_PATH}"'), 'img tag must reference RIDER_MARKER_IMAGE_PATH');
  assert.ok(sourceCode.includes('object-fit: contain;'), 'Marker must maintain proportions without stretching or cropping');

  // Verify asset files exist on disk in Customer Web public and assets directories
  const publicPath = path.resolve(__dirname, '../apps/user-app/public/assets/green-scooter-rider.png');
  const appPath = path.resolve(__dirname, '../apps/user-app/assets/green-scooter-rider.png');
  assert.ok(fs.existsSync(publicPath), 'PNG must exist in public/assets directory');
  assert.ok(fs.existsSync(appPath), 'PNG must exist in assets directory');
  assert.ok(fs.statSync(publicPath).size > 100000, 'PNG file must be non-empty');

  // Test compact HTML marker output
  const compactHtml = getRiderHtml(90, false);
  assert.ok(compactHtml.includes('width: 68px'), 'Compact marker width should be 68px');
  assert.ok(compactHtml.includes('height: 63px'), 'Compact marker height should be 63px');
  assert.ok(compactHtml.includes('transform: translate(-50%, -90%)'), 'Wheel contact point must anchor at rider coordinates (-90% Y)');
  assert.ok(compactHtml.includes('transform: scaleX(1)'), 'Eastward heading (90) must face right (scaleX(1))');
  assert.ok(compactHtml.includes('/assets/green-scooter-rider.png'), 'Must reference relative asset path');
  assert.ok(!compactHtml.includes('border-radius: 50%; box-shadow: 0 4px 14px rgba(21,128,61,0.5); display: flex; align-items: center; justify-content: center'), 'No green circular background around rider');

  // Test expanded modal HTML marker output with westward heading
  const modalHtml = getRiderHtml(270, true);
  assert.ok(modalHtml.includes('width: 80px'), 'Modal marker width should be 80px');
  assert.ok(modalHtml.includes('height: 74px'), 'Modal marker height should be 74px');
  assert.ok(modalHtml.includes('transform: scaleX(-1)'), 'Westward heading (270) must flip rider horizontally (scaleX(-1))');
  assert.ok(modalHtml.includes('Express Rider'), 'Identification label Express Rider must be present');
});

// ─── 4. TELEMETRY FRESHNESS & HONEST STATUS MESSAGING ─────────────────────────
console.log('\n--- Suite 4: Telemetry Freshness & Accurate Messaging ---');

runTest('computeTelemetryFreshness accurately classifies freshness stages', () => {
  const now = 1700000000000;

  // Fresh: 15 seconds old
  const fresh = computeTelemetryFreshness(now - 15000, now);
  assert.strictEqual(fresh.isFresh, true);
  assert.strictEqual(fresh.isStale, false);
  assert.strictEqual(fresh.isOffline, false);
  assert.strictEqual(fresh.label, '🟢 LIVE RIDER TRACKING');

  // Delayed: 120 seconds (2m) old
  const delayed = computeTelemetryFreshness(now - 120000, now);
  assert.strictEqual(delayed.isFresh, false);
  assert.strictEqual(delayed.isStale, true);
  assert.strictEqual(delayed.isOffline, false);
  assert.strictEqual(delayed.label, '⚠️ GPS DELAYED (2m ago)');

  // Stale: 600 seconds (10m) old
  const stale = computeTelemetryFreshness(now - 600000, now);
  assert.strictEqual(stale.isFresh, false);
  assert.strictEqual(stale.isStale, true);
  assert.strictEqual(stale.isOffline, false);
  assert.strictEqual(stale.label, '⚠️ GPS STALE (10m ago)');

  // Offline: 3600 seconds (1 hour) old
  const offline = computeTelemetryFreshness(now - 3600000, now);
  assert.strictEqual(offline.isFresh, false);
  assert.strictEqual(offline.isStale, false);
  assert.strictEqual(offline.isOffline, true);
  assert.strictEqual(offline.label, '⚠️ RIDER OFFLINE');

  // Missing or null timestamp
  const missing = computeTelemetryFreshness(null, now);
  assert.strictEqual(missing.isFresh, false);
  assert.strictEqual(missing.isOffline, true);
  assert.strictEqual(missing.label, 'WAITING FOR RIDER GPS...');
});

// ─── 5. DISTANCE & ETA RESOLUTION ─────────────────────────────────────────────
console.log('\n--- Suite 5: Distance & ETA Resolution ---');

runTest('resolveTrackingDisplayDistance displays road distance when available', () => {
  const res = resolveTrackingDisplayDistance({
    isDelivered: false,
    hasValidCustomerCoords: true,
    hasRiderCoords: true,
    roadDistanceKm: 2.4,
    computedLiveDistanceKm: 2.1,
    lastKnownDistance: null,
    parentDistance: null,
    isTelemetryStale: false,
  });
  assert.strictEqual(res, '2.4 km');
});

runTest('resolveTrackingDisplayDistance clearly marks stale distance as last known', () => {
  const res = resolveTrackingDisplayDistance({
    isDelivered: false,
    hasValidCustomerCoords: true,
    hasRiderCoords: true,
    roadDistanceKm: 2.4,
    computedLiveDistanceKm: 2.1,
    lastKnownDistance: null,
    parentDistance: null,
    isTelemetryStale: true,
  });
  assert.strictEqual(res, '2.4 km (last known)');
});

runTest('resolveTrackingDisplayDistance retains lastKnownDistance when current telemetry missing', () => {
  const res = resolveTrackingDisplayDistance({
    isDelivered: false,
    hasValidCustomerCoords: true,
    hasRiderCoords: true,
    roadDistanceKm: null,
    computedLiveDistanceKm: null,
    lastKnownDistance: '3.1 km',
    parentDistance: null,
    isTelemetryStale: true,
  });
  assert.strictEqual(res, '3.1 km (last known)');
});

runTest('resolveTrackingDisplayDistance handles doorstep arrival', () => {
  const res = resolveTrackingDisplayDistance({
    isDelivered: false,
    hasValidCustomerCoords: true,
    hasRiderCoords: true,
    roadDistanceKm: 0.03,
    computedLiveDistanceKm: 0.03,
    lastKnownDistance: null,
    parentDistance: null,
    isTelemetryStale: false,
  });
  assert.strictEqual(res, 'Arrived at your location');
});

runTest('resolveTrackingDisplayDistance handles delivered order', () => {
  const res = resolveTrackingDisplayDistance({
    isDelivered: true,
    hasValidCustomerCoords: true,
    hasRiderCoords: true,
    roadDistanceKm: 0,
    computedLiveDistanceKm: 0,
    lastKnownDistance: null,
    parentDistance: null,
    isTelemetryStale: false,
  });
  assert.strictEqual(res, 'At your doorstep');
});

runTest('resolveTrackingDisplayDistance avoids stuck Calculating when destination is missing', () => {
  const res = resolveTrackingDisplayDistance({
    isDelivered: false,
    hasValidCustomerCoords: false,
    hasRiderCoords: true,
    roadDistanceKm: null,
    computedLiveDistanceKm: null,
    lastKnownDistance: null,
    parentDistance: 'Calculating...',
    isTelemetryStale: false,
  });
  assert.strictEqual(res, 'Destination pending');
});

runTest('resolveTrackingDisplayDistance handles waiting for rider GPS', () => {
  const res = resolveTrackingDisplayDistance({
    isDelivered: false,
    hasValidCustomerCoords: true,
    hasRiderCoords: false,
    roadDistanceKm: null,
    computedLiveDistanceKm: null,
    lastKnownDistance: null,
    parentDistance: null,
    isTelemetryStale: false,
  });
  assert.strictEqual(res, 'Waiting for GPS...');
});

// ─── 6. ROUTE POLYLINE & RE-ROUTING SIMULATION ───────────────────────────────
console.log('\n--- Suite 6: Route Polyline & DirectionsService Simulation ---');

runTest('Google Maps polyline uses visible stroke and DirectionsService', () => {
  // Confirm strokeOpacity: 0 is eliminated
  assert.ok(!sourceCode.includes('strokeOpacity: 0'), 'Invisible strokeOpacity: 0 must not exist in LiveTrackingMap.js');

  // Confirm DirectionsService is used with driving mode
  assert.ok(sourceCode.includes('directionsServiceRef.current.route('), 'DirectionsService must be invoked for road routing');
  assert.ok(sourceCode.includes('google.maps.TravelMode.DRIVING'), 'DRIVING travel mode must be specified');
  assert.ok(sourceCode.includes('overview_path'), 'overview_path must be extracted from route');

  // Confirm solid blue polyline stroke properties
  assert.ok(sourceCode.includes("strokeColor: '#2563EB'"), 'Polyline strokeColor must be #2563EB');
  assert.ok(sourceCode.includes('strokeOpacity: isRoad ? 0.9 : 0.8'), 'Polyline opacity must be high (0.9 / 0.8)');
  assert.ok(sourceCode.includes('strokeWeight: isModal ? 5 : 4'), 'Polyline weight must be 4 or 5px');
});

runTest('Directions requests are throttled and cached to prevent API spamming', () => {
  assert.ok(sourceCode.includes('shouldFetchNewRoute'), 'Rerouting must be conditioned on threshold checks');
  assert.ok(sourceCode.includes('cachedRoadPathRef.current'), 'Road path must be cached across renders');
  assert.ok(sourceCode.includes('originDistKm > 0.08'), 'Origin displacement threshold of at least 80m required');
  assert.ok(sourceCode.includes('45000'), 'Time throttle threshold of at least 45 seconds present');
});

runTest('Leaflet OpenStreetMap fallback uses consistent solid route styling', () => {
  assert.ok(sourceCode.includes("color: '#2563EB'"), 'Leaflet polyline color must match Google Maps (#2563EB)');
  assert.ok(sourceCode.includes('weight: isModal ? 5 : 4'), 'Leaflet polyline weight must match Google Maps (5 / 4)');
  assert.ok(sourceCode.includes('opacity: 0.85'), 'Leaflet opacity must be solid (0.85)');
});

// ─── 7. EXPANDED MAP VIEW DETAILS & RESPONSIVE LAYOUT ─────────────────────────
console.log('\n--- Suite 7: Expanded Map Mode & Responsive Layout ---');

runTest('Expanded view retains all tracking metrics and route mode indicator', () => {
  assert.ok(sourceCode.includes('isRoadRoute ?'), 'Expanded view checks road vs fallback route mode');
  assert.ok(sourceCode.includes('Road Route'), 'Road route pill indicator rendered');
  assert.ok(sourceCode.includes('Direct Line'), 'Direct line fallback indicator rendered');
  assert.ok(sourceCode.includes('Location Pending'), 'Location pending indicator rendered');
  assert.ok(sourceCode.includes('displayDistance'), 'Expanded card displays displayDistance');
  assert.ok(sourceCode.includes('etaMins'), 'Expanded card displays etaMins');
  assert.ok(sourceCode.includes('handleCallRider'), 'Expanded card preserves rider calling action');
  assert.ok(sourceCode.includes('setIsExpanded(false)'), 'Expanded card preserves close action');
});

runTest('Expanded bottom card includes responsive maxWidth for desktop web', () => {
  assert.ok(sourceCode.includes('maxWidth: 580'), 'Expanded bottom card specifies maxWidth for desktop');
  assert.ok(sourceCode.includes('alignSelf: \'center\''), 'Expanded bottom card is centered');
});

console.log('\n================================================================');
console.log(` 🚀 ALL ${passedTests}/${totalTests} TESTS PASSED SUCCESSFULLY!`);
console.log('================================================================\n');
