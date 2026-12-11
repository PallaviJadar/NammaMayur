const POI_TYPES = [
  'point_of_interest',
  'establishment',
  'place_of_worship',
  'hindu_temple',
  'temple',
  'church',
  'mosque',
  'school',
  'university',
  'college',
  'bus_station',
  'transit_station',
  'train_station',
  'hospital',
  'pharmacy',
  'shopping_mall',
  'supermarket',
  'premise',
  'subpremise',
  'building',
  'store',
  'food',
  'restaurant',
  'park',
  'tourist_attraction',
  'gas_station',
  'bank'
];

function deduplicateTokens(tokens) {
  const seen = [];
  for (const token of tokens) {
    if (!token || typeof token !== 'string') continue;
    const clean = token.trim();
    if (!clean) continue;
    const lower = clean.toLowerCase();
    if (!seen.some((s) => s.toLowerCase() === lower)) {
      seen.push(clean);
    }
  }
  return seen;
}

function extractGoogleComponents(result, allResults = []) {
  const getComponent = (types, preferShort = false) => {
    const typeList = Array.isArray(types) ? types : [types];
    const comp = result?.address_components?.find((c) =>
      c.types.some((t) => typeList.includes(t))
    );
    if (comp) return preferShort ? comp.short_name : comp.long_name;
    for (const r of allResults) {
      const fallback = r?.address_components?.find((c) =>
        c.types.some((t) => typeList.includes(t))
      );
      if (fallback) return preferShort ? fallback.short_name : fallback.long_name;
    }
    return '';
  };

  // Find explicit POI / Landmark name
  let poiName = getComponent(POI_TYPES);
  if (!poiName) {
    for (const r of allResults) {
      if (r?.name && typeof r.name === 'string') {
        poiName = r.name;
        break;
      }
      if (r?.types?.some((t) => POI_TYPES.includes(t)) && r.formatted_address) {
        const firstSegment = r.formatted_address.split(',')[0]?.trim();
        if (
          firstSegment &&
          !firstSegment.includes('+') && // Not a plus code
          !firstSegment.match(/^\d+$/) // Not just a number
        ) {
          poiName = firstSegment;
          break;
        }
      }
    }
  }

  return {
    streetNumber: getComponent('street_number'),
    route: getComponent('route'),
    premise: getComponent(['premise', 'subpremise', 'building']),
    subpremise: getComponent('subpremise'),
    poi: poiName,
    neighborhood: getComponent('neighborhood'),
    sublocality3: getComponent('sublocality_level_3'),
    sublocality2: getComponent('sublocality_level_2'),
    sublocality1: getComponent('sublocality_level_1'),
    sublocality: getComponent('sublocality'),
    locality: getComponent(['locality', 'postal_town', 'village']),
    postalTown: getComponent('postal_town'),
    adminArea3: getComponent('administrative_area_level_3'),
    district: getComponent('administrative_area_level_2'),
    state: getComponent('administrative_area_level_1'),
    pincode: getComponent('postal_code'),
    country: getComponent('country'),
  };
}

