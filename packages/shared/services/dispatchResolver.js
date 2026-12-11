/**
 * NammaMayur — Central Dispatch, Capability & Driver Assignment Resolver
 * 
 * Single source of truth for:
 * 1. Service-aware labels, icons, headers, and action buttons across all 5 services
 * 2. Capability-based driver compatibility resolution (Taxi AUTO/CAR/BIKE, Food, Grocery, Shopper)
 * 3. Canonical assignedDriver schema generation with backward compatibility
 * 4. Missing vehicle number validation and warnings
 * 5. Driver assignment popup payloads
 * 6. Large grocery load detection and vehicle recommendation
 * 7. Exact timestamp formatting and items summarization
 */

const SERVICE_TYPE = {
  FOOD_ORDER: 'FOOD_ORDER',
  SHOP_ORDER: 'SHOP_ORDER',
  GROCERY_ORDER: 'GROCERY_ORDER',
  GROCERY_REQUEST: 'GROCERY_REQUEST',
  RIDE_BOOKING: 'RIDE_BOOKING',
  MEAT_AND_EGGS: 'MEAT_AND_EGGS',
  PICKUP_DROP: 'PICKUP_DROP',
};

const VEHICLE_TYPE = {
  BIKE: 'BIKE',
  AUTO: 'AUTO',
  CAR: 'CAR',
};

const DRIVER_CAPABILITY = {
  DELIVERY: 'DELIVERY',
  TAXI: 'TAXI',
  BOTH: 'BOTH',
};

/**
 * 1. Format exact timestamp (e.g., "22 Aug 2026 • 09:28:14 PM")
 */
function formatOrderTimestamp(isoOrTimestamp) {
  if (!isoOrTimestamp) {
    const now = new Date();
    return now.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).replace(',', ' •');
  }

  try {
    const date = typeof isoOrTimestamp === 'number'
      ? new Date(isoOrTimestamp)
      : isoOrTimestamp?.toDate ? isoOrTimestamp.toDate() : new Date(isoOrTimestamp);

    if (isNaN(date.getTime())) return 'Recently';

    return date.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    }).replace(',', ' •');
  } catch (e) {
    return 'Recently';
  }
}

/**
 * 2. Format short time (e.g., "09:28 PM")
 */
function formatOrderShortTime(isoOrTimestamp) {
  if (!isoOrTimestamp) return 'Just now';
  try {
    const date = typeof isoOrTimestamp === 'number'
      ? new Date(isoOrTimestamp)
      : isoOrTimestamp?.toDate ? isoOrTimestamp.toDate() : new Date(isoOrTimestamp);
    if (isNaN(date.getTime())) return 'Just now';
    return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  } catch (e) {
    return 'Just now';
  }
}

/**
 * 3. Resolve Canonical Service Type from any order or ride record
 */
function resolveOrderServiceType(record) {
  if (!record) return SERVICE_TYPE.FOOD_ORDER;

  const raw = (record.serviceType || record.type || record.category || '').toUpperCase();
  if (raw === 'RIDE_BOOKING' || raw === 'TAXI' || raw === 'TAXI_RIDE' || raw === 'CAB' || raw === 'AUTO_RIDE') {
    return SERVICE_TYPE.RIDE_BOOKING;
  }
  if (raw === 'GROCERY_REQUEST' || raw === 'PERSONAL_SHOPPER' || raw === 'CUSTOM_SHOPPING') {
    return SERVICE_TYPE.GROCERY_REQUEST;
  }
  if (raw === 'GROCERY_ORDER' || raw === 'GROCERY') {
    return SERVICE_TYPE.GROCERY_ORDER;
  }
  if (raw === 'SHOP_ORDER' || raw === 'SHOP' || raw === 'STORE_ORDER') {
    return SERVICE_TYPE.SHOP_ORDER;
  }
  if (raw === 'MEAT_AND_EGGS' || raw === 'MEAT_EGGS' || raw === 'MEAT') {
    return SERVICE_TYPE.MEAT_AND_EGGS;
  }
  if (raw === 'PICKUP_DROP' || raw === 'PARCEL_DELIVERY' || raw === 'PARCEL') {
    return SERVICE_TYPE.PICKUP_DROP;
  }
  if (raw === 'FOOD_ORDER' || raw === 'FOOD' || raw === 'RESTAURANT') {
    return SERVICE_TYPE.FOOD_ORDER;
  }

  // Heuristics based on fields
  if (record.isParcel || record.pickupContactPhone || record.receiverPhone) {
    return SERVICE_TYPE.PICKUP_DROP;
  }
  if (record.merchantBusinessType === 'MEAT_AND_EGGS' || record.businessType === 'MEAT_AND_EGGS') {
    return SERVICE_TYPE.MEAT_AND_EGGS;
  }
  if (record.pickupAddress && record.dropAddress && !record.restaurantName && !record.items && !record.itemsList) {
    return SERVICE_TYPE.RIDE_BOOKING;
  }
  if (record.itemsList && Array.isArray(record.itemsList) && !record.restaurantName) {
    return SERVICE_TYPE.GROCERY_REQUEST;
  }
  if (record.shopId || record.storeName) {
    return SERVICE_TYPE.SHOP_ORDER;
  }
  if (record.groceryStoreId) {
    return SERVICE_TYPE.GROCERY_ORDER;
  }

  return SERVICE_TYPE.FOOD_ORDER;
}

/**
 * Helper to parse a single string item representation (e.g., "Dummy x1", "Dummy × 2", "Chicken 65 (250 gm) x1", "Dummy")
 */
