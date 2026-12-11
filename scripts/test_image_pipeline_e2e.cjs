/**
 * Image Pipeline Deep E2E Test Suite
 * Tests image presets, CDN parameters, compression routines,
 * storage rules paths, and ImageUploader integration.
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('================================================================');
console.log(' 🖼️ IMAGE PIPELINE DEEP E2E AUDIT & VALIDATION SUITE');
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
  const {
    IMAGE_PRESETS,
    DEFAULT_FALLBACK_IMAGE,
    getOptimizedImageUrl,
    dataUrlToBlob,
  } = require('../packages/shared/utils/imageOptimizer.js');

  // 1. Image Presets Audit
  it('1.1 Standard presets have defined dimensions and compression quality', () => {
    assert.strictEqual(IMAGE_PRESETS.THUMBNAIL.maxWidth, 200);
    assert.strictEqual(IMAGE_PRESETS.THUMBNAIL.quality, 0.7);

    assert.strictEqual(IMAGE_PRESETS.PRODUCT.maxWidth, 600);
    assert.strictEqual(IMAGE_PRESETS.PRODUCT.maxHeight, 600);
    assert.strictEqual(IMAGE_PRESETS.PRODUCT.quality, 0.75);

    assert.strictEqual(IMAGE_PRESETS.MERCHANT.maxWidth, 800);
    assert.strictEqual(IMAGE_PRESETS.MERCHANT.maxHeight, 600);

    assert.strictEqual(IMAGE_PRESETS.BANNER.maxWidth, 1200);
    assert.strictEqual(IMAGE_PRESETS.BANNER.maxHeight, 500);
    assert.strictEqual(IMAGE_PRESETS.BANNER.quality, 0.8);

    assert.strictEqual(IMAGE_PRESETS.POPUP_AD.maxWidth, 800);
    assert.strictEqual(IMAGE_PRESETS.POPUP_AD.maxHeight, 800);

    assert.strictEqual(IMAGE_PRESETS.PROFILE.maxWidth, 300);
    assert.strictEqual(IMAGE_PRESETS.PROFILE.maxHeight, 300);

    assert.strictEqual(IMAGE_PRESETS.DOCUMENT.maxWidth, 1200);
    assert.strictEqual(IMAGE_PRESETS.DOCUMENT.maxHeight, 1200);
  });

  // 2. CDN Optimization & Fallback Resolver
  it('2.1 getOptimizedImageUrl handles Unsplash, Cloudinary, data URLs and fallbacks', () => {
    // Fallback on null/undefined
    assert.strictEqual(getOptimizedImageUrl(null), DEFAULT_FALLBACK_IMAGE);
    assert.strictEqual(getOptimizedImageUrl(''), DEFAULT_FALLBACK_IMAGE);
    assert.strictEqual(getOptimizedImageUrl(undefined), DEFAULT_FALLBACK_IMAGE);

    // Object format { uri: '...' }
    const objUrl = getOptimizedImageUrl({ uri: 'https://images.unsplash.com/photo-test' }, { width: 400 });
    assert.ok(objUrl.includes('w=400'));

    // Unsplash CDN parameters
    const unsplashUrl = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c';
    const optimizedUnsplash = getOptimizedImageUrl(unsplashUrl, { width: 500, quality: 80 });
    assert.ok(optimizedUnsplash.includes('w=500'));
    assert.ok(optimizedUnsplash.includes('q=80'));
    assert.ok(optimizedUnsplash.includes('fm=jpg'));

    // Cloudinary CDN parameters
    const cloudinaryUrl = 'https://res.cloudinary.com/demo/image/upload/sample.jpg';
    const optimizedCloudinary = getOptimizedImageUrl(cloudinaryUrl, { width: 600, quality: 75 });
    assert.ok(optimizedCloudinary.includes('w_600,q_75,f_auto'));

    // Data URLs pass through without corruption
    const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    assert.strictEqual(getOptimizedImageUrl(dataUrl), dataUrl);
  });

  // 3. Storage Security Rules Audit
  it('3.1 storage.rules covers all entity upload paths with authorized access', () => {
    const storageRules = fs.readFileSync(path.join(__dirname, '../storage.rules'), 'utf8');

    const expectedPaths = [
      'match /banners/{allPaths=**}',
      'match /popupAds/{allPaths=**}',
      'match /offers/{allPaths=**}',
      'match /restaurants/{allPaths=**}',
      'match /merchants/{allPaths=**}',
      'match /products/{allPaths=**}',
      'match /campaigns/{allPaths=**}',
      'match /classifieds/{allPaths=**}',
      'match /riders/{riderId}/{allPaths=**}',
    ];

    for (const p of expectedPaths) {
      assert.ok(storageRules.includes(p), `Missing Storage rule path: ${p}`);
    }

    // Public read for public media
    assert.ok(storageRules.includes('allow read: if true;'), 'Public media must be readable');
  });

  // 4. ImageUploader Component Implementation Audit
  it('4.1 ImageUploader component exists and exports with preview, progress, and remove', () => {
    const uploaderCode = fs.readFileSync(
      path.join(__dirname, '../packages/shared/components/ImageUploader.js'),
      'utf8'
    );
    assert.ok(uploaderCode.includes('uploadOptimizedImage'), 'Must use uploadOptimizedImage');
    assert.ok(uploaderCode.includes('getOptimizedImageUrl'), 'Must use getOptimizedImageUrl');
    assert.ok(uploaderCode.includes('uploading'), 'Must track upload progress');
    assert.ok(uploaderCode.includes('handleRemove'), 'Must have remove handler');

    const serviceCode = fs.readFileSync(
      path.join(__dirname, '../packages/shared/services/imageUploadService.js'),
      'utf8'
    );
    assert.ok(serviceCode.includes('compressImageWithPreset'), 'imageUploadService must use client compression');
    assert.ok(serviceCode.includes('uploadBytes'), 'Must upload to Firebase storage');
  });

  console.log('\n================================================================');
  console.log(` 📊 IMAGE PIPELINE AUDIT: ${passCount} PASSED, ${failCount} FAILED`);
  console.log('================================================================\n');

  if (failCount > 0) process.exit(1);
}

run();
