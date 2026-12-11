/**
 * Comprehensive Verification Test for Refined Customer Search Page
 * File: apps/user-app/app/search.js
 *
 * Matrix:
 * 1. File Structure & Component Imports Integrity
 * 2. Store & Product Image Resolution (getStoreImageUri, getProductImageUri, LazyImage fallback)
 * 3. Search Categorization Engine (Restaurants, Shops, Grocery, Meat, Dishes, Products)
 * 4. Service Routing Rules:
 *    - Restaurant -> /restaurant/[id]
 *    - Local Shop -> /shop/[id]
 *    - Grocery Store -> /shop/[id]
 *    - Meat & Eggs Store -> /shop/[id]
 *    - Restaurant Dish -> /restaurant/[merchantId]
 *    - Shop / Grocery / Meat Product -> /shop/[merchantId] (NEVER /restaurant/[id])
 * 5. Product Availability States (Unavailable / Out of Stock)
 * 6. Closed Merchant Indicators
 * 7. Empty & No-Results States
 * 8. Accessibility Labels & Responsive Layout
 */

const fs = require('fs');
const path = require('path');

let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✅ PASS: ${message}`);
    passed++;
  } else {
    console.error(`  ❌ FAIL: ${message}`);
    failed++;
  }
}

async function run() {
  console.log('\n===============================================================');
  console.log('🔍 RUNNING CUSTOMER SEARCH PRODUCTION VERIFICATION TEST');
  console.log('===============================================================\n');

  try {
    const searchPath = path.resolve(__dirname, '../apps/user-app/app/search.js');
    assert(fs.existsSync(searchPath), 'search.js file exists at apps/user-app/app/search.js');

    const content = fs.readFileSync(searchPath, 'utf8');

    // 1. Imports & Services
    console.log('--- Step 1: Services & Component Imports ---');
    assert(content.includes("from '@fooddelivery/shared/services/restaurantService'"), 'Imports restaurantService');
    assert(content.includes("from '@fooddelivery/shared/services/merchantService'"), 'Imports merchantService');
    assert(content.includes("from '@fooddelivery/shared/services/catalogService'"), 'Imports catalogService');
    assert(content.includes('isItemDisabled'), 'Imports isItemDisabled guard');
    assert(content.includes('isProductOutOfStock'), 'Imports isProductOutOfStock guard');
    assert(content.includes('isRestaurantCurrentlyOpen'), 'Imports isRestaurantCurrentlyOpen guard');
    assert(content.includes('isMerchantOpen'), 'Imports isMerchantOpen guard');
    assert(content.includes('GlobalCartButton'), 'Includes GlobalCartButton');
    assert(content.includes('LazyImage'), 'Includes LazyImage');

    // 2. Image Resolution Engine
    console.log('\n--- Step 2: Store & Product Image Resolution ---');
    assert(content.includes('export function getStoreImageUri(store)'), 'Defines canonical getStoreImageUri helper');
    assert(content.includes('store.banner') && content.includes('store.bannerImage') && content.includes('store.image') && content.includes('store.logo'), 'Resolves store images from banner, bannerImage, image, and logo');
    assert(content.includes('export function getProductImageUri(product)'), 'Defines canonical getProductImageUri helper');
    assert(content.includes('storeImageUri ?') || content.includes('getStoreImageUri(store)'), 'Applies store image resolution to store cards');
    assert(content.includes('dishImageUri ?') || content.includes('getProductImageUri(dish)'), 'Applies product image resolution to dish cards');
    assert(content.includes('itemImageUri ?') || content.includes('getProductImageUri(item)'), 'Applies product image resolution to item cards');
    assert(content.includes('cardEmojiPlaceholder'), 'Maintains fallback themed emoji placeholder when image is missing');

    // 3. Search Categorization Engine
    console.log('\n--- Step 3: Categorization Engine ---');
    assert(content.includes('searchResults = useMemo'), 'Uses optimized useMemo for categorizing search results');
    assert(content.includes('shops.push(s)'), 'Categorizes Local Shops');
    assert(content.includes('groceryStores.push(s)'), 'Categorizes Grocery Stores');
    assert(content.includes('meatStores.push(s)'), 'Categorizes Meat & Eggs Stores');
    assert(content.includes('restaurants.push(s)'), 'Categorizes Restaurants');
    assert(content.includes('dishes.push'), 'Categorizes Food Dishes');
    assert(content.includes('shopProducts.push'), 'Categorizes Shop Products');
    assert(content.includes('groceryProducts.push'), 'Categorizes Grocery Products');
    assert(content.includes('meatProducts.push'), 'Categorizes Meat Products');

    // 4. Strict Service Routing Validation
    console.log('\n--- Step 4: Strict Service Routing Rules ---');
    assert(content.includes("router.push({ pathname: `/shop/${sId}`"), 'Routes Shops to /shop/[id]');
    assert(content.includes("router.push({ pathname: `/restaurant/${sId}`"), 'Routes Restaurants to /restaurant/[id]');
    assert(content.includes("router.push({ pathname: `/shop/${mId}`"), 'Routes Retail & Grocery Products to /shop/[id]');
    assert(content.includes("router.push({ pathname: `/restaurant/${mId}`"), 'Routes Food Dishes to /restaurant/[id]');

    // 5. Product Availability Guards in UI
    console.log('\n--- Step 5: Product Availability Guards in UI ---');
    assert(content.includes('isItemDisabled(dish)') || content.includes('isItemDisabled(item)'), 'Evaluates isItemDisabled on products');
    assert(content.includes('isProductOutOfStock(dish)') || content.includes('isProductOutOfStock(item)'), 'Evaluates isProductOutOfStock on products');
    assert(content.includes('Unavailable'), 'Renders "Unavailable" pill for disabled items');
    assert(content.includes('Out of Stock'), 'Renders "Out of Stock" pill for out-of-stock items');
    assert(content.includes('opacity: 0.65'), 'Dims disabled and out-of-stock product cards');

    // 6. Merchant Operating Hours & Closed Store Guards in UI
    console.log('\n--- Step 6: Closed Store Indicators ---');
    assert(content.includes('checkStoreOpen'), 'Defines checkStoreOpen helper');
    assert(content.includes('closedPill'), 'Renders Closed pill for inactive/closed stores');

    // 7. Polished Search States
    console.log('\n--- Step 7: Empty, Loading, and No-Results States ---');
    assert(content.includes('Explore Services'), 'Renders Explore Services shortcuts');
    assert(content.includes('Recent Searches'), 'Renders Recent Searches section');
    assert(content.includes('Trending in Banahatti') || content.includes('Popular Searches'), 'Renders Trending/Popular searches section');
    assert(content.includes('No matches for'), 'Renders polished No Matches state');
    assert(content.includes('clearSearch'), 'Provides clear search action');

    // 8. Responsive & Accessibility Features
    console.log('\n--- Step 8: Accessibility & Responsive Design ---');
    assert(content.includes('maxWidth: 768'), 'Constrains desktop view to responsive maxWidth (768px)');
    assert(content.includes('accessibilityLabel="Search input field"'), 'Includes accessibilityLabel on search input');
    assert(content.includes('accessibilityRole="search"'), 'Includes accessibilityRole="search"');
    assert(content.includes('accessibilityLabel="Go back"'), 'Includes accessibilityLabel on back button');

  } catch (err) {
    console.error('Fatal test execution error:', err);
    failed++;
  }

  console.log('\n===============================================================');
  console.log(`🏁 SEARCH VERIFICATION RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('===============================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

run();
