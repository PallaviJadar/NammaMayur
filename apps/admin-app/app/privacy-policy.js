import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../constants/theme';
import { PRIVACY_POLICY_CONTENT, LEGAL_IDENTITY } from '@fooddelivery/shared/constants/legalContent';

export default function AdminPrivacyPolicyScreen() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/(tabs)')} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Platform Privacy & Security Policy</Text>
          <Text style={styles.headerSubtitle}>Governance & Data Protection Compliance</Text>
        </View>
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        {/* Admin Governance Banner */}
        <View style={styles.heroCard}>
          <View style={styles.iconWrap}>
            <Ionicons name="shield-checkmark" size={32} color={Colors.primary} />
          </View>
          <Text style={styles.heroTitle}>Platform Governance & Data Compliance</Text>
          <Text style={styles.heroDesc}>
            This policy outlines administrator responsibilities, data access limitations, audit trails, and customer data privacy enforcement across all NammaMayur systems.
          </Text>
        </View>

        {/* Sections */}
        {PRIVACY_POLICY_CONTENT.sections.map((section) => (
          <View key={section.id} style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            {section.description ? <Text style={styles.sectionDesc}>{section.description}</Text> : null}

            {section.points && (
              <View style={{ gap: 8 }}>
                {section.points.map((pt, idx) => (
                  <View key={idx} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                    <Ionicons name="ellipse" size={6} color={Colors.primary} style={{ marginTop: 7, marginRight: 8 }} />
                    <Text style={styles.pointText}>{pt}</Text>
                  </View>
                ))}
              </View>
            )}

            {section.items && (
              <View style={{ gap: 10 }}>
                {section.items.map((item, idx) => (
                  <View key={idx} style={styles.itemBox}>
                    <Text style={styles.itemCategory}>🔹 {item.category}</Text>
                    <Text style={styles.itemDetails}>{item.details}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ))}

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
  sectionDesc: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: 'rgba(255,255,255,0.7)', lineHeight: 20, marginBottom: 10 },
  pointText: { flex: 1, fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: 'rgba(255,255,255,0.7)', lineHeight: 20 },
  itemBox: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: BorderRadius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  itemCategory: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: '#FFFFFF', marginBottom: 4 },
  itemDetails: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.7)', lineHeight: 18 },
});
