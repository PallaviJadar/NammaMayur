/**
 * NammaMayur Centralized Billing & Pricing Engine
 * 
 * 100% Realtime Firestore Integration (Project: your-firebase-project-id)
 * Single Source of Truth for:
 * 1. Multi-service pricing configuration & versioning (DRAFT -> ACTIVE -> ARCHIVED)
 * 2. Explicit Component-Based Control: Every billing line item has an explicit { enabled: true/false, type, value, label } state.
 * 3. Deterministic, NaN-safe calculations across ALL 6 services:
 *    - FOOD_ORDER
 *    - SHOP_ORDER
 *    - GROCERY_REQUEST
 *    - MEAT_AND_EGGS
 *    - RIDE_BOOKING
 *    - PICKUP_DROP
 * 4. Immutable billing snapshots on orders
 * 5. Immutable Admin Audit Logging
 */

const BILLING_CONFIG_STATUS = {
  DRAFT: 'DRAFT',
  ACTIVE: 'ACTIVE',
  ARCHIVED: 'ARCHIVED',
};

const BILLING_SERVICES = {
  FOOD_ORDER: 'FOOD_ORDER',
  SHOP_ORDER: 'SHOP_ORDER',
  GROCERY_REQUEST: 'GROCERY_REQUEST',
  MEAT_AND_EGGS: 'MEAT_AND_EGGS',
  RIDE_BOOKING: 'RIDE_BOOKING',
  PICKUP_DROP: 'PICKUP_DROP',
};

/**
 * Baseline Default Billing Rules and Explicit Components per Service
 */
const DEFAULT_BILLING_CONFIGS = {
  FOOD_ORDER: {
    service: BILLING_SERVICES.FOOD_ORDER,
    serviceName: 'Food Delivery',
    version: 1,
    status: BILLING_CONFIG_STATUS.ACTIVE,
    components: {
      baseDeliveryFee: { key: 'baseDeliveryFee', label: 'Base Delivery Fee', enabled: true, type: 'flat', value: 35 },
      freeDeliveryThreshold: { key: 'freeDeliveryThreshold', label: 'Free Delivery Threshold', enabled: true, type: 'flat', value: 300 },
      perKmDeliveryRate: { key: 'perKmDeliveryRate', label: 'Distance Surcharge / km', enabled: false, type: 'per_km', value: 0, baseDistanceKm: 3.0 },
      platformFee: { key: 'platformFee', label: 'Platform / Service Fee', enabled: false, type: 'flat', value: 5 },
      packagingFee: { key: 'packagingFee', label: 'Packaging Charge', enabled: false, type: 'flat', value: 10 },
      gst: { key: 'gst', label: 'GST / Food Tax', enabled: true, type: 'percentage', value: 5 },
      merchantCommission: { key: 'merchantCommission', label: 'Merchant Commission', enabled: true, type: 'percentage', value: 15 },
      surgeMultiplier: { key: 'surgeMultiplier', label: 'Surge Pricing', enabled: false, type: 'multiplier', value: 1.0 },
    },
    rules: {
      minOrderValue: 0,
      baseDeliveryFee: 35,
      freeDeliveryThreshold: 300,
      perKmDeliveryRate: 0,
      baseDistanceKm: 3.0,
      platformFee: 0,
      packagingFee: 0,
      taxPercent: 5, // 5% GST
      merchantCommissionPercent: 15,
      surgeMultiplier: 1.0,
    },
  },
  SHOP_ORDER: {
    service: BILLING_SERVICES.SHOP_ORDER,
    serviceName: 'Local Retail Shops',
    version: 1,
    status: BILLING_CONFIG_STATUS.ACTIVE,
    components: {
      baseDeliveryFee: { key: 'baseDeliveryFee', label: 'Delivery Fee', enabled: true, type: 'flat', value: 35 },
      freeDeliveryThreshold: { key: 'freeDeliveryThreshold', label: 'Free Delivery Above', enabled: true, type: 'flat', value: 300 },
      perKmDeliveryRate: { key: 'perKmDeliveryRate', label: 'Distance Rate / km', enabled: false, type: 'per_km', value: 0, baseDistanceKm: 3.0 },
      platformFee: { key: 'platformFee', label: 'Platform Fee', enabled: false, type: 'flat', value: 5 },
      serviceFee: { key: 'serviceFee', label: 'Service Charge', enabled: false, type: 'flat', value: 10 },
      tax: { key: 'tax', label: 'Retail Tax / GST', enabled: false, type: 'percentage', value: 5 },
      merchantCommission: { key: 'merchantCommission', label: 'Merchant Commission', enabled: true, type: 'percentage', value: 10 },
      minOrderValue: { key: 'minOrderValue', label: 'Minimum Order Fee', enabled: false, type: 'flat', value: 0 },
    },
    rules: {
      minOrderValue: 0,
      baseDeliveryFee: 35,
      freeDeliveryThreshold: 300,
      perKmDeliveryRate: 0,
      baseDistanceKm: 3.0,
      platformFee: 0,
      packagingFee: 0,
      taxPercent: 0,
      merchantCommissionPercent: 10,
      surgeMultiplier: 1.0,
    },
  },
  MEAT_AND_EGGS: {
    service: BILLING_SERVICES.MEAT_AND_EGGS,
    serviceName: 'Chicken & Mutton',
    version: 1,
    status: BILLING_CONFIG_STATUS.ACTIVE,
    components: {
      baseDeliveryFee: { key: 'baseDeliveryFee', label: 'Delivery Fee', enabled: true, type: 'flat', value: 35 },
      freeDeliveryThreshold: { key: 'freeDeliveryThreshold', label: 'Free Delivery Threshold', enabled: true, type: 'flat', value: 300 },
      perKmDeliveryRate: { key: 'perKmDeliveryRate', label: 'Distance Rate / km', enabled: false, type: 'per_km', value: 0, baseDistanceKm: 3.0 },
      platformFee: { key: 'platformFee', label: 'Platform Fee', enabled: false, type: 'flat', value: 5 },
      packagingFee: { key: 'packagingFee', label: 'Special Insulated Packaging', enabled: false, type: 'flat', value: 15 },
      tax: { key: 'tax', label: 'Chicken & Mutton Tax / GST', enabled: false, type: 'percentage', value: 5 },
      merchantCommission: { key: 'merchantCommission', label: 'Merchant Commission', enabled: true, type: 'percentage', value: 12 },
    },
    rules: {
      minOrderValue: 0,
      baseDeliveryFee: 35,
      freeDeliveryThreshold: 300,
      perKmDeliveryRate: 0,
      baseDistanceKm: 3.0,
      platformFee: 0,
      packagingFee: 0,
      taxPercent: 0,
      merchantCommissionPercent: 12,
      surgeMultiplier: 1.0,
    },
  },
  GROCERY_REQUEST: {
    service: BILLING_SERVICES.GROCERY_REQUEST,
    serviceName: 'Personal Shopper Grocery',
    version: 1,
    status: BILLING_CONFIG_STATUS.ACTIVE,
    components: {
      defaultDeliveryFee: { key: 'defaultDeliveryFee', label: 'Delivery Fee', enabled: true, type: 'flat', value: 30 },
      freeDeliveryThreshold: { key: 'freeDeliveryThreshold', label: 'Free Delivery Threshold', enabled: true, type: 'flat', value: 500 },
      defaultServiceFee: { key: 'defaultServiceFee', label: 'Personal Shopper Service Fee', enabled: true, type: 'flat', value: 20 },
      perItemHandlingFee: { key: 'perItemHandlingFee', label: 'Handling Fee / Item', enabled: false, type: 'flat', value: 2 },
      platformFee: { key: 'platformFee', label: 'Platform Fee', enabled: false, type: 'flat', value: 5 },
      tax: { key: 'tax', label: 'Tax / GST', enabled: false, type: 'percentage', value: 5 },
    },
    rules: {
      defaultServiceFee: 20,
      defaultDeliveryFee: 30,
      freeDeliveryThreshold: 500,
      perItemHandlingFee: 0,
      platformFee: 0,
      taxPercent: 0,
      surgeMultiplier: 1.0,
    },
  },
  RIDE_BOOKING: {
    service: BILLING_SERVICES.RIDE_BOOKING,
    serviceName: 'Taxi & Mobility Rides',
    version: 1,
    status: BILLING_CONFIG_STATUS.ACTIVE,
    components: {
      platformFee: { key: 'platformFee', label: 'Platform / Technology Fee', enabled: false, type: 'flat', value: 5 },
      tax: { key: 'tax', label: 'Ride GST / Service Tax', enabled: false, type: 'percentage', value: 5 },
      waitingCharge: { key: 'waitingCharge', label: 'Waiting Time Charge', enabled: true, type: 'per_minute', value: 2, freeMinutes: 5 },
      cancellationFee: { key: 'cancellationFee', label: 'Cancellation Surcharge', enabled: true, type: 'flat', value: 25 },
      surgeMultiplier: { key: 'surgeMultiplier', label: 'Surge / Night Multiplier', enabled: false, type: 'multiplier', value: 1.0 },
    },
    rules: {
      BIKE: {
        baseFare: 25,
        baseDistanceKm: 2.0,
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
        baseDistanceKm: 2.0,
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
        baseDistanceKm: 4.0,
        perKmFare: 20,
        perMinuteFare: 0,
        minimumFare: 70,
        freeWaitingMinutes: 5,
        waitingChargePerMinute: 3,
        cancellationFee: 50,
        isActive: true,
      },
    },
  },
  PICKUP_DROP: {
    service: BILLING_SERVICES.PICKUP_DROP,
    serviceName: 'Pickup & Drop Parcels',
    version: 1,
    status: BILLING_CONFIG_STATUS.ACTIVE,
    components: {
      platformFee: { key: 'platformFee', label: 'Platform Fee', enabled: false, type: 'flat', value: 5 },
      tax: { key: 'tax', label: 'Parcel Tax / GST', enabled: false, type: 'percentage', value: 5 },
    },
    rules: {
      VEHICLES: {
        BIKE: { baseFare: 25, baseDistanceKm: 1.5, perKmRate: 10, minFare: 25 },
        AUTO: { baseFare: 45, baseDistanceKm: 1.5, perKmRate: 14, minFare: 45 },
        CAR: { baseFare: 75, baseDistanceKm: 2.0, perKmRate: 18, minFare: 75 },
      },
      SIZE_SURCHARGES: {
        SMALL: 0,
        MEDIUM: 10,
        LARGE: 25,
        EXTRA_LARGE: 50,
      },
    },
  },
};

