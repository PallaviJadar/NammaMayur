import React, { createContext, useContext, useState, useCallback, useEffect, useMemo } from 'react';
import { auth } from '@fooddelivery/shared/firebaseConfig';
import { onAuthStateChanged } from 'firebase/auth';
import { listenToUserSavedAddresses, addUserAddress as serviceAddUserAddress } from '@fooddelivery/shared/services/addressService';
import { isRestaurantCurrentlyOpen } from '@fooddelivery/shared/services/restaurantService';
import { isMerchantOpen } from '@fooddelivery/shared/services/merchantService';
import { isItemDisabled as canonicalIsItemDisabled, isProductOutOfStock as canonicalIsProductOutOfStock } from '@fooddelivery/shared/services/catalogService';
import {
  listenToActiveBillingConfigs,
  calculateFoodBill,
  calculateShopBill,
  calculateMeatBill,
  calculateGroceryBill,
  BILLING_SERVICES,
  DEFAULT_BILLING_CONFIGS,
} from '@fooddelivery/shared/services/billingService';
import { listenToActivePromotions } from '@fooddelivery/shared/services/promotionService';

const CartContext = createContext(null);

// Real Firestore coupons are validated dynamically via validateAndApplyCoupon from promotionService
export const DEFAULT_COUPONS = {};


const CART_STORAGE_KEY = '@nammamayur_cart_state_v1';

