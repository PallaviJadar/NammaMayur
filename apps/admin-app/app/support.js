import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../constants/theme';
import { SUPPORT_CONFIG } from '@fooddelivery/shared/constants/supportConfig';
import { LEGAL_IDENTITY } from '@fooddelivery/shared/constants/legalContent';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

export default function AdminSupportScreen() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/(tabs)')} style={styles.backBtn} id="admin-support-back-btn">
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Admin Technical Help & Developer Support</Text>
          <Text style={styles.headerSubtitle}>DevXign Engineering Help Desk</Text>
        </View>
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        {/* Hero Card */}
        <View style={styles.heroCard}>
          <View style={styles.iconWrap}>
            <Ionicons name="construct" size={32} color={Colors.primary} />
          </View>
          <Text style={styles.heroTitle}>Technical Escalation & Platform Operations</Text>
          <Text style={styles.heroDesc}>
            For server errors, database synchronization questions, payment settlement reviews, or bug escalations, contact the DevXign technical engineering team.
          </Text>
        </View>

        {/* Channels */}
        <Text style={styles.sectionHeading}>Engineering Contact Channels</Text>

        <TouchableOpacity
          style={[styles.channelCard, { backgroundColor: '#3B82F615', borderColor: '#3B82F640' }]}
          onPress={() => Linking.openURL(`mailto:${LEGAL_IDENTITY.developerEmail}`)}
          activeOpacity={0.8}
        >
          <View style={[styles.channelIcon, { backgroundColor: '#3B82F6' }]}>
            <Ionicons name="code-slash" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.channelTitle}>DevXign Technical Team</Text>
            <Text style={styles.channelSub}>{LEGAL_IDENTITY.developerEmail}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#3B82F6" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.channelCard, { backgroundColor: '#25D36615', borderColor: '#25D36640' }]}
          onPress={() => Linking.openURL(SUPPORT_CONFIG.whatsappUrl)}
          activeOpacity={0.8}
        >
          <View style={[styles.channelIcon, { backgroundColor: '#25D366' }]}>
            <Ionicons name="logo-whatsapp" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.channelTitle}>Emergency Operations Chat</Text>
            <Text style={styles.channelSub}>Direct developer WhatsApp channel</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#25D366" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.channelCard, { backgroundColor: Colors.primary + '15', borderColor: Colors.primary + '40' }]}
          onPress={() => Linking.openURL(SUPPORT_CONFIG.telUrl)}
          activeOpacity={0.8}
        >
          <View style={[styles.channelIcon, { backgroundColor: Colors.primary }]}>
            <Ionicons name="call" size={24} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.channelTitle}>Platform Operations Hotline</Text>
            <Text style={styles.channelSub}>{SUPPORT_CONFIG.displayPhone}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.primary} />
        </TouchableOpacity>

        {/* Operating Base */}
        <Text style={[styles.sectionHeading, { marginTop: 16 }]}>Platform Infrastructure</Text>
        <View style={styles.infoCard}>
          <Text style={styles.infoTitle}>Cloud Database & Realtime Sync</Text>
          <Text style={styles.infoText}>Google Cloud Firestore (Mumbai asia-south1)</Text>
          <Text style={styles.infoText}>Authentication: Firebase Auth (Identity Toolkit v1)</Text>
          <Text style={styles.infoText}>Storage: Google Cloud Storage Multi-Regional</Text>
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#1E1E1E' },
  container: { flex: 1 },
  contentContainer: { padding: Spacing.base },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    backgroundColor: '#252525',
  },
  backBtn: { marginRight: 12, padding: 4 },
  headerTitleWrap: { flex: 1 },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#FFFFFF' },
  headerSubtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.7)', marginTop: 1 },
  heroCard: {
    backgroundColor: '#2A2A2A',
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    marginBottom: Spacing.base,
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
  heroTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#FFFFFF', marginBottom: 6 },
  heroDesc: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: 'rgba(255,255,255,0.7)', textAlign: 'center', lineHeight: 20 },
  sectionHeading: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#FFFFFF', marginBottom: 10 },
  channelCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: BorderRadius.md,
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
  channelTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#FFFFFF' },
  channelSub: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  infoCard: {
    backgroundColor: '#2A2A2A',
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 6,
  },
  infoTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#FFFFFF', marginBottom: 4 },
  infoText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.7)' },
});