function parseStringItemEntry(str) {
  if (!str || typeof str !== 'string') return null;
  const trimmed = str.trim().replace(/^[•\-\*\s]+/, '').trim();
  if (!trimmed) return null;

  // Match trailing multiplier: e.g. "Dummy x2", "Dummy X 2", "Dummy ×2", "Dummy * 2", "Dummy (x2)", "Dummy (qty: 2)"
  const trailingMatch = trimmed.match(/^(.*?)(?:\s*[\(]?\s*(?:[xX×\*]|qty:?|quantity:?)\s*(\d+)\s*[\)]?)$/i);
  if (trailingMatch && trailingMatch[1].trim()) {
    const name = trailingMatch[1].trim();
    const qty = parseInt(trailingMatch[2], 10) || 1;
    return {
      name,
      quantity: qty,
      unit: '',
      price: 0,
      displayText: `• ${name} ×${qty}`,
    };
  }

  // Match leading multiplier: e.g. "2x Dummy", "2 x Dummy", "2 * Dummy"
  const leadingMatch = trimmed.match(/^(\d+)\s*[xX×\*]\s*(.*)$/i);
  if (leadingMatch && leadingMatch[2].trim()) {
    const qty = parseInt(leadingMatch[1], 10) || 1;
    const name = leadingMatch[2].trim();
    return {
      name,
      quantity: qty,
      unit: '',
      price: 0,
      displayText: `• ${name} ×${qty}`,
    };
  }

  // Standalone item name without multiplier
  return {
    name: trimmed,
    quantity: 1,
    unit: '',
    price: 0,
    displayText: `• ${trimmed} ×1`,
  };
}

/**
 * 4. Detect Large Grocery Load & Vehicle Recommendations
 */
function detectLargeGroceryLoad(order) {
  if (!order) return { isLargeLoad: false, itemCount: 0, reason: null, recommendedVehicle: 'BIKE' };

  const serviceType = resolveOrderServiceType(order);
  const isGrocery = serviceType === SERVICE_TYPE.GROCERY_ORDER || serviceType === SERVICE_TYPE.GROCERY_REQUEST;
  if (!isGrocery) return { isLargeLoad: false, itemCount: 0, reason: null, recommendedVehicle: 'BIKE' };

  const summary = resolveOrderItemsSummary(order);
  const items = summary.items;
  const itemCount = summary.totalCount;

  let totalWeightKg = 0;
  let hasHeavyItems = false;

  for (const item of items) {
    const text = typeof item === 'string' ? item : (item.name || item.text || item.title || '');
    const lower = text.toLowerCase();

    // Check for explicit weights (e.g. 10kg, 25kg, 5L, 20L)
    const weightMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:kg|kilo|litre|liter|l\b)/i);
    if (weightMatch) {
      const wt = parseFloat(weightMatch[1]) || 0;
      totalWeightKg += wt;
      if (wt >= 10) hasHeavyItems = true;
    }

    if (lower.includes('sack') || lower.includes('10kg') || lower.includes('25kg') || lower.includes('cylinder') || lower.includes('water can') || lower.includes('20l')) {
      hasHeavyItems = true;
    }
  }

  const isLarge = itemCount >= 8 || totalWeightKg >= 10 || hasHeavyItems;

  if (isLarge) {
    return {
      isLargeLoad: true,
      itemCount,
      estimatedWeightKg: totalWeightKg > 0 ? totalWeightKg : null,
      recommendedVehicle: totalWeightKg >= 25 || itemCount >= 15 ? 'CAR' : 'AUTO',
      recommendedVehicleDisplay: totalWeightKg >= 25 || itemCount >= 15 ? '🚗 CAR' : '🛺 AUTO / 🚗 CAR',
      reason: totalWeightKg > 0
        ? `Heavy grocery load (~${totalWeightKg}kg • ${itemCount} items)`
        : `Large grocery order (${itemCount} items)`,
    };
  }

  return {
    isLargeLoad: false,
    itemCount,
    estimatedWeightKg: totalWeightKg > 0 ? totalWeightKg : null,
    recommendedVehicle: 'BIKE',
    recommendedVehicleDisplay: '🛵 BIKE',
    reason: null,
  };
}

/**
 * 5. Parse & Summarize Order Items (Canonical Safe Parser)
 */