export function CartProvider({ children }) {
  const [cartItems, setCartItems] = useState([]);
  const [restaurantId, setRestaurantId] = useState(null);
  const [restaurantName, setRestaurantName] = useState('');
  const [restaurantBusinessType, setRestaurantBusinessType] = useState('RESTAURANT');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [selectedAddress, setSelectedAddress] = useState(null);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [instructions, setInstructions] = useState({
    leaveAtDoor: false,
    ringBell: true,
    petAtHome: false,
    avoidCalling: false,
  });

  const [conflictState, setConflictState] = useState(null);

  // Synchronize authenticated user saved addresses from Firestore
  useEffect(() => {
    let unsubscribeAddress = () => {};

    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      try { unsubscribeAddress(); } catch (e) {}

      if (firebaseUser?.uid) {
        unsubscribeAddress = listenToUserSavedAddresses(firebaseUser.uid, (addresses) => {
          setSavedAddresses(addresses || []);
          if (addresses && addresses.length > 0) {
            setSelectedAddress(prev => {
              if (prev && addresses.some(a => a.id === prev.id || a.addressId === prev.addressId)) {
                return prev;
              }
              const defaultAddr = addresses.find(a => a.isDefault) || addresses[0];
              return defaultAddr;
            });
          } else {
            setSelectedAddress(null);
          }
        });
      } else {
        setSavedAddresses([]);
        setSelectedAddress(null);
      }
    });

    return () => {
      try { unsubscribeAuth(); } catch (e) {}
      try { unsubscribeAddress(); } catch (e) {}
    };
  }, []);

  // Hydrate Cart from LocalStorage on mount
  useEffect(() => {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        const saved = window.localStorage.getItem(CART_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && Array.isArray(parsed.cartItems) && parsed.cartItems.length > 0) {
            setCartItems(parsed.cartItems);
            setRestaurantId(parsed.restaurantId || null);
            setRestaurantName(parsed.restaurantName || '');
            setRestaurantBusinessType(parsed.restaurantBusinessType || 'RESTAURANT');
            if (parsed.appliedCoupon) setAppliedCoupon(parsed.appliedCoupon);
          }
        }
      } catch (e) {}
    }
  }, []);

  // Sync Cart to LocalStorage
  const persistCartState = useCallback((items, restId, restName, bType, coupon) => {
    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        if (!items || items.length === 0) {
          window.localStorage.removeItem(CART_STORAGE_KEY);
        } else {
          window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({
            cartItems: items,
            restaurantId: restId,
            restaurantName: restName,
            restaurantBusinessType: bType,
            appliedCoupon: coupon,
          }));
        }
      } catch (e) {}
    }
  }, []);

  const [specialPackaging, setSpecialPackaging] = useState(true);

  // Auto-sync Cart to LocalStorage on changes
  const isMountedRef = React.useRef(false);
  useEffect(() => {
    if (!isMountedRef.current) {
      isMountedRef.current = true;
      return;
    }
    persistCartState(cartItems, restaurantId, restaurantName, restaurantBusinessType, appliedCoupon);
  }, [cartItems, restaurantId, restaurantName, restaurantBusinessType, appliedCoupon, persistCartState]);

  const deleteItem = useCallback((itemId) => {
    setCartItems(prev => {
      const updated = prev.filter(i => (i.id || i.productId) !== itemId);
      if (updated.length === 0) {
        setRestaurantId(null);
        setRestaurantName('');
        setAppliedCoupon(null);
      }
      return updated;
    });
  }, []);

  const clearCart = useCallback(() => {
    setCartItems([]);
    setRestaurantId(null);
    setRestaurantName('');
    setAppliedCoupon(null);
  }, []);

  const removeItem = useCallback((itemId) => {
    setCartItems(prev => {
      const existing = prev.find(i => (i.id || i.productId) === itemId);
      if (existing && existing.quantity > 1) {
        return prev.map(i => (i.id || i.productId) === itemId ? { ...i, quantity: i.quantity - 1 } : i);
      }
      const updated = prev.filter(i => (i.id || i.productId) !== itemId);
      if (updated.length === 0) {
        setRestaurantId(null);
        setRestaurantName('');
        setAppliedCoupon(null);
      }
      return updated;
    });
  }, []);

  const updateQuantity = useCallback((itemId, newQty) => {
    const safeQty = Number(newQty);
    if (!Number.isFinite(safeQty) || safeQty <= 0) {
      deleteItem(itemId);
      return;
    }
    setCartItems(prev => {
      return prev.map(i => {
        if ((i.id || i.productId) === itemId) {
          return { ...i, quantity: Math.floor(safeQty) };
        }
        return i;
      });
    });
  }, [deleteItem]);

  const addItem = useCallback((item, restaurant, force = false, options = {}) => {
    if (restaurant && restaurant.id) {
      const bType = restaurant.businessType || (
        (restaurant.id && (restaurant.id.startsWith('mch_meat_') || restaurant.id.startsWith('meat_'))) ? 'MEAT_AND_EGGS' :
        (restaurant.id && (restaurant.id.startsWith('mch_shop_') || restaurant.id.startsWith('shop_'))) ? 'SHOP' :
        (restaurant.id && (restaurant.id.startsWith('mch_groc_') || restaurant.id.startsWith('groc_'))) ? 'GROCERY' : 'RESTAURANT'
      );

      // Check Restaurant Open / Availability for Food Orders
      if (bType === 'RESTAURANT') {
        const openEval = isRestaurantCurrentlyOpen(restaurant);
        if (!openEval.isOpen) {
          return {
            success: false,
            error: 'RESTAURANT_CLOSED',
            openStatus: openEval,
            message: openEval.statusText === 'Disabled'
              ? 'This restaurant is currently unavailable. Please try again later.'
              : `${restaurant.name || 'This restaurant'} is currently closed. Normal hours: ${restaurant.openingTime || '12:00'} - ${restaurant.closingTime || '22:00'}. Please try again during operating hours.`,
          };
        }
      } else if (bType === 'SHOP' || bType === 'GROCERY' || bType === 'MEAT_AND_EGGS') {
        const isOpen = isMerchantOpen(restaurant);
        if (!isOpen) {
          const typeName = bType === 'MEAT_AND_EGGS' ? 'Chicken & Mutton store' : (bType === 'GROCERY' ? 'store' : 'shop');
          return {
            success: false,
            error: 'SHOP_CLOSED',
            message: `This ${typeName} is currently closed. Please try again when it is open.`,
          };
        }
      }

      // Check if product is disabled by merchant/admin
      if (canonicalIsItemDisabled(item)) {
        return {
          success: false,
          error: 'ITEM_DISABLED',
          message: `"${item?.name || 'This product'}" is currently unavailable.`,
        };
      }

      // Check if product is out of stock
      if (canonicalIsProductOutOfStock(item)) {
        return {
          success: false,
          error: 'ITEM_OUT_OF_STOCK',
          message: `"${item?.name || 'This product'}" is currently out of stock.`,
        };
      }

      // Check single-merchant conflict
      if (cartItems.length > 0 && restaurantId && restaurantId !== restaurant.id && !force) {
        setConflictState({
          isOpen: true,
          pendingItem: item,
          pendingRestaurant: restaurant,
          currentRestaurantName: restaurantName || 'Current Store',
          newRestaurantName: restaurant.name || 'New Store',
        });
        return { conflict: true };
      }

      if (restaurantId && restaurantId !== restaurant.id && force) {
        setCartItems([]);
        setAppliedCoupon(null);
      }

      setRestaurantId(restaurant.id);
      setRestaurantName(restaurant.name || 'Store');
      setRestaurantBusinessType(bType);
    } else if (item) {
      if (canonicalIsItemDisabled(item)) {
        return {
          success: false,
          error: 'ITEM_DISABLED',
          message: `"${item?.name || 'This product'}" is currently unavailable.`,
        };
      }
      if (canonicalIsProductOutOfStock(item)) {
        return {
          success: false,
          error: 'ITEM_OUT_OF_STOCK',
          message: `"${item?.name || 'This product'}" is currently out of stock.`,
        };
      }
    }

    const selectedCut = item.selectedCut || options.selectedCut || null;
    const selectedSkin = item.selectedSkin || options.selectedSkin || null;

    setCartItems(prev => {
      const itemId = item.id || item.productId;
      const existing = prev.find(i => (i.id || i.productId) === itemId && i.selectedCut === selectedCut && i.selectedSkin === selectedSkin);
      if (existing) {
        return prev.map(i => ((i.id || i.productId) === itemId && i.selectedCut === selectedCut && i.selectedSkin === selectedSkin) ? { ...i, quantity: (i.quantity || 1) + 1 } : i);
      }
      return [...prev, {
        id: itemId,
        productId: itemId,
        name: item.name,
        price: item.finalPrice || item.price || 0,
        image: item.image || item.imageUrl || '',
        foodType: item.foodType || (item.isVeg ? 'VEG' : 'NON_VEG'),
        isVeg: item.isVeg === true || item.foodType === 'VEG',
        unit: item.unit || item.portion || '',
        category: item.category || 'Food',
        quantity: 1,
        selectedCut,
        selectedSkin,
        cutType: selectedCut,
        skinType: selectedSkin,
      }];
    });

    return { success: true };
  }, [cartItems.length, restaurantId, restaurantName]);

  const confirmClearAndAdd = useCallback(() => {
    if (!conflictState?.pendingItem || !conflictState?.pendingRestaurant) {
      setConflictState(null);
      return;
    }

    const { pendingItem, pendingRestaurant } = conflictState;
    setCartItems([]);
    setAppliedCoupon(null);
    setRestaurantId(pendingRestaurant.id);
    setRestaurantName(pendingRestaurant.name || 'Store');
    const bType = pendingRestaurant.businessType || (
      (pendingRestaurant.id && (pendingRestaurant.id.startsWith('mch_meat_') || pendingRestaurant.id.startsWith('meat_'))) ? 'MEAT_AND_EGGS' :
      (pendingRestaurant.id && (pendingRestaurant.id.startsWith('mch_shop_') || pendingRestaurant.id.startsWith('shop_'))) ? 'SHOP' :
      (pendingRestaurant.id && (pendingRestaurant.id.startsWith('mch_groc_') || pendingRestaurant.id.startsWith('groc_'))) ? 'GROCERY' : 'RESTAURANT'
    );
    setRestaurantBusinessType(bType);

    const itemId = pendingItem.id || pendingItem.productId;
    const selectedCut = pendingItem.selectedCut || null;
    const selectedSkin = pendingItem.selectedSkin || null;

    setCartItems([{
      id: itemId,
      productId: itemId,
      name: pendingItem.name,
      price: pendingItem.finalPrice || pendingItem.price || 0,
      image: pendingItem.image || pendingItem.imageUrl || '',
      foodType: pendingItem.foodType || (pendingItem.isVeg ? 'VEG' : 'NON_VEG'),
      isVeg: pendingItem.isVeg === true || pendingItem.foodType === 'VEG',
      unit: pendingItem.unit || pendingItem.portion || '',
      category: pendingItem.category || 'Food',
      quantity: 1,
      selectedCut,
      selectedSkin,
      cutType: selectedCut,
      skinType: selectedSkin,
    }]);

    setConflictState(null);
  }, [conflictState]);

  const cancelConflict = useCallback(() => {
    setConflictState(null);
  }, []);

  const getItemQuantity = useCallback((itemId) => {
    const item = cartItems.find(i => (i.id || i.productId) === itemId);
    return item ? item.quantity : 0;
  }, [cartItems]);

  const toggleInstruction = useCallback((key) => {
    setInstructions(prev => ({
      ...prev,
      [key]: !prev[key],
    }));
  }, []);

  const addSavedAddress = useCallback(async (newAddr) => {
    const currentUid = auth?.currentUser?.uid;
    if (currentUid) {
      try {
        const saved = await serviceAddUserAddress(currentUid, newAddr);
        setSelectedAddress(saved);
        return saved;
      } catch (e) {
        console.warn('[CartContext] serviceAddUserAddress error:', e?.message);
      }
    }

    const item = {
      id: `addr_${Date.now()}`,
      addressId: `addr_${Date.now()}`,
      type: newAddr.type || 'home',
      label: newAddr.label || (newAddr.type === 'work' ? 'Work' : 'Home'),
      formattedAddress: newAddr.formattedAddress || newAddr.address || '',
      address: newAddr.address || newAddr.formattedAddress || '',
      streetAddress: newAddr.streetAddress || newAddr.address || '',
      area: newAddr.area || 'Rabkavi Banhatti',
      city: newAddr.city || 'Rabkavi Banhatti',
      pincode: newAddr.pincode || '587311',
      landmark: newAddr.landmark || '',
      latitude: newAddr.latitude || null,
      longitude: newAddr.longitude || null,
      source: newAddr.source || 'MANUAL',
      isDefault: false,
    };
    setSavedAddresses(prev => [item, ...prev]);
    setSelectedAddress(item);
    return item;
  }, []);

  // Synchronize Active Billing Configurations in Real-Time
  const [activeBillingConfigs, setActiveBillingConfigs] = useState(DEFAULT_BILLING_CONFIGS);

  useEffect(() => {
    const unsub = listenToActiveBillingConfigs((configs) => {
      if (configs) {
        setActiveBillingConfigs(configs);
      }
    });
    return () => unsub();
  }, []);

  // Determine current service type
  const currentServiceType = useMemo(() => {
    if (restaurantBusinessType === 'MEAT_AND_EGGS' || (restaurantId && (restaurantId.startsWith('mch_meat_') || restaurantId.startsWith('meat_')))) {
      return BILLING_SERVICES.MEAT_AND_EGGS;
    }
    if (restaurantBusinessType === 'SHOP' || (restaurantId && (restaurantId.startsWith('mch_shop_') || restaurantId.startsWith('shop_')))) {
      return BILLING_SERVICES.SHOP_ORDER;
    }
    if (restaurantBusinessType === 'GROCERY' || (restaurantId && (restaurantId.startsWith('mch_groc_') || restaurantId.startsWith('groc_')))) {
      return BILLING_SERVICES.GROCERY_REQUEST;
    }
    return BILLING_SERVICES.FOOD_ORDER;
  }, [restaurantBusinessType, restaurantId]);

  // Synchronize Active Central Promotions in Real-Time
  const [activePromotions, setActivePromotions] = useState([]);
  useEffect(() => {
    const unsub = listenToActivePromotions(currentServiceType, (promos) => {
      setActivePromotions(Array.isArray(promos) ? promos : []);
    });
    return () => {
      if (typeof unsub === 'function') unsub();
    };
  }, [currentServiceType]);

  // Live Authoritative Bill Calculations using Active Central Configuration & Promotions
  const billingResult = useMemo(() => {
    const activeCfg = activeBillingConfigs[currentServiceType] || DEFAULT_BILLING_CONFIGS[currentServiceType];
    const items = cartItems.map(i => ({
      ...i,
      price: i.price || 0,
      quantity: i.quantity || 1,
    }));
    const currentUid = auth?.currentUser?.uid || null;

    if (currentServiceType === BILLING_SERVICES.SHOP_ORDER) {
      return calculateShopBill({
        items,
        coupon: appliedCoupon,
        promotions: activePromotions,
        merchantId: restaurantId,
        userId: currentUid,
        config: activeCfg,
      });
    } else if (currentServiceType === BILLING_SERVICES.MEAT_AND_EGGS) {
      return calculateMeatBill({
        items,
        coupon: appliedCoupon,
        promotions: activePromotions,
        merchantId: restaurantId,
        userId: currentUid,
        config: activeCfg,
        specialPackaging,
      });
    } else if (currentServiceType === BILLING_SERVICES.GROCERY_REQUEST) {
      const itemP = items.reduce((sum, itm) => sum + (itm.price * itm.quantity), 0);
      return calculateGroceryBill({
        itemPrice: itemP,
        discount: appliedCoupon?.discount || 0,
        coupon: appliedCoupon,
        promotions: activePromotions,
        userId: currentUid,
        config: activeCfg,
      });
    }

    // Default: FOOD_ORDER
    return calculateFoodBill({
      items,
      distanceKm: 0,
      coupon: appliedCoupon,
      promotions: activePromotions,
      merchantId: restaurantId,
      userId: currentUid,
      config: activeCfg,
    });
  }, [cartItems, appliedCoupon, currentServiceType, activeBillingConfigs, activePromotions, restaurantId, specialPackaging]);

  const itemTotal = billingResult.itemTotal || 0;
  const deliveryCharge = billingResult.deliveryCharge || 0;
  const platformFee = billingResult.platformFee || 0;
  const packagingFee = billingResult.packagingFee || 0;
  const taxes = billingResult.taxes || 0;
  const discount = billingResult.discount || 0;
  const grandTotal = billingResult.grandTotal || 0;
  const billLines = billingResult.lines || [];

  const totalItems = useMemo(() => {
    return cartItems.reduce((sum, item) => sum + (item.quantity || 1), 0);
  }, [cartItems]);

  return (
    <CartContext.Provider value={{
      cartItems,
      restaurantId,
      restaurantName,
      restaurantBusinessType,
      appliedCoupon,
      setAppliedCoupon,
      selectedAddress,
      setSelectedAddress,
      savedAddresses,
      addSavedAddress,
      instructions,
      setInstructions,
      toggleInstruction,
      specialPackaging,
      setSpecialPackaging,
      addItem,
      updateQuantity,
      removeItem,
      deleteItem,
      clearCart,
      getItemQuantity,
      itemTotal,
      deliveryCharge,
      platformFee,
      packagingFee,
      taxes,
      discount,
      grandTotal,
      billLines,
      billingResult,
      activePromotions,
      appliedOffer: billingResult.appliedOffer || null,
      couponDiscount: billingResult.couponDiscount || 0,
      offerDiscount: billingResult.offerDiscount || 0,
      activeBillingConfig: activeBillingConfigs[currentServiceType],
      totalItems,
      conflictState,
      confirmClearAndAdd,
      cancelConflict,
    }}>
      {children}
    </CartContext.Provider>
  );
}

const defaultCart = {
  cartItems: [],
  restaurantId: null,
  restaurantName: null,
  conflictState: null,
  confirmClearAndAdd: () => {},
  cancelConflict: () => {},
  appliedCoupon: null,
  setAppliedCoupon: () => {},
  selectedAddress: null,
  setSelectedAddress: () => {},
  savedAddresses: [],
  addSavedAddress: () => {},
  instructions: {},
  setInstructions: () => {},
  toggleInstruction: () => {},
  specialPackaging: true,
  setSpecialPackaging: () => {},
  addItem: () => {},
  updateQuantity: () => {},
  removeItem: () => {},
  deleteItem: () => {},
  clearCart: () => {},
  getItemQuantity: () => 0,
  itemTotal: 0,
  deliveryCharge: 0,
  taxes: 0,
  discount: 0,
  grandTotal: 0,
  totalItems: 0,
};

export function useCart() {
  const context = useContext(CartContext);
  if (!context) return defaultCart;
  return context;
}
