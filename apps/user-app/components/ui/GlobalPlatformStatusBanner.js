import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { usePlatformStatus } from '../../context/PlatformStatusContext';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';

export default function GlobalPlatformStatusBanner({ style, compact = false }) {
  const {
    isOpen,
    formattedOpeningTime,
    formattedClosingTime,
  } = usePlatformStatus();

  // If globally closed, the root layout renders the dedicated full-screen PlatformClosedScreen.
  // We return null here to adhere strictly to the "one dedicated full-screen page only" directive.
  if (!isOpen) {
    return null;
  }

  if (compact) {
    return (
      <View style={[styles.compactPill, { backgroundColor: 'rgba(21, 128, 61, 0.12)', borderColor: 'rgba(21, 128, 61, 0.3)' }, style]}>
        <View style={[styles.dot, { backgroundColor: '#15803D' }]} />
        <Text style={[styles.compactText, { color: '#15803D' }]}>Open • {formattedOpeningTime} - {formattedClosingTime}</Text>
      </View>
    );
  }

  return null;
}

const styles = StyleSheet.create({
  compactPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full || 20,
    borderWidth: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    marginRight: 6,
  },
  compactText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
  },
});
