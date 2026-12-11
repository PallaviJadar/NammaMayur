const { reverseGeocodeCoords, getGoogleMapsUrl } = require('../packages/shared/services/geocodingService');

async function testGeocoding() {
  console.log('Testing reverse geocoding for Banahatti coordinates (16.4800, 75.1200)...');
  const result = await reverseGeocodeCoords(16.4800, 75.1200);
  console.log('Geocoding Result:', result);
  console.log('Google Maps URL:', getGoogleMapsUrl(16.4800, 75.1200));

  if (result.streetAddress && result.area && result.pincode) {
    console.log('✓ Reverse geocoding test passed!');
  } else {
    console.error('❌ Missing fields in reverse geocoding result');
  }
}

testGeocoding().catch(console.error);
