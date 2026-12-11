import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Animated,
  Platform,
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNotifications } from '../../context/NotificationContext';
import { useTheme } from '../../context/ThemeContext';
import { Colors, FontFamily, FontSize, BorderRadius, Shadow } from '../../constants/theme';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

export default function InAppNotificationBanner() {
  const { activePopup, dismissPopup, handlePopupPress } = useNotifications();
  const { isDark } = useTheme();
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
          isDark ? styles.cardDark : styles.cardLight,
          isCritical && styles.cardCritical,
        ]}
        activeOpacity={0.92}
        onPress={() => handlePopupPress(activePopup)}
        id="in-app-broadcast-popup"
      >
        {/* Left Icon or Thumbnail */}
        {hasImage ? (
          <Image source={imageSource} style={styles.thumbnail} resizeMode="cover" />
        ) : (
          <View style={[styles.iconWrap, isCritical ? styles.iconWrapCritical : styles.iconWrapNormal]}>
            <Text style={styles.iconEmoji}>{activePopup.icon || (isCritical ? '🚨' : '📣')}</Text>
          </View>
        )}

        {/* Content Body */}
        <View style={styles.contentWrap}>
          <View style={styles.headerRow}>
            <Text
              style={[styles.title, isDark ? styles.titleDark : styles.titleLight]}
              numberOfLines={1}
            >
              {activePopup.title || 'NammaMayur Update'}
            </Text>
            {isCritical && (
              <View style={styles.criticalBadge}>
                <Text style={styles.criticalBadgeText}>URGENT</Text>
              </View>
            )}
          </View>

          <Text
            style={[styles.message, isDark ? styles.messageDark : styles.messageLight]}
            numberOfLines={2}
          >
            {activePopup.body || activePopup.message || ''}
          </Text>

          {activePopup.deepLink ? (
            <View style={styles.actionRow}>
              <Text style={styles.actionText}>Tap to view offer</Text>
              <Ionicons name="arrow-forward" size={12} color={Colors.primary} />
            </View>
          ) : null}
        </View>

        {/* Dismiss Button - 44x44 Touch Target */}
        <TouchableOpacity
          style={styles.closeButton}
          onPress={dismissPopup}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          accessibilityLabel="Dismiss notification"
          id="in-app-popup-dismiss-btn"
        >
          <Ionicons
            name="close"
            size={18}
            color={isDark ? 'rgba(255,255,255,0.7)' : 'rgba(0,0,0,0.6)'}
          />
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
    borderRadius: BorderRadius.lg || 16,
    paddingVertical: 12,
    paddingHorizontal: 14,
    ...Shadow.lg,
    borderWidth: 1,
  },
  cardLight: {
    backgroundColor: '#FFFFFF',
    borderColor: 'rgba(0, 0, 0, 0.08)',
    ...Platform.select({
      web: { boxShadow: '0 6px 16px rgba(0, 0, 0, 0.12)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.16,
        shadowRadius: 12,
        elevation: 8,
      },
    }),
  },
  cardDark: {
    backgroundColor: '#1E293B',
    borderColor: 'rgba(255, 255, 255, 0.12)',
    ...Platform.select({
      web: { boxShadow: '0 8px 20px rgba(0, 0, 0, 0.45)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.45,
        shadowRadius: 14,
        elevation: 10,
      },
    }),
  },
  cardCritical: {
    borderColor: '#EF4444',
    borderLeftWidth: 4,
    borderLeftColor: '#EF4444',
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  iconWrapNormal: {
    backgroundColor: Colors.primary + '18',
  },
  iconWrapCritical: {
    backgroundColor: '#EF444420',
  },
  iconEmoji: {
    fontSize: 20,
  },
  thumbnail: {
    width: 44,
    height: 44,
    borderRadius: 10,
    marginRight: 12,
    backgroundColor: '#E2E8F0',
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
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md || 14,
    flex: 1,
    marginRight: 6,
  },
  titleLight: {
    color: '#0F172A',
  },
  titleDark: {
    color: '#F8FAFC',
  },
  criticalBadge: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  criticalBadgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontFamily: FontFamily.bold,
    letterSpacing: 0.5,
  },
  message: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm || 12,
    lineHeight: 17,
  },
  messageLight: {
    color: '#475569',
  },
  messageDark: {
    color: '#94A3B8',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    gap: 4,
  },
  actionText: {
    fontFamily: FontFamily.semiBold,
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
