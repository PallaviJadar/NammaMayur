const https = require('https');

// Scoring table for Google Geocoding types
const TYPE_PRECISION_SCORES = {
  street_address: 100,
  premise: 90,
  subpremise: 90,
  point_of_interest: 85,
  establishment: 85,
  intersection: 80,
  route: 75,
  neighborhood: 65,
  sublocality_level_2: 60,
  sublocality_level_1: 55,
  sublocality: 50,
  locality: 35,
  postal_town: 35,
  postal_code: 30,
  administrative_area_level_2: 20,
  administrative_area_level_1: 10,
  country: 5,
  plus_code: 15,
};

function scoreGeocodeResult(result) {
  if (!result || !Array.isArray(result.types)) return 0;
  let maxScore = 0;
  for (const type of result.types) {
    const score = TYPE_PRECISION_SCORES[type] || 0;
    if (score > maxScore) {
      maxScore = score;
    }
  }
  const hasStreet = result.address_components?.some(
    (c) => c.types.includes('route') || c.types.includes('street_number')
  );
  if (hasStreet) maxScore += 5;
  return maxScore;
}

function selectBestGeocodingResult(results) {
  if (!Array.isArray(results) || results.length === 0) return null;
  let bestResult = results[0];
  let bestScore = scoreGeocodeResult(bestResult);

  for (let i = 1; i < results.length; i++) {
    const r = results[i];
    const score = scoreGeocodeResult(r);
    if (score > bestScore) {
      bestScore = score;
      bestResult = r;
    }
  }
  return bestResult;
}

function extractGoogleComponents(result, allResults = []) {
  const getComponent = (type, preferShort = false) => {
    const comp = result?.address_components?.find((c) => c.types.includes(type));
    if (comp) return preferShort ? comp.short_name : comp.long_name;
    for (const r of allResults) {
      const fallback = r?.address_components?.find((c) => c.types.includes(type));
      if (fallback) return preferShort ? fallback.short_name : fallback.long_name;
    }
    return '';
  };

  return {
    streetNumber: getComponent('street_number'),
    route: getComponent('route'),
    premise: getComponent('premise'),
    subpremise: getComponent('subpremise'),
    poi: getComponent('point_of_interest') || getComponent('establishment'),
    neighborhood: getComponent('neighborhood'),
    sublocality2: getComponent('sublocality_level_2'),
    sublocality1: getComponent('sublocality_level_1'),
    sublocality: getComponent('sublocality'),
    locality: getComponent('locality') || getComponent('postal_town'),
    district: getComponent('administrative_area_level_2'),
    state: getComponent('administrative_area_level_1'),
    pincode: getComponent('postal_code'),
    country: getComponent('country'),
  };
}

function deduplicateTokens(tokens) {
  const seen = [];
  for (const token of tokens) {
    if (!token || typeof token !== 'string') continue;
    const clean = token.trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (!seen.some((s) => s.toLowerCase() === lower || s.toLowerCase().includes(lower))) {
      seen.push(clean);
    }
  }
  return seen;
}

function buildCleanAddress(components, rawFormattedAddress) {
  const {
    streetNumber,
    route,
    premise,
    subpremise,
    poi,
    neighborhood,
    sublocality2,
    sublocality1,
    sublocality,
    locality,
    district,
    state,
    pincode,
  } = components;

  const rawSegments = [];

  if (subpremise) rawSegments.push(subpremise);
  if (premise) rawSegments.push(premise);
  if (poi) rawSegments.push(poi);

  if (streetNumber && route) {
    rawSegments.push(`${streetNumber}, ${route}`);
  } else if (route) {
    rawSegments.push(route);
  } else if (streetNumber) {
    rawSegments.push(streetNumber);
  }

  rawSegments.push(neighborhood, sublocality2, sublocality1, sublocality);

  if (locality) rawSegments.push(locality);
  if (district && district.toLowerCase() !== locality.toLowerCase()) rawSegments.push(district);
  if (state) rawSegments.push(state);

  const cleanSegments = deduplicateTokens(rawSegments);
  let formatted = cleanSegments.join(', ');

  if ((!formatted || cleanSegments.length <= 1) && rawFormattedAddress) {
    formatted = rawFormattedAddress.replace(/, India$/i, '').trim();
  }

  if (pincode && !formatted.includes(pincode)) {
    formatted = `${formatted} - ${pincode}`;
  }

  // Derive streetAddress
  const streetTokens = deduplicateTokens([
    subpremise,
    premise,
    poi,
    streetNumber && route ? `${streetNumber}, ${route}` : route || streetNumber,
  ]);

  let streetAddress = streetTokens.join(', ');
  if (!streetAddress) {
    streetAddress = neighborhood || sublocality1 || sublocality || locality || district || 'Current Location';
  }

  // Derive area
  const areaRaw = deduplicateTokens([neighborhood, sublocality2, sublocality1, sublocality]);
  const areaTokens = areaRaw.filter((a) => !streetAddress.toLowerCase().includes(a.toLowerCase()));
  let area = areaTokens.join(', ') || locality || district || 'Unknown Area';

  const city = locality || district || area;

  return {
    formattedAddress: formatted,
    streetAddress,
    area,
    city,
    pincode: pincode || '',
  };
}

