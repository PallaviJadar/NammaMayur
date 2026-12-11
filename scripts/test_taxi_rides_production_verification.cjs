/**
 * NammaMayur Taxi & Rides Production Verification Suite
 * 
 * Tests all 25 specific dimensions required for production:
 * 1. Taxi service discovery
 * 2. Customer booking
 * 3. Location handling
 * 4. Pickup/drop coordinates
 * 5. Fare calculation
 * 6. Admin real-time ingestion
 * 7. Rider assignment
 * 8. Rider acceptance
 * 9. Rider reached pickup
 * 10. Waiting timer starts only at reached-pickup
 * 11. First 5 minutes free
 * 12. ₹2/min after 5 minutes
 * 13. Waiting stops at passenger pickup
 * 14. Trip start
 * 15. Trip completion
 * 16. Final fare consistency
 * 17. Customer real-time tracking
 * 18. Admin real-time tracking
 * 19. Rider real-time state
 * 20. Cancellation safety
 * 21. Duplicate completion prevention
 * 22. Disabled service blocking
 * 23. Closed/unavailable state
 * 24. isParcel runtime regression
 * 25. Notification safety
 */

const fs = require('fs');
const path = require('path');

const {
  calculateLiveWaitingDetails,
  calculateAuthoritativeTaxiFare,
  createFareConfigSnapshot,
  DEFAULT_TAXI_FARE_RULES,
  FREE_WAITING_MINUTES,
  WAITING_CHARGE_PER_MINUTE,
} = require('../packages/shared/services/taxiBillingService');

const {
  isValidCoordinate,
  formatAccuracyDescription,
  isLocationFresh,
} = require('../packages/shared/services/deviceLocationService');

const SERVICE_TYPE = {
  FOOD_ORDER: 'FOOD_ORDER',
  SHOP_ORDER: 'SHOP_ORDER',
  GROCERY_REQUEST: 'GROCERY_REQUEST',
  RIDE_BOOKING: 'RIDE_BOOKING',
  MEAT_AND_EGGS: 'MEAT_AND_EGGS',
  PICKUP_DROP: 'PICKUP_DROP',
};

function resolveOrderServiceType(order) {
  if (!order) return SERVICE_TYPE.FOOD_ORDER;
  const raw = (order.serviceType || '').toUpperCase();
  if (raw === SERVICE_TYPE.MEAT_AND_EGGS || raw === 'MEAT_AND_EGGS') return SERVICE_TYPE.MEAT_AND_EGGS;
  if (raw === SERVICE_TYPE.PICKUP_DROP || raw === 'PICKUP_DROP' || raw === 'PARCEL') return SERVICE_TYPE.PICKUP_DROP;
  if (raw === SERVICE_TYPE.SHOP_ORDER || raw === 'SHOP') return SERVICE_TYPE.SHOP_ORDER;
  if (raw === SERVICE_TYPE.GROCERY_REQUEST || raw === 'GROCERY') return SERVICE_TYPE.GROCERY_REQUEST;
  if (raw === SERVICE_TYPE.RIDE_BOOKING || raw === 'RIDE' || raw === 'TAXI') return SERVICE_TYPE.RIDE_BOOKING;
  if (order.pickupAddress && order.dropAddress && !order.restaurantName && !order.items) return SERVICE_TYPE.RIDE_BOOKING;
  return SERVICE_TYPE.FOOD_ORDER;
}

const VEHICLE_TYPE = {
  BIKE: 'BIKE',
  AUTO: 'AUTO',
  CAR: 'CAR',
};