let cachedActiveConfigs = JSON.parse(JSON.stringify(DEFAULT_BILLING_CONFIGS));

function getFirestoreDb() {
  try {
    const { db } = require('../firebaseConfig');
    return db;
  } catch (e) {
    return null;
  }
}

/**
 * 1. Safe parsing helpers (Prevent NaN / undefined / negative pricing)
 */
function safeNumber(val, fallback = 0) {
  if (val === null || val === undefined || val === '') return fallback;
  const parsed = typeof val === 'number' ? val : parseFloat(String(val).replace(/[^0-9.-]+/g, ''));
  return (!Number.isFinite(parsed) || isNaN(parsed)) ? fallback : parsed;
}

function safePositiveNumber(val, fallback = 0) {
  return Math.max(0, safeNumber(val, fallback));
}

function safeRound(val, decimals = 0) {
  const factor = Math.pow(10, decimals);
  return Math.round(safeNumber(val, 0) * factor) / factor;
}

/**
 * Helper to normalize and inspect a component's active state and value
 */
function getComponent(config, key, legacyFallbackKey, defaultComponent) {
  const comp = config?.components?.[key] || (legacyFallbackKey ? config?.components?.[legacyFallbackKey] : null) || (typeof key === 'string' ? config?.components?.[key.toUpperCase()] : null);
  if (comp !== undefined && comp !== null) {
    const rawVal = comp.value !== undefined ? comp.value : (comp.flatFee !== undefined ? comp.flatFee : (comp.threshold !== undefined ? comp.threshold : (comp.ratePercentage !== undefined ? comp.ratePercentage : (comp.amount !== undefined ? comp.amount : defaultComponent?.value))));
    return {
      key,
      label: comp.label || defaultComponent?.label || key,
      enabled: comp.enabled === true,
      type: comp.type || defaultComponent?.type || 'flat',
      value: safeNumber(rawVal, defaultComponent?.value ?? 0),
      extra: comp,
    };
  }
  
  // Flat property overrides (e.g. { gstEnabled: false }, { deliveryCharge: 35 }, { gstPercentage: 5 })
  if (config && typeof config === 'object' && !config.components) {
    const enabledKey = key + 'Enabled';
    const isEnabledExplicitly = config[enabledKey] !== undefined ? Boolean(config[enabledKey]) :
      (key === 'gst' || key === 'tax' || legacyFallbackKey === 'taxPercent' ? (config.gstEnabled !== undefined ? Boolean(config.gstEnabled) : (config.taxEnabled !== undefined ? Boolean(config.taxEnabled) : undefined)) : undefined);

    let flatVal = undefined;
    if (config[key] !== undefined && typeof config[key] === 'number') {
      flatVal = config[key];
    } else if (legacyFallbackKey && config[legacyFallbackKey] !== undefined && typeof config[legacyFallbackKey] === 'number') {
      flatVal = config[legacyFallbackKey];
    } else if ((key === 'gst' || key === 'tax') && config.gstPercentage !== undefined) {
      flatVal = config.gstPercentage;
    } else if (key === 'baseDeliveryFee' && config.deliveryCharge !== undefined) {
      flatVal = config.deliveryCharge;
    } else if (key === 'freeDeliveryThreshold' && config.freeDeliveryThreshold !== undefined) {
      flatVal = config.freeDeliveryThreshold;
    }

    if (isEnabledExplicitly !== undefined || flatVal !== undefined) {
      return {
        key,
        label: defaultComponent?.label || key,
        enabled: isEnabledExplicitly !== undefined ? isEnabledExplicitly : (flatVal !== undefined ? flatVal > 0 : (defaultComponent?.enabled ?? false)),
        type: defaultComponent?.type || 'flat',
        value: flatVal !== undefined ? safeNumber(flatVal, defaultComponent?.value ?? 0) : (defaultComponent?.value ?? 0),
        extra: {},
      };
    }
  }

  // Legacy rules fallback
  if (config?.rules && legacyFallbackKey && config.rules[legacyFallbackKey] !== undefined) {
    const legacyVal = safeNumber(config.rules[legacyFallbackKey], 0);
    return {
      key,
      label: defaultComponent?.label || key,
      enabled: legacyVal > 0,
      type: defaultComponent?.type || 'flat',
      value: legacyVal,
      extra: {},
    };
  }

  return defaultComponent ? { ...defaultComponent } : { key, label: key, enabled: false, type: 'flat', value: 0 };
}

/**
 * 2. Get Cached Active Config for a Service
 */
function getActiveBillingConfig(service) {
  const norm = String(service || '').toUpperCase();
  return cachedActiveConfigs[norm] || DEFAULT_BILLING_CONFIGS[norm] || DEFAULT_BILLING_CONFIGS.FOOD_ORDER;
}

/**
 * 3. Realtime Listener for All Active Billing Configurations
 */
function listenToActiveBillingConfigs(callback) {
  const db = getFirestoreDb();
  if (!db) {
    if (typeof callback === 'function') callback(cachedActiveConfigs);
    return () => {};
  }

  try {
    const { collection, query, where, onSnapshot } = require('firebase/firestore');
    const q = query(
      collection(db, 'billingConfigs'),
      where('status', '==', BILLING_CONFIG_STATUS.ACTIVE)
    );

    return onSnapshot(q, (snapshot) => {
      const activeMap = JSON.parse(JSON.stringify(DEFAULT_BILLING_CONFIGS));
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (data && data.service) {
          activeMap[data.service] = {
            id: docSnap.id,
            configId: docSnap.id,
            ...data,
          };
        }
      });
      cachedActiveConfigs = activeMap;
      if (typeof callback === 'function') callback(activeMap);
    }, (err) => {
      console.warn('[billingService] Active configs listener warning:', err?.message);
      if (typeof callback === 'function') callback(cachedActiveConfigs);
    });
  } catch (e) {
    console.warn('[billingService] listenToActiveBillingConfigs catch:', e?.message);
    if (typeof callback === 'function') callback(cachedActiveConfigs);
    return () => {};
  }
}

/**
 * 3B. Universal Promotional and Coupon Discount Engine
 */
function computeUniversalDiscounts({
  itemTotal = 0,
  rawDeliveryCharge = 0,
  coupon = null,
  promotions = [],
  activePromotions = null,
  allowStacking = false,
  serviceType = null,
  merchantId = null,
  userId = null,
}) {
  let couponDiscount = 0;
  let isFreeCoupon = false;

  if (coupon && itemTotal > 0) {
    const couponService = String(coupon.service || 'ALL').toUpperCase();
    const targetService = String(serviceType || '').toUpperCase();
    const isServiceAllowed = couponService === 'ALL' || couponService === targetService || !serviceType;

    if (isServiceAllowed) {
      const cType = (coupon.discountType || coupon.type || 'FLAT').toUpperCase();
      const cVal = safePositiveNumber(coupon.discount || coupon.discountValue, 0);
      const cCap = safePositiveNumber(coupon.maxDiscount, 0);

      if (cType === 'PERCENT' || cType === 'PERCENTAGE') {
        couponDiscount = Math.round(itemTotal * (cVal / 100));
        if (cCap > 0 && couponDiscount > cCap) couponDiscount = cCap;
      } else if (cType === 'FREE_DELIVERY' || coupon.code === 'FREEDEL' || coupon.isFreeDelivery) {
        isFreeCoupon = true;
        couponDiscount = 0;
      } else {
        couponDiscount = Math.min(itemTotal, cVal);
      }
    }
  }

  // Evaluate promotions
  let offerDiscount = 0;
  let appliedOffer = null;
  let isFreePromo = false;
  const promoList = Array.isArray(promotions) && promotions.length > 0
    ? promotions
    : (Array.isArray(activePromotions) ? activePromotions : []);

  if (promoList.length > 0 && itemTotal > 0) {
    if (!allowStacking && (couponDiscount > 0 || isFreeCoupon)) {
      // Stacking disabled: coupon takes precedence
    } else {
      for (const promo of promoList) {
        if (!promo || promo.active === false || promo.isActive === false || promo.status === 'disabled' || promo.status === 'expired') continue;
        if (promo.service && promo.service !== 'ALL' && serviceType && promo.service !== serviceType) continue;
        if (promo.merchantId && merchantId && promo.merchantId !== merchantId) continue;

        const minOrder = safePositiveNumber(promo.minOrderValue || promo.minOrder, 0);
        if (minOrder > 0 && itemTotal < minOrder) continue;

        const pType = (promo.discountType || promo.offerType || 'FLAT').toUpperCase();
        const pVal = safePositiveNumber(promo.discountValue || promo.discountPercentage || promo.discount, 0);
        const pCap = safePositiveNumber(promo.maxDiscount, 0);

        let curSavings = 0;
        let curFree = false;
        if (pType === 'PERCENT' || pType === 'PERCENTAGE') {
          curSavings = Math.round(itemTotal * (pVal / 100));
          if (pCap > 0 && curSavings > pCap) curSavings = pCap;
        } else if (pType === 'FREE_DELIVERY' || promo.freeDelivery === true) {
          curFree = true;
          curSavings = rawDeliveryCharge;
        } else {
          curSavings = Math.min(itemTotal, pVal);
        }

        if (curSavings > offerDiscount || (curFree && !isFreePromo)) {
          offerDiscount = curSavings;
          appliedOffer = promo;
          if (curFree) isFreePromo = true;
        }
      }
    }
  }

  return {
    couponDiscount,
    isFreeCoupon,
    offerDiscount: isFreePromo ? 0 : offerDiscount,
    appliedOffer,
    isFreePromo,
    totalDiscount: couponDiscount + (isFreePromo ? 0 : offerDiscount),
    isFreeDelivery: isFreeCoupon || isFreePromo,
  };
}