function fetchJson(url, headers = {}) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers: { 'User-Agent': 'NammaMayur-App/1.0', ...headers } }, (res) => {
      let data = '';
      res.on('data', (chunk) => (data += chunk));
      res.on('end', () => {
        try {
          resolve(JSON.parse(data));
        } catch (e) {
          resolve(null);
        }
      });
    }).on('error', reject);
  });
}

async function reverseGeocodeWithNominatim(lat, lng) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1`;
    const data = await fetchJson(url);
    if (!data || !data.address) return null;

    const addr = data.address;
    const streetNumber = addr.house_number || '';
    const route = addr.road || addr.pedestrian || addr.street || addr.footway || '';
    const premise = addr.building || addr.amenity || addr.leisure || addr.shop || '';
    const neighborhood = addr.neighbourhood || addr.suburb || addr.residential || '';
    const sublocality = addr.hamlet || addr.quarter || '';
    const locality = addr.village || addr.town || addr.city || addr.municipality || '';
    const district = (addr.county || addr.state_district || '').replace(/\s*(taluku|taluk|district)\s*/gi, '').trim();
    const state = addr.state || '';
    const pincode = addr.postcode || '';

    const components = {
      streetNumber,
      route,
      premise,
      subpremise: '',
      poi: '',
      neighborhood,
      sublocality2: '',
      sublocality1: sublocality,
      sublocality,
      locality,
      district,
      state,
      pincode,
      country: addr.country || 'India',
    };

    const parsed = buildCleanAddress(components, data.display_name);
    return {
      success: true,
      ...parsed,
      latitude: lat,
      longitude: lng,
      source: 'nominatim',
    };
  } catch (err) {
    return null;
  }
}

async function run() {
  const testPoints = [
    { name: 'User Example (Mudalgi / Itanala)', lat: 16.375717, lng: 74.976869 },
    { name: 'Banhatti Town Center', lat: 16.3465, lng: 75.1234 },
    { name: 'Rabkavi Market', lat: 16.3390, lng: 75.1140 },
    { name: 'Mayur Heights Main Road', lat: 16.3478, lng: 75.1234 },
    { name: 'Belagavi City Center', lat: 15.8497, lng: 74.4977 },
    { name: 'Bangalore MG Road', lat: 12.9756, lng: 77.6066 },
    { name: 'Rural Outskirts (Halingali)', lat: 16.3820, lng: 75.1450 },
  ];

  console.log('================================================================');
  console.log('  TESTING PRECISE REVERSE GEOCODING ACROSS MULTIPLE COORDINATES ');
  console.log('================================================================\n');

  for (const pt of testPoints) {
    console.log(`\n▶ Location: ${pt.name} (${pt.lat}, ${pt.lng})`);
    const res = await reverseGeocodeWithNominatim(pt.lat, pt.lng);
    if (res) {
      console.log(`  Formatted Address: "${res.formattedAddress}"`);
      console.log(`  Street Address:    "${res.streetAddress}"`);
      console.log(`  Area:              "${res.area}"`);
      console.log(`  City:              "${res.city}"`);
      console.log(`  Pincode:           "${res.pincode}"`);
      console.log(`  Source:            ${res.source}`);

      // Quality assertions
      if (res.formattedAddress.includes('Near Asia')) {
        console.error('  [ERROR]: Found "Near Asia" artifact!');
      }
      if (res.formattedAddress.includes('undefined')) {
        console.error('  [ERROR]: Found "undefined" in address string!');
      }
    } else {
      console.log('  No geocode result obtained.');
    }
  }
}

run();
