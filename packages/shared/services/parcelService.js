/**
 * NammaMayur Parcel & Courier Service (Pickup & Drop)
 * 100% Realtime Firestore Integration (Project: your-firebase-project-id)
 * Dedicated transport & logistics engine for city courier, tiffin, documents, and package delivery.
 */

let db = null;
let firestore = null;

try {
  const fb = require('../firebaseConfig');
  db = fb.db;
  firestore = require('firebase/firestore');
} catch (e) {
  try {
    firestore = require('firebase/firestore');
  } catch (e2) {}
}

let notifyAdminNewOrder = null;
try {
  const notif = require('./notificationService');
  notifyAdminNewOrder = notif.notifyAdminNewOrder;
} catch (e) {}

let SERVICE_TYPE = { PICKUP_DROP: 'PICKUP_DROP' };
let ORDER_STATUS = { PENDING_ADMIN_REVIEW: 'pending_admin_review' };
try {
  const ord = require('./orderService');
  if (ord.SERVICE_TYPE) SERVICE_TYPE = ord.SERVICE_TYPE;
  if (ord.ORDER_STATUS) ORDER_STATUS = ord.ORDER_STATUS;
} catch (e) {}

const { calculatePickupDropBill, createOrderBillingSnapshot } = require('./billingService');
const { normalizeCoordinates, sanitizeFirestoreDocument } = require('./firestoreSanitizer');

const PARCEL_CATEGORIES = [
  { id: 'DOCUMENTS', name: 'Documents & Files', icon: 'document-text-outline', emoji: '📄' },
  { id: 'FOOD_TIFFIN', name: 'Food & Tiffin / Lunchbox', icon: 'restaurant-outline', emoji: '🍱' },
  { id: 'CLOTHES', name: 'Clothes & Laundry', icon: 'shirt-outline', emoji: '👕' },
  { id: 'MEDICINES', name: 'Medicines & Pharmacy', icon: 'medkit-outline', emoji: '💊' },
  { id: 'ELECTRONICS', name: 'Electronics & Mobiles', icon: 'hardware-chip-outline', emoji: '📱' },
  { id: 'KEYS_VALUABLES', name: 'Keys & Small Items', icon: 'key-outline', emoji: '🔑' },
  { id: 'GIFTS', name: 'Gifts & Flowers', icon: 'gift-outline', emoji: '🎁' },
  { id: 'CUSTOM_BOX', name: 'Box / Custom Package', icon: 'cube-outline', emoji: '📦' },
];

const PARCEL_SIZES = [
  { id: 'SMALL', name: 'Small (< 2 kg)', sub: 'Fits in pouch / small bag', surcharge: 0 },
  { id: 'MEDIUM', name: 'Medium (2 - 7 kg)', sub: 'Fits in backpack', surcharge: 10 },
  { id: 'LARGE', name: 'Large (7 - 20 kg)', sub: 'Fits on bike rack / auto', surcharge: 25 },
  { id: 'EXTRA_LARGE', name: 'Heavy (20+ kg)', sub: 'Requires Auto / Cab', surcharge: 50 },
];

const PARCEL_VEHICLES = [
  {
    id: 'BIKE',
    name: 'Delivery Bike',
    icon: 'bicycle-outline',
    emoji: '🛵',
    capacity: 'Up to 10 kg',
    baseFare: 25, // First 1.5 km
    baseDistanceKm: 1.5,
    perKmRate: 10,
    minFare: 25,
  },
  {
    id: 'AUTO',
    name: 'Namma Auto',
    icon: 'car-sport-outline',
    emoji: '🛺',
    capacity: 'Up to 30 kg / Bulk items',
    baseFare: 45,
    baseDistanceKm: 1.5,
    perKmRate: 14,
    minFare: 45,
  },
  {
    id: 'CAR',
    name: 'Delivery Cab / Van',
    icon: 'car-outline',
    emoji: '🚗',
    capacity: 'Fragile / High-value items',
    baseFare: 75,
    baseDistanceKm: 2.0,
    perKmRate: 18,
    minFare: 75,
  },
];

/**
 * Calculate transparent parcel delivery fare
 */
function calculateParcelFare(distanceKm = 1, vehicleId = 'BIKE', sizeId = 'SMALL') {
  try {
    const bill = calculatePickupDropBill({
      distanceKm: Number(distanceKm) || 1,
      vehicleType: vehicleId,
      sizeId,
    });
    return {
      distanceKm: bill.distanceKm,
      vehicleId: bill.vehicleType,
      vehicleName: PARCEL_VEHICLES.find(v => v.id === vehicleId)?.name || 'Delivery Partner',
      baseFare: bill.baseFare,
      distanceFare: bill.distanceFare,
      sizeSurcharge: bill.sizeSurcharge,
      platformFee: bill.platformFee,
      taxes: bill.taxes,
      totalFare: bill.totalFare,
      formattedFare: bill.formattedFare,
      lines: bill.lines,
      billingResult: bill,
    };
  } catch (err) {
    const vehicle = PARCEL_VEHICLES.find(v => v.id === vehicleId) || PARCEL_VEHICLES[0];
    const size = PARCEL_SIZES.find(s => s.id === sizeId) || PARCEL_SIZES[0];

    const dist = Math.max(0.5, Number(distanceKm) || 1);
    const extraKm = Math.max(0, dist - vehicle.baseDistanceKm);
    const distanceFare = Math.round(extraKm * vehicle.perKmRate);
    const sizeSurcharge = size.surcharge || 0;
    const totalFare = Math.max(vehicle.minFare, vehicle.baseFare + distanceFare + sizeSurcharge);

    return {
      distanceKm: Number(dist.toFixed(1)),
      vehicleId: vehicle.id,
      vehicleName: vehicle.name,
      baseFare: vehicle.baseFare,
      distanceFare,
      sizeSurcharge,
      totalFare,
      formattedFare: `₹${totalFare}`,
    };
  }
}

