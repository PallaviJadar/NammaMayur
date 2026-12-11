/**
 * Rider & Driver Staff Service - NammaMayur Platform Engine
 * 100% Realtime Firestore & RTDB Integration (Project: your-firebase-project-id)
 * Handles Driver Staff Registration, Dynamic Availability, and Live Telemetry
 */

import { isFirebaseConfigured, rtdb, db } from '../firebaseConfig';
import { ref, set, onValue, off, remove, serverTimestamp } from 'firebase/database';
import {
  doc, updateDoc, collection, query, where, getDocs, setDoc, deleteDoc, onSnapshot, increment
} from 'firebase/firestore';

export const DRIVER_TYPES = {
  DELIVERY: 'DELIVERY',
  TAXI: 'TAXI',
  BOTH: 'BOTH',
};

export const VEHICLE_TYPES = {
  BIKE: 'BIKE',
  AUTO: 'AUTO',
  CAR: 'CAR',
};

export const DRIVER_STATUS = {
  ONLINE: 'online',
  OFFLINE: 'offline',
  BUSY: 'busy',
};

let localRidersStore = [];

/**
 * 1. Register a new Driver / Staff member in Firestore 'riders' collection
 */
export async function registerDriver(driverData) {
  const newId = driverData.id || `drv_${Date.now()}`;
  const now = new Date().toISOString();

  const driverRecord = {
    id: newId,
    driverId: newId,
    name: driverData.name || 'Staff Driver',
    phone: driverData.phone || '',
    email: driverData.email || '',
    driverType: driverData.driverType || DRIVER_TYPES.BOTH, // DELIVERY, TAXI, BOTH
    vehicleType: driverData.vehicleType || VEHICLE_TYPES.BIKE, // BIKE, AUTO, CAR
    vehicleNumber: driverData.vehicleNumber || 'KA-01-EX-1234',
    licenseNumber: driverData.licenseNumber || 'DL-9876543210',
    area: driverData.area || 'Rabkavi Banhatti',
    rating: 5.0,
    totalDeliveries: 0,
    status: driverData.status || DRIVER_STATUS.ONLINE, // online, busy, offline
    active: driverData.active !== undefined ? driverData.active : true,
    currentOrderId: null,
    profileImage: driverData.profileImage || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=60',
    createdAt: now,
    updatedAt: now,
  };

  localRidersStore.unshift(driverRecord);

  if (db) {
    try {
      await setDoc(doc(db, 'riders', newId), driverRecord);
    } catch (err) {
      console.warn('[NammaMayur Firebase] registerDriver write notice:', err?.message);
    }
  }

  return driverRecord;
}

/**
 * 2. Update Driver Staff Details
 */
