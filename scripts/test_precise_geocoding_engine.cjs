const assert = require('assert');

// Precision scoring table for Google Geocoding types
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

// Unit Tests
console.log('--- Testing Result Selection by Precision Score ---');
const sampleGoogleResults = [
  {
    types: ['locality', 'political'],
    formatted_address: 'Banhatti, Karnataka 587311, India',
    address_components: [
      { long_name: 'Banhatti', short_name: 'Banhatti', types: ['locality', 'political'] },
      { long_name: 'Karnataka', short_name: 'KA', types: ['administrative_area_level_1', 'political'] },
      { long_name: '587311', short_name: '587311', types: ['postal_code'] },
    ],
  },
  {
    types: ['street_address'],
    formatted_address: '14, Main Road, Someshwar Nagar, Banhatti, Karnataka 587311, India',
    address_components: [
      { long_name: '14', short_name: '14', types: ['street_number'] },
      { long_name: 'Main Road', short_name: 'Main Rd', types: ['route'] },
      { long_name: 'Someshwar Nagar', short_name: 'Someshwar Nagar', types: ['sublocality_level_1', 'sublocality'] },
      { long_name: 'Banhatti', short_name: 'Banhatti', types: ['locality', 'political'] },
      { long_name: 'Bagalkote', short_name: 'Bagalkote', types: ['administrative_area_level_2', 'political'] },
      { long_name: 'Karnataka', short_name: 'KA', types: ['administrative_area_level_1', 'political'] },
      { long_name: '587311', short_name: '587311', types: ['postal_code'] },
    ],
  },
  {
    types: ['administrative_area_level_2', 'political'],
    formatted_address: 'Bagalkote, Karnataka, India',
    address_components: [
      { long_name: 'Bagalkote', short_name: 'Bagalkote', types: ['administrative_area_level_2', 'political'] },
    ],
  },
];

const best = selectBestGeocodingResult(sampleGoogleResults);
assert.strictEqual(best.types[0], 'street_address', 'Must select street_address over locality');
console.log('✓ PASS: selectBestGeocodingResult prioritized street_address over locality');

const comps = extractGoogleComponents(best, sampleGoogleResults);
const parsed = buildCleanAddress(comps, best.formatted_address);

console.log('\nParsed result:');
console.log('  formattedAddress:', parsed.formattedAddress);
console.log('  streetAddress:   ', parsed.streetAddress);
console.log('  area:            ', parsed.area);
console.log('  city:            ', parsed.city);
console.log('  pincode:         ', parsed.pincode);

assert.strictEqual(parsed.streetAddress, '14, Main Road');
assert.strictEqual(parsed.area, 'Someshwar Nagar');
assert.strictEqual(parsed.city, 'Banhatti');
assert.strictEqual(parsed.pincode, '587311');
assert.ok(!parsed.formattedAddress.includes('India'), 'Should strip trailing India cleanly');
assert.ok(!parsed.formattedAddress.includes('Near Asia'), 'Must NEVER include Near Asia');
console.log('✓ PASS: Address parsing and component extraction verified!');
