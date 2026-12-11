/**
 * Taxi & Ride Management Service - NammaMayur Platform Engine
 * 100% Realtime Firestore Integration (Project: your-firebase-project-id)
 * Handles Dynamic Admin Fare Configuration, Ride Bookings, and Driver Allocation
 */

import { db, auth } from '../firebaseConfig';
import {
  collection, doc, getDoc, setDoc, updateDoc, onSnapshot, query, where, getDocs, writeBatch
} from 'firebase/firestore';
import {
  createCustomerNotification,
  createOtpNotification,
  syncOrderEventToCustomerNotification,
  sanitizeFirestorePayload,
  NOTIFICATION_TYPES,
} from './notificationService';
import { createAssignmentPayload } from './dispatchResolver';

import {
  DEFAULT_TAXI_FARE_RULES,
  captureFareConfigSnapshot,
  calculateLiveWaitingDetails,
  calculateAuthoritativeTaxiFare,
  adjustRideFare,
  formatTimerMmSs,
  formatWaitingDurationText,
} from './taxiBillingService';
import { createOrderBillingSnapshot } from './billingService';
import { normalizeCoordinates, sanitizeFirestoreDocument } from './firestoreSanitizer';

export const VEHICLE_TYPE = {
  BIKE: 'BIKE',
  AUTO: 'AUTO',
  CAR: 'CAR',
};

export const TAXI_VEHICLES = VEHICLE_TYPE;

export const RIDE_STATUS = {
  REQUESTED: 'requested',
  ADMIN_REVIEW: 'pending_admin_review',
  ADMIN_ACCEPTED: 'admin_accepted',
  DRIVER_ASSIGNED: 'driver_assigned',
  DRIVER_ACCEPTED: 'driver_accepted',
  DRIVER_ARRIVING: 'driver_arriving',
  ARRIVED: 'arrived',
  RIDE_STARTED: 'ride_started',
  RIDE_COMPLETED: 'ride_completed',
  CANCELLED: 'cancelled',
  REJECTED: 'rejected',
};

export const TERMINAL_RIDE_STATUSES = ['cancelled', 'rejected', 'delivered', 'completed', 'ride_completed'];

export const isTerminalRideStatus = (status) => {
  if (!status) return false;
  const s = String(status).toLowerCase();
  return TERMINAL_RIDE_STATUSES.includes(s) || s === RIDE_STATUS.CANCELLED || s === RIDE_STATUS.REJECTED || s === RIDE_STATUS.RIDE_COMPLETED;
};

export const isTerminalRide = (ride) => {
  if (!ride) return false;
  if (isTerminalRideStatus(ride.status)) return true;
  if ((ride.cancellationReason === 'payment_rejected' || ride.cancelReason === 'payment_rejected') && (ride.status === 'cancelled' || ride.status === 'rejected')) return true;
  if (ride.paymentStatus === 'rejected' && (ride.status === 'cancelled' || ride.status === 'rejected')) return true;
  return false;
};

export const DEFAULT_FARE_RULES = DEFAULT_TAXI_FARE_RULES;

export const MAYUR_LOCAL_LANDMARKS = [
  { id: 'quick_banhatti_bus_stand', name: 'Banhatti Bus Stand', area: 'Bus Stand Road', query: 'Banhatti Bus Stand, Rabkavi Banhatti, Karnataka, India', lat: 16.3452, lng: 75.1213, zoom: 18, icon: 'bus' },
  { id: 'quick_rabkavi_bus_stand', name: 'Rabkavi Bus Stand', area: 'Rabkavi', query: 'Rabkavi Bus Stand, Rabkavi Banhatti, Karnataka, India', lat: 16.3395, lng: 75.1142, zoom: 18, icon: 'bus' },
  { id: 'quick_sra_college', name: 'SRA College', area: 'Banhatti', query: 'SRA College, Rabkavi Banhatti, Karnataka, India', lat: 16.3512, lng: 75.1294, zoom: 18, icon: 'school' },
  { id: 'quick_teradal_bus_stand', name: 'Teradal Bus Stand', area: 'Teradal', query: 'Teradal Bus Stand, Teradal, Karnataka, India', lat: 16.4948, lng: 75.0503, zoom: 18, icon: 'bus' },
];

let cachedFareRules = { ...DEFAULT_FARE_RULES };
let localTaxiRidesStore = [];

/**
 * Helper: Calculate Haversine Distance between 2 coordinates in km (including realistic road curvature)
 */
