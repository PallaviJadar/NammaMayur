/**
 * BlurWrapper — safe cross-platform blur.
 * On web, BlurView renders but may show a plain background.
 * This wrapper prevents crashes by providing a fallback View on web.
 */
import React from 'react';
import { View, Platform } from 'react-native';

let BlurView = null;
try {
  BlurView = require('expo-blur').BlurView;
} catch (_) {}

export default function BlurWrapper({ intensity = 60, style, children, fallbackColor = 'rgba(0,0,0,0.35)' }) {
  if (Platform.OS === 'web' || !BlurView) {
    return (
      <View style={[{ backgroundColor: fallbackColor }, style]}>
        {children}
      </View>
    );
  }
  return (
    <BlurView intensity={intensity} tint="dark" style={style}>
      {children}
    </BlurView>
  );
}
