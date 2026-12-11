import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Colors, BorderRadius, Shadow } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';

export default function Card({ children, style, noPadding = false }) {
  const { colors } = useTheme();
  return (
    <View style={[
      styles.card,
      { backgroundColor: colors.card },
      !noPadding && styles.padding,
      style,
    ]}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.lg,
    ...Shadow.lg,
  },
  padding: {
    padding: 16,
  },
});
