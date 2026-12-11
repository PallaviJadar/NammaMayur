import React, { useState, useEffect, useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform, ActivityIndicator, StatusBar, AppState } from 'react-native';
import { Tabs, router, usePathname } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import { Toast } from '../../components/ui/Toast';
import Haptics from '../../utils/haptics.js';
import SoundManager from '../../utils/SoundManager.js';
import {
  listenToActiveOrders, isOrderPendingAdminReview, isOrderCancelled, resolveOrderServiceType, SERVICE_TYPE,
  acceptOrderAndRequestPrep, rejectOrder, OrderAlertPopup, registerForPushNotifications, getCanonicalOrderId
} from '@fooddelivery/shared';
import { auth, db } from '@fooddelivery/shared/firebaseConfig';
import { signOut, onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { resolveUserRole, isSuperAdmin as checkIsSuperAdmin, ROLES } from '@fooddelivery/shared/services/rbacService';
import ManagementHubModal from '../../components/ManagementHubModal';
import AdminNavDrawer from '../../components/AdminNavDrawer';

const TABS = [
  { name: 'index', label: 'Dashboard', icon: 'grid-outline', iconActive: 'grid' },
  { name: 'orders', label: 'Operations', icon: 'flash-outline', iconActive: 'flash' },
  { name: 'restaurants', label: 'Food', icon: 'fast-food-outline', iconActive: 'fast-food' },
  { name: 'merchants', label: 'Merchants', icon: 'storefront-outline', iconActive: 'storefront' },
  { name: 'reports', label: 'Business Reports', icon: 'bar-chart-outline', iconActive: 'bar-chart' },
];

function AdminTabBar({ state, navigation }) {
  const insets = useSafeAreaInsets();
  const currentRouteName = state.routes[state.index]?.name;
  return (
    <View style={[styles.tabBar, { paddingBottom: insets.bottom || 8 }]}>
      {TABS.map((tab) => {
        const focused = currentRouteName === tab.name;
        return (
          <TouchableOpacity
            key={tab.name}
            onPress={() => navigation.navigate(tab.name)}
            style={styles.tabItem}
          >
            <View style={[styles.tabContent, focused && styles.tabContentActive]}>
              <Ionicons
                name={focused ? tab.iconActive : tab.icon}
                size={20}
                color={focused ? Colors.primary : 'rgba(255,255,255,0.45)'}
              />
              <Text style={[styles.tabLabel, { color: focused ? Colors.primary : 'rgba(255,255,255,0.45)' }, focused && styles.tabLabelActive]}>
                {tab.label}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function AdminTabsLayout() {
  const insets = useSafeAreaInsets();
  const effectiveTopInset = Math.max(insets.top || 0, Platform.OS === 'android' ? (StatusBar.currentHeight || 28) : 0);
  const [newOrderAlert, setNewOrderAlert] = useState(null);
  const [isManagementHubOpen, setIsManagementHubOpen] = useState(false);
  const [hubInitialModule, setHubInitialModule] = useState('drivers');
  const [isNavDrawerOpen, setIsNavDrawerOpen] = useState(false);
  const [userRole, setUserRole] = useState(null);
  const [isSuper, setIsSuper] = useState(false);
  const [authResolved, setAuthResolved] = useState(false);
  const [soundActive, setSoundActive] = useState(true);
  const pathname = usePathname();

  const seenPendingOrderIds = useRef(new Set());
  const currentAlertedOrderId = useRef(null);
  const isInitialSnapshot = useRef(true);
  const mountTimestamp = useRef(Date.now());

  // Authoritative RBAC & Role Resolution
  useEffect(() => {
    SoundManager.unlockAudio?.();

    const unsubAuth = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        setUserRole(null);
        setIsSuper(false);
        setAuthResolved(false);
        if (Platform.OS === 'web' && typeof window !== 'undefined') {
          window.location.replace('/');
        } else {
          router.replace('/');
        }
        return;
      }

      try {
        let fullUser = {
          uid: currentUser.uid,
          email: currentUser.email,
        };

        let adminDocExists = false;
        let adminDocRole = 'N/A';
        let adminDocIsSuper = false;

        // Inspect authoritative admins/{uid} document
        try {
          const adminDocSnap = await getDoc(doc(db, 'admins', currentUser.uid));
          if (adminDocSnap.exists()) {
            adminDocExists = true;
            const data = adminDocSnap.data() || {};
            adminDocRole = data.role || 'N/A';
            adminDocIsSuper = data.isSuperAdmin || data.role === 'SUPER_ADMIN';
            fullUser = { ...fullUser, ...data };
          }
        } catch (e) {
          console.warn('[AdminTabsLayout] admins collection fetch error:', e);
        }

        const resolved = resolveUserRole(fullUser);
        const superCheck = checkIsSuperAdmin(fullUser);

        console.log('[RBAC TRACE]');
        console.log('Firebase UID:', currentUser?.uid);
        console.log('Firebase email:', currentUser?.email);
        console.log('Firebase phone:', currentUser?.phoneNumber || 'N/A');
        console.log('admins/{uid} exists:', adminDocExists);
        console.log('admins/{uid}.role:', adminDocRole);
        console.log('admins/{uid}.isSuperAdmin:', adminDocIsSuper);
        console.log('resolveUserRole result:', resolved);
        console.log('isSuperAdmin result:', superCheck);

        setUserRole(resolved);
        setIsSuper(superCheck);
        setAuthResolved(true);

        if (currentUser?.uid) {
          registerForPushNotifications(currentUser.uid, 'SUPER_ADMIN').catch(err => {
            console.warn('[AdminTabsLayout] Push token registration warning:', err?.message);
          });
        }
      } catch (err) {
        console.warn('[AdminTabsLayout] RBAC resolution fallback:', err);
        setUserRole(ROLES.ADMIN);
        setIsSuper(false);
        setAuthResolved(true);
      }
    });

    const unsubscribeOrders = listenToActiveOrders((orders) => {
      const currentOrders = Array.isArray(orders) ? orders : [];
      console.log(`[ADMIN-ORDER-REALTIME] snapshot received, total orders=${currentOrders.length}`);

      // 1. Initial snapshot seed guard: Never trigger popups/sound for pre-existing orders upon refresh/mount
      if (isInitialSnapshot.current) {
        isInitialSnapshot.current = false;
        currentOrders.forEach(o => {
          if (o?.id) seenPendingOrderIds.current.add(String(o.id));
          if (o?.orderId) seenPendingOrderIds.current.add(String(o.orderId));
          const canonical = getCanonicalOrderId(o?.id || o?.orderId);
          if (canonical) seenPendingOrderIds.current.add(String(canonical));
        });
        console.log(`[ADMIN-ORDER-REALTIME] initial snapshot seeded with ${seenPendingOrderIds.current.size} keys`);
        return;
      }

      // 2. Check if the currently open alert popup's order has been cancelled or resolved
      if (currentAlertedOrderId.current) {
        const liveAlertDoc = currentOrders.find(o => 
          o.id === currentAlertedOrderId.current || 
          o.orderId === currentAlertedOrderId.current ||
          getCanonicalOrderId(o.id || o.orderId) === getCanonicalOrderId(currentAlertedOrderId.current)
        );
        if (!liveAlertDoc || isOrderCancelled(liveAlertDoc) || !isOrderPendingAdminReview(liveAlertDoc)) {
          console.log(`[ADMIN-ORDER-REALTIME] active alert order resolved/cancelled, clearing alert popup`);
          setNewOrderAlert(null);
          currentAlertedOrderId.current = null;
          SoundManager.stopSound();
        }
      }

      const pending = currentOrders.filter(o => isOrderPendingAdminReview(o));

      if (pending.length === 0) {
        if (currentAlertedOrderId.current) {
          setNewOrderAlert(null);
          currentAlertedOrderId.current = null;
          SoundManager.stopSound();
        }
        return;
      }

      // 3. Check if there is a brand-new actionable order that has NOT been seen yet
      const brandNewOrder = pending.find(o => {
        const idStr = String(o.id || '');
        const orderIdStr = String(o.orderId || '');
        const canonicalStr = String(getCanonicalOrderId(o.id || o.orderId) || '');
        const isSeen = seenPendingOrderIds.current.has(idStr) || 
                       seenPendingOrderIds.current.has(orderIdStr) ||
                       seenPendingOrderIds.current.has(canonicalStr);
        if (isSeen) return false;

        // Ensure order was actually created during this session (or within the last 30 seconds before mount)
        const orderCreatedTime = new Date(o.createdAt || o.updatedAt || o.placedAt || 0).getTime();
        if (orderCreatedTime > 0 && orderCreatedTime < mountTimestamp.current - 30000) {
          if (o.id) seenPendingOrderIds.current.add(String(o.id));
          if (o.orderId) seenPendingOrderIds.current.add(String(o.orderId));
          if (canonicalStr) seenPendingOrderIds.current.add(String(canonicalStr));
          return false;
        }

        return true;
      });

      if (brandNewOrder) {
        const canonicalId = getCanonicalOrderId(brandNewOrder.id || brandNewOrder.orderId) || brandNewOrder.id;
        const service = resolveOrderServiceType(brandNewOrder);
        const isPending = isOrderPendingAdminReview(brandNewOrder);
        const appState = AppState.currentState;

        console.log(`[ADMIN-FOREGROUND] order received`);
        console.log(`[ADMIN-FOREGROUND] documentId=${brandNewOrder.id}`);
        console.log(`[ADMIN-FOREGROUND] orderId=${brandNewOrder.orderId || brandNewOrder.id}`);
        console.log(`[ADMIN-FOREGROUND] status=${brandNewOrder.status}`);
        console.log(`[ADMIN-FOREGROUND] service=${service}`);
        console.log(`[ADMIN-FOREGROUND] isPendingAdminReview=${isPending}`);
        console.log(`[ADMIN-FOREGROUND] isNewOrder=true`);
        console.log(`[ADMIN-FOREGROUND] setNewOrderAlert=true`);
        console.log(`[ADMIN-FOREGROUND] appState=${appState}`);
        
        if (brandNewOrder.id) seenPendingOrderIds.current.add(String(brandNewOrder.id));
        if (brandNewOrder.orderId) seenPendingOrderIds.current.add(String(brandNewOrder.orderId));
        if (canonicalId) seenPendingOrderIds.current.add(String(canonicalId));

        currentAlertedOrderId.current = brandNewOrder.id;
        setNewOrderAlert(brandNewOrder);
        console.log(`[ADMIN-FOREGROUND] alert state rendered=true`);
        console.log(`[ADMIN-FOREGROUND] playOrderAlert called=true`);
        SoundManager.playOrderAlert();
      }
    });

    return () => {
      unsubAuth();
      unsubscribeOrders();
      SoundManager.stopSound();
    };
  }, []);

  const handleTopSignOut = async () => {
    SoundManager.stopSound();
    console.log('[ADMIN LOGOUT] TOP BUTTON PRESSED');
    try {
      console.log('[ADMIN LOGOUT] FIREBASE SIGNOUT STARTED');
      await signOut(auth);
      console.log('[ADMIN LOGOUT] FIREBASE SIGNOUT SUCCESS');
      Toast.success('Signed out of Administrator session.');
      console.log('[ADMIN LOGOUT] LOGIN REDIRECT');
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.location.replace('/');
      } else {
        router.replace('/');
      }
    } catch (err) {
      console.error('[ADMIN LOGOUT TOP ERROR]:', err);
      Toast.error('Failed to sign out. Please try again.');
    }
  };

  const handleAccept = async (id) => {
    // 1. Immediately invalidate alert & stop sound/vibration synchronously
    const alertOrder = newOrderAlert;
    setNewOrderAlert(null);
    currentAlertedOrderId.current = null;
    SoundManager.stopSound();

    if (!alertOrder || alertOrder.status === 'cancelled' || alertOrder.status === 'rejected') {
      Toast.error('Cannot accept: Order was already cancelled.');
      return;
    }

    const isRide = resolveOrderServiceType(alertOrder) === SERVICE_TYPE.RIDE_BOOKING;
    if (isRide) {
      setIsManagementHubOpen(true);
      return;
    }

    if (alertOrder?.paymentMethod === 'MANUAL_UPI' && alertOrder?.paymentStatus !== 'verified') {
      Toast.error('Please verify the Manual UPI payment proof in Operations tab before accepting this order.');
      return;
    }

    try {
      await acceptOrderAndRequestPrep(id, 'admin_main');
      Toast.success('Order Accepted! Merchant preparation dispatched.');
    } catch (e) {
      console.error(e);
      Toast.error(e?.message || 'Failed to accept order');
    }
    Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
  };

  const handleReject = async (id, reason = 'Rejected by Admin Operations') => {
    // 1. Immediately invalidate alert & stop sound/vibration synchronously
    const alertOrder = newOrderAlert;
    setNewOrderAlert(null);
    currentAlertedOrderId.current = null;
    SoundManager.stopSound();

    if (reason === 'DISMISS_SILENT') {
      return;
    }

    try {
      const isRide = alertOrder?.serviceType === 'RIDE_BOOKING' || (!!alertOrder?.pickupAddress && !!alertOrder?.dropAddress);
      if (isRide) {
        const { cancelTaxiRideByAdmin } = require('@fooddelivery/shared/services/taxiService');
        await cancelTaxiRideByAdmin(id, reason, 'admin_main', 'Admin Operations');
        Toast.success('Taxi Ride rejected and cancelled.');
      } else if (alertOrder?.paymentMethod === 'MANUAL_UPI' && alertOrder?.paymentStatus !== 'verified' && !String(reason || '').toLowerCase().includes('timeout')) {
        const { rejectOrderPayment } = require('@fooddelivery/shared/services/paymentSettingsService');
        await rejectOrderPayment(id, reason, 'admin_main');
        Toast.success('Manual UPI Payment and Order rejected.');
      } else {
        await rejectOrder(id, reason);
        Toast.success('Order rejected.');
      }
    } catch (e) {
      console.error(e);
      Toast.error(e?.message || 'Failed to reject order');
    }
    Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Warning);
  };

  const handleAssignDriver = () => {
    setNewOrderAlert(null);
    currentAlertedOrderId.current = null;
    SoundManager.stopSound();
    setIsManagementHubOpen(true);
  };

  const handleCalculateFulfil = () => {
    setNewOrderAlert(null);
    currentAlertedOrderId.current = null;
    SoundManager.stopSound();
    setIsManagementHubOpen(true);
  };

  const handlePressDetails = () => {
    setNewOrderAlert(null);
    currentAlertedOrderId.current = null;
    SoundManager.stopSound();
    setIsManagementHubOpen(true);
  };

  if (!authResolved) {
    return (
      <View style={{ flex: 1, backgroundColor: '#0F0F23', justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={{ color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.medium, fontSize: 13, marginTop: 14 }}>
          Verifying Administrator Privileges...
        </Text>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: '#0F0F23' }}>
      {/* Top Floating Control Bar */}
      <View style={[styles.topControlBar, { paddingTop: effectiveTopInset + 8 }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          {/* Enterprise Hamburger Menu Button */}
          <TouchableOpacity
            onPress={() => setIsNavDrawerOpen(true)}
            style={styles.hamburgerBtn}
            id="admin-hamburger-btn"
            accessibilityLabel="Open Navigation Menu"
          >
            <Ionicons name="menu" size={20} color="#fff" />
          </TouchableOpacity>

          <Text style={styles.topBrandText}>NammaMayur Admin</Text>

          {/* Dynamic Role Badge strictly respecting authenticated user */}
          <View style={[styles.roleBadge, isSuper ? styles.superBadgeBg : styles.adminBadgeBg]}>
            <Text style={[styles.roleBadgeText, isSuper ? styles.superBadgeText : styles.adminBadgeText]}>
              {isSuper ? '👑 SUPER ADMIN' : '🛡️ ADMIN'}
            </Text>
          </View>

          <View style={styles.liveIndicatorPill}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TouchableOpacity
            onPress={() => {
              SoundManager.testSound();
              setSoundActive(!soundActive);
            }}
            style={styles.soundTestBtn}
            id="admin-sound-test-btn"
          >
            <Ionicons name={soundActive ? "volume-high" : "volume-mute"} size={13} color="#10B981" />
            <Text style={styles.soundTestText}>{soundActive ? 'Sound' : 'Muted'}</Text>
          </TouchableOpacity>

          {/* Role-Aware Hub Launcher: Operations Hub for Normal Admin, Governance for Super Admin */}
          {authResolved && (
            <TouchableOpacity
              onPress={() => {
                setHubInitialModule('drivers');
                setIsManagementHubOpen(true);
              }}
              style={styles.managementBtn}
              id="admin-hub-launcher-btn"
            >
              <Ionicons name={isSuper ? "settings-outline" : "apps-outline"} size={13} color="#fff" />
              <Text style={styles.managementBtnText}>{isSuper ? 'Governance' : 'Operations Hub'}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>

      <Tabs tabBar={(props) => <AdminTabBar {...props} />} screenOptions={{ headerShown: false }}>
        <Tabs.Screen name="index" />
        <Tabs.Screen name="orders" />
        <Tabs.Screen name="restaurants" />
        <Tabs.Screen name="merchants" />
        <Tabs.Screen name="catalog" />
        <Tabs.Screen name="riders" />
        <Tabs.Screen name="services" />
        <Tabs.Screen name="billing" />
        <Tabs.Screen name="content" />
        <Tabs.Screen name="reports" />
        <Tabs.Screen name="classifieds" />
      </Tabs>

      {/* Enterprise Responsive Navigation Drawer */}
      <AdminNavDrawer
        visible={isNavDrawerOpen}
        onClose={() => setIsNavDrawerOpen(false)}
        activeRoute={pathname}
        userRole={userRole}
        isSuperAdmin={isSuper}
        onSelectHubModule={(modId) => {
          setHubInitialModule(modId);
          setIsManagementHubOpen(true);
        }}
        onSignOut={handleTopSignOut}
      />

      {/* Role-Enforced Management Control Modal */}
      <ManagementHubModal
        visible={isManagementHubOpen}
        isSuperAdmin={isSuper}
        userRole={userRole}
        initialModule={hubInitialModule}
        onClose={() => setIsManagementHubOpen(false)}
      />

      {newOrderAlert && (
        <OrderAlertPopup
          order={newOrderAlert}
          role={isSuper ? "SUPER_ADMIN" : "ADMIN"}
          onAccept={handleAccept}
          onReject={handleReject}
          onAssignDriver={handleAssignDriver}
          onCalculateFulfil={handleCalculateFulfil}
          onPressDetails={handlePressDetails}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  topControlBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: '#131326', paddingHorizontal: Spacing.base, paddingVertical: 8,
    borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  hamburgerBtn: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.sm,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  topBrandText: { color: Colors.primary, fontFamily: FontFamily.bold, fontSize: 12, letterSpacing: 0.5 },

  roleBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  superBadgeBg: { backgroundColor: 'rgba(239, 68, 68, 0.2)', borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.4)' },
  superBadgeText: { color: '#EF4444', fontFamily: FontFamily.bold, fontSize: 9 },
  adminBadgeBg: { backgroundColor: 'rgba(56, 189, 248, 0.15)', borderWidth: 1, borderColor: 'rgba(56, 189, 248, 0.3)' },
  adminBadgeText: { color: '#38BDF8', fontFamily: FontFamily.bold, fontSize: 9 },

  liveIndicatorPill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(16,185,129,0.15)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  liveDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#10B981' },
  liveText: { color: '#10B981', fontFamily: FontFamily.bold, fontSize: 9 },

  soundTestBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.15)', paddingHorizontal: 8, paddingVertical: 4,
    borderRadius: BorderRadius.full, borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.3)',
  },
  soundTestText: { color: '#10B981', fontFamily: FontFamily.semiBold, fontSize: 9 },
  managementBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: 'rgba(255,107,53,0.2)', paddingHorizontal: 9, paddingVertical: 4,
    borderRadius: BorderRadius.full, borderWidth: 1, borderColor: 'rgba(255,107,53,0.3)',
  },
  managementBtnText: { color: '#fff', fontFamily: FontFamily.semiBold, fontSize: 10 },
  quickLogoutBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: 'rgba(239, 68, 68, 0.15)', paddingHorizontal: 8, paddingVertical: 4,
    borderRadius: BorderRadius.full, borderWidth: 1, borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  quickLogoutText: { color: '#EF4444', fontFamily: FontFamily.bold, fontSize: 9 },

  tabBar: {
    flexDirection: 'row', backgroundColor: '#131326',
    paddingTop: 8, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)',
  },
  tabItem: { flex: 1, alignItems: 'center' },
  tabContent: { alignItems: 'center', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12, gap: 2 },
  tabContentActive: { backgroundColor: 'rgba(255,107,53,0.15)' },
  tabLabel: { fontFamily: FontFamily.medium, fontSize: 10 },
  tabLabelActive: { fontFamily: FontFamily.semiBold },
});