/**
 * 4. Deterministic Bill Calculations per Service with Dynamic Lines
 */

/**
 * A. Food Delivery Calculation
 */
function calculateFoodBill({
  items = [],
  distanceKm = 0,
  coupon = null,
  promotions = [],
  activePromotions = null,
  allowStacking = false,
  merchantId = null,
  userId = null,
  config = null,
} = {}) {
  const fullCfg = config || getActiveBillingConfig(BILLING_SERVICES.FOOD_ORDER);
  const defComp = DEFAULT_BILLING_CONFIGS.FOOD_ORDER.components;

  const compDel = getComponent(fullCfg, 'baseDeliveryFee', 'baseDeliveryFee', defComp.baseDeliveryFee);
  const compFreeDel = getComponent(fullCfg, 'freeDeliveryThreshold', 'freeDeliveryThreshold', defComp.freeDeliveryThreshold);
  const compPerKm = getComponent(fullCfg, 'perKmDeliveryRate', 'perKmDeliveryRate', defComp.perKmDeliveryRate);
  const compPlat = getComponent(fullCfg, 'platformFee', 'platformFee', defComp.platformFee);
  const compPack = getComponent(fullCfg, 'packagingFee', 'packagingFee', defComp.packagingFee);
  const compGst = getComponent(fullCfg, 'gst', 'taxPercent', defComp.gst);
  const compComm = getComponent(fullCfg, 'merchantCommission', 'merchantCommissionPercent', defComp.merchantCommission);

  const dist = safePositiveNumber(distanceKm);

  // 1. Item Total
  const itemTotal = (Array.isArray(items) ? items : []).reduce((sum, item) => {
    const price = safePositiveNumber(item.price || item.finalPrice);
    const qty = safePositiveNumber(item.quantity || item.qty, 1);
    return sum + (price * qty);
  }, 0);

  const lines = [];
  if (itemTotal > 0) {
    lines.push({ key: 'item_total', label: 'Item Total', amount: itemTotal, type: 'base' });
  }

  // 2. Delivery Charge
  let rawDeliveryCharge = 0;
  if (compDel.enabled && itemTotal > 0) {
    const freeThreshold = compFreeDel.enabled ? safePositiveNumber(compFreeDel.value, 300) : 0;
    if (freeThreshold > 0 && itemTotal >= freeThreshold) {
      rawDeliveryCharge = 0;
    } else {
      rawDeliveryCharge = safePositiveNumber(compDel.value, 35);
      if (compPerKm.enabled && dist > safePositiveNumber(compPerKm.extra?.baseDistanceKm || 3.0)) {
        const extraKm = dist - safePositiveNumber(compPerKm.extra?.baseDistanceKm || 3.0);
        rawDeliveryCharge += Math.round(extraKm * safePositiveNumber(compPerKm.value, 0));
      }
    }
  }

  // 3. Evaluate Discounts
  const discounts = computeUniversalDiscounts({
    itemTotal,
    rawDeliveryCharge,
    coupon,
    promotions,
    activePromotions,
    allowStacking,
    serviceType: BILLING_SERVICES.FOOD_ORDER,
    merchantId,
    userId,
  });

  const deliveryCharge = itemTotal === 0 ? 0 : (discounts.isFreeDelivery ? 0 : rawDeliveryCharge);

  if (compDel.enabled && itemTotal > 0) {
    lines.push({
      key: 'delivery',
      label: compDel.label || 'Delivery Charge',
      amount: deliveryCharge,
      type: 'delivery',
      isFree: deliveryCharge === 0,
    });
  }

  // 4. Platform Fee
  let platformFee = 0;
  if (compPlat.enabled && itemTotal > 0) {
    platformFee = safePositiveNumber(compPlat.value, 0);
    if (platformFee > 0) {
      lines.push({ key: 'platformFee', label: compPlat.label || 'Platform / Service Fee', amount: platformFee, type: 'fee' });
    }
  }

  // 5. Packaging Fee
  let packagingFee = 0;
  if (compPack.enabled && itemTotal > 0) {
    packagingFee = safePositiveNumber(compPack.value, 0);
    if (packagingFee > 0) {
      lines.push({ key: 'packagingFee', label: compPack.label || 'Packaging Fee', amount: packagingFee, type: 'fee' });
    }
  }

  // 6. Taxes (GST)
  let taxes = 0;
  const taxPercent = compGst.enabled ? safePositiveNumber(compGst.value, 5) : 0;
  if (compGst.enabled && taxPercent > 0 && itemTotal > 0) {
    taxes = Math.round(itemTotal * (taxPercent / 100));
    if (taxes > 0) {
      lines.push({
        key: 'gst',
        label: `${compGst.label || 'GST & Taxes'} (${taxPercent}%)`,
        amount: taxes,
        type: 'tax',
        rate: taxPercent,
      });
    }
  }

  // 7. Discount Breakdown Lines
  if (discounts.couponDiscount > 0) {
    lines.push({
      key: 'coupon_discount',
      label: `Coupon Discount (${coupon?.code || 'OFFER'})`,
      amount: -discounts.couponDiscount,
      type: 'discount',
    });
  }

  if (discounts.offerDiscount > 0) {
    lines.push({
      key: 'offer_discount',
      label: `Offer Discount (${discounts.appliedOffer?.name || 'PROMO'})`,
      amount: -discounts.offerDiscount,
      type: 'discount',
    });
  }

  // 8. Grand Total
  const chargesTotal = deliveryCharge + platformFee + packagingFee + taxes;
  const subtotal = itemTotal + chargesTotal;
  const grandTotal = Math.max(0, subtotal - discounts.totalDiscount);

  // Merchant Commission estimate
  const commissionPercent = compComm.enabled ? safePositiveNumber(compComm.value, 15) : 0;
  const merchantCommission = Math.round(itemTotal * (commissionPercent / 100));
  const merchantPayout = Math.max(0, itemTotal - merchantCommission);

  return {
    service: BILLING_SERVICES.FOOD_ORDER,
    configId: fullCfg.id || fullCfg.configId || `cfg_food_order_v${fullCfg.version || 1}`,
    configVersion: fullCfg.version || 1,
    currency: 'INR',
    lines,
    itemTotal,
    baseAmount: itemTotal,
    deliveryCharge,
    platformFee,
    packagingFee,
    taxes,
    taxPercent,
    chargesTotal,
    discount: discounts.totalDiscount,
    rawDiscount: discounts.totalDiscount,
    couponDiscount: discounts.couponDiscount,
    offerDiscount: discounts.offerDiscount,
    appliedCoupon: coupon,
    appliedOffer: discounts.appliedOffer,
    subtotal,
    grandTotal,
    totalAmount: grandTotal,
    amount: grandTotal,
    merchantCommission,
    merchantPayout,
    isFreeDelivery: deliveryCharge === 0 && itemTotal > 0,
    configSnapshot: {
      service: BILLING_SERVICES.FOOD_ORDER,
      components: fullCfg.components || {},
      rules: fullCfg.rules || {},
      version: fullCfg.version || 1,
      capturedAt: new Date().toISOString(),
    },
  };
}

/**
 * B. Shop Order Calculation
 */
