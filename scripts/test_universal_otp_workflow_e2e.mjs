/**
 * NammaMayur — Universal OTP Lifecycle & Completion Security E2E Test Suite (ESM)
 * 
 * Verifies:
 * 1. Single source of truth (orders/{id}.otp and taxiRides/{id}.otp in Firestore)
 * 2. All 5 services (Food, Local Shops, Grocery, Personal Shopper, Taxi & Rides)
 * 3. Completion blocking with structured error code OTP_VERIFICATION_REQUIRED
 * 4. Waiting timer freeze on passenger OTP verification for Taxi
 * 5. Wrong OTP handling and 5-attempt lock
 * 6. Duplicate verification protection
 * 7. Realtime state synchronization and metadata transparency
 * 8. Audit event subcollection trail
 */

import { initializeApp } from 'firebase/app';
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  collection,
  getDocs,
  serverTimestamp,
} from 'firebase/firestore';
import { firebaseConfig } from '../packages/shared/firebaseConfig.js';
import {
  verifyOrderOtp,
  requestNewOtp,
  generateDeliveryOtp,
  completeOrderDelivery,
} from '../packages/shared/services/orderService.js';
import {
  startTaxiRideWithOtp,
  updateTaxiRideStatus,
} from '../packages/shared/services/taxiService.js';
import { calculateLiveWaitingDetails } from '../packages/shared/services/taxiBillingService.js';

const app = initializeApp(firebaseConfig, 'UniversalOtpTestInstance');
const db = getFirestore(app);

