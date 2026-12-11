const path = require('path');
const geocodingService = require(path.join(__dirname, '../packages/shared/services/geocodingService.js'));

async function test() {
  const lat = 16.339705;
  const lng = 75.136447;
  console.log(`Testing reverse geocoding for Maddi Hanuman Temple (${lat}, ${lng})...`);
  const res = await geocodingService.reverseGeocodeCoords(lat, lng);
  console.log('Result:', JSON.stringify(res, null, 2));
}

test();