export function calculateCoordDistance(lat1, lon1, lat2, lon2) {
  if (lat1 === undefined || lon1 === undefined || lat2 === undefined || lon2 === undefined) return null;
  const p1 = parseFloat(lat1);
  const l1 = parseFloat(lon1);
  const p2 = parseFloat(lat2);
  const l2 = parseFloat(lon2);
  if (isNaN(p1) || isNaN(l1) || isNaN(p2) || isNaN(l2)) return null;

  // Exact same point
  if (Math.abs(p1 - p2) < 0.00001 && Math.abs(l1 - l2) < 0.00001) {
    return 0;
  }

  const R = 6371; // Earth radius in km
  const dLat = (p2 - p1) * (Math.PI / 180);
  const dLon = (l2 - l1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(p1 * (Math.PI / 180)) * Math.cos(p2 * (Math.PI / 180)) *
    Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  const straightDistance = R * c;

  // Driving route curvature factor for town street grid (~1.22x straight-line)
  const drivingDistance = straightDistance * 1.22;

  // Format to 1 decimal place with minimum of 0.1 km for non-zero points
  return Math.max(0.1, Math.round(drivingDistance * 10) / 10);
}

/**
 * Helper: Estimate travel time in minutes based on vehicle speed
 */
export function estimateTravelTime(distanceKm, vehicleType = 'AUTO') {
  const dist = parseFloat(distanceKm);
  if (isNaN(dist) || dist <= 0) return 0;

  const type = (vehicleType || 'AUTO').toUpperCase();

  // Realistic municipal travel speeds in town & suburban corridors
  if (type === 'BIKE') {
    // 25 km/h avg speed -> ~2.4 mins per km + 1 min startup/traffic
    return Math.max(2, Math.round(dist * 2.4 + 1));
  } else if (type === 'CAR') {
    // 18 km/h avg speed (traffic, turns, slow town streets) -> ~3.3 mins per km + 3 mins
    return Math.max(4, Math.round(dist * 3.3 + 3));
  } else {
    // AUTO: 20 km/h avg speed -> ~3.0 mins per km + 2 mins
    return Math.max(3, Math.round(dist * 3.0 + 2));
  }
}

/**
 * 1. Fetch Dynamic Fare Settings from Firestore 'taxiSettings/fare_rules'
 */
export async function getFareSettings() {
  if (!db) return cachedFareRules;
  try {
    const snap = await getDoc(doc(db, 'taxiSettings', 'fare_rules'));
    if (snap.exists()) {
      cachedFareRules = { ...DEFAULT_FARE_RULES, ...snap.data() };
      return cachedFareRules;
    }
  } catch (err) {
    console.warn('[NammaMayur Firebase] getFareSettings notice:', err?.message);
  }
  return cachedFareRules;
}

/**
 * 2. Real-time listener for Fare Settings
 */
export function listenToFareSettings(callback) {
  if (!db) {
    callback(cachedFareRules);
    return () => {};
  }
  try {
    const ref = doc(db, 'taxiSettings', 'fare_rules');
    return onSnapshot(ref, (snap) => {
      if (snap.exists()) {
        const rules = { ...DEFAULT_FARE_RULES, ...snap.data() };
        cachedFareRules = rules;
        callback(rules);
      } else {
        callback(DEFAULT_FARE_RULES);
      }
    }, (err) => {
      console.warn('[NammaMayur Firebase] Fare settings listener notice:', err?.message);
      callback(cachedFareRules);
    });
  } catch (err) {
    callback(cachedFareRules);
    return () => {};
  }
}

/**
 * 3. Update Fare Settings (Admin Control)
 */
export async function updateFareSettings(newRules) {
  const updated = {
    ...newRules,
    updatedAt: new Date().toISOString(),
  };
  cachedFareRules = { ...newRules };

  if (db) {
    try {
      await setDoc(doc(db, 'taxiSettings', 'fare_rules'), updated, { merge: true });
    } catch (err) {
      console.warn('[NammaMayur Firebase] updateFareSettings notice:', err?.message);
    }
  }
  return cachedFareRules;
}

/**
 * 4. Calculate dynamic fare from live rules
 */
export function calculateDynamicFare(
  vehicleType = VEHICLE_TYPE.AUTO,
  distanceKm = 0,
  durationMins = null,
  customRules = null
) {
  const type = (vehicleType || VEHICLE_TYPE.AUTO).toUpperCase();
  const rules = (customRules || cachedFareRules)[type] || (customRules || cachedFareRules)[type.toLowerCase()] || DEFAULT_FARE_RULES[type] || DEFAULT_FARE_RULES.AUTO;

  const dist = Math.max(0, parseFloat(distanceKm) || 0);
  const time = durationMins !== null && durationMins !== undefined
    ? Math.max(0, parseFloat(durationMins) || 0)
    : estimateTravelTime(dist, type);

  const base = Number(rules.baseFare ?? (type === 'BIKE' ? 25 : type === 'CAR' ? 70 : 35));
  const baseDist = Number(rules.baseDistanceKm ?? (type === 'CAR' ? 4 : 2));
  const perKm = Number(rules.perKmFare ?? rules.perKmRate ?? (type === 'BIKE' ? 10 : type === 'CAR' ? 20 : 15));
  const perMin = Number(rules.perMinuteFare ?? 0);
  const minFare = Number(rules.minimumFare ?? (type === 'BIKE' ? 25 : type === 'CAR' ? 70 : 35));
  const waiting = Number(rules.waitingChargePerMinute ?? rules.waitingCharge ?? (type === 'CAR' ? 3 : 2));

  const extraDist = Math.max(0, dist - baseDist);
  const distanceCost = Math.round(extraDist * perKm);
  // Time/waiting charge is ₹0 at booking estimation (charged only after rider arrives at pickup, first 5 min free then ₹2/min)
  const timeCost = 0;

  const rawTotal = base + distanceCost;
  const finalTotal = Math.max(minFare, Math.round(rawTotal));

  return {
    vehicleType: type,
    estimatedFare: finalTotal,
    baseFare: base,
    baseDistanceKm: baseDist,
    perKmFare: perKm,
    perMinuteFare: perMin,
    distanceCost,
    timeCost: 0,
    minimumFare: minFare,
    waitingCharge: 0,
    freeWaitingMinutes: Number(rules.freeWaitingMinutes ?? 5),
    waitingChargePerMinute: Number(rules.waitingChargePerMinute ?? rules.waitingCharge ?? (type === 'CAR' ? 3 : 2)),
    distanceKm: dist,
    durationMins: time,
    isEstimated: true,
  };
}

/**
 * 4.1 Calculate Final Taxi Trip Fare from Actual Elapsed Waiting Time, Actual Trip Duration, and Real Distance
 */
export function calculateFinalTaxiTripFare({
  vehicleType = VEHICLE_TYPE.AUTO,
  actualDistanceKm = 0,
  actualDurationMinutes = 0,
  waitingMinutes = 0,
  customRules = null,
} = {}) {
  const type = (vehicleType || VEHICLE_TYPE.AUTO).toUpperCase();
  const rules = (customRules || cachedFareRules)[type] || (customRules || cachedFareRules)[type.toLowerCase()] || DEFAULT_FARE_RULES[type] || DEFAULT_FARE_RULES.AUTO;

  const dist = Math.max(0, parseFloat(actualDistanceKm) || 0);
  const tripTime = Math.max(0, parseFloat(actualDurationMinutes) || 0);
  const waitTime = Math.max(0, parseFloat(waitingMinutes) || 0);

  const base = Number(rules.baseFare ?? (type === 'BIKE' ? 25 : type === 'CAR' ? 70 : 35));
  const baseDist = Number(rules.baseDistanceKm ?? (type === 'CAR' ? 4 : 2));
  const perKm = Number(rules.perKmFare ?? rules.perKmRate ?? (type === 'BIKE' ? 10 : type === 'CAR' ? 20 : 15));
  const perMin = Number(rules.perMinuteFare ?? 0);
  const minFare = Number(rules.minimumFare ?? (type === 'BIKE' ? 25 : type === 'CAR' ? 70 : 35));
  const perMinWait = Number(rules.waitingChargePerMinute ?? rules.waitingCharge ?? (type === 'CAR' ? 3 : 2));

  // Distance charge for km exceeding base allowance
  const extraDist = Math.max(0, dist - baseDist);
  const distanceCost = Math.round(extraDist * perKm);

  // Actual trip duration cost
  const timeCost = Math.round(tripTime * perMin);

  // Waiting charge (First 5 minutes after arrival are grace / free, then ₹2/min)
  const freeWait = Number(rules.freeWaitingMinutes ?? 5);
  const billableWaitMinutes = Math.max(0, Math.round(waitTime - freeWait));
  const waitingCost = Math.round(billableWaitMinutes * perMinWait);

  const rawTotal = base + distanceCost + timeCost + waitingCost;
  const finalTotal = Math.max(minFare, Math.round(rawTotal));

  return {
    vehicleType: type,
    finalFare: finalTotal,
    baseFare: base,
    baseDistanceKm: baseDist,
    perKmFare: perKm,
    perMinuteFare: perMin,
    distanceCost,
    timeCost,
    waitingCost,
    minimumFare: minFare,
    waitingChargeRate: perMinWait,
    actualDistanceKm: dist,
    actualDurationMinutes: tripTime,
    waitingMinutes: waitTime,
    billableWaitingMinutes: billableWaitMinutes,
    isEstimated: false,
  };
}

/**
 * 5. Create Taxi Ride Request
 */
export async function createRideRequest(rideData) {
  if (!rideData) throw new Error('Missing ride request data');
  if (!rideData.pickupAddress || !rideData.pickupAddress.trim()) {
    throw new Error('Please provide a pickup location');
  }
  if (!rideData.dropAddress || !rideData.dropAddress.trim()) {
    throw new Error('Please provide a destination address');
  }

  const pNorm = (rideData.pickupAddress || '').trim().toLowerCase();
  const dNorm = (rideData.dropAddress || '').trim().toLowerCase();
  if (pNorm === dNorm && pNorm.length > 0) {
    throw new Error('Pickup and destination locations must be different.');
  }

  if (rideData.pickupCoords && rideData.dropCoords) {
    const pLat = parseFloat(rideData.pickupCoords.lat || rideData.pickupCoords.latitude);
    const pLng = parseFloat(rideData.pickupCoords.lng || rideData.pickupCoords.longitude);
    const dLat = parseFloat(rideData.dropCoords.lat || rideData.dropCoords.latitude);
    const dLng = parseFloat(rideData.dropCoords.lng || rideData.dropCoords.longitude);
    if (!isNaN(pLat) && !isNaN(pLng) && !isNaN(dLat) && !isNaN(dLng)) {
      const coordDist = calculateCoordDistance(pLat, pLng, dLat, dLng);
      if (coordDist !== null && coordDist < 0.05) {
        throw new Error('Pickup and destination must be distinct physical points.');
      }
    }
  }

  console.log('[TaxiBookingPipeline] Stage 1: Validating ride parameters & route', {
    vehicleType: rideData.vehicleType,
    pickup: rideData.pickupAddress,
    drop: rideData.dropAddress,
    coords: { pickup: rideData.pickupCoords, drop: rideData.dropCoords },
  });

  // Authoritative Backend Validation: Taxi & Rides Payment Method Allowed
  const { validateServicePaymentMethod } = require('./paymentSettingsService');
  await validateServicePaymentMethod({
    serviceType: 'RIDE_BOOKING',
    paymentMethod: rideData.paymentMethod || 'COD',
  });

  const newId = rideData.id || ('#RIDE' + Date.now().toString().slice(-6));
  const now = new Date().toISOString();

  const distVal = parseFloat(rideData.distanceKm) || 1.5;
  const durationVal = parseInt(rideData.durationMinutes || rideData.durationMins, 10) || estimateTravelTime(distVal);

  const fareCalc = calculateDynamicFare(
    rideData.vehicleType || VEHICLE_TYPE.AUTO,
    distVal,
    durationVal
  );

  let deliveryOtp = rideData.deliveryOtp;
  if (!deliveryOtp) {
    try {
      const { generateSecureRandom4DigitOtp } = require('./orderService');
      deliveryOtp = generateSecureRandom4DigitOtp();
    } catch (e) {
      deliveryOtp = String(Math.floor(1000 + Math.random() * 9000));
    }
  }

  const expiresAt = new Date(Date.now() + 3 * 3600 * 1000).toISOString();
  const canonicalOtpObj = {
    status: 'ACTIVE',
    verificationType: 'TAXI_PASSENGER',
    code: deliveryOtp,
    otpHash: deliveryOtp,
    expiresAt,
    attempts: 0,
    maxAttempts: 5,
    verifiedAt: null,
    verifiedBy: null,
    verifiedByRole: null,
  };

  console.log('[TaxiBookingPipeline] Stage 2: Capturing immutable fare configuration snapshot');
  const fareConfigSnapshot = typeof captureFareConfigSnapshot === 'function'
    ? captureFareConfigSnapshot(rideData.vehicleType || VEHICLE_TYPE.AUTO, cachedFareRules)
    : null;

  const safePickupCoords = normalizeCoordinates(rideData.pickupCoords);
  const safeDropCoords = normalizeCoordinates(rideData.dropCoords);

  console.log('[TaxiBookingPipeline] Stage 3: Constructing canonical ride record', { rideId: newId });
  const rideRecord = {
    id: newId,
    orderId: newId,
    displayId: newId,
    serviceType: 'RIDE_BOOKING',
    customerId: rideData.customerId || auth?.currentUser?.uid || 'cust_guest',
    customerName: rideData.customerName || 'Customer',
    customerPhone: rideData.customerPhone || '+91 9876543210',
    pickupAddress: rideData.pickupAddress || 'Current Location',
    dropAddress: rideData.dropAddress || 'Destination',
    pickupCoords: safePickupCoords,
    dropCoords: safeDropCoords,
    vehicleType: (rideData.vehicleType || VEHICLE_TYPE.AUTO).toUpperCase(),
    fareConfigSnapshot,
    estimatedFare: rideData.estimatedFare || fareCalc.estimatedFare,
    estimatedFareBreakdown: fareCalc,
    totalAmount: rideData.estimatedFare || fareCalc.estimatedFare,
    amount: rideData.estimatedFare || fareCalc.estimatedFare,
    fareBreakdown: fareCalc,
    distanceKm: `${distVal} km`,
    estimatedDistanceKm: distVal,
    durationMinutes: durationVal,
    estimatedDurationMinutes: durationVal,
    paymentMethod: rideData.paymentMethod || 'COD',
    paymentStatus: 'pending',
    status: RIDE_STATUS.REQUESTED,
    driverId: null,
    driverName: null,
    driverPhone: null,
    vehicleNumber: null,
    driverArrivedAt: null,
    waitingTimerStopsAt: null,
    rideStartedAt: null,
    tripCompletedAt: null,
    fareAdjustmentAmount: 0,
    fareAdjustmentReason: null,
    otp: canonicalOtpObj,
    deliveryOtp,
    otpAttempts: 0,
    otpVerified: false,
    otpLocked: false,
    otpExpiresAt: expiresAt,
    otpVerificationType: 'PASSENGER_PICKUP',
    cancelReason: null,
    createdAt: now,
    updatedAt: now,
    billingSnapshot: createOrderBillingSnapshot('RIDE_BOOKING', {
      baseAmount: fareConfigSnapshot.baseFare,
      baseFare: fareConfigSnapshot.baseFare,
      distanceCharge: fareCalc.distanceCost,
      waitingCharge: 0,
      total: rideData.estimatedFare || fareCalc.estimatedFare,
      grandTotal: rideData.estimatedFare || fareCalc.estimatedFare,
    }),
    timeline: {
      requested: now,
    },
  };

  const sanitizedRideRecord = sanitizeFirestoreDocument(rideRecord);
  localTaxiRidesStore.unshift(sanitizedRideRecord);

  console.log('[TaxiBookingPipeline] Stage 4: Atomic Firestore writeBatch (taxiRides & orders)');
  if (db) {
    try {
      const batch = writeBatch(db);
      batch.set(doc(db, 'taxiRides', newId), sanitizedRideRecord);
      batch.set(doc(db, 'orders', newId), sanitizedRideRecord);
      await batch.commit();
    } catch (err) {
      console.warn('[NammaMayur Firebase] createRideRequest write notice:', err?.message);
    }
  }

  console.log('[TaxiBookingPipeline] Stage 5: Recording lifecycle event & dispatching notifications');
  // Record Immutable Lifecycle Event
  try {
    const { recordOrderEvent } = require('./orderService');
    recordOrderEvent(newId, {
      event: 'ORDER_CREATED',
      newStatus: RIDE_STATUS.REQUESTED,
      actorId: rideRecord.customerId,
      actorName: rideRecord.customerName,
      actorRole: 'CUSTOMER',
      actorPhone: rideRecord.customerPhone,
      source: 'CUSTOMER_APP',
      metadata: { serviceType: 'RIDE_BOOKING', vehicleType: rideRecord.vehicleType, totalAmount: rideRecord.totalAmount },
    }).catch(() => {});
  } catch (e) {}

  // Dispatch Customer Notifications (Ride Requested & Passenger OTP)
  try {
    syncOrderEventToCustomerNotification(rideRecord, NOTIFICATION_TYPES.ORDER_PLACED).catch(() => {});
    createOtpNotification({
      customerId: rideRecord.customerId,
      orderId: newId,
      serviceType: 'RIDE_BOOKING',
      otpCode: deliveryOtp,
      vehicleType: rideRecord.vehicleType,
    }).catch(() => {});
  } catch (e) {}

  return rideRecord;
}

export const createTaxiRideBooking = createRideRequest;
export const createTaxiRide = createRideRequest;

/**
 * 6. Listen to all Taxi Rides in real-time
 */
export function listenToTaxiRides(callback) {
  if (!db) {
    callback(localTaxiRidesStore);
    return () => {};
  }
  try {
    const colRef = collection(db, 'taxiRides');
    return onSnapshot(colRef, (snap) => {
      const rides = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      rides.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      localTaxiRidesStore = rides;
      callback(rides);
    }, (err) => {
      console.warn('[NammaMayur Firebase] Taxi rides listener notice:', err?.message);
      callback(localTaxiRidesStore);
    });
  } catch (err) {
    callback(localTaxiRidesStore);
    return () => {};
  }
}

/**
 * 6.1 Listen to Customer's Taxi Rides
 */
export function listenToCustomerTaxiRides(customerId, callback) {
  if (!db || !customerId) {
    const userRides = localTaxiRidesStore.filter(r => r.customerId === customerId);
    callback(userRides);
    return () => {};
  }
  try {
    const q = query(collection(db, 'taxiRides'), where('customerId', '==', customerId));
    return onSnapshot(q, (snap) => {
      const rides = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      rides.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      callback(rides);
    }, (err) => {
      console.warn('[NammaMayur Firebase] Customer taxi rides listener notice:', err?.message);
      const userRides = localTaxiRidesStore.filter(r => r.customerId === customerId);
      callback(userRides);
    });
  } catch (err) {
    const userRides = localTaxiRidesStore.filter(r => r.customerId === customerId);
    callback(userRides);
    return () => {};
  }
}

/**
 * 6.5 Admin Accepts Taxi Ride Request (Enters ADMIN_ACCEPTED stage)
 */
export async function acceptTaxiRideByAdmin(rideId, adminUser = null) {
  let existingRide = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'taxiRides', rideId));
      if (snap.exists()) existingRide = snap.data();
    } catch (e) {}
  }
  if (!existingRide) {
    existingRide = localTaxiRidesStore.find(r => r.id === rideId);
  }

  const currentStatus = (existingRide?.status || '').toLowerCase();
  if (currentStatus === 'cancelled' || currentStatus === 'rejected' || currentStatus === 'delivered' || currentStatus === 'completed' || currentStatus === 'ride_completed') {
    throw new Error(`Cannot accept ride ${rideId}: Ride is in a terminal state ('${currentStatus}').`);
  }

  const adminId = adminUser?.uid || adminUser?.id || 'admin_ops';
  const adminName = adminUser?.displayName || adminUser?.name || 'Admin Operations';
  const now = new Date().toISOString();

  const updates = {
    status: RIDE_STATUS.ADMIN_ACCEPTED,
    adminAcceptedAt: now,
    adminAcceptedBy: adminId,
    adminAcceptedByName: adminName,
    updatedAt: now,
    [`timeline.${RIDE_STATUS.ADMIN_ACCEPTED}`]: now,
  };

  const idx = localTaxiRidesStore.findIndex(r => r.id === rideId);
  if (idx !== -1) {
    localTaxiRidesStore[idx] = { ...localTaxiRidesStore[idx], ...updates };
  }

  if (db) {
    try {
      const cleanUpdates = sanitizeFirestorePayload(updates);
      const batch = writeBatch(db);
      batch.set(doc(db, 'taxiRides', rideId), cleanUpdates, { merge: true });
      batch.set(doc(db, 'orders', rideId), cleanUpdates, { merge: true });
      await batch.commit();
    } catch (err) {
      console.warn('[NammaMayur Firebase] acceptTaxiRideByAdmin notice:', err?.message);
    }
  }

  // Record Immutable Lifecycle Event
  try {
    const { recordOrderEvent } = require('./orderService');
    recordOrderEvent(rideId, {
      event: 'ORDER_ACCEPTED',
      type: 'ORDER_ACCEPTED',
      previousStatus: currentStatus || RIDE_STATUS.REQUESTED,
      newStatus: RIDE_STATUS.ADMIN_ACCEPTED,
      actorId: adminId,
      actorName: adminName,
      actorRole: 'ADMIN',
      source: 'ADMIN_APP',
      metadata: { serviceType: 'RIDE_BOOKING', vehicleType: existingRide?.vehicleType },
      notes: `Admin ${adminName} accepted taxi ride request. Waiting for driver assignment.`,
    }).catch(() => {});
  } catch (e) {}

  // Sync to Customer Notification Center (Ride Accepted)
  try {
    const customerId = existingRide?.customerId || 'cust_guest';
    const rideObj = { ...(existingRide || {}), ...updates, id: rideId, orderId: rideId, customerId };
    syncOrderEventToCustomerNotification(rideObj, NOTIFICATION_TYPES.ORDER_ACCEPTED).catch(() => {});
  } catch (e) {}

  return { success: true, rideId, status: RIDE_STATUS.ADMIN_ACCEPTED };
}