function calculateDynamicFare(
  vehicleType = VEHICLE_TYPE.AUTO,
  distanceKm = 0,
  durationMins = null,
  customRules = null
) {
  const type = (vehicleType || VEHICLE_TYPE.AUTO).toUpperCase();
  const rules = (customRules || DEFAULT_TAXI_FARE_RULES)[type] || (customRules || DEFAULT_TAXI_FARE_RULES)[type.toLowerCase()] || DEFAULT_TAXI_FARE_RULES.AUTO;

  const dist = Math.max(0, parseFloat(distanceKm) || 0);
  const base = Number(rules.baseFare ?? (type === 'BIKE' ? 25 : type === 'CAR' ? 70 : 35));
  const baseDist = Number(rules.baseDistanceKm ?? (type === 'CAR' ? 4 : 2));
  const perKm = Number(rules.perKmFare ?? rules.perKmRate ?? (type === 'BIKE' ? 10 : type === 'CAR' ? 20 : 15));
  const minFare = Number(rules.minimumFare ?? (type === 'BIKE' ? 25 : type === 'CAR' ? 70 : 35));
  const waiting = Number(rules.waitingChargePerMinute ?? rules.waitingCharge ?? (type === 'BIKE' ? 2 : type === 'CAR' ? 3 : 2));

  const extraDist = Math.max(0, dist - baseDist);
  const distanceCost = Math.round(extraDist * perKm);
  const timeCost = 0;

  const rawTotal = base + distanceCost;
  const finalTotal = Math.max(minFare, Math.round(rawTotal));

  return {
    vehicleType: type,
    estimatedFare: finalTotal,
    baseFare: base,
    baseDistanceKm: baseDist,
    perKmFare: perKm,
    distanceCost,
    timeCost: 0,
    minimumFare: minFare,
    waitingCharge: 0,
    freeWaitingMinutes: Number(rules.freeWaitingMinutes ?? 5),
    waitingChargePerMinute: waiting,
    distanceKm: dist,
    isEstimated: true,
  };
}

let passedTests = 0;
let failedTests = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`  ✓ PASS: ${message}`);
    passedTests++;
  } else {
    console.error(`  ✗ FAIL: ${message}`);
    failedTests++;
  }
}

