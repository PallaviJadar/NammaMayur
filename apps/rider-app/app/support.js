import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { SUPPORT_CONFIG } from '@fooddelivery/shared/constants/supportConfig';
import { LEGAL_IDENTITY } from '@fooddelivery/shared/constants/legalContent';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

const Colors = {
  primary: '#FF6B35',
  primaryDark: '#E64A19',
  background: '#0F0F23',
  card: '#1A1A2E',
  border: 'rgba(255,255,255,0.08)',
  text: '#FFFFFF',
  textSecondary: 'rgba(255,255,255,0.7)',
  accent: '#3B82F6',
  success: '#10B981',
};

export default function RiderSupportScreen() {
  const handleCall = () => {
    Linking.openURL(SUPPORT_CONFIG.telUrl);
  };

  const handleWhatsApp = () => {
    Linking.openURL(SUPPORT_CONFIG.whatsappUrl);
  };

  const handleEmail = () => {
    Linking.openURL(SUPPORT_CONFIG.mailtoUrl);
  };

  const handleGoHome = () => {
    router.replace('/(tabs)');
  };

  const handleGoBack = () => {
    safeGoBack(router, '/(tabs)/profile');
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={handleGoBack} style={styles.backBtn} accessibilityLabel="Go back" id="rider-support-back-btn">
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Help & Fleet Support</Text>
          <Text style={styles.headerSubtitle}>Control Room & Dispatch Helpline</Text>
        </View>
        <TouchableOpacity onPress={handleGoHome} style={styles.homeBtn} accessibilityLabel="Go to Home" id="rider-support-home-btn">
          <Ionicons name="home-outline" size={20} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        {/* Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.iconWrap}>
            <Ionicons name="headset" size={32} color={Colors.primary} />
          </View>
          <Text style={styles.heroTitle}>Fleet Dispatch Help Desk</Text>
          <Text style={styles.heroDesc}>
            Need assistance with a live delivery handover, customer route navigation, merchant prep delay, or payout query? Connect directly with the operations control team.
          </Text>
          <View style={styles.hoursBadge}>
            <Ionicons name="time-outline" size={14} color={Colors.primary} />
            <Text style={styles.hoursText}>{SUPPORT_CONFIG.operatingHours}</Text>
          </View>
        </View>

        {/* Contact Channels */}
        <Text style={styles.sectionHeading}>Instant Dispatch Channels</Text>

        <TouchableOpacity
          style={[styles.channelCard, { backgroundColor: '#25D366' + '15', borderColor: '#25D366' + '40' }]}
          onPress={handleWhatsApp}
          activeOpacity={0.8}
          id="rider-support-whatsapp-btn"
        >
          <View style={[styles.channelIcon, { backgroundColor: '#25D366' }]}>
            <Ionicons name="logo-whatsapp" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.channelTitle}>Rider WhatsApp Helpline</Text>
            <Text style={styles.channelSub}>Instant dispatch team chat (fastest)</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#25D366" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.channelCard, { backgroundColor: Colors.primary + '15', borderColor: Colors.primary + '40' }]}
          onPress={handleCall}
          activeOpacity={0.8}
          id="rider-support-call-btn"
        >
          <View style={[styles.channelIcon, { backgroundColor: Colors.primary }]}>
            <Ionicons name="call" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.channelTitle}>Direct Control Room Call</Text>
            <Text style={styles.channelSub}>{SUPPORT_CONFIG.displayPhone}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.primary} />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.channelCard, { backgroundColor: '#3B82F6' + '15', borderColor: '#3B82F6' + '40' }]}
          onPress={handleEmail}
          activeOpacity={0.8}
          id="rider-support-email-btn"
        >
          <View style={[styles.channelIcon, { backgroundColor: '#3B82F6' }]}>
            <Ionicons name="mail" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.channelTitle}>Email Fleet Desk</Text>
            <Text style={styles.channelSub}>{SUPPORT_CONFIG.email}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#3B82F6" />
        </TouchableOpacity>

        {/* Quick Navigation Action Buttons */}
        <View style={styles.navActionsRow}>
          <TouchableOpacity
            onPress={handleGoHome}
            style={styles.navActionBtn}
            activeOpacity={0.8}
            id="rider-support-home-action-btn"
          >
            <Ionicons name="home-outline" size={18} color={Colors.primary} />
            <Text style={styles.navActionText}>Go to Home</Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={handleGoBack}
            style={styles.navActionBtn}
            activeOpacity={0.8}
            id="rider-support-back-action-btn"
          >
            <Ionicons name="arrow-back-outline" size={18} color={Colors.textSecondary} />
            <Text style={styles.navActionText}>Back to Profile</Text>
          </TouchableOpacity>
        </View>

        {/* Operating Base */}
        <Text style={[styles.sectionHeading, { marginTop: 16 }]}>Operating Hub Location</Text>
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>Local Operations Hub</Text>
          <Text style={styles.infoText}>{LEGAL_IDENTITY.operatingAddress}</Text>
          <Text style={styles.infoHours}>🕒 Support Hours: {SUPPORT_CONFIG.operatingHours}</Text>
        </View>

        {/* Policies & Compliance */}
        <Text style={[styles.sectionHeading, { marginTop: 16 }]}>Rider Legal & Policies</Text>
        <View style={styles.linksCard}>
          <TouchableOpacity
            style={styles.linkRow}
            onPress={() => router.push('/privacy-policy')}
            id="rider-support-privacy-btn"
          >
            <Ionicons name="shield-checkmark-outline" size={20} color={Colors.success} style={{ marginRight: 10 }} />
            <Text style={styles.linkText}>Rider Privacy & Data Policy</Text>
            <Ionicons name="chevron-forward" size={16} color={Colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.linkRow}
            onPress={() => router.push('/terms')}
            id="rider-support-terms-btn"
          >
            <Ionicons name="document-text-outline" size={20} color={Colors.primary} style={{ marginRight: 10 }} />
            <Text style={styles.linkText}>Fleet Terms & Operational Guidelines</Text>
            <Ionicons name="chevron-forward" size={16} color={Colors.textSecondary} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.linkRow, { borderBottomWidth: 0 }]}
            onPress={() => router.push('/delete-account')}
            id="rider-support-delete-acc-btn"
          >
            <Ionicons name="trash-outline" size={20} color="#EF4444" style={{ marginRight: 10 }} />
            <Text style={[styles.linkText, { color: '#EF4444' }]}>Delete Rider Account</Text>
            <Ionicons name="chevron-forward" size={16} color={Colors.textSecondary} />
          </TouchableOpacity>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: Colors.background },
  container: { flex: 1 },
  contentContainer: { padding: 16 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: { marginRight: 12, padding: 4 },
  headerTitleWrap: { flex: 1 },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#FFFFFF' },
  headerSubtitle: { fontSize: 12, color: Colors.textSecondary, marginTop: 1 },
  homeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: 'center',
    marginBottom: 16,
  },
  iconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: Colors.primary + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  heroTitle: { fontSize: 16, fontWeight: '700', color: '#FFFFFF', marginBottom: 6 },
  heroDesc: { fontSize: 13, color: Colors.textSecondary, textAlign: 'center', lineHeight: 20 },
  hoursBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary + '15',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 12,
  },
  hoursText: { fontSize: 12, fontWeight: '600', color: Colors.primary },
  sectionHeading: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', marginBottom: 10 },
  channelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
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
  channelTitle: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  channelSub: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  navActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
    marginBottom: 16,
  },
  navActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 8,
  },
  navActionText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  infoCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 6,
  },
  infoTitle: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  infoText: { fontSize: 12, color: Colors.textSecondary, lineHeight: 18 },
  infoHours: { fontSize: 12, color: Colors.primary, fontWeight: '600', marginTop: 4 },
  linksCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  linkText: { flex: 1, fontSize: 13, fontWeight: '600', color: '#FFFFFF' },
});