function calculateShopBill(params = {}) {
  const fullCfg = params.config || getActiveBillingConfig(BILLING_SERVICES.SHOP_ORDER);
  const defComp = DEFAULT_BILLING_CONFIGS.SHOP_ORDER.components;

  const compDel = getComponent(fullCfg, 'baseDeliveryFee', 'baseDeliveryFee', defComp.baseDeliveryFee);
  const compFreeDel = getComponent(fullCfg, 'freeDeliveryThreshold', 'freeDeliveryThreshold', defComp.freeDeliveryThreshold);
  const compPlat = getComponent(fullCfg, 'platformFee', 'platformFee', defComp.platformFee);
  const compServ = getComponent(fullCfg, 'serviceFee', 'serviceFee', defComp.serviceFee);
  const compTax = getComponent(fullCfg, 'tax', 'taxPercent', defComp.tax);

  const items = params.items || [];
  const coupon = params.coupon || null;
  const promotions = params.promotions || [];
  const activePromotions = params.activePromotions || null;
  const allowStacking = params.allowStacking || false;
  const merchantId = params.merchantId || null;
  const userId = params.userId || null;

  const itemTotal = (Array.isArray(items) ? items : []).reduce((sum, item) => {
    const price = safePositiveNumber(item.price || item.finalPrice);
    const qty = safePositiveNumber(item.quantity || item.qty, 1);
    return sum + (price * qty);
  }, 0);

  const lines = [];
  if (itemTotal > 0) {
    lines.push({ key: 'item_total', label: 'Item Total', amount: itemTotal, type: 'base' });
  }

  let rawDeliveryCharge = 0;
  if (compDel.enabled && itemTotal > 0) {
    const freeThresh = compFreeDel.enabled ? safePositiveNumber(compFreeDel.value, 300) : 0;
    rawDeliveryCharge = (freeThresh > 0 && itemTotal >= freeThresh) ? 0 : safePositiveNumber(compDel.value, 35);
  }

  const discounts = computeUniversalDiscounts({
    itemTotal,
    rawDeliveryCharge,
    coupon,
    promotions,
    activePromotions,
    allowStacking,
    serviceType: BILLING_SERVICES.SHOP_ORDER,
    merchantId,
    userId,
  });

  const deliveryCharge = itemTotal === 0 ? 0 : (discounts.isFreeDelivery ? 0 : rawDeliveryCharge);

  if (compDel.enabled && itemTotal > 0) {
    lines.push({ key: 'delivery_fee', label: compDel.label || 'Delivery Charge', amount: deliveryCharge, type: 'delivery', isFree: deliveryCharge === 0 });
  }

  let platformFee = 0;
  if (compPlat.enabled && itemTotal > 0) {
    platformFee = safePositiveNumber(compPlat.value, 0);
    if (platformFee > 0) {
      lines.push({ key: 'platform_fee', label: compPlat.label || 'Platform Fee', amount: platformFee, type: 'fee' });
    }
  }

  let serviceFee = 0;
  if (compServ.enabled && itemTotal > 0) {
    serviceFee = safePositiveNumber(compServ.value, 0);
    if (serviceFee > 0) {
      lines.push({ key: 'service_fee', label: compServ.label || 'Service Charge', amount: serviceFee, type: 'fee' });
    }
  }

  let taxes = 0;
  const taxPercent = compTax.enabled ? safePositiveNumber(compTax.value, 0) : 0;
  if (compTax.enabled && taxPercent > 0 && itemTotal > 0) {
    taxes = Math.round(itemTotal * (taxPercent / 100));
    if (taxes > 0) {
      lines.push({ key: 'taxes', label: `${compTax.label || 'Tax'} (${taxPercent}%)`, amount: taxes, type: 'tax', rate: taxPercent });
    }
  }

  if (discounts.couponDiscount > 0) {
    lines.push({ key: 'coupon_discount', label: `Coupon Discount (${coupon?.code || 'OFFER'})`, amount: -discounts.couponDiscount, type: 'discount' });
  }

  if (discounts.offerDiscount > 0) {
    lines.push({ key: 'offer_discount', label: `Offer Discount (${discounts.appliedOffer?.name || 'PROMO'})`, amount: -discounts.offerDiscount, type: 'discount' });
  }

  const chargesTotal = deliveryCharge + platformFee + serviceFee + taxes;
  const subtotal = itemTotal + chargesTotal;
  const grandTotal = Math.max(0, subtotal - discounts.totalDiscount);

  return {
    service: BILLING_SERVICES.SHOP_ORDER,
    configId: fullCfg.id || fullCfg.configId || `cfg_shop_order_v${fullCfg.version || 1}`,
    configVersion: fullCfg.version || 1,
    currency: 'INR',
    lines,
    itemTotal,
    baseAmount: itemTotal,
    deliveryCharge,
    platformFee,
    serviceFee,
    packagingFee: 0,
    taxes,
    taxPercent,
    chargesTotal,
    discount: discounts.totalDiscount,
    couponDiscount: discounts.couponDiscount,
    offerDiscount: discounts.offerDiscount,
    appliedCoupon: coupon,
    appliedOffer: discounts.appliedOffer,
    subtotal,
    grandTotal,
    totalAmount: grandTotal,
    amount: grandTotal,
    configSnapshot: {
      service: BILLING_SERVICES.SHOP_ORDER,
      components: fullCfg.components || {},
      rules: fullCfg.rules || {},
      version: fullCfg.version || 1,
      capturedAt: new Date().toISOString(),
    },
  };
}

/**
 * C. Meat & Eggs Calculation
 */
function calculateMeatBill(params = {}) {
  const fullCfg = params.customConfig || params.config || getActiveBillingConfig(BILLING_SERVICES.MEAT_AND_EGGS);
  const defComp = DEFAULT_BILLING_CONFIGS.MEAT_AND_EGGS.components;

  const compDel = getComponent(fullCfg, 'baseDeliveryFee', 'BASE_DELIVERY', defComp.baseDeliveryFee);
  const compFreeDel = getComponent(fullCfg, 'freeDeliveryThreshold', 'FREE_DELIVERY_THRESHOLD', defComp.freeDeliveryThreshold);
  const compPlat = getComponent(fullCfg, 'platformFee', 'PLATFORM_FEE', defComp.platformFee);
  const compPack = getComponent(fullCfg, 'packagingFee', 'PACKAGING_FEE', defComp.packagingFee);
  const compTax = getComponent(fullCfg, 'tax', 'TAX', defComp.tax);

  const items = (params.items && Array.isArray(params.items) && params.items.length > 0)
    ? params.items
    : (params.itemsPrice ? [{ price: params.itemsPrice, quantity: 1 }] : []);
  const coupon = params.coupon || null;
  const promotions = params.promotions || [];
  const activePromotions = params.activePromotions || null;
  const allowStacking = params.allowStacking || false;
  const merchantId = params.merchantId || null;
  const userId = params.userId || null;

  const itemTotal = (Array.isArray(items) ? items : []).reduce((sum, item) => {
    const price = safePositiveNumber(item.price || item.finalPrice);
    const qty = safePositiveNumber(item.quantity || item.qty, 1);
    return sum + (price * qty);
  }, 0);

  const lines = [];
  if (itemTotal > 0) {
    lines.push({ key: 'item_total', label: 'Item Total', amount: itemTotal, type: 'base' });
  }

  let rawDeliveryCharge = 0;
  if (compDel.enabled && itemTotal > 0) {
    const freeThresh = compFreeDel.enabled ? safePositiveNumber(compFreeDel.value, 300) : 0;
    rawDeliveryCharge = (freeThresh > 0 && itemTotal >= freeThresh) ? 0 : safePositiveNumber(compDel.value, 35);
  }

  const discounts = computeUniversalDiscounts({
    itemTotal,
    rawDeliveryCharge,
    coupon,
    promotions,
    activePromotions,
    allowStacking,
    serviceType: BILLING_SERVICES.MEAT_AND_EGGS,
    merchantId,
    userId,
  });

  const deliveryCharge = itemTotal === 0 ? 0 : (discounts.isFreeDelivery ? 0 : rawDeliveryCharge);

  if (compDel.enabled && itemTotal > 0) {
    lines.push({ key: 'delivery_fee', label: compDel.label || 'Delivery Charge', amount: deliveryCharge, type: 'delivery', isFree: deliveryCharge === 0 });
  }

  let platformFee = 0;
  if (compPlat.enabled && itemTotal > 0) {
    platformFee = safePositiveNumber(compPlat.value, 0);
    if (platformFee > 0) {
      lines.push({ key: 'platform_fee', label: compPlat.label || 'Platform Fee', amount: platformFee, type: 'fee' });
    }
  }

  let packagingFee = 0;
  if ((compPack.enabled || params.specialPackaging === true || params.packagingFee) && itemTotal > 0 && params.specialPackaging !== false) {
    packagingFee = safePositiveNumber(params.packagingFee || compPack.value, 15);
    if (packagingFee > 0) {
      lines.push({ key: 'packaging_fee', label: compPack.label || 'Special Insulated Packaging', amount: packagingFee, type: 'fee' });
    }
  }

  let taxes = 0;
  const taxPercent = compTax.enabled ? safePositiveNumber(compTax.value, 0) : 0;
  if (compTax.enabled && taxPercent > 0 && itemTotal > 0) {
    taxes = Math.round(itemTotal * (taxPercent / 100));
    if (taxes > 0) {
      lines.push({ key: 'taxes', label: `${compTax.label || 'Tax'} (${taxPercent}%)`, amount: taxes, type: 'tax', rate: taxPercent });
    }
  }

  if (discounts.couponDiscount > 0) {
    lines.push({ key: 'coupon_discount', label: `Coupon Discount (${coupon?.code || 'OFFER'})`, amount: -discounts.couponDiscount, type: 'discount' });
  }

  if (discounts.offerDiscount > 0) {
    lines.push({ key: 'offer_discount', label: `Offer Discount (${discounts.appliedOffer?.name || 'PROMO'})`, amount: -discounts.offerDiscount, type: 'discount' });
  }

  const chargesTotal = deliveryCharge + platformFee + packagingFee + taxes;
  const subtotal = itemTotal + chargesTotal;
  const grandTotal = Math.max(0, subtotal - discounts.totalDiscount);

  return {
    service: BILLING_SERVICES.MEAT_AND_EGGS,
    configId: fullCfg.id || fullCfg.configId || `cfg_meat_and_eggs_v${fullCfg.version || 1}`,
    configVersion: fullCfg.version || 1,
    currency: 'INR',
    lines,
    itemTotal,
    baseAmount: itemTotal,
    deliveryCharge,
    deliveryFee: deliveryCharge,
    platformFee,
    packagingFee,
    taxes,
    tax: taxes,
    taxPercent,
    chargesTotal,
    discount: discounts.totalDiscount,
    couponDiscount: discounts.couponDiscount,
    couponCode: coupon?.code || null,
    offerDiscount: discounts.offerDiscount,
    appliedCoupon: coupon,
    appliedOffer: discounts.appliedOffer,
    subtotal,
    grandTotal,
    total: grandTotal,
    totalAmount: grandTotal,
    amount: grandTotal,
    configSnapshot: {
      service: BILLING_SERVICES.MEAT_AND_EGGS,
      components: fullCfg.components || {},
      rules: fullCfg.rules || {},
      version: fullCfg.version || 1,
      capturedAt: new Date().toISOString(),
    },
  };
}