function resolveOrderItemsSummary(order) {
  if (!order || typeof order !== 'object') return { items: [], totalCount: 0, displaySummary: '' };

  let rawList = null;

  // 1. Check if raw JSON string in items, orderedItems, or cart
  const tryParseJson = (val) => {
    if (typeof val === 'string' && (val.trim().startsWith('[') || val.trim().startsWith('{'))) {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        if (parsed && typeof parsed === 'object') return Object.values(parsed);
      } catch (e) {}
    }
    return null;
  };

  const jsonItems = tryParseJson(order.items) || tryParseJson(order.orderedItems) || tryParseJson(order.itemsList);
  if (jsonItems && jsonItems.length > 0) {
    rawList = jsonItems;
  } else if (Array.isArray(order.orderedItems) && order.orderedItems.length > 0) {
    rawList = order.orderedItems;
  } else if (Array.isArray(order.orderItems) && order.orderItems.length > 0) {
    rawList = order.orderItems;
  } else if (Array.isArray(order.order_items) && order.order_items.length > 0) {
    rawList = order.order_items;
  } else if (Array.isArray(order.cartItems) && order.cartItems.length > 0) {
    rawList = order.cartItems;
  } else if (Array.isArray(order.cart?.items) && order.cart.items.length > 0) {
    rawList = order.cart.items;
  } else if (Array.isArray(order.cart) && order.cart.length > 0) {
    rawList = order.cart;
  } else if (Array.isArray(order.products) && order.products.length > 0) {
    rawList = order.products;
  } else if (Array.isArray(order.productsList) && order.productsList.length > 0) {
    rawList = order.productsList;
  } else if (Array.isArray(order.itemsList) && order.itemsList.length > 0) {
    rawList = order.itemsList;
  } else if (Array.isArray(order.items_list) && order.items_list.length > 0) {
    rawList = order.items_list;
  } else if (Array.isArray(order.rawItems) && order.rawItems.length > 0) {
    rawList = order.rawItems;
  } else if (Array.isArray(order.lineItems) && order.lineItems.length > 0) {
    rawList = order.lineItems;
  } else if (Array.isArray(order.line_items) && order.line_items.length > 0) {
    rawList = order.line_items;
  } else if (Array.isArray(order.quote?.itemsBreakdown) && order.quote.itemsBreakdown.length > 0) {
    rawList = order.quote.itemsBreakdown;
  } else if (Array.isArray(order.quote?.items) && order.quote.items.length > 0) {
    rawList = order.quote.items;
  } else if (Array.isArray(order.shoppingList) && order.shoppingList.length > 0) {
    rawList = order.shoppingList;
  } else if (Array.isArray(order.items) && order.items.length > 0) {
    rawList = order.items;
  } else if (order.items && typeof order.items === 'object' && !Array.isArray(order.items)) {
    // Keyed dictionary of items: { item1: { ... }, item2: { ... } } or { "0": { ... } }
    rawList = Object.values(order.items);
  } else if (typeof order.items === 'string' && order.items.trim().length > 0) {
    // Comma or newline separated string (e.g., "Dummy x1, Paneer 65 x2" or "9W Energy Saver Cool Day LED Bulb (Pack of 2) x1")
    rawList = order.items.includes('\n')
      ? order.items.split('\n').map(s => s.trim()).filter(Boolean)
      : order.items.split(/,\s*(?=[A-Za-z0-9])/).map(s => s.trim()).filter(Boolean);
    if (!rawList || rawList.length === 0) {
      rawList = [order.items.trim()];
    }
  } else if (typeof order.itemDetails === 'string' && order.itemDetails.trim().length > 0) {
    rawList = order.itemDetails.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
  } else if (typeof order.rawListText === 'string' && order.rawListText.trim().length > 0) {
    rawList = order.rawListText.split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
  }

  if (!rawList || !Array.isArray(rawList)) {
    rawList = [];
  }

  const parsed = [];

  for (const item of rawList) {
    if (typeof item === 'string') {
      const parsedItem = parseStringItemEntry(item);
      if (parsedItem) {
        parsed.push(parsedItem);
      }
    } else if (typeof item === 'object' && item !== null) {
      const name = item.name || item.itemName || item.title || item.productName ||
                   item.dishName || item.productTitle || item.item_name ||
                   item.product_name || item.label || item.description ||
                   item.product?.name || item.product?.title || 'Item';
      const qty = Number(item.quantity || item.qty || item.count || 1) || 1;
      const unit = item.unit || item.portion || '';
      const price = Number(item.price || item.unitPrice || item.finalPrice || item.itemPrice || 0) || 0;
      const cut = item.selectedCut || item.cutType || null;
      const skin = item.selectedSkin || item.skinType || null;
      const customStr = [cut, skin].filter(Boolean).join(', ');
      const text = `• ${name}${customStr ? ` [${customStr}]` : ''}${unit ? ` (${unit})` : ''} ×${qty}`;
      parsed.push({
        id: item.id || item.productId || item.item_id || null,
        name,
        quantity: qty,
        unit,
        price,
        selectedCut: cut,
        selectedSkin: skin,
        cutType: cut,
        skinType: skin,
        foodType: item.foodType || (item.isVeg ? 'VEG' : 'NON_VEG'),
        displayText: text,
      });
    }
  }

  // Fallbacks for special services when items array is empty
  if (parsed.length === 0 && (order.isParcel || order.serviceType === SERVICE_TYPE.PICKUP_DROP || (typeof order.orderId === 'string' && order.orderId.startsWith('#PARCEL')))) {
    const parcelName = order.parcelCategory || 'Box / Custom Package';
    const parcelDetail = order.parcelDescription ? ` (${order.parcelDescription})` : '';
    parsed.push({
      id: 'parcel_pkg',
      name: `${parcelName}${parcelDetail}`,
      quantity: 1,
      unit: order.parcelSize || 'Package',
      price: Number(order.fare || order.totalAmount || 0),
      displayText: `• ${parcelName}${parcelDetail} ×1`,
    });
  }

  if (parsed.length === 0 && (order.serviceType === SERVICE_TYPE.RIDE_BOOKING || (typeof order.orderId === 'string' && order.orderId.startsWith('#TAXI')))) {
    const routeText = `${order.pickupAddress || 'Pickup'} ➔ ${order.dropAddress || 'Drop'}`;
    parsed.push({
      id: 'taxi_trip',
      name: `Taxi Trip (${order.vehicleType || 'Ride'})`,
      quantity: 1,
      unit: order.distanceKm || '',
      price: Number(order.estimatedFare || order.fare || order.totalAmount || 0),
      displayText: `• Taxi Trip (${order.vehicleType || 'Ride'}): ${routeText}`,
    });
  }

  const totalCount = parsed.length;
  const displaySummary = parsed.map(i => i.displayText).join('\n');

  return {
    items: parsed,
    totalCount,
    displaySummary,
  };
}

