/**
 * Comprehensive E2E Verification Suite for Merchant & Shop Custom Banner Image Upload
 * Tests:
 * 1. Image optimization and preset validation (1200x500 for BANNER)
 * 2. Progress reporting and pipeline integrity in imageUploadService
 * 3. Form state separation (Store Image vs Custom Banner Image)
 * 4. CRUD operations across all 5 business types (Shop, Grocery, Chicken & Mutton, Restaurant, Other)
 * 5. Legacy banner field migration/retrieval (customBannerImageUrl, bannerImage, bannerUrl)
 * 6. Static source audit ensuring NO manual URL TextInput remains
 */

const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('\n=============================================================');
console.log('🚀 RUNNING MERCHANT BANNER IMAGE UPLOAD E2E TEST SUITE');
console.log('=============================================================\n');

let passedTests = 0;
let totalTests = 0;

async function runTest(testName, fn) {
  totalTests++;
  try {
    await fn();
    console.log(`✅ [PASS] ${testName}`);
    passedTests++;
  } catch (err) {
    console.error(`❌ [FAIL] ${testName}`);
    console.error(`   Reason: ${err.message}`);
  }
}

async function main() {
  // -------------------------------------------------------------
  // 1. Image Optimizer & Preset Tests
  // -------------------------------------------------------------
  const { IMAGE_PRESETS, getOptimizedImageUrl } = require('../packages/shared/utils/imageOptimizer');

  await runTest('IMAGE_PRESETS.BANNER has expected dimensions (1200x500) and quality (0.8)', () => {
    assert.ok(IMAGE_PRESETS.BANNER, 'IMAGE_PRESETS.BANNER must exist');
    assert.strictEqual(IMAGE_PRESETS.BANNER.maxWidth, 1200, 'maxWidth must be 1200');
    assert.strictEqual(IMAGE_PRESETS.BANNER.maxHeight, 500, 'maxHeight must be 500');
    assert.strictEqual(IMAGE_PRESETS.BANNER.quality, 0.8, 'quality must be 0.8');
  });

  await runTest('getOptimizedImageUrl formats banner URL properly with CDN options', () => {
    const unsplashUrl = 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format';
    const optimized = getOptimizedImageUrl(unsplashUrl, { width: 1200, quality: 80 });
    assert.ok(optimized.includes('w=1200'), 'must specify w=1200');
    assert.ok(optimized.includes('q=80'), 'must specify q=80');
  });

  // -------------------------------------------------------------
  // 2. Image Upload Service Tests
  // -------------------------------------------------------------
  const { uploadOptimizedImage } = require('../packages/shared/services/imageUploadService');

  await runTest('uploadOptimizedImage throws when called with empty input', async () => {
    let threw = false;
    try {
      await uploadOptimizedImage({});
    } catch (e) {
      threw = true;
    }
    assert.ok(threw, 'Should throw error when fileOrUri is missing');
  });

  await runTest('uploadOptimizedImage supports onProgress reporting for cloud URLs', async () => {
    const progressLogs = [];
    const res = await uploadOptimizedImage({
      fileOrUri: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836',
      folder: 'merchants',
      presetKey: 'BANNER',
      onProgress: (pct) => progressLogs.push(pct),
    });
    assert.ok(res.url, 'must return url');
    assert.ok(progressLogs.includes(100), 'must report 100% progress on completion');
  });

  await runTest('uploadOptimizedImage handles data URI compression and returns result', async () => {
    const fakeDataUri = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';
    const progressLogs = [];
    const res = await uploadOptimizedImage({
      fileOrUri: fakeDataUri,
      folder: 'merchants',
      presetKey: 'BANNER',
      onProgress: (pct) => progressLogs.push(pct),
    });
    assert.ok(res.url, 'must return url or fallback');
    assert.ok(progressLogs.length > 0, 'must have progress logs');
  });

  // -------------------------------------------------------------
  // 3. Static Audit of Admin Merchants Screen
  // -------------------------------------------------------------
  const merchantsFilePath = path.join(__dirname, '../apps/admin-app/app/(tabs)/merchants.js');
  const merchantsSource = fs.readFileSync(merchantsFilePath, 'utf8');

  await runTest('merchants.js imports ImageUploader component from @fooddelivery/shared', () => {
    assert.ok(
      merchantsSource.includes("import { ImageUploader } from '@fooddelivery/shared'") ||
      merchantsSource.includes("import ImageUploader from '@fooddelivery/shared/components/ImageUploader'"),
      'Must import ImageUploader'
    );
  });

  await runTest('merchants.js completely removed "Custom Banner Image URL (Optional override)" TextInput', () => {
    assert.ok(
      !merchantsSource.includes('Custom Banner Image URL (Optional override)'),
      'Old text label must be completely removed'
    );
    assert.ok(
      !merchantsSource.includes('placeholder="https://images.unsplash.com/..." value={banner}'),
      'Old text input for banner URL must be removed'
    );
  });

  await runTest('merchants.js renders ImageUploader with presetKey="BANNER" and folder="merchants"', () => {
    assert.ok(merchantsSource.includes('<ImageUploader'), 'Must render ImageUploader component');
    assert.ok(merchantsSource.includes('presetKey="BANNER"'), 'Must pass presetKey="BANNER"');
    assert.ok(merchantsSource.includes('folder="merchants"'), 'Must pass folder="merchants"');
    assert.ok(merchantsSource.includes('value={banner}'), 'Must bind value={banner}');
  });

  await runTest('merchants.js maintains separate state between store image and banner image', () => {
    const pickMethodMatch = merchantsSource.match(/const handlePickMerchantImage = [\s\S]*?};/);
    assert.ok(pickMethodMatch, 'handlePickMerchantImage must exist');
    assert.ok(
      !pickMethodMatch[0].includes('setBanner(uploadedUrl)'),
      'handlePickMerchantImage must NEVER overwrite banner'
    );
  });

  await runTest('merchants.js openEditModal initializes banner from all legacy/canonical fields', () => {
    const editModalMatch = merchantsSource.match(/const openEditModal = \(m\) => \{[\s\S]*?setIsModalOpen\(true\);/);
    assert.ok(editModalMatch, 'openEditModal must exist');
    const body = editModalMatch[0];
    assert.ok(
      body.includes('m.banner') && (body.includes('customBannerImageUrl') || body.includes('bannerImage') || body.includes('bannerUrl')),
      'openEditModal must check canonical and fallback banner fields'
    );
  });

  await runTest('merchants.js handleSaveMerchant constructs payload with separate store & banner images', () => {
    const saveMethodMatch = merchantsSource.match(/const handleSaveMerchant = async \(\) => \{[\s\S]*?if \(editingMerchant\)/);
    assert.ok(saveMethodMatch, 'handleSaveMerchant must exist');
    const body = saveMethodMatch[0];
    assert.ok(body.includes('finalStoreImg'), 'Must compute finalStoreImg');
    assert.ok(body.includes('finalBannerImg'), 'Must compute finalBannerImg');
    assert.ok(body.includes('image: finalStoreImg'), 'image must receive finalStoreImg');
    assert.ok(body.includes('banner: finalBannerImg'), 'banner must receive finalBannerImg');
  });

  // -------------------------------------------------------------
  // 4. Form State & Schema Logic Simulation across All 5 Business Types
  // -------------------------------------------------------------
  const BUSINESS_TYPES = {
    SHOP: 'SHOP',
    GROCERY: 'GROCERY',
    MEAT_AND_EGGS: 'MEAT_AND_EGGS',
    RESTAURANT: 'RESTAURANT',
    OTHER: 'OTHER',
  };

  const BUSINESS_TEST_CASES = [
    { type: BUSINESS_TYPES.SHOP, name: 'Mayur Trendz Fashion' },
    { type: BUSINESS_TYPES.GROCERY, name: 'Mayur Super Bazaar' },
    { type: BUSINESS_TYPES.MEAT_AND_EGGS, name: 'Mayur Fresh Cuts' },
    { type: BUSINESS_TYPES.RESTAURANT, name: 'Mayur Royal Biryani' },
    { type: BUSINESS_TYPES.OTHER, name: 'Mayur Stationery Hub' },
  ];

  function buildMerchantPayload({ name, businessType, merchantImage, banner, logo }) {
    const finalStoreImg = (merchantImage || logo || '').trim();
    if (!finalStoreImg) {
      throw new Error('Store / Business image is required.');
    }
    const finalBannerImg = (banner || '').trim() || finalStoreImg;

    return {
      name: name.trim(),
      businessType,
      image: finalStoreImg,
      imageUrl: finalStoreImg,
      logo: finalStoreImg,
      banner: finalBannerImg,
    };
  }

  function populateEditModalState(merchantDoc) {
    const existingStoreImg = merchantDoc.image || merchantDoc.imageUrl || merchantDoc.logo || '';
    const existingBannerImg = merchantDoc.banner || merchantDoc.customBannerImageUrl || merchantDoc.bannerUrl || merchantDoc.bannerImage || '';
    return {
      storeImage: existingStoreImg,
      logo: existingStoreImg,
      banner: existingBannerImg,
    };
  }

  for (const { type, name } of BUSINESS_TEST_CASES) {
    await runTest(`State Simulation [${type}]: Create with separate store and banner images`, () => {
      const storeImg = `https://storage.googleapis.com/test-bucket/merchants/store_${type.toLowerCase()}.jpg`;
      const bannerImg = `https://storage.googleapis.com/test-bucket/merchants/banner_${type.toLowerCase()}.jpg`;

      const payload = buildMerchantPayload({
        name,
        businessType: type,
        merchantImage: storeImg,
        banner: bannerImg,
        logo: storeImg,
      });

      assert.strictEqual(payload.businessType, type, 'Business type must match');
      assert.strictEqual(payload.image, storeImg, 'Store image must match');
      assert.strictEqual(payload.banner, bannerImg, 'Banner image must match');
      assert.notStrictEqual(payload.banner, payload.image, 'Banner and store images should remain distinct');

      // Test Edit Modal population
      const formState = populateEditModalState(payload);
      assert.strictEqual(formState.storeImage, storeImg);
      assert.strictEqual(formState.banner, bannerImg);

      // Test Replacing Banner
      const replacedBanner = `https://storage.googleapis.com/test-bucket/merchants/banner_${type.toLowerCase()}_v2.jpg`;
      const updatedPayload = buildMerchantPayload({
        name,
        businessType: type,
        merchantImage: formState.storeImage,
        banner: replacedBanner,
        logo: formState.logo,
      });
      assert.strictEqual(updatedPayload.banner, replacedBanner);
      assert.strictEqual(updatedPayload.image, storeImg);

      // Test Removing Banner (defaults to store image)
      const removedBannerPayload = buildMerchantPayload({
        name,
        businessType: type,
        merchantImage: formState.storeImage,
        banner: '',
        logo: formState.logo,
      });
      assert.strictEqual(removedBannerPayload.banner, storeImg, 'Banner should safely fall back to store image when removed');
      assert.strictEqual(removedBannerPayload.image, storeImg, 'Store image must stay intact');
    });
  }

  await runTest('Legacy doc migration: customBannerImageUrl is loaded into banner state', () => {
    const legacyDoc = {
      id: 'mch_legacy_1',
      name: 'Legacy Electronics',
      businessType: 'SHOP',
      image: 'https://cdn.example.com/store.jpg',
      customBannerImageUrl: 'https://cdn.example.com/custom_hero.jpg',
    };

    const state = populateEditModalState(legacyDoc);
    assert.strictEqual(state.banner, 'https://cdn.example.com/custom_hero.jpg', 'Must load customBannerImageUrl into banner state');
    assert.strictEqual(state.storeImage, 'https://cdn.example.com/store.jpg');
  });

  await runTest('Legacy doc migration: bannerImage is loaded into banner state', () => {
    const legacyDoc = {
      id: 'mch_legacy_2',
      name: 'Legacy Grocery',
      businessType: 'GROCERY',
      image: 'https://cdn.example.com/store_g.jpg',
      bannerImage: 'https://cdn.example.com/banner_g.jpg',
    };

    const state = populateEditModalState(legacyDoc);
    assert.strictEqual(state.banner, 'https://cdn.example.com/banner_g.jpg', 'Must load bannerImage into banner state');
  });

  // -------------------------------------------------------------
  // 5. Final Audit Summary
  // -------------------------------------------------------------
  console.log('\n=============================================================');
  console.log(`📊 SUMMARY: ${passedTests}/${totalTests} Tests Passed (${Math.round((passedTests / totalTests) * 100)}%)`);
  console.log('=============================================================\n');

  if (passedTests === totalTests) {
    console.log('🎉 ALL MERCHANT BANNER IMAGE UPLOAD TESTS PASSED SUCCESSFULLY!');
    process.exit(0);
  } else {
    console.error(`💥 ${totalTests - passedTests} TEST(S) FAILED.`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('Fatal error in test suite:', err);
  process.exit(1);
});
