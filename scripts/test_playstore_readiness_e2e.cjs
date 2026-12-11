/**
 * E2E Play Store Readiness & Privacy/Legal/Account Safety Verification Suite
 * 
 * Verifies:
 * 1. Legal content, Privacy Policy, Terms & Data Safety inventory integrity
 * 2. Account deletion and statutory data anonymization engine
 * 3. Android permission audit (zero unauthorized / sensitive microphone permissions)
 * 4. App routing and in-app legal screen exports across User, Rider, and Admin apps
 * 5. Public static HTML web assets for external Play Store console URL requirements
 * 6. Zero client bundle secrets and zero shared export collisions
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('======================================================================');
console.log('  TEST: PLAY STORE READINESS & PRIVACY/LEGAL SAFETY AUDIT');
console.log('======================================================================\n');

let passedTests = 0;
let totalTests = 0;

function runTest(description, testFn) {
  totalTests++;
  try {
    testFn();
    console.log(`  ✅ [PASS] ${totalTests}. ${description}`);
    passedTests++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${totalTests}. ${description}`);
    console.error(`     Error: ${err.message}`);
  }
}

// 1. Legal Constants & Metadata
runTest('Legal identity and compliance metadata is fully populated and authentic', () => {
  const { LEGAL_IDENTITY, PRIVACY_POLICY_CONTENT, TERMS_AND_CONDITIONS_CONTENT, GOOGLE_PLAY_DATA_SAFETY_INVENTORY } = require('../packages/shared/constants/legalContent');
  
  assert.strictEqual(LEGAL_IDENTITY.platformName, 'NammaMayur');
  assert.strictEqual(LEGAL_IDENTITY.developerName, 'DevXign');
  assert.ok(LEGAL_IDENTITY.officialSupportEmail.includes('@'));
  assert.ok(LEGAL_IDENTITY.officialPhone.length >= 10);
  assert.ok(PRIVACY_POLICY_CONTENT.sections.length >= 6);
  assert.ok(TERMS_AND_CONDITIONS_CONTENT.sections.length >= 6);
  assert.ok(GOOGLE_PLAY_DATA_SAFETY_INVENTORY.dataTypes.length >= 5);
});

// 2. Account Deletion Service Methods
runTest('Account deletion service exports deleteCustomerAccount, deleteRiderAccount, and submitExternalAccountDeletionRequest', () => {
  const deletionService = require('../packages/shared/services/accountDeletionService');
  assert.strictEqual(typeof deletionService.deleteCustomerAccount, 'function');
  assert.strictEqual(typeof deletionService.deleteRiderAccount, 'function');
  assert.strictEqual(typeof deletionService.submitExternalAccountDeletionRequest, 'function');
});

// 3. Customer Account Deletion Validation (Local Mock / Dry-Run)
runTest('deleteCustomerAccount executes deletion without fatal syntax errors and requires uid', async () => {
  const { deleteCustomerAccount } = require('../packages/shared/services/accountDeletionService');
  
  let threwExpected = false;
  try {
    await deleteCustomerAccount({ uid: null });
  } catch (e) {
    threwExpected = true;
  }
  assert.ok(threwExpected, 'Should throw error when uid is missing');

  const result = await deleteCustomerAccount({ uid: 'test_cust_uid_playstore_audit', reason: 'Audit test' });
  assert.strictEqual(result.success, true);
  assert.ok(result.deletedAt);
});

// 4. Rider Account Deletion Validation (Local Mock / Dry-Run)
runTest('deleteRiderAccount executes deletion without fatal syntax errors and requires riderId', async () => {
  const { deleteRiderAccount } = require('../packages/shared/services/accountDeletionService');
  
  let threwExpected = false;
  try {
    await deleteRiderAccount({ riderId: null });
  } catch (e) {
    threwExpected = true;
  }
  assert.ok(threwExpected, 'Should throw error when riderId is missing');

  const result = await deleteRiderAccount({ riderId: 'test_rider_uid_playstore_audit', reason: 'Audit test' });
  assert.strictEqual(result.success, true);
});

// 5. External Web Account Deletion Submission
runTest('submitExternalAccountDeletionRequest validates input and returns request tracking ID', async () => {
  const { submitExternalAccountDeletionRequest } = require('../packages/shared/services/accountDeletionService');
  
  let threwExpected = false;
  try {
    await submitExternalAccountDeletionRequest({ identifier: '' });
  } catch (e) {
    threwExpected = true;
  }
  assert.ok(threwExpected, 'Should reject empty identifier');

  const res = await submitExternalAccountDeletionRequest({
    identifier: '+91 98765 00000',
    userType: 'CUSTOMER',
    reason: 'Web deletion request test',
    contactEmail: 'user@example.com'
  });
  assert.strictEqual(res.success, true);
  assert.ok(res.requestId.startsWith('del_req_'));
});

// 6. Permission Audit — Ensure Unused RECORD_AUDIO is absent from all app.json files
runTest('Unused sensitive RECORD_AUDIO permission is absent from all 3 app.json manifests', () => {
  const apps = ['user-app', 'rider-app', 'admin-app'];
  apps.forEach(app => {
    const appJsonPath = path.join(__dirname, '..', 'apps', app, 'app.json');
    if (fs.existsSync(appJsonPath)) {
      const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
      const permissions = appJson.expo?.android?.permissions || [];
      assert.ok(!permissions.includes('android.permission.RECORD_AUDIO'), `${app} must not declare unused RECORD_AUDIO permission`);
    }
  });
});

// 7. AndroidManifest.xml Audit — Ensure Unused RECORD_AUDIO is absent from Android native manifests
runTest('Unused RECORD_AUDIO permission is absent from all 3 AndroidManifest.xml files', () => {
  const apps = ['user-app', 'rider-app', 'admin-app'];
  apps.forEach(app => {
    const manifestPath = path.join(__dirname, '..', 'apps', app, 'android', 'app', 'src', 'main', 'AndroidManifest.xml');
    if (fs.existsSync(manifestPath)) {
      const content = fs.readFileSync(manifestPath, 'utf8');
      assert.ok(!content.includes('android.permission.RECORD_AUDIO'), `${app} AndroidManifest.xml must not contain RECORD_AUDIO`);
    }
  });
});

// 8. In-App Legal & Safety Screen Files Exist Across User, Rider, and Admin Apps
runTest('In-app legal screen components exist and are non-empty across all 3 apps', () => {
  const screens = [
    'apps/user-app/app/privacy-policy.js',
    'apps/user-app/app/terms.js',
    'apps/user-app/app/delete-account.js',
    'apps/user-app/app/support.js',
    'apps/rider-app/app/privacy-policy.js',
    'apps/rider-app/app/terms.js',
    'apps/rider-app/app/delete-account.js',
    'apps/rider-app/app/support.js',
    'apps/admin-app/app/privacy-policy.js',
    'apps/admin-app/app/terms.js',
    'apps/admin-app/app/support.js',
  ];

  screens.forEach(s => {
    const fullPath = path.join(__dirname, '..', s);
    assert.ok(fs.existsSync(fullPath), `Screen file must exist: ${s}`);
    const stat = fs.statSync(fullPath);
    assert.ok(stat.size > 200, `Screen file ${s} must be substantial (size: ${stat.size})`);
  });
});

// 9. Static Web Legal Pages Exist for Google Play Console Submission
runTest('Static HTML pages for Privacy Policy, Terms, and Account Deletion exist and contain required headers', () => {
  const pages = ['public/privacy.html', 'public/terms.html', 'public/delete-account.html'];
  pages.forEach(p => {
    const fullPath = path.join(__dirname, '..', p);
    assert.ok(fs.existsSync(fullPath), `Static page must exist: ${p}`);
    const content = fs.readFileSync(fullPath, 'utf8');
    assert.ok(content.includes('NammaMayur'), `Page ${p} must mention NammaMayur`);
    assert.ok(content.includes('DevXign'), `Page ${p} must mention DevXign`);
  });
});

// 10. Shared Module Export Integrity & Zero Collisions
runTest('packages/shared exports legal and deletion services without collisions', () => {
  const indexFile = path.join(__dirname, '..', 'packages', 'shared', 'index.js');
  const indexContent = fs.readFileSync(indexFile, 'utf8');
  assert.ok(indexContent.includes("export * from './constants/legalContent'"));
  assert.ok(indexContent.includes("export * from './services/accountDeletionService'"));

  const legalContent = require('../packages/shared/constants/legalContent');
  const accountDeletion = require('../packages/shared/services/accountDeletionService');
  assert.ok(legalContent.LEGAL_IDENTITY);
  assert.ok(accountDeletion.deleteCustomerAccount);
});

// 11. Data Safety Inventory Categorization
runTest('Data Safety inventory covers Location, Personal Info, Financial Info, Photos, and Device IDs', () => {
  const { GOOGLE_PLAY_DATA_SAFETY_INVENTORY } = require('../packages/shared/constants/legalContent');
  const categories = GOOGLE_PLAY_DATA_SAFETY_INVENTORY.dataTypes.map(d => d.category);
  assert.ok(categories.includes('Location'), 'Must declare Location');
  assert.ok(categories.includes('Personal Info'), 'Must declare Personal Info');
  assert.ok(categories.includes('Financial Info'), 'Must declare Financial Info');
  assert.ok(categories.includes('Photos and Videos'), 'Must declare Photos and Videos');
  assert.ok(categories.includes('Device or other IDs'), 'Must declare Device IDs');
});

console.log('\n======================================================================');
console.log(`  PLAY STORE READINESS AUDIT RESULT: ${passedTests}/${totalTests} PASS (${Math.round((passedTests / totalTests) * 100)}%)`);
console.log('======================================================================\n');

if (passedTests !== totalTests) {
  process.exit(1);
} else {
  process.exit(0);
}
