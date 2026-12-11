import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, BorderRadius, Shadow } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import { useCart } from '../../context/CartContext';

/**
 * Reusable Global Customer Cart Button
 * Synchronized in real-time with CartContext
 * Displays badge count representing SUM(quantity) of all cart items
 */
export default function GlobalCartButton({
  variant = 'header', // 'header' | 'floating' | 'inline'
  style = null,
  showLabel = false,
  testID = 'global-cart-btn',
}) {
  const { totalItems, grandTotal } = useCart();
  const { colors, isDark } = useTheme();

  const handlePress = () => {
    router.push('/cart');
  };

  if (variant === 'floating') {
    return (
      <TouchableOpacity
        onPress={handlePress}
        style={[
          styles.floatingBtn,
          { backgroundColor: Colors.primary },
          Shadow.lg,
          style,
        ]}
        activeOpacity={0.88}
        testID={testID}
        id={testID}
      >
        <Ionicons name="cart" size={22} color="#fff" />
        {totalItems > 0 && (
          <View style={styles.floatingBadge}>
            <Text style={styles.floatingBadgeText}>
              {totalItems > 99 ? '99+' : totalItems}
            </Text>
          </View>
        )}
        {showLabel && (
          <Text style={styles.floatingLabel}>
            Cart {totalItems > 0 ? `• ₹${grandTotal}` : ''}
          </Text>
        )}
      </TouchableOpacity>
    );
  }

  // Header / Standard Variant
  return (
    <TouchableOpacity
      onPress={handlePress}
      hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
      style={[
        styles.headerBtn,
        { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : '#F3F4F6', borderColor: isDark ? 'rgba(255,255,255,0.12)' : '#E5E7EB' },
        style,
      ]}
      activeOpacity={0.75}
      testID={testID}
      id={testID}
    >
      <View style={styles.iconContainer}>
        <Ionicons name="cart-outline" size={19} color={colors.text} />
        {totalItems > 0 && (
          <View style={styles.badgePill}>
            <Text style={styles.badgeText}>
              {totalItems > 99 ? '99+' : totalItems}
            </Text>
          </View>
        )}
      </View>
      {showLabel && (
        <Text style={[styles.headerLabel, { color: colors.text }]}>
          Cart
        </Text>
      )}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  headerBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    flexDirection: 'row',
    borderWidth: 1,
  },
  iconContainer: {
    position: 'relative',
    justifyContent: 'center',
    alignItems: 'center',
    width: 22,
    height: 22,
  },
  badgePill: {
    position: 'absolute',
    top: -5,
    right: -7,
    backgroundColor: '#15803D',
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
    borderWidth: 1.2,
    borderColor: '#fff',
  },
  badgeText: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 8.5,
    textAlign: 'center',
    lineHeight: 11,
  },
  headerLabel: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.xs,
    marginLeft: 6,
  },
  floatingBtn: {
    position: 'absolute',
    bottom: 24,
    right: 20,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: 56,
    height: 56,
    borderRadius: 28,
    zIndex: 9999,
  },
  floatingBadge: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#fff',
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  floatingBadgeText: {
    color: Colors.primary,
    fontFamily: FontFamily.bold,
    fontSize: 10,
  },
  floatingLabel: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    marginLeft: 8,
  },
});