/**
 * 7. Assign Driver to Taxi Ride (Admin Dispatch)
 */
export async function assignDriverToTaxiRide(
  rideId,
  driverId,
  driverName,
  driverPhoneOrOptions = '+91 98765 00000',
  vehicleNumberArg = null
) {
  let driverPhone = '+91 98765 00000';
  let vehicleNumber = vehicleNumberArg || null;
  let vehicleType = 'AUTO';
  let driverRating = 5.0;
  let adminId = 'admin_ops';
  let adminName = 'Admin Dispatch';
  let driverType = 'TAXI';

  if (typeof driverPhoneOrOptions === 'object' && driverPhoneOrOptions !== null) {
    driverPhone = driverPhoneOrOptions.driverPhone || driverPhoneOrOptions.phone || driverPhone;
    vehicleNumber = driverPhoneOrOptions.vehicleNumber || vehicleNumber;
    vehicleType = driverPhoneOrOptions.vehicleType || vehicleType;
    driverRating = driverPhoneOrOptions.driverRating || driverPhoneOrOptions.rating || driverRating;
    driverType = driverPhoneOrOptions.driverType || driverType;
    if (driverPhoneOrOptions.adminId) adminId = driverPhoneOrOptions.adminId;
    if (driverPhoneOrOptions.adminName) adminName = driverPhoneOrOptions.adminName;
  } else if (typeof driverPhoneOrOptions === 'string') {
    driverPhone = driverPhoneOrOptions;
  }

  // Lookup authoritative driver profile from Firestore
  if (db && (!vehicleNumber || vehicleNumber === 'KA-29-M-5055')) {
    try {
      const snap = await getDoc(doc(db, 'riders', driverId));
      if (snap.exists()) {
        const rData = snap.data();
        vehicleNumber = rData.vehicleNumber || vehicleNumber || null;
        vehicleType = rData.vehicleType || vehicleType || 'AUTO';
        driverPhone = rData.phone || rData.mobile || driverPhone;
        driverRating = rData.rating || driverRating;
        driverType = rData.driverType || driverType;
      }
    } catch (e) {}
  }

  let existingRide = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'taxiRides', rideId));
      if (snap.exists()) existingRide = snap.data();
    } catch (e) {}
  }
  if (!existingRide) {
    existingRide = localTaxiRidesStore.find(r => r.id === rideId);
  }

  const currentStatus = (existingRide?.status || '').toLowerCase();
  if (currentStatus === 'cancelled' || currentStatus === 'rejected' || currentStatus === 'delivered' || currentStatus === 'completed' || currentStatus === 'ride_completed') {
    throw new Error(`Cannot assign driver to ride ${rideId}: Ride is in a terminal state ('${currentStatus}').`);
  }

  const prevDriverId = existingRide?.assignedDriver?.driverId || existingRide?.driverId || existingRide?.riderId;
  const prevDriverName = existingRide?.assignedDriver?.driverName || existingRide?.driverName || existingRide?.riderName;
  const isReassignment = prevDriverId && prevDriverId !== driverId;

  const now = new Date().toISOString();

  const assignmentPayload = createAssignmentPayload(
    { id: driverId, name: driverName, phone: driverPhone, rating: driverRating, driverType, vehicleType, vehicleNumber },
    { uid: adminId, name: adminName },
    { vehicleType, vehicleNumber }
  );

  const updates = {
    ...assignmentPayload,
    status: RIDE_STATUS.DRIVER_ASSIGNED,
    updatedAt: now,
    [`timeline.${RIDE_STATUS.DRIVER_ASSIGNED}`]: now,
  };

  const idx = localTaxiRidesStore.findIndex(r => r.id === rideId);
  if (idx !== -1) {
    localTaxiRidesStore[idx] = { ...localTaxiRidesStore[idx], ...updates };
  }

  if (db) {
    try {
      const cleanUpdates = sanitizeFirestorePayload(updates);
      const batch = writeBatch(db);
      batch.set(doc(db, 'taxiRides', rideId), cleanUpdates, { merge: true });
      batch.set(doc(db, 'orders', rideId), cleanUpdates, { merge: true });
      await batch.commit();
    } catch (err) {
      console.warn('[NammaMayur Firebase] assignDriverToTaxiRide notice:', err?.message);
    }
  }

  // Record Immutable Driver Assigned Event
  try {
    const { recordOrderEvent } = require('./orderService');
    recordOrderEvent(rideId, {
      event: isReassignment ? 'DRIVER_REASSIGNED' : 'DRIVER_ASSIGNED',
      type: isReassignment ? 'DRIVER_REASSIGNED' : 'DRIVER_ASSIGNED',
      previousStatus: isReassignment ? RIDE_STATUS.DRIVER_ASSIGNED : 'pending_admin_review',
      newStatus: RIDE_STATUS.DRIVER_ASSIGNED,
      actorId: adminId,
      actorName: adminName,
      actorRole: 'ADMIN',
      source: 'ADMIN_APP',
      metadata: {
        driverId,
        driverName,
        previousDriverId: prevDriverId || null,
        previousDriverName: prevDriverName || null,
        vehicleNumber: updates.vehicleNumber,
        vehicleType: updates.vehicleType,
        driverPhone: updates.driverPhone,
      },
      notes: isReassignment
        ? `Admin reassigned taxi ride from ${prevDriverName} to ${driverName} (${updates.vehicleNumber}).`
        : `Admin assigned taxi driver: ${driverName} - ${updates.vehicleType} (${updates.vehicleNumber}).`,
    }).catch(() => {});
  } catch (e) {}

  const customerId = existingRide?.customerId || 'cust_guest';
  try {
    const { initActiveRideLocationChannel } = require('./riderService');
    await initActiveRideLocationChannel(rideId, customerId, driverId);
  } catch (e) {}

  // Sync to Customer Notification Center (Driver Assigned)
  try {
    const rideObj = { ...(existingRide || {}), ...updates, id: rideId, orderId: rideId, customerId };
    syncOrderEventToCustomerNotification(rideObj, NOTIFICATION_TYPES.DRIVER_ASSIGNED, {
      driverName,
      vehicleNumber: updates.vehicleNumber,
      vehicleType: updates.vehicleType,
    }).catch(() => {});
  } catch (e) {}

  return { success: true, rideId, driverId, driverName, vehicleNumber: updates.vehicleNumber };
}

