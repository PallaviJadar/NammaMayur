/**
 * NammaMayur & DevXign — Test Suite 1: Rider Settlement Permissions & RBAC
 * Verifies Firestore Security Rules architecture for Super Admin, Admin, Rider, and Customer
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

console.log('======================================================================');
console.log('  TEST: RIDER SETTLEMENT PERMISSIONS & RBAC AUTHORIZATION');
console.log('======================================================================\n');

let totalPassed = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`  ✅ [PASS] ${name}`);
    totalPassed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${name}`);
    console.error(`     ${err.message}`);
    process.exit(1);
  }
}

const rulesPath = path.resolve(__dirname, '../firestore.rules');
const rulesContent = fs.readFileSync(rulesPath, 'utf8');

runTest('1. isSuperAdmin() helper checks admins/{uid} document role and isSuperAdmin field', () => {
  assert(rulesContent.includes('exists(/databases/$(database)/documents/admins/$(request.auth.uid))'), 'Must check admins/{uid} existence');
  assert(rulesContent.includes("get(/databases/$(database)/documents/admins/$(request.auth.uid)).data.role == 'SUPER_ADMIN'"), 'Must verify role == SUPER_ADMIN');
  assert(rulesContent.includes("get(/databases/$(database)/documents/admins/$(request.auth.uid)).data.isSuperAdmin == true"), 'Must verify isSuperAdmin == true');
});

runTest('2. isAdmin() helper authorizes authenticated admins with valid credentials or admin doc', () => {
  assert(rulesContent.includes('function isAdmin()'), 'isAdmin helper must exist');
  assert(rulesContent.includes('isSuperAdmin()'), 'isAdmin must include isSuperAdmin');
  assert(rulesContent.includes('exists(/databases/$(database)/documents/admins/$(request.auth.uid))'), 'isAdmin must verify admin document existence');
});

runTest('3. rider_settlements collection allows read for Admin and owner Rider only', () => {
  const matchBlock = rulesContent.substring(rulesContent.indexOf('match /rider_settlements/{settlementId}'));
  assert(matchBlock.includes('isAdmin()'), 'Must allow isAdmin()');
  assert(matchBlock.includes('resource.data.riderId == request.auth.uid'), 'Must allow owner rider by matching riderId');
  assert(!matchBlock.includes('allow read: if true'), 'Must NEVER allow public read');
});

runTest('4. rider_settlements collection restricts create to Admin and delete to Super Admin', () => {
  const matchBlock = rulesContent.substring(rulesContent.indexOf('match /rider_settlements/{settlementId}'));
  assert(matchBlock.includes('allow create: if isAdmin()'), 'Only Admin can create settlement records');
  assert(matchBlock.includes('allow update, delete: if isSuperAdmin()'), 'Only Super Admin can modify or delete settlements');
  assert(!matchBlock.includes('allow write: if true'), 'Must NEVER allow public write');
});

runTest('5. settlements alias collection has matching secure RBAC rules', () => {
  const matchBlock = rulesContent.substring(rulesContent.indexOf('match /settlements/{settlementId}'));
  assert(matchBlock.includes('allow create: if isAdmin()'), 'Only Admin can create in settlements collection');
  assert(matchBlock.includes('allow update, delete: if isSuperAdmin()'), 'Only Super Admin can modify settlements collection');
});

runTest('6. Platform audit logs collection is append-only for authenticated admins', () => {
  const matchBlock = rulesContent.substring(rulesContent.indexOf('match /audit_logs/{logId}'));
  assert(matchBlock.includes('allow read: if isAdmin()'), 'Audit logs readable by Admin');
  assert(matchBlock.includes('allow create: if isAuthenticated()'), 'Audit logs appendable on authenticated actions');
  assert(matchBlock.includes('allow update, delete: if false'), 'Audit logs are strictly immutable');
});

console.log('\n======================================================================');
console.log(`  PERMISSIONS TEST RESULT: ${totalPassed}/6 Passed (100%)`);
console.log('======================================================================\n');