/**
 * D. Grocery Request (Custom Shopper) Quote Calculation
 */
function calculateGroceryBill({
  itemPrice = 0,
  serviceFee = null,
  deliveryFee = null,
  discount = 0,
  coupon = null,
  promotions = [],
  activePromotions = null,
  allowStacking = false,
  userId = null,
  config = null,
} = {}) {
  const fullCfg = config || getActiveBillingConfig(BILLING_SERVICES.GROCERY_REQUEST);
  const defComp = DEFAULT_BILLING_CONFIGS.GROCERY_REQUEST.components;

  const compDel = getComponent(fullCfg, 'defaultDeliveryFee', 'defaultDeliveryFee', defComp.defaultDeliveryFee);
  const compFreeDel = getComponent(fullCfg, 'freeDeliveryThreshold', 'freeDeliveryThreshold', defComp.freeDeliveryThreshold);
  const compServ = getComponent(fullCfg, 'defaultServiceFee', 'defaultServiceFee', defComp.defaultServiceFee);
  const compPlat = getComponent(fullCfg, 'platformFee', 'platformFee', defComp.platformFee);
  const compTax = getComponent(fullCfg, 'tax', 'taxPercent', defComp.tax);

  const itemP = safePositiveNumber(itemPrice);
  const lines = [];

  if (itemP > 0) {
    lines.push({ key: 'item_total', label: 'Items Estimate', amount: itemP, type: 'base' });
  }

  let finalServ = 0;
  if (compServ.enabled) {
    finalServ = serviceFee !== null && serviceFee !== undefined ? safePositiveNumber(serviceFee) : safePositiveNumber(compServ.value, 20);
    if (finalServ > 0) {
      lines.push({ key: 'service_fee', label: compServ.label || 'Shopper Service Fee', amount: finalServ, type: 'fee' });
    }
  }

  let rawDel = 0;
  if (compDel.enabled) {
    const freeThresh = compFreeDel.enabled ? safePositiveNumber(compFreeDel.value, 500) : 0;
    if (deliveryFee !== null && deliveryFee !== undefined) {
      rawDel = safePositiveNumber(deliveryFee);
    } else {
      rawDel = (freeThresh > 0 && itemP >= freeThresh) ? 0 : safePositiveNumber(compDel.value, 30);
    }
  }

  const discounts = computeUniversalDiscounts({
    itemTotal: itemP,
    rawDeliveryCharge: rawDel,
    coupon,
    promotions,
    activePromotions,
    allowStacking,
    serviceType: BILLING_SERVICES.GROCERY_REQUEST,
    userId,
  });

  const finalDel = itemP === 0 ? 0 : (discounts.isFreeDelivery ? 0 : rawDel);
  if (compDel.enabled) {
    lines.push({ key: 'delivery_fee', label: compDel.label || 'Delivery Fee', amount: finalDel, type: 'delivery', isFree: finalDel === 0 });
  }

  let platformFee = 0;
  if (compPlat.enabled) {
    platformFee = safePositiveNumber(compPlat.value, 0);
    if (platformFee > 0) {
      lines.push({ key: 'platform_fee', label: compPlat.label || 'Platform Fee', amount: platformFee, type: 'fee' });
    }
  }

  let taxes = 0;
  const taxPercent = compTax.enabled ? safePositiveNumber(compTax.value, 0) : 0;
  if (compTax.enabled && taxPercent > 0 && itemP > 0) {
    taxes = Math.round(itemP * (taxPercent / 100));
    if (taxes > 0) {
      lines.push({ key: 'taxes', label: `${compTax.label || 'Tax'} (${taxPercent}%)`, amount: taxes, type: 'tax', rate: taxPercent });
    }
  }

  const explicitDisc = safePositiveNumber(discount);
  const totalDisc = Math.max(explicitDisc, discounts.totalDiscount);

  if (discounts.couponDiscount > 0) {
    lines.push({ key: 'coupon_discount', label: `Coupon Discount (${coupon?.code || 'OFFER'})`, amount: -discounts.couponDiscount, type: 'discount' });
  }

  if (discounts.offerDiscount > 0) {
    lines.push({ key: 'offer_discount', label: `Offer Discount (${discounts.appliedOffer?.name || 'PROMO'})`, amount: -discounts.offerDiscount, type: 'discount' });
  } else if (explicitDisc > 0 && discounts.couponDiscount === 0) {
    lines.push({ key: 'discount', label: 'Discount', amount: -explicitDisc, type: 'discount' });
  }

  const chargesTotal = finalServ + finalDel + platformFee + taxes;
  const subtotal = itemP + chargesTotal;
  const grandTotal = Math.max(0, subtotal - totalDisc);

  return {
    service: BILLING_SERVICES.GROCERY_REQUEST,
    configId: fullCfg.id || fullCfg.configId || `cfg_grocery_request_v${fullCfg.version || 1}`,
    configVersion: fullCfg.version || 1,
    currency: 'INR',
    lines,
    itemPrice: itemP,
    itemTotal: itemP,
    baseAmount: itemP,
    serviceFee: finalServ,
    deliveryFee: finalDel,
    deliveryCharge: finalDel,
    platformFee,
    taxes,
    taxPercent,
    chargesTotal,
    discount: totalDisc,
    couponDiscount: discounts.couponDiscount,
    offerDiscount: discounts.offerDiscount,
    appliedCoupon: coupon,
    appliedOffer: discounts.appliedOffer,
    subtotal,
    grandTotal,
    totalAmount: grandTotal,
    amount: grandTotal,
    configSnapshot: {
      service: BILLING_SERVICES.GROCERY_REQUEST,
      components: fullCfg.components || {},
      rules: fullCfg.rules || {},
      version: fullCfg.version || 1,
      capturedAt: new Date().toISOString(),
    },
  };
}

/**
 * E. Taxi & Rides Bill Calculation
 */