/**
 * 7.1 Driver Accepts Taxi Assignment
 */
export async function acceptDriverTaxiAssignment(rideId, driverId, driverName = 'Driver') {
  let existingRide = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'taxiRides', rideId));
      if (snap.exists()) existingRide = snap.data();
    } catch (e) {}
  }
  if (!existingRide) {
    existingRide = localTaxiRidesStore.find(r => r.id === rideId);
  }
  const currentStatus = (existingRide?.status || '').toLowerCase();
  if (currentStatus === 'cancelled' || currentStatus === 'rejected') {
    throw new Error(`Cannot accept ride ${rideId}: Ride has been cancelled.`);
  }

  const now = new Date().toISOString();
  const updates = {
    status: RIDE_STATUS.DRIVER_ACCEPTED,
    driverAcceptedAt: now,
    updatedAt: now,
    [`timeline.${RIDE_STATUS.DRIVER_ACCEPTED}`]: now,
  };

  const idx = localTaxiRidesStore.findIndex(r => r.id === rideId);
  if (idx !== -1) {
    localTaxiRidesStore[idx] = { ...localTaxiRidesStore[idx], ...updates };
  }

  if (db) {
    try {
      const cleanUpdates = sanitizeFirestorePayload(updates);
      const batch = writeBatch(db);
      batch.set(doc(db, 'taxiRides', rideId), cleanUpdates, { merge: true });
      batch.set(doc(db, 'orders', rideId), cleanUpdates, { merge: true });
      await batch.commit();
    } catch (err) {
      console.warn('[NammaMayur Firebase] acceptDriverTaxiAssignment notice:', err?.message);
    }
  }

  // Record Immutable Driver Accepted Event
  try {
    const { recordOrderEvent } = require('./orderService');
    recordOrderEvent(rideId, {
      event: 'DRIVER_ACCEPTED',
      type: 'DRIVER_ACCEPTED',
      previousStatus: RIDE_STATUS.DRIVER_ASSIGNED,
      newStatus: RIDE_STATUS.DRIVER_ACCEPTED,
      actorId: driverId,
      actorName: driverName,
      actorRole: 'DRIVER',
      source: 'RIDER_APP',
      metadata: { driverId, driverName },
      notes: `Driver ${driverName} accepted the ride assignment. Heading to pickup location.`,
    }).catch(() => {});
  } catch (e) {}

  // Sync to Customer Notification Center (Driver Accepted)
  try {
    const existingRideObj = localTaxiRidesStore.find(r => r.id === rideId);
    const rideObj = { ...(existingRideObj || {}), ...updates, id: rideId, orderId: rideId };
    syncOrderEventToCustomerNotification(rideObj, NOTIFICATION_TYPES.DRIVER_ACCEPTED, {
      driverName,
    }).catch(() => {});
  } catch (e) {}

  return { success: true, rideId, status: RIDE_STATUS.DRIVER_ACCEPTED };
}

