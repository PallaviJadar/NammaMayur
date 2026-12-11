import React from 'react';
import {
  View, Text, StyleSheet, Modal, ScrollView, TouchableOpacity,
  useWindowDimensions, Platform, Pressable, StatusBar
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../constants/theme';

export const DRAWER_GROUPS = [
  {
    title: 'OPERATIONS',
    items: [
      {
        id: 'operations',
        label: 'Operations Control Center',
        icon: 'flash-outline',
        route: '/(tabs)/orders',
        iconColor: '#FF6B35',
        badge: 'LIVE',
        badgeColor: '#FF6B35',
      },
      {
        id: 'live_orders',
        label: 'Live Orders Queue',
        icon: 'receipt-outline',
        route: '/(tabs)/orders',
        iconColor: '#F59E0B',
      },
      {
        id: 'riders',
        label: 'Rider / Fleet Management',
        icon: 'bicycle-outline',
        route: '/(tabs)/riders',
        iconColor: '#10B981',
      },
      {
        id: 'delivery_tracking',
        label: 'Delivery Tracking & Telemetry',
        icon: 'navigate-outline',
        route: '/(tabs)/riders',
        iconColor: '#3B82F6',
        badge: 'GPS',
        badgeColor: '#3B82F6',
      },
    ],
  },
  {
    title: 'FOOD & RESTAURANTS',
    items: [
      {
        id: 'restaurants',
        label: 'Restaurants & Outlets',
        icon: 'restaurant-outline',
        route: '/(tabs)/restaurants',
        iconColor: '#EF4444',
      },
      {
        id: 'food_menu',
        label: 'Food Menu Management',
        icon: 'fast-food-outline',
        route: '/(tabs)/restaurants',
        iconColor: '#F97316',
      },
      {
        id: 'categories',
        label: 'Food & Item Categories',
        icon: 'grid-outline',
        route: '/(tabs)/restaurants',
        iconColor: '#8B5CF6',
      },
      {
        id: 'promotions',
        label: 'Offers & Promotions',
        icon: 'pricetag-outline',
        route: '/(tabs)/content',
        iconColor: '#EC4899',
        badge: 'PROMO',
        badgeColor: '#EC4899',
      },
    ],
  },
  {
    title: 'COMMERCE & RETAIL',
    items: [
      {
        id: 'merchants',
        label: 'Merchant Directory',
        icon: 'storefront-outline',
        route: '/(tabs)/merchants',
        iconColor: '#10B981',
      },
      {
        id: 'local_shops',
        label: 'Local Retail Shops',
        icon: 'bag-handle-outline',
        route: '/(tabs)/merchants',
        iconColor: '#06B6D4',
      },
      {
        id: 'grocery',
        label: 'Grocery Fulfillment Hub',
        icon: 'basket-outline',
        route: '/(tabs)/services',
        hubModule: 'grocery',
        iconColor: '#F59E0B',
      },
      {
        id: 'catalog',
        label: 'Catalog & Inventory Stock',
        icon: 'cube-outline',
        route: '/(tabs)/catalog',
        iconColor: '#3B82F6',
      },
    ],
  },
  {
    title: 'MARKETING & CONTENT',
    items: [
      {
        id: 'offers',
        label: 'Discount Offers',
        icon: 'flame-outline',
        route: '/(tabs)/content?tab=offers',
        iconColor: '#FF6B35',
      },
      {
        id: 'coupons',
        label: 'Coupons & Promo Codes',
        icon: 'ticket-outline',
        route: '/(tabs)/content?tab=coupons',
        iconColor: '#06B6D4',
      },
      {
        id: 'banners_ads',
        label: 'Banners & Marketing Ads',
        icon: 'megaphone-outline',
        route: '/(tabs)/content?tab=banners',
        iconColor: '#A855F7',
      },
      {
        id: 'popup_ads',
        label: 'Popup Ads',
        icon: 'browsers-outline',
        route: '/(tabs)/content?tab=popups',
        iconColor: '#EC4899',
      },
      {
        id: 'featured_items',
        label: 'Featured Dishes & Items',
        icon: 'star-outline',
        route: '/(tabs)/content?tab=featured',
        iconColor: '#EAB308',
      },
      {
        id: 'campaigns',
        label: 'Marketing Campaigns',
        icon: 'ribbon-outline',
        route: '/(tabs)/content?tab=campaigns',
        iconColor: '#10B981',
      },
    ],
  },
  {
    title: 'MANAGEMENT & ANALYTICS',
    items: [
      {
        id: 'customers',
        label: 'Customer Accounts & Orders',
        icon: 'people-outline',
        route: '/(tabs)/orders',
        iconColor: '#38BDF8',
      },
      {
        id: 'staff_riders',
        label: 'Driver Staff Profiles',
        icon: 'id-card-outline',
        route: '/(tabs)/riders',
        iconColor: '#10B981',
      },
      {
        id: 'admins_team',
        label: 'Admin Team & Roles',
        icon: 'shield-checkmark-outline',
        hubModule: 'admins',
        iconColor: '#EF4444',
        badge: 'SUPER',
        badgeColor: '#EF4444',
      },
      {
        id: 'reviews',
        label: 'Customer Reviews & Ratings',
        icon: 'star-outline',
        hubModule: 'reviews',
        iconColor: '#F59E0B',
        badge: 'LIVE',
        badgeColor: '#F59E0B',
      },
      {
        id: 'reports',
        label: 'Business Reports & Analytics',
        icon: 'bar-chart-outline',
        route: '/(tabs)/reports',
        iconColor: '#8B5CF6',
      },
    ],
  },
  {
    title: 'SYSTEM & SETTINGS',
    items: [
      {
        id: 'global_platform_status',
        label: 'Platform Open / Closed Status',
        icon: 'globe-outline',
        hubModule: 'global_status',
        iconColor: '#10B981',
        badge: 'GLOBAL',
        badgeColor: '#10B981',
      },
      {
        id: 'billing_control_center',
        label: 'Billing & Pricing Control Center',
        icon: 'calculator',
        route: '/(tabs)/billing',
        iconColor: '#FF6B35',
        badge: 'ENGINE',
        badgeColor: '#FF6B35',
      },
      {
        id: 'notifications',
        label: 'Notification Center',
        icon: 'notifications-outline',
        hubModule: 'notifications',
        iconColor: '#F59E0B',
      },
      {
        id: 'fare_settings',
        label: 'Taxi Fare Rules & Settings',
        icon: 'calculator-outline',
        route: '/(tabs)/billing',
        iconColor: '#3B82F6',
      },
      {
        id: 'payment_settings',
        label: 'Payment & Billing Settings',
        icon: 'card-outline',
        hubModule: 'payment_settings',
        iconColor: '#10B981',
      },
      {
        id: 'audit_logs',
        label: 'Security & Audit Trail Logs',
        icon: 'document-text-outline',
        hubModule: 'audit_logs',
        iconColor: '#6B7280',
        badge: 'SECURITY',
        badgeColor: '#6B7280',
      },
    ],
  },
  {
    title: 'LEGAL & COMPLIANCE',
    items: [
      {
        id: 'admin_privacy',
        label: 'Platform Privacy Policy',
        icon: 'shield-checkmark-outline',
        route: '/privacy-policy',
        iconColor: '#10B981',
      },
      {
        id: 'admin_terms',
        label: 'Terms & Conditions',
        icon: 'document-text-outline',
        route: '/terms',
        iconColor: '#3B82F6',
      },
      {
        id: 'admin_support',
        label: 'Technical Help & Desk',
        icon: 'headset-outline',
        route: '/support',
        iconColor: '#F59E0B',
      },
    ],
  },
];

export default function AdminNavDrawer({
  visible,
  onClose,
  activeRoute = '',
  userRole,
  isSuperAdmin = false,
  onSelectHubModule,
  onSignOut,
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const drawerWidth = Math.min(width * 0.85, 360);

  if (!visible) return null;

  const statusBarHeight = Platform.OS === 'android' ? (StatusBar.currentHeight || 28) : 0;
  const effectiveTopInset = Math.max(insets.top || 0, statusBarHeight);
  const headerPaddingTop = effectiveTopInset + (Platform.OS === 'android' ? 10 : 6);
  const effectiveBottomInset = Math.max(insets.bottom || 0, 16);
  const footerPaddingBottom = effectiveBottomInset + 8;

  const handleNavigate = (item) => {
    onClose();
    if (item.hubModule) {
      if (onSelectHubModule) {
        onSelectHubModule(item.hubModule);
      }
      return;
    }

    if (item.route) {
      router.push(item.route);
    }
  };

  const isItemActive = (item) => {
    if (!activeRoute) return false;
    const cleanCurrent = (activeRoute.replace(/^\/\(tabs\)/, '').replace(/^\//, '') || 'index').split('?')[0];
    if (item.route) {
      const cleanTarget = item.route.replace(/^\/\(tabs\)/, '').replace(/^\//, '').split('?')[0];
      return cleanCurrent === cleanTarget;
    }
    return false;
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent={true}
      onRequestClose={onClose}
    >
      <View style={[styles.modalOverlay, { height: height }]}>
        {/* Drawer Sliding Container */}
        <View style={[styles.drawerContent, { width: drawerWidth, height: height, maxHeight: height }]}>
          {/* Header */}
          <View style={[styles.drawerHeader, { paddingTop: headerPaddingTop }]}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={styles.headerLogo}>NammaMayur</Text>
                <View style={[styles.rolePill, isSuperAdmin ? styles.superPill : styles.adminPill]}>
                  <Text style={[styles.rolePillText, isSuperAdmin ? styles.superPillText : styles.adminPillText]}>
                    {isSuperAdmin ? 'SUPER ADMIN' : 'ADMIN'}
                  </Text>
                </View>
              </View>
              <Text style={styles.headerSubtitle}>Enterprise Operations Center</Text>
            </View>

            <TouchableOpacity
              onPress={onClose}
              style={styles.closeBtn}
              accessibilityLabel="Close Menu"
              id="admin-drawer-close-btn"
            >
              <Ionicons name="close" size={20} color="#fff" />
            </TouchableOpacity>
          </View>

          {/* Nav List */}
          <ScrollView
            style={styles.drawerScroll}
            showsVerticalScrollIndicator={true}
            contentContainerStyle={styles.drawerScrollContent}
            nestedScrollEnabled={true}
            bounces={true}
            overScrollMode="always"
            keyboardShouldPersistTaps="handled"
          >
            {DRAWER_GROUPS.map((group, gIdx) => {
              // Filter super admin modules if not super admin
              const visibleItems = group.items.filter(item => {
                if (item.badge === 'SUPER' && !isSuperAdmin) return false;
                return true;
              });

              if (visibleItems.length === 0) return null;

              return (
                <View key={group.title} style={[styles.groupSection, gIdx > 0 && styles.groupSectionBorder]}>
                  <Text style={styles.groupHeaderTitle}>{group.title}</Text>

                  {visibleItems.map((item) => {
                    const active = isItemActive(item);
                    return (
                      <TouchableOpacity
                        key={item.id}
                        onPress={() => handleNavigate(item)}
                        style={[styles.menuItem, active && styles.menuItemActive]}
                      >
                        <View style={[styles.itemIconBox, { backgroundColor: (item.iconColor || Colors.primary) + '20' }]}>
                          <Ionicons
                            name={item.icon}
                            size={16}
                            color={active ? Colors.primary : (item.iconColor || '#fff')}
                          />
                        </View>

                        <Text style={[styles.itemLabel, active && styles.itemLabelActive]} numberOfLines={1}>
                          {item.label}
                        </Text>

                        {item.badge && (
                          <View style={[styles.badgePill, { backgroundColor: (item.badgeColor || Colors.primary) + '25', borderColor: (item.badgeColor || Colors.primary) + '60' }]}>
                            <Text style={[styles.badgeText, { color: item.badgeColor || Colors.primary }]}>
                              {item.badge}
                            </Text>
                          </View>
                        )}

                        {active && <View style={styles.activeIndicatorBar} />}
                      </TouchableOpacity>
                    );
                  })}
                </View>
              );
            })}
          </ScrollView>

          {/* Footer */}
          <View style={[styles.drawerFooter, { paddingBottom: footerPaddingBottom }]}>
            <View style={styles.footerTopRow}>
              <View style={styles.statusLiveDot} />
              <Text style={styles.footerLiveText}>NammaMayur Enterprise v2.4</Text>
            </View>

            <TouchableOpacity
              onPress={() => {
                onClose();
                if (onSignOut) onSignOut();
              }}
              style={styles.footerLogoutBtn}
              id="admin-drawer-logout-btn"
            >
              <Ionicons name="log-out-outline" size={16} color="#EF4444" />
              <Text style={styles.footerLogoutText}>Sign Out of Administrator</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Backdrop for outside click */}
        <Pressable onPress={onClose} style={styles.backdropTouchArea} accessibilityLabel="Close Menu Backdrop" />
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    flexDirection: 'row',
  },
  backdropTouchArea: {
    flex: 1,
    height: '100%',
  },
  drawerContent: {
    height: '100%',
    backgroundColor: '#101124',
    borderRightWidth: 1,
    borderRightColor: 'rgba(255, 255, 255, 0.1)',
    zIndex: 10,
    elevation: 16,
    flexDirection: 'column',
    overflow: 'hidden',
    ...Platform.select({
      web: {
        boxShadow: '4px 0 24px rgba(0, 0, 0, 0.6)',
      },
    }),
  },
  drawerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.base,
    paddingBottom: Spacing.md,
    backgroundColor: '#131326',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  headerLogo: {
    color: Colors.primary,
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md,
    letterSpacing: 0.5,
  },
  headerSubtitle: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontFamily: FontFamily.regular,
    fontSize: 10,
    marginTop: 2,
  },
  rolePill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 4,
  },
  superPill: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  superPillText: {
    color: '#EF4444',
    fontSize: 8,
    fontFamily: FontFamily.bold,
  },
  adminPill: {
    backgroundColor: 'rgba(56, 189, 248, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(56, 189, 248, 0.3)',
  },
  adminPillText: {
    color: '#38BDF8',
    fontSize: 8,
    fontFamily: FontFamily.bold,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  drawerScroll: {
    flex: 1,
    flexGrow: 1,
    flexShrink: 1,
  },
  drawerScrollContent: {
    paddingVertical: Spacing.sm,
    paddingBottom: Spacing.xl,
  },
  groupSection: {
    paddingVertical: 6,
  },
  groupSectionBorder: {
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
    marginTop: 6,
    paddingTop: 10,
  },
  groupHeaderTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: 'rgba(255, 255, 255, 0.4)',
    letterSpacing: 1.2,
    paddingHorizontal: Spacing.base,
    marginBottom: 6,
  },

  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: 9,
    position: 'relative',
    gap: 10,
  },
  menuItemActive: {
    backgroundColor: 'rgba(255, 107, 53, 0.12)',
  },
  itemIconBox: {
    width: 28,
    height: 28,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemLabel: {
    flex: 1,
    fontFamily: FontFamily.medium,
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.75)',
  },
  itemLabelActive: {
    color: '#fff',
    fontFamily: FontFamily.bold,
  },
  badgePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  badgeText: {
    fontSize: 8,
    fontFamily: FontFamily.bold,
    letterSpacing: 0.5,
  },
  activeIndicatorBar: {
    position: 'absolute',
    left: 0,
    top: 4,
    bottom: 4,
    width: 3.5,
    backgroundColor: Colors.primary,
    borderTopRightRadius: 2,
    borderBottomRightRadius: 2,
  },

  drawerFooter: {
    padding: Spacing.base,
    backgroundColor: '#131326',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  footerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 10,
  },
  statusLiveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  footerLiveText: {
    color: 'rgba(255, 255, 255, 0.4)',
    fontFamily: FontFamily.medium,
    fontSize: 10,
  },
  footerLogoutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: BorderRadius.sm,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  footerLogoutText: {
    color: '#EF4444',
    fontFamily: FontFamily.bold,
    fontSize: 11,
  },
});
