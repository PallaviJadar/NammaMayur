import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Colors, FontFamily, FontSize, BorderRadius } from '../../constants/theme';

export default function Badge({ 
  label, 
  color = Colors.primary, 
  textColor = '#fff',
  size = 'sm',
  style 
}) {
  return (
    <View style={[styles.badge, { backgroundColor: color }, style]}>
      <Text style={[styles.text, { color: textColor, fontSize: size === 'xs' ? 9 : 11 }]}>
        {label}
      </Text>
    </View>
  );
}

export function NotificationBadge({ count }) {
  if (!count || count === 0) return null;
  return (
    <View style={styles.notifBadge}>
      <Text style={styles.notifText}>{count > 99 ? '99+' : count}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
    alignSelf: 'flex-start',
  },
  text: {
    fontFamily: FontFamily.semiBold,
    letterSpacing: 0.2,
  },
  notifBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: Colors.error,
    borderRadius: BorderRadius.full,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
  },
  notifText: {
    color: '#fff',
    fontSize: 10,
    fontFamily: FontFamily.bold,
  },
});