/**
 * 7.2 Driver Rejects Taxi Assignment (Returns ride to Admin New Review)
 */
export async function rejectDriverTaxiAssignment(rideId, driverId, driverName = 'Driver', reason = 'Driver unavailable') {
  const now = new Date().toISOString();
  const updates = {
    status: 'pending_admin_review',
    driverId: null,
    driverName: null,
    driverPhone: null,
    riderId: null,
    riderName: null,
    riderPhone: null,
    vehicleNumber: null,
    rejectionReason: reason,
    updatedAt: now,
    [`timeline.driver_rejected`]: now,
  };

  const idx = localTaxiRidesStore.findIndex(r => r.id === rideId);
  if (idx !== -1) {
    localTaxiRidesStore[idx] = { ...localTaxiRidesStore[idx], ...updates };
  }

  if (db) {
    try {
      const batch = writeBatch(db);
      batch.update(doc(db, 'taxiRides', rideId), updates);
      batch.update(doc(db, 'orders', rideId), updates);
      await batch.commit();
    } catch (err) {
      console.warn('[NammaMayur Firebase] rejectDriverTaxiAssignment notice:', err?.message);
    }
  }

  // Record Immutable Driver Rejection Event
  try {
    const { recordOrderEvent } = require('./orderService');
    recordOrderEvent(rideId, {
      event: 'DRIVER_ASSIGNMENT_REJECTED',
      type: 'DRIVER_ASSIGNMENT_REJECTED',
      previousStatus: RIDE_STATUS.DRIVER_ASSIGNED,
      newStatus: 'pending_admin_review',
      actorId: driverId,
      actorName: driverName,
      actorRole: 'DRIVER',
      source: 'RIDER_APP',
      metadata: { driverId, driverName, reason },
      notes: `Driver ${driverName} rejected the ride assignment: "${reason}". Ride returned to Admin review.`,
    }).catch(() => {});
  } catch (e) {}

  return { success: true, rideId, status: 'pending_admin_review' };
}

