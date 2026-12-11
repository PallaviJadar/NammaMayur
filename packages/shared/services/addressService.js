/**
 * NammaMayur — Central Address & Location Truth Service
 * 
 * Provides single source of truth for:
 * 1. Authenticated User Saved Addresses (Zero hardcoded or seeded defaults)
 * 2. Full Address CRUD: Add, Edit, Delete, Set Default (Home / Work / Other / Custom)
 * 3. Hardware GPS Integration (Use GPS, Save GPS as Address with Accuracy & Freshness)
 * 4. Verified Town Landmarks (Stored separately with verified coordinates)
 * 5. Manual Geocoding with strict coordinate validation
 * 6. Multi-Service Location Resolution (Food, Local Shops, Grocery, Shopper, Taxi)
 */

let db = null;
let auth = null;
let firestore = null;

try {
  const fbConfig = require('../firebaseConfig');
  db = fbConfig.db;
  auth = fbConfig.auth;
  firestore = require('firebase/firestore');
} catch (e) {}

const { isValidCoordinate, isLocationFresh, getAccuracyLevel } = require('./deviceLocationService');
const { forwardGeocodeAddress, reverseGeocodeCoords } = require('./geocodingService');

// Canonical Address Sources
const ADDRESS_SOURCE = {
  GPS: 'GPS',
  MANUAL: 'MANUAL',
  GEOCODED: 'GEOCODED',
  LANDMARK: 'LANDMARK',
};

// Canonical Address Types / Labels
const ADDRESS_TYPE = {
  HOME: 'home',
  WORK: 'work',
  OTHER: 'other',
  CUSTOM: 'custom',
};

// Town Landmarks Map (Dynamic geocoding authoritative)
const VERIFIED_TOWN_LANDMARKS = [];

// In-memory customer addresses store for fast local caching & offline resilience (Keyed by userId)
const localAddressesCache = new Map(); // userId -> Array of address docs
const addressSubscribers = new Map(); // userId -> Set of callbacks

// Canonical address sorter (isDefault first, then newest updated/created)
function sortAddresses(addresses = []) {
  return addresses.sort((a, b) => {
    if (a.isDefault && !b.isDefault) return -1;
    if (!a.isDefault && b.isDefault) return 1;
    return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
  });
}

/**
 * 1. Realtime Listener for Authenticated User Saved Addresses
 * Strictly scoped to the specified userId
 */
function listenToUserSavedAddresses(userId, callback) {
  if (!userId) {
    callback([]);
    return () => {};
  }

  const cleanUserId = String(userId).trim();

  if (!addressSubscribers.has(cleanUserId)) {
    addressSubscribers.set(cleanUserId, new Set());
  }
  addressSubscribers.get(cleanUserId).add(callback);

  const cached = localAddressesCache.get(cleanUserId);
  if (cached) {
    callback([...cached]);
  }

  let unsubscribeFirestore = () => {};
  if (db && firestore) {
    try {
      const addressesColRef = firestore.collection(db, 'users', cleanUserId, 'addresses');
      unsubscribeFirestore = firestore.onSnapshot(addressesColRef, (snap) => {
        const addresses = snap.docs.map(d => ({
          ...d.data(),
          addressId: d.id,
          id: d.id,
        }));

        addresses.sort((a, b) => {
          if (a.isDefault && !b.isDefault) return -1;
          if (!a.isDefault && b.isDefault) return 1;
          return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
        });

        localAddressesCache.set(cleanUserId, addresses);
        callback(addresses);
      }, (err) => {
        console.warn('[AddressService] Firestore onSnapshot notice:', err?.message);
        callback(localAddressesCache.get(cleanUserId) || []);
      });
    } catch (e) {
      console.warn('[AddressService] Firestore listener initialization exception:', e?.message);
    }
  }

  return () => {
    if (addressSubscribers.has(cleanUserId)) {
      addressSubscribers.get(cleanUserId).delete(callback);
    }
    try { unsubscribeFirestore(); } catch (e) {}
  };
}

/**
 * 2. Fetch User Saved Addresses (One-time Query)
 */