/**
 * Generate 4-digit numeric OTP
 */
function generateOtp() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

/**
 * Create a new Pickup & Drop parcel request
 */
async function createParcelRequest(parcelData) {
  if (!parcelData) throw new Error('Missing parcel request details');

  if (!parcelData.pickupAddress || !parcelData.pickupAddress.trim()) {
    throw new Error('Please specify a pickup address');
  }
  if (!parcelData.dropAddress || !parcelData.dropAddress.trim()) {
    throw new Error('Please specify a drop destination');
  }
  if (!parcelData.receiverPhone || parcelData.receiverPhone.trim().length < 10) {
    throw new Error('Please provide a valid 10-digit receiver contact number');
  }

  // Authoritative Backend Validation: Pickup & Drop Payment Method Allowed
  const { validateServicePaymentMethod } = require('./paymentSettingsService');
  await validateServicePaymentMethod({
    serviceType: 'PICKUP_DROP',
    paymentMethod: parcelData.paymentMethod || 'COD',
  });

  const generatedId = '#PARCEL' + Date.now().toString().slice(-6);
  const now = new Date().toISOString();
  const pickupOtp = generateOtp();
  const deliveryOtp = generateOtp();

  const safePickupCoords = normalizeCoordinates(parcelData.pickupCoords);
  const safeDropCoords = normalizeCoordinates(parcelData.dropCoords);

  const fareDetails = calculateParcelFare(
    parcelData.distanceKm || 2,
    parcelData.vehicleId || 'BIKE',
    parcelData.sizeId || 'SMALL'
  );

  const newOrder = {
    id: generatedId,
    orderId: generatedId,
    serviceType: SERVICE_TYPE.PICKUP_DROP,
    isParcel: true,
    customerId: parcelData.customerId || 'cust_guest',
    customerName: parcelData.customerName || 'Customer',
    customerPhone: parcelData.customerPhone || '',
    
    // Pickup & Drop specific fields
    pickupAddress: parcelData.pickupAddress.trim(),
    pickupCoords: safePickupCoords,
    pickupContactName: parcelData.senderName || parcelData.customerName || 'Sender',
    pickupContactPhone: parcelData.senderPhone || parcelData.customerPhone || '',
    pickupInstructions: parcelData.pickupInstructions || '',

    dropAddress: parcelData.dropAddress.trim(),
    dropCoords: safeDropCoords,
    receiverName: parcelData.receiverName || 'Recipient',
    receiverPhone: parcelData.receiverPhone || '',
    dropInstructions: parcelData.dropInstructions || '',

    // Parcel Payload
    parcelCategory: parcelData.category || 'Box / Custom Package',
    parcelDescription: parcelData.description || 'General Parcel Package',
    parcelSize: parcelData.sizeId || 'SMALL',
    vehicleType: parcelData.vehicleId || 'BIKE',

    // OTP Handover Protection
    pickupOtp,
    deliveryOtp,
    pickupOtpVerified: false,
    deliveryOtpVerified: false,

    // Pricing & Financials
    totalAmount: fareDetails.totalFare,
    fare: fareDetails.totalFare,
    fareBreakdown: fareDetails,
    billingSnapshot: createOrderBillingSnapshot(SERVICE_TYPE.PICKUP_DROP, fareDetails.billingResult || {
      baseAmount: fareDetails.baseFare,
      baseFare: fareDetails.baseFare,
      distanceCharge: fareDetails.distanceFare,
      total: fareDetails.totalFare,
      grandTotal: fareDetails.totalFare,
    }),
    paymentMethod: parcelData.paymentMethod || 'CASH_ON_DELIVERY',
    paymentStatus: parcelData.paymentStatus || 'pending',

    // State Tracking
    status: ORDER_STATUS.PENDING_ADMIN_REVIEW,
    createdAt: now,
    updatedAt: now,
    timeline: [
      {
        status: ORDER_STATUS.PENDING_ADMIN_REVIEW,
        label: 'Parcel Request Placed',
        time: now,
        note: `Parcel request submitted. Est. Fare: ₹${fareDetails.totalFare}`,
      },
    ],
  };

  const sanitizedOrder = sanitizeFirestoreDocument(newOrder);

  if (db && firestore) {
    try {
      await firestore.setDoc(firestore.doc(db, 'orders', generatedId), sanitizedOrder);
      // Notify Admin
      try {
        if (typeof notifyAdminNewOrder === 'function') {
          await notifyAdminNewOrder(sanitizedOrder);
        }
      } catch (notifErr) {
        console.warn('[ParcelService] Admin notification notice:', notifErr?.message);
      }
    } catch (dbErr) {
      console.error('[ParcelService] Firestore creation error:', dbErr);
      throw dbErr;
    }
  }

  return sanitizedOrder;
}

/**
 * Realtime listener for customer parcel orders
 */
function listenToCustomerParcelOrders(customerId, callback) {
  if (!db || !firestore || !customerId) return () => {};

  const q = firestore.query(
    firestore.collection(db, 'orders'),
    firestore.where('customerId', '==', customerId),
    firestore.where('serviceType', '==', SERVICE_TYPE.PICKUP_DROP)
  );

  return firestore.onSnapshot(q, (snapshot) => {
    const list = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    callback(list);
  }, (err) => {
    console.warn('[ParcelService] Listener error:', err?.message);
  });
}

module.exports = {
  PARCEL_CATEGORIES,
  PARCEL_SIZES,
  PARCEL_VEHICLES,
  calculateParcelFare,
  createParcelRequest,
  listenToCustomerParcelOrders,
};