/**
 * 8. Update Taxi Ride Status (Live Mobility Lifecycle)
 */
export async function updateTaxiRideStatus(rideId, status, driverId = null, driverName = null, cancelReason = null) {
  const now = new Date().toISOString();

  let existingRide = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'taxiRides', rideId));
      if (snap.exists()) existingRide = { id: snap.id, ...snap.data() };
    } catch (e) {}
  }
  if (!existingRide) {
    existingRide = localTaxiRidesStore.find(r => r.id === rideId);
  }

  const currentStatus = (existingRide?.status || '').toLowerCase();
  if ((currentStatus === 'cancelled' || currentStatus === 'rejected') && status !== 'cancelled' && status !== 'rejected') {
    throw new Error(`Cannot update ride ${rideId} to '${status}': Ride is in a terminal state ('${currentStatus}').`);
  }

  // Security Lock: Passenger OTP must be verified before starting trip
  if (status === RIDE_STATUS.RIDE_STARTED || status === 'in_progress') {
    const isOtpVerified = (existingRide?.otp?.status === 'VERIFIED' && !!existingRide?.otp?.verifiedAt) || existingRide?.otpVerified === true;
    if (!isOtpVerified) {
      const err = new Error('Passenger OTP verification required before starting trip.');
      err.code = 'OTP_VERIFICATION_REQUIRED';
      throw err;
    }
  }

  const updates = {
    status,
    updatedAt: now,
    [`timeline.${status}`]: now,
  };
  if (driverId) { updates.driverId = driverId; updates.riderId = driverId; }
  if (driverName) { updates.driverName = driverName; updates.riderName = driverName; }
  if (cancelReason) updates.cancelReason = cancelReason;

  if (status === 'driver_accepted') updates.driverAcceptedAt = now;
  if (status === 'driver_arriving') updates.driverArrivingAt = now;
  if (status === 'arrived') {
    updates.driverArrivedAt = now;
    updates.driverArrivedBy = driverId || 'driver';
  }
  if (status === RIDE_STATUS.RIDE_STARTED || status === 'in_progress') {
    updates.waitingTimerStopsAt = now;
    updates.rideStartedAt = now;
  }
  if (status === RIDE_STATUS.RIDE_COMPLETED || status === 'delivered') {
    updates.tripCompletedAt = now;
    updates.completedAt = now;
    updates.deliveredAt = now;
    updates.paymentStatus = 'paid';

    let existingRide = null;
    if (db) {
      try {
        const snap = await getDoc(doc(db, 'taxiRides', rideId));
        if (snap.exists()) existingRide = { id: snap.id, ...snap.data() };
      } catch (e) {}
    }
    if (!existingRide) {
      existingRide = localTaxiRidesStore.find(r => r.id === rideId);
    }

    const pickupCoords = existingRide?.pickupCoords;
    const dropCoords = existingRide?.dropCoords;
    let actualDist = parseFloat(existingRide?.actualDistanceKm);
    if (isNaN(actualDist) || actualDist <= 0) {
      if (pickupCoords?.latitude && dropCoords?.latitude) {
        actualDist = calculateCoordDistance(pickupCoords.latitude, pickupCoords.longitude, dropCoords.latitude, dropCoords.longitude) || 1.5;
      } else {
        actualDist = parseFloat(existingRide?.distanceKm) || 1.5;
      }
    }

    const startedTime = existingRide?.rideStartedAt || existingRide?.timeline?.ride_started;
    let tripMins = 0;
    if (startedTime) {
      const tripDiffMs = new Date(now).getTime() - new Date(startedTime).getTime();
      tripMins = Math.max(1, Math.round(tripDiffMs / (60 * 1000)));
    } else {
      tripMins = parseInt(existingRide?.durationMinutes || existingRide?.estimatedDurationMinutes, 10) || 5;
    }

    const authoritativeFareResult = calculateAuthoritativeTaxiFare({
      ride: existingRide || {},
      actualDistanceKm: actualDist,
      actualDurationMinutes: tripMins,
      currentTime: now,
    });

    updates.isEstimated = false;
    updates.estimatedFare = existingRide?.estimatedFare || existingRide?.totalAmount || authoritativeFareResult.estimatedFare;
    updates.finalFare = authoritativeFareResult.finalFare;
    updates.totalAmount = authoritativeFareResult.finalFare;
    updates.amount = authoritativeFareResult.finalFare;
    updates.actualDistanceKm = actualDist;
    updates.actualDurationMinutes = tripMins;
    updates.waitingMinutes = authoritativeFareResult.breakdown.billableWaitingMinutes;
    updates.waitingCharge = authoritativeFareResult.breakdown.waitingCost;
    updates.fareDifference = authoritativeFareResult.fareDifference;
    updates.finalFareBreakdown = authoritativeFareResult;
  }

  const idx = localTaxiRidesStore.findIndex(r => r.id === rideId);
  if (idx !== -1) {
    localTaxiRidesStore[idx] = { ...localTaxiRidesStore[idx], ...updates };
  }

  if (db) {
    try {
      const cleanUpdates = sanitizeFirestorePayload(updates);
      const batch = writeBatch(db);
      batch.set(doc(db, 'taxiRides', rideId), cleanUpdates, { merge: true });
      batch.set(doc(db, 'orders', rideId), cleanUpdates, { merge: true });
      await batch.commit();
    } catch (err) {
      console.warn('[NammaMayur Firebase] updateTaxiRideStatus notice:', err?.message);
    }
  }

  // Record Immutable Lifecycle Event
  try {
    const { recordOrderEvent } = require('./orderService');
    const actorRole = driverId ? 'DRIVER' : 'ADMIN';
    let eventName = `STATUS_${status.toUpperCase()}`;
    if (status === 'driver_arriving') eventName = 'DRIVER_ARRIVING';
    if (status === 'arrived') eventName = 'DRIVER_ARRIVED';
    if (status === RIDE_STATUS.RIDE_STARTED || status === 'in_progress') eventName = 'TRIP_STARTED';
    if (status === RIDE_STATUS.RIDE_COMPLETED || status === 'delivered') eventName = 'TRIP_COMPLETED';

    recordOrderEvent(rideId, {
      event: eventName,
      type: eventName,
      newStatus: status,
      actorId: driverId || 'admin_system',
      actorName: driverName || 'Admin Dispatch',
      actorRole,
      source: driverId ? 'RIDER_APP' : 'ADMIN_APP',
      metadata: {
        note: cancelReason || '',
        driverArrivedAt: updates.driverArrivedAt || null,
        waitingTimerStopsAt: updates.waitingTimerStopsAt || null,
        finalFare: updates.finalFare || null,
        waitingCharge: updates.waitingCharge || null,
      },
      notes: `Taxi status progressed to ${status}.`,
    }).catch(() => {});
  } catch (e) {}

  // Sync to Customer Notification Center
  try {
    const existingRide = localTaxiRidesStore.find(r => r.id === rideId);
    const rideObj = { ...(existingRide || {}), ...updates, id: rideId, orderId: rideId };
    syncOrderEventToCustomerNotification(rideObj, status, {
      driverName,
      cancelReason,
    }).catch(() => {});
  } catch (e) {}

  // Qualifying Referral Reward Processing on Trip Completion
  if (status === RIDE_STATUS.RIDE_COMPLETED || status === 'delivered' || status === 'completed') {
    try {
      const existingRide = localTaxiRidesStore.find(r => r.id === rideId);
      const { processQualifyingOrderReward } = require('./referralService');
      processQualifyingOrderReward({
        id: rideId,
        orderId: rideId,
        customerId: existingRide?.customerId || existingRide?.userId,
        customerPhone: existingRide?.customerPhone || existingRide?.phone,
        status,
        ...(existingRide || {}),
      }).catch((e) => console.warn('[taxiService] Referral reward notice:', e?.message));
    } catch (e) {}
  }

  return { success: true, rideId, status };
}