/**
 * 5.1 Single-Line Order Items Summary Text
 * Returns formatted product names and quantities for order cards and tables,
 * avoiding generic "Items" whenever real product details exist.
 */
function resolveOrderItemsText(order) {
  if (!order || typeof order !== 'object') return 'Order Details';

  const summary = resolveOrderItemsSummary(order);
  if (summary && Array.isArray(summary.items) && summary.items.length > 0) {
    return summary.items.map(i => `${i.name} (x${i.quantity})`).join(', ');
  }

  if (typeof order.items === 'string' && order.items.trim().length > 0) {
    return order.items.trim();
  }
  if (Array.isArray(order.items) && order.items.length > 0) {
    return order.items.map(i => typeof i === 'string' ? i : `${i.name || 'Item'} (x${i.quantity || 1})`).join(', ');
  }
  if (Array.isArray(order.itemsList) && order.itemsList.length > 0) {
    return order.itemsList.map(i => `${i.name} (${i.qty || 1})`).join(', ');
  }
  if (order.rawListText && typeof order.rawListText === 'string') {
    return order.rawListText.trim();
  }
  if (order.parcelDescription || order.parcelCategory) {
    return `${order.parcelCategory || 'Parcel'}${order.parcelDescription ? ` (${order.parcelDescription})` : ''}`;
  }

  return 'Ordered Items';
}

/**
 * 5.2 Universal Order Total Amount Resolver
 * Resolves authoritative total payable order amount with full backward compatibility
 * for all schema variants (amount, totalAmount, confirmedPrice, grandTotal, etc.)
 * while respecting legitimate zero values (e.g. 100% discount free orders).
 */
function resolveOrderTotalAmount(order) {
  if (!order || typeof order !== 'object') return 0;

  // 1. Confirmed price takes highest precedence for grocery quotes & negotiated orders
  if (typeof order.confirmedPrice === 'number' && Number.isFinite(order.confirmedPrice) && order.confirmedPrice > 0) {
    return order.confirmedPrice;
  }

  // 2. Check for legitimate free order with 100% discount
  const billing = order.billingSnapshot || order.billing || order.billingResult;
  const isExplicitFreeOrder = (
    (billing && billing.grandTotal === 0 && (billing.discount > 0 || billing.isFreeOrder)) ||
    (order.isFreeOrder === true) ||
    (Number(order.discount) > 0 && Number(order.discount) >= Number(order.itemTotal) && Number(order.itemTotal) > 0)
  );
  if (isExplicitFreeOrder) {
    return 0;
  }

  // 3. Check numeric candidate fields in order of specificity
  const candidates = [
    order.confirmedPrice,
    order.totalAmount,
    order.amount,
    order.total,
    order.grandTotal,
    order.finalAmount,
    order.finalFare,
    order.estimatedFare,
    order.fare,
    billing?.grandTotal,
    billing?.total,
    order.quote?.total,
    order.quotePrice,
  ];

  for (const val of candidates) {
    if (val !== undefined && val !== null && val !== '') {
      const num = Number(val);
      if (Number.isFinite(num) && num > 0) {
        return num;
      }
    }
  }

  // 4. If all candidates are 0 or empty, check if any candidate was explicitly 0
  for (const val of candidates) {
    if (val !== undefined && val !== null && val !== '') {
      const num = Number(val);
      if (Number.isFinite(num) && num === 0) {
        return 0;
      }
    }
  }

  return 0;
}

/**
 * 6. Service-Aware Labels, Icons, Headers, and Buttons
 */
