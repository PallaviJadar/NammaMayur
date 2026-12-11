import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Linking, Platform } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { SUPPORT_CONFIG } from '@fooddelivery/shared/constants/supportConfig';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

const Colors = {
  primary: '#FF6B35',
  background: '#0F0F23',
  card: '#1A1A2E',
  border: 'rgba(255,255,255,0.08)',
  text: '#FFFFFF',
  textSecondary: 'rgba(255,255,255,0.7)',
};

export default function RiderNotFoundScreen() {
  const handleHome = () => {
    router.replace('/(tabs)');
  };

  const handleBack = () => {
    safeGoBack(router, '/(tabs)');
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <Ionicons name="compass-outline" size={48} color={Colors.primary} />
        </View>

        <Text style={styles.title}>Page Not Found</Text>
        <Text style={styles.subtitle}>
          The screen or resource you are looking for is unavailable or moved. Let's get you back to fleet dispatch.
        </Text>

        <View style={styles.codePill}>
          <Text style={styles.codeText}>Ref: 404_RIDER_NOT_FOUND</Text>
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity onPress={handleHome} style={styles.primaryBtn} activeOpacity={0.85}>
            <Ionicons name="home" size={18} color="#FFFFFF" />
            <Text style={styles.primaryBtnText}>Go to Home</Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={handleBack} style={styles.secondaryBtn} activeOpacity={0.8}>
            <Ionicons name="arrow-back-outline" size={18} color="#FFFFFF" />
            <Text style={styles.secondaryBtnText}>Back to Previous Page</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.supportCard}>
          <Text style={styles.supportTitle}>Need Immediate Fleet Assistance?</Text>
          <View style={styles.supportBtns}>
            <TouchableOpacity
              onPress={() => Linking.openURL(SUPPORT_CONFIG.telUrl)}
              style={styles.supportBtn}
              activeOpacity={0.8}
            >
              <Ionicons name="call" size={16} color={Colors.primary} />
              <Text style={styles.supportBtnText}>Call Helpline</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => Linking.openURL(SUPPORT_CONFIG.mailtoUrl)}
              style={styles.supportBtn}
              activeOpacity={0.8}
            >
              <Ionicons name="mail" size={16} color="#3B82F6" />
              <Text style={styles.supportBtnText}>Email Support</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
    justifyContent: 'center',
  },
  content: {
    alignItems: 'center',
    padding: 24,
  },
  iconCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.primary + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    maxWidth: 320,
    marginBottom: 16,
  },
  codePill: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 24,
  },
  codeText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace',
  },
  actionRow: {
    width: '100%',
    maxWidth: 320,
    gap: 12,
    marginBottom: 32,
  },
  primaryBtn: {
    backgroundColor: Colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  secondaryBtn: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 8,
  },
  secondaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  supportCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    width: '100%',
    maxWidth: 320,
    alignItems: 'center',
  },
  supportTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 12,
  },
  supportBtns: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  supportBtn: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.05)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 8,
    gap: 6,
  },
  supportBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
});
