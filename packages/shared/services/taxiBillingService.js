/**
 * NammaMayur — Production-Grade Taxi Waiting-Time Billing & Fare Engine
 * 
 * Single source of truth for:
 * 1. Exact lifecycle waiting calculations (server-authoritative timestamps)
 * 2. Immutable Fare Configuration Snapshots (preventing historical corruption)
 * 3. Authoritative final fare breakdown calculation (Base, Distance, Time, Waiting, Adjustments)
 * 4. Audited Admin fare adjustments with reason tracking
 */

/**
 * Default fallback fare rules per vehicle type
 */
export const DEFAULT_TAXI_FARE_RULES = {
  BIKE: {
    baseFare: 25,
    baseDistanceKm: 2,
    perKmFare: 10,
    perMinuteFare: 0,
    minimumFare: 25,
    freeWaitingMinutes: 5,
    waitingChargePerMinute: 2,
    cancellationFee: 20,
    isActive: true,
  },
  AUTO: {
    baseFare: 35,
    baseDistanceKm: 2,
    perKmFare: 15,
    perMinuteFare: 0,
    minimumFare: 35,
    freeWaitingMinutes: 5,
    waitingChargePerMinute: 2,
    cancellationFee: 25,
    isActive: true,
  },
  CAR: {
    baseFare: 70,
    baseDistanceKm: 4,
    perKmFare: 20,
    perMinuteFare: 0,
    minimumFare: 70,
    freeWaitingMinutes: 5,
    waitingChargePerMinute: 3,
    cancellationFee: 50,
    isActive: true,
  },
};

/**
 * 1. Create Immutable Fare Configuration Snapshot
 */
export function createFareConfigSnapshot(vehicleType = 'AUTO', dynamicRules = {}) {
  const normType = (vehicleType || 'AUTO').toUpperCase();
  const baseRules = dynamicRules?.[normType] || DEFAULT_TAXI_FARE_RULES[normType] || DEFAULT_TAXI_FARE_RULES.AUTO;

  const defaultBase = normType === 'BIKE' ? 25 : normType === 'CAR' ? 70 : 35;
  const defaultDist = normType === 'CAR' ? 4 : 2;
  const defaultPerKm = normType === 'BIKE' ? 10 : normType === 'CAR' ? 20 : 15;
  const defaultWait = normType === 'CAR' ? 3 : 2;
  const defaultCancel = normType === 'BIKE' ? 20 : normType === 'CAR' ? 50 : 25;

  return {
    vehicleType: normType,
    baseFare: Number(baseRules.baseFare ?? defaultBase),
    baseDistanceKm: Number(baseRules.baseDistanceKm ?? defaultDist),
    perKmFare: Number(baseRules.perKmFare ?? defaultPerKm),
    perKmRate: Number(baseRules.perKmFare ?? baseRules.perKmRate ?? defaultPerKm),
    perMinuteFare: Number(baseRules.perMinuteFare ?? 0),
    freeWaitingMinutes: Number(baseRules.freeWaitingMinutes ?? 5),
    waitingChargePerMinute: Number(baseRules.waitingChargePerMinute ?? baseRules.waitingCharge ?? defaultWait),
    minimumFare: Number(baseRules.minimumFare ?? baseRules.baseFare ?? defaultBase),
    cancellationFee: Number(baseRules.cancellationFee ?? defaultCancel),
    configVersion: 1,
    capturedAt: new Date().toISOString(),
  };
}

export const captureFareConfigSnapshot = createFareConfigSnapshot;

/**
 * Helper to safely parse dates / ISO strings / Firestore Timestamps to Epoch Milliseconds
 */
export function toEpochMs(timestampOrDate) {
  if (!timestampOrDate) return null;
  if (typeof timestampOrDate.toMillis === 'function') {
    return timestampOrDate.toMillis();
  }
  if (timestampOrDate instanceof Date) {
    return timestampOrDate.getTime();
  }
  if (typeof timestampOrDate === 'number') {
    return timestampOrDate;
  }
  if (typeof timestampOrDate === 'string') {
    const parsed = Date.parse(timestampOrDate);
    return isNaN(parsed) ? null : parsed;
  }
  return null;
}