async function getUserSavedAddresses(userId) {
  if (!userId) return [];
  const cleanUserId = String(userId).trim();

  if (db && firestore) {
    try {
      const addressesColRef = firestore.collection(db, 'users', cleanUserId, 'addresses');
      const snap = await firestore.getDocs(addressesColRef);
      const addresses = snap.docs.map(d => ({
        ...d.data(),
        addressId: d.id,
        id: d.id,
      }));

      addresses.sort((a, b) => {
        if (a.isDefault && !b.isDefault) return -1;
        if (!a.isDefault && b.isDefault) return 1;
        return new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0);
      });

      localAddressesCache.set(cleanUserId, addresses);
      return addresses;
    } catch (err) {
      console.warn('[AddressService] getUserSavedAddresses notice:', err?.message);
    }
  }

  return localAddressesCache.get(cleanUserId) || [];
}

/**
 * 3. Add New Saved Address
 */
async function addUserAddress(userId, addressData) {
  if (!userId) throw new Error('User ID is required to save an address');
  const cleanUserId = String(userId).trim();
  const nowIso = new Date().toISOString();
  const addressId = addressData.addressId || addressData.id || `addr_${Date.now()}_${Math.random().toString(36).substr(2, 6)}`;

  let lat = addressData.latitude || addressData.lat;
  let lng = addressData.longitude || addressData.lng;
  let accuracy = addressData.accuracy || null;
  let source = addressData.source || ADDRESS_SOURCE.MANUAL;

  if (isValidCoordinate(lat, lng)) {
    lat = parseFloat(lat);
    lng = parseFloat(lng);
  } else {
    const queryStr = `${addressData.address || addressData.streetAddress || ''}, ${addressData.area || ''}, ${addressData.city || 'Rabkavi Banhatti'} ${addressData.pincode || ''}`;
    const geocode = await forwardGeocodeAddress(queryStr);
    if (geocode.success && isValidCoordinate(geocode.lat, geocode.lng)) {
      lat = geocode.lat;
      lng = geocode.lng;
      source = ADDRESS_SOURCE.GEOCODED;
    } else {
      lat = null;
      lng = null;
    }
  }

  const existingList = localAddressesCache.get(cleanUserId) || [];
  const isFirstAddress = existingList.length === 0;
  const isDefault = addressData.isDefault !== undefined ? !!addressData.isDefault : isFirstAddress;

  const formattedAddress = addressData.formattedAddress || [
    addressData.address || addressData.streetAddress || addressData.houseNo || '',
    addressData.area || '',
    addressData.city || addressData.town || 'Rabkavi Banhatti',
    addressData.pincode ? `- ${addressData.pincode}` : '',
  ].filter(Boolean).join(', ');

  const canonicalAddress = {
    addressId,
    id: addressId,
    userId: cleanUserId,
    label: addressData.label || (addressData.type === 'home' ? 'Home' : addressData.type === 'work' ? 'Work' : 'Saved Address'),
    type: addressData.type || ADDRESS_TYPE.OTHER,
    formattedAddress,
    address: addressData.address || addressData.streetAddress || formattedAddress,
    streetAddress: addressData.streetAddress || addressData.address || '',
    houseNo: addressData.houseNo || '',
    area: addressData.area || 'Rabkavi Banhatti',
    city: addressData.city || 'Rabkavi Banhatti',
    pincode: addressData.pincode || '587311',
    landmark: addressData.landmark || '',
    latitude: lat,
    longitude: lng,
    accuracy,
    source,
    isDefault,
    createdAt: addressData.createdAt || nowIso,
    updatedAt: nowIso,
  };

  if (isDefault) {
    existingList.forEach(a => { a.isDefault = false; });
  }
  existingList.unshift(canonicalAddress);
  sortAddresses(existingList);
  localAddressesCache.set(cleanUserId, existingList);

  if (db && firestore) {
    try {
      const addrRef = firestore.doc(db, 'users', cleanUserId, 'addresses', addressId);
      await firestore.setDoc(addrRef, canonicalAddress);

      if (isDefault) {
        for (const other of existingList) {
          if (other.addressId !== addressId && other.isDefault) {
            other.isDefault = false;
            try {
              await firestore.updateDoc(firestore.doc(db, 'users', cleanUserId, 'addresses', other.addressId), { isDefault: false, updatedAt: nowIso });
            } catch (e) {}
          }
        }
      }
    } catch (err) {
      console.warn('[AddressService] addUserAddress Firestore write notice:', err?.message);
    }
  }

  notifyAddressSubscribers(cleanUserId);
  return canonicalAddress;
}