async function runTestSuite() {
  console.log('\n===============================================================');
  console.log('🚀 NAMMAMAYUR UNIVERSAL OTP & COMPLETION SECURITY E2E SUITE');
  console.log('===============================================================\n');

  let passed = 0;
  let failed = 0;

  function assert(condition, name, details = '') {
    if (condition) {
      console.log(`  ✅ PASS: ${name}`);
      passed++;
    } else {
      console.error(`  ❌ FAIL: ${name} ${details ? `(${details})` : ''}`);
      failed++;
    }
  }

  const testRiderId = 'aihF3cwH1IY7rjxj6MWdnLg5lJr2'; // Suresh Kumar
  const testRiderName = 'Suresh Kumar';
  const testCustomerId = '0A6jb4KLDOdxiBezvMFfFItVhgQ2';
  const testCustomerName = 'Test Customer';

  try {
    // -----------------------------------------------------------------
    // TEST 1: Food Delivery — Full Lifecycle & Security Guard
    // -----------------------------------------------------------------
    console.log('\n--- TEST 1: Food Delivery OTP Lifecycle & Completion Guard ---');
    const foodOrderId = `test_food_otp_${Date.now()}`;
    const foodOtp = generateDeliveryOtp();

    const foodDocData = {
      id: foodOrderId,
      serviceType: 'FOOD_DELIVERY',
      status: 'out_for_delivery',
      riderId: testRiderId,
      riderName: testRiderName,
      customerId: testCustomerId,
      customerName: testCustomerName,
      deliveryAddress: 'Mayiladuthurai Town Hall',
      totalAmount: 350,
      paymentMethod: 'COD',
      otp: foodOtp,
      createdAt: new Date().toISOString(),
    };

    await setDoc(doc(db, 'orders', foodOrderId), foodDocData);

    // Verify completion attempt WITHOUT OTP verification is rejected
    let blockedError = null;
    try {
      await completeOrderDelivery(foodOrderId, testRiderId);
    } catch (e) {
      blockedError = e;
    }

    assert(
      blockedError && blockedError.code === 'OTP_VERIFICATION_REQUIRED',
      'Food Delivery: Unverified completion blocked with OTP_VERIFICATION_REQUIRED',
      `Got code: ${blockedError?.code}`
    );

    // Verify OTP with valid code
    const verifyResult = await verifyOrderOtp(foodOrderId, foodOtp.code, testRiderId, 'RIDER', testRiderName);
    assert(verifyResult.success === true, 'Food Delivery: OTP verification succeeded');

    // Check authoritative Firestore state
    const verifiedSnap = await getDoc(doc(db, 'orders', foodOrderId));
    const verifiedData = verifiedSnap.data();
    assert(
      verifiedData.otp?.status === 'VERIFIED' && verifiedData.otpVerified === true,
      'Food Delivery: Firestore authoritative state has otp.status === "VERIFIED"'
    );
    assert(
      verifiedData.otp?.verifiedBy === testRiderId && verifiedData.otp?.verifiedByName === testRiderName,
      'Food Delivery: Firestore authoritative metadata contains verifiedBy and verifiedByName'
    );

    // Complete order delivery now that OTP is verified
    const completeResult = await completeOrderDelivery(foodOrderId, testRiderId);
    assert(completeResult.success === true, 'Food Delivery: Completion succeeded post-verification');

    const completedSnap = await getDoc(doc(db, 'orders', foodOrderId));
    assert(
      completedSnap.data().status === 'delivered',
      'Food Delivery: Order status changed to delivered'
    );

    // -----------------------------------------------------------------
    // TEST 2: Local Shops — OTP Lifecycle & Completion Guard
    // -----------------------------------------------------------------
    console.log('\n--- TEST 2: Local Shops OTP Lifecycle ---');
    const shopOrderId = `test_shop_otp_${Date.now()}`;
    const shopOtp = generateDeliveryOtp();

    await setDoc(doc(db, 'orders', shopOrderId), {
      id: shopOrderId,
      serviceType: 'LOCAL_SHOPS',
      status: 'out_for_delivery',
      riderId: testRiderId,
      riderName: testRiderName,
      customerId: testCustomerId,
      customerName: testCustomerName,
      deliveryAddress: 'Kutchery Road, Mayiladuthurai',
      totalAmount: 620,
      paymentMethod: 'MANUAL_UPI',
      paymentStatus: 'verified',
      otp: shopOtp,
      createdAt: new Date().toISOString(),
    });

    const shopVerifyResult = await verifyOrderOtp(shopOrderId, shopOtp.code, testRiderId, 'RIDER', testRiderName);
    assert(shopVerifyResult.success === true, 'Local Shops: OTP verified successfully');

    const shopCompleteResult = await completeOrderDelivery(shopOrderId, testRiderId);
    assert(shopCompleteResult.success === true, 'Local Shops: Delivery completed successfully');

    // -----------------------------------------------------------------
    // TEST 3: Grocery Delivery — OTP Lifecycle & Completion Guard
    // -----------------------------------------------------------------
    console.log('\n--- TEST 3: Grocery Delivery OTP Lifecycle ---');
    const groceryOrderId = `test_grocery_otp_${Date.now()}`;
    const groceryOtp = generateDeliveryOtp();

    await setDoc(doc(db, 'orders', groceryOrderId), {
      id: groceryOrderId,
      serviceType: 'GROCERY',
      status: 'out_for_delivery',
      riderId: testRiderId,
      riderName: testRiderName,
      customerId: testCustomerId,
      customerName: testCustomerName,
      deliveryAddress: 'Pattamangalam Street, Mayiladuthurai',
      totalAmount: 890,
      paymentMethod: 'COD',
      otp: groceryOtp,
      createdAt: new Date().toISOString(),
    });

    const groceryVerifyResult = await verifyOrderOtp(groceryOrderId, groceryOtp.code, testRiderId, 'RIDER', testRiderName);
    assert(groceryVerifyResult.success === true, 'Grocery: OTP verified successfully');

    const groceryCompleteResult = await completeOrderDelivery(groceryOrderId, testRiderId);
    assert(groceryCompleteResult.success === true, 'Grocery: Delivery completed successfully');

    // -----------------------------------------------------------------
    // TEST 4: Personal Shopper — OTP Lifecycle & Completion Guard
    // -----------------------------------------------------------------
    console.log('\n--- TEST 4: Personal Shopper OTP Lifecycle ---');
    const shopperOrderId = `test_shopper_otp_${Date.now()}`;
    const shopperOtp = generateDeliveryOtp();

    await setDoc(doc(db, 'orders', shopperOrderId), {
      id: shopperOrderId,
      serviceType: 'CUSTOM_ORDER',
      status: 'out_for_delivery',
      riderId: testRiderId,
      riderName: testRiderName,
      customerId: testCustomerId,
      customerName: testCustomerName,
      deliveryAddress: 'Railway Station Road, Mayiladuthurai',
      totalAmount: 450,
      paymentMethod: 'COD',
      otp: shopperOtp,
      createdAt: new Date().toISOString(),
    });

    const shopperVerifyResult = await verifyOrderOtp(shopperOrderId, shopperOtp.code, testRiderId, 'RIDER', testRiderName);
    assert(shopperVerifyResult.success === true, 'Personal Shopper: OTP verified successfully');

    const shopperCompleteResult = await completeOrderDelivery(shopperOrderId, testRiderId);
    assert(shopperCompleteResult.success === true, 'Personal Shopper: Delivery completed successfully');

    // -----------------------------------------------------------------
    // TEST 5: Taxi & Rides — Passenger OTP & Waiting Timer Freeze
    // -----------------------------------------------------------------
    console.log('\n--- TEST 5: Taxi & Rides Passenger OTP & Waiting Timer Freeze ---');
    const taxiRideId = `test_taxi_otp_${Date.now()}`;
    const passengerOtp = generateDeliveryOtp('TAXI_PASSENGER');
    const arrivedTime = new Date(Date.now() - 7 * 60 * 1000).toISOString(); // Arrived 7 mins ago (2 mins paid waiting)

    await setDoc(doc(db, 'taxiRides', taxiRideId), {
      id: taxiRideId,
      serviceType: 'RIDE_BOOKING',
      status: 'driver_arrived',
      driverId: testRiderId,
      driverName: testRiderName,
      customerId: testCustomerId,
      customerName: testCustomerName,
      pickupAddress: 'Mayiladuthurai Junction',
      dropAddress: 'Thirumanancheri Temple',
      driverArrivedAt: arrivedTime,
      vehicleType: 'AUTO',
      estimatedFare: 150,
      totalFare: 150,
      fareConfigSnapshot: {
        baseFare: 40,
        perKmRate: 15,
        freeWaitingMinutes: 5,
        waitingChargePerMinute: 3,
      },
      otp: passengerOtp,
      createdAt: new Date().toISOString(),
    });

    // Mirror to orders collection as well
    await setDoc(doc(db, 'orders', taxiRideId), {
      id: taxiRideId,
      serviceType: 'RIDE_BOOKING',
      status: 'driver_arrived',
      riderId: testRiderId,
      driverId: testRiderId,
      riderName: testRiderName,
      driverName: testRiderName,
      customerId: testCustomerId,
      customerName: testCustomerName,
      driverArrivedAt: arrivedTime,
      estimatedFare: 150,
      totalAmount: 150,
      otp: passengerOtp,
      createdAt: new Date().toISOString(),
    });

    // Start taxi ride with passenger OTP
    const taxiStartResult = await startTaxiRideWithOtp(taxiRideId, passengerOtp.code, testRiderId, testRiderName);
    assert(taxiStartResult.success === true, 'Taxi: Passenger OTP verified and trip started');

    const taxiSnap = await getDoc(doc(db, 'taxiRides', taxiRideId));
    const taxiData = taxiSnap.data();
    assert(
      taxiData.status === 'ride_started',
      'Taxi: Status updated to ride_started'
    );
    assert(
      taxiData.otp?.status === 'VERIFIED' && taxiData.otpVerified === true,
      'Taxi: Authoritative otp.status === "VERIFIED"'
    );
    assert(
      taxiData.waitingTimerStopsAt != null,
      'Taxi: waitingTimerStopsAt is authoritatively frozen'
    );

    // Verify waiting calculation freeze
    const waitingCalc = calculateLiveWaitingDetails({
      driverArrivedAt: taxiData.driverArrivedAt,
      waitingTimerStopsAt: taxiData.waitingTimerStopsAt,
      rideStartedAt: taxiData.rideStartedAt,
      currentTime: new Date(Date.now() + 60 * 60 * 1000), // 1 hour later
      fareConfig: taxiData.fareConfigSnapshot,
    });
    assert(
      waitingCalc.billableWaitingMinutes === 2 && waitingCalc.accruedWaitingCharge === 6,
      'Taxi: Waiting timer remains frozen at 2 billable minutes (₹6) even 1 hour later',
      `accrued: ₹${waitingCalc.accruedWaitingCharge}`
    );

    // -----------------------------------------------------------------
    // TEST 6: Wrong OTP Handling & Attempt Counter
    // -----------------------------------------------------------------
    console.log('\n--- TEST 6: Wrong OTP Handling & Attempts Counter ---');
    const wrongOtpOrderId = `test_wrong_otp_${Date.now()}`;
    const validOtp = generateDeliveryOtp();

    await setDoc(doc(db, 'orders', wrongOtpOrderId), {
      id: wrongOtpOrderId,
      serviceType: 'FOOD_DELIVERY',
      status: 'out_for_delivery',
      riderId: testRiderId,
      customerId: testCustomerId,
      otp: validOtp,
      createdAt: new Date().toISOString(),
    });

    const wrongAttempt1 = await verifyOrderOtp(wrongOtpOrderId, '0000', testRiderId, 'RIDER', testRiderName);
    assert(
      wrongAttempt1.success === false && wrongAttempt1.attemptsRemaining === 4,
      'Wrong OTP: First attempt rejected, 4 attempts remaining',
      `attemptsRemaining: ${wrongAttempt1.attemptsRemaining}`
    );

    const wrongAttempt2 = await verifyOrderOtp(wrongOtpOrderId, '1111', testRiderId, 'RIDER', testRiderName);
    assert(
      wrongAttempt2.success === false && wrongAttempt2.attemptsRemaining === 3,
      'Wrong OTP: Second attempt rejected, 3 attempts remaining'
    );

    // -----------------------------------------------------------------
    // TEST 7: 5 Failed Attempts Triggers LOCKED State
    // -----------------------------------------------------------------
    console.log('\n--- TEST 7: 5 Failed Attempts Triggers LOCKED State ---');
    await verifyOrderOtp(wrongOtpOrderId, '2222', testRiderId, 'RIDER', testRiderName);
    await verifyOrderOtp(wrongOtpOrderId, '3333', testRiderId, 'RIDER', testRiderName);
    const lockedAttempt = await verifyOrderOtp(wrongOtpOrderId, '4444', testRiderId, 'RIDER', testRiderName);

    assert(
      lockedAttempt.success === false && lockedAttempt.locked === true,
      'Locked State: 5th failed attempt triggers locked = true'
    );

    const lockedSnap = await getDoc(doc(db, 'orders', wrongOtpOrderId));
    assert(
      lockedSnap.data().otp?.status === 'LOCKED' && lockedSnap.data().otpLocked === true,
      'Locked State: Authoritative Firestore doc has otp.status === "LOCKED"'
    );

    // Subsequent attempt on locked OTP should be blocked immediately
    const postLockAttempt = await verifyOrderOtp(wrongOtpOrderId, validOtp.code, testRiderId, 'RIDER', testRiderName);
    assert(
      postLockAttempt.success === false && postLockAttempt.locked === true,
      'Locked State: Correct OTP rejected when status is LOCKED'
    );

    // -----------------------------------------------------------------
    // TEST 8: Duplicate Verification Graceful Handling
    // -----------------------------------------------------------------
    console.log('\n--- TEST 8: Duplicate Verification Graceful Handling ---');
    const dupResult = await verifyOrderOtp(foodOrderId, foodOtp.code, testRiderId, 'RIDER', testRiderName);
    assert(
      dupResult.success === true && dupResult.alreadyVerified === true,
      'Duplicate Verification: Returns alreadyVerified = true without error'
    );

    // -----------------------------------------------------------------
    // TEST 9: Activity Audit Trail Verification
    // -----------------------------------------------------------------
    console.log('\n--- TEST 9: Activity Audit Trail Verification ---');
    const auditEventsSnap = await getDocs(collection(db, 'orders', foodOrderId, 'activity_audit'));
    const eventTypes = auditEventsSnap.docs.map(d => d.data().type);
    assert(
      eventTypes.includes('OTP_VERIFIED') && eventTypes.includes('ORDER_DELIVERED'),
      'Audit Trail: Contains OTP_VERIFIED and ORDER_DELIVERED audit events',
      `Events: ${eventTypes.join(', ')}`
    );

    console.log('\n===============================================================');
    console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
    console.log('===============================================================\n');

    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Fatal error running test suite:', err);
    process.exit(1);
  }
}

runTestSuite();
