/**
 * Reverse & Forward Geocoding Service for NammaMayur
 * Converts GPS Coordinates (latitude, longitude) into rich, precise, delivery-friendly Indian address fields.
 * Supports:
 * 1. Google Maps In-Browser Geocoder (when Google Maps SDK is loaded on Web)
 * 2. High-Precision Structured OpenStreetMap Nominatim with full addressdetails mapping
 * 3. Sanitized BigDataCloud Reverse Geocoder (noise filtered)
 * 4. Rich Delivery Address Parsing (Premise / POI, Road / Route, Sublocality / Area, Locality, District, State, Pincode)
 * 5. Structured Delivery Payload (displayAddress, fullAddress, streetAddress, area, landmark, locality, city, district, state, pincode)
 */

let Platform = null;
try {
  Platform = require('react-native').Platform;
} catch (e) {}

// Precision scoring weights for Google Geocoding result types
const GOOGLE_TYPE_SCORES = {
  street_address: 105,
  premise: 95,
  subpremise: 95,
  point_of_interest: 90,
  establishment: 92,
  place_of_worship: 92,
  hindu_temple: 92,
  school: 92,
  bus_station: 92,
  transit_station: 92,
  intersection: 85,
  route: 80,
  neighborhood: 70,
  sublocality_level_3: 65,
  sublocality_level_2: 60,
  sublocality_level_1: 55,
  sublocality: 50,
  locality: 40,
  postal_town: 40,
  postal_code: 35,
  administrative_area_level_3: 30,
  administrative_area_level_2: 20,
  administrative_area_level_1: 10,
  country: 5,
  plus_code: 15,
};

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
  'bank',
];

/**
 * Computes precision score for a single Google Geocoding result
 */
function scoreGeocodeResult(result) {
  if (!result || !Array.isArray(result.types)) return 0;
  let maxScore = 0;
  for (const type of result.types) {
    const score = GOOGLE_TYPE_SCORES[type] || 0;
    if (score > maxScore) {
      maxScore = score;
    }
  }
  const hasStreet = result.address_components?.some(
    (c) => c.types.includes('route') || c.types.includes('street_number')
  );
  if (hasStreet) maxScore += 5;

  const hasPoi =
    result.address_components?.some((c) =>
      c.types.some((t) => POI_TYPES.includes(t))
    ) || result.types?.some((t) => POI_TYPES.includes(t));
  if (hasPoi) maxScore += 10;

  return maxScore;
}

/**
 * Selects the most precise and specific result from an array of Google Geocoding results
 */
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

/**
 * Extracts structured address components from the selected Google result with fallbacks across all results
 */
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

  // Find explicit POI / Landmark name across components, place names, or formatted address segments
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
          !firstSegment.includes('+') &&
          !firstSegment.match(/^\d+$/)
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

/**
 * Deduplicates tokens preserving order and ignoring case redundancy
 */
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

/**
 * Helper to purge timezone leaks and format address tokens cleanly
 */
function sanitizeAddressText(text) {
  if (!text || typeof text !== 'string') return '';
  return text
    .replace(/Asia\/(Kolkata|Calcutta|Bangkok|Dubai|Colombo|Karachi|Dhaka),?\s*/gi, '')
    .replace(/\b(Belgaum\s+Division|Belagavi\s+Division|Gulbarga\s+Division|Bangalore\s+Division|Mysore\s+Division)\b,?\s*/gi, '')
    .replace(/\bDivision\b,?\s*/gi, '')
    .replace(/time\s*zone,?\s*/gi, '')
    .replace(/timezone,?\s*/gi, '')
    .replace(/\b(Asia|Europe|Africa|Earth|World)\b,?\s*/gi, '')
    .replace(/Indian\s*Subcontinent,?\s*/gi, '')
    .replace(/Southern\s*Zonal\s*Council,?\s*/gi, '')
    .replace(/Krishna\s*River\s*Basin,?\s*/gi, '')
    .replace(/South\s*Western\s*Railway,?\s*/gi, '')
    .replace(/,\s*,+/g, ',')
    .replace(/^[\s,]+|[\s,]+$/g, '')
    .trim();
}

