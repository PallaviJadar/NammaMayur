import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import { TERMS_AND_CONDITIONS_CONTENT, LEGAL_IDENTITY } from '@fooddelivery/shared/constants/legalContent';

const Colors = { primary: '#FF6B35', primaryDark: '#E64A19', background: '#0F0F23', card: '#1A1A2E', border: 'rgba(255,255,255,0.08)', text: '#FFFFFF', textSecondary: 'rgba(255,255,255,0.7)' };

export default function RiderTermsScreen() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/(tabs)')} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Rider Terms & Conditions</Text>
          <Text style={styles.headerSubtitle}>Partner Fleet Agreement</Text>
        </View>
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        {/* Banner Card */}
        <View style={styles.heroCard}>
          <View style={styles.iconWrap}>
            <Ionicons name="document-text" size={32} color={Colors.primary} />
          </View>
          <Text style={styles.heroTitle}>Driver & Partner Terms</Text>
          <Text style={styles.heroDesc}>
            These terms govern your participation in the NammaMayur delivery and ride dispatch network as an independent verified driver or community rider.
          </Text>
        </View>

        {/* Sections */}
        {TERMS_AND_CONDITIONS_CONTENT.sections.map((section) => (
          <View key={section.id} style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <Text style={styles.sectionContent}>{section.content}</Text>
          </View>
        ))}

        {/* Legal Entity & Jurisdiction */}
        <View style={styles.footerCard}>
          <Text style={styles.footerHeading}>Fleet Dispatch Operations</Text>
          <Text style={styles.footerText}>Platform: {LEGAL_IDENTITY.brandName}</Text>
          <Text style={styles.footerText}>Jurisdiction: {LEGAL_IDENTITY.jurisdictionCourt}</Text>
          <Text style={styles.footerText}>Support Hotline: {LEGAL_IDENTITY.officialPhone}</Text>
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
  sectionCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 16,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: '#FFFFFF', marginBottom: 8 },
  sectionContent: { fontSize: 13, color: Colors.textSecondary, lineHeight: 22 },
  footerCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  footerHeading: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', marginBottom: 6 },
  footerText: { fontSize: 12, color: Colors.textSecondary, lineHeight: 18, marginBottom: 2 },
});