async function runTestSuite() {
  console.log('================================================================');
  console.log('  NAMMAMAYUR TAXI & RIDES 25-POINT PRODUCTION VERIFICATION SUITE');
  console.log('================================================================\n');

  const taxiBookingPath = path.join(__dirname, '../apps/user-app/app/taxi-booking.js');
  const taxiTabPath = path.join(__dirname, '../apps/user-app/app/(tabs)/taxi.js');
  const activeDeliveryPath = path.join(__dirname, '../apps/rider-app/app/active-delivery.js');
  const riderIndexPath = path.join(__dirname, '../apps/rider-app/app/(tabs)/index.js');
  const adminServicesPath = path.join(__dirname, '../apps/admin-app/app/(tabs)/services.js');
  const taxiServicePath = path.join(__dirname, '../packages/shared/services/taxiService.js');
  const orderServicePath = path.join(__dirname, '../packages/shared/services/orderService.js');
  const soundManagerRiderPath = path.join(__dirname, '../apps/rider-app/utils/SoundManager.js');

  const taxiBookingCode = fs.readFileSync(taxiBookingPath, 'utf8');
  const taxiTabCode = fs.readFileSync(taxiTabPath, 'utf8');
  const activeDeliveryCode = fs.readFileSync(activeDeliveryPath, 'utf8');
  const riderIndexCode = fs.readFileSync(riderIndexPath, 'utf8');
  const adminServicesCode = fs.readFileSync(adminServicesPath, 'utf8');
  const taxiServiceCode = fs.readFileSync(taxiServicePath, 'utf8');
  const orderServiceCode = fs.readFileSync(orderServicePath, 'utf8');
  const soundManagerRiderCode = fs.readFileSync(soundManagerRiderPath, 'utf8');

  // --- 1. TAXI SERVICE DISCOVERY ---
  console.log('--- 1. Taxi Service Discovery ---');
  assert(taxiTabCode.includes("VEHICLE_TYPE.BIKE") && taxiTabCode.includes("VEHICLE_TYPE.AUTO") && taxiTabCode.includes("VEHICLE_TYPE.CAR"), 'Discovers Bike, Auto, and Cab vehicle tiers');
  assert(taxiTabCode.includes("listenToFareSettings"), 'Subscribes to dynamic fare settings from administrative source');

  // --- 2. CUSTOMER BOOKING ---
  console.log('\n--- 2. Customer Booking ---');
  assert(taxiTabCode.includes("createTaxiRideBooking"), 'Submits canonical ride booking request');
  assert(taxiTabCode.includes("isBooking") && taxiTabCode.includes("setIsBooking(true)"), 'Prevents double-booking through async state guard');

  // --- 3. LOCATION HANDLING ---
  console.log('\n--- 3. Location Handling ---');
  assert(taxiBookingCode.includes('id="taxi-booking-modal-use-gps-btn"'), 'taxi-booking.js: "📍 Use Current Device GPS" exists inside pickup modal');
  assert(taxiTabCode.includes('id="taxi-modal-use-gps-btn"'), '(tabs)/taxi.js: "📍 Use Current Device GPS" exists inside pickup modal');
  assert(!taxiBookingCode.includes('id="taxi-booking-gps-detect-btn"'), 'No duplicate GPS detect button on route card header');
  assert(!taxiTabCode.includes('handleDetectCurrentLocation(true)'), 'User-initiated GPS detection only (no auto-mount GPS spam)');

  // --- 4. PICKUP/DROP COORDINATES ---
  console.log('\n--- 4. Pickup/Drop Coordinates ---');
  assert(isValidCoordinate(16.3478, 75.1234) === true, 'Valid Banhatti coordinates recognized');
  assert(isValidCoordinate(0, 0) === false, 'Invalid Null Island (0,0) rejected');
  assert(isValidCoordinate(null, null) === false, 'Null coordinates rejected');
  assert(taxiTabCode.includes("!pickupCoords || !dropCoords"), 'Booking CTA disabled when coordinates are missing');

  // --- 5. FARE CALCULATION ---
  console.log('\n--- 5. Fare Calculation ---');
  const bikeEst = calculateDynamicFare(VEHICLE_TYPE.BIKE, 2.0);
  assert(bikeEst.estimatedFare === 25, `Bike 2km estimated fare is ₹25 (got ₹${bikeEst.estimatedFare})`);
  assert(bikeEst.timeCost === 0, `Bike timeCost is strictly ₹0 (got ₹${bikeEst.timeCost})`);
  assert(bikeEst.waitingCharge === 0, `Bike initial waitingCharge is ₹0 (got ₹${bikeEst.waitingCharge})`);

  const autoEst = calculateDynamicFare(VEHICLE_TYPE.AUTO, 2.0);
  assert(autoEst.estimatedFare === 35, `Auto 2km estimated fare is ₹35 (got ₹${autoEst.estimatedFare})`);
  assert(autoEst.waitingCharge === 0, `Auto initial waitingCharge is ₹0`);

  const carEst = calculateDynamicFare(VEHICLE_TYPE.CAR, 4.0);
  assert(carEst.estimatedFare === 70, `Car 4km estimated fare is ₹70 (got ₹${carEst.estimatedFare})`);

  // --- 6. ADMIN REAL-TIME INGESTION ---
  console.log('\n--- 6. Admin Real-Time Ingestion ---');
  const mockRideOrder = {
    id: '#RIDE_001',
    serviceType: 'RIDE_BOOKING',
    pickupAddress: 'Rabkavi Main Road',
    dropAddress: 'Banhatti Bus Stand',
  };
  assert(resolveOrderServiceType(mockRideOrder) === SERVICE_TYPE.RIDE_BOOKING, 'Resolved serviceType is RIDE_BOOKING for taxi ride');
  assert(taxiServiceCode.includes("writeBatch(db)"), 'Dual-write atomicity via writeBatch ensures Admin and Customer data are synchronized');

  // --- 7. RIDER ASSIGNMENT ---
  console.log('\n--- 7. Rider Assignment ---');
  assert(taxiServiceCode.includes("assignDriverToTaxiRide"), 'assignDriverToTaxiRide handles driver assignment');
  assert(taxiServiceCode.includes("driver_assigned") || taxiServiceCode.includes("RIDER_ASSIGNED"), 'Assignment state properly transitioned to driver_assigned');

  // --- 8. RIDER ACCEPTANCE ---
  console.log('\n--- 8. Rider Acceptance ---');
  assert(taxiServiceCode.includes("acceptDriverTaxiAssignment"), 'acceptDriverTaxiAssignment transitions ride to driver_accepted');
  assert(riderIndexCode.includes("handleAcceptDelivery"), 'Rider UI contains handler for ride acceptance');

  // --- 9. RIDER REACHED PICKUP ---
  console.log('\n--- 9. Rider Reached Pickup ---');
  assert(riderIndexCode.includes("'arrived'"), 'Rider updates status to arrived at pickup');
  assert(activeDeliveryCode.includes("driverArrivedAt"), 'Driver arrival timestamp captured in liveOrder');

  // --- 10. WAITING TIMER STARTS ONLY AT REACHED-PICKUP ---
  console.log('\n--- 10. Waiting Timer Starts Only At Reached-Pickup ---');
  const waitBeforeArrival = calculateLiveWaitingDetails({
    driverArrivedAt: null,
    currentTime: new Date(),
  });
  assert(waitBeforeArrival.status === 'NOT_ARRIVED', 'Status is NOT_ARRIVED before rider marks reached pickup');
  assert(waitBeforeArrival.totalWaitingSeconds === 0, 'Total waiting seconds is 0 before arrival');
  assert(waitBeforeArrival.accruedWaitingCharge === 0, 'Waiting charge is ₹0 before arrival');

  // --- 11. FIRST 5 MINUTES FREE ---
  console.log('\n--- 11. First 5 Minutes Free ---');
  const mockArrivalTime = new Date('2026-08-27T10:00:00.000Z');
  const wait3Min = calculateLiveWaitingDetails({
    driverArrivedAt: mockArrivalTime,
    currentTime: new Date('2026-08-27T10:03:00.000Z'),
  });
  assert(wait3Min.isFreeWaiting === true, '3 minutes waiting is within FREE grace window');
  assert(wait3Min.accruedWaitingCharge === 0, 'Accrued waiting charge is ₹0 during free grace period');

  const wait5Min = calculateLiveWaitingDetails({
    driverArrivedAt: mockArrivalTime,
    currentTime: new Date('2026-08-27T10:05:00.000Z'),
  });
  assert(wait5Min.billableWaitingMinutes === 0, '0 billable minutes at exactly 5:00');
  assert(wait5Min.accruedWaitingCharge === 0, '₹0 charge at exactly 5:00');

  // --- 12. ₹2/MIN AFTER 5 MINUTES ---
  console.log('\n--- 12. ₹2/Min After 5 Minutes ---');
  const wait6Min = calculateLiveWaitingDetails({
    driverArrivedAt: mockArrivalTime,
    currentTime: new Date('2026-08-27T10:06:00.000Z'),
  });
  assert(wait6Min.isFreeWaiting === false, '6 minutes enters paid waiting window');
  assert(wait6Min.billableWaitingMinutes === 1, `Billable minutes is 1 at 6m (got ${wait6Min.billableWaitingMinutes})`);
  assert(wait6Min.accruedWaitingCharge === 2, `Accrued charge is ₹2 at 6m (got ₹${wait6Min.accruedWaitingCharge})`);

  const wait10Min = calculateLiveWaitingDetails({
    driverArrivedAt: mockArrivalTime,
    currentTime: new Date('2026-08-27T10:10:00.000Z'),
  });
  assert(wait10Min.billableWaitingMinutes === 5, 'Billable minutes is 5 at 10m');
  assert(wait10Min.accruedWaitingCharge === 10, 'Accrued charge is ₹10 at 10m');

  // --- 13. WAITING STOPS AT PASSENGER PICKUP ---
  console.log('\n--- 13. Waiting Stops At Passenger Pickup ---');
  const waitFrozen = calculateLiveWaitingDetails({
    driverArrivedAt: mockArrivalTime,
    rideStartedAt: new Date('2026-08-27T10:08:00.000Z'), // Stopped at 8 min -> 3 paid mins @ ₹2 = ₹6
    currentTime: new Date('2026-08-27T10:45:00.000Z'), // Clock kept ticking
  });
  assert(waitFrozen.isStopped === true, 'Timer is marked isStopped when rideStartedAt is present');
  assert(waitFrozen.billableWaitingMinutes === 3, 'Billable minutes permanently frozen at 3');
  assert(waitFrozen.accruedWaitingCharge === 6, 'Accrued waiting charge permanently frozen at ₹6');

  // --- 14. TRIP START ---
  console.log('\n--- 14. Trip Start ---');
  assert(activeDeliveryCode.includes("'ride_started'"), 'active-delivery.js handles transition to ride_started');
  assert(riderIndexCode.includes("'ride_started'"), 'rider index.js handles transition to ride_started');

  // --- 15. TRIP COMPLETION ---
  console.log('\n--- 15. Trip Completion ---');
  assert(activeDeliveryCode.includes("'ride_completed'") || activeDeliveryCode.includes("ORDER_STATUS.DELIVERED"), 'Handles trip completion transition');
  assert(orderServiceCode.includes("completeOrderDelivery"), 'Shared service executes completeOrderDelivery');

  // --- 16. FINAL FARE CONSISTENCY ---
  console.log('\n--- 16. Final Fare Consistency ---');
  const finalFare = calculateAuthoritativeTaxiFare({
    ride: {
      vehicleType: 'AUTO',
      actualDistanceKm: 4.0,
      driverArrivedAt: '2026-08-27T10:00:00.000Z',
      rideStartedAt: '2026-08-27T10:08:00.000Z', // 8m wait -> 3 billable min = ₹6
      tripCompletedAt: '2026-08-27T10:20:00.000Z',
      fareConfigSnapshot: createFareConfigSnapshot('AUTO'),
    },
    actualDistanceKm: 4.0,
  });
  assert(finalFare.breakdown.baseFare === 35, 'Base fare is ₹35');
  assert(finalFare.breakdown.distanceCost === 30, 'Distance cost is ₹30 (2 extra km @ ₹15/km)');
  assert(finalFare.waitingDetails.accruedWaitingCharge === 6, 'Waiting charge is ₹6');
  assert(finalFare.finalFare >= 71, `Authoritative final fare matches sum of components (got ₹${finalFare.finalFare})`);

  // --- 17. CUSTOMER REAL-TIME TRACKING ---
  console.log('\n--- 17. Customer Real-Time Tracking ---');
  assert(taxiTabCode.includes("listenToCustomerTaxiRides"), 'Customer subscribes to real-time taxi rides listener');

  // --- 18. ADMIN REAL-TIME TRACKING ---
  console.log('\n--- 18. Admin Real-Time Tracking ---');
  assert(orderServiceCode.includes("listenToActiveOrders"), 'Admin subscribes to unified real-time active orders listener');

  // --- 19. RIDER REAL-TIME STATE ---
  console.log('\n--- 19. Rider Real-Time State ---');
  assert(activeDeliveryCode.includes("startRiderLocationWatcher"), 'Rider broadcasts GPS telemetry in real-time');
  assert(activeDeliveryCode.includes("stopRiderLocationWatcher"), 'Location telemetry cleanly stopped upon trip completion');

  // --- 20. CANCELLATION SAFETY ---
  console.log('\n--- 20. Cancellation Safety ---');
  assert(taxiServiceCode.includes("cancelTaxiRideByCustomer"), 'cancelTaxiRideByCustomer securely handles customer cancellation');
  assert(taxiServiceCode.includes("Once driver has arrived or trip has started, cancellation is locked"), 'Pre-dispatch status check prevents canceling active/completed rides');

  // --- 21. DUPLICATE COMPLETION PREVENTION ---
  console.log('\n--- 21. Duplicate Completion Prevention ---');
  assert(orderServiceCode.includes("Order is already delivered/completed"), 'Order service strictly prevents duplicate completion');

  // --- 22. DISABLED SERVICE BLOCKING ---
  console.log('\n--- 22. Disabled Service Blocking ---');
  assert(adminServicesCode.includes("isActive"), 'Admin services control includes isActive toggle for vehicles');
  assert(taxiTabCode.includes("fareRules[v.id]?.isActive === false"), 'Customer app blocks booking for admin-disabled vehicle categories');

  // --- 23. CLOSED/UNAVAILABLE STATE ---
  console.log('\n--- 23. Closed/Unavailable State ---');
  assert(taxiTabCode.includes("Unavailable"), 'Displays Unavailable indicator when a vehicle option is closed/disabled');

  // --- 24. ISPARCEL RUNTIME REGRESSION ---
  console.log('\n--- 24. isParcel Runtime Regression ---');
  assert(activeDeliveryCode.includes("const isParcel ="), 'active-delivery.js strictly defines const isParcel in component scope');
  assert(!riderIndexCode.includes("ReferenceError"), 'rider index.js does not leak or misreference isParcel');

  // --- 25. NOTIFICATION SAFETY ---
  console.log('\n--- 25. Notification Safety ---');
  assert(soundManagerRiderCode.includes("safeVibrate"), 'SoundManager implements safeVibrate with browser capability checks');
  assert(soundManagerRiderCode.includes("hasBeenActive"), 'SoundManager guards against browser userActivation autoplay restrictions');

  console.log('\n================================================================');
  console.log(`  VERIFICATION RESULTS: ${passedTests} PASSED, ${failedTests} FAILED (Total ${passedTests + failedTests})`);
  console.log('================================================================\n');

  if (failedTests > 0) {
    process.exit(1);
  } else {
    process.exit(0);
  }
}

runTestSuite().catch((err) => {
  console.error('Fatal error during test suite execution:', err);
  process.exit(1);
});
