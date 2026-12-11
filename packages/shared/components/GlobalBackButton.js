import React from 'react';
import { TouchableOpacity, Text, StyleSheet, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router as defaultRouter } from 'expo-router';
import { safeGoBack } from '../utils/navigationHelper';
import { Colors, FontFamily, FontSize } from '../theme';

/**
 * Global Standard Back Button Component
 * Standardized across Customer, Admin, and Rider apps.
 *
 * @param {Object} props
 * @param {Object} [props.router] - Expo router instance (defaults to expo-router singleton)
 * @param {string} [props.fallback='/(tabs)'] - Logical parent fallback path
 * @param {string} [props.label] - Optional text label beside the arrow
 * @param {Function} [props.onPress] - Custom back handler override
 * @param {string} [props.color] - Custom icon and label color
 * @param {string} [props.iconName='arrow-back'] - Ionicons icon name
 * @param {number} [props.size=22] - Icon size
 * @param {boolean} [props.disabled=false] - Disabled state
 * @param {('customer'|'admin'|'rider'|'auto')} [props.themeVariant='auto'] - UI theme variant
 * @param {Object} [props.style] - Custom container style
 * @param {string} [props.testID='global-back-btn'] - Test ID
 * @param {string} [props.id='global-back-btn'] - HTML DOM ID
 */
export default function GlobalBackButton({
  router = null,
  fallback = '/(tabs)',
  label = null,
  onPress = null,
  color = null,
  iconName = 'arrow-back',
  size = 22,
  disabled = false,
  themeVariant = 'auto',
  style = null,
  testID = 'global-back-btn',
  id = 'global-back-btn',
}) {
  const activeRouter = router || defaultRouter;
  const isDarkTheme = themeVariant === 'admin' || themeVariant === 'rider';

  const defaultColor = color || (isDarkTheme ? '#FFFFFF' : '#1F2937');

  const handlePress = () => {
    if (disabled) return;
    if (typeof onPress === 'function') {
      onPress();
    } else if (activeRouter) {
      safeGoBack(activeRouter, fallback);
    }
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      disabled={disabled}
      activeOpacity={0.7}
      style={[
        styles.buttonContainer,
        label ? styles.buttonWithLabel : styles.buttonCircle,
        isDarkTheme && styles.buttonDark,
        disabled && styles.buttonDisabled,
        style,
      ]}
      accessibilityRole="button"
      accessibilityLabel={label ? `Go back to ${label}` : 'Go back'}
      testID={testID}
      id={id}
      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
    >
      <Ionicons name={iconName} size={size} color={defaultColor} />
      {label ? <Text style={[styles.labelText, { color: defaultColor }]}>{label}</Text> : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  buttonContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 44,
    minHeight: 44,
  },
  buttonCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(128, 128, 128, 0.08)',
  },
  buttonWithLabel: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 22,
    backgroundColor: 'rgba(128, 128, 128, 0.08)',
  },
  buttonDark: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  labelText: {
    fontFamily: FontFamily?.semiBold || 'System',
    fontWeight: '600',
    fontSize: FontSize?.sm || 13,
  },
});
