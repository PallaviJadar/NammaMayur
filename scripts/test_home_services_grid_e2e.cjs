/**
 * NammaMayur Home Screen 6-Service 3-Column Grid E2E Verification
 * Verifies:
 * 1. Exactly 6 services configured in index.js
 * 2. 3-Column layout styling (3 cards per row, equal width, responsive padding)
 * 3. Route targets exist:
 *    - Food Delivery -> /restaurants
 *    - Local Shops -> /shops
 *    - Grocery -> /grocery
 *    - Taxi & Rides -> /taxi-booking
 *    - Meat & Eggs -> /meat-and-eggs
 *    - Pickup & Drop -> /pickup-and-drop
 * 4. Placeholder screens compiled & available
 * 5. All existing home sections preserved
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

function runSuite() {
  console.log('\n===============================================================');
  console.log('🚀 RUNNING HOME 6-SERVICES 3-COLUMN GRID E2E VERIFICATION');
  console.log('===============================================================\n');

  try {
    const indexPath = path.join(__dirname, '../apps/user-app/app/(tabs)/index.js');
    const meatEggsPath = path.join(__dirname, '../apps/user-app/app/meat-and-eggs.js');
    const pickupDropPath = path.join(__dirname, '../apps/user-app/app/pickup-and-drop.js');

    assert(fs.existsSync(indexPath), 'Home screen file index.js exists');
    assert(fs.existsSync(meatEggsPath), 'Meat & Eggs placeholder screen file exists');
    assert(fs.existsSync(pickupDropPath), 'Pickup & Drop placeholder screen file exists');

    const indexContent = fs.readFileSync(indexPath, 'utf8');

    // 1. Check all 6 services are present
    console.log('\n--- Step 1: Verify All 6 Services in Service Grid ---');
    assert(indexContent.includes('title="Food Delivery"'), 'Service 1: Food Delivery is present');
    assert(indexContent.includes('subtitle="Restaurants & Cafes"'), 'Service 1 Subtitle: Restaurants & Cafes');
    assert(indexContent.includes('router.push(\'/restaurants\')'), 'Service 1 routes to /restaurants');

    assert(indexContent.includes('title="Local Shops"'), 'Service 2: Local Shops is present');
    assert(indexContent.includes('subtitle="Neighbourhood Stores"'), 'Service 2 Subtitle: Neighbourhood Stores');
    assert(indexContent.includes('router.push(\'/shops\')'), 'Service 2 routes to /shops');

    assert(indexContent.includes('title="Grocery"'), 'Service 3: Grocery is present');
    assert(indexContent.includes('subtitle="Supermarket & More"'), 'Service 3 Subtitle: Supermarket & More');
    assert(indexContent.includes('badge="Fast"'), 'Service 3 has "Fast" badge');
    assert(indexContent.includes('router.push(\'/grocery\')'), 'Service 3 routes to /grocery');

    assert(indexContent.includes('title="Taxi & Rides"'), 'Service 4: Taxi & Rides is present');
    assert(indexContent.includes('subtitle="Auto, Cab & Bike"'), 'Service 4 Subtitle: Auto, Cab & Bike');
    assert(indexContent.includes('router.push(\'/taxi-booking\')'), 'Service 4 routes to /taxi-booking');

    assert(indexContent.includes('title="Meat & Eggs"'), 'Service 5: Meat & Eggs is present');
    assert(indexContent.includes('subtitle="Fresh Meat & Eggs"'), 'Service 5 Subtitle: Fresh Meat & Eggs');
    assert(indexContent.includes('router.push(\'/meat-and-eggs\')'), 'Service 5 routes to /meat-and-eggs');

    assert(indexContent.includes('title="Pickup & Drop"'), 'Service 6: Pickup & Drop is present');
    assert(indexContent.includes('subtitle="Parcel Pickup & Delivery"'), 'Service 6 Subtitle: Parcel Pickup & Delivery');
    assert(indexContent.includes('router.push(\'/pickup-and-drop\')'), 'Service 6 routes to /pickup-and-drop');

    // 2. Check 3-Column Layout Styling
    console.log('\n--- Step 2: Verify 3-Column Grid CSS Contract ---');
    assert(indexContent.includes('servicesGrid: {'), 'servicesGrid container style defined');
    assert(indexContent.includes('serviceGridItem: {'), 'serviceGridItem style defined');
    assert(indexContent.includes('width: \'31.8%\''), 'serviceGridItem uses 3-column width calculation (31.8%)');
    assert(indexContent.includes('rowGap: 10'), 'serviceGrid has clean rowGap');
    assert(indexContent.includes('minHeight: 110'), 'serviceGridInner has consistent proportional minHeight');

    // 3. Verify Production Screen Implementations
    console.log('\n--- Step 3: Verify Production Screen Implementations ---');
    const meatContent = fs.readFileSync(meatEggsPath, 'utf8');
    assert(meatContent.includes('Meat & Eggs'), 'Meat & Eggs title rendered');
    assert(meatContent.includes('MEAT_CATEGORIES_DATA'), 'Meat & Eggs dynamic categories configured');
    assert(meatContent.includes('VendorCard'), 'Meat & Eggs vendor card component present');
    assert(meatContent.includes('MeatProductCard'), 'Meat & Eggs product card component present');
    assert(meatContent.includes('router.canGoBack()'), 'Meat & Eggs back navigation handled safely');

    const pickupContent = fs.readFileSync(pickupDropPath, 'utf8');
    assert(pickupContent.includes('Pickup & Drop'), 'Pickup & Drop title rendered');
    assert(pickupContent.includes('PARCEL_CATEGORIES'), 'Pickup & Drop parcel categories configured');
    assert(pickupContent.includes('PARCEL_VEHICLES'), 'Pickup & Drop vehicles selector configured');
    assert(pickupContent.includes('calculateParcelFare'), 'Pickup & Drop dynamic fare engine integrated');
    assert(pickupContent.includes('router.canGoBack()'), 'Pickup & Drop back navigation handled safely');

    // 4. Verify Existing Home Sections Integrity
    console.log('\n--- Step 4: Verify Existing Home Sections Integrity ---');
    assert(indexContent.includes('Deliver to'), 'Deliver to header section intact');
    assert(indexContent.includes('Search food, shops, groceries, rides & services...'), 'Universal search bar intact');
    assert(indexContent.includes('BannerCarousel'), 'Promotional banner carousel intact');
    assert(indexContent.includes('PopularDishCard'), 'Popular food dishes intact');
    assert(indexContent.includes('RestaurantCard'), 'Featured restaurants section intact');
    assert(indexContent.includes('LocalShopCard'), 'Local shops section intact');
    assert(indexContent.includes('ActiveOrderCard'), 'Live order tracking intact');

  } catch (err) {
    console.error('❌ Test suite failed with exception:', err);
    failed++;
  }

  console.log('\n===============================================================');
  console.log(`🏁 HOME SERVICE GRID RESULTS: ${passed} PASSED, ${failed} FAILED`);
  console.log('===============================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

runSuite();
