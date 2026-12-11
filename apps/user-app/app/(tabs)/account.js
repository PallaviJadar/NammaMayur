import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import Haptics from '../../utils/haptics.js';

function MenuItem({ item }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      onPress={() => {
        if (item.route) {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          router.push(item.route);
        }
      }}
      style={[styles.menuItem, { borderBottomColor: colors.border }]}
      activeOpacity={0.7}
      id={`account-menu-${item.label.toLowerCase().replace(/[^a-z0-9]/g, '-')}`}
    >
      <View style={[styles.menuIconContainer, { backgroundColor: (item.color || Colors.textSecondary) + '15' }]}>
        <Ionicons name={item.icon} size={20} color={item.color || Colors.textSecondary} />
      </View>
      <Text style={[styles.menuLabel, { color: colors.text }]}>{item.label}</Text>
      {item.badge && (
        <View style={[styles.menuBadge, { backgroundColor: Colors.primary + '20' }]}>
          <Text style={styles.menuBadgeText}>{item.badge}</Text>
        </View>
      )}
      <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
    </TouchableOpacity>
  );
}

export default function AccountScreen() {
  const { user, logout } = useAuth();
  const { colors, isDark, toggleTheme } = useTheme();

  const menuSections = [
    {
      title: 'Account',
      items: [
        { icon: 'location-outline', label: 'My Addresses', route: '/addresses', color: '#2196F3' },
        { icon: 'heart-outline', label: 'My Favourites', route: '/page/favourites', color: Colors.error },
        { icon: 'trash-outline', label: 'Delete Account', route: '/delete-account', color: Colors.error },
      ],
    },
    {
      title: 'Promotions',
      items: [
        { icon: 'notifications-outline', label: 'Notifications', route: '/notifications', color: Colors.warning },
      ],
    },
    {
      title: 'Support',
      items: [
        { icon: 'headset-outline', label: 'Help & Customer Care', route: '/support', color: '#9C27B0' },
        { icon: 'help-circle-outline', label: 'FAQ', route: '/page/faq', color: '#00BCD4' },
      ],
    },
    {
      title: 'Legal & Safety',
      items: [
        { icon: 'shield-checkmark-outline', label: 'Privacy Policy', route: '/privacy-policy' },
        { icon: 'document-text-outline', label: 'Terms & Conditions', route: '/terms' },
        { icon: 'card-outline', label: 'Refund Policy', route: '/page/refund' },
        { icon: 'bicycle-outline', label: 'Delivery Policy', route: '/page/delivery-policy' },
        { icon: 'information-circle-outline', label: 'About Us', route: '/page/about' },
      ],
    },
  ];

  const handleLogout = async () => {
    const doLogout = async () => {
      try {
        await logout();
        router.replace('/auth/login');
      } catch (err) {
        console.error('[Account] Logout error:', err);
      }
    };

    if (Platform.OS === 'web') {
      const confirmed = typeof window !== 'undefined' && window.confirm ? window.confirm('Are you sure you want to logout?') : true;
      if (confirmed) {
        await doLogout();
      }
    } else {
      Alert.alert('Logout', 'Are you sure you want to logout?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Logout', style: 'destructive', onPress: doLogout },
      ]);
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Profile Header */}
        <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.profileHeader}>
          <TouchableOpacity
            onPress={() => safeGoBack(router, '/(tabs)')}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Go back to Home"
            id="account-back-btn"
          >
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>

          <View style={styles.avatarContainer}>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>{user?.fullName?.[0] || user?.name?.[0] || '🦚'}</Text>
            </View>
            {user ? (
              <TouchableOpacity style={styles.editAvatarBtn} activeOpacity={0.8}>
                <Ionicons name="camera" size={14} color="#fff" />
              </TouchableOpacity>
            ) : null}
          </View>
          {user ? (
            <>
              <Text style={styles.userName}>{user?.fullName || user?.name || 'NammaMayur Customer'}</Text>
              <Text style={styles.userPhone}>+91 {user?.mobileNumber || user?.phone || 'Not registered'}</Text>
              {user?.recoveryEmail || user?.email ? (
                <Text style={styles.userEmail}>{user?.recoveryEmail || user?.email}</Text>
              ) : (
                <Text style={[styles.userEmail, { opacity: 0.7 }]}>No recovery email registered</Text>
              )}
            </>
          ) : (
            <>
              <Text style={styles.userName}>Welcome to NammaMayur</Text>
              <Text style={styles.userEmail}>Sign in to access your profile & orders</Text>
              <TouchableOpacity onPress={() => router.push('/auth/login')} style={styles.walletChip} activeOpacity={0.8}>
                <Ionicons name="log-in-outline" size={16} color={Colors.primary} />
                <Text style={styles.walletChipText}>Sign In / Register</Text>
              </TouchableOpacity>
            </>
          )}
        </LinearGradient>

        {/* Dark Mode Toggle */}
        <View style={[styles.card, { backgroundColor: colors.card }]}>
          <View style={styles.darkModeRow}>
            <View style={styles.darkModeLeft}>
              <View style={[styles.menuIconContainer, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.06)' }]}>
                <Ionicons name={isDark ? 'sunny' : 'moon'} size={20} color={isDark ? Colors.warning : Colors.accent} />
              </View>
              <Text style={[styles.menuLabel, { color: colors.text }]}>Dark Mode</Text>
            </View>
            <TouchableOpacity
              onPress={() => {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                toggleTheme();
              }}
              style={[styles.toggle, isDark && styles.toggleActive]}
              activeOpacity={0.8}
              id="account-dark-mode-toggle-btn"
            >
              <View style={[styles.toggleThumb, isDark && styles.toggleThumbActive]} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Menu Sections */}
        {menuSections.map(section => {
          const visibleItems = section.items.filter(item => {
            if (!user && (item.route === '/delete-account' || item.route === '/addresses')) {
              return false;
            }
            return true;
          });
          if (visibleItems.length === 0) return null;
          return (
            <View key={section.title} style={[styles.card, { backgroundColor: colors.card }]}>
              <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>{section.title}</Text>
              {visibleItems.map(item => <MenuItem key={item.label} item={item} />)}
            </View>
          );
        })}

        {/* Logout (if authenticated) or Sign In Button (if unauthenticated) */}
        {user ? (
          <TouchableOpacity onPress={handleLogout} style={[styles.logoutBtn, { backgroundColor: colors.card }]} activeOpacity={0.8} id="account-logout-btn">
            <Ionicons name="log-out-outline" size={22} color={Colors.error} />
            <Text style={styles.logoutText}>Logout</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={() => router.push('/auth/login')} style={[styles.logoutBtn, { backgroundColor: colors.card }]} activeOpacity={0.8}>
            <Ionicons name="log-in-outline" size={22} color={Colors.primary} />
            <Text style={[styles.logoutText, { color: Colors.primary }]}>Sign In to NammaMayur</Text>
          </TouchableOpacity>
        )}

        <View style={styles.appInfo}>
          <Text style={[styles.appVersion, { color: colors.textSecondary }]}>NammaMayur v1.0.0</Text>
        </View>

        <View style={{ height: 80 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  profileHeader: {
    position: 'relative',
    alignItems: 'center', padding: Spacing.xl, paddingTop: Spacing['2xl'],
    paddingBottom: Spacing['2xl'],
  },
  backBtn: {
    position: 'absolute',
    top: Spacing.base,
    left: Spacing.base,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  avatarContainer: { position: 'relative', marginBottom: Spacing.sm },
  avatar: {
    width: 84, height: 84, borderRadius: 42,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: 'rgba(255,255,255,0.5)',
  },
  avatarText: { fontFamily: FontFamily.bold, fontSize: FontSize['4xl'], color: '#fff' },
  editAvatarBtn: {
    position: 'absolute', bottom: 0, right: 0,
    backgroundColor: Colors.primaryDark, width: 28, height: 28, borderRadius: 14,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: '#fff',
  },
  userName: { fontFamily: FontFamily.bold, fontSize: FontSize['2xl'], color: '#fff', marginBottom: 4 },
  userEmail: { fontFamily: FontFamily.regular, fontSize: FontSize.md, color: 'rgba(255,255,255,0.85)' },
  userPhone: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: 'rgba(255,255,255,0.75)', marginTop: 2 },
  walletChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 8,
    borderRadius: BorderRadius.full, marginTop: 14,
  },
  walletChipText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.primary },
  card: {
    marginHorizontal: Spacing.base, marginTop: Spacing.base,
    borderRadius: BorderRadius.lg, overflow: 'hidden', ...Shadow.sm,
  },
  darkModeRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: Spacing.base, paddingVertical: Spacing.md,
  },
  darkModeLeft: {
    flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12,
  },
  sectionTitle: {
    fontFamily: FontFamily.medium, fontSize: FontSize.xs,
    paddingHorizontal: Spacing.base, paddingTop: Spacing.md,
    paddingBottom: Spacing.sm, letterSpacing: 0.5, textTransform: 'uppercase',
  },
  menuItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: Spacing.base, paddingVertical: Spacing.md,
    borderBottomWidth: 1,
  },
  menuIconContainer: {
    width: 36, height: 36, borderRadius: 10,
    alignItems: 'center', justifyContent: 'center',
  },
  menuLabel: { flex: 1, fontFamily: FontFamily.medium, fontSize: FontSize.md },
  menuBadge: {
    paddingHorizontal: 10, paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  menuBadgeText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: Colors.primary },
  toggle: {
    width: 48, height: 28, borderRadius: 14,
    backgroundColor: Colors.border, padding: 3,
    justifyContent: 'center',
  },
  toggleActive: { backgroundColor: Colors.primary },
  toggleThumb: {
    width: 22, height: 22, borderRadius: 11,
    backgroundColor: '#fff', ...Shadow.sm,
  },
  toggleThumbActive: { transform: [{ translateX: 20 }] },
  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, marginHorizontal: Spacing.base, marginTop: Spacing.base,
    paddingVertical: Spacing.md, borderRadius: BorderRadius.lg,
    ...Shadow.sm,
  },
  logoutText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.md, color: Colors.error },
  appInfo: { alignItems: 'center', paddingVertical: Spacing.xl },
  appVersion: { fontFamily: FontFamily.regular, fontSize: FontSize.xs },
});