function calculateTaxiBill({
  vehicleType = 'AUTO',
  distanceKm = 0,
  durationMinutes = 0,
  waitingSeconds = 0,
  discount = 0,
  coupon = null,
  promotions = [],
  activePromotions = null,
  allowStacking = false,
  adjustmentAmount = 0,
  userId = null,
  config = null,
} = {}) {
  const vType = (vehicleType || 'AUTO').toUpperCase();
  const fullCfg = config || getActiveBillingConfig(BILLING_SERVICES.RIDE_BOOKING);
  const allRules = fullCfg?.rules || DEFAULT_BILLING_CONFIGS.RIDE_BOOKING.rules;
  const vehicleRules = allRules[vType] || allRules.AUTO || DEFAULT_BILLING_CONFIGS.RIDE_BOOKING.rules.AUTO;

  const defComp = DEFAULT_BILLING_CONFIGS.RIDE_BOOKING.components;
  const compPlat = getComponent(fullCfg, 'platformFee', 'platformFee', defComp.platformFee);
  const compTax = getComponent(fullCfg, 'tax', 'taxPercent', defComp.tax);
  const compWait = getComponent(fullCfg, 'waitingCharge', 'waitingChargePerMinute', defComp.waitingCharge);

  const distKm = safePositiveNumber(distanceKm);
  const baseDistKm = safePositiveNumber(vehicleRules.baseDistanceKm, 2.0);
  const baseFare = safePositiveNumber(vehicleRules.baseFare, vType === 'BIKE' ? 25 : vType === 'CAR' ? 70 : 35);
  const perKmFare = safePositiveNumber(vehicleRules.perKmFare, vType === 'BIKE' ? 10 : vType === 'CAR' ? 20 : 15);
  const perMinFare = safePositiveNumber(vehicleRules.perMinuteFare, 0);
  const minimumFare = safePositiveNumber(vehicleRules.minimumFare, baseFare);
  const freeWaitingMinutes = safePositiveNumber(compWait?.extra?.freeMinutes ?? vehicleRules.freeWaitingMinutes, 5);
  const waitingChargePerMin = safePositiveNumber(compWait?.value ?? vehicleRules.waitingChargePerMinute, vType === 'CAR' ? 3 : 2);

  // Extra distance charge
  const extraDistanceKm = Math.max(0, safeRound(distKm - baseDistKm, 2));
  const distanceCharge = Math.round(extraDistanceKm * perKmFare);

  // Duration charge
  const durationMins = safePositiveNumber(durationMinutes);
  const durationCharge = Math.round(durationMins * perMinFare);

  // Waiting calculation
  const totalWaitSec = safePositiveNumber(waitingSeconds);
  const freeWaitSec = freeWaitingMinutes * 60;
  const paidWaitSec = Math.max(0, totalWaitSec - freeWaitSec);
  const billableWaitingMinutes = Math.ceil(paidWaitSec / 60);
  
  let waitingCharge = 0;
  if (compWait.enabled && billableWaitingMinutes > 0) {
    waitingCharge = billableWaitingMinutes * waitingChargePerMin;
  }

  // Base ride fare
  const subtotalBeforeMin = baseFare + distanceCharge + durationCharge + waitingCharge;
  const calculatedFare = Math.max(minimumFare, subtotalBeforeMin);

  const lines = [
    { key: 'base_fare', label: `Base Fare (incl. ${baseDistKm} km)`, amount: baseFare, type: 'base' },
  ];

  if (distanceCharge > 0) {
    lines.push({ key: 'distance_fare', label: `Distance Fare (+${extraDistanceKm} km @ ₹${perKmFare}/km)`, amount: distanceCharge, type: 'distance' });
  }

  if (waitingCharge > 0) {
    lines.push({ key: 'waiting_charge', label: `Waiting Charge (${billableWaitingMinutes} min)`, amount: waitingCharge, type: 'waiting' });
  }

  let platformFee = 0;
  if (compPlat.enabled) {
    platformFee = safePositiveNumber(compPlat.value, 0);
    if (platformFee > 0) {
      lines.push({ key: 'platform_fee', label: compPlat.label || 'Platform Fee', amount: platformFee, type: 'fee' });
    }
  }

  let taxes = 0;
  const taxPercent = compTax.enabled ? safePositiveNumber(compTax.value, 0) : 0;
  if (compTax.enabled && taxPercent > 0) {
    taxes = Math.round(calculatedFare * (taxPercent / 100));
    if (taxes > 0) {
      lines.push({ key: 'taxes', label: `${compTax.label || 'Tax'} (${taxPercent}%)`, amount: taxes, type: 'tax', rate: taxPercent });
    }
  }

  // Evaluate promotional and coupon discounts
  const discounts = computeUniversalDiscounts({
    itemTotal: calculatedFare,
    rawDeliveryCharge: 0,
    coupon,
    promotions,
    activePromotions,
    allowStacking,
    serviceType: BILLING_SERVICES.RIDE_BOOKING,
    userId,
  });

  const explicitDisc = safePositiveNumber(discount);
  const totalDisc = Math.max(explicitDisc, discounts.totalDiscount);

  if (discounts.couponDiscount > 0) {
    lines.push({ key: 'coupon_discount', label: `Coupon Discount (${coupon?.code || 'OFFER'})`, amount: -discounts.couponDiscount, type: 'discount' });
  }

  if (discounts.offerDiscount > 0) {
    lines.push({ key: 'offer_discount', label: `Offer Discount (${discounts.appliedOffer?.name || 'PROMO'})`, amount: -discounts.offerDiscount, type: 'discount' });
  } else if (explicitDisc > 0 && discounts.couponDiscount === 0) {
    lines.push({ key: 'discount', label: 'Discount', amount: -explicitDisc, type: 'discount' });
  }

  const adj = safeNumber(adjustmentAmount, 0);
  if (adj !== 0) {
    lines.push({ key: 'adjustment', label: 'Fare Adjustment', amount: adj, type: 'adjustment' });
  }

  const chargesTotal = distanceCharge + waitingCharge + platformFee + taxes;
  const finalFare = Math.max(0, calculatedFare + platformFee + taxes - totalDisc + adj);

  return {
    service: BILLING_SERVICES.RIDE_BOOKING,
    configId: fullCfg.id || fullCfg.configId || `cfg_ride_booking_v${fullCfg.version || 1}`,
    configVersion: fullCfg.version || 1,
    currency: 'INR',
    lines,
    vehicleType: vType,
    baseFare,
    baseAmount: baseFare,
    baseDistanceKm: baseDistKm,
    actualDistanceKm: distKm,
    extraDistanceKm,
    perKmFare,
    distanceCharge,
    distanceCost: distanceCharge,
    durationMinutes: durationMins,
    perMinuteFare: perMinFare,
    durationCharge,
    freeWaitingMinutes,
    waitingSeconds: totalWaitSec,
    paidWaitingSeconds: paidWaitSec,
    billableWaitingMinutes,
    waitingChargePerMinute: waitingChargePerMin,
    waitingCharge,
    waitingCost: waitingCharge,
    platformFee,
    taxes,
    taxPercent,
    chargesTotal,
    subtotalBeforeMin,
    minimumFare,
    isMinimumFareApplied: calculatedFare === minimumFare && subtotalBeforeMin < minimumFare,
    discount: totalDisc,
    couponDiscount: discounts.couponDiscount,
    offerDiscount: discounts.offerDiscount,
    appliedCoupon: coupon,
    appliedOffer: discounts.appliedOffer,
    adjustmentAmount: adj,
    fareAdjustmentAmount: adj,
    calculatedFare,
    finalFare,
    totalFare: finalFare,
    totalAmount: finalFare,
    grandTotal: finalFare,
    amount: finalFare,
    configSnapshot: {
      service: BILLING_SERVICES.RIDE_BOOKING,
      vehicleType: vType,
      components: fullCfg.components || {},
      rules: vehicleRules,
      version: fullCfg.version || 1,
      capturedAt: new Date().toISOString(),
    },
  };
}

/**
 * F. Pickup & Drop Parcel Calculation
 */
function calculatePickupDropBill({
  vehicleType = 'BIKE',
  sizeId = 'SMALL',
  distanceKm = 1.0,
  discount = 0,
  coupon = null,
  promotions = [],
  activePromotions = null,
  allowStacking = false,
  userId = null,
  config = null,
} = {}) {
  const vType = (vehicleType || 'BIKE').toUpperCase();
  const sId = (sizeId || 'SMALL').toUpperCase();

  const fullCfg = config || getActiveBillingConfig(BILLING_SERVICES.PICKUP_DROP);
  const allRules = fullCfg?.rules || DEFAULT_BILLING_CONFIGS.PICKUP_DROP.rules;
  const vRules = allRules?.VEHICLES?.[vType] || DEFAULT_BILLING_CONFIGS.PICKUP_DROP.rules.VEHICLES[vType] || DEFAULT_BILLING_CONFIGS.PICKUP_DROP.rules.VEHICLES.BIKE;
  const sizeSurcharges = allRules?.SIZE_SURCHARGES || DEFAULT_BILLING_CONFIGS.PICKUP_DROP.rules.SIZE_SURCHARGES;

  const defComp = DEFAULT_BILLING_CONFIGS.PICKUP_DROP.components;
  const compPlat = getComponent(fullCfg, 'platformFee', 'platformFee', defComp.platformFee);
  const compTax = getComponent(fullCfg, 'tax', 'taxPercent', defComp.tax);

  const dist = Math.max(0.5, safePositiveNumber(distanceKm, 1.0));
  const baseDist = safePositiveNumber(vRules.baseDistanceKm, 1.5);
  const baseFare = safePositiveNumber(vRules.baseFare, 25);
  const perKm = safePositiveNumber(vRules.perKmRate, 10);
  const minFare = safePositiveNumber(vRules.minFare, baseFare);
  const sizeSurcharge = safePositiveNumber(sizeSurcharges[sId], 0);

  const extraKm = Math.max(0, safeRound(dist - baseDist, 2));
  const distanceFare = Math.round(extraKm * perKm);
  const rideSubtotal = Math.max(minFare, baseFare + distanceFare + sizeSurcharge);

  const lines = [
    { key: 'base_fare', label: `Base Fare (${vType} incl. ${baseDist} km)`, amount: baseFare, type: 'base' },
  ];

  if (distanceFare > 0) {
    lines.push({ key: 'distance_fare', label: `Distance Charge (+${extraKm} km)`, amount: distanceFare, type: 'distance' });
  }

  if (sizeSurcharge > 0) {
    lines.push({ key: 'size_surcharge', label: `Parcel Size Surcharge (${sId})`, amount: sizeSurcharge, type: 'size' });
  }

  let platformFee = 0;
  if (compPlat.enabled) {
    platformFee = safePositiveNumber(compPlat.value, 0);
    if (platformFee > 0) {
      lines.push({ key: 'platform_fee', label: compPlat.label || 'Platform Fee', amount: platformFee, type: 'fee' });
    }
  }

  let taxes = 0;
  const taxPercent = compTax.enabled ? safePositiveNumber(compTax.value, 0) : 0;
  if (compTax.enabled && taxPercent > 0) {
    taxes = Math.round(rideSubtotal * (taxPercent / 100));
    if (taxes > 0) {
      lines.push({ key: 'taxes', label: `${compTax.label || 'Tax'} (${taxPercent}%)`, amount: taxes, type: 'tax', rate: taxPercent });
    }
  }

  // Discounts
  const discounts = computeUniversalDiscounts({
    itemTotal: rideSubtotal,
    rawDeliveryCharge: 0,
    coupon,
    promotions,
    activePromotions,
    allowStacking,
    serviceType: BILLING_SERVICES.PICKUP_DROP,
    userId,
  });

  const explicitDisc = safePositiveNumber(discount);
  const totalDisc = Math.max(explicitDisc, discounts.totalDiscount);

  if (discounts.couponDiscount > 0) {
    lines.push({ key: 'coupon_discount', label: `Coupon Discount (${coupon?.code || 'OFFER'})`, amount: -discounts.couponDiscount, type: 'discount' });
  }

  if (discounts.offerDiscount > 0) {
    lines.push({ key: 'offer_discount', label: `Offer Discount (${discounts.appliedOffer?.name || 'PROMO'})`, amount: -discounts.offerDiscount, type: 'discount' });
  } else if (explicitDisc > 0 && discounts.couponDiscount === 0) {
    lines.push({ key: 'discount', label: 'Discount', amount: -explicitDisc, type: 'discount' });
  }

  const chargesTotal = distanceFare + sizeSurcharge + platformFee + taxes;
  const totalFare = Math.max(0, rideSubtotal + platformFee + taxes - totalDisc);

  return {
    service: BILLING_SERVICES.PICKUP_DROP,
    configId: fullCfg.id || fullCfg.configId || `cfg_pickup_drop_v${fullCfg.version || 1}`,
    configVersion: fullCfg.version || 1,
    currency: 'INR',
    lines,
    vehicleType: vType,
    sizeId: sId,
    distanceKm: dist,
    baseDistanceKm: baseDist,
    baseFare,
    baseAmount: baseFare,
    perKmRate: perKm,
    distanceFare,
    distanceCharge: distanceFare,
    sizeSurcharge,
    platformFee,
    taxes,
    taxPercent,
    chargesTotal,
    minimumFare: minFare,
    discount: totalDisc,
    couponDiscount: discounts.couponDiscount,
    offerDiscount: discounts.offerDiscount,
    appliedCoupon: coupon,
    appliedOffer: discounts.appliedOffer,
    subtotal: rideSubtotal + platformFee + taxes,
    totalFare,
    grandTotal: totalFare,
    totalAmount: totalFare,
    amount: totalFare,
    formattedFare: `₹${totalFare}`,
    configSnapshot: {
      service: BILLING_SERVICES.PICKUP_DROP,
      components: fullCfg.components || {},
      rules: allRules,
      version: fullCfg.version || 1,
      capturedAt: new Date().toISOString(),
    },
  };
}

