import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Alert, Platform
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { deleteCustomerAccount } from '@fooddelivery/shared/services/accountDeletionService';
import { Toast } from '../components/ui/Toast';
import GlobalBackButton from '@fooddelivery/shared/components/GlobalBackButton';

export default function DeleteAccountScreen() {
  const { colors, isDark } = useTheme();
  const { user, logout } = useAuth();
  const [confirmed, setConfirmed] = useState(false);
  const [reason, setReason] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [loading, setLoading] = useState(false);

  const handleDelete = async () => {
    if (!confirmed) {
      Toast.error('Please confirm that you understand this action is permanent.');
      return;
    }
    if (confirmText.trim().toUpperCase() !== 'DELETE') {
      Toast.error('Please type "DELETE" to confirm account deletion.');
      return;
    }
    if (!user?.uid) {
      Toast.error('No active session found.');
      return;
    }

    const executeDeletion = async () => {
      setLoading(true);
      try {
        await deleteCustomerAccount({
          uid: user.uid,
          user: user,
          reason: reason.trim() || 'Customer requested in-app permanent deletion',
        });
        Toast.success('Your account and personal data have been permanently deleted.');
        await logout();
        router.replace('/auth/login');
      } catch (err) {
        console.error('[DeleteAccount] Error:', err);
        Toast.error(err?.message || 'Failed to delete account. Please try again.');
      } finally {
        setLoading(false);
      }
    };

    if (Platform.OS === 'web') {
      const isSure = typeof window !== 'undefined' && window.confirm
        ? window.confirm('FINAL WARNING: This will permanently delete your profile, saved addresses, and active carts. Proceed?')
        : true;
      if (isSure) {
        await executeDeletion();
      }
    } else {
      Alert.alert(
        'Permanently Delete Account?',
        'This action is irreversible. All your profile data, addresses, and tokens will be permanently removed.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Delete Permanently', style: 'destructive', onPress: executeDeletion },
        ]
      );
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]} edges={['top']}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <GlobalBackButton defaultRoute="/(tabs)/account" tintColor={colors.text} />
        <View style={styles.headerTitleWrap}>
          <Text style={[styles.headerTitle, { color: Colors.error }]}>Delete Account</Text>
          <Text style={[styles.headerSubtitle, { color: colors.textSecondary }]}>
            Permanent Data Removal
          </Text>
        </View>
      </View>

      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.contentContainer}
        showsVerticalScrollIndicator={false}
      >
        {/* Warning Banner */}
        <View style={[styles.warningCard, { backgroundColor: Colors.error + '10', borderColor: Colors.error + '30' }]}>
          <View style={styles.warningIconWrap}>
            <Ionicons name="warning" size={32} color={Colors.error} />
          </View>
          <Text style={styles.warningTitle}>Permanent Account Deletion</Text>
          <Text style={styles.warningDesc}>
            Once you delete your account, there is no going back. Please read the terms below carefully.
          </Text>
        </View>

        {/* What gets deleted */}
        <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardHeading, { color: colors.text }]}>What will be deleted immediately:</Text>
          <View style={styles.listWrap}>
            {[
              'Your profile details (Name, Phone number, Email address)',
              'All your saved delivery addresses and GPS home/work coordinates',
              'Your active shopping cart and item selections',
              'Your device push notification tokens and notification history',
              'Your authentication credentials and login PIN',
            ].map((item, idx) => (
              <View key={idx} style={styles.listRow}>
                <Ionicons name="close-circle" size={18} color={Colors.error} style={{ marginTop: 2, marginRight: 8 }} />
                <Text style={[styles.listText, { color: colors.textSecondary }]}>{item}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Legal retention disclosure */}
        <View style={[styles.infoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardHeading, { color: colors.text }]}>Statutory Anonymization Notice:</Text>
          <View style={styles.listRow}>
            <Ionicons name="information-circle" size={18} color={Colors.primary} style={{ marginTop: 2, marginRight: 8 }} />
            <Text style={[styles.listText, { color: colors.textSecondary }]}>
              Past completed financial order transaction history will be stripped of your personal identifiers (name and phone number redacted) and retained in an anonymized format solely for statutory tax, merchant accounting, and anti-fraud compliance under Indian law.
            </Text>
          </View>
        </View>

        {/* Deletion Form */}
        <View style={[styles.formCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.label, { color: colors.text }]}>Reason for leaving (Optional):</Text>
          <TextInput
            style={[styles.input, { backgroundColor: isDark ? '#1C241E' : '#F9FAF9', borderColor: colors.border, color: colors.text }]}
            placeholder="Tell us why you are deleting your account..."
            placeholderTextColor={colors.textLight || '#9CA3AF'}
            value={reason}
            onChangeText={setReason}
            multiline
            numberOfLines={3}
          />

          <TouchableOpacity
            style={styles.checkRow}
            onPress={() => setConfirmed(!confirmed)}
            activeOpacity={0.8}
          >
            <View style={[styles.checkbox, confirmed && styles.checkboxChecked]}>
              {confirmed && <Ionicons name="checkmark" size={16} color="#FFFFFF" />}
            </View>
            <Text style={[styles.checkText, { color: colors.text }]}>
              I understand that this action is permanent and my account cannot be recovered.
            </Text>
          </TouchableOpacity>

          <Text style={[styles.label, { color: colors.text, marginTop: 16 }]}>
            Type <Text style={{ color: Colors.error, fontWeight: '700' }}>DELETE</Text> to confirm:
          </Text>
          <TextInput
            style={[styles.input, { backgroundColor: isDark ? '#1C241E' : '#F9FAF9', borderColor: colors.border, color: colors.text }]}
            placeholder="Type DELETE"
            placeholderTextColor={colors.textLight || '#9CA3AF'}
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
                <Text style={styles.deleteBtnText}>Permanently Delete My Account</Text>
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
  warningCard: {
    padding: Spacing.base,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    alignItems: 'center',
    marginBottom: Spacing.base,
  },
  warningIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.error + '20',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  warningTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: Colors.error, marginBottom: 4 },
  warningDesc: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.error, textAlign: 'center', lineHeight: 20 },
  infoCard: {
    padding: Spacing.base,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginBottom: Spacing.base,
  },
  cardHeading: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, marginBottom: 10 },
  listWrap: { gap: 8 },
  listRow: { flexDirection: 'row', alignItems: 'flex-start' },
  listText: { flex: 1, fontFamily: FontFamily.regular, fontSize: FontSize.xs, lineHeight: 18 },
  formCard: {
    padding: Spacing.base,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
  },
  label: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, marginBottom: 8 },
  input: {
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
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
  checkboxChecked: {
    backgroundColor: Colors.error,
  },
  checkText: { flex: 1, fontFamily: FontFamily.regular, fontSize: FontSize.xs, lineHeight: 18 },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.error,
    paddingVertical: 14,
    borderRadius: BorderRadius.md,
    marginTop: 16,
    ...Platform.select({
      web: { boxShadow: '0 4px 8px rgba(220, 38, 38, 0.25)' },
      default: {
        shadowColor: Colors.error,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.25,
        shadowRadius: 8,
        elevation: 4,
      },
    }),
  },
  deleteBtnDisabled: {
    opacity: 0.45,
  },
  deleteBtnText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
});