export const adjustTaxiRideFare = adjustRideFare;

/**
 * 9. Customer Cancels Taxi Ride
 */
export async function cancelTaxiRideByCustomer(rideId, reason = 'Cancelled by Customer', customerId = null, customerName = null) {
  let currentStatus = null;
  let existingRide = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'taxiRides', rideId));
      if (snap.exists()) {
        existingRide = snap.data();
        currentStatus = existingRide?.status;
      }
    } catch (e) {}
    if (!existingRide) {
      try {
        const orderSnap = await getDoc(doc(db, 'orders', rideId));
        if (orderSnap.exists()) {
          existingRide = orderSnap.data();
          currentStatus = existingRide?.status;
        }
      } catch (e) {}
    }
  }
  if (!currentStatus) {
    existingRide = localTaxiRidesStore.find(r => r.id === rideId);
    currentStatus = existingRide?.status;
  }

  // Idempotency: If already cancelled, return safely
  if (currentStatus === RIDE_STATUS.CANCELLED || currentStatus === 'rejected') {
    return { success: true, rideId, status: RIDE_STATUS.CANCELLED, alreadyCancelled: true };
  }

  const cancellableStatuses = [
    RIDE_STATUS.REQUESTED,
    'pending_admin_review',
    'pending_driver_assignment',
    'placed',
    'pending',
    'created',
    'new',
  ];
  if (currentStatus && !cancellableStatuses.includes(currentStatus)) {
    throw new Error(`Cannot cancel ride: This ride has already been accepted by Operations / Driver (${currentStatus}). Customer cancellation is locked.`);
  }

  const cleanReason = (reason || 'Cancelled by Customer').trim();
  const now = new Date().toISOString();
  const updates = {
    status: RIDE_STATUS.CANCELLED,
    cancellationActor: 'CUSTOMER',
    cancelledBy: 'CUSTOMER',
    cancelledByRole: 'CUSTOMER',
    cancelledByName: customerName || (existingRide?.customerName || 'Customer'),
    cancelledById: customerId || (existingRide?.customerId || 'cust_guest'),
    cancelReason: cleanReason,
    cancellationReason: cleanReason,
    rejectionReason: cleanReason,
    cancelledAt: now,
    updatedAt: now,
    otp: {
      ...(existingRide?.otp || {}),
      status: 'INVALIDATED',
    },
    timeline: {
      ...(existingRide?.timeline || {}),
      cancelled: now,
    },
  };

  const idx = localTaxiRidesStore.findIndex(r => r.id === rideId);
  if (idx !== -1) {
    localTaxiRidesStore[idx] = { ...localTaxiRidesStore[idx], ...updates };
  }

  if (db) {
    try {
      const cleanUpdates = sanitizeFirestorePayload(updates);
      const batch = writeBatch(db);
      batch.set(doc(db, 'taxiRides', rideId), cleanUpdates, { merge: true });
      batch.set(doc(db, 'orders', rideId), cleanUpdates, { merge: true });
      await batch.commit();
    } catch (err) {
      console.warn('[NammaMayur Firebase] cancelTaxiRideByCustomer batch notice:', err?.message);
    }
  }

  try {
    const { recordOrderEvent } = require('./orderService');
    recordOrderEvent(rideId, {
      event: 'CUSTOMER_CANCELLED',
      type: 'CUSTOMER_CANCELLED',
      newStatus: RIDE_STATUS.CANCELLED,
      actorId: customerId || 'cust_guest',
      actorName: customerName || 'Customer',
      actorRole: 'CUSTOMER',
      source: 'CUSTOMER_APP',
      metadata: { cancelReason: cleanReason, cancellationActor: 'CUSTOMER' },
      notes: `Customer cancelled ride booking: "${cleanReason}".`,
    }).catch(() => {});
  } catch (e) {}

  // Clean up active telemetry channels
  try {
    const { cleanupActiveRideLocationChannel, stopRiderLocationWatcher } = require('./riderService');
    await cleanupActiveRideLocationChannel(rideId);
    if (existingRide?.riderId || existingRide?.driverId) {
      stopRiderLocationWatcher(existingRide.riderId || existingRide.driverId);
    }
  } catch (e) {}

  // Sync to Customer Notification Center
  try {
    const rideObj = { ...(existingRide || {}), ...updates, id: rideId, orderId: rideId, customerId: customerId || existingRide?.customerId };
    syncOrderEventToCustomerNotification(rideObj, NOTIFICATION_TYPES.RIDE_CANCELLED, {
      cancelReason: cleanReason,
      cancelledBy: 'CUSTOMER',
      cancellationActor: 'CUSTOMER',
    }).catch(() => {});
  } catch (e) {}

  return { success: true, rideId, status: RIDE_STATUS.CANCELLED };
}

