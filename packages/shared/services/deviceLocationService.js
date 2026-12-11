/**
 * Production-Grade Device Location & Real-Time GPS Service
 * NammaMayur Platform
 * 
 * Unifies Native (expo-location) and Web (navigator.geolocation) location acquisition.
 * Enforces strict coordinate validation, accuracy grading, and freshness checks.
 * NEVER returns fake/dummy coordinates on failure.
 */

const LOCATION_ACCURACY_THRESHOLD = {
  HIGH: 30,       // <= 30 meters
  ACCEPTABLE: 150, // <= 150 meters
  POOR: 300,      // > 300 meters is flagged as inaccurate
};

const LOCATION_ERROR_CODES = {
  PERMISSION_DENIED: 'PERMISSION_DENIED',
  POSITION_UNAVAILABLE: 'POSITION_UNAVAILABLE',
  TIMEOUT: 'TIMEOUT',
  NOT_SUPPORTED: 'NOT_SUPPORTED',
  STALE_DATA: 'STALE_DATA',
  UNKNOWN_ERROR: 'UNKNOWN_ERROR',
};

/**
 * Validates whether coordinates are physically valid geographic points
 */
function isValidCoordinate(latitude, longitude) {
  if (typeof latitude === 'string') latitude = parseFloat(latitude);
  if (typeof longitude === 'string') longitude = parseFloat(longitude);
  if (typeof latitude !== 'number' || typeof longitude !== 'number') return false;
  if (isNaN(latitude) || isNaN(longitude)) return false;
  if (latitude < -90 || latitude > 90) return false;
  if (longitude < -180 || longitude > 180) return false;
  // Exclude null island (0, 0)
  if (latitude === 0 && longitude === 0) return false;
  return true;
}

/**
 * Grades accuracy in meters
 */
function getAccuracyLevel(accuracyMeters) {
  const acc = Number(accuracyMeters);
  if (isNaN(acc) || acc <= 0) return 'UNKNOWN';
  if (acc <= LOCATION_ACCURACY_THRESHOLD.HIGH) return 'HIGH';
  if (acc <= LOCATION_ACCURACY_THRESHOLD.ACCEPTABLE) return 'ACCEPTABLE';
  if (acc <= LOCATION_ACCURACY_THRESHOLD.POOR) return 'MODERATE';
  return 'POOR';
}

/**
 * Human-readable accuracy description for UI displays
 */
function formatAccuracyDescription(accuracyMeters) {
  const acc = Math.round(Number(accuracyMeters) || 0);
  if (!acc) return 'Accuracy unknown';
  if (acc <= LOCATION_ACCURACY_THRESHOLD.HIGH) {
    return `High accuracy (±${acc}m)`;
  }
  if (acc <= LOCATION_ACCURACY_THRESHOLD.ACCEPTABLE) {
    return `Approximate location (±${acc}m)`;
  }
  return `Low accuracy GPS (±${acc}m)`;
}

/**
 * Checks if location timestamp is fresh (< maxAgeMs)
 */
function isLocationFresh(timestampOrIso, maxAgeMs = 60000) {
  if (!timestampOrIso) return false;
  const timeMs = typeof timestampOrIso === 'string' ? new Date(timestampOrIso).getTime() : Number(timestampOrIso);
  if (isNaN(timeMs)) return false;
  const ageMs = Date.now() - timeMs;
  return ageMs >= 0 && ageMs <= maxAgeMs;
}

/**
 * Universal Hardware GPS Getter:
 * Checks Expo Native location first, falls back to Web navigator.geolocation.
 * Never invents or silently returns fallback coordinates.
 */