/**
 * Builds rich, delivery-friendly Indian address structures (displayAddress, fullAddress, components)
 * Priority order:
 * 1. POI / Landmark / Establishment name
 * 2. Premise / Building / House number
 * 3. Street / Route
 * 4. Sublocality / Neighbourhood / Area
 * 5. Locality / Village / Town
 * 6. District (in fullAddress)
 * 7. State
 * 8. Pincode
 */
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

  // 1. Determine landmark / POI
  const landmarkCandidate = sanitizeAddressText(poi || premise || subpremise || '');
  const landmark = landmarkCandidate.trim();

  // 2. Determine street / route
  const streetParts = [];
  const cleanStreetNumber = sanitizeAddressText(streetNumber);
  const cleanRoute = sanitizeAddressText(route);
  const cleanPremise = sanitizeAddressText(premise);

  if (cleanStreetNumber && cleanRoute) {
    streetParts.push(`${cleanStreetNumber}, ${cleanRoute}`);
  } else if (cleanRoute) {
    streetParts.push(cleanRoute);
  } else if (cleanStreetNumber) {
    streetParts.push(cleanStreetNumber);
  } else if (cleanPremise && cleanPremise.toLowerCase() !== landmark.toLowerCase()) {
    streetParts.push(cleanPremise);
  }

  const streetAddress = deduplicateTokens(streetParts).join(', ');

  // 3. Determine sublocality / area
  const areaCandidates = [neighborhood, sublocality3, sublocality2, sublocality1, sublocality].map(sanitizeAddressText);
  const areaTokens = deduplicateTokens(areaCandidates).filter(
    (a) =>
      a.toLowerCase() !== streetAddress.toLowerCase() &&
      a.toLowerCase() !== landmark.toLowerCase()
  );
  const area = areaTokens.join(', ');

  // 4. Locality
  const effectiveLocality = sanitizeAddressText(locality || postalTown || sublocality1 || adminArea3 || '');

  // 5. City
  const city = sanitizeAddressText(locality || postalTown || adminArea3 || district || area || '');

  // 6. District & State (Filter out broad administrative divisions like "Belgaum Division")
  let cleanDistrict = sanitizeAddressText(district || '');
  if (/division/i.test(cleanDistrict)) {
    cleanDistrict = '';
  }
  const cleanState = sanitizeAddressText(state || '');
  const cleanPincode = sanitizeAddressText(pincode || '');

  // 7. Process authentic rawFormattedAddress from Google/Geocoder
  let cleanRaw = '';
  if (rawFormattedAddress && typeof rawFormattedAddress === 'string') {
    cleanRaw = sanitizeAddressText(
      rawFormattedAddress
        .replace(/,\s*India$/i, '')
        .replace(/,\s*Bharat$/i, '')
    );
  }

  // 8. Build displayAddress (Concise, delivery-friendly display for bottom panel)
  let displayAddress = '';
  if (cleanRaw && cleanRaw.length > 5) {
    displayAddress = cleanRaw;
  } else {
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
    if (cleanState) {
      displaySegments.push(cleanState);
    }
    const cleanDisplaySegments = deduplicateTokens(displaySegments);
    displayAddress = cleanDisplaySegments.join(', ');
  }

  if (cleanPincode && !displayAddress.includes(cleanPincode)) {
    displayAddress = `${displayAddress} - ${cleanPincode}`;
  }

  // 9. Build fullAddress (Complete structured address with District)
  let fullAddress = '';
  if (cleanRaw && cleanRaw.length > 5) {
    fullAddress = cleanRaw;
  } else {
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
    if (cleanDistrict && cleanDistrict.toLowerCase() !== effectiveLocality.toLowerCase()) {
      fullSegments.push(cleanDistrict);
    }
    if (cleanState) {
      fullSegments.push(cleanState);
    }
    const cleanFullSegments = deduplicateTokens(fullSegments);
    fullAddress = cleanFullSegments.join(', ');
  }

  if (cleanPincode && !fullAddress.includes(cleanPincode)) {
    fullAddress = `${fullAddress} - ${cleanPincode}`;
  }

  // Derive granular street / building / road tokens if not already explicit
  let derivedStreet = streetAddress;
  if (!derivedStreet && cleanRaw && cleanRaw.includes(',')) {
    const firstPart = cleanRaw.split(',')[0].trim();
    if (firstPart && !firstPart.toLowerCase().includes(effectiveLocality.toLowerCase()) && !firstPart.toLowerCase().includes('karnataka')) {
      derivedStreet = firstPart;
    }
  }

  return {
    displayAddress: sanitizeAddressText(displayAddress),
    fullAddress: sanitizeAddressText(fullAddress),
    formattedAddress: sanitizeAddressText(fullAddress || displayAddress),
    address: sanitizeAddressText(displayAddress || fullAddress),
    streetAddress: sanitizeAddressText(derivedStreet || landmark || area || effectiveLocality),
    area: sanitizeAddressText(area || effectiveLocality || cleanDistrict),
    landmark: sanitizeAddressText(landmark),
    premise: sanitizeAddressText(premise || landmark),
    route: sanitizeAddressText(route || cleanRoute || ''),
    locality: sanitizeAddressText(effectiveLocality),
    city: sanitizeAddressText(city),
    district: sanitizeAddressText(cleanDistrict),
    state: sanitizeAddressText(cleanState),
    pincode: sanitizeAddressText(cleanPincode),
  };
}

/**
 * Reverse geocode via Native expo-location (uses Android / iOS OS Geocoder with Google Play Services)
 */
async function reverseGeocodeWithExpoLocation(numLat, numLng) {
  try {
    let Location = null;
    try {
      Location = require('expo-location');
    } catch (e) {}

    if (!Location || typeof Location.reverseGeocodeAsync !== 'function') {
      return null;
    }

    const geocodePromise = Location.reverseGeocodeAsync({ latitude: numLat, longitude: numLng });
    const timeoutPromise = new Promise((_, reject) =>
      setTimeout(() => reject(new Error('Native reverse geocode timed out')), 4000)
    );
    const results = await Promise.race([geocodePromise, timeoutPromise]);
    if (Array.isArray(results) && results.length > 0) {
      const item = results[0];
      const streetNumber = sanitizeAddressText(item.streetNumber || '');
      const street = sanitizeAddressText(item.street || '');
      const name = sanitizeAddressText(item.name || '');
      let rawDistrict = item.district || item.subregion || '';
      if (/division/i.test(rawDistrict)) rawDistrict = '';
      const district = sanitizeAddressText(rawDistrict);
      const city = sanitizeAddressText(item.city || item.subregion || '');
      const state = sanitizeAddressText(item.region || 'Karnataka');
      const pincode = sanitizeAddressText(item.postalCode || '');
      const country = sanitizeAddressText(item.country || 'India');

      let poi = '';
      if (name && name !== street && name !== streetNumber && isNaN(Number(name))) {
        poi = name;
      }

      const components = {
        streetNumber,
        route: street,
        premise: poi,
        subpremise: '',
        poi,
        neighborhood: '',
        sublocality3: '',
        sublocality2: '',
        sublocality1: district,
        sublocality: '',
        locality: city || district,
        postalTown: city,
        adminArea3: district,
        district,
        state,
        pincode,
        country,
      };

      const parsed = buildCleanAddress(components, item.formattedAddress);
      return {
        success: true,
        ...parsed,
        placeName: poi,
        latitude: numLat,
        longitude: numLng,
        source: 'expo_location',
      };
    }
  } catch (err) {}
  return null;
}

