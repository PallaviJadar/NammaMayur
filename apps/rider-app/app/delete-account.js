import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import { auth } from '@fooddelivery/shared/firebaseConfig';
import { logout } from '@fooddelivery/shared/services/authService';
import { deleteRiderAccount } from '@fooddelivery/shared/services/accountDeletionService';
import { Toast } from '../components/ui/Toast';

const Colors = { primary: '#FF6B35', error: '#EF4444', background: '#0F0F23', card: '#1A1A2E', border: 'rgba(255,255,255,0.08)', text: '#FFFFFF', textSecondary: 'rgba(255,255,255,0.7)' };

export default function RiderDeleteAccountScreen() {
  const [confirmed, setConfirmed] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);

  const handleDelete = async () => {
    const user = auth.currentUser;
    if (!user) {
      Toast.error('No active rider session found.');
      return;
    }
    if (!confirmed) {
      Toast.error('Please confirm that you understand this action is permanent.');
      return;
    }
    if (confirmText.trim().toUpperCase() !== 'DELETE') {
      Toast.error('Please type "DELETE" to confirm.');
      return;
    }

    const executeDeletion = async () => {
      setLoading(true);
      try {
        await deleteRiderAccount({
          riderId: user.uid,
          user: user,
          reason: reason.trim() || 'Rider in-app permanent account deletion',
        });
        Toast.success('Rider account and data permanently deleted.');
        await logout();
        router.replace('/');
      } catch (err) {
        console.error('[RiderDeleteAccount] Error:', err);
        Toast.error(err?.message || 'Failed to delete rider account.');
      } finally {
        setLoading(false);
      }
    };

    if (Platform.OS === 'web') {
      const ok = typeof window !== 'undefined' && window.confirm
        ? window.confirm('FINAL WARNING: This will permanently delete your driver profile, vehicle details, and fleet registration. Proceed?')
        : true;
      if (ok) await executeDeletion();
    } else {
      Alert.alert(
        'Permanently Delete Rider Account?',
        'This action is irreversible. Your driver profile, vehicle registration, and active shift telemetry will be permanently removed.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete Permanently', style: 'destructive', onPress: executeDeletion },
        ]
      );
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => safeGoBack(router, '/(tabs)')} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle}>Delete Rider Account</Text>
          <Text style={styles.headerSubtitle}>Fleet Deregistration & Data Erasure</Text>
        </View>
      </View>

      <ScrollView style={styles.container} contentContainerStyle={styles.contentContainer} showsVerticalScrollIndicator={false}>
        {/* Warning Banner */}
        <View style={styles.warningCard}>
          <Ionicons name="warning" size={32} color={Colors.error} />
          <Text style={styles.warningTitle}>Permanent Driver Deregistration</Text>
          <Text style={styles.warningDesc}>
            Deleting your account will permanently cancel your driver profile and remove you from the NammaMayur fleet.
          </Text>
        </View>

        {/* What gets deleted */}
        <View style={styles.infoCard}>
          <Text style={styles.cardHeading}>What will be permanently deleted:</Text>
          <View style={{ gap: 8 }}>
            {[
              'Your driver profile (Name, Phone number, Email address)',
              'Your vehicle registration details and fleet status',
              'Your active GPS telemetry and location records',
              'Your push notification tokens and dispatch history',
              'Your Firebase Authentication login credentials',
            ].map((item, idx) => (
              <View key={idx} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                <Ionicons name="close-circle" size={16} color={Colors.error} style={{ marginTop: 2, marginRight: 8 }} />
                <Text style={styles.listText}>{item}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Deletion Form */}
        <View style={styles.formCard}>
          <Text style={styles.label}>Reason for leaving (Optional):</Text>
          <TextInput
            style={styles.input}
            placeholder="Tell us why you are leaving..."
            placeholderTextColor="rgba(255,255,255,0.4)"
            value={reason}
            onChangeText={setReason}
            multiline
            numberOfLines={3}
          />

          <TouchableOpacity style={styles.checkRow} onPress={() => setConfirmed(!confirmed)} activeOpacity={0.8}>
            <View style={[styles.checkbox, confirmed && styles.checkboxChecked]}>
              {confirmed && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
            </View>
            <Text style={styles.checkText}>
              I understand that this action is permanent and my driver profile cannot be recovered.
            </Text>
          </TouchableOpacity>

          <Text style={[styles.label, { marginTop: 14 }]}>
            Type <Text style={{ color: Colors.error, fontWeight: '700' }}>DELETE</Text> to confirm:
          </Text>
          <TextInput
            style={styles.input}
            placeholder="Type DELETE"
            placeholderTextColor="rgba(255,255,255,0.4)"
            value={confirmText}
            onChangeText={setConfirmText}
            autoCapitalize="characters"
          />

          <TouchableOpacity
            style={[
              styles.deleteBtn,
              (!confirmed || confirmText.trim().toUpperCase() !== 'DELETE' || loading) && styles.deleteBtnDisabled
            ]}
            onPress={handleDelete}
            disabled={!confirmed || confirmText.trim().toUpperCase() !== 'DELETE' || loading}
            activeOpacity={0.8}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <>
                <Ionicons name="trash" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
                <Text style={styles.deleteBtnText}>Permanently Delete Rider Account</Text>
              </>
            )}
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
  headerTitle: { fontSize: 18, fontWeight: '700', color: Colors.error },
  headerSubtitle: { fontSize: 12, color: Colors.textSecondary, marginTop: 1 },
  warningCard: {
    backgroundColor: Colors.error + '15',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.error + '30',
    alignItems: 'center',
    marginBottom: 16,
  },
  warningTitle: { fontSize: 15, fontWeight: '700', color: Colors.error, marginTop: 8, marginBottom: 4 },
  warningDesc: { fontSize: 12, color: Colors.error, textAlign: 'center', lineHeight: 18 },
  infoCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: 16,
  },
  cardHeading: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', marginBottom: 10 },
  listText: { flex: 1, fontSize: 12, color: Colors.textSecondary, lineHeight: 18 },
  formCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  label: { fontSize: 13, fontWeight: '600', color: '#FFFFFF', marginBottom: 8 },
  input: {
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#FFFFFF',
    marginBottom: 12,
  },
  checkRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4, marginBottom: 4 },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: Colors.error,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  checkboxChecked: { backgroundColor: Colors.error },
  checkText: { flex: 1, fontSize: 12, color: '#FFFFFF', lineHeight: 18 },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.error,
    paddingVertical: 14,
    borderRadius: 12,
    marginTop: 16,
  },
  deleteBtnDisabled: { opacity: 0.45 },
  deleteBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
});