async function getCurrentDeviceLocation({
  highAccuracy = true,
  timeoutMs = 15000,
  maxAgeMs = 10000,
} = {}) {
  // 1. Try Native expo-location (iOS / Android)
  let LocationModule = null;
  const isNative = typeof navigator === 'undefined' || !navigator.userAgent;

  try {
    LocationModule = require('expo-location');
  } catch (e) {
    LocationModule = null;
  }

  if (LocationModule && isNative) {
    try {
      const { status } = await LocationModule.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        return {
          success: false,
          code: LOCATION_ERROR_CODES.PERMISSION_DENIED,
          message: 'Location permission was denied. Please allow GPS access in device settings or pick location manually.',
          coords: null,
        };
      }

      const isProviderEnabled = await LocationModule.hasServicesEnabledAsync();
      if (!isProviderEnabled) {
        return {
          success: false,
          code: LOCATION_ERROR_CODES.POSITION_UNAVAILABLE,
          message: 'Device location services (GPS) are turned off. Please turn on GPS or enter address manually.',
          coords: null,
        };
      }

      const position = await LocationModule.getCurrentPositionAsync({
        accuracy: highAccuracy ? LocationModule.Accuracy.High : LocationModule.Accuracy.Balanced,
        timeInterval: 2000,
        maxAge: maxAgeMs,
      });

      if (!position || !position.coords) {
        return {
          success: false,
          code: LOCATION_ERROR_CODES.POSITION_UNAVAILABLE,
          message: 'Unable to retrieve GPS satellite fix.',
          coords: null,
        };
      }

      const { latitude, longitude, accuracy, heading, speed } = position.coords;
      if (!isValidCoordinate(latitude, longitude)) {
        return {
          success: false,
          code: LOCATION_ERROR_CODES.POSITION_UNAVAILABLE,
          message: 'Device returned invalid GPS coordinates.',
          coords: null,
        };
      }

      const now = Date.now();
      return {
        success: true,
        coords: {
          latitude: Number(latitude),
          longitude: Number(longitude),
          accuracy: Math.round(accuracy || 15),
          heading: Number(heading || 0),
          speed: Number(speed || 0),
          capturedAt: new Date(position.timestamp || now).toISOString(),
          timestamp: position.timestamp || now,
          source: 'NATIVE_EXPO_GPS',
        },
      };
    } catch (nativeErr) {
      console.warn('[Native Location Error]:', nativeErr?.message);
      return {
        success: false,
        code: LOCATION_ERROR_CODES.POSITION_UNAVAILABLE,
        message: nativeErr?.message || 'Failed to acquire native GPS fix.',
        coords: null,
      };
    }
  }

  // 2. Web / Browser navigator.geolocation
  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    return new Promise((resolve) => {
      let resolved = false;

      const timer = setTimeout(() => {
        if (!resolved) {
          resolved = true;
          resolve({
            success: false,
            code: LOCATION_ERROR_CODES.TIMEOUT,
            message: 'GPS location request timed out. Move outdoors or select your location manually.',
            coords: null,
          });
        }
      }, timeoutMs);

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (resolved) return;
          resolved = true;
          clearTimeout(timer);

          if (!pos || !pos.coords) {
            resolve({
              success: false,
              code: LOCATION_ERROR_CODES.POSITION_UNAVAILABLE,
              message: 'Browser returned empty geolocation coordinates.',
              coords: null,
            });
            return;
          }

          const { latitude, longitude, accuracy, heading, speed } = pos.coords;
          if (!isValidCoordinate(latitude, longitude)) {
            resolve({
              success: false,
              code: LOCATION_ERROR_CODES.POSITION_UNAVAILABLE,
              message: 'Browser returned invalid geographic coordinates.',
              coords: null,
            });
            return;
          }

          const now = Date.now();
          resolve({
            success: true,
            coords: {
              latitude: Number(latitude),
              longitude: Number(longitude),
              accuracy: Math.round(accuracy || 15),
              heading: Number(heading || 0),
              speed: Number(speed || 0),
              capturedAt: new Date(pos.timestamp || now).toISOString(),
              timestamp: pos.timestamp || now,
              source: 'BROWSER_GEOLOCATION_GPS',
            },
          });
        },
        (err) => {
          if (resolved) return;
          resolved = true;
          clearTimeout(timer);

          let code = LOCATION_ERROR_CODES.UNKNOWN_ERROR;
          let message = 'Unable to get your current location.';

          if (err.code === 1) { // PERMISSION_DENIED
            code = LOCATION_ERROR_CODES.PERMISSION_DENIED;
            message = 'Location permission was denied. Please allow location access in your browser or type address manually.';
          } else if (err.code === 2) { // POSITION_UNAVAILABLE
            code = LOCATION_ERROR_CODES.POSITION_UNAVAILABLE;
            message = 'GPS signal unavailable. Please ensure location is enabled on your device.';
          } else if (err.code === 3) { // TIMEOUT
            code = LOCATION_ERROR_CODES.TIMEOUT;
            message = 'GPS location search timed out. Move to an open area or select location manually.';
          }

          resolve({
            success: false,
            code,
            message,
            coords: null,
          });
        },
        {
          enableHighAccuracy: highAccuracy,
          timeout: timeoutMs,
          maximumAge: maxAgeMs,
        }
      );
    });
  }

  // 3. Fallback when neither Native nor Web Geolocation is present
  return {
    success: false,
    code: LOCATION_ERROR_CODES.NOT_SUPPORTED,
    message: 'Hardware location services are not available on this platform. Please enter location manually.',
    coords: null,
  };
}