/**
 * 10. Admin Cancels Taxi Ride
 */
export async function cancelTaxiRideByAdmin(rideId, reason = 'Cancelled by NammaMayur Operations', adminId = 'admin_ops', adminName = 'Admin Operations') {
  let currentStatus = null;
  let existingRide = null;
  if (db) {
    try {
      const snap = await getDoc(doc(db, 'taxiRides', rideId));
      if (snap.exists()) {
        existingRide = snap.data();
        currentStatus = existingRide?.status;
      }
    } catch (e) {}
  }
  if (!currentStatus) {
    existingRide = localTaxiRidesStore.find(r => r.id === rideId);
    currentStatus = existingRide?.status;
  }

  // Idempotency: If already cancelled, return safely
  if (currentStatus === RIDE_STATUS.CANCELLED || currentStatus === 'rejected') {
    return { success: true, rideId, status: RIDE_STATUS.CANCELLED, alreadyCancelled: true };
  }

  const cleanReason = (reason || 'Cancelled by NammaMayur Operations').trim();
  const now = new Date().toISOString();
  const updates = {
    status: RIDE_STATUS.CANCELLED,
    cancellationActor: 'ADMIN',
    cancelledBy: 'ADMIN',
    cancelledByRole: 'ADMIN',
    cancelledByName: adminName,
    cancelledById: adminId,
    cancelReason: cleanReason,
    cancellationReason: cleanReason,
    rejectionReason: cleanReason,
    cancelledAt: now,
    updatedAt: now,
    otp: {
      ...(existingRide?.otp || {}),
      status: 'INVALIDATED',
    },
    timeline: {
      ...(existingRide?.timeline || {}),
      cancelled: now,
    },
  };

  const idx = localTaxiRidesStore.findIndex(r => r.id === rideId);
  if (idx !== -1) {
    localTaxiRidesStore[idx] = { ...localTaxiRidesStore[idx], ...updates };
  }

  if (db) {
    try {
      const cleanUpdates = sanitizeFirestorePayload(updates);
      const batch = writeBatch(db);
      batch.set(doc(db, 'taxiRides', rideId), cleanUpdates, { merge: true });
      batch.set(doc(db, 'orders', rideId), cleanUpdates, { merge: true });
      await batch.commit();
    } catch (err) {
      console.warn('[NammaMayur Firebase] cancelTaxiRideByAdmin batch notice:', err?.message);
    }
  }

  try {
    const { recordOrderEvent } = require('./orderService');
    recordOrderEvent(rideId, {
      event: 'ADMIN_CANCELLED',
      type: 'ADMIN_CANCELLED',
      newStatus: RIDE_STATUS.CANCELLED,
      actorId: adminId,
      actorName: adminName,
      actorRole: 'ADMIN',
      source: 'ADMIN_APP',
      metadata: { cancelReason: cleanReason, cancellationActor: 'ADMIN' },
      notes: `Admin cancelled ride booking: "${cleanReason}".`,
    }).catch(() => {});
  } catch (e) {}

  // Clean up active telemetry channels
  try {
    const { cleanupActiveRideLocationChannel, stopRiderLocationWatcher } = require('./riderService');
    await cleanupActiveRideLocationChannel(rideId);
    if (existingRide?.riderId || existingRide?.driverId) {
      stopRiderLocationWatcher(existingRide.riderId || existingRide.driverId);
    }
  } catch (e) {}

  // Sync to Customer Notification Center
  try {
    const rideObj = { ...(existingRide || {}), ...updates, id: rideId, orderId: rideId, customerId: existingRide?.customerId };
    syncOrderEventToCustomerNotification(rideObj, NOTIFICATION_TYPES.RIDE_CANCELLED, {
      cancelReason: cleanReason,
      cancelledBy: 'ADMIN',
      cancellationActor: 'ADMIN',
    }).catch(() => {});
  } catch (e) {}

  return { success: true, rideId, status: RIDE_STATUS.CANCELLED };
}

export const cancelTaxiRide = cancelTaxiRideByCustomer;

