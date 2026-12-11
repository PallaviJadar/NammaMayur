import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { Toast } from '../../components/ui/Toast';
import Button from '../../components/ui/Button';
import { validateMobileNumber, validateFourDigitPin } from '@fooddelivery/shared/services/authService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

export default function LoginScreen() {
  const { login } = useAuth();
  const { returnUrl } = useLocalSearchParams();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleLogin = async () => {
    setError('');
    if (!validateMobileNumber(phone)) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!validateFourDigitPin(pin)) {
      setError('Please enter your 4-digit numeric PIN.');
      return;
    }

    setLoading(true);
    try {
      const cleanPhone = phone.replace(/\D/g, '').slice(-10);
      await login(cleanPhone, pin.trim());
      Toast.success('Welcome back to NammaMayur!');
      if (returnUrl) {
        router.replace(decodeURIComponent(returnUrl));
      } else {
        router.replace('/(tabs)');
      }
    } catch (err) {
      console.error('[handleLogin] Error:', err?.code, err?.message);
      setError(err?.message || 'Invalid mobile number or 4-digit PIN.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SafeAreaView style={styles.container}>
        <View style={styles.topNavRow}>
          <TouchableOpacity
            onPress={() => safeGoBack(router, returnUrl ? decodeURIComponent(returnUrl) : '/(tabs)')}
            style={styles.topBackBtn}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            id="login-back-btn"
          >
            <Ionicons name="arrow-back" size={22} color={Colors.text} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {/* Brand Header */}
          <View style={styles.header}>
            <Image
              source={require('../../assets/logo.png')}
              style={styles.logoImage}
              resizeMode="contain"
            />
            <Text style={styles.appTagline}>Multi-Service Customer Platform</Text>
          </View>

          {/* Form Card */}
          <View style={styles.formCard}>
            <Text style={styles.title}>Customer Sign In</Text>
            <Text style={styles.subtitle}>Enter your mobile number and 4-digit PIN</Text>

            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color={Colors.error} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Text style={styles.fieldLabel}>Mobile Number</Text>
            <View style={styles.inputWrapper}>
              <Text style={styles.prefix}>+91</Text>
              <TextInput
                style={styles.input}
                placeholder="10-digit mobile number"
                placeholderTextColor={Colors.textSecondary}
                value={phone}
                onChangeText={(val) => { setPhone(val.replace(/\D/g, '')); setError(''); }}
                keyboardType="phone-pad"
                maxLength={10}
              />
            </View>

            <Text style={styles.fieldLabel}>4-Digit Login PIN</Text>
            <View style={styles.inputWrapper}>
              <Ionicons name="key-outline" size={18} color={Colors.textSecondary} style={{ marginRight: 10 }} />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Enter 4-digit PIN"
                placeholderTextColor={Colors.textSecondary}
                value={pin}
                onChangeText={(val) => { setPin(val.replace(/\D/g, '')); setError(''); }}
                keyboardType="number-pad"
                maxLength={4}
                secureTextEntry={!showPin}
                autoComplete="current-password"
                textContentType="password"
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
              />
              <TouchableOpacity onPress={() => setShowPin(!showPin)} style={{ padding: 4 }}>
                <Ionicons name={showPin ? 'eye-off-outline' : 'eye-outline'} size={18} color={Colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.forgotRow}>
              <TouchableOpacity onPress={() => router.push('/auth/forgot-password')}>
                <Text style={styles.forgotText}>Forgot 4-digit PIN?</Text>
              </TouchableOpacity>
            </View>

            <Button
              title={loading ? 'Signing In...' : 'Sign In'}
              onPress={handleLogin}
              loading={loading}
              disabled={loading}
              style={{ width: '100%', marginBottom: 16 }}
            />

            <View style={styles.signupRow}>
              <Text style={styles.signupLabel}>Don't have an account? </Text>
              <TouchableOpacity onPress={() => router.push('/auth/register')}>
                <Text style={styles.signupLink}>Create Account</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background || '#F8F9FA' },
  topNavRow: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 0 },
  topBackBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.05)',
  },
  scrollContent: { padding: 24, flexGrow: 1, justifyContent: 'center' },
  header: { alignItems: 'center', marginBottom: 24 },
  logoImage: {
    width: 150,
    height: 100,
    marginBottom: 4,
  },
  appTagline: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary, letterSpacing: 0.3 },
  formCard: {
    backgroundColor: '#fff', borderRadius: BorderRadius.xl, padding: 24,
    ...Shadow.md,
  },
  title: { fontFamily: FontFamily.bold, fontSize: FontSize.xl, color: Colors.text, marginBottom: 4 },
  subtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, marginBottom: 20 },
  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#FFEBEE', padding: 12, borderRadius: 10, marginBottom: 16,
    borderWidth: 1, borderColor: '#FFCDD2',
  },
  errorText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.error, flex: 1 },
  fieldLabel: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary, marginBottom: 6 },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1.5, borderColor: Colors.border, borderRadius: BorderRadius.md,
    paddingHorizontal: 14, height: 52, marginBottom: 14, backgroundColor: '#FAFAFA',
  },
  prefix: { fontFamily: FontFamily.semiBold, fontSize: FontSize.base, color: Colors.text, marginRight: 8 },
  input: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    color: Colors.text,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
  },
  forgotRow: { alignItems: 'flex-end', marginBottom: 18 },
  forgotText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.primary },
  signupRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  signupLabel: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary },
  signupLink: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.primary },
});