/**
 * Reverse geocode via in-browser Google Maps Geocoder (Web)
 */
function reverseGeocodeWithGoogleMaps(numLat, numLng) {
  if (typeof window === 'undefined' || !window.google?.maps?.Geocoder) {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    try {
      const geocoder = new window.google.maps.Geocoder();
      geocoder.geocode({ location: { lat: numLat, lng: numLng } }, (results, status) => {
        if (status === 'OK' && Array.isArray(results) && results.length > 0) {
          const best = selectBestGeocodingResult(results);
          if (best) {
            const comps = extractGoogleComponents(best, results);
            const parsed = buildCleanAddress(comps, best.formatted_address);
            resolve({
              success: true,
              ...parsed,
              latitude: numLat,
              longitude: numLng,
              source: 'google_maps_geocoder',
            });
            return;
          }
        }
        resolve(null);
      });
    } catch (err) {
      resolve(null);
    }
  });
}

/**
 * Reverse geocode via OpenStreetMap Nominatim with full address details
 */
async function reverseGeocodeWithNominatim(numLat, numLng) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${numLat}&lon=${numLng}&zoom=18&addressdetails=1`;
    const headers = {
      'Accept': 'application/json',
      'User-Agent': 'NammaMayur-App/1.0',
    };
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 4000) : null;
    const fetchOptions = { headers };
    if (controller) {
      fetchOptions.signal = controller.signal;
    }
    const res = await fetch(url, fetchOptions);
    if (timeoutId) clearTimeout(timeoutId);
    if (res.ok) {
      const data = await res.json();
      if (data && data.address) {
        const addr = data.address;
        const streetNumber = sanitizeAddressText(addr.house_number || '');
        let route = sanitizeAddressText(addr.road || addr.pedestrian || addr.street || addr.footway || '');
        const premise = sanitizeAddressText(
          addr.building ||
          addr.amenity ||
          addr.place_of_worship ||
          addr.shop ||
          addr.leisure ||
          addr.tourism ||
          addr.historic ||
          ''
        );
        let poi = sanitizeAddressText(addr.place_of_worship || addr.amenity || addr.tourism || '');
        const neighborhood = sanitizeAddressText(addr.neighbourhood || addr.suburb || addr.residential || '');
        const sublocality = sanitizeAddressText(addr.hamlet || addr.quarter || addr.village || '');
        const locality = sanitizeAddressText(addr.town || addr.city || addr.municipality || addr.village || '');
        const postalTown = sanitizeAddressText(addr.town || addr.city || '');
        const adminArea3 = sanitizeAddressText((addr.county || '').replace(/\s*(taluku|taluk|tehsil)\s*/gi, '').trim());

        // Correctly map district: never use "Belgaum Division"
        let districtCandidate = '';
        if (addr.district && !/division/i.test(addr.district)) {
          districtCandidate = addr.district;
        } else if (addr.county && !/division/i.test(addr.county)) {
          districtCandidate = addr.county.replace(/\s*(taluku|taluk|tehsil)\s*/gi, '').trim();
        } else if (addr.state_district && !/division/i.test(addr.state_district)) {
          districtCandidate = addr.state_district.replace(/\s*(taluku|taluk|district)\s*/gi, '').trim();
        }
        const district = sanitizeAddressText(districtCandidate);
        const state = sanitizeAddressText(addr.state || 'Karnataka');
        const pincode = sanitizeAddressText(addr.postcode || '');

        const components = {
          streetNumber,
          route,
          premise,
          subpremise: '',
          poi,
          neighborhood,
          sublocality3: '',
          sublocality2: '',
          sublocality1: sublocality,
          sublocality,
          locality,
          postalTown,
          adminArea3,
          district,
          state,
          pincode,
          country: addr.country || 'India',
        };

        const parsed = buildCleanAddress(components, data.display_name);
        return {
          success: true,
          ...parsed,
          placeName: poi,
          latitude: numLat,
          longitude: numLng,
          source: 'nominatim',
        };
      }
    }
  } catch (err) {}
  return null;
}

/**
 * Reverse geocode via BigDataCloud client (Strictly noise filtered)
 */
async function reverseGeocodeWithBigDataCloud(numLat, numLng) {
  try {
    const bdcUrl = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${numLat}&longitude=${numLng}&localityLanguage=en`;
    const res = await fetch(bdcUrl);
    if (res.ok) {
      const data = await res.json();
      if (data) {
        const locality = sanitizeAddressText(data.locality || data.name || '');
        const city = sanitizeAddressText(data.city || data.principalSubdivision || '');
        const pincode = sanitizeAddressText(data.postcode || '');
        const state = sanitizeAddressText(data.principalSubdivision || 'Karnataka');

        // Strict filter: never include timezones, continents, or administrative noise
        const informativeNoise = [
          'asia', 'europe', 'africa', 'earth', 'world', 'india',
          'asia/kolkata', 'asia/calcutta', 'time zone', 'timezone',
          'indian subcontinent', 'mainland india', 'southern zonal council',
          'krishna river basin', 'south western railway', 'south asia'
        ];

        let validLandmark = '';
        if (Array.isArray(data.localityInfo?.informative)) {
          for (const inf of data.localityInfo.informative) {
            const rawName = String(inf.name || '').trim();
            const lower = rawName.toLowerCase();
            const desc = String(inf.description || '').toLowerCase();
            if (
              rawName &&
              !informativeNoise.includes(lower) &&
              !rawName.includes('/') &&
              !desc.includes('time zone') &&
              !desc.includes('continent') &&
              !desc.includes('physiographical')
            ) {
              validLandmark = sanitizeAddressText(rawName);
              break;
            }
          }
        }

        const components = {
          streetNumber: '',
          route: '',
          premise: validLandmark,
          subpremise: '',
          poi: validLandmark,
          neighborhood: '',
          sublocality3: '',
          sublocality2: '',
          sublocality1: '',
          sublocality: '',
          locality,
          postalTown: city,
          adminArea3: '',
          district: '',
          state,
          pincode,
          country: data.countryName || 'India',
        };

        const parsed = buildCleanAddress(components);
        return {
          success: true,
          ...parsed,
          placeName: validLandmark,
          latitude: numLat,
          longitude: numLng,
          source: 'bigdatacloud',
        };
      }
    }
  } catch (err) {}
  return null;
}

