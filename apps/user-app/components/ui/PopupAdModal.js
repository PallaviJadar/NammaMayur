import React, { useState, useEffect, useRef } from 'react';
import {
  Modal,
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Animated,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import {
  listenToActivePopupAds,
  recordPopupAdImpression,
  recordPopupAdClick,
} from '@fooddelivery/shared/services/promotionService';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

// In-memory set for once_per_session tracking across screen mounts in the same app lifecycle
const sessionDismissedPopupIds = new Set();

export default function PopupAdModal({
  screenName = 'home',
  serviceType = 'ALL',
  userId = null,
  enabled = true,
}) {
  const router = useRouter();
  const [activeAd, setActiveAd] = useState(null);
  const [visible, setVisible] = useState(false);
  const scaleAnim = useRef(new Animated.Value(0.85)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const recordedImpressionIdsRef = useRef(new Set());
  const currentShowingAdIdRef = useRef(null);

  useEffect(() => {
    if (!enabled) return;
    let isMounted = true;

    let timerId = null;

    const unsubscribe = listenToActivePopupAds(screenName, serviceType, async (popupAds) => {
      if (!isMounted) return;
      if (!popupAds || popupAds.length === 0) {
        currentShowingAdIdRef.current = null;
        if (isMounted) {
          setActiveAd(null);
          setVisible(false);
        }
        return;
      }

      // Find the highest priority eligible ad
      for (const ad of popupAds) {
        const isEligible = await checkAdEligibility(ad, userId);
        if (!isMounted) return;
        if (isEligible) {
          // If already displaying this exact ad, do not re-animate or re-record
          if (currentShowingAdIdRef.current === ad.id) {
            break;
          }

          currentShowingAdIdRef.current = ad.id;
          const delaySeconds = Math.max(0, Number(ad.delaySeconds || ad.triggerDelaySeconds || 0));

          const triggerEntrance = () => {
            if (!isMounted) return;
            setActiveAd(ad);
            setVisible(true);

            // Animate entrance
            scaleAnim.setValue(0.85);
            fadeAnim.setValue(0);
            Animated.parallel([
              Animated.spring(scaleAnim, {
                toValue: 1,
                friction: 7,
                tension: 40,
                useNativeDriver: Platform.OS !== 'web',
              }),
              Animated.timing(fadeAnim, {
                toValue: 1,
                duration: 250,
                useNativeDriver: Platform.OS !== 'web',
              }),
            ]).start();
          };

          if (delaySeconds > 0) {
            timerId = setTimeout(triggerEntrance, delaySeconds * 1000);
          } else {
            triggerEntrance();
          }

          // Safe, deduplicated impression recording
          if (!recordedImpressionIdsRef.current.has(ad.id)) {
            recordedImpressionIdsRef.current.add(ad.id);
            try {
              recordPopupAdImpression(ad.id).catch(err => {
                console.warn('[PopupAdModal] impression notice:', err?.message);
              });
            } catch (err) {
              console.warn('[PopupAdModal] impression warning:', err?.message);
            }
          }
          break; // Show only the highest priority eligible ad
        }
      }
    });

    return () => {
      isMounted = false;
      if (timerId) clearTimeout(timerId);
      unsubscribe();
    };
  }, [screenName, serviceType, userId, enabled]);

  async function checkAdEligibility(ad, uid) {
    try {
      const adId = ad.id;
      const freq = ad.frequency || ad.displayFrequency || 'once_per_day';
      const cooldownHours = Number(ad.cooldownHours || 0);

      // ALWAYS check session dismissal first!
      // Once dismissed or claimed in the current runtime session, never pop up again in this session.
      if (sessionDismissedPopupIds.has(adId)) {
        return false;
      }

      // If frequency is every_visit / every_refresh, allow once per fresh page load/refresh
      if (freq === 'every_visit' || freq === 'every_refresh' || freq === 'always') {
        return true;
      }

      const now = Date.now();

      // Check once_per_session
      if (freq === 'once_per_session') {
        return true;
      }

      // Check once_per_user
      if (freq === 'once_per_user') {
        const userKey = `nm_popup_seen_user_${uid || 'anon'}_${adId}`;
        const seen = await AsyncStorage.getItem(userKey);
        if (seen === '1') return false;
      }

      // Check once_per_day
      if (freq === 'once_per_day') {
        const dayKey = `nm_popup_seen_day_${adId}`;
        const lastSeenStr = await AsyncStorage.getItem(dayKey);
        if (lastSeenStr) {
          const lastSeen = parseInt(lastSeenStr, 10);
          if (now - lastSeen < 24 * 60 * 60 * 1000) {
            return false;
          }
        }
      }

      // Cooldown check for all frequencies if cooldownHours specified
      if (cooldownHours > 0) {
        const cooldownKey = `nm_popup_cooldown_${adId}`;
        const lastSeenStr = await AsyncStorage.getItem(cooldownKey);
        if (lastSeenStr) {
          const lastSeen = parseInt(lastSeenStr, 10);
          if (now - lastSeen < cooldownHours * 60 * 60 * 1000) {
            return false;
          }
        }
      }

      return true;
    } catch (e) {
      console.warn('[PopupAdModal] Eligibility check error:', e);
      return true;
    }
  }

  const handleDismiss = async () => {
    if (!activeAd) return;
    const adToDismiss = activeAd;
    sessionDismissedPopupIds.add(adToDismiss.id);
    currentShowingAdIdRef.current = null;
    setVisible(false);
    setActiveAd(null);

    try {
      const now = Date.now();
      const freq = adToDismiss.frequency || 'once_per_day';

      if (freq === 'once_per_user') {
        await AsyncStorage.setItem(`nm_popup_seen_user_${userId || 'anon'}_${adToDismiss.id}`, '1');
      } else if (freq === 'once_per_day') {
        await AsyncStorage.setItem(`nm_popup_seen_day_${adToDismiss.id}`, String(now));
      }

      if (adToDismiss.cooldownHours) {
        await AsyncStorage.setItem(`nm_popup_cooldown_${adToDismiss.id}`, String(now));
      }
    } catch (e) {
      // safe ignore
    }
  };

  const handleAction = async () => {
    if (!activeAd) return;
    const adToDismiss = activeAd;
    const target = adToDismiss.ctaAction || adToDismiss.targetRoute || adToDismiss.ctaLink;

    // Immediately mark as dismissed in session and close modal
    sessionDismissedPopupIds.add(adToDismiss.id);
    currentShowingAdIdRef.current = null;
    setVisible(false);
    setActiveAd(null);

    // Track click asynchronously
    try {
      recordPopupAdClick(adToDismiss.id).catch(err => {
        console.warn('[PopupAdModal] click tracking notice:', err?.message);
      });
    } catch (e) {}

    // Persist seen state
    try {
      const now = Date.now();
      const freq = adToDismiss.frequency || 'once_per_day';
      if (freq === 'once_per_user') {
        await AsyncStorage.setItem(`nm_popup_seen_user_${userId || 'anon'}_${adToDismiss.id}`, '1');
      } else if (freq === 'once_per_day') {
        await AsyncStorage.setItem(`nm_popup_seen_day_${adToDismiss.id}`, String(now));
      }
      if (adToDismiss.cooldownHours) {
        await AsyncStorage.setItem(`nm_popup_cooldown_${adToDismiss.id}`, String(now));
      }
    } catch (e) {}

    // Navigate cleanly to destination target route
    if (target) {
      try {
        if (target.startsWith('/')) {
          router.push(target);
        } else if (target === 'cart') {
          router.push('/cart');
        } else if (target === 'food' || target === 'restaurants') {
          router.push('/restaurants');
        } else if (target === 'grocery') {
          router.push('/grocery');
        } else if (target === 'shops') {
          router.push('/shops');
        } else {
          router.push(target);
        }
      } catch (err) {
        console.warn('[PopupAdModal] Navigation error:', err);
      }
    }
  };

  if (!visible || !activeAd) return null;

  return (
    <Modal
      transparent
      visible={visible}
      animationType="none"
      onRequestClose={handleDismiss}
    >
      <View style={styles.backdrop}>
        <Animated.View
          style={[
            styles.modalContainer,
            {
              transform: [{ scale: scaleAnim }],
              opacity: fadeAnim,
            },
          ]}
        >
          {/* Close Button */}
          <TouchableOpacity
            style={styles.closeBtn}
            onPress={handleDismiss}
            activeOpacity={0.8}
            accessibilityLabel="Close Advertisement"
          >
            <Ionicons name="close" size={20} color="#FFFFFF" />
          </TouchableOpacity>

          {/* Banner Image */}
          {(activeAd.imageUrl || activeAd.image) ? (
            <Image
              source={{ uri: activeAd.imageUrl || activeAd.image }}
              style={styles.adImage}
              resizeMode="cover"
            />
          ) : (
            <View style={styles.adImagePlaceholder}>
              <Ionicons name="gift" size={48} color="#FF6B00" />
            </View>
          )}

          {/* Content Body */}
          <View style={styles.contentContainer}>
            {activeAd.badgeText ? (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{activeAd.badgeText.toUpperCase()}</Text>
              </View>
            ) : null}

            <Text style={styles.title}>{activeAd.title || activeAd.name || 'Special Promotion'}</Text>

            {activeAd.subtitle ? (
              <Text style={styles.subtitle}>{activeAd.subtitle}</Text>
            ) : null}

            {(activeAd.description || activeAd.body) ? (
              <Text style={styles.description} numberOfLines={3}>
                {activeAd.description || activeAd.body}
              </Text>
            ) : null}

            {/* CTA Button */}
            <TouchableOpacity
              style={styles.ctaButton}
              onPress={handleAction}
              activeOpacity={0.85}
            >
              <Text style={styles.ctaButtonText}>
                {activeAd.ctaText || 'Check It Out'}
              </Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" style={{ marginLeft: 6 }} />
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    zIndex: 9999,
  },
  modalContainer: {
    width: Math.min(SCREEN_WIDTH - 40, 380),
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    overflow: 'hidden',
    ...Platform.select({
      web: { boxShadow: '0 10px 25px rgba(0,0,0,0.35)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.35,
        shadowRadius: 20,
        elevation: 15,
      },
    }),
  },
  closeBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    zIndex: 10,
    backgroundColor: 'rgba(0,0,0,0.55)',
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adImage: {
    width: '100%',
    height: 180,
    backgroundColor: '#F3F4F6',
  },
  adImagePlaceholder: {
    width: '100%',
    height: 140,
    backgroundColor: '#FFF7ED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentContainer: {
    padding: 20,
    alignItems: 'center',
  },
  badge: {
    backgroundColor: '#FFECE0',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    marginBottom: 8,
  },
  badgeText: {
    color: '#FF6B00',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 4,
  },
  subtitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FF6B00',
    textAlign: 'center',
    marginBottom: 8,
  },
  description: {
    fontSize: 13,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 18,
  },
  ctaButton: {
    backgroundColor: '#FF6B00',
    paddingVertical: 14,
    paddingHorizontal: 28,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    ...Platform.select({
      web: { boxShadow: '0 4px 12px rgba(255, 107, 0, 0.25)' },
      default: {
        shadowColor: '#FF6B00',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 4,
      },
    }),
  },
  ctaButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