function getServiceAwareMeta(recordOrServiceType) {
  const service = typeof recordOrServiceType === 'string'
    ? recordOrServiceType.toUpperCase()
    : resolveOrderServiceType(recordOrServiceType);

  switch (service) {
    case SERVICE_TYPE.RIDE_BOOKING:
    case 'TAXI':
      return {
        serviceType: SERVICE_TYPE.RIDE_BOOKING,
        isRide: true,
        icon: '🚕',
        serviceBadge: '🚕 TAXI RIDE',
        serviceName: 'Taxi & Rides',
        adminHeader: '🚕 NEW TAXI RIDE REQUEST',
        riderHeader: '🚕 NEW TAXI RIDE ASSIGNMENT',
        adminModalTitle: '🚕 Assign Taxi Driver',
        driverPopupTitle: '🚕 New Taxi Ride',
        adminAcceptButtonLabel: 'Assign Driver',
        adminRejectButtonLabel: 'Reject Ride',
        acceptButtonLabel: 'Accept Ride',
        rejectButtonLabel: 'Reject Ride',
        customerCardLabel: '🚕 Your Driver',
        customerCardStatus: '🟢 Driver Assigned',
        pickupLabel: 'Passenger Pickup',
        dropLabel: 'Destination Drop',
        navigatePickupButtonLabel: '📍 Navigate to Pickup',
        navigateDropButtonLabel: '📍 Navigate to Destination',
        callButtonLabel: '📞 Call Passenger',
        trackButtonLabel: '🗺️ Track Live',
        accentColor: '#2563EB',
        badgeBg: '#DBEAFE',
        badgeText: '#1E40AF',
      };

    case SERVICE_TYPE.GROCERY_REQUEST:
    case 'PERSONAL_SHOPPER':
      return {
        serviceType: SERVICE_TYPE.GROCERY_REQUEST,
        isRide: false,
        icon: '🧺',
        serviceBadge: '🧺 PERSONAL SHOPPER',
        serviceName: 'Personal Shopper',
        adminHeader: '🧺 NEW PERSONAL SHOPPER REQUEST',
        riderHeader: '🚚 NEW DELIVERY ASSIGNMENT',
        adminModalTitle: '🧺 Assign Delivery Partner',
        driverPopupTitle: '🧺 New Personal Shopper Delivery',
        adminAcceptButtonLabel: 'Calculate & Fulfil',
        adminRejectButtonLabel: 'Reject',
        acceptButtonLabel: 'Accept Delivery',
        rejectButtonLabel: 'Reject',
        customerCardLabel: '🛵 Assigned Delivery Partner',
        customerCardStatus: '🟢 Assigned',
        pickupLabel: 'Store / Local Market',
        dropLabel: 'Delivery Address',
        navigatePickupButtonLabel: '📍 Navigate to Store',
        navigateDropButtonLabel: '📍 Navigate to Customer',
        callButtonLabel: '📞 Call Customer',
        trackButtonLabel: '🗺️ Track Live',
        accentColor: '#8B5CF6',
        badgeBg: '#EDE9FE',
        badgeText: '#6D28D9',
      };

    case SERVICE_TYPE.GROCERY_ORDER:
    case 'GROCERY':
      return {
        serviceType: SERVICE_TYPE.GROCERY_ORDER,
        isRide: false,
        icon: '🛒',
        serviceBadge: '🛒 GROCERY',
        serviceName: 'Grocery',
        adminHeader: '🛒 NEW GROCERY ORDER',
        riderHeader: '🚚 NEW DELIVERY ASSIGNMENT',
        adminModalTitle: '🛒 Assign Delivery Partner',
        driverPopupTitle: '🛒 New Grocery Delivery',
        adminAcceptButtonLabel: 'Calculate & Fulfil',
        adminRejectButtonLabel: 'Reject',
        acceptButtonLabel: 'Accept Delivery',
        rejectButtonLabel: 'Reject',
        customerCardLabel: '🛵 Assigned Delivery Partner',
        customerCardStatus: '🟢 Assigned',
        pickupLabel: 'Grocery Store',
        dropLabel: 'Delivery Address',
        navigatePickupButtonLabel: '📍 Navigate to Store',
        navigateDropButtonLabel: '📍 Navigate to Customer',
        callButtonLabel: '📞 Call Customer',
        trackButtonLabel: '🗺️ Track Live',
        accentColor: '#10B981',
        badgeBg: '#D1FAE5',
        badgeText: '#065F46',
      };

    case SERVICE_TYPE.SHOP_ORDER:
    case 'SHOP':
      return {
        serviceType: SERVICE_TYPE.SHOP_ORDER,
        isRide: false,
        icon: '🏪',
        serviceBadge: '🏪 LOCAL SHOP',
        serviceName: 'Local Shops',
        adminHeader: '🏪 NEW LOCAL SHOP ORDER',
        riderHeader: '🚚 NEW DELIVERY ASSIGNMENT',
        adminModalTitle: '🏪 Assign Delivery Partner',
        driverPopupTitle: '🏪 New Shop Delivery',
        adminAcceptButtonLabel: 'Accept Order',
        adminRejectButtonLabel: 'Reject',
        acceptButtonLabel: 'Accept Delivery',
        rejectButtonLabel: 'Reject',
        customerCardLabel: '🛵 Assigned Delivery Partner',
        customerCardStatus: '🟢 Assigned',
        pickupLabel: 'Storefront',
        dropLabel: 'Delivery Address',
        navigatePickupButtonLabel: '📍 Navigate to Store',
        navigateDropButtonLabel: '📍 Navigate to Customer',
        callButtonLabel: '📞 Call Customer',
        trackButtonLabel: '🗺️ Track Live',
        accentColor: '#F59E0B',
        badgeBg: '#FEF3C7',
        badgeText: '#92400E',
      };

    case SERVICE_TYPE.MEAT_AND_EGGS:
    case 'MEAT_AND_EGGS':
    case 'MEAT_EGGS':
    case 'MEAT':
      return {
        serviceType: SERVICE_TYPE.MEAT_AND_EGGS,
        isRide: false,
        icon: '🥩',
        serviceBadge: '🥩 CHICKEN & MUTTON',
        serviceName: 'Chicken & Mutton',
        adminHeader: '🥩 NEW CHICKEN & MUTTON ORDER',
        riderHeader: '🥩 NEW CHICKEN & MUTTON DELIVERY ASSIGNMENT',
        adminModalTitle: '🥩 Assign Delivery Partner',
        driverPopupTitle: '🥩 New Chicken & Mutton Delivery',
        adminAcceptButtonLabel: 'Accept Order',
        adminRejectButtonLabel: 'Reject',
        acceptButtonLabel: 'Accept Delivery',
        rejectButtonLabel: 'Reject',
        customerCardLabel: '🛵 Assigned Delivery Partner',
        customerCardStatus: '🟢 Assigned',
        pickupLabel: 'Chicken & Mutton Store',
        dropLabel: 'Delivery Address',
        navigatePickupButtonLabel: '📍 Navigate to Vendor',
        navigateDropButtonLabel: '📍 Navigate to Customer',
        callButtonLabel: '📞 Call Customer',
        trackButtonLabel: '🗺️ Track Live',
        accentColor: '#EF4444',
        badgeBg: '#FEE2E2',
        badgeText: '#991B1B',
      };

    case SERVICE_TYPE.PICKUP_DROP:
    case 'PICKUP_DROP':
    case 'PARCEL_DELIVERY':
    case 'PARCEL':
      return {
        serviceType: SERVICE_TYPE.PICKUP_DROP,
        isRide: false,
        icon: '📦',
        serviceBadge: '📦 PICKUP & DROP',
        serviceName: 'Pickup & Drop',
        adminHeader: '📦 NEW PARCEL PICKUP & DROP',
        riderHeader: '🚚 NEW PARCEL ASSIGNMENT',
        adminModalTitle: '📦 Assign Delivery Partner',
        driverPopupTitle: '📦 New Parcel Pickup & Delivery',
        adminAcceptButtonLabel: 'Accept Request',
        adminRejectButtonLabel: 'Reject',
        acceptButtonLabel: 'Accept Parcel Delivery',
        rejectButtonLabel: 'Reject',
        customerCardLabel: '🛵 Assigned Delivery Partner',
        customerCardStatus: '🟢 Assigned',
        pickupLabel: 'Sender Pickup Point',
        dropLabel: 'Recipient Drop Point',
        navigatePickupButtonLabel: '📍 Navigate to Pickup',
        navigateDropButtonLabel: '📍 Navigate to Drop',
        callButtonLabel: '📞 Call Sender / Recipient',
        trackButtonLabel: '🗺️ Track Live',
        accentColor: '#0284C7',
        badgeBg: '#E0F2FE',
        badgeText: '#075985',
      };

    case SERVICE_TYPE.FOOD_ORDER:
    default:
      return {
        serviceType: SERVICE_TYPE.FOOD_ORDER,
        isRide: false,
        icon: '🍔',
        serviceBadge: '🍔 FOOD DELIVERY',
        serviceName: 'Food Delivery',
        adminHeader: '🍔 NEW FOOD ORDER',
        riderHeader: '🚚 NEW DELIVERY ASSIGNMENT',
        adminModalTitle: '🍔 Assign Delivery Partner',
        driverPopupTitle: '🍔 New Food Delivery',
        adminAcceptButtonLabel: 'Accept Order',
        adminRejectButtonLabel: 'Reject',
        acceptButtonLabel: 'Accept Delivery',
        rejectButtonLabel: 'Reject',
        customerCardLabel: '🛵 Assigned Delivery Partner',
        customerCardStatus: '🟢 Assigned',
        pickupLabel: 'Restaurant',
        dropLabel: 'Delivery Address',
        navigatePickupButtonLabel: '📍 Navigate to Restaurant',
        navigateDropButtonLabel: '📍 Navigate to Customer',
        callButtonLabel: '📞 Call Customer',
        trackButtonLabel: '🗺️ Track Live',
        accentColor: '#FF6B35',
        badgeBg: '#FFEDD5',
        badgeText: '#9A3412',
      };
  }
}

