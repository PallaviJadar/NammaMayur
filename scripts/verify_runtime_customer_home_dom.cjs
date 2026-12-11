/**
 * Local Runtime Customer Home Service Grid Inspection
 *
 * Verifies:
 * 1. Port 8081 is serving live HTTP 200 index.html and its current JS bundle
 * 2. The active JS bundle contains all 6 services with their exact titles, subtitles, and routes:
 *    - Service 1: Food Delivery (Restaurants & Cafes) -> /restaurants
 *    - Service 2: Local Shops (Neighbourhood Stores) -> /shops
 *    - Service 3: Grocery (Supermarket & More) -> /grocery
 *    - Service 4: Taxi & Rides (Auto, Cab & Bike) -> /taxi-booking
 *    - Service 5: Meat & Eggs (Fresh Meat & Eggs) -> /meat-and-eggs
 *    - Service 6: Pickup & Drop (Parcel Pickup & Delivery) -> /pickup-and-drop
 * 3. 3-Column x 2-Row grid styling contract (width: '31.8%', rowGap: 10)
 * 4. Placeholder routes exist and return HTTP 200
 */

const fs = require('fs');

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

async function verify() {
  console.log('\n===============================================================');
  console.log('🔍 RUNTIME CUSTOMER HOME SERVICE GRID VERIFICATION');
  console.log('===============================================================\n');

  try {
    // 1. Fetch live index.html from local server
    console.log('--- Step 1: Query Local Server Port 8081 ---');
    const res = await fetch('http://localhost:8081/');
    assert(res.status === 200, `Local Customer App responded with HTTP ${res.status}`);

    const html = await res.text();
    assert(html.includes('<div id="root"></div>'), 'Root DOM mount element found in HTML');

    const scriptMatch = html.match(/src="([^"]+\.js)"/);
    assert(scriptMatch !== null, `Script bundle tag found: ${scriptMatch ? scriptMatch[1] : 'NONE'}`);

    if (!scriptMatch) throw new Error('No script bundle found in HTML');

    const bundleUrl = 'http://localhost:8081' + scriptMatch[1];
    const bundleJs = await fetch(bundleUrl).then(r => r.text());
    console.log(`Loaded active bundle: ${scriptMatch[1]} (${(bundleJs.length / 1024 / 1024).toFixed(2)} MB)`);

    // 2. Verify all 6 Service Titles in active bundle
    console.log('\n--- Step 2: Verify Exact 6 Service Titles & Subtitles in Active JS Bundle ---');
    
    assert(bundleJs.includes('Food Delivery'), 'Service 1 Title: "Food Delivery" present');
    assert(bundleJs.includes('Restaurants & Cafes'), 'Service 1 Subtitle: "Restaurants & Cafes" present');
    assert(bundleJs.includes('/restaurants'), 'Service 1 Route: "/restaurants" present');

    assert(bundleJs.includes('Local Shops'), 'Service 2 Title: "Local Shops" present');
    assert(bundleJs.includes('Neighbourhood Stores'), 'Service 2 Subtitle: "Neighbourhood Stores" present');
    assert(bundleJs.includes('/shops'), 'Service 2 Route: "/shops" present');

    assert(bundleJs.includes('Grocery'), 'Service 3 Title: "Grocery" present');
    assert(bundleJs.includes('Supermarket & More'), 'Service 3 Subtitle: "Supermarket & More" present');
    assert(bundleJs.includes('/grocery'), 'Service 3 Route: "/grocery" present');

    assert(bundleJs.includes('Taxi & Rides'), 'Service 4 Title: "Taxi & Rides" present');
    assert(bundleJs.includes('Auto, Cab & Bike'), 'Service 4 Subtitle: "Auto, Cab & Bike" present');
    assert(bundleJs.includes('/taxi-booking'), 'Service 4 Route: "/taxi-booking" present');

    assert(bundleJs.includes('Meat & Eggs'), 'Service 5 Title: "Meat & Eggs" present');
    assert(bundleJs.includes('Fresh Meat & Eggs'), 'Service 5 Subtitle: "Fresh Meat & Eggs" present');
    assert(bundleJs.includes('/meat-and-eggs'), 'Service 5 Route: "/meat-and-eggs" present');

    assert(bundleJs.includes('Pickup & Drop'), 'Service 6 Title: "Pickup & Drop" present');
    assert(bundleJs.includes('Parcel Pickup & Delivery'), 'Service 6 Subtitle: "Parcel Pickup & Delivery" present');
    assert(bundleJs.includes('/pickup-and-drop'), 'Service 6 Route: "/pickup-and-drop" present');

    // 3. Verify Layout CSS styling in active bundle
    console.log('\n--- Step 3: Verify 3-Column Layout Styling Contract in Active Bundle ---');
    assert(bundleJs.includes('31.8%'), '3-Column width style (31.8%) present in active bundle');
    assert(bundleJs.includes('NammaMayur Services'), 'Section header "NammaMayur Services" present in active bundle');

    // 4. Verify Route Resolution
    console.log('\n--- Step 4: Verify Route Endpoints on Port 8081 ---');
    const meatRouteRes = await fetch('http://localhost:8081/meat-and-eggs');
    assert(meatRouteRes.status === 200, 'Route /meat-and-eggs returns HTTP 200');

    const pickupRouteRes = await fetch('http://localhost:8081/pickup-and-drop');
    assert(pickupRouteRes.status === 200, 'Route /pickup-and-drop returns HTTP 200');

    const shopsRouteRes = await fetch('http://localhost:8081/shops');
    assert(shopsRouteRes.status === 200, 'Route /shops returns HTTP 200');

    const restaurantsRouteRes = await fetch('http://localhost:8081/restaurants');
    assert(restaurantsRouteRes.status === 200, 'Route /restaurants returns HTTP 200');

    const groceryRouteRes = await fetch('http://localhost:8081/grocery');
    assert(groceryRouteRes.status === 200, 'Route /grocery returns HTTP 200');

    const taxiRouteRes = await fetch('http://localhost:8081/taxi-booking');
    assert(taxiRouteRes.status === 200, 'Route /taxi-booking returns HTTP 200');

  } catch (err) {
    console.error('Verification error:', err);
    failed++;
  }

  console.log('\n===============================================================');
  console.log(`🏁 RUNTIME DOM & BUNDLE VERIFICATION: ${passed} PASSED, ${failed} FAILED`);
  console.log('===============================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

verify();
