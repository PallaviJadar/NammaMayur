import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { TERMS_AND_CONDITIONS_CONTENT, LEGAL_IDENTITY } from '@fooddelivery/shared/constants/legalContent';
import GlobalBackButton from '@fooddelivery/shared/components/GlobalBackButton';

export default function TermsAndConditionsScreen() {
  const { colors, isDark } = useTheme();

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <GlobalBackButton defaultRoute="/(tabs)/account" tintColor={colors.text} />
        <View style={styles.headerTitleWrap}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Terms & Conditions</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
            Last updated: {TERMS_AND_CONDITIONS_CONTENT.lastUpdated}
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Banner Card */}
        <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.iconWrap}>
            <Ionicons name="document-text" size={28} color={Colors.primary} />
          </View>
          <Text style={[styles.summaryTitle, { color: colors.text }]}>User Agreement</Text>
          <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
            {TERMS_AND_CONDITIONS_CONTENT.summary}
          </Text>
        </View>

        {/* Sections */}
        {TERMS_AND_CONDITIONS_CONTENT.sections.map((section) => (
          <View key={section.id} style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{section.title}</Text>
            <Text style={[styles.sectionContent, { color: colors.textSecondary }]}>{section.content}</Text>
          </View>
        ))}

        {/* Legal Entity & Jurisdiction Footer */}
        <View style={[styles.footerCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.footerHeading, { color: colors.text }]}>Governing Law & Legal Entity</Text>
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            Platform Operator: {LEGAL_IDENTITY.brandName} (Developed by {LEGAL_IDENTITY.developerName})
          </Text>
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            Jurisdiction: {LEGAL_IDENTITY.jurisdictionCourt}
          </Text>
          <Text style={[styles.footerText, { color: colors.textSecondary }]}>
            Contact: {LEGAL_IDENTITY.officialSupportEmail} • {LEGAL_IDENTITY.officialPhone}
          </Text>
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
  summaryCard: {
    padding: Spacing.base,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.base,
  },
  iconWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.primary + '15',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  summaryTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, marginBottom: 6 },
  summaryText: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, lineHeight: 20 },
  sectionCard: {
    padding: Spacing.base,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.base,
  },
  sectionTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, marginBottom: 6 },
  sectionContent: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, lineHeight: 22 },
  footerCard: {
    padding: Spacing.base,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginTop: 4,
  },
  footerHeading: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, marginBottom: 6 },
  footerText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, lineHeight: 18, marginBottom: 2 },
});
