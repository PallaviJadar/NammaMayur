/**
 * NammaMayur Centralized Firestore Data Sanitizer & Coordinate Validator
 * Canonical validation & normalization for Firestore documents across all services.
 * 
 * Guarantees:
 * 1. Zero `undefined` fields reach Firestore (prevents Unsupported field value: undefined exceptions).
 * 2. Non-finite numbers (NaN, Infinity, -Infinity) are safely converted to numeric fallbacks.
 * 3. Coordinate objects are strictly validated to valid geographic bounds; invalid coordinates normalize to null.
 * 4. Date and Timestamp objects are consistently serialized to ISO strings.
 */

/**
 * Validates whether coordinates are physically valid geographic coordinates.
 * Rule: typeof lat === 'number' && typeof lng === 'number' &&
 *       Number.isFinite(lat) && Number.isFinite(lng) &&
 *       lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 &&
 *       !(lat === 0 && lng === 0)
 */
function isValidCoordinate(latitude, longitude) {
  if (latitude === null || latitude === undefined || longitude === null || longitude === undefined) {
    return false;
  }
  const lat = typeof latitude === 'number' ? latitude : parseFloat(latitude);
  const lng = typeof longitude === 'number' ? longitude : parseFloat(longitude);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return false;
  }
  if (lat < -90 || lat > 90) {
    return false;
  }
  if (lng < -180 || lng > 180) {
    return false;
  }
  // Exclude null island (0, 0)
  if (lat === 0 && lng === 0) {
    return false;
  }
  return true;
}

/**
 * Normalizes any coordinate representation into canonical { lat: number, lng: number } or null.
 * Accepts:
 * - { lat, lng }
 * - { latitude, longitude }
 * - { _lat, _long }
 * - [lat, lng]
 * 
 * Returns null if invalid or missing. Never invents fake coordinates (e.g. 0,0).
 */
function normalizeCoordinates(coordObj) {
  if (!coordObj) return null;

  // Handle array [lat, lng]
  if (Array.isArray(coordObj)) {
    if (coordObj.length >= 2 && isValidCoordinate(coordObj[0], coordObj[1])) {
      return {
        lat: Number(Number(coordObj[0]).toFixed(6)),
        lng: Number(Number(coordObj[1]).toFixed(6)),
      };
    }
    return null;
  }

  if (typeof coordObj !== 'object') {
    return null;
  }

  const rawLat = coordObj.lat !== undefined
    ? coordObj.lat
    : (coordObj.latitude !== undefined ? coordObj.latitude : coordObj._lat);

  const rawLng = coordObj.lng !== undefined
    ? coordObj.lng
    : (coordObj.longitude !== undefined ? coordObj.longitude : (coordObj.lon !== undefined ? coordObj.lon : coordObj._long));

  if (isValidCoordinate(rawLat, rawLng)) {
    return {
      lat: Number(Number(rawLat).toFixed(6)),
      lng: Number(Number(rawLng).toFixed(6)),
    };
  }

  return null;
}

const COORDINATE_FIELD_NAMES = new Set([
  'pickupcoords',
  'dropcoords',
  'drivercoords',
  'customercoords',
  'restaurantcoords',
  'storecoords',
  'shopcoords',
  'merchantcoords',
  'deliverycoords',
  'location',
  'currentlocation',
  'coords',
  'destinationcoords',
  'origincoords',
]);

/**
 * Recursively cleans a payload before passing to setDoc, addDoc, updateDoc, or writeBatch.
 * - Strips any key whose value is undefined.
 * - Replaces non-finite numbers (NaN, Infinity) with safe numeric fallback (default 0).
 * - Identifies and validates coordinate fields; replaces malformed objects with null.
 * - Serializes Date and Timestamp objects to ISO strings.
 */
function sanitizeFirestoreDocument(input, options = {}) {
  const { fallbackNumber = 0 } = options;

  function cleanValue(val, keyName = '') {
    if (val === undefined) {
      return undefined;
    }
    if (val === null) {
      return null;
    }
    if (typeof val === 'number') {
      if (!Number.isFinite(val)) {
        return fallbackNumber;
      }
      return val;
    }
    if (typeof val === 'boolean' || typeof val === 'string') {
      return val;
    }
    if (val instanceof Date) {
      return val.toISOString();
    }
    if (typeof val?.toDate === 'function') {
      return val.toDate().toISOString();
    }

    // Check for Firestore FieldValue / Sentinel objects (increment, serverTimestamp, deleteField, etc.)
    if (val && typeof val === 'object' && (
      '_delegate' in val ||
      '_methodName' in val ||
      val._isFieldValue === true ||
      (val.constructor && (val.constructor.name === 'FieldValue' || val.constructor.name === 'NumericIncrementTransform' || val.constructor.name === 'ServerTimestampTransform' || val.constructor.name === 'ArrayUnionTransform' || val.constructor.name === 'ArrayRemoveTransform' || val.constructor.name === 'DeleteTransform'))
    )) {
      return val;
    }

    const lowerKey = String(keyName || '').toLowerCase().replace(/[^a-z]/g, '');
    const isCoordinateField = COORDINATE_FIELD_NAMES.has(lowerKey);
    const hasCoordinateShape = val && typeof val === 'object' && !Array.isArray(val) && (
      'lat' in val || 'latitude' in val || '_lat' in val
    );

    if (isCoordinateField || hasCoordinateShape) {
      const normalized = normalizeCoordinates(val);
      if (normalized) return normalized;
      // If it's explicitly a coordinate field or had a coordinate shape, return null
      return null;
    }

    if (Array.isArray(val)) {
      return val
        .map(item => cleanValue(item, keyName))
        .filter(item => item !== undefined);
    }

    if (typeof val === 'object') {
      const cleanObj = {};
      for (const [k, v] of Object.entries(val)) {
        if (v === undefined) continue;
        const cleaned = cleanValue(v, k);
        if (cleaned !== undefined) {
          cleanObj[k] = cleaned;
        }
      }
      return cleanObj;
    }

    return String(val);
  }

  const result = cleanValue(input);
  return result !== undefined && result !== null ? result : {};
}

module.exports = {
  isValidCoordinate,
  normalizeCoordinates,
  sanitizeFirestoreDocument,
  default: {
    isValidCoordinate,
    normalizeCoordinates,
    sanitizeFirestoreDocument,
  }
};

if (typeof exports !== 'undefined') {
  exports.isValidCoordinate = isValidCoordinate;
  exports.normalizeCoordinates = normalizeCoordinates;
  exports.sanitizeFirestoreDocument = sanitizeFirestoreDocument;
}
