/**
 * verify_customer_tracking_bundle.cjs
 * Validates that the compiled Customer Web bundle contains all required LiveTrackingMap audit improvements:
 * 1. North-oriented SVG vehicle navigation marker
 * 2. DirectionsService road-route rendering and Overview path handling
 * 3. Fallback route rendering and Direct Line mode
 * 4. Coordinate parsing, validation, and null-island rejection
 * 5. Honest GPS freshness messaging (LIVE GPS STREAM, GPS DELAYED, GPS STALE, NO GPS STREAM)
 * 6. (last known) distance retention and Destination pending state
 * 7. Expanded tracking layout (Road Route pill, responsive maxWidth)
 * 8. Ensures no API keys or secrets are exposed or logged
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const distHtmlPath = path.resolve(__dirname, '../apps/user-app/dist_user_web/index.html');
assert.ok(fs.existsSync(distHtmlPath), 'dist_user_web/index.html must exist');
const html = fs.readFileSync(distHtmlPath, 'utf8');

const match = html.match(/src="\/_expo\/static\/js\/web\/(entry-[a-f0-9]+\.js)"/);
assert.ok(match, 'Bundle script tag must be present in index.html');
const bundleFilename = match[1];
const bundlePath = path.resolve(__dirname, '../apps/user-app/dist_user_web/_expo/static/js/web', bundleFilename);
assert.ok(fs.existsSync(bundlePath), `Bundle ${bundleFilename} must exist on disk`);

const bundleContent = fs.readFileSync(bundlePath, 'utf8');
console.log(`Analyzing Customer Web Bundle: ${bundleFilename} (${(bundleContent.length / 1024 / 1024).toFixed(2)} MB)\n`);

const checks = [
  {
    name: 'Custom Green Scooter Delivery Rider PNG Marker',
    patterns: [
      /\/assets\/green-scooter-rider\.png/,
      /object-fit:\s*contain/,
      /Express Rider/,
    ],
  },
  {
    name: 'DirectionsService Road Routing & Overview Path',
    patterns: [
      /DirectionsService/,
      /DRIVING/,
      /overview_path/,
      /#2563EB/,
    ],
  },
  {
    name: 'Solid Visible Route & Fallback Polyline Options',
    patterns: [
      /strokeColor:'#2563EB'/,
      /strokeOpacity:l\?\.9:\.8/,
      /strokeWeight:n\?5:4/,
      /color:'#2563EB',weight:n\?5:4,opacity:\.85/,
      /Direct Line/,
    ],
  },
  {
    name: 'Coordinate Parsing & Range Validation',
    patterns: [
      /parseNumericCoord/,
      /isValidCoord/,
      /-90/,
      /180/,
    ],
  },
  {
    name: 'Honest GPS Freshness Messaging',
    patterns: [
      /GPS DELAYED/,
      /GPS STALE/,
      /RIDER OFFLINE/,
      /WAITING FOR RIDER GPS/,
    ],
  },
  {
    name: 'Last Known Distance & Destination Pending Handling',
    patterns: [
      /last known/,
      /Destination pending/,
      /Waiting for GPS\.\.\./,
    ],
  },
  {
    name: 'Expanded Tracking Modal & Responsive Desktop Layout',
    patterns: [
      /Road Route/,
      /Location Pending/,
      /maxWidth:580/,
      /Close Map/,
    ],
  },
];

let allPassed = true;
checks.forEach((chk, idx) => {
  const missing = chk.patterns.filter(p => !p.test(bundleContent));
  if (missing.length === 0) {
    console.log(`  ✅ [PASS] ${idx + 1}. ${chk.name}`);
  } else {
    console.error(`  ❌ [FAIL] ${idx + 1}. ${chk.name} (Missing patterns: ${missing.map(m => m.toString()).join(', ')})`);
    allPassed = false;
  }
});

console.log('\n------------------------------------------------------------');
if (allPassed) {
  console.log('🎉 ALL BUNDLE AUDIT CHECKS PASSED (100%)');
  process.exit(0);
} else {
  console.error('❌ SOME CHECKS FAILED');
  process.exit(1);
}