/**
 * Universal Reverse Geocoding Entry Point
 */
async function reverseGeocodeCoords(latitude, longitude) {
  if (!latitude || !longitude) {
    throw new Error('Invalid coordinates provided.');
  }

  const numLat = parseFloat(latitude);
  const numLng = parseFloat(longitude);

  if (isNaN(numLat) || isNaN(numLng) || (numLat === 0 && numLng === 0)) {
    throw new Error('Invalid geographic coordinates.');
  }

  // 1. Google Maps in-browser Geocoder (highest fidelity on Web)
  const googleRes = await reverseGeocodeWithGoogleMaps(numLat, numLng);
  if (googleRes && googleRes.formattedAddress) {
    return googleRes;
  }

  // 2. Native expo-location Geocoder (uses Android OS / Google Play Services)
  const expoRes = await reverseGeocodeWithExpoLocation(numLat, numLng);
  if (expoRes && expoRes.formattedAddress) {
    return expoRes;
  }

  // 3. OpenStreetMap Nominatim (structured high resolution)
  const nomRes = await reverseGeocodeWithNominatim(numLat, numLng);
  if (nomRes && nomRes.formattedAddress) {
    return nomRes;
  }

  // 4. Sanitized BigDataCloud
  const bdcRes = await reverseGeocodeWithBigDataCloud(numLat, numLng);
  if (bdcRes && bdcRes.formattedAddress) {
    return bdcRes;
  }

  // 5. Clean Coordinate Fallback (Never fake landmarks or timezone noise)
  const fallback = `Pinpoint Location (${numLat.toFixed(5)}°, ${numLng.toFixed(5)}°)`;

  return {
    success: true,
    displayAddress: fallback,
    fullAddress: fallback,
    formattedAddress: fallback,
    address: fallback,
    streetAddress: `Location (${numLat.toFixed(4)}°, ${numLng.toFixed(4)}°)`,
    area: '',
    landmark: '',
    placeName: '',
    locality: '',
    city: '',
    district: '',
    state: 'Karnataka',
    pincode: '',
    latitude: numLat,
    longitude: numLng,
    source: 'coords_fallback',
  };
}

/**
 * Forward Geocoding: 100% Dynamic resolution of search queries, places, temples, and streets.
 * Resolves place name, exact coordinates, and full structured address components.
 */
