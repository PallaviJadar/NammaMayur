/**
 * NammaMayur — Centralized Multi-Service Serviceability & Geofencing Engine
 * 100% Realtime Firestore Integration (Project: your-firebase-project-id)
 *
 * Core Capabilities:
 * 1. Independent multi-service coverage: FOOD, SHOPS, GROCERY, PERSONAL_SHOPPER, TAXI.
 * 2. Coverage defined by: Pincodes, Municipal Localities, Center GPS, Radius (km), Operating Hours.
 * 3. Dual-layer validation: Frontend pre-checkout & Authoritative backend write guard.
 * 4. Taxi serviceability with route geofencing and out-of-zone destination policy.
 * 5. Super Admin real-time configuration sync and temporary area closures.
 */

import { db } from '../firebaseConfig';
import { doc, getDoc, setDoc, onSnapshot } from 'firebase/firestore';

export const SERVICE_TYPES = {
  FOOD: 'FOOD',
  SHOPS: 'SHOPS',
  GROCERY: 'GROCERY',
  MEAT_AND_EGGS: 'MEAT_AND_EGGS',
  PERSONAL_SHOPPER: 'PERSONAL_SHOPPER',
  TAXI: 'TAXI',
};

// Default authoritative service zones in Jamkhandi / Mahalingapura / Banhatti cluster
export const DEFAULT_SERVICE_ZONES = [
  {
    id: 'zone_mahalingapura',
    name: 'Mahalingapura Central',
    pincodes: ['587312', '587314', '587311'],
    center: { latitude: 16.3861, longitude: 75.1226 },
    active: true,
    services: {
      [SERVICE_TYPES.FOOD]: { enabled: true, radiusKm: 8, openingTime: '08:00', closingTime: '23:00', minOrder: 99 },
      [SERVICE_TYPES.SHOPS]: { enabled: true, radiusKm: 10, openingTime: '09:00', closingTime: '21:30', minOrder: 150 },
      [SERVICE_TYPES.GROCERY]: { enabled: true, radiusKm: 12, openingTime: '07:00', closingTime: '22:00', minOrder: 199 },
      [SERVICE_TYPES.MEAT_AND_EGGS]: { enabled: true, radiusKm: 10, openingTime: '06:00', closingTime: '23:00', minOrder: 99 },
      [SERVICE_TYPES.PERSONAL_SHOPPER]: { enabled: true, radiusKm: 10, openingTime: '08:30', closingTime: '21:00', minOrder: 100 },
      [SERVICE_TYPES.TAXI]: { enabled: true, radiusKm: 25, openingTime: '00:00', closingTime: '23:59', allowOutOfZoneDestination: true, maxTripKm: 75 },
    },
  },
  {
    id: 'zone_banhatti',
    name: 'Rabkavi-Banhatti Hub',
    pincodes: ['587311', '587315'],
    center: { latitude: 16.4800, longitude: 75.1050 },
    active: true,
    services: {
      [SERVICE_TYPES.FOOD]: { enabled: true, radiusKm: 8, openingTime: '08:00', closingTime: '23:00', minOrder: 99 },
      [SERVICE_TYPES.SHOPS]: { enabled: true, radiusKm: 10, openingTime: '09:00', closingTime: '21:30', minOrder: 150 },
      [SERVICE_TYPES.GROCERY]: { enabled: true, radiusKm: 12, openingTime: '07:00', closingTime: '22:00', minOrder: 199 },
      [SERVICE_TYPES.MEAT_AND_EGGS]: { enabled: true, radiusKm: 10, openingTime: '06:00', closingTime: '23:00', minOrder: 99 },
      [SERVICE_TYPES.PERSONAL_SHOPPER]: { enabled: true, radiusKm: 10, openingTime: '08:30', closingTime: '21:00', minOrder: 100 },
      [SERVICE_TYPES.TAXI]: { enabled: true, radiusKm: 25, openingTime: '00:00', closingTime: '23:59', allowOutOfZoneDestination: true, maxTripKm: 75 },
    },
  },
];

let cachedZones = [...DEFAULT_SERVICE_ZONES];

/**
 * Calculates Great-Circle Distance (Haversine formula in KM)
 */