/**
 * 7. Vehicle Details Formatter with Missing Number Detection
 */
function formatDriverVehicleInfo(driver) {
  if (!driver) {
    return {
      vehicleType: 'BIKE',
      vehicleIcon: '🛵',
      vehicleNumber: '⚠️ VEHICLE NUMBER NOT REGISTERED',
      isRegistered: false,
      displayText: '🛵 BIKE · ⚠️ VEHICLE NUMBER NOT REGISTERED',
    };
  }

  const vType = (driver.vehicleType || 'BIKE').toUpperCase();
  const vIcon = vType === 'CAR' ? '🚗' : vType === 'AUTO' ? '🛺' : '🛵';
  const vNum = (driver.vehicleNumber || '').trim();
  const isRegistered = vNum.length >= 4 && !vNum.toLowerCase().includes('unavailable') && !vNum.toLowerCase().includes('not registered');

  const finalNumber = isRegistered ? vNum : '⚠️ VEHICLE NUMBER NOT REGISTERED';

  return {
    vehicleType: vType,
    vehicleIcon: vIcon,
    vehicleNumber: finalNumber,
    isRegistered,
    displayText: `${vIcon} ${vType} · ${finalNumber}`,
  };
}

/**
 * 8. Central Capability-Based Dispatch Resolver
 */