async function forwardGeocodeAddress(queryText) {
  if (!queryText || typeof queryText !== 'string') {
    return { success: false, lat: null, lng: null };
  }

  const clean = queryText.trim();
  if (!clean) {
    return { success: false, lat: null, lng: null };
  }

  // 1. Direct coordinate match (e.g. "16.345, 75.121")
  const coordMatch = clean.match(/(-?\d+\.\d+)[,\s]+(-?\d+\.\d+)/);
  if (coordMatch) {
    const lat = parseFloat(coordMatch[1]);
    const lng = parseFloat(coordMatch[2]);
    if (!isNaN(lat) && !isNaN(lng)) {
      const rev = await reverseGeocodeCoords(lat, lng).catch(() => null);
      return {
        success: true,
        lat,
        lng,
        placeName: rev?.placeName || clean,
        formattedAddress: rev?.formattedAddress || clean,
        ...rev,
        source: 'coords',
      };
    }
  }

  // 2. In-Browser Google Maps Geocoder (Web)
  if (typeof window !== 'undefined' && window.google?.maps?.Geocoder) {
    try {
      const googleForwardRes = await new Promise((resolve) => {
        const geocoder = new window.google.maps.Geocoder();
        const searchTarget = clean.toLowerCase().includes('karnataka') || clean.toLowerCase().includes('india')
          ? clean
          : `${clean}, Karnataka, India`;
        geocoder.geocode({ address: searchTarget }, (results, status) => {
          if (status === 'OK' && Array.isArray(results) && results.length > 0) {
            const best = selectBestGeocodingResult(results) || results[0];
            const comps = extractGoogleComponents(best, results);
            const parsed = buildCleanAddress(comps, best.formatted_address);
            const lat = best.geometry.location.lat();
            const lng = best.geometry.location.lng();
            resolve({
              success: true,
              lat,
              lng,
              placeName: comps.poi || clean,
              placeId: best.place_id || '',
              ...parsed,
              source: 'google_maps_geocoder_forward',
            });
            return;
          }
          resolve(null);
        });
      });
      if (googleForwardRes && googleForwardRes.success) {
        return googleForwardRes;
      }
    } catch (e) {}
  }

  // 3. Try Native expo-location forward geocoding (Android / iOS Google Play Services)
  try {
    let Location = null;
    try {
      Location = require('expo-location');
    } catch (e) {}
    if (Location && typeof Location.geocodeAsync === 'function') {
      const searchTarget = clean.toLowerCase().includes('karnataka') || clean.toLowerCase().includes('india')
        ? clean
        : `${clean}, Karnataka, India`;
      const geoResults = await Location.geocodeAsync(searchTarget);
      if (Array.isArray(geoResults) && geoResults.length > 0 && geoResults[0].latitude && geoResults[0].longitude) {
        const lat = geoResults[0].latitude;
        const lng = geoResults[0].longitude;
        const rev = await reverseGeocodeCoords(lat, lng);
        return {
          success: true,
          lat,
          lng,
          placeName: clean,
          name: clean,
          formattedAddress: rev?.formattedAddress || clean,
          ...rev,
          source: 'expo_location_forward',
        };
      }
    }
  } catch (e) {}

  // 4. OpenStreetMap Nominatim forward search with addressdetails
  try {
    const searchTarget = clean.toLowerCase().includes('karnataka') || clean.toLowerCase().includes('india')
      ? clean
      : `${clean}, Karnataka, India`;
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchTarget)}&addressdetails=1&limit=3`;
    const res = await fetch(url, {
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'NammaMayur-App/1.0',
      },
    });
    if (res.ok) {
      const results = await res.json();
      if (Array.isArray(results) && results.length > 0 && results[0].lat && results[0].lon) {
        const item = results[0];
        const addr = item.address || {};
        const streetNumber = sanitizeAddressText(addr.house_number || '');
        const route = sanitizeAddressText(addr.road || addr.street || '');
        const premise = sanitizeAddressText(addr.building || addr.amenity || addr.place_of_worship || '');
        const poi = sanitizeAddressText(item.name || addr.place_of_worship || addr.amenity || clean);
        const sublocality = sanitizeAddressText(addr.suburb || addr.neighbourhood || addr.village || '');
        const locality = sanitizeAddressText(addr.town || addr.city || addr.village || '');
        let rawDist = addr.district || addr.county || '';
        if (/division/i.test(rawDist)) rawDist = '';
        const district = sanitizeAddressText(rawDist.replace(/\s*(taluku|taluk|tehsil)\s*/gi, ''));
        const state = sanitizeAddressText(addr.state || 'Karnataka');
        const pincode = sanitizeAddressText(addr.postcode || '');

        const comps = {
          streetNumber,
          route,
          premise,
          subpremise: '',
          poi,
          neighborhood: '',
          sublocality3: '',
          sublocality2: '',
          sublocality1: sublocality,
          sublocality,
          locality,
          postalTown: locality,
          adminArea3: district,
          district,
          state,
          pincode,
          country: addr.country || 'India',
        };

        const parsed = buildCleanAddress(comps, item.display_name);
        return {
          success: true,
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon),
          placeName: poi,
          placeId: String(item.place_id || ''),
          ...parsed,
          source: 'nominatim_forward',
        };
      }
    }
  } catch (err) {}

  // 5. Photon Komoot Elastic POI Search Fallback
  try {
    const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(clean)}&limit=5`;
    const res = await fetch(photonUrl, {
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'NammaMayur-App/1.0',
      },
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.features?.length > 0) {
        const feature = data.features.find(
          (f) => (f.properties?.state || '').toLowerCase() === 'karnataka'
        ) || data.features[0];
        const p = feature.properties || {};
        const coords = feature.geometry?.coordinates;
        if (Array.isArray(coords) && coords.length >= 2) {
          const lng = coords[0];
          const lat = coords[1];
          const placeName = sanitizeAddressText(p.name || clean);
          let rawDist = p.district || p.county || '';
          if (/division/i.test(rawDist)) rawDist = '';
          const district = sanitizeAddressText(rawDist.replace(/\s*(taluku|taluk|tehsil)\s*/gi, ''));
          const locality = sanitizeAddressText(p.city || p.locality || '');
          const state = sanitizeAddressText(p.state || 'Karnataka');
          const pincode = sanitizeAddressText(p.postcode || '');

          const comps = {
            streetNumber: sanitizeAddressText(p.housenumber || ''),
            route: sanitizeAddressText(p.street || ''),
            premise: placeName,
            subpremise: '',
            poi: placeName,
            neighborhood: '',
            sublocality3: '',
            sublocality2: '',
            sublocality1: '',
            sublocality: '',
            locality,
            postalTown: locality,
            adminArea3: district,
            district,
            state,
            pincode,
            country: p.country || 'India',
          };

          const parsed = buildCleanAddress(comps);
          return {
            success: true,
            lat,
            lng,
            placeName,
            placeId: String(p.osm_id || ''),
            ...parsed,
            source: 'photon_forward',
          };
        }
      }
    }
  } catch (err) {}

  return {
    success: false,
    lat: null,
    lng: null,
    formattedAddress: queryText,
    error: 'Location coordinates not found',
  };
}

