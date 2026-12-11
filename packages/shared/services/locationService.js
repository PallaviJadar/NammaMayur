/**
 * NammaMayur — Real GPS & Municipal Landmark Location Engine
 * Cross-Platform Geolocation, Address Validation & Navigation Routing
 */

import { calculateGeoDistanceKm } from './serviceabilityService';

export const VERIFIED_LANDMARKS = [
  { id: 'lm_mhl_bus', name: 'Mahalingapura Bus Stand', area: 'Mahalingapura', pincode: '587312', latitude: 16.3872, longitude: 75.1235 },
  { id: 'lm_mhl_market', name: 'Main Market Circle', area: 'Mahalingapura', pincode: '587312', latitude: 16.3860, longitude: 75.1215 },
  { id: 'lm_mhl_hosp', name: 'Government Hospital', area: 'Mahalingapura', pincode: '587312', latitude: 16.3845, longitude: 75.1250 },
  { id: 'lm_bnh_bus', name: 'Banhatti Bus Terminal', area: 'Rabkavi-Banhatti', pincode: '587311', latitude: 16.4795, longitude: 75.1062 },
  { id: 'lm_rbk_circle', name: 'Rabkavi Shivaji Circle', area: 'Rabkavi', pincode: '587315', latitude: 16.4850, longitude: 75.1150 },
  { id: 'lm_rmp_gate', name: 'Ramapura Toll Gate', area: 'Ramapura', pincode: '587314', latitude: 16.3500, longitude: 75.1400 },
  { id: 'lm_jmk_stand', name: 'Jamkhandi Central Bus Stand', area: 'Jamkhandi', pincode: '587301', latitude: 16.5050, longitude: 75.2950 },
];

/**
 * Validates whether GPS coordinates are genuine, valid, and not Null Island (0,0).
 */
export function validateGpsCoordinates(lat, lng) {
  if (lat == null || lng == null) return false;
  const numLat = Number(lat);
  const numLng = Number(lng);

  if (isNaN(numLat) || isNaN(numLng)) return false;
  if (numLat === 0 && numLng === 0) return false; // Null island rejected
  if (numLat < -90 || numLat > 90) return false;
  if (numLng < -180 || numLng > 180) return false;

  return true;
}

/**
 * Request real hardware / browser GPS with high accuracy and fallback.
 */
export async function getCurrentHardwareLocation() {
  // 1. Browser Geolocation (Web)
  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    return new Promise((resolve, reject) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude, longitude, accuracy } = position.coords;
          if (!validateGpsCoordinates(latitude, longitude)) {
            reject(new Error('Invalid GPS coordinates received.'));
            return;
          }
          resolve({
            latitude,
            longitude,
            accuracy: accuracy || 10,
            timestamp: position.timestamp || Date.now(),
            source: 'GPS_HARDWARE',
          });
        },
        (error) => {
          reject(new Error(error.message || 'Unable to detect your current location.'));
        },
        { enableHighAccuracy: true, timeout: 12000, maximumAge: 10000 }
      );
    });
  }

  // 2. React Native Expo Location (Mobile)
  try {
    const Location = require('expo-location');
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      throw new Error('Location permission denied.');
    }
    const location = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Highest,
    });
    const { latitude, longitude, accuracy } = location.coords;
    if (!validateGpsCoordinates(latitude, longitude)) {
      throw new Error('Invalid GPS coordinates detected.');
    }
    return {
      latitude,
      longitude,
      accuracy: accuracy || 10,
      timestamp: location.timestamp || Date.now(),
      source: 'GPS_DEVICE',
    };
  } catch (e) {
    throw new Error(e.message || 'Unable to detect current GPS location.');
  }
}

/**
 * Finds the closest municipal landmark to given coordinates.
 */
export function findNearestLandmark(lat, lng) {
  if (!validateGpsCoordinates(lat, lng)) return null;

  let closest = null;
  let minDistance = Infinity;

  for (const lm of VERIFIED_LANDMARKS) {
    const dist = calculateGeoDistanceKm(lat, lng, lm.latitude, lm.longitude);
    if (dist !== null && dist < minDistance) {
      minDistance = dist;
      closest = { ...lm, distanceKm: dist };
    }
  }

  return closest;
}

/**
 * Builds Google Maps Navigation URL for Riders & Drivers
 */
export function buildGoogleMapsNavigationUrl({
  destinationLat,
  destinationLng,
  destinationAddress = '',
  originLat = null,
  originLng = null,
}) {
  const destCoords = `${destinationLat},${destinationLng}`;
  
  if (originLat != null && originLng != null) {
    return `https://www.google.com/maps/dir/?api=1&origin=${originLat},${originLng}&destination=${destCoords}&travelmode=driving`;
  }
  
  return `https://www.google.com/maps/dir/?api=1&destination=${destCoords}&travelmode=driving`;
}

export default {
  VERIFIED_LANDMARKS,
  validateGpsCoordinates,
  getCurrentHardwareLocation,
  findNearestLandmark,
  buildGoogleMapsNavigationUrl,
};
