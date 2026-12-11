import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Colors, FontFamily, FontSize, BorderRadius, Shadow } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { listenToCustomerUnreadCount } from '@fooddelivery/shared/services/notificationService';

/**
 * Reusable Global Customer Notification Bell Button
 * Realtime synchronization with Firestore customer-scoped unread count
 * Displays badge pill when unreadCount > 0
 */
export default function GlobalNotificationButton({
  style = null,
  testID = 'global-notification-btn',
}) {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user?.uid) {
      setUnreadCount(0);
      return;
    }

    const unsubscribe = listenToCustomerUnreadCount(user.uid, (count) => {
      setUnreadCount(count);
    });

    return () => unsubscribe();
  }, [user?.uid]);

  const handlePress = () => {
    Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Light);
    router.push('/notifications');
  };

  return (
    <TouchableOpacity
      onPress={handlePress}
      style={[
        styles.btn,
        {
          backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.05)',
          borderColor: colors.border,
        },
        style,
      ]}
      activeOpacity={0.75}
      testID={testID}
      id={testID}
    >
      <View style={styles.iconContainer}>
        <Ionicons name="notifications-outline" size={20} color={colors.text} />
        {unreadCount > 0 && (
          <View style={styles.badgePill}>
            <Text style={styles.badgeText}>
              {unreadCount > 99 ? '99+' : unreadCount}
            </Text>
          </View>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  btn: {
    width: 40,
    height: 40,
    borderRadius: BorderRadius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  iconContainer: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgePill: {
    position: 'absolute',
    top: -6,
    right: -8,
    backgroundColor: '#EF4444',
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    ...Shadow.xs,
  },
  badgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: '#FFFFFF',
    textAlign: 'center',
    lineHeight: 11,
  },
});
