import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRiderPlatformStatus } from '../../context/PlatformStatusContext';

export default function GlobalPlatformStatusBanner({ style, compact = false }) {
  const {
    isOpen,
    formattedOpeningTime,
    formattedClosingTime,
  } = useRiderPlatformStatus();

  // If globally closed, the root layout renders the dedicated full-screen PlatformClosedScreen.
  // We return null here to adhere strictly to the "one dedicated full-screen page only" directive.
  if (!isOpen) {
    return null;
  }

  if (compact) {
    return (
      <View style={[styles.compactPill, style]}>
        <View style={styles.dot} />
        <Text style={styles.compactText}>Open • {formattedOpeningTime} - {formattedClosingTime}</Text>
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
    borderRadius: 20,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    borderColor: 'rgba(16, 185, 129, 0.3)',
    borderWidth: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
    marginRight: 6,
  },
  compactText: {
    fontWeight: 'bold',
    fontSize: 11,
    color: '#10B981',
  },
});