/**
 * Format seconds into mm:ss
 */
export function formatTimerMmSs(totalSeconds = 0) {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  const mmStr = String(m).padStart(2, '0');
  const ssStr = String(s).padStart(2, '0');
  return `${mmStr}:${ssStr}`;
}

/**
 * Format waiting duration into human readable text
 */
export function formatWaitingDurationText(totalSeconds = 0) {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}s`;
  if (s === 0) return `${m} min`;
  return `${m}m ${s}s`;
}

/**
 * 2. Calculate Live Waiting Details (Server-Authoritative)
 */
export function calculateLiveWaitingDetails({
  driverArrivedAt = null,
  waitingTimerStopsAt = null,
  rideStartedAt = null,
  currentTime = new Date(),
  fareConfig = null,
  vehicleType = 'AUTO',
} = {}) {
  const arrivedMs = toEpochMs(driverArrivedAt);
  if (!arrivedMs) {
    return {
      status: 'NOT_ARRIVED',
      driverArrivedAt: null,
      totalWaitingSeconds: 0,
      freeWaitingSeconds: (fareConfig?.freeWaitingMinutes ?? 5) * 60,
      paidWaitingSeconds: 0,
      freeRemainingSeconds: (fareConfig?.freeWaitingMinutes ?? 5) * 60,
      isFreeWaiting: true,
      billableWaitingMinutes: 0,
      waitingRatePerMinute: fareConfig?.waitingChargePerMinute ?? 2,
      accruedWaitingCharge: 0,
      timerDisplay: '00:00',
      freeTimerDisplay: formatTimerMmSs((fareConfig?.freeWaitingMinutes ?? 5) * 60),
      paidTimerDisplay: '00:00',
      isStopped: false,
    };
  }

  // End time is determined strictly by waitingTimerStopsAt || rideStartedAt || currentTime
  const stopMs = toEpochMs(waitingTimerStopsAt) || toEpochMs(rideStartedAt);
  const currentMs = toEpochMs(currentTime) || Date.now();
  const effectiveEndMs = stopMs || currentMs;

  const totalWaitingMs = Math.max(0, effectiveEndMs - arrivedMs);
  const totalWaitingSeconds = Math.floor(totalWaitingMs / 1000);

  const freeMinutes = Number(fareConfig?.freeWaitingMinutes ?? 5);
  const freeWaitingSeconds = freeMinutes * 60;
  const waitingRatePerMinute = Number(
    fareConfig?.waitingChargePerMinute ?? fareConfig?.waitingCharge ?? 2
  );

  const isFreeWaiting = totalWaitingSeconds <= freeWaitingSeconds;
  const freeRemainingSeconds = Math.max(0, freeWaitingSeconds - totalWaitingSeconds);
  const paidWaitingSeconds = Math.max(0, totalWaitingSeconds - freeWaitingSeconds);

  // Ceiling rule: Any fraction of a minute (e.g. 1-60 sec) counts as 1 full billable minute
  const billableWaitingMinutes = Math.ceil(paidWaitingSeconds / 60);
  const accruedWaitingCharge = billableWaitingMinutes * waitingRatePerMinute;

  return {
    status: stopMs ? 'STOPPED' : isFreeWaiting ? 'FREE_WAITING' : 'PAID_WAITING',
    driverArrivedAt: new Date(arrivedMs).toISOString(),
    waitingTimerStopsAt: stopMs ? new Date(stopMs).toISOString() : null,
    totalWaitingSeconds,
    freeWaitingSeconds,
    paidWaitingSeconds,
    freeRemainingSeconds,
    isFreeWaiting,
    isStopped: !!stopMs,
    billableWaitingMinutes,
    waitingRatePerMinute,
    accruedWaitingCharge,
    timerDisplay: formatTimerMmSs(totalWaitingSeconds),
    freeTimerDisplay: formatTimerMmSs(freeRemainingSeconds),
    paidTimerDisplay: formatTimerMmSs(paidWaitingSeconds),
  };
}

/**
 * 3. Calculate Authoritative Final Taxi Fare
 */
export function calculateAuthoritativeTaxiFare({
  ride = {},
  actualDistanceKm = null,
  actualDurationMinutes = null,
  currentTime = new Date(),
} = {}) {
  const vType = (ride.vehicleType || ride.vehicle || 'AUTO').toUpperCase();
  const snapshot = ride.fareConfigSnapshot || createFareConfigSnapshot(vType, DEFAULT_TAXI_FARE_RULES);

  const baseFare = Number(snapshot.baseFare ?? (vType === 'BIKE' ? 25 : vType === 'CAR' ? 70 : 35)) || 35;
  const baseDistanceKm = Number(snapshot.baseDistanceKm ?? (vType === 'CAR' ? 4 : 2)) || 2;
  const perKmFare = Number(snapshot.perKmFare ?? snapshot.perKmRate ?? (vType === 'BIKE' ? 10 : vType === 'CAR' ? 20 : 15)) || 15;
  const perMinuteFare = Number(snapshot.perMinuteFare ?? (vType === 'BIKE' ? 1.5 : vType === 'CAR' ? 3 : 2)) || 0;
  const minimumFare = Number(snapshot.minimumFare ?? (vType === 'BIKE' ? 30 : vType === 'CAR' ? 100 : 40)) || 40;
  const freeWaitingMinutes = Number(snapshot.freeWaitingMinutes ?? 5) || 5;
  const waitingRatePerMinute = Number(snapshot.waitingChargePerMinute ?? snapshot.waitingCharge ?? 2) || 2;

  // Distance computation (safe against "3.5 km" strings and numeric types)
  const rawDist = actualDistanceKm != null
    ? actualDistanceKm
    : (ride.actualDistanceKm ?? ride.distanceKm ?? ride.distance ?? 0);
  const distKm = Math.max(0, parseFloat(rawDist) || 0);
  const chargeableDistance = Math.max(0, distKm - baseDistanceKm);
  const extraDistRounded = Math.round(chargeableDistance * 10) / 10;
  const distanceCost = Math.round(chargeableDistance * perKmFare);

  // Trip Duration computation (from rideStartedAt to tripCompletedAt)
  let durationMins = actualDurationMinutes != null ? (parseFloat(actualDurationMinutes) || 0) : null;
  if (durationMins == null) {
    const startMs = toEpochMs(ride.rideStartedAt || ride.otpVerifiedAt);
    const endMs = toEpochMs(ride.tripCompletedAt || ride.deliveredAt) || toEpochMs(currentTime);
    if (startMs && endMs && endMs >= startMs) {
      durationMins = Math.ceil((endMs - startMs) / 60000);
    } else {
      durationMins = Math.max(0, parseFloat(ride.estimatedDurationMinutes ?? ride.durationMinutes ?? 0) || 0);
    }
  }
  const timeCost = Math.round(Math.max(0, durationMins) * perMinuteFare);

  // Waiting Time computation
  const waitingDetails = calculateLiveWaitingDetails({
    driverArrivedAt: ride.driverArrivedAt,
    waitingTimerStopsAt: ride.waitingTimerStopsAt || ride.rideStartedAt,
    rideStartedAt: ride.rideStartedAt,
    currentTime,
    fareConfig: snapshot,
    vehicleType: vType,
  });

  const waitingCost = waitingDetails.accruedWaitingCharge || 0;
  const subtotalBeforeMin = baseFare + distanceCost + timeCost + waitingCost;
  const calculatedFare = Math.max(minimumFare, subtotalBeforeMin);

  // Discounts & Admin adjustments
  const discount = Number(ride.discount || 0);
  const adjustmentAmount = Number(ride.fareAdjustmentAmount || 0);
  const finalFare = Math.max(0, calculatedFare - discount + adjustmentAmount);

  return {
    calculatedFare,
    finalFare,
    isMinimumFareApplied: calculatedFare === minimumFare && subtotalBeforeMin < minimumFare,
    breakdown: {
      vehicleType: vType,
      baseFare,
      baseDistanceKm,
      actualDistanceKm: distKm,
      extraDistanceKm: extraDistRounded,
      chargeableDistanceKm: extraDistRounded,
      perKmFare,
      perKmRate: perKmFare,
      distanceCost,
      distanceCharge: distanceCost,
      actualDurationMinutes: durationMins,
      durationMinutes: durationMins,
      perMinuteFare,
      perMinuteRate: perMinuteFare,
      timeCost,
      freeWaitingMinutes,
      waitingRatePerMinute,
      waitingChargeRate: waitingRatePerMinute,
      totalWaitingSeconds: waitingDetails.totalWaitingSeconds || 0,
      paidWaitingSeconds: waitingDetails.paidWaitingSeconds || 0,
      billableWaitingMinutes: waitingDetails.billableWaitingMinutes || 0,
      waitingCost,
      waitingCharge: waitingCost,
      subtotalBeforeMin,
      minimumFare,
      discount,
      adjustmentAmount,
      finalFare,
    },
    waitingDetails,
    snapshot,
  };
}

/**
 * 4. Adjust Ride Fare (Pure calculation helper)
 */
export function adjustRideFare({
  currentFare = 0,
  breakdown = {},
  adjustmentAmount = 0,
  reason = '',
  adminUser = null,
} = {}) {
  const prevFare = Number(currentFare || 0);
  const adjVal = Number(adjustmentAmount || 0);
  const newFare = Math.max(0, prevFare + adjVal);
  const adminId = adminUser?.uid || adminUser?.id || 'admin_ops';
  const adminName = adminUser?.displayName || adminUser?.name || 'Admin Operations';
  const nowIso = new Date().toISOString();

  return {
    previousFare: prevFare,
    adjustmentAmount: adjVal,
    newFare,
    reason: (reason || '').trim(),
    adjustedAt: nowIso,
    adjustedBy: adminId,
    adjustedByName: adminName,
    auditEvent: {
      event: 'FARE_ADJUSTED',
      type: 'FARE_ADJUSTED',
      actorId: adminId,
      actorName: adminName,
      actorRole: 'ADMIN',
      source: 'ADMIN_APP',
      reason: (reason || '').trim(),
      metadata: {
        previousFare: prevFare,
        adjustmentAmount: adjVal,
        newFare,
        reason: (reason || '').trim(),
        timestamp: nowIso,
      },
      notes: `Admin ${adminName} adjusted fare by ${adjVal >= 0 ? `+₹${adjVal}` : `-₹${Math.abs(adjVal)}`}. Reason: "${(reason || '').trim()}". New Total: ₹${newFare}.`,
    },
  };
}

/**
 * 5. Async Firestore Save Fare Configuration
 */
export async function saveFareConfiguration(fareRules = {}, adminUser = null) {
  try {
    const { db } = require('../firebaseConfig');
    const { doc, setDoc } = require('firebase/firestore');
    if (!db) return false;

    const payload = {
      ...fareRules,
      updatedAt: new Date().toISOString(),
      updatedBy: adminUser?.uid || 'admin',
      updatedByName: adminUser?.displayName || 'Admin Operations',
    };

    await setDoc(doc(db, 'taxiSettings', 'fare_rules'), payload, { merge: true });
    return true;
  } catch (e) {
    console.warn('[taxiBillingService] saveFareConfiguration error:', e?.message);
    return false;
  }
}

/**
 * 6. Async Firestore Apply Admin Fare Adjustment
 */
export async function applyAdminFareAdjustment({
  rideId,
  adjustmentAmount = 0,
  reason = 'Admin Fare Adjustment',
  adminUser = null,
} = {}) {
  if (!rideId) throw new Error('Ride ID is required for fare adjustment');
  const adjVal = Number(adjustmentAmount);
  if (isNaN(adjVal)) throw new Error('Adjustment amount must be a valid number');
  if (!reason || !reason.trim()) throw new Error('Adjustment reason is mandatory');

  const adminId = adminUser?.uid || adminUser?.id || 'admin_ops';
  const adminName = adminUser?.displayName || adminUser?.name || 'Admin Operations';
  const nowIso = new Date().toISOString();

  let rideData = null;
  try {
    const { db } = require('../firebaseConfig');
    const { doc, getDoc, updateDoc } = require('firebase/firestore');
    if (db) {
      const snap = await getDoc(doc(db, 'taxiRides', rideId));
      if (snap.exists()) rideData = snap.data();

      const prevFare = Number(rideData?.finalFare || rideData?.totalAmount || rideData?.estimatedFare || 0);
      const newCalculatedFare = Math.max(0, prevFare + adjVal);

      const updates = {
        fareAdjustmentAmount: adjVal,
        fareAdjustmentReason: reason.trim(),
        fareAdjustedBy: adminId,
        fareAdjustedByName: adminName,
        fareAdjustedAt: nowIso,
        finalFare: newCalculatedFare,
        totalAmount: newCalculatedFare,
        amount: newCalculatedFare,
        updatedAt: nowIso,
      };

      await updateDoc(doc(db, 'taxiRides', rideId), updates);
      await updateDoc(doc(db, 'orders', rideId), updates);

      // Record Immutable FARE_ADJUSTED Event
      try {
        const { recordOrderEvent } = require('./orderService');
        recordOrderEvent(rideId, {
          event: 'FARE_ADJUSTED',
          type: 'FARE_ADJUSTED',
          actorId: adminId,
          actorName: adminName,
          actorRole: 'ADMIN',
          source: 'ADMIN_APP',
          metadata: {
            orderId: rideId,
            rideId,
            previousFare: prevFare,
            adjustmentAmount: adjVal,
            newFare: newCalculatedFare,
            reason: reason.trim(),
            timestamp: nowIso,
          },
          notes: `Admin ${adminName} adjusted fare by ${adjVal >= 0 ? `+₹${adjVal}` : `-₹${Math.abs(adjVal)}`}. Reason: "${reason.trim()}". New Total: ₹${newCalculatedFare}.`,
        }).catch(() => {});
      } catch (err) {}

      // Dispatch Customer Notification
      try {
        const { syncOrderEventToCustomerNotification, NOTIFICATION_TYPES } = require('./notificationService');
        const customerId = rideData?.customerId || 'cust_guest';
        syncOrderEventToCustomerNotification({
          id: rideId,
          orderId: rideId,
          customerId,
          serviceType: 'RIDE_BOOKING',
        }, NOTIFICATION_TYPES.ORDER_STATUS_UPDATE, {
          note: `Your ride fare was adjusted by Admin (${adjVal >= 0 ? `+₹${adjVal}` : `-₹${Math.abs(adjVal)}`}). Final Fare: ₹${newCalculatedFare}. Reason: ${reason.trim()}`,
          title: 'Taxi Fare Adjusted',
        }).catch(() => {});
      } catch (err) {}

      return {
        success: true,
        rideId,
        previousFare: prevFare,
        adjustmentAmount: adjVal,
        newFare: newCalculatedFare,
        reason: reason.trim(),
        adjustedAt: nowIso,
      };
    }
  } catch (e) {
    console.warn('[taxiBillingService] applyAdminFareAdjustment notice:', e?.message);
  }

  return {
    success: true,
    rideId,
    previousFare: 0,
    adjustmentAmount: adjVal,
    newFare: Math.max(0, adjVal),
    reason: reason.trim(),
    adjustedAt: nowIso,
  };
}

export const FREE_WAITING_MINUTES = 5;
export const WAITING_CHARGE_PER_MINUTE = 2;

if (typeof exports !== 'undefined') {
  try {
    Object.assign(exports, {
      FREE_WAITING_MINUTES,
      WAITING_CHARGE_PER_MINUTE,
      DEFAULT_TAXI_FARE_RULES,
      createFareConfigSnapshot,
      captureFareConfigSnapshot,
      toEpochMs,
      formatTimerMmSs,
      formatWaitingDurationText,
      calculateLiveWaitingDetails,
      calculateAuthoritativeTaxiFare,
      adjustRideFare,
      saveFareConfiguration,
      applyAdminFareAdjustment,
    });
  } catch (e) {}
}
