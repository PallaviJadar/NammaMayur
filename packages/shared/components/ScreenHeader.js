import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { safeGoBack } from '../utils/navigationHelper';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../theme';

/**
 * Universal Screen Header with Safe Back Navigation
 * Standardized across Customer, Admin, and Rider apps.
 *
 * @param {Object} props
 * @param {Object} props.router - Expo router instance
 * @param {string} [props.title] - Page title
 * @param {string} [props.subtitle] - Optional subtitle / branding
 * @param {string} [props.fallbackPath='/(tabs)'] - Logical fallback route if no history
 * @param {Function} [props.onBack] - Optional custom onBack handler (defaults to safeGoBack)
 * @param {React.ReactNode} [props.rightElement] - Optional action button/icon on right
 * @param {('customer'|'admin'|'rider'|'auto')} [props.themeVariant='auto'] - UI styling variant
 * @param {Object} [props.customColors] - Optional theme color override
 * @param {Object} [props.style] - Container style override
 */
export default function ScreenHeader({
  router,
  title = '',
  subtitle = null,
  fallbackPath = '/(tabs)',
  onBack = null,
  rightElement = null,
  themeVariant = 'auto',
  customColors = null,
  style = null,
}) {
  const isDarkTheme = themeVariant === 'admin' || themeVariant === 'rider';

  const bgColor = customColors?.card || (isDarkTheme ? '#131326' : '#FFFFFF');
  const textColor = customColors?.text || (isDarkTheme ? '#FFFFFF' : '#1F2937');
  const subColor = customColors?.textSecondary || (isDarkTheme ? 'rgba(255, 255, 255, 0.6)' : '#6B7280');
  const borderColor = customColors?.border || (isDarkTheme ? 'rgba(255, 255, 255, 0.08)' : '#E5E7EB');
  const iconColor = textColor;

  const handleBackPress = () => {
    if (typeof onBack === 'function') {
      onBack();
    } else if (router) {
      safeGoBack(router, fallbackPath);
    }
  };

  return (
    <View
      style={[
        styles.headerContainer,
        {
          backgroundColor: bgColor,
          borderBottomColor: borderColor,
        },
        style,
      ]}
    >
      <View style={styles.leftSection}>
        <TouchableOpacity
          onPress={handleBackPress}
          style={styles.backButton}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          testID="screen-header-back-btn"
          id="screen-header-back-btn"
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Ionicons name="arrow-back" size={22} color={iconColor} />
        </TouchableOpacity>

        <View style={styles.titleContainer}>
          {subtitle ? <Text style={[styles.subtitle, { color: subColor }]} numberOfLines={1}>{subtitle}</Text> : null}
          <Text style={[styles.title, { color: textColor }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
      </View>

      {rightElement ? <View style={styles.rightSection}>{rightElement}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  headerContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing?.base || 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    minHeight: 56,
    zIndex: 50,
    ...Platform.select({
      web: { boxShadow: '0 2px 4px rgba(0,0,0,0.04)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 2,
      },
    }),
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(128, 128, 128, 0.08)',
  },
  titleContainer: {
    flex: 1,
    justifyContent: 'center',
  },
  title: {
    fontFamily: FontFamily?.bold || 'System',
    fontWeight: '700',
    fontSize: 16,
    letterSpacing: 0.2,
  },
  subtitle: {
    fontFamily: FontFamily?.regular || 'System',
    fontSize: 11,
    marginBottom: 1,
  },
  rightSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    minHeight: 44,
    minWidth: 44,
  },
});
