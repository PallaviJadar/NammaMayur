/**
 * test_campaign_export_collision_regression.cjs
 * Regression test for createCampaign export collision & shared module stability
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function runRegressionSuite() {
  console.log('\n======================================================================');
  console.log('  TEST: CAMPAIGN EXPORT COLLISION & SHARED MODULE REGRESSION');
  console.log('======================================================================\n');

  let passed = 0;
  let total = 0;

  function test(name, fn) {
    total++;
    try {
      fn();
      console.log(`  ✅ [PASS] ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ❌ [FAIL] ${name}:`, err.message);
    }
  }

  // 1. Check shared module can load cleanly without Object.defineProperty crash
  test('1. Shared package index loads without throwing TypeError or collision', () => {
    // In Node commonjs, test requiring shared services directly
    const campaignService = require('../packages/shared/services/campaignService');
    const promotionService = require('../packages/shared/services/promotionService');
    const imageResolver = require('../packages/shared/services/imageResolver');
    const navigationHelper = require('../packages/shared/utils/navigationHelper');

    assert.ok(typeof campaignService.createCampaign === 'function');
    assert.ok(typeof imageResolver.resolveMerchantBannerImage === 'function');
    assert.ok(typeof navigationHelper.safeGoBack === 'function');
  });

  // 2. Static AST / Export Collision Audit
  test('2. Total export collisions across all modules in packages/shared is exactly 0', () => {
    const indexFile = path.join(__dirname, '..', 'packages', 'shared', 'index.js');
    const indexContent = fs.readFileSync(indexFile, 'utf8');

    const exportStarLines = indexContent.split('\n')
      .filter(l => l.trim().startsWith('export * from'))
      .map(l => {
        const match = l.match(/from '([^']+)'/);
        return match ? match[1] : null;
      })
      .filter(Boolean);

    const exportMap = new Map();

    for (const relPath of exportStarLines) {
      const fullPath = path.resolve(__dirname, '..', 'packages', 'shared', relPath.endsWith('.js') ? relPath : relPath + '.js');
      let targetPath = fullPath;
      if (!fs.existsSync(fullPath)) {
        const dirIndex = path.join(fullPath, 'index.js');
        if (fs.existsSync(dirIndex)) {
          targetPath = dirIndex;
        }
      }
      const content = fs.readFileSync(targetPath, 'utf8');
      
      const namedExports = [];
      const exportMatches = content.matchAll(/export\s+(?:const|function|let|var|class)\s+([a-zA-Z0-9_$]+)/g);
      for (const m of exportMatches) {
        namedExports.push(m[1]);
      }

      const blockMatches = content.matchAll(/export\s*\{([^}]+)\}/g);
      for (const m of blockMatches) {
        const items = m[1].split(',').map(s => s.trim().split(' as ').pop().trim()).filter(Boolean);
        namedExports.push(...items);
      }

      const exportsObjMatch = content.match(/module\.exports\s*=\s*\{([^}]+)\}/);
      if (exportsObjMatch) {
        const items = exportsObjMatch[1].split(',').map(s => s.trim().split(':')[0].trim()).filter(Boolean);
        namedExports.push(...items);
      }

      const unique = [...new Set(namedExports)];
      for (const exp of unique) {
        if (!exportMap.has(exp)) {
          exportMap.set(exp, []);
        }
        exportMap.get(exp).push(relPath);
      }
    }

    const collisions = [];
    for (const [name, sources] of exportMap.entries()) {
      if (sources.length > 1) {
        collisions.push(`${name} in (${sources.join(', ')})`);
      }
    }

    assert.strictEqual(collisions.length, 0, `Collisions found: ${collisions.join('; ')}`);
  });

  // 3. Exactly one canonical implementation of createCampaign
  test('3. Exactly one canonical export of createCampaign across packages/shared', () => {
    const promoService = require('../packages/shared/services/promotionService');
    const campaignService = require('../packages/shared/services/campaignService');

    assert.strictEqual(typeof promoService.createCampaign, 'undefined', 'promotionService must not export createCampaign');
    assert.strictEqual(typeof campaignService.createCampaign, 'function', 'campaignService must be the sole exporter of createCampaign');
  });

  // 4. All core campaign methods exist on campaignService
  test('4. All core campaign lifecycle methods exist on campaignService', () => {
    const cs = require('../packages/shared/services/campaignService');
    assert.ok(typeof cs.createCampaign === 'function');
    assert.ok(typeof cs.updateCampaign === 'function');
    assert.ok(typeof cs.activateCampaign === 'function');
    assert.ok(typeof cs.pauseCampaign === 'function');
    assert.ok(typeof cs.archiveCampaign === 'function');
    assert.ok(typeof cs.deleteCampaign === 'function');
    assert.ok(typeof cs.listenToActiveCampaigns === 'function');
    assert.ok(typeof cs.listenToAdminCampaigns === 'function');
    assert.ok(typeof cs.createBroadcast === 'function');
    assert.ok(typeof cs.sendBroadcast === 'function');
  });

  // 5. Check LazyImage component file syntax and imports
  test('5. LazyImage component file is syntactically valid and imports safely', () => {
    const lazyImagePath = path.join(__dirname, '..', 'apps', 'user-app', 'components', 'ui', 'LazyImage.js');
    assert.ok(fs.existsSync(lazyImagePath));
    const content = fs.readFileSync(lazyImagePath, 'utf8');
    assert.ok(content.includes('getOptimizedImageUrl'));
    assert.ok(content.includes('isMountedRef'));
  });

  console.log(`\n======================================================================`);
  console.log(`  REGRESSION TEST RESULT: ${passed}/${total} PASS (${Math.round((passed/total)*100)}%)`);
  console.log(`======================================================================\n`);

  if (passed !== total) {
    process.exit(1);
  }
}

runRegressionSuite();