/**
 * 5. Universal Order Billing Snapshot Creator
 * Stored immutably on orders, preventing historical recalculation
 */
function createOrderBillingSnapshot(service, calcResult = {}, activeConfig = null) {
  let normService = service;
  let result = calcResult;
  let cfgParam = activeConfig;

  if (typeof service === 'object' && service !== null) {
    result = service;
    normService = result.serviceType || result.service || BILLING_SERVICES.FOOD_ORDER;
    cfgParam = result.config || null;
  }

  normService = String(normService || BILLING_SERVICES.FOOD_ORDER).toUpperCase();
  const cfg = cfgParam || getActiveBillingConfig(normService);

  // If calculation result already generated structured lines, use them
  const lines = Array.isArray(result.lines) && result.lines.length > 0
    ? result.lines
    : [
        { key: 'item_total', label: 'Item Total', amount: safePositiveNumber(result.itemTotal || result.baseAmount || result.baseFare || 0) },
        ...(safePositiveNumber(result.deliveryCharge || result.deliveryFee) > 0 ? [{ key: 'delivery_fee', label: 'Delivery Charge', amount: safePositiveNumber(result.deliveryCharge || result.deliveryFee) }] : []),
        ...(safePositiveNumber(result.platformFee) > 0 ? [{ key: 'platform_fee', label: 'Platform Fee', amount: safePositiveNumber(result.platformFee) }] : []),
        ...(safePositiveNumber(result.packagingFee) > 0 ? [{ key: 'packaging_fee', label: 'Packaging Fee', amount: safePositiveNumber(result.packagingFee) }] : []),
        ...(safePositiveNumber(result.taxes || result.tax) > 0 ? [{ key: 'taxes', label: 'Taxes', amount: safePositiveNumber(result.taxes || result.tax) }] : []),
        ...(safePositiveNumber(result.discount) > 0 ? [{ key: 'discount', label: 'Discount', amount: -safePositiveNumber(result.discount) }] : []),
      ];

  const subtotal = safePositiveNumber(result.subtotal || result.itemTotal || result.baseAmount || 0);
  const grandTotal = safePositiveNumber(result.grandTotal || result.total || result.finalFare || result.totalFare || result.totalAmount || result.amount || 0);
  const discount = safePositiveNumber(result.discount || 0);
  const chargesTotal = safePositiveNumber(result.chargesTotal || Math.max(0, grandTotal - subtotal + discount));

  return {
    version: '1.0',
    service: normService,
    serviceType: normService,
    configId: cfg.id || cfg.configId || `cfg_${normService.toLowerCase()}_v${cfg.version || 1}`,
    configVersion: cfg.version || 1,
    currency: 'INR',
    lines,
    baseAmount: safePositiveNumber(result.baseAmount || result.itemTotal || result.baseFare || result.itemPrice),
    itemTotal: safePositiveNumber(result.itemTotal),
    deliveryCharge: safePositiveNumber(result.deliveryCharge || result.deliveryFee),
    deliveryFee: safePositiveNumber(result.deliveryCharge || result.deliveryFee),
    distanceCharge: safePositiveNumber(result.distanceCharge || result.distanceCost || result.distanceFare),
    waitingCharge: safePositiveNumber(result.waitingCharge || result.waitingCost),
    platformFee: safePositiveNumber(result.platformFee),
    packagingFee: safePositiveNumber(result.packagingFee),
    taxes: safePositiveNumber(result.taxes || result.tax),
    tax: safePositiveNumber(result.taxes || result.tax),
    taxPercent: safePositiveNumber(result.taxPercent),
    discount,
    chargesTotal,
    couponCode: result.couponCode || null,
    subtotal,
    grandTotal,
    total: grandTotal,
    totalAmount: grandTotal,
    createdAt: new Date().toISOString(),
    capturedAt: new Date().toISOString(),
    componentsSnapshot: cfg.components || {},
    rulesSnapshot: cfg.rules || {},
  };
}

/**
 * 6. Admin Billing Configuration Management & Versioning (DRAFT / ACTIVE / ARCHIVED)
 */

async function saveBillingConfigDraft({
  service,
  components = null,
  rules = null,
  adminUser = null,
  notes = '',
} = {}) {
  const db = getFirestoreDb();
  const normService = String(service || '').toUpperCase();
  if (!BILLING_SERVICES[normService]) throw new Error(`Invalid billing service: ${service}`);

  const now = new Date().toISOString();
  const adminId = adminUser?.uid || adminUser?.id || 'admin_ops';
  const adminName = adminUser?.displayName || adminUser?.name || 'Admin Operations';
  const adminRole = adminUser?.role || 'SUPER_ADMIN';

  let nextVersion = 1;
  if (db) {
    try {
      const { collection, query, where, orderBy, limit, getDocs } = require('firebase/firestore');
      const q = query(
        collection(db, 'billingConfigs'),
        where('service', '==', normService),
        orderBy('version', 'desc'),
        limit(1)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        nextVersion = (snap.docs[0].data().version || 1) + 1;
      }
    } catch (e) {
      console.warn('[billingService] Version check notice:', e?.message);
    }
  }

  const defServiceConfig = DEFAULT_BILLING_CONFIGS[normService] || DEFAULT_BILLING_CONFIGS.FOOD_ORDER;
  const finalComponents = components || defServiceConfig.components;
  const finalRules = rules || defServiceConfig.rules;

  const configId = `cfg_${normService.toLowerCase()}_v${nextVersion}`;
  const payload = {
    id: configId,
    configId,
    service: normService,
    serviceName: defServiceConfig.serviceName || normService,
    version: nextVersion,
    status: BILLING_CONFIG_STATUS.DRAFT,
    components: finalComponents,
    rules: finalRules,
    notes: (notes || '').trim(),
    createdAt: now,
    createdBy: adminId,
    createdByName: adminName,
    createdByRole: adminRole,
    updatedAt: now,
    updatedBy: adminId,
    updatedByName: adminName,
  };

  if (db) {
    const { doc, setDoc } = require('firebase/firestore');
    await setDoc(doc(db, 'billingConfigs', configId), payload);

    await recordBillingAuditEvent({
      configId,
      service: normService,
      version: nextVersion,
      action: 'CREATED',
      actorId: adminId,
      actorName: adminName,
      actorRole: adminRole,
      newValues: payload,
      notes: notes || `Created Draft v${nextVersion} for ${normService}`,
    });
  }

  return payload;
}