/**
 * Continuous GPS Watcher for Rider Live Tracking
 */
function watchDeviceLocation({
  onLocation,
  onError,
  highAccuracy = true,
  distanceIntervalMeters = 5,
  timeIntervalMs = 3000,
} = {}) {
  let LocationModule = null;
  const isNative = typeof navigator === 'undefined' || !navigator.userAgent;

  try {
    LocationModule = require('expo-location');
  } catch (e) {
    LocationModule = null;
  }

  // 1. Native Watcher
  if (LocationModule && isNative) {
    let subscription = null;
    let isCancelled = false;

    LocationModule.requestForegroundPermissionsAsync().then(({ status }) => {
      if (status !== 'granted') {
        if (onError) onError({ code: LOCATION_ERROR_CODES.PERMISSION_DENIED, message: 'GPS permission denied' });
        return;
      }

      LocationModule.watchPositionAsync(
        {
          accuracy: highAccuracy ? LocationModule.Accuracy.High : LocationModule.Accuracy.Balanced,
          distanceInterval: distanceIntervalMeters,
          timeInterval: timeIntervalMs,
        },
        (pos) => {
          if (isCancelled) return;
          if (pos?.coords && isValidCoordinate(pos.coords.latitude, pos.coords.longitude)) {
            const now = Date.now();
            onLocation({
              latitude: Number(pos.coords.latitude),
              longitude: Number(pos.coords.longitude),
              accuracy: Math.round(pos.coords.accuracy || 15),
              heading: Number(pos.coords.heading || 0),
              speed: Number(pos.coords.speed || 0),
              capturedAt: new Date(pos.timestamp || now).toISOString(),
              timestamp: pos.timestamp || now,
            });
          }
        }
      ).then((sub) => {
        subscription = sub;
      }).catch((err) => {
        if (onError) onError({ code: LOCATION_ERROR_CODES.POSITION_UNAVAILABLE, message: err?.message });
      });
    });

    return () => {
      isCancelled = true;
      if (subscription && typeof subscription.remove === 'function') {
        subscription.remove();
      }
    };
  }

  // 2. Web Watcher
  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (pos?.coords && isValidCoordinate(pos.coords.latitude, pos.coords.longitude)) {
          const now = Date.now();
          onLocation({
            latitude: Number(pos.coords.latitude),
            longitude: Number(pos.coords.longitude),
            accuracy: Math.round(pos.coords.accuracy || 15),
            heading: Number(pos.coords.heading || 0),
            speed: Number(pos.coords.speed || 0),
            capturedAt: new Date(pos.timestamp || now).toISOString(),
            timestamp: pos.timestamp || now,
          });
        }
      },
      (err) => {
        if (onError) {
          onError({
            code: err.code === 1 ? LOCATION_ERROR_CODES.PERMISSION_DENIED : LOCATION_ERROR_CODES.POSITION_UNAVAILABLE,
            message: err.message,
          });
        }
      },
      {
        enableHighAccuracy: highAccuracy,
        maximumAge: 5000,
        timeout: 15000,
      }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }

  return () => {};
}

module.exports = {
  LOCATION_ACCURACY_THRESHOLD,
  LOCATION_ERROR_CODES,
  isValidCoordinate,
  getAccuracyLevel,
  formatAccuracyDescription,
  isLocationFresh,
  getCurrentDeviceLocation,
  watchDeviceLocation,
};