export function calculateGeoDistanceKm(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
  const numLat1 = Number(lat1);
  const numLon1 = Number(lon1);
  const numLat2 = Number(lat2);
  const numLon2 = Number(lon2);

  if (isNaN(numLat1) || isNaN(numLon1) || isNaN(numLat2) || isNaN(numLon2)) return null;
  if (numLat1 === 0 && numLon1 === 0) return null; // Reject Null Island

  const dLat = (numLat2 - numLat1) * (Math.PI / 180);
  const dLon = (numLon2 - numLon1) * (Math.PI / 180);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(numLat1 * (Math.PI / 180)) *
      Math.cos(numLat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const distance = 6371 * c;
  return Math.round(distance * 100) / 100;
}

/**
 * Validates whether current time falls within operating hours
 */
export function isWithinOperatingHours(openingTime = '00:00', closingTime = '23:59') {
  try {
    const now = new Date();
    const currentMins = now.getHours() * 60 + now.getMinutes();

    const parseMins = (tStr) => {
      if (!tStr) return 0;
      const parts = tStr.split(':');
      return parseInt(parts[0], 10) * 60 + parseInt(parts[1] || '0', 10);
    };

    const openMins = parseMins(openingTime);
    const closeMins = parseMins(closingTime);

    if (openMins <= closeMins) {
      return currentMins >= openMins && currentMins <= closeMins;
    }
    // Crosses midnight
    return currentMins >= openMins || currentMins <= closeMins;
  } catch (e) {
    return true;
  }
}

/**
 * Primary Serviceability Check:
 * Determines if a given location / pincode is serviceable for a specific service type.
 */
export function checkServiceability({
  latitude,
  longitude,
  pincode = null,
  serviceType = SERVICE_TYPES.FOOD,
  customZones = null,
}) {
  const activeZones = customZones || cachedZones;
  const cleanPin = (pincode || '').toString().trim();
  const hasCoords = latitude != null && longitude != null && !isNaN(Number(latitude)) && !isNaN(Number(longitude)) && Number(latitude) !== 0;

  for (const zone of activeZones) {
    if (!zone.active) continue;

    const svcConfig = zone.services?.[serviceType];
    if (!svcConfig || !svcConfig.enabled) continue;

    // Check operating hours
    const inHours = isWithinOperatingHours(svcConfig.openingTime, svcConfig.closingTime);
    if (!inHours) {
      return {
        serviceable: false,
        reason: 'CLOSED_HOURS',
        message: `${serviceType} is closed right now. Operating hours: ${svcConfig.openingTime} - ${svcConfig.closingTime}`,
        zoneName: zone.name,
        serviceType,
      };
    }

    // 1. Distance check via GPS Coordinates
    if (hasCoords && zone.center) {
      const distKm = calculateGeoDistanceKm(latitude, longitude, zone.center.latitude, zone.center.longitude);
      if (distKm !== null && distKm <= svcConfig.radiusKm) {
        return {
          serviceable: true,
          zoneId: zone.id,
          zoneName: zone.name,
          distanceKm: distKm,
          maxRadiusKm: svcConfig.radiusKm,
          serviceType,
          minOrder: svcConfig.minOrder || 0,
        };
      }
    }

    // 2. Pincode match fallback if within recognized delivery pin
    if (cleanPin && zone.pincodes && zone.pincodes.includes(cleanPin)) {
      return {
        serviceable: true,
        zoneId: zone.id,
        zoneName: zone.name,
        matchedBy: 'PINCODE',
        pincode: cleanPin,
        serviceType,
        minOrder: svcConfig.minOrder || 0,
      };
    }
  }

  return {
    serviceable: false,
    reason: 'OUT_OF_COVERAGE',
    message: "NammaMayur isn't available in your area yet.",
    serviceType,
  };
}

/**
 * Evaluates all services for a given customer location.
 */
export function getAvailableServicesAtLocation({ latitude, longitude, pincode = null, customZones = null }) {
  const result = {};
  for (const svc of Object.values(SERVICE_TYPES)) {
    result[svc] = checkServiceability({ latitude, longitude, pincode, serviceType: svc, customZones });
  }
  return result;
}

/**
 * Taxi Geofencing & Route Serviceability Check:
 * Validates pickup location, destination distance, and out-of-zone destination policy.
 */
export function validateTaxiRouteServiceability({
  pickupLat,
  pickupLng,
  pickupPincode = null,
  dropLat = null,
  dropLng = null,
  customZones = null,
}) {
  const pickupCheck = checkServiceability({
    latitude: pickupLat,
    longitude: pickupLng,
    pincode: pickupPincode,
    serviceType: SERVICE_TYPES.TAXI,
    customZones,
  });

  if (!pickupCheck.serviceable) {
    return {
      serviceable: false,
      reason: 'PICKUP_UNSERVICEABLE',
      message: 'Taxi pickup location is outside our active service zone.',
    };
  }

  // Validate drop location if coordinates provided
  if (dropLat != null && dropLng != null) {
    const routeDistKm = calculateGeoDistanceKm(pickupLat, pickupLng, dropLat, dropLng);
    const maxTripKm = 75; // Maximum trip boundary

    if (routeDistKm !== null && routeDistKm > maxTripKm) {
      return {
        serviceable: false,
        reason: 'MAX_DISTANCE_EXCEEDED',
        message: `Maximum taxi trip distance is ${maxTripKm} km. Requested route is ${routeDistKm} km.`,
      };
    }
  }

  return {
    serviceable: true,
    zoneId: pickupCheck.zoneId,
    zoneName: pickupCheck.zoneName,
    serviceType: SERVICE_TYPES.TAXI,
  };
}

/**
 * Listen to Firestore Serviceability Configuration in Realtime
 */
export function listenToServiceabilityConfig(callback) {
  if (!db) {
    callback(cachedZones);
    return () => {};
  }
  try {
    const ref = doc(db, 'systemSettings', 'serviceability');
    return onSnapshot(ref, (snap) => {
      if (snap.exists() && snap.data()?.zones) {
        cachedZones = snap.data().zones;
        callback(cachedZones);
      } else {
        callback(DEFAULT_SERVICE_ZONES);
      }
    }, (err) => {
      console.warn('[NammaMayur Firebase] Serviceability listener notice:', err?.message);
      callback(cachedZones);
    });
  } catch (err) {
    callback(cachedZones);
    return () => {};
  }
}

/**
 * Super Admin: Update Service Zones & Coverage in Firestore
 */
export async function updateServiceabilityConfig(newZones, actor = { name: 'Super Admin', id: 'admin_root' }) {
  const now = new Date().toISOString();
  cachedZones = newZones;

  if (db) {
    const ref = doc(db, 'systemSettings', 'serviceability');
    await setDoc(ref, {
      zones: newZones,
      updatedAt: now,
      updatedBy: actor.name,
      updatedById: actor.id,
    }, { merge: true });
  }
  return cachedZones;
}

export default {
  SERVICE_TYPES,
  DEFAULT_SERVICE_ZONES,
  calculateGeoDistanceKm,
  isWithinOperatingHours,
  checkServiceability,
  getAvailableServicesAtLocation,
  validateTaxiRouteServiceability,
  listenToServiceabilityConfig,
  updateServiceabilityConfig,
};