function buildCleanAddress(components, rawFormattedAddress) {
  const {
    streetNumber,
    route,
    premise,
    subpremise,
    poi,
    neighborhood,
    sublocality3,
    sublocality2,
    sublocality1,
    sublocality,
    locality,
    postalTown,
    adminArea3,
    district,
    state,
    pincode,
  } = components;

  // 1. Determine landmark
  const landmarkCandidate = poi || premise || subpremise || '';
  const landmark = landmarkCandidate.trim();

  // 2. Determine street / route
  const streetParts = [];
  if (streetNumber && route) {
    streetParts.push(`${streetNumber}, ${route}`);
  } else if (route) {
    streetParts.push(route);
  } else if (streetNumber) {
    streetParts.push(streetNumber);
  } else if (premise && premise.toLowerCase() !== landmark.toLowerCase()) {
    streetParts.push(premise);
  }

  const streetAddress = deduplicateTokens(streetParts).join(', ');

  // 3. Determine sublocality / area
  const areaCandidates = [neighborhood, sublocality3, sublocality2, sublocality1, sublocality];
  const areaTokens = deduplicateTokens(areaCandidates).filter(
    (a) =>
      a.toLowerCase() !== streetAddress.toLowerCase() &&
      a.toLowerCase() !== landmark.toLowerCase()
  );
  const area = areaTokens.join(', ');

  // 4. Locality
  const effectiveLocality = locality || postalTown || sublocality1 || adminArea3 || '';

  // 5. City
  const city = locality || postalTown || adminArea3 || district || area || '';

  // 6. Build displayAddress
  const displaySegments = [];
  if (landmark) {
    displaySegments.push(landmark);
  }
  if (streetAddress && streetAddress.toLowerCase() !== landmark.toLowerCase()) {
    displaySegments.push(streetAddress);
  }
  if (area && area.toLowerCase() !== effectiveLocality.toLowerCase()) {
    displaySegments.push(area);
  }
  if (effectiveLocality) {
    displaySegments.push(effectiveLocality);
  }
  if (state) {
    displaySegments.push(state);
  }

  const cleanDisplaySegments = deduplicateTokens(displaySegments);
  let displayAddress = cleanDisplaySegments.join(', ');

  if ((!displayAddress || cleanDisplaySegments.length <= 1) && rawFormattedAddress) {
    displayAddress = rawFormattedAddress.replace(/, India$/i, '').trim();
  }

  if (pincode && !displayAddress.includes(pincode)) {
    displayAddress = `${displayAddress} - ${pincode}`;
  }

  // 7. Build fullAddress
  const fullSegments = [];
  if (landmark) {
    fullSegments.push(landmark);
  }
  if (streetAddress && streetAddress.toLowerCase() !== landmark.toLowerCase()) {
    fullSegments.push(streetAddress);
  }
  if (area && area.toLowerCase() !== effectiveLocality.toLowerCase()) {
    fullSegments.push(area);
  }
  if (effectiveLocality) {
    fullSegments.push(effectiveLocality);
  }
  if (district && district.toLowerCase() !== effectiveLocality.toLowerCase()) {
    fullSegments.push(district);
  }
  if (state) {
    fullSegments.push(state);
  }

  const cleanFullSegments = deduplicateTokens(fullSegments);
  let fullAddress = cleanFullSegments.join(', ');

  if ((!fullAddress || cleanFullSegments.length <= 1) && rawFormattedAddress) {
    fullAddress = rawFormattedAddress.replace(/, India$/i, '').trim();
  }

  if (pincode && !fullAddress.includes(pincode)) {
    fullAddress = `${fullAddress} - ${pincode}`;
  }

  return {
    displayAddress,
    fullAddress,
    formattedAddress: fullAddress || displayAddress,
    address: displayAddress || fullAddress,
    streetAddress: streetAddress || area || effectiveLocality || 'Current Location',
    area: area || effectiveLocality || district || '',
    landmark,
    premise: premise || landmark || '',
    route: route || '',
    locality: effectiveLocality,
    city,
    district: district || '',
    state: state || '',
    pincode: pincode || '',
  };
}

