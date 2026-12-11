import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Linking,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../context/ThemeContext';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { SUPPORT_CONFIG } from '@fooddelivery/shared/constants/supportConfig';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import Haptics from '../../utils/haptics.js';
import { Toast } from './Toast';

export default function ErrorSupportScreen({
  title = 'Something went wrong',
  message = "We couldn't load this page right now. Please try again or contact NammaMayur Support if the problem continues.",
  errorCode,
  onRetry,
  onBack,
  onHome,
  showBack = true,
  icon = 'alert-circle-outline',
  iconColor = '#15803D',
  iconBg = '#DCFCE7',
  fullScreen = true,
}) {
  const { colors } = useTheme();

  const handleBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (onBack) {
      onBack();
    } else {
      safeGoBack(router, '/(tabs)');
    }
  };

  const handleHome = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (onHome) {
      onHome();
    } else {
      router.replace('/(tabs)');
    }
  };

  const handleRetry = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (onRetry) {
      onRetry();
    } else {
      handleHome();
    }
  };

  const handleEmailSupport = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const url = SUPPORT_CONFIG.mailtoUrl;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported || Platform.OS === 'web') {
        await Linking.openURL(url);
      } else {
        Toast.info(`Support Email: ${SUPPORT_CONFIG.email}`);
      }
    } catch (e) {
      if (Platform.OS === 'web') {
        window.location.href = url;
      } else {
        Toast.info(`Support Email: ${SUPPORT_CONFIG.email}`);
      }
    }
  };

  const handleCallSupport = async () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const url = SUPPORT_CONFIG.telUrl;
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported || Platform.OS === 'web') {
        await Linking.openURL(url);
      } else {
        Toast.info(`Support Phone: ${SUPPORT_CONFIG.displayPhone}`);
      }
    } catch (e) {
      if (Platform.OS === 'web') {
        window.location.href = url;
      } else {
        Toast.info(`Support Phone: ${SUPPORT_CONFIG.displayPhone}`);
      }
    }
  };

  const content = (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      <View style={styles.containerInner}>
        {/* ─── 1. ERROR HERO CARD ────────────────────────────────────── */}
        <View style={[styles.heroCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
          <View style={[styles.iconCircle, { backgroundColor: iconBg }]}>
            <Ionicons name={icon} size={36} color={iconColor} />
          </View>
          <Text style={[styles.heroTitle, { color: colors.text }]}>{title}</Text>
          <Text style={[styles.heroMessage, { color: colors.textSecondary }]}>{message}</Text>

          {errorCode ? (
            <View style={styles.errorCodePill}>
              <Text style={styles.errorCodeText}>Ref: {errorCode}</Text>
            </View>
          ) : null}
        </View>

        {/* ─── 2. PRIMARY & SECONDARY ACTION BUTTONS ──────────────────── */}
        <View style={styles.actionsWrap}>
          {onRetry ? (
            <>
              <TouchableOpacity
                onPress={handleRetry}
                style={styles.primaryBtn}
                activeOpacity={0.85}
                id="error-retry-btn"
              >
                <LinearGradient
                  colors={['#15803D', '#166534']}
                  style={styles.gradientBtn}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  <Ionicons name="refresh" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Try Again</Text>
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleHome}
                style={[styles.secondaryBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                activeOpacity={0.8}
                id="error-home-btn"
              >
                <Ionicons name="home-outline" size={18} color={colors.text} />
                <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Go to Home</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              <TouchableOpacity
                onPress={handleHome}
                style={styles.primaryBtn}
                activeOpacity={0.85}
                id="error-home-btn"
              >
                <LinearGradient
                  colors={['#15803D', '#166534']}
                  style={styles.gradientBtn}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  <Ionicons name="home" size={18} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>Go to Home</Text>
                </LinearGradient>
              </TouchableOpacity>

              {showBack && (
                <TouchableOpacity
                  onPress={handleBack}
                  style={[styles.secondaryBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                  activeOpacity={0.8}
                  id="error-back-btn"
                >
                  <Ionicons name="arrow-back-outline" size={18} color={colors.text} />
                  <Text style={[styles.secondaryBtnText, { color: colors.text }]}>Back to Previous Page</Text>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>

        {/* ─── 3. NEED HELP? CONTACT SUPPORT CARD ─────────────────────── */}
        <View style={[styles.supportCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
          <View style={styles.supportHeader}>
            <View style={styles.supportIconWrap}>
              <Ionicons name="headset" size={20} color="#15803D" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.supportTitle, { color: colors.text }]}>{SUPPORT_CONFIG.supportName}</Text>
              <Text style={[styles.supportSub, { color: colors.textSecondary }]}>
                {SUPPORT_CONFIG.operatingHours}
              </Text>
            </View>
          </View>

          <View style={[styles.supportDivider, { backgroundColor: colors.border }]} />

          {/* Email Support Row */}
          <TouchableOpacity
            onPress={handleEmailSupport}
            style={[styles.contactRow, { borderColor: colors.border }]}
            activeOpacity={0.7}
            id="support-email-btn"
          >
            <View style={[styles.contactIconCircle, { backgroundColor: '#F0FDF4' }]}>
              <Ionicons name="mail" size={18} color="#15803D" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.contactLabel, { color: colors.textSecondary }]}>Email Support</Text>
              <Text style={[styles.contactValue, { color: colors.text }]} numberOfLines={1}>
                {SUPPORT_CONFIG.email}
              </Text>
            </View>
            <View style={styles.actionPill}>
              <Text style={styles.actionPillText}>Send Mail</Text>
              <Ionicons name="chevron-forward" size={12} color="#15803D" />
            </View>
          </TouchableOpacity>

          {/* Call Helpline Row */}
          <TouchableOpacity
            onPress={handleCallSupport}
            style={[styles.contactRow, { borderColor: colors.border }]}
            activeOpacity={0.7}
            id="support-phone-btn"
          >
            <View style={[styles.contactIconCircle, { backgroundColor: '#EFF6FF' }]}>
              <Ionicons name="call" size={18} color="#2563EB" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.contactLabel, { color: colors.textSecondary }]}>Helpline Phone</Text>
              <Text style={[styles.contactValue, { color: colors.text }]}>
                {SUPPORT_CONFIG.displayPhone}
              </Text>
            </View>
            <View style={[styles.actionPill, { backgroundColor: '#EFF6FF' }]}>
              <Text style={[styles.actionPillText, { color: '#2563EB' }]}>Call Now</Text>
              <Ionicons name="chevron-forward" size={12} color="#2563EB" />
            </View>
          </TouchableOpacity>
        </View>
      </View>
    </ScrollView>
  );

  if (!fullScreen) {
    return <View style={[styles.container, { backgroundColor: colors.background }]}>{content}</View>;
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {showBack && (
        <View style={[styles.topBar, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.topBackBtn}
            activeOpacity={0.7}
            id="error-screen-top-back-btn"
          >
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.topBarTitle, { color: colors.text }]}>NammaMayur Support</Text>
          <View style={{ width: 40 }} />
        </View>
      )}
      {content}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    ...Shadow.sm,
  },
  topBackBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    flex: 1,
    textAlign: 'center',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md,
  },
  scrollContent: {
    flexGrow: 1,
    padding: Spacing.base,
    justifyContent: 'center',
    alignItems: 'center',
  },
  containerInner: {
    width: '100%',
    maxWidth: 440,
    gap: Spacing.md,
  },
  heroCard: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  heroTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xl,
    textAlign: 'center',
    marginBottom: Spacing.xs,
  },
  heroMessage: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    textAlign: 'center',
    lineHeight: 20,
  },
  errorCodePill: {
    marginTop: Spacing.md,
    backgroundColor: 'rgba(0,0,0,0.04)',
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  errorCodeText: {
    fontFamily: FontFamily.medium,
    fontSize: 10,
    color: Colors.textSecondary,
    letterSpacing: 0.5,
  },
  actionsWrap: {
    gap: Spacing.sm,
  },
  primaryBtn: {
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    ...Shadow.sm,
  },
  gradientBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  primaryBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#FFFFFF',
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
  },
  secondaryBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  supportCard: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.base,
    borderWidth: 1,
    gap: Spacing.sm,
  },
  supportHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  supportIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  supportSub: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    marginTop: 1,
  },
  supportDivider: {
    height: 1,
    marginVertical: 2,
  },
  contactRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.xs,
  },
  contactIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contactLabel: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
  },
  contactValue: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.xs,
    marginTop: 1,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  actionPillText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: '#15803D',
  },
});
