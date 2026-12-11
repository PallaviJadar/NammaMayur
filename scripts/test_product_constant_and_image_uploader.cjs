const fs = require('fs');
const path = require('path');
const assert = require('assert');

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const RESET = '\x1b[0m';

let passed = 0;
let total = 0;

function it(desc, fn) {
  total++;
  try {
    fn();
    console.log(`  ${GREEN}✓ PASS:${RESET} ${desc}`);
    passed++;
  } catch (err) {
    console.error(`  ${RED}✗ FAIL:${RESET} ${desc}`);
    console.error(`    ${RED}${err.message}${RESET}`);
  }
}

function runTests() {
  console.log(`\n${CYAN}================================================================${RESET}`);
  console.log(`${CYAN}   IMAGE UPLOADER & PRODUCT CONSTANTS ROOT CAUSE TEST SUITE     ${RESET}`);
  console.log(`${CYAN}================================================================\n${RESET}`);

  // Test Group 1: imageOptimizer.js exports
  console.log(`\n${YELLOW}▶ Test Group 1: imageOptimizer.js Canonical Presets Export${RESET}`);
  const optimizer = require('../packages/shared/utils/imageOptimizer');
  it('Exports IMAGE_PRESETS object with PRODUCT, BANNER, MERCHANT, THUMBNAIL presets', () => {
    assert.ok(optimizer.IMAGE_PRESETS, 'IMAGE_PRESETS must exist');
    assert.ok(optimizer.IMAGE_PRESETS.PRODUCT, 'IMAGE_PRESETS.PRODUCT must exist');
    assert.strictEqual(optimizer.IMAGE_PRESETS.PRODUCT.maxWidth, 600);
    assert.strictEqual(optimizer.IMAGE_PRESETS.PRODUCT.maxHeight, 600);
    assert.ok(optimizer.IMAGE_PRESETS.BANNER, 'IMAGE_PRESETS.BANNER must exist');
    assert.ok(optimizer.IMAGE_PRESETS.MERCHANT, 'IMAGE_PRESETS.MERCHANT must exist');
    assert.ok(optimizer.IMAGE_PRESETS.THUMBNAIL, 'IMAGE_PRESETS.THUMBNAIL must exist');
  });

  // Test Group 2: imageUploadService.js exports
  console.log(`\n${YELLOW}▶ Test Group 2: imageUploadService.js Re-Export Verification${RESET}`);
  const uploadService = require('../packages/shared/services/imageUploadService');
  it('Re-exports IMAGE_PRESETS from imageUploadService.js', () => {
    assert.ok(uploadService.IMAGE_PRESETS, 'uploadService.IMAGE_PRESETS must be exported');
    assert.ok(uploadService.IMAGE_PRESETS.PRODUCT, 'uploadService.IMAGE_PRESETS.PRODUCT must exist');
    assert.strictEqual(uploadService.IMAGE_PRESETS.PRODUCT.maxWidth, 600);
    assert.ok(typeof uploadService.uploadOptimizedImage === 'function');
  });

  // Test Group 3: ImageUploader component source verification
  console.log(`\n${YELLOW}▶ Test Group 3: ImageUploader Source Code Integrity${RESET}`);
  const uploaderCode = fs.readFileSync(path.resolve(__dirname, '../packages/shared/components/ImageUploader.js'), 'utf8');
  it('Imports IMAGE_PRESETS from utils/imageOptimizer with fallback', () => {
    assert.ok(uploaderCode.includes("from '../utils/imageOptimizer'"), 'Must import from imageOptimizer');
    assert.ok(uploaderCode.includes('FALLBACK_PRESETS'), 'Must define fallback presets for zero-downtime safety');
    assert.ok(uploaderCode.includes('PRODUCT'), 'Fallback must contain PRODUCT preset');
  });

  it('Guards preset resolution against undefined IMAGE_PRESETS', () => {
    assert.ok(
      uploaderCode.includes('IMAGE_PRESETS && (IMAGE_PRESETS[presetKey] || IMAGE_PRESETS.PRODUCT)') ||
      uploaderCode.includes('SAFE_IMAGE_PRESETS'),
      'Must have null-safe preset resolution'
    );
  });

  // Test Group 4: Catalog and Merchant Services PRODUCT_TYPES and AVAILABILITY
  console.log(`\n${YELLOW}▶ Test Group 4: Catalog & Merchant Services Product Types${RESET}`);
  const catalogCode = fs.readFileSync(path.resolve(__dirname, '../packages/shared/services/catalogService.js'), 'utf8');
  it('Exports PRODUCT_TYPES with FOOD, SHOP, MEAT_AND_EGGS, GROCERY', () => {
    assert.ok(catalogCode.includes('export const PRODUCT_TYPES = {'), 'PRODUCT_TYPES must be exported');
    assert.ok(catalogCode.includes("FOOD: 'FOOD'"));
    assert.ok(catalogCode.includes("SHOP: 'SHOP'"));
    assert.ok(catalogCode.includes("MEAT_AND_EGGS: 'MEAT_AND_EGGS'"));
    assert.ok(catalogCode.includes("GROCERY: 'GROCERY'"));
  });

  it('Exports PRODUCT_AVAILABILITY with AVAILABLE, OUT_OF_STOCK, DISABLED', () => {
    assert.ok(catalogCode.includes('export const PRODUCT_AVAILABILITY = {'), 'PRODUCT_AVAILABILITY must be exported');
    assert.ok(catalogCode.includes("AVAILABLE: 'Available'"));
    assert.ok(catalogCode.includes("OUT_OF_STOCK: 'Out of Stock'"));
    assert.ok(catalogCode.includes("DISABLED: 'Disabled'"));
  });

  console.log(`\n${CYAN}================================================================${RESET}`);
  console.log(`  TEST RESULTS: ${passed} / ${total} PASSED (${Math.round((passed / total) * 100)}%)`);
  console.log(`${CYAN}================================================================\n${RESET}`);

  if (passed === total) {
    console.log(`${GREEN}✔ All Product Constant & Image Uploader root cause tests passed!${RESET}\n`);
  } else {
    process.exit(1);
  }
}

runTests();