// Test cases
const testCases = [
  {
    name: 'Maddi Hanuman Temple',
    results: [
      {
        formatted_address: 'Maddi Hanuman temple, Mahalingpur Road, Akkimaradi, Karnataka 587312, India',
        types: ['place_of_worship', 'point_of_interest', 'establishment'],
        address_components: [
          { long_name: 'Maddi Hanuman temple', short_name: 'Maddi Hanuman temple', types: ['place_of_worship', 'establishment'] },
          { long_name: 'Mahalingpur Road', short_name: 'Mahalingpur Rd', types: ['route'] },
          { long_name: 'Akkimaradi', short_name: 'Akkimaradi', types: ['locality', 'political'] },
          { long_name: 'Bagalkote', short_name: 'Bagalkote', types: ['administrative_area_level_2', 'political'] },
          { long_name: 'Karnataka', short_name: 'KA', types: ['administrative_area_level_1', 'political'] },
          { long_name: '587312', short_name: '587312', types: ['postal_code'] }
        ]
      }
    ]
  },
  {
    name: 'Banhatti Bus Stand',
    results: [
      {
        formatted_address: 'Banhatti Bus Stand, Bus Stand Road, Rabkavi Banhatti, Karnataka 587311, India',
        types: ['bus_station', 'transit_station', 'point_of_interest', 'establishment'],
        address_components: [
          { long_name: 'Banhatti Bus Stand', short_name: 'Banhatti Bus Stand', types: ['bus_station', 'establishment'] },
          { long_name: 'Bus Stand Road', short_name: 'Bus Stand Rd', types: ['route'] },
          { long_name: 'Rabkavi Banhatti', short_name: 'Rabkavi Banhatti', types: ['locality', 'political'] },
          { long_name: 'Karnataka', short_name: 'KA', types: ['administrative_area_level_1', 'political'] },
          { long_name: '587311', short_name: '587311', types: ['postal_code'] }
        ]
      }
    ]
  },
  {
    name: 'Rabkavi Bus Stand',
    results: [
      {
        formatted_address: 'Rabkavi Bus Stand, Bus Stand Circle, Rabkavi, Rabkavi Banhatti, Karnataka 587314, India',
        types: ['bus_station', 'transit_station', 'point_of_interest', 'establishment'],
        address_components: [
          { long_name: 'Rabkavi Bus Stand', short_name: 'Rabkavi Bus Stand', types: ['bus_station', 'establishment'] },
          { long_name: 'Bus Stand Circle', short_name: 'Bus Stand Circle', types: ['route'] },
          { long_name: 'Rabkavi', short_name: 'Rabkavi', types: ['sublocality_level_1', 'sublocality'] },
          { long_name: 'Rabkavi Banhatti', short_name: 'Rabkavi Banhatti', types: ['locality', 'political'] },
          { long_name: 'Karnataka', short_name: 'KA', types: ['administrative_area_level_1', 'political'] },
          { long_name: '587314', short_name: '587314', types: ['postal_code'] }
        ]
      }
    ]
  },
  {
    name: 'SRA College',
    results: [
      {
        formatted_address: 'SRA College, Vidyagiri Road, Navanagar, Rabkavi Banhatti, Karnataka 587311, India',
        types: ['school', 'point_of_interest', 'establishment'],
        address_components: [
          { long_name: 'SRA College', short_name: 'SRA College', types: ['school', 'establishment'] },
          { long_name: 'Vidyagiri Road', short_name: 'Vidyagiri Rd', types: ['route'] },
          { long_name: 'Navanagar', short_name: 'Navanagar', types: ['sublocality_level_1', 'sublocality'] },
          { long_name: 'Rabkavi Banhatti', short_name: 'Rabkavi Banhatti', types: ['locality', 'political'] },
          { long_name: 'Karnataka', short_name: 'KA', types: ['administrative_area_level_1', 'political'] },
          { long_name: '587311', short_name: '587311', types: ['postal_code'] }
        ]
      }
    ]
  },
  {
    name: 'Teradal Bus Stand',
    results: [
      {
        formatted_address: 'Teradal Bus Stand, Main Road, Teradal, Karnataka 587315, India',
        types: ['bus_station', 'transit_station', 'point_of_interest', 'establishment'],
        address_components: [
          { long_name: 'Teradal Bus Stand', short_name: 'Teradal Bus Stand', types: ['bus_station', 'establishment'] },
          { long_name: 'Main Road', short_name: 'Main Rd', types: ['route'] },
          { long_name: 'Teradal', short_name: 'Teradal', types: ['locality', 'political'] },
          { long_name: 'Karnataka', short_name: 'KA', types: ['administrative_area_level_1', 'political'] },
          { long_name: '587315', short_name: '587315', types: ['postal_code'] }
        ]
      }
    ]
  },
  {
    name: 'Residential House (No Landmark)',
    results: [
      {
        formatted_address: 'House #42, Gandhi Galli, Navanagar, Rabkavi Banhatti, Karnataka 587311, India',
        types: ['street_address'],
        address_components: [
          { long_name: '42', short_name: '42', types: ['street_number'] },
          { long_name: 'Gandhi Galli', short_name: 'Gandhi Galli', types: ['route'] },
          { long_name: 'Navanagar', short_name: 'Navanagar', types: ['sublocality_level_1', 'sublocality'] },
          { long_name: 'Rabkavi Banhatti', short_name: 'Rabkavi Banhatti', types: ['locality', 'political'] },
          { long_name: 'Karnataka', short_name: 'KA', types: ['administrative_area_level_1', 'political'] },
          { long_name: '587311', short_name: '587311', types: ['postal_code'] }
        ]
      }
    ]
  }
];

console.log('Running test cases:\n');
testCases.forEach((tc) => {
  const comps = extractGoogleComponents(tc.results[0], tc.results);
  const addr = buildCleanAddress(comps, tc.results[0].formatted_address);
  console.log(`==================== ${tc.name} ====================`);
  console.log('displayAddress:', addr.displayAddress);
  console.log('fullAddress:   ', addr.fullAddress);
  console.log('landmark:      ', addr.landmark || '(none)');
  console.log('route:         ', addr.route || '(none)');
  console.log('locality:      ', addr.locality);
  console.log('pincode:       ', addr.pincode);
  console.log();
});