function resolveCompatibleDrivers(order, availableDrivers = [], activeOrders = []) {
  if (!order) return [];
  const serviceType = resolveOrderServiceType(order);
  const isTaxiRide = serviceType === SERVICE_TYPE.RIDE_BOOKING;
  const reqVehicle = (order.vehicleType || 'AUTO').toUpperCase();

  return (availableDrivers || []).map((driver) => {
    const driverId = driver.id || driver.driverId;
    const dType = (driver.driverType || DRIVER_CAPABILITY.BOTH).toUpperCase();
    const dVehicle = (driver.vehicleType || (isTaxiRide ? 'AUTO' : 'BIKE')).toUpperCase();
    const isOnline = driver.status === 'online' || driver.status === 'available' || driver.active !== false;

    // Check active workloads
    const activeTaxiRides = (activeOrders || []).filter(o =>
      (o.riderId === driverId || o.driverId === driverId || o.assignedDriver?.driverId === driverId) &&
      (o.serviceType === SERVICE_TYPE.RIDE_BOOKING || (!!o.pickupAddress && !!o.dropAddress && !o.restaurantName && !o.items)) &&
      !['delivered', 'ride_completed', 'cancelled', 'rejected'].includes(o.status)
    ).length;

    const activeDeliveries = (activeOrders || []).filter(o =>
      (o.riderId === driverId || o.driverId === driverId || o.assignedDriver?.driverId === driverId) &&
      o.serviceType !== SERVICE_TYPE.RIDE_BOOKING &&
      !['delivered', 'ride_completed', 'cancelled', 'rejected'].includes(o.status)
    ).length;

    let isCompatible = true;
    let reason = null;
    let recommendation = null;

    // 1. Online check
    if (!isOnline) {
      isCompatible = false;
      reason = 'Driver is currently Offline';
    }

    // 2. Capability check (DELIVERY vs TAXI vs BOTH)
    if (isCompatible) {
      if (isTaxiRide && dType !== DRIVER_CAPABILITY.TAXI && dType !== DRIVER_CAPABILITY.BOTH) {
        isCompatible = false;
        reason = `Driver capability is ${dType} (Taxi not permitted)`;
      } else if (!isTaxiRide && dType !== DRIVER_CAPABILITY.DELIVERY && dType !== DRIVER_CAPABILITY.BOTH) {
        isCompatible = false;
        reason = `Driver capability is ${dType} (Deliveries not permitted)`;
      }
    }

    // 3. Vehicle compatibility check for Taxi
    if (isCompatible && isTaxiRide) {
      if (dVehicle !== reqVehicle) {
        isCompatible = false;
        reason = `Vehicle mismatch: Requires ${reqVehicle} (Driver has ${dVehicle})`;
      }
    }

    // 4. Active workload conflict check
    if (isCompatible) {
      if (isTaxiRide) {
        if (activeTaxiRides >= 1) {
          isCompatible = false;
          reason = `BUSY — Currently engaged in active Taxi ride`;
        } else if (activeDeliveries >= 1) {
          isCompatible = false;
          reason = `BUSY — Currently fulfilling active delivery`;
        }
      } else {
        if (activeTaxiRides >= 1) {
          isCompatible = false;
          reason = `BUSY — Driver is engaged in active Taxi ride`;
        }
      }
    }

    // 5. Recommendations for Large Orders
    if (isCompatible && !isTaxiRide) {
      const largeCheck = detectLargeGroceryLoad(order);
      if (largeCheck.isLargeLoad && dVehicle === 'BIKE') {
        recommendation = `Large order: ${largeCheck.recommendedVehicleDisplay} recommended`;
      }
    }

    const vehicleInfo = formatDriverVehicleInfo(driver);

    return {
      ...driver,
      driverId,
      name: driver.name || 'Staff Driver',
      phone: driver.phone || driver.mobile || '+91 98765 00000',
      driverType: dType,
      vehicleType: dVehicle,
      vehicleNumber: vehicleInfo.vehicleNumber,
      isVehicleRegistered: vehicleInfo.isRegistered,
      vehicleDisplayText: vehicleInfo.displayText,
      rating: Number(driver.rating || 5.0),
      totalCompleted: Number(driver.totalDeliveries || driver.totalRides || 0),
      activeTaxiRides,
      activeDeliveries,
      isCompatible,
      incompatibleReason: reason,
      recommendation,
    };
  }).sort((a, b) => {
    if (a.isCompatible !== b.isCompatible) return a.isCompatible ? -1 : 1;
    return b.totalCompleted - a.totalCompleted;
  });
}

/**
 * 9. Create Canonical Driver Assignment Record
 */
function createAssignmentPayload(driver, adminUser = null, options = {}) {
  const driverId = driver.id || driver.driverId;
  const driverName = driver.name || driver.driverName || 'Staff Driver';
  const driverPhone = driver.phone || driver.mobile || options.phone || '+91 98765 00000';
  const vehicleType = (options.vehicleType || driver.vehicleType || 'BIKE').toUpperCase();
  const vehicleInfo = formatDriverVehicleInfo({ ...driver, vehicleType, vehicleNumber: options.vehicleNumber || driver.vehicleNumber });
  const driverRating = Number(driver.rating || options.rating || 5.0);
  const nowIso = new Date().toISOString();

  const assignedBy = adminUser?.uid || options.adminId || 'admin_ops';
  const assignedByName = adminUser?.displayName || adminUser?.name || options.adminName || 'Admin Operations';

  const assignedDriver = {
    driverId,
    driverName,
    driverPhone,
    driverType: driver.driverType || 'BOTH',
    vehicleType,
    vehicleNumber: vehicleInfo.vehicleNumber,
    driverRating,
    assignedAt: nowIso,
    assignedBy,
    assignedByName,
  };

  return {
    assignedDriver,
    riderId: driverId,
    driverId,
    riderName: driverName,
    driverName,
    riderPhone: driverPhone,
    driverPhone,
    vehicleType,
    vehicleNumber: vehicleInfo.vehicleNumber,
    driverRating,
    assignedAt: nowIso,
    driverAssignedAt: nowIso,
    assignedBy,
    assignedByName,
  };
}

/**
 * 10. Generate Complete Operational Alert Payload for UI Popups
 */
function formatAddressString(addr, fallback = '') {
  if (!addr) return fallback;
  if (typeof addr === 'string') return addr.trim();
  if (typeof addr === 'object') {
    return (
      addr.fullAddress ||
      addr.formattedAddress ||
      addr.address ||
      addr.streetAddress ||
      addr.street ||
      addr.name ||
      fallback ||
      ''
    ).toString().trim();
  }
  return String(addr).trim();
}

/**
 * 10. Complete Service-Aware Order Alert Payload Resolver
 */
