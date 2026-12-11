import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import Button from '../../components/ui/Button';
import { Toast } from '../../components/ui/Toast';
import { useAuth } from '../../context/AuthContext';
import {
  validateMobileNumber,
  validateFourDigitPin,
  setupRecaptchaVerifier,
  sendPhoneAuthOtp,
  confirmPhoneAuthOtp,
  recoverCustomerPin,
} from '@fooddelivery/shared/services/authService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

export default function ForgotPinScreen() {
  const { login } = useAuth();

  // Form State — Guaranteed to start empty
  const [phone, setPhone] = useState('');
  const [otpStep, setOtpStep] = useState(false);
  const [otp, setOtp] = useState('');
  const [confirmationResult, setConfirmationResult] = useState(null);

  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);

  // Timers & Rate limits
  const [cooldown, setCooldown] = useState(0);
  const [expirySeconds, setExpirySeconds] = useState(0);
  const [attempts, setAttempts] = useState(0);

  // Loading & Button States
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');
  const [otpError, setOtpError] = useState('');

  // Clean up on unmount
  useEffect(() => {
    return () => {
      setOtp('');
      setNewPin('');
      setConfirmPin('');
      setConfirmationResult(null);
    };
  }, []);

  // Cooldown countdown timer
  useEffect(() => {
    let timer;
    if (cooldown > 0) {
      timer = setInterval(() => {
        setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [cooldown]);

  // OTP Expiry countdown timer (5 minutes)
  useEffect(() => {
    let timer;
    if (expirySeconds > 0) {
      timer = setInterval(() => {
        setExpirySeconds((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [expirySeconds]);

  const formatTimer = (seconds) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // Reset all OTP & PIN fields
  const clearResetForm = () => {
    setOtp('');
    setNewPin('');
    setConfirmPin('');
    setOtpError('');
  };

  // STEP 1: Send SMS OTP
  const handleSendOtp = async () => {
    setError('');
    setOtpError('');

    if (!validateMobileNumber(phone)) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }

    setLoading(true);
    clearResetForm();

    try {
      if (Platform.OS === 'web') {
        setupRecaptchaVerifier('recaptcha-container-forgot');
      }

      const cleanPhone = phone.replace(/\D/g, '').slice(-10);
      const confirmRes = await sendPhoneAuthOtp(cleanPhone);
      setConfirmationResult(confirmRes);
      setOtpStep(true);
      setOtp('');
      setNewPin('');
      setConfirmPin('');
      setAttempts(0);
      setCooldown(60);
      setExpirySeconds(300); // 5 minutes
      Toast.success('SMS verification code sent to +91 ' + cleanPhone);
    } catch (err) {
      console.error('[handleSendOtp] Error:', err?.message);
      setError(err?.message || 'Failed to send SMS verification code.');
    } finally {
      setLoading(false);
    }
  };

  // Resend OTP — Invalidates old OTP and resets state
  const handleResendOtp = async () => {
    if (cooldown > 0 || loading) return;
    setOtpError('');
    clearResetForm();
    setLoading(true);

    try {
      const cleanPhone = phone.replace(/\D/g, '').slice(-10);
      if (Platform.OS === 'web') {
        setupRecaptchaVerifier('recaptcha-container-forgot');
      }
      const confirmRes = await sendPhoneAuthOtp(cleanPhone);
      setConfirmationResult(confirmRes);
      setOtp('');
      setAttempts(0);
      setCooldown(60);
      setExpirySeconds(300);
      Toast.success('New SMS verification code sent!');
    } catch (err) {
      setOtpError(err?.message || 'Failed to resend SMS code.');
    } finally {
      setLoading(false);
    }
  };

  // Change Mobile Number
  const handleChangePhone = () => {
    setOtpStep(false);
    clearResetForm();
    setConfirmationResult(null);
    setCooldown(0);
    setExpirySeconds(0);
    setError('');
  };

  // Validation Check for Submit Button
  const isPinValid = validateFourDigitPin(newPin);
  const isConfirmValid = newPin === confirmPin && confirmPin.length === 4;
  const isOtpValid = otp.trim().length === 6;
  const canSubmit = isOtpValid && isPinValid && isConfirmValid && !verifying && !loading;

  // STEP 2: Verify OTP & Reset PIN
  const handleResetPin = async () => {
    setOtpError('');
    if (!otp || otp.trim().length !== 6) {
      setOtpError('Please enter the 6-digit SMS verification code.');
      return;
    }
    if (!validateFourDigitPin(newPin)) {
      if (newPin === '0000') {
        setOtpError('PIN "0000" is too simple. Please choose a more secure 4-digit PIN.');
      } else {
        setOtpError('New PIN must be exactly 4 numeric digits.');
      }
      return;
    }
    if (newPin !== confirmPin) {
      setOtpError('PINs do not match. Please re-enter.');
      return;
    }
    if (attempts >= 5) {
      setOtpError('Maximum verification attempts exceeded. Please request a new code.');
      return;
    }

    setVerifying(true);
    try {
      // 1. Confirm Phone Auth OTP
      const verifiedUser = await confirmPhoneAuthOtp(confirmationResult, otp.trim());

      // 2. Update PIN Verifier on Server for the SAME UID
      await recoverCustomerPin(newPin.trim(), verifiedUser);

      setSuccess(true);
      Toast.success('4-Digit PIN updated successfully!');

      // 3. Auto Sign-In with Mobile + NEW PIN
      const cleanPhone = phone.replace(/\D/g, '').slice(-10);
      try {
        await login(cleanPhone, newPin.trim());
        // Navigate directly to customer home
        router.replace('/(tabs)');
      } catch (loginErr) {
        console.warn('[handleResetPin] Auto-login fallback:', loginErr?.message);
        router.replace('/auth/login');
      }
    } catch (err) {
      console.error('[handleResetPin] Error:', err?.message);
      setAttempts((prev) => prev + 1);
      setOtpError(err?.message || 'Failed to update PIN. Please try again.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SafeAreaView style={styles.container}>
        {/* Invisible reCAPTCHA container for Web */}
        {Platform.OS === 'web' && <div id="recaptcha-container-forgot" style={{ display: 'none' }} />}

        <TouchableOpacity
          onPress={() => (otpStep ? handleChangePhone() : safeGoBack(router, '/auth/login'))}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          id="forgot-password-back-btn"
        >
          <Ionicons name="arrow-back" size={24} color={Colors.text} />
        </TouchableOpacity>

        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.iconContainer}>
            <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.iconCircle}>
              <Ionicons name={otpStep ? 'key-outline' : 'lock-open-outline'} size={36} color="#fff" />
            </LinearGradient>
          </View>
          <Text style={styles.title}>Forgot 4-Digit PIN?</Text>
          <Text style={styles.subtitle}>
            {otpStep
              ? 'Enter the SMS code sent to your mobile'
              : 'Enter your registered mobile number. We will send you an SMS verification code to reset your PIN.'}
          </Text>

          {error ? (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={16} color={Colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {!otpStep ? (
            <>
              <Text style={styles.fieldLabel}>Registered Mobile Number</Text>
              <View style={styles.inputWrapper}>
                <Text style={styles.prefix}>+91</Text>
                <TextInput
                  style={styles.input}
                  placeholder="10-digit mobile number"
                  placeholderTextColor={Colors.textSecondary}
                  value={phone}
                  onChangeText={(v) => { setPhone(v.replace(/\D/g, '')); setError(''); }}
                  keyboardType="phone-pad"
                  maxLength={10}
                  autoComplete="tel-national"
                  textContentType="telephoneNumber"
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                />
              </View>

              <Button
                title={loading ? 'Preparing secure verification...' : 'Send SMS OTP'}
                onPress={handleSendOtp}
                loading={loading}
                disabled={loading || phone.replace(/\D/g, '').length !== 10}
                style={{ width: '100%', marginBottom: 16 }}
              />

              <TouchableOpacity onPress={() => safeGoBack(router, '/auth/login')} style={styles.backToLogin}>
                <Ionicons name="arrow-back" size={16} color={Colors.primary} />
                <Text style={styles.backToLoginText}>Back to Sign In</Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              {otpError ? (
                <View style={styles.errorBox}>
                  <Ionicons name="alert-circle" size={16} color={Colors.error} />
                  <Text style={styles.errorText}>{otpError}</Text>
                </View>
              ) : null}

              {/* 6-digit OTP */}
              <Text style={styles.fieldLabel}>6-Digit SMS Verification Code</Text>
              <View style={[styles.inputWrapper, { justifyContent: 'center' }]}>
                <TextInput
                  style={[styles.input, { textAlign: 'center', letterSpacing: 8, fontSize: FontSize.xl, fontFamily: FontFamily.bold }]}
                  placeholder="------"
                  placeholderTextColor={Colors.textSecondary}
                  value={otp}
                  onChangeText={(v) => { setOtp(v.replace(/\D/g, '')); setOtpError(''); }}
                  keyboardType="number-pad"
                  maxLength={6}
                  autoFocus={true}
                  autoComplete="one-time-code"
                  textContentType="oneTimeCode"
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              </View>

              <View style={styles.timerRow}>
                {expirySeconds > 0 ? (
                  <Text style={styles.timerText}>
                    Code expires in <Text style={{ color: Colors.primary, fontFamily: FontFamily.bold }}>{formatTimer(expirySeconds)}</Text>
                  </Text>
                ) : (
                  <Text style={[styles.timerText, { color: Colors.error }]}>Code expired. Please request a new one.</Text>
                )}
              </View>

              {/* New 4-digit PIN */}
              <Text style={styles.fieldLabel}>New 4-Digit PIN</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="lock-closed-outline" size={18} color={Colors.textSecondary} style={{ marginRight: 8 }} />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Enter new 4-digit PIN"
                  placeholderTextColor={Colors.textSecondary}
                  value={newPin}
                  onChangeText={(v) => { setNewPin(v.replace(/\D/g, '')); setOtpError(''); }}
                  keyboardType="number-pad"
                  maxLength={4}
                  secureTextEntry={!showPin}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
                <TouchableOpacity onPress={() => setShowPin(!showPin)} style={{ padding: 4 }}>
                  <Ionicons name={showPin ? 'eye-off-outline' : 'eye-outline'} size={18} color={Colors.textSecondary} />
                </TouchableOpacity>
              </View>

              {/* Confirm New PIN */}
              <Text style={styles.fieldLabel}>Confirm New 4-Digit PIN</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="lock-closed-outline" size={18} color={Colors.textSecondary} style={{ marginRight: 8 }} />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Re-enter new 4-digit PIN"
                  placeholderTextColor={Colors.textSecondary}
                  value={confirmPin}
                  onChangeText={(v) => { setConfirmPin(v.replace(/\D/g, '')); setOtpError(''); }}
                  keyboardType="number-pad"
                  maxLength={4}
                  secureTextEntry={!showPin}
                  autoComplete="new-password"
                  textContentType="newPassword"
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  data-lpignore="true"
                  data-1p-ignore="true"
                />
              </View>

              {/* Button with clear dynamic states */}
              <Button
                title={
                  verifying
                    ? 'Saving PIN...'
                    : success
                    ? 'PIN updated successfully'
                    : 'Save New PIN & Sign In'
                }
                onPress={handleResetPin}
                loading={verifying}
                disabled={!canSubmit}
                style={{ width: '100%', marginTop: 8, marginBottom: 16 }}
              />

              <View style={styles.resendRow}>
                {cooldown > 0 ? (
                  <Text style={styles.cooldownText}>Resend code in {cooldown}s</Text>
                ) : (
                  <TouchableOpacity onPress={handleResendOtp} disabled={loading}>
                    <Text style={styles.resendLink}>Resend OTP</Text>
                  </TouchableOpacity>
                )}
              </View>

              <TouchableOpacity onPress={handleChangePhone} style={styles.changePhoneBtn}>
                <Text style={styles.changePhoneText}>Change Mobile Number</Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background || '#F8F9FA' },
  backBtn: { padding: Spacing.base, marginLeft: Spacing.sm },
  content: { paddingHorizontal: Spacing.xl, paddingTop: Spacing.lg, paddingBottom: 40 },
  iconContainer: { alignItems: 'center', marginBottom: 20 },
  iconCircle: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  title: { fontFamily: FontFamily.bold, fontSize: FontSize['2xl'], color: Colors.text, textAlign: 'center', marginBottom: 8 },
  subtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'center', marginBottom: 24, lineHeight: 20 },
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
    paddingHorizontal: 14, height: 52, marginBottom: 16, backgroundColor: '#fff',
  },
  prefix: { fontFamily: FontFamily.semiBold, fontSize: FontSize.base, color: Colors.text, marginRight: 8 },
  input: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    color: Colors.text,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
  },
  timerRow: { alignItems: 'center', marginBottom: 14 },
  timerText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary },
  resendRow: { alignItems: 'center', marginBottom: 12 },
  cooldownText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary },
  resendLink: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.primary },
  changePhoneBtn: { alignItems: 'center', marginTop: 4, padding: 4 },
  changePhoneText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary, textDecorationLine: 'underline' },
  backToLogin: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: 12 },
  backToLoginText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.primary },
});
