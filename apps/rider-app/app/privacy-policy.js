import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import { PRIVACY_POLICY_CONTENT, LEGAL_IDENTITY } from '@fooddelivery/shared/constants/legalContent';

const Colors = { primary: '#FF6B35', primaryDark: '#E64A19', background: '#0F0F23', card: '#1A1A2E', border: 'rgba(255,255,255,0.08)', text: '#FFFFFF', textSecondary: 'rgba(255,255,255,0.7)' };

export default function RiderPrivacyPolicyScreen() {
  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/(tabs)')} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Rider Privacy Policy</Text>
          <Text style={styles.headerSubtitle}>Fleet & Telemetry Data Protection</Text>
        </View>
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        {/* Telemetry Disclosure Banner */}
        <View style={styles.heroCard}>
          <View style={styles.iconWrap}>
            <Ionicons name="navigate-circle" size={32} color={Colors.primary} />
          </View>
          <Text style={styles.heroTitle}>Rider Location & Privacy Notice</Text>
          <Text style={styles.heroDesc}>
            As a registered delivery rider or driver on NammaMayur, your GPS telemetry is accessed solely during active shifts to match nearby orders, compute travel distance, and update the ordering customer on delivery progress.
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

        {/* Delete Rider Account Shortcut */}
        <TouchableOpacity style={styles.deleteCard} onPress={() => router.push('/delete-account')}>
          <Ionicons name="trash-outline" size={24} color="#EF4444" />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={styles.deleteTitle}>Want to delete your Rider account?</Text>
            <Text style={styles.deleteDesc}>Permanently remove your driver profile and vehicle registration.</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#EF4444" />
        </TouchableOpacity>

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
  sectionDesc: { fontSize: 13, color: Colors.textSecondary, lineHeight: 20, marginBottom: 10 },
  pointText: { flex: 1, fontSize: 13, color: Colors.textSecondary, lineHeight: 20 },
  itemBox: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  itemCategory: { fontSize: 13, fontWeight: '600', color: '#FFFFFF', marginBottom: 4 },
  itemDetails: { fontSize: 12, color: Colors.textSecondary, lineHeight: 18 },
  deleteCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#EF4444' + '15',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#EF4444' + '30',
  },
  deleteTitle: { fontSize: 13, fontWeight: '700', color: '#EF4444' },
  deleteDesc: { fontSize: 11, color: '#EF4444', marginTop: 2 },
});