/**
 * Returns a standard Google Maps URL for given coordinates without requiring any API key
 */
function getGoogleMapsUrl(latitude, longitude) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${latitude},${longitude}`)}`;
}

/**
 * Robust Coordinate Extractor supporting multiple coordinate object formats:
 * { lat, lng }, { latitude, longitude }, { _lat, _long }
 */
function extractCoords(coordObj) {
  if (!coordObj) return null;
  const lat = parseFloat(coordObj.latitude ?? coordObj.lat ?? coordObj._lat);
  const lng = parseFloat(coordObj.longitude ?? coordObj.lng ?? coordObj.lon ?? coordObj._long);
  if (!isNaN(lat) && !isNaN(lng) && (lat !== 0 || lng !== 0)) {
    return { lat, lng };
  }
  return null;
}

/**
 * Builds Google Maps Navigation / Directions URL based on platform and destination
 */
function buildGoogleMapsUrl({ destinationCoords, destinationAddress, label = 'Destination' }) {
  const coords = extractCoords(destinationCoords);

  if (coords) {
    const { lat, lng } = coords;
    if (typeof Platform !== 'undefined' && Platform.OS === 'android') {
      return `google.navigation:q=${lat},${lng}&mode=d`;
    }
    if (typeof Platform !== 'undefined' && Platform.OS === 'ios') {
      return `comgooglemaps://?daddr=${lat},${lng}&directionsmode=driving`;
    }
    return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
  }

  if (destinationAddress && typeof destinationAddress === 'string' && destinationAddress.trim().length > 0) {
    const encodedAddress = encodeURIComponent(destinationAddress.trim());
    if (typeof Platform !== 'undefined' && Platform.OS === 'android') {
      return `google.navigation:q=${encodedAddress}&mode=d`;
    }
    return `https://www.google.com/maps/dir/?api=1&destination=${encodedAddress}`;
  }

  return null;
}

/**
 * Universal Shared Google Maps Navigation Dispatcher for NammaMayur Rider Apps
 */
async function openGoogleMapsNavigation({ destinationCoords, destinationAddress, label = 'Destination' }) {
  try {
    const { Linking, Platform } = require('react-native');
    const coords = extractCoords(destinationCoords);
    const hasAddress =
      destinationAddress && typeof destinationAddress === 'string' && destinationAddress.trim().length > 0;

    if (!coords && !hasAddress) {
      return { success: false, reason: 'NO_LOCATION', message: 'Navigation location unavailable' };
    }

    const primaryUrl = buildGoogleMapsUrl({ destinationCoords, destinationAddress, label });
    const fallbackWebUrl = coords
      ? `https://www.google.com/maps/dir/?api=1&destination=${coords.lat},${coords.lng}`
      : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destinationAddress.trim())}`;

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined') {
        window.open(fallbackWebUrl, '_blank', 'noopener,noreferrer');
        return { success: true, url: fallbackWebUrl, target: coords ? 'coords' : 'address' };
      }
    }

    if (primaryUrl) {
      const canOpen = await Linking.canOpenURL(primaryUrl).catch(() => false);
      if (canOpen) {
        await Linking.openURL(primaryUrl);
        return { success: true, url: primaryUrl, target: coords ? 'coords' : 'address' };
      }
    }

    if (Platform.OS === 'ios' && coords) {
      const appleMapsUrl = `http://maps.apple.com/?daddr=${coords.lat},${coords.lng}&dirflg=d`;
      const canOpenApple = await Linking.canOpenURL(appleMapsUrl).catch(() => false);
      if (canOpenApple) {
        await Linking.openURL(appleMapsUrl);
        return { success: true, url: appleMapsUrl, target: 'coords' };
      }
    }

    await Linking.openURL(fallbackWebUrl);
    return { success: true, url: fallbackWebUrl, target: coords ? 'coords' : 'address' };
  } catch (err) {
    console.warn('[openGoogleMapsNavigation error]:', err?.message);
    return { success: false, reason: 'OPEN_FAILED', error: err?.message };
  }
}

function safeStringAddress(addr, fallback = '') {
  if (!addr) return fallback;
  if (typeof addr === 'string') return addr.trim();
  if (typeof addr === 'object') {
    return (
      addr.fullAddress ||
      addr.formattedAddress ||
      addr.address ||
      addr.streetAddress ||
      addr.street ||
      addr.name ||
      fallback ||
      ''
    ).toString().trim();
  }
  return String(addr).trim();
}

/**
 * Status-Aware Destination Resolver
 */