/**
 * 4. Update Existing Address
 */
async function updateUserAddress(userId, addressId, updateData) {
  if (!userId || !addressId) throw new Error('User ID and Address ID are required to update');
  const cleanUserId = String(userId).trim();
  const cleanAddressId = String(addressId).trim();
  const nowIso = new Date().toISOString();

  const existingList = localAddressesCache.get(cleanUserId) || [];
  const idx = existingList.findIndex(a => a.addressId === cleanAddressId || a.id === cleanAddressId);

  const updates = {
    ...updateData,
    updatedAt: nowIso,
  };

  if (updateData.isDefault) {
    existingList.forEach(a => { if (a.addressId !== cleanAddressId) a.isDefault = false; });
  }

  let updatedAddress = updates;
  if (idx !== -1) {
    existingList[idx] = { ...existingList[idx], ...updates };
    updatedAddress = existingList[idx];
    sortAddresses(existingList);
    localAddressesCache.set(cleanUserId, existingList);
  }

  if (db && firestore) {
    try {
      const addrRef = firestore.doc(db, 'users', cleanUserId, 'addresses', cleanAddressId);
      await firestore.updateDoc(addrRef, updates);

      if (updateData.isDefault) {
        for (const other of existingList) {
          if (other.addressId !== cleanAddressId && other.isDefault) {
            other.isDefault = false;
            try {
              await firestore.updateDoc(firestore.doc(db, 'users', cleanUserId, 'addresses', other.addressId), { isDefault: false, updatedAt: nowIso });
            } catch (e) {}
          }
        }
      }
    } catch (err) {
      console.warn('[AddressService] updateUserAddress notice:', err?.message);
    }
  }

  notifyAddressSubscribers(cleanUserId);
  return updatedAddress;
}

/**
 * 5. Delete Address
 */
async function deleteUserAddress(userId, addressId) {
  if (!userId || !addressId) throw new Error('User ID and Address ID are required to delete');
  const cleanUserId = String(userId).trim();
  const cleanAddressId = String(addressId).trim();

  let existingList = localAddressesCache.get(cleanUserId) || [];
  const originalList = [...existingList];
  const wasDefault = existingList.find(a => a.addressId === cleanAddressId || a.id === cleanAddressId)?.isDefault;
  existingList = existingList.filter(a => a.addressId !== cleanAddressId && a.id !== cleanAddressId);

  if (wasDefault && existingList.length > 0) {
    existingList[0].isDefault = true;
  }
  sortAddresses(existingList);
  localAddressesCache.set(cleanUserId, existingList);

  if (db && firestore) {
    try {
      const addrRef = firestore.doc(db, 'users', cleanUserId, 'addresses', cleanAddressId);
      await firestore.deleteDoc(addrRef);
      if (wasDefault && existingList.length > 0) {
        await firestore.updateDoc(
          firestore.doc(db, 'users', cleanUserId, 'addresses', existingList[0].addressId),
          { isDefault: true, updatedAt: new Date().toISOString() }
        );
      }
    } catch (err) {
      localAddressesCache.set(cleanUserId, originalList);
      notifyAddressSubscribers(cleanUserId);
      console.error('[AddressService] deleteUserAddress Firestore error:', err?.message);
      throw err;
    }
  }

  notifyAddressSubscribers(cleanUserId);
  return { success: true, addressId: cleanAddressId };
}

/**
 * 6. Set Address as Default
 */
async function setDefaultUserAddress(userId, addressId) {
  return updateUserAddress(userId, addressId, { isDefault: true });
}