async function activateBillingConfig({
  configId,
  adminUser = null,
  notes = '',
} = {}) {
  if (!configId) throw new Error('Configuration ID is required to activate');
  const db = getFirestoreDb();
  const now = new Date().toISOString();
  const adminId = adminUser?.uid || adminUser?.id || 'admin_ops';
  const adminName = adminUser?.displayName || adminUser?.name || 'Super Admin';
  const adminRole = adminUser?.role || 'SUPER_ADMIN';

  if (!db) {
    return { success: true, configId, status: BILLING_CONFIG_STATUS.ACTIVE };
  }

  const { doc, getDoc, collection, query, where, getDocs, writeBatch, setDoc } = require('firebase/firestore');
  const targetDocRef = doc(db, 'billingConfigs', configId);
  const targetSnap = await getDoc(targetDocRef);
  if (!targetSnap.exists()) {
    throw new Error(`Billing configuration ${configId} not found in Firestore`);
  }

  const targetData = targetSnap.data();
  const service = targetData.service;
  const version = targetData.version || 1;

  const batch = writeBatch(db);

  // Archive all currently active configurations for this service
  const q = query(
    collection(db, 'billingConfigs'),
    where('service', '==', service),
    where('status', '==', BILLING_CONFIG_STATUS.ACTIVE)
  );
  const activeSnap = await getDocs(q);
  activeSnap.forEach((d) => {
    if (d.id !== configId) {
      batch.update(d.ref, {
        status: BILLING_CONFIG_STATUS.ARCHIVED,
        archivedAt: now,
        archivedBy: adminId,
        archivedByName: adminName,
        updatedAt: now,
      });
    }
  });

  // Activate target
  batch.update(targetDocRef, {
    status: BILLING_CONFIG_STATUS.ACTIVE,
    activatedAt: now,
    activatedBy: adminId,
    activatedByName: adminName,
    activatedByRole: adminRole,
    updatedAt: now,
  });

  await batch.commit();

  // Sync to taxiSettings if taxi service
  if (service === BILLING_SERVICES.RIDE_BOOKING && targetData.rules) {
    try {
      await setDoc(doc(db, 'taxiSettings', 'fare_rules'), {
        ...targetData.rules,
        updatedAt: now,
        updatedBy: adminId,
        updatedByName: adminName,
      }, { merge: true });
    } catch (e) {}
  }

  cachedActiveConfigs[service] = {
    ...targetData,
    status: BILLING_CONFIG_STATUS.ACTIVE,
    activatedAt: now,
    activatedBy: adminId,
  };

  await recordBillingAuditEvent({
    configId,
    service,
    version,
    action: 'ACTIVATED',
    actorId: adminId,
    actorName: adminName,
    actorRole: adminRole,
    oldStatus: targetData.status,
    newStatus: BILLING_CONFIG_STATUS.ACTIVE,
    notes: notes || `Activated v${version} for ${service}`,
  });

  return {
    success: true,
    configId,
    service,
    version,
    status: BILLING_CONFIG_STATUS.ACTIVE,
    activatedAt: now,
  };
}

async function archiveBillingConfig({
  configId,
  adminUser = null,
  notes = '',
} = {}) {
  if (!configId) throw new Error('Config ID is required');
  const db = getFirestoreDb();
  const now = new Date().toISOString();
  const adminId = adminUser?.uid || adminUser?.id || 'admin_ops';
  const adminName = adminUser?.displayName || adminUser?.name || 'Admin';
  const adminRole = adminUser?.role || 'SUPER_ADMIN';

  if (db) {
    const { doc, getDoc, updateDoc } = require('firebase/firestore');
    const snap = await getDoc(doc(db, 'billingConfigs', configId));
    if (snap.exists()) {
      const data = snap.data();
      await updateDoc(doc(db, 'billingConfigs', configId), {
        status: BILLING_CONFIG_STATUS.ARCHIVED,
        archivedAt: now,
        archivedBy: adminId,
        archivedByName: adminName,
        updatedAt: now,
      });

      await recordBillingAuditEvent({
        configId,
        service: data.service,
        version: data.version || 1,
        action: 'ARCHIVED',
        actorId: adminId,
        actorName: adminName,
        actorRole: adminRole,
        oldStatus: data.status,
        newStatus: BILLING_CONFIG_STATUS.ARCHIVED,
        notes: notes || `Archived configuration ${configId}`,
      });
    }
  }

  return { success: true, configId, status: BILLING_CONFIG_STATUS.ARCHIVED };
}

/**
 * 7. Immutable Billing Audit Logging
 */
async function recordBillingAuditEvent({
  configId,
  service,
  version = 1,
  action = 'EDITED',
  actorId = 'admin',
  actorName = 'Admin Operations',
  actorRole = 'SUPER_ADMIN',
  oldValues = null,
  newValues = null,
  oldStatus = null,
  newStatus = null,
  notes = '',
} = {}) {
  const db = getFirestoreDb();
  const logId = `bal_${Date.now()}_${Math.floor(1000 + Math.random() * 9000)}`;
  const now = new Date().toISOString();

  const auditEntry = {
    id: logId,
    logId,
    configId: configId || 'cfg_general',
    service: service || 'GENERAL',
    version: safeNumber(version, 1),
    action,
    actorId,
    actorName,
    actorRole,
    oldValues: oldValues || null,
    newValues: newValues || null,
    oldStatus: oldStatus || null,
    newStatus: newStatus || null,
    notes: (notes || '').trim(),
    timestamp: now,
    createdAt: now,
  };

  if (db) {
    try {
      const { doc, setDoc } = require('firebase/firestore');
      await setDoc(doc(db, 'billingAuditLogs', logId), auditEntry);
    } catch (e) {
      console.warn('[billingService] recordBillingAuditEvent write error:', e?.message);
    }
  }

  return auditEntry;
}

function listenToBillingHistory(service, callback) {
  const db = getFirestoreDb();
  if (!db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  try {
    const { collection, query, where, orderBy, onSnapshot } = require('firebase/firestore');
    const q = service && service !== 'ALL'
      ? query(collection(db, 'billingConfigs'), where('service', '==', service.toUpperCase()), orderBy('version', 'desc'))
      : query(collection(db, 'billingConfigs'), orderBy('version', 'desc'));

    return onSnapshot(q, (snapshot) => {
      const history = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      if (typeof callback === 'function') callback(history);
    }, (err) => {
      console.warn('[billingService] History listener notice:', err?.message);
      if (typeof callback === 'function') callback([]);
    });
  } catch (e) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
}

function listenToBillingAuditLogs(service, callback) {
  const db = getFirestoreDb();
  if (!db) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }

  try {
    const { collection, query, where, orderBy, limit, onSnapshot } = require('firebase/firestore');
    const q = service && service !== 'ALL'
      ? query(collection(db, 'billingAuditLogs'), where('service', '==', service.toUpperCase()), orderBy('timestamp', 'desc'), limit(100))
      : query(collection(db, 'billingAuditLogs'), orderBy('timestamp', 'desc'), limit(100));

    return onSnapshot(q, (snapshot) => {
      const logs = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      if (typeof callback === 'function') callback(logs);
    }, (err) => {
      console.warn('[billingService] Audit logs listener notice:', err?.message);
      if (typeof callback === 'function') callback([]);
    });
  } catch (e) {
    if (typeof callback === 'function') callback([]);
    return () => {};
  }
}

async function seedInitialBillingConfigs(adminUser = null) {
  const db = getFirestoreDb();
  if (!db) return false;
  const now = new Date().toISOString();
  const adminId = adminUser?.uid || 'system_init';
  const adminName = adminUser?.displayName || 'System Initializer';

  try {
    const { doc, getDoc, setDoc } = require('firebase/firestore');
    for (const [srvKey, configData] of Object.entries(DEFAULT_BILLING_CONFIGS)) {
      const configId = `cfg_${srvKey.toLowerCase()}_v1`;
      const snap = await getDoc(doc(db, 'billingConfigs', configId));
      if (!snap.exists()) {
        await setDoc(doc(db, 'billingConfigs', configId), {
          id: configId,
          configId,
          ...configData,
          createdAt: now,
          createdBy: adminId,
          createdByName: adminName,
          activatedAt: now,
          activatedBy: adminId,
          activatedByName: adminName,
          updatedAt: now,
        });
      }
    }
    return true;
  } catch (e) {
    console.warn('[billingService] seedInitialBillingConfigs notice:', e?.message);
    return false;
  }
}

module.exports = {
  BILLING_CONFIG_STATUS,
  BILLING_SERVICES,
  DEFAULT_BILLING_CONFIGS,
  safeNumber,
  safePositiveNumber,
  safeRound,
  getComponent,
  getActiveBillingConfig,
  listenToActiveBillingConfigs,
  computeUniversalDiscounts,
  calculateFoodBill,
  calculateShopBill,
  calculateMeatBill,
  calculateGroceryBill,
  calculateTaxiBill,
  calculatePickupDropBill,
  calculateParcelBill: calculatePickupDropBill,
  createOrderBillingSnapshot,
  saveBillingConfigDraft,
  activateBillingConfig,
  archiveBillingConfig,
  recordBillingAuditEvent,
  listenToBillingHistory,
  listenToBillingAuditLogs,
  seedInitialBillingConfigs,
};