function resolveNavigationDestination(order, targetStage = null) {
  if (!order) {
    return {
      targetType: 'unavailable',
      buttonLabel: 'Location Unavailable',
      stageLabel: 'Location Unavailable',
      destinationCoords: null,
      destinationAddress: '',
      isUnavailable: true,
      isCompleted: false,
      isRide: false,
      serviceType: 'UNKNOWN',
    };
  }

  const rawStatus = (order.status || '').toLowerCase();
  const serviceType =
    order.serviceType || (order.pickupAddress && order.dropAddress ? 'RIDE_BOOKING' : 'FOOD_DELIVERY');
  const isRide =
    serviceType === 'RIDE_BOOKING' ||
    serviceType === 'TAXI' ||
    (!!order.pickupAddress &&
      !!order.dropAddress &&
      !order.restaurantName &&
      !order.items &&
      !order.isParcel &&
      serviceType !== 'PICKUP_DROP');
  const isParcel =
    serviceType === 'PICKUP_DROP' ||
    serviceType === 'PARCEL_DELIVERY' ||
    serviceType === 'PARCEL' ||
    !!order.isParcel;
  const isShop =
    serviceType === 'SHOP_ORDER' ||
    serviceType === 'STORE_PURCHASE' ||
    serviceType === 'LOCAL_SHOPS' ||
    serviceType === 'SHOP';
  const isGrocery =
    serviceType === 'GROCERY_REQUEST' || serviceType === 'GROCERY' || serviceType === 'GROCERY_DELIVERY';
  const isPersonalShopper = isGrocery && (order.isCustomRequest || !order.storeCoords);

  if (
    !targetStage &&
    (rawStatus === 'delivered' ||
      rawStatus === 'ride_completed' ||
      rawStatus === 'completed' ||
      rawStatus === 'cancelled' ||
      rawStatus === 'rejected')
  ) {
    return {
      targetType: 'completed',
      buttonLabel: 'Trip / Delivery Completed',
      stageLabel: 'Completed',
      destinationCoords: null,
      destinationAddress: '',
      isUnavailable: false,
      isCompleted: true,
      isRide,
      serviceType,
    };
  }

  if (isParcel) {
    const isOutForDelivery =
      targetStage === 'drop' ||
      (!targetStage &&
        (rawStatus === 'picked_up' || rawStatus === 'out_for_delivery' || rawStatus === 'on_the_way'));
    if (isOutForDelivery) {
      const dropCoords = extractCoords(order.dropCoords || order.deliveryCoords);
      const rawDrop = order.dropAddress || order.deliveryAddress;
      const dropAddress = safeStringAddress(rawDrop, 'Recipient Drop Point');
      const labelName = order.receiverName ? `${order.receiverName} - ` : '';
      return {
        targetType: 'drop',
        buttonLabel: '🧭 Navigate to Recipient Drop',
        stageLabel: `📍 Recipient: ${labelName}${dropAddress}`,
        destinationCoords: dropCoords,
        destinationAddress: dropAddress,
        isUnavailable: !dropCoords && (!dropAddress || dropAddress === ''),
        isCompleted: false,
        isRide: false,
        serviceType: 'PICKUP_DROP',
      };
    } else {
      const pickupCoords = extractCoords(order.pickupCoords);
      const rawPickup = order.pickupAddress;
      const pickupAddress = safeStringAddress(rawPickup, 'Sender Pickup Point');
      const senderName =
        order.pickupContactName || order.senderName || order.customerName
          ? `${order.pickupContactName || order.senderName || order.customerName} - `
          : '';
      return {
        targetType: 'pickup',
        buttonLabel: '🧭 Navigate to Sender Pickup',
        stageLabel: `📍 Sender: ${senderName}${pickupAddress}`,
        destinationCoords: pickupCoords,
        destinationAddress: pickupAddress,
        isUnavailable: !pickupCoords && (!pickupAddress || pickupAddress === ''),
        isCompleted: false,
        isRide: false,
        serviceType: 'PICKUP_DROP',
      };
    }
  }

  if (isRide) {
    const isTripInProgress =
      targetStage === 'drop' || (!targetStage && (rawStatus === 'ride_started' || rawStatus === 'in_progress'));
    if (isTripInProgress) {
      const dropCoords = extractCoords(order.dropCoords);
      const rawDrop = order.dropAddress || order.deliveryAddress;
      const dropAddress = safeStringAddress(rawDrop, 'Passenger Destination');
      return {
        targetType: 'drop',
        buttonLabel: '🏁 Navigate to Destination',
        stageLabel: `📍 Destination: ${dropAddress}`,
        destinationCoords: dropCoords,
        destinationAddress: dropAddress,
        isUnavailable: !dropCoords && (!dropAddress || dropAddress === ''),
        isCompleted: false,
        isRide: true,
        serviceType: 'RIDE_BOOKING',
      };
    } else {
      const pickupCoords = extractCoords(order.pickupCoords);
      const rawPickup = order.pickupAddress;
      const pickupAddress = safeStringAddress(rawPickup, 'Passenger Pickup Location');
      return {
        targetType: 'pickup',
        buttonLabel: '🧭 Navigate to Passenger Pickup',
        stageLabel: `📍 Pickup: ${pickupAddress}`,
        destinationCoords: pickupCoords,
        destinationAddress: pickupAddress,
        isUnavailable: !pickupCoords && (!pickupAddress || pickupAddress === ''),
        isCompleted: false,
        isRide: true,
        serviceType: 'RIDE_BOOKING',
      };
    }
  }

  const isOutForDelivery =
    targetStage === 'drop' ||
    targetStage === 'customer' ||
    (!targetStage &&
      (rawStatus === 'picked_up' || rawStatus === 'out_for_delivery' || rawStatus === 'on_the_way'));

  if (isOutForDelivery) {
    const custCoords = extractCoords(
      order.deliveryCoords ||
      order.dropCoords ||
      order.customerCoords ||
      order.deliveryAddressSnapshot ||
      order.selectedAddress ||
      order.deliveryAddress
    );
    const rawCust =
      (order.deliveryAddressSnapshot && (order.deliveryAddressSnapshot.formattedAddress || order.deliveryAddressSnapshot.address)) ||
      (order.selectedAddress && (order.selectedAddress.formattedAddress || order.selectedAddress.address)) ||
      order.deliveryAddress ||
      order.dropAddress ||
      order.customerAddress;
    const custAddress = safeStringAddress(rawCust, 'Customer Address');
    return {
      targetType: 'customer',
      buttonLabel: '🧭 Navigate to Customer',
      stageLabel: `📍 Deliver to: ${order.customerName ? `${order.customerName} - ` : ''}${custAddress}`,
      destinationCoords: custCoords,
      destinationAddress: custAddress,
      isUnavailable: !custCoords && (!custAddress || custAddress === ''),
      isCompleted: false,
      isRide: false,
      serviceType,
    };
  } else {
    if (isPersonalShopper) {
      const storeCoords = extractCoords(order.storeCoords || order.pickupCoords || order.merchantCoords);
      const rawStore = order.storeAddress || order.pickupAddress;
      const storeAddress = safeStringAddress(rawStore, '');
      const hasLocation = storeCoords || (storeAddress && storeAddress.length > 0);

      return {
        targetType: hasLocation ? 'store' : 'unavailable',
        buttonLabel: hasLocation ? '🧭 Navigate to Store' : 'Pickup location unavailable',
        stageLabel: hasLocation ? `📍 Store: ${storeAddress}` : 'Pickup location unavailable',
        destinationCoords: storeCoords,
        destinationAddress: storeAddress,
        isUnavailable: !hasLocation,
        isCompleted: false,
        isRide: false,
        serviceType: 'GROCERY_REQUEST',
        isPersonalShopper: true,
      };
    }

    if (isGrocery) {
      const storeCoords = extractCoords(order.storeCoords || order.pickupCoords || order.merchantCoords);
      const rawStore = order.storeAddress || order.pickupAddress || order.storeName;
      const storeAddress = safeStringAddress(rawStore, 'Grocery Supermarket');
      return {
        targetType: 'store',
        buttonLabel: '🧭 Navigate to Store',
        stageLabel: `📍 Store: ${storeAddress}`,
        destinationCoords: storeCoords,
        destinationAddress: storeAddress,
        isUnavailable: !storeCoords && (!storeAddress || storeAddress === ''),
        isCompleted: false,
        isRide: false,
        serviceType: 'GROCERY',
      };
    }

    if (isShop) {
      const shopCoords = extractCoords(order.merchantCoords || order.pickupCoords || order.shopCoords);
      const rawShop = order.merchantAddress || order.pickupAddress || order.merchantName;
      const shopAddress = safeStringAddress(rawShop, 'Local Merchant Shop');
      return {
        targetType: 'shop',
        buttonLabel: '🧭 Navigate to Shop',
        stageLabel: `📍 Shop: ${shopAddress}`,
        destinationCoords: shopCoords,
        destinationAddress: shopAddress,
        isUnavailable: !shopCoords && (!shopAddress || shopAddress === ''),
        isCompleted: false,
        isRide: false,
        serviceType: 'SHOP_ORDER',
      };
    }

    const restCoords = extractCoords(order.restaurantCoords || order.pickupCoords || order.merchantCoords || order.restaurantAddress);
    const rawRest = order.restaurantAddress || order.pickupAddress || order.restaurantName;
    const restAddress = safeStringAddress(rawRest, 'Restaurant');
    return {
      targetType: 'restaurant',
      buttonLabel: '🧭 Navigate to Restaurant',
      stageLabel: `📍 Restaurant: ${restAddress}`,
      destinationCoords: restCoords,
      destinationAddress: restAddress,
      isUnavailable: !restCoords && (!restAddress || restAddress === ''),
      isCompleted: false,
      isRide: false,
      serviceType: 'FOOD_DELIVERY',
    };
  }
}

function getGoogleMapsNavigationUrl(latitude, longitude) {
  return `https://www.google.com/maps/dir/?api=1&destination=${latitude},${longitude}`;
}

const TOWN_LANDMARKS_MAP = [];

module.exports = {
  reverseGeocodeCoords,
  reverseGeocodeWithGoogleMaps,
  reverseGeocodeWithNominatim,
  reverseGeocodeWithBigDataCloud,
  selectBestGeocodingResult,
  extractGoogleComponents,
  buildCleanAddress,
  scoreGeocodeResult,
  deduplicateTokens,
  forwardGeocodeAddress,
  getGoogleMapsUrl,
  getGoogleMapsNavigationUrl,
  extractCoords,
  buildGoogleMapsUrl,
  openGoogleMapsNavigation,
  resolveNavigationDestination,
  TOWN_LANDMARKS_MAP,
};

