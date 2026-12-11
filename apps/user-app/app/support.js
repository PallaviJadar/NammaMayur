import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { SUPPORT_CONFIG } from '@fooddelivery/shared/constants/supportConfig';
import { LEGAL_IDENTITY } from '@fooddelivery/shared/constants/legalContent';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import GlobalBackButton from '@fooddelivery/shared/components/GlobalBackButton';
import Haptics from '../utils/haptics.js';

export default function SupportScreen() {
  const { colors, isDark } = useTheme();

  const handleCall = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Linking.openURL(SUPPORT_CONFIG.telUrl);
  };

  const handleWhatsApp = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    Linking.openURL(SUPPORT_CONFIG.whatsappUrl);
  };

  const handleEmail = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    Linking.openURL(SUPPORT_CONFIG.mailtoUrl);
  };

  const handleGoHome = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.replace('/(tabs)');
  };

  const handleGoBack = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    safeGoBack(router, '/(tabs)/account');
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <GlobalBackButton defaultRoute="/(tabs)/account" tintColor={colors.text} />
        <View style={styles.headerTitleWrap}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Help & Support</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
            We're here to help {SUPPORT_CONFIG.operatingHours}
          </Text>
        </View>
        <TouchableOpacity
          onPress={handleGoHome}
          style={[styles.headerHomeBtn, { backgroundColor: colors.border + '40' }]}
          activeOpacity={0.7}
          accessibilityLabel="Go to Home"
          id="support-header-home-btn"
        >
          <Ionicons name="home-outline" size={18} color={colors.text} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Quick Contact Hero Card */}
        <View style={[styles.heroCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.headsetIconWrap}>
            <Ionicons name="headset" size={32} color={Colors.primary} />
          </View>
          <Text style={[styles.heroTitle, { color: colors.text }]}>NammaMayur Customer Care</Text>
          <Text style={[styles.heroDesc, { color: colors.textSecondary }]}>
            Have an issue with your food order, grocery request, or taxi ride? Connect directly with our local support team in Rabkavi-Banhatti.
          </Text>
          <View style={styles.hoursBadge}>
            <Ionicons name="time-outline" size={14} color={Colors.primary} />
            <Text style={styles.hoursText}>{SUPPORT_CONFIG.operatingHours}</Text>
          </View>
        </View>

        {/* Primary Contact Channels */}
        <Text style={[styles.sectionHeading, { color: colors.text }]}>Instant Support Channels</Text>

        <TouchableOpacity
          style={[styles.channelCard, { backgroundColor: '#25D366' + '15', borderColor: '#25D366' + '40' }]}
          onPress={handleWhatsApp}
          activeOpacity={0.8}
          id="support-whatsapp-btn"
        >
          <View style={[styles.channelIcon, { backgroundColor: '#25D366' }]}>
            <Ionicons name="logo-whatsapp" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[styles.channelTitle, { color: colors.text }]}>WhatsApp Chat Support</Text>
            <Text style={[styles.channelSub, { color: colors.textSecondary }]}>Fastest response time (under 2 minutes)</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#25D366" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.channelCard, { backgroundColor: Colors.primary + '15', borderColor: Colors.primary + '40' }]}
          onPress={handleCall}
          activeOpacity={0.8}
          id="support-call-btn"
        >
          <View style={[styles.channelIcon, { backgroundColor: Colors.primary }]}>
            <Ionicons name="call" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[styles.channelTitle, { color: colors.text }]}>Direct Telephone Hotline</Text>
            <Text style={[styles.channelSub, { color: colors.textSecondary }]}>{SUPPORT_CONFIG.displayPhone}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.primary} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.channelCard, { backgroundColor: '#3B82F6' + '15', borderColor: '#3B82F6' + '40' }]}
          onPress={handleEmail}
          activeOpacity={0.8}
          id="support-email-btn"
        >
          <View style={[styles.channelIcon, { backgroundColor: '#3B82F6' }]}>
            <Ionicons name="mail" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[styles.channelTitle, { color: colors.text }]}>Email Support Desk</Text>
            <Text style={[styles.channelSub, { color: colors.textSecondary }]}>{SUPPORT_CONFIG.email}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#3B82F6" />
        </TouchableOpacity>

        {/* Navigation Action Buttons */}
        <View style={styles.navActionsRow}>
          <TouchableOpacity
            onPress={handleGoHome}
            style={[styles.navActionBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            activeOpacity={0.8}
            id="support-go-home-btn"
          >
            <Ionicons name="home-outline" size={18} color={Colors.primary} />
            <Text style={[styles.navActionText, { color: colors.text }]}>Go to Home</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleGoBack}
            style={[styles.navActionBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            activeOpacity={0.8}
            id="support-back-prev-btn"
          >
            <Ionicons name="arrow-back-outline" size={18} color={colors.textSecondary} />
            <Text style={[styles.navActionText, { color: colors.text }]}>Back to Previous</Text>
          </TouchableOpacity>
        </View>

        {/* Local Office Information */}
        <Text style={[styles.sectionHeading, { color: colors.text, marginTop: Spacing.base }]}>Office & Operating Base</Text>
        <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.infoRow}>
            <Ionicons name="location-outline" size={20} color={Colors.primary} style={{ marginRight: 10 }} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.infoLabel, { color: colors.text }]}>Physical Hub</Text>
              <Text style={[styles.infoValue, { color: colors.textSecondary }]}>{LEGAL_IDENTITY.operatingAddress}</Text>
            </View>
          </View>
          <View style={styles.infoRow}>
            <Ionicons name="code-slash-outline" size={20} color={Colors.primary} style={{ marginRight: 10 }} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.infoLabel, { color: colors.text }]}>Technology Developer</Text>
              <Text style={[styles.infoValue, { color: colors.textSecondary }]}>{LEGAL_IDENTITY.developerName} ({LEGAL_IDENTITY.developerWebsite})</Text>
            </View>
          </View>
        </View>

        {/* Quick Links */}
        <Text style={[styles.sectionHeading, { color: colors.text, marginTop: Spacing.base }]}>Helpful Resources & Policies</Text>
        <View style={[styles.linksCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <TouchableOpacity
            style={[styles.linkRow, { borderBottomColor: colors.border }]}
            onPress={() => router.push('/page/faq')}
            id="support-link-faq"
          >
            <Ionicons name="help-circle-outline" size={20} color={Colors.primary} style={{ marginRight: 10 }} />
            <Text style={[styles.linkText, { color: colors.text }]}>Frequently Asked Questions (FAQ)</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.linkRow, { borderBottomColor: colors.border }]}
            onPress={() => router.push('/page/refund')}
            id="support-link-refund"
          >
            <Ionicons name="card-outline" size={20} color={Colors.primary} style={{ marginRight: 10 }} />
            <Text style={[styles.linkText, { color: colors.text }]}>Refund & Cancellation Policy</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.linkRow, { borderBottomColor: colors.border }]}
            onPress={() => router.push('/privacy-policy')}
            id="support-link-privacy"
          >
            <Ionicons name="shield-checkmark-outline" size={20} color={Colors.primary} style={{ marginRight: 10 }} />
            <Text style={[styles.linkText, { color: colors.text }]}>Privacy & Data Protection Policy</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.linkRow, { borderBottomColor: colors.border }]}
            onPress={() => router.push('/terms')}
            id="support-link-terms"
          >
            <Ionicons name="document-text-outline" size={20} color={Colors.primary} style={{ marginRight: 10 }} />
            <Text style={[styles.linkText, { color: colors.text }]}>Terms & Conditions</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.linkRow, { borderBottomColor: colors.border }]}
            onPress={() => router.push('/page/delivery-policy')}
            id="support-link-delivery"
          >
            <Ionicons name="bicycle-outline" size={20} color={Colors.primary} style={{ marginRight: 10 }} />
            <Text style={[styles.linkText, { color: colors.text }]}>Delivery Policy & SLAs</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.linkRow}
            onPress={() => router.push('/page/about')}
            id="support-link-about"
          >
            <Ionicons name="information-circle-outline" size={20} color={Colors.primary} style={{ marginRight: 10 }} />
            <Text style={[styles.linkText, { color: colors.text }]}>About NammaMayur</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  container: { flex: 1 },
  contentContainer: { padding: Spacing.base },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  headerTitleWrap: { flex: 1, marginLeft: 8 },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg },
  headerSubtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, marginTop: 1 },
  headerHomeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    padding: Spacing.base,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: Spacing.base,
  },
  headsetIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.primary + '15',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  heroTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, marginBottom: 6 },
  heroDesc: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, textAlign: 'center', lineHeight: 20, marginBottom: 12 },
  hoursBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary + '15',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  hoursText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.primary },
  sectionHeading: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, marginBottom: 10 },
  channelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: 10,
  },
  channelIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  channelTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  channelSub: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, marginTop: 2 },
  navActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
    marginBottom: 12,
  },
  navActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    gap: 8,
  },
  navActionText: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.xs,
  },
  infoCard: {
    padding: Spacing.base,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    gap: 12,
  },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start' },
  infoLabel: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm },
  infoValue: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, lineHeight: 18, marginTop: 2 },
  linksCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
  },
  linkText: { flex: 1, fontFamily: FontFamily.medium, fontSize: FontSize.sm },
});
