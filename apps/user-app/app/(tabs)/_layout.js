import React, { useRef } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Platform } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, FontFamily, Shadow } from '../../constants/theme';
import { useCart } from '../../context/CartContext';
import { useTheme } from '../../context/ThemeContext';

const TAB_CONFIG = [
  { name: 'index',   label: 'Home',      icon: 'home-outline',      iconActive: 'home' },
  { name: 'taxi',    label: 'Rides',     icon: 'car-sport-outline', iconActive: 'car-sport' },
  { name: 'orders',  label: 'My Orders', icon: 'receipt-outline',   iconActive: 'receipt' },
  { name: 'offers',  label: 'Offers',    icon: 'pricetag-outline',  iconActive: 'pricetag' },
  { name: 'account', label: 'Account',   icon: 'person-outline',    iconActive: 'person' },
];

// Each tab item is its own component so hooks are always called at the top level
function TabItem({ route, focused, onPress, totalItems, colors }) {
  const scaleAnim = useRef(new Animated.Value(1)).current;
  const config = TAB_CONFIG.find((c) => c.name === route.name);

  if (!config) return null;

  const handlePress = () => {
    Animated.sequence([
      Animated.spring(scaleAnim, { toValue: 0.85, useNativeDriver: Platform.OS !== 'web', speed: 50 }),
      Animated.spring(scaleAnim, { toValue: 1,    useNativeDriver: Platform.OS !== 'web', speed: 20, bounciness: 15 }),
    ]).start();
    onPress();
  };

  return (
    <TouchableOpacity
      key={route.key || route.name}
      onPress={handlePress}
      style={styles.tabItem}
      activeOpacity={0.7}
    >
      <Animated.View style={[
        styles.tabInner,
        { transform: [{ scale: scaleAnim }] },
        focused && styles.tabInnerActive,
      ]}>
        <View style={{ position: 'relative' }}>
          <Ionicons
            name={focused ? config.iconActive : config.icon}
            size={22}
            color={focused ? Colors.primary : colors.textSecondary}
          />
          {config.name === 'orders' && totalItems > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{totalItems > 99 ? '99+' : totalItems}</Text>
            </View>
          )}
        </View>
        <Text style={[
          styles.tabLabel,
          { color: focused ? Colors.primary : colors.textSecondary },
          focused && styles.tabLabelActive,
        ]}>
          {config.label}
        </Text>
      </Animated.View>
    </TouchableOpacity>
  );
}

function CustomTabBar({ state, descriptors, navigation }) {
  const insets = useSafeAreaInsets();
  const { totalItems } = useCart();
  const { colors } = useTheme();

  return (
    <View style={[
      styles.tabBarContainer,
      { paddingBottom: insets.bottom || 8, backgroundColor: colors.card },
      Shadow.lg,
    ]}>
      {state.routes.map((route, index) => (
        <TabItem
          key={route.key || route.name}
          route={route}
          focused={state.index === index}
          onPress={() => navigation.navigate(route.name)}
          totalItems={totalItems}
          colors={colors}
        />
      ))}
    </View>
  );
}

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="taxi" />
      <Tabs.Screen name="orders" />
      <Tabs.Screen name="offers" />
      <Tabs.Screen name="account" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBarContainer: {
    flexDirection: 'row',
    paddingTop: 8,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    ...Platform.select({
      web: { boxShadow: '0 -2px 10px rgba(0,0,0,0.08)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: -2 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        elevation: 10,
      },
    }),
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabInner: {
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    gap: 2,
  },
  tabInnerActive: { backgroundColor: 'rgba(21,128,61,0.12)' },
  tabLabel: { fontFamily: FontFamily.medium, fontSize: 10, marginTop: 2 },
  tabLabelActive: { fontFamily: FontFamily.semiBold },
  badge: {
    position: 'absolute', top: -6, right: -8,
    backgroundColor: Colors.error, borderRadius: 10,
    minWidth: 16, height: 16,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3,
  },
  badgeText: { color: '#fff', fontSize: 9, fontFamily: FontFamily.bold },
});
