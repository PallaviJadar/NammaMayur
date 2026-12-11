import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Animated,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNotifications } from '../../context/NotificationContext';

const Colors = {
  primary: '#FF6B35',
  bgDark: '#1A1A2E',
  borderDark: '#2A2A4E',
  critical: '#F44336',
  success: '#4CAF50',
};

const FF = {
  regular: 'Poppins_400Regular',
  medium: 'Poppins_500Medium',
  semiBold: 'Poppins_600SemiBold',
  bold: 'Poppins_700Bold',
};

export default function InAppNotificationBanner() {
  const { activePopup, dismissPopup, handlePopupPress } = useNotifications();
  const insets = useSafeAreaInsets();

  const translateY = useRef(new Animated.Value(-120)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (activePopup) {
      Animated.parallel([
        Animated.spring(translateY, {
          toValue: 0,
          friction: 8,
          tension: 50,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 250,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateY, {
          toValue: -120,
          duration: 200,
          useNativeDriver: Platform.OS !== 'web',
        }),
        Animated.timing(opacity, {
          toValue: 0,
          duration: 200,
          useNativeDriver: Platform.OS !== 'web',
        }),
      ]).start();
    }
  }, [activePopup]);

  if (!activePopup) return null;

  const isCritical = (activePopup.priority || '').toUpperCase() === 'CRITICAL';
  const hasImage = !!(activePopup.imageUrl || activePopup.image);
  const imageSource = hasImage ? { uri: activePopup.imageUrl || activePopup.image } : null;

  const topOffset = Platform.OS === 'web' ? 20 : Math.max(insets.top + 8, 44);

  return (
    <Animated.View
      style={[
        styles.container,
        {
          top: topOffset,
          opacity,
          transform: [{ translateY }],
        },
      ]}
      pointerEvents="box-none"
    >
      <TouchableOpacity
        style={[
          styles.card,
          isCritical && styles.cardCritical,
        ]}
        activeOpacity={0.92}
        onPress={() => handlePopupPress(activePopup)}
        id="rider-in-app-popup"
      >
        {/* Left Icon or Thumbnail */}
        {hasImage ? (
          <Image source={imageSource} style={styles.thumbnail} resizeMode="cover" />
        ) : (
          <View style={[styles.iconWrap, isCritical ? styles.iconWrapCritical : styles.iconWrapNormal]}>
            <Text style={styles.iconEmoji}>{activePopup.icon || (isCritical ? '🚨' : '🛵')}</Text>
          </View>
        )}

        {/* Content Body */}
        <View style={styles.contentWrap}>
          <View style={styles.headerRow}>
            <Text style={styles.title} numberOfLines={1}>
              {activePopup.title || 'Rider Notification'}
            </Text>
            {isCritical && (
              <View style={styles.criticalBadge}>
                <Text style={styles.criticalBadgeText}>URGENT</Text>
              </View>
            )}
          </View>

          <Text style={styles.message} numberOfLines={2}>
            {activePopup.body || activePopup.message || ''}
          </Text>

          {activePopup.orderId || activePopup.deepLink ? (
            <View style={styles.actionRow}>
              <Text style={styles.actionText}>
                {activePopup.orderId ? 'Tap to view task' : 'Tap to view details'}
              </Text>
              <Ionicons name="arrow-forward" size={12} color={Colors.primary} />
            </View>
          ) : null}
        </View>

        {/* Dismiss Button - Min 44x44 Touch Target */}
        <TouchableOpacity
          style={styles.closeButton}
          onPress={dismissPopup}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityLabel="Dismiss notification"
          id="rider-in-app-popup-dismiss-btn"
        >
          <Ionicons name="close" size={20} color="rgba(255,255,255,0.7)" />
        </TouchableOpacity>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 99999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    pointerEvents: 'box-none',
  },
  card: {
    width: '100%',
    maxWidth: 540,
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: '#1A1A2E',
    borderColor: '#2A2A4E',
    borderWidth: 1.5,
    ...Platform.select({
      web: { boxShadow: '0 8px 20px rgba(0, 0, 0, 0.5)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.5,
        shadowRadius: 14,
        elevation: 10,
      },
    }),
  },
  cardCritical: {
    borderColor: '#F44336',
    borderLeftWidth: 4,
    borderLeftColor: '#F44336',
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  iconWrapNormal: {
    backgroundColor: 'rgba(255, 107, 53, 0.2)',
  },
  iconWrapCritical: {
    backgroundColor: 'rgba(244, 67, 54, 0.25)',
  },
  iconEmoji: {
    fontSize: 22,
  },
  thumbnail: {
    width: 44,
    height: 44,
    borderRadius: 10,
    marginRight: 12,
    backgroundColor: '#2A2A4E',
  },
  contentWrap: {
    flex: 1,
    paddingRight: 6,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  title: {
    fontFamily: FF.bold,
    fontSize: 14,
    color: '#FFFFFF',
    flex: 1,
    marginRight: 6,
  },
  criticalBadge: {
    backgroundColor: '#F44336',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  criticalBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontFamily: FF.bold,
    letterSpacing: 0.5,
  },
  message: {
    fontFamily: FF.regular,
    fontSize: 12,
    color: '#D1D5DB',
    lineHeight: 17,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  actionText: {
    fontFamily: FF.semiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  closeButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 4,
  },
});