function resolveOrderAlertData(order, role = 'ADMIN') {
  if (!order) return null;

  const meta = getServiceAwareMeta(order);
  const orderId = order.orderId || order.id || ('#ORD' + Date.now().toString().slice(-6));
  const isRide = meta.isRide;

  const customerName = typeof order.customerName === 'string' ? order.customerName : order.customer || order.userName || 'Customer';
  const customerPhone = order.customerPhone || order.userPhone || order.phone || null;

  // Merchant/Store details
  const rawMerchantName = order.restaurantName || order.storeName || order.merchantName || order.shopName;
  const merchantName = typeof rawMerchantName === 'string' ? rawMerchantName : (rawMerchantName?.name || null);
  const rawMerchantAddress = order.restaurantAddress || order.storeAddress || order.merchantAddress;
  const merchantAddress = formatAddressString(rawMerchantAddress, '');

  // Pickup & Drop
  const pickupAddress = isRide
    ? formatAddressString(order.pickupAddress, 'Pickup Location')
    : (merchantAddress || formatAddressString(order.pickupAddress, merchantName || 'Store Location'));

  const dropAddress = isRide
    ? formatAddressString(order.dropAddress || order.deliveryAddress, 'Destination Drop')
    : formatAddressString(order.deliveryAddress || order.dropAddress || order.customerAddress || order.selectedAddress || order.deliveryAddressSnapshot, 'Customer Delivery Address');

  const distanceKm = order.distanceKm || (order.distance ? `${order.distance} km` : null);

  // Items Summary & Large Grocery Detection
  const itemsSummary = resolveOrderItemsSummary(order);
  const largeGrocery = detectLargeGroceryLoad(order);

  // Financials
  const amount = resolveOrderTotalAmount(order);
  const quotePrice = Number(order.quotePrice || order.itemsCost || 0);
  const serviceFee = Number(order.serviceFee || (order.serviceType === SERVICE_TYPE.GROCERY_REQUEST ? 20 : 0));
  const deliveryFee = Number(order.deliveryFee || (order.serviceType === SERVICE_TYPE.GROCERY_REQUEST ? 30 : 0));

  const rawPayment = (order.paymentMethod || order.payment || 'COD').toUpperCase();
  const isCod = rawPayment.includes('COD') || rawPayment.includes('CASH');
  const paymentDisplay = isCod ? (isRide ? '💵 Cash on Drop' : '💵 Cash on Delivery') : '💳 Manual UPI';

  // Vehicle Information
  const reqVehicle = (order.vehicleType || (isRide ? 'AUTO' : 'BIKE')).toUpperCase();
  const vehicleEmoji = reqVehicle === 'CAR' ? '🚗' : reqVehicle === 'AUTO' ? '🛺' : '🛵';

  // Assigned Driver / Rider Details
  const assigned = order.assignedDriver || (order.riderId || order.driverId ? {
    driverId: order.riderId || order.driverId,
    driverName: order.riderName || order.driverName || 'Assigned Driver',
    driverPhone: order.riderPhone || order.driverPhone || '+91 98765 00000',
    vehicleType: order.vehicleType || 'AUTO',
    vehicleNumber: order.vehicleNumber || 'KA-29-M-4512',
    assignedAt: order.assignedAt || order.driverAssignedAt,
  } : null);

  // Timestamps
  const createdAt = order.createdAt || order.timestamp || order.requestedAt || new Date().toISOString();
  const exactTimeStr = formatOrderTimestamp(createdAt);
  const shortTimeStr = formatOrderShortTime(createdAt);

  // OTP info
  const deliveryOtp = order.deliveryOtp || order.otp || null;
  const requiresOtp = isRide || order.status === 'picked_up' || order.status === 'out_for_delivery';

  return {
    id: order.id || orderId,
    orderId,
    serviceType: meta.serviceType,
    isRide,
    meta,
    title: role === 'ADMIN' ? meta.adminHeader : (isRide ? meta.riderHeader : meta.riderHeader),
    customer: {
      name: customerName,
      phone: customerPhone,
    },
    merchant: {
      name: merchantName,
      address: merchantAddress,
    },
    locations: {
      pickup: pickupAddress,
      pickupCoords: order.pickupCoords || order.restaurantCoords || order.storeCoords || null,
      drop: dropAddress,
      dropCoords: order.dropCoords || order.deliveryCoords || null,
      distance: distanceKm,
    },
    vehicle: {
      type: reqVehicle,
      emoji: vehicleEmoji,
      vehicleNumber: assigned?.vehicleNumber || order.vehicleNumber || null,
      isRegistered: !!(assigned?.vehicleNumber && !assigned.vehicleNumber.includes('NOT REGISTERED')),
    },
    items: itemsSummary.items,
    itemCount: itemsSummary.totalCount,
    itemsSummaryText: itemsSummary.displaySummary,
    largeGrocery,
    pricing: {
      total: amount,
      quotePrice: quotePrice > 0 ? quotePrice : null,
      serviceFee: serviceFee > 0 ? serviceFee : null,
      deliveryFee: deliveryFee > 0 ? deliveryFee : null,
      paymentMethod: paymentDisplay,
      isCod,
    },
    assignedDriver: assigned,
    status: order.status || 'pending_admin_review',
    exactTimeStr,
    shortTimeStr,
    createdAt,
    deliveryOtp,
    requiresOtp,
  };
}


module.exports = {
  formatOrderTimestamp,
  formatOrderShortTime,
  detectLargeGroceryLoad,
  resolveOrderItemsSummary,
  resolveOrderItemsText,
  resolveOrderTotalAmount,
  getServiceAwareMeta,
  formatDriverVehicleInfo,
  resolveCompatibleDrivers,
  createAssignmentPayload,
  resolveOrderAlertData,
  resolveOrderServiceType,
};