export async function updateDriver(driverId, updateFields) {
  const index = localRidersStore.findIndex(r => r.id === driverId);
  if (index !== -1) {
    localRidersStore[index] = {
      ...localRidersStore[index],
      ...updateFields,
      updatedAt: new Date().toISOString(),
    };
  }

  if (db) {
    try {
      await updateDoc(doc(db, 'riders', driverId), {
        ...updateFields,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('[NammaMayur Firebase] updateDriver notice:', err?.message);
    }
  }
}

/**
 * 3. Delete / Deactivate Driver
 */
export async function deleteDriver(driverId) {
  const index = localRidersStore.findIndex(r => r.id === driverId);
  if (index !== -1) {
    localRidersStore.splice(index, 1);
  }

  if (db) {
    try {
      await deleteDoc(doc(db, 'riders', driverId));
    } catch (err) {
      console.warn('[NammaMayur Firebase] deleteDriver notice:', err?.message);
    }
  }
}

/**
 * 4. Real-time listener for all riders/drivers in Firestore
 */
export function listenToRiders(callback) {
  if (!db) {
    callback(localRidersStore);
    return () => {};
  }

  try {
    const colRef = collection(db, 'riders');
    const unsubscribe = onSnapshot(colRef, (snap) => {
      const drivers = snap.docs.map(d => ({ id: d.id, driverId: d.id, ...d.data() }));
      drivers.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      localRidersStore = drivers;
      callback(drivers);
    }, (err) => {
      console.warn('[NammaMayur Firebase] Riders listener notice:', err?.message);
      callback(localRidersStore);
    });
    return unsubscribe;
  } catch (err) {
    callback(localRidersStore);
    return () => {};
  }
}

/**
 * 5. Get available, online and active drivers filtered by service type
 */
export async function getAvailableRiders(lat = 0, lng = 0, serviceType = null) {
  if (!db) {
    return localRidersStore.filter(r => {
      if (r.status !== DRIVER_STATUS.ONLINE || r.active === false) return false;
      if (serviceType === 'TAXI') return r.driverType === DRIVER_TYPES.TAXI || r.driverType === DRIVER_TYPES.BOTH;
      if (serviceType === 'DELIVERY') return r.driverType === DRIVER_TYPES.DELIVERY || r.driverType === DRIVER_TYPES.BOTH;
      return true;
    });
  }

  try {
    const colRef = collection(db, 'riders');
    const snap = await getDocs(colRef);

    if (snap.empty) return [];

    const drivers = snap.docs.map(d => ({ id: d.id, driverId: d.id, ...d.data() }));
    return drivers.filter(r => {
      const isOnline = r.status === DRIVER_STATUS.ONLINE || r.status === 'available' || r.status === 'online';
      if (!isOnline || r.active === false) return false;
      if (serviceType === 'TAXI') return r.driverType === DRIVER_TYPES.TAXI || r.driverType === DRIVER_TYPES.BOTH;
      if (serviceType === 'DELIVERY') return r.driverType === DRIVER_TYPES.DELIVERY || r.driverType === DRIVER_TYPES.BOTH;
      return true;
    });
  } catch (err) {
    console.warn('[NammaMayur Firebase] getAvailableRiders notice:', err?.message);
    return localRidersStore;
  }
}

/**
 * 6. Set rider online/offline status
 */
export async function setRiderStatus(riderId, status) {
  return updateDriver(riderId, { status, lastSeen: new Date().toISOString() });
}
export const updateDriverStatus = setRiderStatus;

/**
 * 7. Complete Delivery and increment counter & earnings
 */
export async function completeDelivery(riderId, orderId, payoutAmount = 0) {
  if (!db || !riderId) return;
  try {
    const riderRef = doc(db, 'riders', riderId);
    const updateObj = {
      status: DRIVER_STATUS.ONLINE,
      currentOrderId: null,
      totalDeliveries: increment(1),
      todayDeliveries: increment(1),
      updatedAt: new Date().toISOString(),
    };
    if (payoutAmount > 0) {
      updateObj.earnings = increment(payoutAmount);
      updateObj.todayEarnings = increment(payoutAmount);
    }
    await updateDoc(riderRef, updateObj);
  } catch (err) {
    console.warn('[NammaMayur Firebase] completeDelivery notice:', err?.message);
  }
}

/**
 * 8. Realtime Database Location Telemetry & GPS Stream Engine
 * Official Regional RTDB Endpoint: asia-southeast1
 */

// Active Location Watchers Store (riderId -> { stop: Function, lastCoords: Object })
const activeWatchers = new Map();

// Throttling thresholds: 5s minimum delta, 15m minimum distance
const MIN_INTERVAL_MS = 5000;
const MIN_DISTANCE_METERS = 15;

/**
 * Calculate distance between two GPS coordinates using the Haversine formula (km)
 */
export function calculateDistance(lat1, lon1, lat2, lon2) {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
  const numLat1 = Number(lat1);
  const numLon1 = Number(lon1);
  const numLat2 = Number(lat2);
  const numLon2 = Number(lon2);
  if (isNaN(numLat1) || isNaN(numLon1) || isNaN(numLat2) || isNaN(numLon2)) return null;

  const R = 6371; // Earth radius in km
  const dLat = (numLat2 - numLat1) * (Math.PI / 180);
  const dLon = (numLon2 - numLon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(numLat1 * (Math.PI / 180)) * Math.cos(numLat2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const d = R * c;
  return Math.round(d * 100) / 100;
}

/**
 * 8.1 Primary Rider Fleet Telemetry Node: /riderLocations/{riderId}
 */
/**
 * Sanitizes keys for Firebase Realtime Database
 * Firebase RTDB paths cannot contain '.', '#', '$', '[', or ']'
 */
export const sanitizeRtdbKey = (key) => {
  if (!key || typeof key !== 'string') return '';
  return key.replace(/[.#$\[\]]/g, '');
};

/**
 * 8.1 Staff Rider Telemetry Node: /riderLocations/{riderId}
 */
export const updateRiderLocation = async (riderId, telemetryOrLat, maybeLng) => {
  if (!isFirebaseConfigured || !rtdb || !riderId) return;
  const safeRiderId = sanitizeRtdbKey(riderId);
  if (!safeRiderId) return;
  try {
    const locationRef = ref(rtdb, `riderLocations/${safeRiderId}`);
    let payload;
    if (typeof telemetryOrLat === 'object' && telemetryOrLat !== null) {
      payload = {
        latitude: Number(telemetryOrLat.latitude),
        longitude: Number(telemetryOrLat.longitude),
        heading: Number(telemetryOrLat.heading || 0),
        speed: Number(telemetryOrLat.speed || 0),
        accuracy: Number(telemetryOrLat.accuracy || 0),
        riderId,
        activeOrderId: telemetryOrLat.activeOrderId || null,
        activeRideId: telemetryOrLat.activeRideId || null,
        updatedAt: serverTimestamp(),
      };
    } else {
      payload = {
        latitude: Number(telemetryOrLat || 0),
        longitude: Number(maybeLng || 0),
        heading: 0,
        speed: 0,
        accuracy: 0,
        riderId,
        updatedAt: serverTimestamp(),
      };
    }
    await set(locationRef, payload);
  } catch (e) {
    console.warn('[RTDB updateRiderLocation notice]:', e?.message);
  }
};

export const markRiderOffline = async (riderId) => {
  if (!isFirebaseConfigured || !rtdb || !riderId) return;
  const safeRiderId = sanitizeRtdbKey(riderId);
  if (!safeRiderId) return;
  try {
    const locationRef = ref(rtdb, `riderLocations/${safeRiderId}`);
    await remove(locationRef);
  } catch (e) {
    console.warn('[RTDB markRiderOffline notice]:', e?.message);
  }
};

export const listenToRiderLocation = (riderId, callback) => {
  if (!isFirebaseConfigured || !rtdb || !riderId) return () => {};
  const safeRiderId = sanitizeRtdbKey(riderId);
  if (!safeRiderId) return () => {};
  try {
    const locationRef = ref(rtdb, `riderLocations/${safeRiderId}`);
    onValue(locationRef, (snapshot) => {
      const data = snapshot.val();
      if (data) callback(data);
    });
    return () => off(locationRef);
  } catch (e) {
    return () => {};
  }
};

export const listenToAllRiderLocations = (callback) => {
  if (!isFirebaseConfigured || !rtdb) {
    callback([]);
    return () => {};
  }
  try {
    const locationsRef = ref(rtdb, 'riderLocations');
    onValue(locationsRef, (snapshot) => {
      const data = snapshot.val() || {};
      callback(Object.values(data));
    });
    return () => off(locationsRef);
  } catch (e) {
    callback([]);
    return () => {};
  }
};

/**
 * 8.2 Active Food/Shop Order Telemetry Node: /activeOrderLocations/{orderId}
 */
export const initActiveOrderLocationChannel = async (orderId, customerId, riderId) => {
  if (!isFirebaseConfigured || !rtdb || !orderId) return;
  const safeOrderId = sanitizeRtdbKey(orderId);
  if (!safeOrderId) return;
  try {
    const locationRef = ref(rtdb, `activeOrderLocations/${safeOrderId}`);
    await set(locationRef, {
      orderId,
      customerId: customerId || 'cust_guest',
      riderId: riderId || 'rider_001',
      latitude: 0,
      longitude: 0,
      heading: 0,
      speed: 0,
      accuracy: 0,
      status: 'assigned',
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    console.warn('[RTDB initActiveOrderLocationChannel notice]:', e?.message);
  }
};

export const updateActiveOrderLocation = async (orderId, customerId, riderId, telemetry) => {
  if (!isFirebaseConfigured || !rtdb || !orderId) return;
  const safeOrderId = sanitizeRtdbKey(orderId);
  if (!safeOrderId) return;
  try {
    const locationRef = ref(rtdb, `activeOrderLocations/${safeOrderId}`);
    await set(locationRef, {
      orderId,
      customerId: customerId || 'cust_guest',
      riderId: riderId || 'rider_001',
      latitude: Number(telemetry.latitude),
      longitude: Number(telemetry.longitude),
      heading: Number(telemetry.heading || 0),
      speed: Number(telemetry.speed || 0),
      accuracy: Number(telemetry.accuracy || 0),
      status: telemetry.status || 'in_transit',
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    console.warn('[RTDB updateActiveOrderLocation notice]:', e?.message);
  }
};

export const listenToActiveOrderLocation = (orderId, callback) => {
  if (!isFirebaseConfigured || !rtdb || !orderId) return () => {};
  const safeOrderId = sanitizeRtdbKey(orderId);
  if (!safeOrderId) return () => {};
  try {
    const locationRef = ref(rtdb, `activeOrderLocations/${safeOrderId}`);
    onValue(locationRef, (snapshot) => {
      const data = snapshot.val();
      if (data) callback(data);
    });
    return () => off(locationRef);
  } catch (e) {
    return () => {};
  }
};

export const cleanupActiveOrderLocationChannel = async (orderId) => {
  if (!isFirebaseConfigured || !rtdb || !orderId) return;
  const safeOrderId = sanitizeRtdbKey(orderId);
  if (!safeOrderId) return;
  try {
    const locationRef = ref(rtdb, `activeOrderLocations/${safeOrderId}`);
    await remove(locationRef);
  } catch (e) {}
};

/**
 * 8.3 Active Taxi Ride Telemetry Node: /activeRideLocations/{rideId}
 */
export const initActiveRideLocationChannel = async (rideId, customerId, driverId) => {
  if (!isFirebaseConfigured || !rtdb || !rideId) return;
  const safeRideId = sanitizeRtdbKey(rideId);
  if (!safeRideId) return;
  try {
    const locationRef = ref(rtdb, `activeRideLocations/${safeRideId}`);
    await set(locationRef, {
      rideId,
      customerId: customerId || 'cust_guest',
      driverId: driverId || 'driver_001',
      latitude: 0,
      longitude: 0,
      heading: 0,
      speed: 0,
      accuracy: 0,
      status: 'assigned',
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    console.warn('[RTDB initActiveRideLocationChannel notice]:', e?.message);
  }
};

export const updateActiveRideLocation = async (rideId, customerId, driverId, telemetry) => {
  if (!isFirebaseConfigured || !rtdb || !rideId) return;
  const safeRideId = sanitizeRtdbKey(rideId);
  if (!safeRideId) return;
  try {
    const locationRef = ref(rtdb, `activeRideLocations/${safeRideId}`);
    await set(locationRef, {
      rideId,
      customerId: customerId || 'cust_guest',
      driverId: driverId || 'driver_001',
      latitude: Number(telemetry.latitude),
      longitude: Number(telemetry.longitude),
      heading: Number(telemetry.heading || 0),
      speed: Number(telemetry.speed || 0),
      accuracy: Number(telemetry.accuracy || 0),
      status: telemetry.status || 'in_progress',
      updatedAt: serverTimestamp(),
    });
  } catch (e) {
    console.warn('[RTDB updateActiveRideLocation notice]:', e?.message);
  }
};

export const listenToActiveRideLocation = (rideId, callback) => {
  if (!isFirebaseConfigured || !rtdb || !rideId) return () => {};
  const safeRideId = sanitizeRtdbKey(rideId);
  if (!safeRideId) return () => {};
  try {
    const locationRef = ref(rtdb, `activeRideLocations/${safeRideId}`);
    onValue(locationRef, (snapshot) => {
      const data = snapshot.val();
      if (data) callback(data);
    });
    return () => off(locationRef);
  } catch (e) {
    return () => {};
  }
};

export const cleanupActiveRideLocationChannel = async (rideId) => {
  if (!isFirebaseConfigured || !rtdb || !rideId) return;
  const safeRideId = sanitizeRtdbKey(rideId);
  if (!safeRideId) return;
  try {
    const locationRef = ref(rtdb, `activeRideLocations/${safeRideId}`);
    await remove(locationRef);
  } catch (e) {}
};

/**
 * 8.4 Production-Safe Real GPS Watcher Engine
 * Automatically selects Native expo-location or Web navigator.geolocation
 * Enforces duty-bound lifecycle, movement & time throttling.
 */
export async function startRiderLocationWatcher({
  riderId,
  activeOrderId = null,
  activeRideId = null,
  customerId = null,
  onLocationUpdate = null,
  onError = null,
}) {
  if (!riderId) {
    if (onError) onError(new Error('riderId is required to start GPS watcher'));
    return null;
  }

  // Stop any previous active watcher for this rider
  stopRiderLocationWatcher(riderId);

  const handlePosition = async (rawCoords) => {
    const latitude = Number(rawCoords.latitude);
    const longitude = Number(rawCoords.longitude);
    if (isNaN(latitude) || isNaN(longitude)) return;
    if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return;

    const now = Date.now();
    const existing = activeWatchers.get(riderId);
    if (existing?.lastCoords) {
      const timeDiff = now - existing.lastCoords.time;
      const distKm = calculateDistance(existing.lastCoords.lat, existing.lastCoords.lng, latitude, longitude);
      const distMeters = distKm !== null ? distKm * 1000 : 0;

      // Throttle: ignore only if under 4s AND moved less than 3 meters
      if (timeDiff < 4000 && distMeters < 3) {
        return;
      }
    }

    const telemetry = {
      latitude,
      longitude,
      heading: Number(rawCoords.heading || 0),
      speed: Number(rawCoords.speed || 0),
      accuracy: Number(rawCoords.accuracy || 0),
      riderId,
      activeOrderId,
      activeRideId,
      updatedAt: now,
    };

    activeWatchers.set(riderId, {
      ...(activeWatchers.get(riderId) || {}),
      lastCoords: { lat: latitude, lng: longitude, time: now },
    });

    // 1. Write private fleet telemetry (/riderLocations/{riderId})
    await updateRiderLocation(riderId, telemetry);

    // 2. Write active order telemetry (/activeOrderLocations/{activeOrderId})
    if (activeOrderId) {
      await updateActiveOrderLocation(activeOrderId, customerId || 'cust_guest', riderId, telemetry);
    }

    // 3. Write active ride telemetry (/activeRideLocations/{activeRideId})
    if (activeRideId) {
      await updateActiveRideLocation(activeRideId, customerId || 'cust_guest', riderId, telemetry);
    }

    if (onLocationUpdate) {
      onLocationUpdate(telemetry);
    }
  };

  // Check for Native expo-location
  let LocationModule = null;
  try {
    LocationModule = require('expo-location');
  } catch (e) {}

  const isNative = typeof navigator === 'undefined' || (typeof navigator !== 'undefined' && navigator.product === 'ReactNative');

  // 1. Native Mobile Device (Android / iOS via expo-location)
  if (LocationModule && typeof LocationModule.requestForegroundPermissionsAsync === 'function') {
    try {
      let { status } = await LocationModule.getForegroundPermissionsAsync();
      if (status !== 'granted') {
        const req = await LocationModule.requestForegroundPermissionsAsync();
        status = req.status;
      }

      if (status !== 'granted') {
        const permErr = new Error('Location permission denied by user');
        if (onError) onError(permErr);
        return null;
      }

      // Check device GPS provider
      try {
        const isLocationEnabled = await LocationModule.isLocationEnabledAsync();
        if (!isLocationEnabled) {
          console.warn('[RiderService] Device location services (GPS) are turned off.');
          if (onError) onError(new Error('Device location services (GPS) are turned off'));
        }
      } catch (e) {}

      // Immediately fetch current stationary GPS position so rider appears on map with zero movement required
      try {
        const initialPos = await LocationModule.getCurrentPositionAsync({
          accuracy: LocationModule.Accuracy.Balanced,
        });
        if (initialPos?.coords) {
          await handlePosition(initialPos.coords);
        }
      } catch (e) {
        console.warn('[RiderService] Initial GPS position query notice:', e?.message);
      }

      // Start continuous background/foreground position watcher
      const subscription = await LocationModule.watchPositionAsync(
        {
          accuracy: LocationModule.Accuracy.Balanced,
          timeInterval: 4000,
          distanceInterval: 3,
        },
        (location) => {
          if (location?.coords) {
            handlePosition(location.coords);
          }
        }
      );

      const stopFn = () => {
        try { subscription.remove(); } catch (e) {}
      };

      const prev = activeWatchers.get(riderId);
      activeWatchers.set(riderId, { stop: stopFn, lastCoords: prev?.lastCoords || null });
      return stopFn;
    } catch (err) {
      if (onError) onError(err);
      return null;
    }
  }

  // 2. Web Browser Environment (navigator.geolocation)
  if (typeof navigator !== 'undefined' && navigator.geolocation) {
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (pos?.coords) {
            handlePosition(pos.coords);
          }
        },
        (err) => {
          if (onError) onError(err);
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );

      const watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (pos?.coords) {
            handlePosition({
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              heading: pos.coords.heading || 0,
              speed: pos.coords.speed || 0,
              accuracy: pos.coords.accuracy || 0,
            });
          }
        },
        (err) => {
          if (onError) onError(err);
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 3000,
        }
      );

      const stopFn = () => {
        try { navigator.geolocation.clearWatch(watchId); } catch (e) {}
      };

      const prev = activeWatchers.get(riderId);
      activeWatchers.set(riderId, { stop: stopFn, lastCoords: prev?.lastCoords || null });
      return stopFn;
    } catch (err) {
      if (onError) onError(err);
      return null;
    }
  }

  // Fallback
  const noopStop = () => {};
  activeWatchers.set(riderId, { stop: noopStop, lastCoords: null });
  return noopStop;
}

/**
 * 8.5 Stop GPS Watcher and clean up subscriptions
 */
export function stopRiderLocationWatcher(riderId) {
  if (!riderId) return;
  if (activeWatchers.has(riderId)) {
    const watcher = activeWatchers.get(riderId);
    if (watcher?.stop) {
      try { watcher.stop(); } catch (e) {}
    }
    activeWatchers.delete(riderId);
  }
}

/**
 * 9. Real-time authoritative listener for a specific rider's orders
 * Queries Firestore orders collection matching both riderId and driverId,
 * merges, deduplicates by order ID, and sorts chronologically descending.
 */
export function listenToRiderOrders(riderId, callback) {
  if (!db || !riderId) {
    if (callback) callback([]);
    return () => {};
  }

  try {
    const colRef = collection(db, 'orders');
    const q1 = query(colRef, where('riderId', '==', riderId));
    const q2 = query(colRef, where('driverId', '==', riderId));

    const ordersMap = new Map();

    const emit = () => {
      const allOrders = Array.from(ordersMap.values());
      allOrders.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      if (callback) callback(allOrders);
    };

    const unsub1 = onSnapshot(q1, (snap) => {
      snap.docs.forEach((d) => {
        ordersMap.set(d.id, { id: d.id, ...d.data() });
      });
      snap.docChanges().forEach((change) => {
        if (change.type === 'removed') {
          ordersMap.delete(change.doc.id);
        }
      });
      emit();
    }, (err) => {
      console.warn('[listenToRiderOrders q1 error]:', err?.message);
    });

    const unsub2 = onSnapshot(q2, (snap) => {
      snap.docs.forEach((d) => {
        ordersMap.set(d.id, { id: d.id, ...d.data() });
      });
      snap.docChanges().forEach((change) => {
        if (change.type === 'removed') {
          ordersMap.delete(change.doc.id);
        }
      });
      emit();
    }, (err) => {
      console.warn('[listenToRiderOrders q2 error]:', err?.message);
    });

    return () => {
      unsub1();
      unsub2();
      ordersMap.clear();
    };
  } catch (err) {
    console.warn('[listenToRiderOrders setup error]:', err?.message);
    if (callback) callback([]);
    return () => {};
  }
}

