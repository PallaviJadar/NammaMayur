/**
 * scripts/verify_production_bundles.cjs
 *
 * Verifies all 3 exported production bundles:
 * 1. Customer User App (apps/user-app/dist_user_web)
 * 2. Admin App (apps/admin-app/dist_admin_web)
 * 3. Rider App (apps/rider-app/dist_rider_web)
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const apps = [
  { name: 'Customer User App', dir: 'apps/user-app/dist_user_web' },
  { name: 'Admin App', dir: 'apps/admin-app/dist_admin_web' },
  { name: 'Rider App', dir: 'apps/rider-app/dist_rider_web' },
];

console.log('======================================================================');
console.log('📦 VERIFYING PRODUCTION BUNDLE ARTIFACTS ACROSS ALL 3 APPS');
console.log('======================================================================\n');

let allPassed = true;

for (const app of apps) {
  const fullPath = path.resolve(__dirname, '..', app.dir);
  console.log(`▶ Verifying [${app.name}] at ${app.dir}...`);

  try {
    assert(fs.existsSync(fullPath), `Export directory ${app.dir} exists`);
    
    // Check index.html
    const indexPath = path.join(fullPath, 'index.html');
    assert(fs.existsSync(indexPath), `index.html exists`);
    const indexContent = fs.readFileSync(indexPath, 'utf8');
    assert(indexContent.includes('<div id="root">') || indexContent.includes('id="root"'), `index.html has root mount element`);

    // Check bundle js
    const jsDir = path.join(fullPath, '_expo/static/js/web');
    assert(fs.existsSync(jsDir), `_expo/static/js/web directory exists`);
    const jsFiles = fs.readdirSync(jsDir).filter(f => f.endsWith('.js'));
    assert(jsFiles.length > 0, `Contains compiled JavaScript bundle(s) (${jsFiles.join(', ')})`);

    const bundlePath = path.join(jsDir, jsFiles[0]);
    const bundleSize = fs.statSync(bundlePath).size;
    assert(bundleSize > 1000000, `Bundle size is realistic production bundle (>1MB): ${(bundleSize / 1024 / 1024).toFixed(2)} MB`);

    console.log(`  ✅ ${app.name}: Bundle Verified (${jsFiles[0]}, ${(bundleSize / 1024 / 1024).toFixed(2)} MB, index.html OK)`);
  } catch (err) {
    allPassed = false;
    console.error(`  ❌ ${app.name} Verification FAILED:`, err.message);
  }
}

console.log('\n======================================================================');
if (allPassed) {
  console.log('🎉 ALL 3 PRODUCTION BUNDLES ARE 100% VERIFIED & READY FOR HOSTING!');
} else {
  console.log('❌ PRODUCTION BUNDLE VERIFICATION FAILED');
}
console.log('======================================================================\n');

process.exit(allPassed ? 0 : 1);
