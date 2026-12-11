import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Platform, TextInput
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { PRIVACY_POLICY_CONTENT, LEGAL_IDENTITY } from '@fooddelivery/shared/constants/legalContent';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import GlobalBackButton from '@fooddelivery/shared/components/GlobalBackButton';

export default function PrivacyPolicyScreen() {
  const { colors, isDark } = useTheme();
  const [searchQuery, setSearchQuery] = useState('');

  const filteredSections = PRIVACY_POLICY_CONTENT.sections.filter(sec =>
    sec.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (sec.description && sec.description.toLowerCase().includes(searchQuery.toLowerCase())) ||
    (sec.items && sec.items.some(it => it.category.toLowerCase().includes(searchQuery.toLowerCase()) || it.details.toLowerCase().includes(searchQuery.toLowerCase())))
  );

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <GlobalBackButton defaultRoute="/(tabs)/account" tintColor={colors.text} />
        <View style={styles.headerTitleWrap}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Privacy Policy</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
            Last updated: {PRIVACY_POLICY_CONTENT.lastUpdated}
          </Text>
        </View>
        <TouchableOpacity
          onPress={() => Linking.openURL(PRIVACY_POLICY_CONTENT.sections.find(s => s.id === 'account_deletion')?.externalUrl || 'https://your-portfolio-demo.web.app/privacy.html')}
          style={[styles.webIconBtn, { backgroundColor: Colors.primary + '15' }]}
          accessibilityLabel="Open in Web Browser"
        >
          <Ionicons name="globe-outline" size={20} color={Colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Banner Summary Card */}
        <View style={[styles.summaryCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.shieldIconWrap}>
            <Ionicons name="shield-checkmark" size={28} color={Colors.primary} />
          </View>
          <Text style={[styles.summaryTitle, { color: colors.text }]}>Your Privacy at {LEGAL_IDENTITY.brandName}</Text>
          <Text style={[styles.summaryText, { color: colors.textSecondary }]}>
            {PRIVACY_POLICY_CONTENT.summary}
          </Text>
          <View style={styles.metaRow}>
            <View style={styles.metaPill}>
              <Ionicons name="lock-closed-outline" size={13} color={Colors.primary} />
              <Text style={styles.metaPillText}>Encrypted Transit (TLS 1.3)</Text>
            </View>
            <View style={styles.metaPill}>
              <Ionicons name="trash-bin-outline" size={13} color={Colors.primary} />
              <Text style={styles.metaPillText}>Deletion on Demand</Text>
            </View>
          </View>
        </View>

        {/* Search Bar */}
        <View style={[styles.searchWrap, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Ionicons name="search-outline" size={18} color={colors.textSecondary} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search data categories, retention..."
            placeholderTextColor={colors.textLight || '#9CA3AF'}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>

        {/* Sections */}
        {filteredSections.map((section, idx) => (
          <View key={section.id} style={[styles.sectionCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>{section.title}</Text>
            {section.description ? (
              <Text style={[styles.sectionDesc, { color: colors.textSecondary }]}>{section.description}</Text>
            ) : null}

            {/* Category Items */}
            {section.items && (
              <View style={styles.itemsWrap}>
                {section.items.map((item, iIdx) => (
                  <View key={iIdx} style={[styles.itemBox, { backgroundColor: isDark ? '#1C241E' : '#F9FAF9', borderColor: colors.border }]}>
                    <View style={styles.itemHeader}>
                      <Ionicons name="checkmark-circle" size={16} color={Colors.primary} />
                      <Text style={[styles.itemCategory, { color: colors.text }]}>{item.category}</Text>
                    </View>
                    <Text style={[styles.itemDetails, { color: colors.textSecondary }]}>
                      <Text style={{ fontWeight: '700', color: colors.text }}>Collected: </Text>
                      {item.details}
                    </Text>
                    <Text style={[styles.itemPurpose, { color: Colors.primary }]}>
                      <Text style={{ fontWeight: '700', color: colors.text }}>Purpose: </Text>
                      {item.purpose}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* Bullet Points */}
            {section.points && (
              <View style={styles.pointsWrap}>
                {section.points.map((pt, pIdx) => (
                  <View key={pIdx} style={styles.pointRow}>
                    <Ionicons name="ellipse" size={6} color={Colors.primary} style={{ marginTop: 7, marginRight: 8 }} />
                    <Text style={[styles.pointText, { color: colors.textSecondary }]}>{pt}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Third-Party Partners */}
            {section.partners && (
              <View style={styles.partnersWrap}>
                {section.partners.map((partner, pIdx) => (
                  <View key={pIdx} style={[styles.partnerBox, { backgroundColor: isDark ? '#1C241E' : '#F9FAF9', borderColor: colors.border }]}>
                    <Text style={[styles.partnerName, { color: colors.text }]}>{partner.name}</Text>
                    <Text style={[styles.partnerServices, { color: colors.textSecondary }]}>
                      <Text style={{ fontWeight: '600' }}>Services: </Text>{partner.services}
                    </Text>
                    <Text style={[styles.partnerPurpose, { color: colors.textSecondary }]}>
                      <Text style={{ fontWeight: '600' }}>Purpose: </Text>{partner.purpose}
                    </Text>
                  </View>
                ))}
              </View>
            )}

            {/* Contact Details */}
            {section.contact && (
              <View style={[styles.contactBox, { backgroundColor: Colors.primary + '10', borderColor: Colors.primary + '30' }]}>
                <Text style={[styles.contactName, { color: colors.text }]}>{section.contact.company}</Text>
                <Text style={[styles.contactRow, { color: colors.textSecondary }]}>
                  <Text style={{ fontWeight: '600' }}>Developer: </Text>{section.contact.developer}
                </Text>
                <TouchableOpacity onPress={() => Linking.openURL(`mailto:${section.contact.email}`)}>
                  <Text style={[styles.contactLink, { color: Colors.primary }]}>
                    📧 {section.contact.email}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => Linking.openURL(`tel:${section.contact.phone.replace(/[^0-9+]/g, '')}`)}>
                  <Text style={[styles.contactLink, { color: Colors.primary }]}>
                    📞 {section.contact.phone}
                  </Text>
                </TouchableOpacity>
                <Text style={[styles.contactRow, { color: colors.textSecondary }]}>
                  📍 {section.contact.address}
                </Text>
                <Text style={[styles.contactRow, { color: colors.textSecondary }]}>
                  🕒 Support Hours: {section.contact.hours}
                </Text>
              </View>
            )}
          </View>
        ))}

        {/* Account Deletion Quick Action */}
        <TouchableOpacity
          style={[styles.deleteActionCard, { backgroundColor: Colors.error + '10', borderColor: Colors.error + '30' }]}
          onPress={() => router.push('/delete-account')}
        >
          <View style={styles.deleteActionContent}>
            <Ionicons name="trash-outline" size={24} color={Colors.error} />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.deleteActionTitle}>Want to delete your account?</Text>
              <Text style={styles.deleteActionDesc}>You can permanently delete your personal profile and data anytime.</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={Colors.error} />
          </View>
        </TouchableOpacity>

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
  webIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryCard: {
    padding: Spacing.base,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.base,
  },
  shieldIconWrap: {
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
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary + '15',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  metaPillText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.primary },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    height: 44,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginBottom: Spacing.base,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
  },
  sectionCard: {
    padding: Spacing.base,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.base,
  },
  sectionTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, marginBottom: 6 },
  sectionDesc: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, lineHeight: 20, marginBottom: 10 },
  itemsWrap: { gap: 10 },
  itemBox: {
    padding: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  itemHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 },
  itemCategory: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm },
  itemDetails: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, lineHeight: 18, marginBottom: 4 },
  itemPurpose: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, lineHeight: 18 },
  pointsWrap: { gap: 8 },
  pointRow: { flexDirection: 'row', alignItems: 'flex-start' },
  pointText: { flex: 1, fontFamily: FontFamily.regular, fontSize: FontSize.sm, lineHeight: 20 },
  partnersWrap: { gap: 10 },
  partnerBox: {
    padding: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
  },
  partnerName: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, marginBottom: 4 },
  partnerServices: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, marginBottom: 2 },
  partnerPurpose: { fontFamily: FontFamily.regular, fontSize: FontSize.xs },
  contactBox: {
    padding: 14,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    marginTop: 6,
  },
  contactName: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, marginBottom: 6 },
  contactRow: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, marginBottom: 4 },
  contactLink: { fontFamily: FontFamily.semiBold, fontSize: FontSize.xs, marginBottom: 6 },
  deleteActionCard: {
    padding: 14,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginTop: 4,
  },
  deleteActionContent: { flexDirection: 'row', alignItems: 'center' },
  deleteActionTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.error },
  deleteActionDesc: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.error, marginTop: 2 },
});
