import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../constants/theme';
import { TERMS_AND_CONDITIONS_CONTENT, LEGAL_IDENTITY } from '@fooddelivery/shared/constants/legalContent';

export default function AdminTermsScreen() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/(tabs)')} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Terms & Conditions</Text>
          <Text style={styles.headerSubtitle}>Platform Agreement & Operator Rules</Text>
        </View>
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        {/* Banner Card */}
        <View style={styles.heroCard}>
          <View style={styles.iconWrap}>
            <Ionicons name="document-text" size={32} color={Colors.primary} />
          </View>
          <Text style={styles.heroTitle}>Platform Terms & Operating Rules</Text>
          <Text style={styles.heroDesc}>
            These rules govern merchant relationships, order lifecycle state machines, driver dispatch agreements, and customer privacy protections across NammaMayur.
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
          <Text style={styles.footerHeading}>Platform Legal Entity</Text>
          <Text style={styles.footerText}>Operator: {LEGAL_IDENTITY.brandName} ({LEGAL_IDENTITY.developerName})</Text>
          <Text style={styles.footerText}>Jurisdiction: {LEGAL_IDENTITY.jurisdictionCourt}</Text>
          <Text style={styles.footerText}>Developer Email: {LEGAL_IDENTITY.developerEmail}</Text>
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
  sectionCard: {
    backgroundColor: '#2A2A2A',
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginBottom: Spacing.base,
  },
  sectionTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#FFFFFF', marginBottom: 8 },
  sectionContent: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: 'rgba(255,255,255,0.7)', lineHeight: 22 },
  footerCard: {
    backgroundColor: '#2A2A2A',
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  footerHeading: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#FFFFFF', marginBottom: 6 },
  footerText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.7)', lineHeight: 18, marginBottom: 2 },
});
