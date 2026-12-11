import React from 'react';
import { View, Text, StyleSheet, Platform } from 'react-native';
import GlobalBackButton from './GlobalBackButton';
import { Colors, FontFamily, FontSize, Spacing } from '../theme';

/**
 * Universal Global Screen Header
 * Standardized across Customer, Admin, and Rider apps.
 *
 * @param {Object} props
 * @param {Object} [props.router] - Expo router instance
 * @param {string} props.title - Screen title
 * @param {string} [props.subtitle] - Optional subtitle / breadcrumb
 * @param {string} [props.fallback='/(tabs)'] - Logical parent fallback path
 * @param {Function} [props.onBack] - Custom back handler override
 * @param {React.ReactNode} [props.rightElement] - Action button or right-aligned component
 * @param {('customer'|'admin'|'rider'|'auto')} [props.themeVariant='auto'] - UI styling variant
 * @param {Object} [props.customColors] - Custom color overrides
 * @param {Object} [props.style] - Custom header style
 */
export default function GlobalScreenHeader({
  router = null,
  title = '',
  subtitle = null,
  fallback = '/(tabs)',
  fallbackPath = null, // Backward compatibility alias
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

  const resolvedFallback = fallbackPath || fallback;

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
        <GlobalBackButton
          router={router}
          fallback={resolvedFallback}
          onPress={onBack}
          themeVariant={themeVariant}
          color={textColor}
          testID="global-screen-header-back-btn"
          id="global-screen-header-back-btn"
        />

        <View style={styles.titleContainer}>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: subColor }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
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