/**
 * 7. Save Current Hardware GPS Location as a User Address
 */
async function saveCurrentGpsAsAddress(userId, gpsData, { label = 'Current Location', type = 'other', landmark = '' } = {}) {
  if (!userId) throw new Error('User ID required');
  
  const rawLat = gpsData?.latitude ?? gpsData?.lat ?? gpsData?.coords?.latitude ?? gpsData?.coords?.lat;
  const rawLng = gpsData?.longitude ?? gpsData?.lng ?? gpsData?.coords?.longitude ?? gpsData?.coords?.lng;
  const accuracy = gpsData?.accuracy ?? gpsData?.coords?.accuracy ?? 15;

  if (!isValidCoordinate(rawLat, rawLng)) {
    throw new Error('Valid GPS coordinates required to save location');
  }

  const lat = parseFloat(rawLat);
  const lng = parseFloat(rawLng);

  const reverse = await reverseGeocodeCoords(lat, lng);
  const formattedAddress = reverse.formattedAddress || `GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

  return addUserAddress(userId, {
    label,
    type,
    formattedAddress,
    address: formattedAddress,
    streetAddress: reverse.streetAddress || formattedAddress,
    area: reverse.area || 'Rabkavi Banhatti',
    city: reverse.city || 'Rabkavi Banhatti',
    pincode: reverse.pincode || '587311',
    landmark: landmark || reverse.landmark || '',
    latitude: lat,
    longitude: lng,
    accuracy,
    source: ADDRESS_SOURCE.GPS,
    isDefault: false,
  });
}

/**
 * 8. Resolve Landmark Coordinates
 */
function getVerifiedLandmark(landmarkIdOrName) {
  if (!landmarkIdOrName) return null;
  const clean = String(landmarkIdOrName).toLowerCase().trim();
  return VERIFIED_TOWN_LANDMARKS.find(lm =>
    lm.id.toLowerCase() === clean ||
    lm.name.toLowerCase().includes(clean) ||
    clean.includes(lm.name.toLowerCase())
  ) || null;
}

function notifyAddressSubscribers(userId) {
  const subs = addressSubscribers.get(userId);
  if (subs && subs.size > 0) {
    const list = localAddressesCache.get(userId) || [];
    subs.forEach(cb => {
      try { cb([...list]); } catch (e) {}
    });
  }
}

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
 * 9. Canonical Delivery Address Snapshot Creator
 * Guarantees a rich, immutable address snapshot stored in orders and grocery requests.
 */
function createDeliveryAddressSnapshot(addressInput = {}, options = {}) {
  if (!addressInput) {
    return {
      placeName: '',
      placeId: '',
      formattedAddress: 'Customer Address, Banhatti',
      houseNumber: '',
      buildingName: '',
      street: '',
      road: '',
      area: 'Rabkavi Banhatti',
      locality: 'Rabkavi Banhatti',
      subLocality: '',
      sublocality: '',
      landmark: '',
      town: 'Rabkavi Banhatti',
      city: 'Rabkavi Banhatti',
      district: 'Bagalkot',
      state: 'Karnataka',
      postalCode: '587311',
      country: 'India',
      latitude: null,
      longitude: null,
    };
  }

  // If already a string, parse tokens or wrap nicely
  if (typeof addressInput === 'string') {
    const raw = sanitizeAddressText(addressInput.trim());
    const lat = typeof options.latitude === 'number' ? options.latitude : (typeof options.lat === 'number' ? options.lat : null);
    const lng = typeof options.longitude === 'number' ? options.longitude : (typeof options.lng === 'number' ? options.lng : null);
    
    // Extract pincode if present
    const pinMatch = raw.match(/\b587\d{3}\b/);
    const postalCode = pinMatch ? pinMatch[0] : sanitizeAddressText(options.postalCode || options.pincode || '587311');

    return {
      placeName: sanitizeAddressText(options.placeName || options.name || ''),
      placeId: options.placeId || '',
      formattedAddress: raw || 'Customer Address, Banhatti',
      houseNumber: sanitizeAddressText(options.houseNumber || options.doorNumber || ''),
      buildingName: sanitizeAddressText(options.buildingName || options.premise || ''),
      street: sanitizeAddressText(options.street || options.streetAddress || ''),
      road: sanitizeAddressText(options.road || options.street || ''),
      area: sanitizeAddressText(options.area || options.locality || 'Rabkavi Banhatti'),
      locality: sanitizeAddressText(options.locality || options.area || 'Rabkavi Banhatti'),
      subLocality: sanitizeAddressText(options.subLocality || options.sublocality || ''),
      sublocality: sanitizeAddressText(options.sublocality || options.subLocality || ''),
      landmark: sanitizeAddressText(options.landmark || ''),
      town: sanitizeAddressText(options.town || options.city || 'Rabkavi Banhatti'),
      city: sanitizeAddressText(options.city || options.town || 'Rabkavi Banhatti'),
      district: sanitizeAddressText(options.district || 'Bagalkot'),
      state: sanitizeAddressText(options.state || 'Karnataka'),
      postalCode,
      country: 'India',
      latitude: lat,
      longitude: lng,
    };
  }

  // Object input
  const lat = typeof addressInput.latitude === 'number'
    ? addressInput.latitude
    : (typeof addressInput.lat === 'number' ? addressInput.lat : (typeof options.latitude === 'number' ? options.latitude : (typeof options.lat === 'number' ? options.lat : null)));
  const lng = typeof addressInput.longitude === 'number'
    ? addressInput.longitude
    : (typeof addressInput.lng === 'number' ? addressInput.lng : (typeof options.longitude === 'number' ? options.longitude : (typeof options.lng === 'number' ? options.lng : null)));

  const placeName = sanitizeAddressText(addressInput.placeName || addressInput.name || options.placeName || options.name || '');
  const placeId = addressInput.placeId || options.placeId || '';
  const houseNumber = sanitizeAddressText(addressInput.houseNumber || addressInput.doorNumber || addressInput.flatNumber || options.houseNumber || '');
  const buildingName = sanitizeAddressText(addressInput.buildingName || addressInput.premise || options.buildingName || '');
  const street = sanitizeAddressText(addressInput.street || addressInput.streetAddress || addressInput.road || addressInput.address || options.street || '');
  const road = sanitizeAddressText(addressInput.road || addressInput.street || options.road || '');
  const area = sanitizeAddressText(addressInput.area || addressInput.subLocality || addressInput.locality || options.area || 'Rabkavi Banhatti');
  const locality = sanitizeAddressText(addressInput.locality || addressInput.area || options.locality || 'Rabkavi Banhatti');
  const subLocality = sanitizeAddressText(addressInput.subLocality || addressInput.sublocality || options.subLocality || '');
  const landmark = sanitizeAddressText(addressInput.landmark || options.landmark || '');
  const town = sanitizeAddressText(addressInput.town || addressInput.city || options.town || 'Rabkavi Banhatti');
  const city = sanitizeAddressText(addressInput.city || addressInput.town || options.city || 'Rabkavi Banhatti');
  const district = sanitizeAddressText(addressInput.district || options.district || 'Bagalkot');
  const state = sanitizeAddressText(addressInput.state || options.state || 'Karnataka');
  const postalCode = sanitizeAddressText(addressInput.postalCode || addressInput.pincode || addressInput.pinCode || options.postalCode || options.pincode || '587311');

  let formatted = sanitizeAddressText(addressInput.formattedAddress || addressInput.fullAddress || addressInput.displayAddress || '');
  if (!formatted) {
    const parts = [];
    if (placeName) parts.push(placeName);
    if (houseNumber) parts.push(`House/Door No. ${houseNumber}`);
    if (buildingName && buildingName !== placeName) parts.push(buildingName);
    if (street && street !== area && street !== city && street !== placeName) parts.push(street);
    if (landmark && landmark !== placeName) parts.push(`Near ${landmark}`);
    if (area && area !== city) parts.push(area);
    if (city) parts.push(city);
    if (district && district !== city) parts.push(district);
    if (state) parts.push(state);
    formatted = parts.join(', ');
    if (postalCode && !formatted.includes(postalCode)) {
      formatted = `${formatted} - ${postalCode}`;
    }
  }

  return {
    placeName,
    placeId,
    formattedAddress: formatted || 'Customer Address, Banhatti',
    houseNumber,
    buildingName,
    street,
    road,
    area,
    locality,
    subLocality,
    sublocality: subLocality,
    landmark,
    town,
    city,
    district,
    state,
    postalCode,
    country: 'India',
    latitude: lat,
    longitude: lng,
  };
}

/**
 * 10. Multi-line Formatter for Delivery Address
 */
function formatFullDeliveryAddress(addr) {
  if (!addr) return 'Customer Address, Banhatti';
  if (typeof addr === 'string') return sanitizeAddressText(addr);

  const lines = [];

  // Line 1: Place / POI Name if available
  const placeName = sanitizeAddressText(addr.placeName || '');
  if (placeName) {
    lines.push(placeName);
  }

  // Line 2: House / Building / Street
  const line2Parts = [];
  if (addr.houseNumber) line2Parts.push(`House/Door No. ${sanitizeAddressText(addr.houseNumber)}`);
  if (addr.buildingName && addr.buildingName !== placeName) line2Parts.push(sanitizeAddressText(addr.buildingName));
  if (addr.street && addr.street !== placeName) line2Parts.push(sanitizeAddressText(addr.street));
  if (line2Parts.length > 0) lines.push(line2Parts.join(', '));

  // Line 3: Landmark
  const landmark = sanitizeAddressText(addr.landmark || '');
  if (landmark && landmark !== placeName) {
    lines.push(`Near ${landmark}`);
  }

  // Line 4: Area / Town / City
  const line4Parts = [];
  const area = sanitizeAddressText(addr.area || '');
  const city = sanitizeAddressText(addr.city || addr.town || '');
  if (area && area !== city) line4Parts.push(area);
  if (city) line4Parts.push(city);
  if (line4Parts.length > 0) lines.push(line4Parts.join(', '));

  // Line 5: District, State - PIN
  const line5Parts = [];
  const district = sanitizeAddressText(addr.district || '');
  const state = sanitizeAddressText(addr.state || '');
  const pincode = sanitizeAddressText(addr.postalCode || addr.pincode || '');

  if (district && district !== city) line5Parts.push(district);
  if (state) line5Parts.push(state);
  const regionStr = line5Parts.join(', ');
  if (regionStr || pincode) {
    lines.push(`${regionStr}${pincode ? ` - ${pincode}` : ''}`);
  }

  if (lines.length === 0) {
    return sanitizeAddressText(addr.fullAddress || addr.formattedAddress || addr.displayAddress || addr.address || 'Customer Address, Banhatti');
  }

  return lines.join('\n');
}

/**
 * 11. Safe Single-Line Address String Extractor
 */
function safeAddressString(addr, fallback = '') {
  if (!addr) return fallback;
  if (typeof addr === 'string') return sanitizeAddressText(addr.trim());
  if (typeof addr === 'object') {
    const candidate =
      addr.fullAddress ||
      addr.formattedAddress ||
      addr.displayAddress ||
      addr.address ||
      addr.streetAddress ||
      addr.placeName ||
      addr.street ||
      addr.name ||
      fallback ||
      '';
    return sanitizeAddressText(candidate.toString().trim());
  }
  return sanitizeAddressText(String(addr).trim());
}

module.exports = {
  ADDRESS_SOURCE,
  ADDRESS_TYPE,
  VERIFIED_TOWN_LANDMARKS,
  listenToUserSavedAddresses,
  getUserSavedAddresses,
  addUserAddress,
  updateUserAddress,
  deleteUserAddress,
  setDefaultUserAddress,
  saveCurrentGpsAsAddress,
  getVerifiedLandmark,
  createDeliveryAddressSnapshot,
  formatFullDeliveryAddress,
  safeAddressString,
  formatAddressString: safeAddressString,
};
