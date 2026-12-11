import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  KeyboardAvoidingView,
  Platform,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { Toast } from '../../components/ui/Toast';
import Button from '../../components/ui/Button';
import {
  validateMobileNumber,
  validateFourDigitPin,
  setupRecaptchaVerifier,
  sendPhoneAuthOtp,
  confirmPhoneAuthOtp,
  checkCustomerAccountExists,
} from '@fooddelivery/shared/services/authService';
import { validateReferralCode } from '@fooddelivery/shared/services/referralService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

export default function RegisterScreen() {
  const { register } = useAuth();
  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    phone: '',
    pin: '',
    confirmPin: '',
    referralCode: '',
  });

  // Referral Code State
  const [showReferralField, setShowReferralField] = useState(false);
  const [referralState, setReferralState] = useState({
    status: 'idle', // 'idle' | 'validating' | 'valid' | 'invalid'
    appliedCode: '',
    ownerName: '',
    error: '',
  });

  // Phone Auth State Machine
  const [otpStep, setOtpStep] = useState(false);
  const [otp, setOtp] = useState('');
  const [confirmationResult, setConfirmationResult] = useState(null);

  // Timers & Attempts
  const [cooldown, setCooldown] = useState(0);
  const [expirySeconds, setExpirySeconds] = useState(0);
  const [attempts, setAttempts] = useState(0);

  const [showPin, setShowPin] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [error, setError] = useState('');
  const [otpError, setOtpError] = useState('');
  const [focusedField, setFocusedField] = useState(null);

  // Cooldown countdown
  useEffect(() => {
    let timer;
    if (cooldown > 0) {
      timer = setInterval(() => {
        setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [cooldown]);

  // Expiry countdown
  useEffect(() => {
    let timer;
    if (expirySeconds > 0) {
      timer = setInterval(() => {
        setExpirySeconds((prev) => (prev > 0 ? prev - 1 : 0));
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [expirySeconds]);

  const updateField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setError('');
  };

  const formatTimer = (seconds) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // STEP 1: Send SMS OTP
  const handleInitiateRegistration = async () => {
    setError('');
    setOtpError('');

    if (!form.firstName.trim()) {
      setError('Please enter your first name.');
      return;
    }
    if (!validateMobileNumber(form.phone)) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!validateFourDigitPin(form.pin)) {
      if (form.pin === '0000') {
        setError('PIN "0000" is too simple. Please choose a more secure 4-digit PIN.');
      } else {
        setError('PIN must be exactly 4 numeric digits.');
      }
      return;
    }
    if (form.pin !== form.confirmPin) {
      setError('PINs do not match. Please re-enter.');
      return;
    }

    setSendingOtp(true);
    try {
      // 1. Check if account already exists
      const cleanPhone = form.phone.replace(/\D/g, '').slice(-10);
      const exists = await checkCustomerAccountExists(cleanPhone);
      if (exists) {
        setError('An account already exists with this mobile number. Please sign in.');
        setSendingOtp(false);
        return;
      }

      // 2. Setup reCAPTCHA on Web
      if (Platform.OS === 'web') {
        setupRecaptchaVerifier('recaptcha-container');
      }

      // 3. Send Firebase SMS OTP
      const confirmRes = await sendPhoneAuthOtp(cleanPhone);
      setConfirmationResult(confirmRes);
      setOtpStep(true);
      setOtp('');
      setAttempts(0);
      setCooldown(60);
      setExpirySeconds(300); // 5 minutes
      Toast.success('SMS verification code sent to +91 ' + cleanPhone);
    } catch (err) {
      console.error('[handleInitiateRegistration] Error:', err?.message);
      setError(err?.message || 'Failed to send SMS verification code.');
    } finally {
      setSendingOtp(false);
    }
  };

  // Resend OTP
  const handleResendOtp = async () => {
    if (cooldown > 0) return;
    setError('');
    setOtpError('');
    setSendingOtp(true);
    try {
      const cleanPhone = form.phone.replace(/\D/g, '').slice(-10);
      if (Platform.OS === 'web') {
        setupRecaptchaVerifier('recaptcha-container');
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
      setSendingOtp(false);
    }
  };

  // STEP 1.5: Validate Referral Code
  const handleValidateReferral = async (rawCode = form.referralCode) => {
    const cleanCode = (rawCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleanCode) {
      setReferralState({ status: 'idle', appliedCode: '', ownerName: '', error: '' });
      return;
    }
    setReferralState((prev) => ({ ...prev, status: 'validating', error: '' }));
    try {
      const cleanPhone = form.phone.replace(/\D/g, '').slice(-10);
      const res = await validateReferralCode(cleanCode, cleanPhone);
      if (res.valid) {
        setReferralState({
          status: 'valid',
          appliedCode: cleanCode,
          ownerName: res.data?.ownerName || 'Friend',
          error: '',
        });
        Toast.success(`Referral code ${cleanCode} applied!`);
      } else {
        setReferralState({
          status: 'invalid',
          appliedCode: '',
          ownerName: '',
          error: res.error || 'Invalid referral code.',
        });
      }
    } catch (e) {
      setReferralState({
        status: 'invalid',
        appliedCode: '',
        ownerName: '',
        error: 'Failed to validate referral code.',
      });
    }
  };

  const handleRemoveReferral = () => {
    setForm((prev) => ({ ...prev, referralCode: '' }));
    setReferralState({ status: 'idle', appliedCode: '', ownerName: '', error: '' });
  };

  // STEP 2: Verify OTP & Create Account
  const handleVerifyAndRegister = async () => {
    setOtpError('');
    if (!otp || otp.trim().length !== 6) {
      setOtpError('Please enter the 6-digit SMS verification code.');
      return;
    }
    if (attempts >= 5) {
      setOtpError('Maximum verification attempts exceeded. Please request a new code.');
      return;
    }

    setVerifyingOtp(true);
    try {
      // 1. Confirm Phone Auth OTP
      const verifiedUser = await confirmPhoneAuthOtp(confirmationResult, otp.trim());

      // 2. Register Customer Profile & Set PBKDF2 PIN Verifier & Link Referral
      const cleanPhone = form.phone.replace(/\D/g, '').slice(-10);
      const effectiveReferralCode = referralState.status === 'valid' ? referralState.appliedCode : (form.referralCode?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '') || '');

      await register({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        pin: form.pin.trim(),
        mobileNumber: cleanPhone,
        verifiedUser,
        referralCode: effectiveReferralCode,
      });

      Toast.success('Welcome to NammaMayur!');
      router.replace('/(tabs)');
    } catch (err) {
      console.error('[handleVerifyAndRegister] Error:', err?.message);
      setAttempts((prev) => prev + 1);
      setOtpError(err?.message || 'Verification failed. Please try again.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SafeAreaView style={styles.container}>
        {/* Invisible reCAPTCHA container for Web */}
        {Platform.OS === 'web' && <div id="recaptcha-container" style={{ display: 'none' }} />}

        <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              onPress={() => (otpStep ? setOtpStep(false) : safeGoBack(router, '/auth/login'))}
              style={styles.backBtn}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              id="register-back-btn"
            >
              <Ionicons name="arrow-back" size={24} color={Colors.text} />
            </TouchableOpacity>
            <View style={styles.headerTextWrap}>
              <Text style={styles.title}>Join NammaMayur</Text>
              <Text style={styles.subtitle}>
                {otpStep ? 'Enter SMS verification code' : 'Create your customer account'}
              </Text>
            </View>
          </View>

          {/* Form Card */}
          <View style={styles.card}>
            {error ? (
              <View style={styles.errorBox}>
                <Ionicons name="alert-circle" size={16} color={Colors.error} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            {!otpStep ? (
              <>
                {/* First Name & Last Name */}
                <View style={styles.nameRow}>
                  <View style={styles.nameCol}>
                    <Text style={styles.fieldLabel}>First Name *</Text>
                    <View style={[styles.inputWrapper, focusedField === 'firstName' && styles.inputWrapperFocused]}>
                      <TextInput
                        style={styles.input}
                        placeholder="First Name"
                        placeholderTextColor={Colors.textSecondary}
                        value={form.firstName}
                        onChangeText={(v) => updateField('firstName', v)}
                        onFocus={() => setFocusedField('firstName')}
                        onBlur={() => setFocusedField(null)}
                        autoCapitalize="words"
                      />
                    </View>
                  </View>
                  <View style={styles.nameCol}>
                    <Text style={styles.fieldLabel}>Last Name</Text>
                    <View style={[styles.inputWrapper, focusedField === 'lastName' && styles.inputWrapperFocused]}>
                      <TextInput
                        style={styles.input}
                        placeholder="Last Name"
                        placeholderTextColor={Colors.textSecondary}
                        value={form.lastName}
                        onChangeText={(v) => updateField('lastName', v)}
                        onFocus={() => setFocusedField('lastName')}
                        onBlur={() => setFocusedField(null)}
                        autoCapitalize="words"
                      />
                    </View>
                  </View>
                </View>

                {/* Mobile Number */}
                <Text style={styles.fieldLabel}>Mobile Number *</Text>
                <View style={[styles.inputWrapper, focusedField === 'phone' && styles.inputWrapperFocused]}>
                  <Text style={styles.prefix}>+91</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="10-digit mobile number"
                    placeholderTextColor={Colors.textSecondary}
                    value={form.phone}
                    onChangeText={(v) => updateField('phone', v.replace(/\D/g, ''))}
                    onFocus={() => setFocusedField('phone')}
                    onBlur={() => setFocusedField(null)}
                    keyboardType="phone-pad"
                    maxLength={10}
                  />
                </View>

                {/* 4-Digit PIN */}
                <Text style={styles.fieldLabel}>4-Digit Login PIN *</Text>
                <View style={[styles.inputWrapper, focusedField === 'pin' && styles.inputWrapperFocused]}>
                  <Ionicons name="key-outline" size={18} color={focusedField === 'pin' ? Colors.primary : Colors.textSecondary} style={{ marginRight: 8 }} />
                  <TextInput
                    style={styles.input}
                    placeholder="Create 4-digit PIN"
                    placeholderTextColor={Colors.textSecondary}
                    value={form.pin}
                    onChangeText={(v) => updateField('pin', v.replace(/\D/g, ''))}
                    onFocus={() => setFocusedField('pin')}
                    onBlur={() => setFocusedField(null)}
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
                  <TouchableOpacity onPress={() => setShowPin(!showPin)} style={{ padding: 6 }} activeOpacity={0.7}>
                    <Ionicons name={showPin ? 'eye-off-outline' : 'eye-outline'} size={18} color={Colors.textSecondary} />
                  </TouchableOpacity>
                </View>

                {/* Confirm PIN */}
                <Text style={styles.fieldLabel}>Confirm 4-Digit PIN *</Text>
                <View style={[styles.inputWrapper, focusedField === 'confirmPin' && styles.inputWrapperFocused]}>
                  <Ionicons name="key-outline" size={18} color={focusedField === 'confirmPin' ? Colors.primary : Colors.textSecondary} style={{ marginRight: 8 }} />
                  <TextInput
                    style={styles.input}
                    placeholder="Re-enter 4-digit PIN"
                    placeholderTextColor={Colors.textSecondary}
                    value={form.confirmPin}
                    onChangeText={(v) => updateField('confirmPin', v.replace(/\D/g, ''))}
                    onFocus={() => setFocusedField('confirmPin')}
                    onBlur={() => setFocusedField(null)}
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

                {/* Referral Code (Hidden for current release) */}

                {/* Submit Button */}
                <Button
                  title={sendingOtp ? 'Preparing secure verification...' : 'Send OTP & Register'}
                  onPress={handleInitiateRegistration}
                  loading={sendingOtp}
                  disabled={sendingOtp || !form.firstName || form.phone.replace(/\D/g, '').length !== 10 || form.pin.length !== 4 || form.confirmPin.length !== 4}
                  style={{ width: '100%', marginTop: 8, marginBottom: 16 }}
                />
              </>
            ) : (
              /* OTP Verification Step */
              <View style={{ alignItems: 'center', width: '100%' }}>
                <View style={styles.otpIconCircle}>
                  <Ionicons name="chatbox-ellipses-outline" size={36} color={Colors.primary} />
                </View>
                <Text style={styles.otpTitle}>Verify Your Mobile Number</Text>
                <Text style={styles.otpDesc}>
                  Enter the 6-digit SMS verification code sent to{'\n'}
                  <Text style={{ fontFamily: FontFamily.bold, color: Colors.text }}>+91 {form.phone}</Text>
                </Text>

                {otpError ? (
                  <View style={[styles.errorBox, { width: '100%' }]}>
                    <Ionicons name="alert-circle" size={16} color={Colors.error} />
                    <Text style={styles.errorText}>{otpError}</Text>
                  </View>
                ) : null}

                <View style={[styles.inputWrapper, { width: '100%', justifyContent: 'center' }, focusedField === 'otp' && styles.inputWrapperFocused]}>
                  <TextInput
                    style={[styles.input, { textAlign: 'center', letterSpacing: 8, fontSize: FontSize.xl, fontFamily: FontFamily.bold }]}
                    placeholder="------"
                    placeholderTextColor={Colors.textSecondary}
                    value={otp}
                    onChangeText={(v) => { setOtp(v.replace(/\D/g, '')); setOtpError(''); }}
                    onFocus={() => setFocusedField('otp')}
                    onBlur={() => setFocusedField(null)}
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

                <Button
                  title={verifyingOtp ? 'Creating Account...' : 'Verify & Create Account'}
                  onPress={handleVerifyAndRegister}
                  loading={verifyingOtp}
                  disabled={verifyingOtp || otp.length !== 6}
                  style={{ width: '100%', marginTop: 12, marginBottom: 16 }}
                />

                <View style={styles.resendRow}>
                  {cooldown > 0 ? (
                    <Text style={styles.cooldownText}>Resend code in {cooldown}s</Text>
                  ) : (
                    <TouchableOpacity onPress={handleResendOtp} disabled={sendingOtp}>
                      <Text style={styles.resendLink}>Resend SMS Code</Text>
                    </TouchableOpacity>
                  )}
                </View>

                <TouchableOpacity onPress={() => setOtpStep(false)} style={styles.changePhoneBtn}>
                  <Text style={styles.changePhoneText}>Edit Mobile Number / Details</Text>
                </TouchableOpacity>
              </View>
            )}

            <View style={styles.signinRow}>
              <Text style={styles.signinLabel}>Already have an account? </Text>
              <TouchableOpacity onPress={() => router.push('/auth/login')}>
                <Text style={styles.signinLink}>Sign In</Text>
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
  scrollContent: {
    paddingHorizontal: 16,
    paddingVertical: 24,
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
    gap: 12,
    width: '100%',
    maxWidth: 440,
  },
  backBtn: { padding: 8, borderRadius: 20, backgroundColor: '#fff', ...Shadow.sm },
  headerTextWrap: { flex: 1 },
  title: { fontFamily: FontFamily.bold, fontSize: FontSize['2xl'], color: Colors.text },
  subtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary },
  card: {
    backgroundColor: '#fff',
    borderRadius: BorderRadius.xl,
    padding: 20,
    width: '100%',
    maxWidth: 440,
    ...Shadow.md,
  },
  nameRow: { flexDirection: 'row', gap: 12, width: '100%' },
  nameCol: { flex: 1, minWidth: 0 },
  fieldLabel: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary, marginBottom: 6 },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 12,
    height: 50,
    marginBottom: 14,
    backgroundColor: '#FAFAFA',
    width: '100%',
  },
  inputWrapperFocused: {
    borderColor: Colors.primary,
    backgroundColor: '#FFFFFF',
  },
  prefix: { fontFamily: FontFamily.semiBold, fontSize: FontSize.base, color: Colors.text, marginRight: 8 },
  input: {
    flex: 1,
    minWidth: 0,
    height: '100%',
    paddingVertical: 0,
    paddingHorizontal: 0,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    color: Colors.text,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
  },
  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#FFEBEE', padding: 12, borderRadius: 10, marginBottom: 16,
    borderWidth: 1, borderColor: '#FFCDD2',
  },
  errorText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.error, flex: 1 },
  otpIconCircle: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: 'rgba(255,107,53,0.1)',
    alignItems: 'center', justifyContent: 'center',
    marginBottom: 16,
  },
  otpTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: Colors.text, marginBottom: 6 },
  otpDesc: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, textAlign: 'center', marginBottom: 20, lineHeight: 20 },
  timerRow: { marginBottom: 12 },
  timerText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary },
  resendRow: { marginBottom: 12 },
  cooldownText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary },
  resendLink: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.primary },
  changePhoneBtn: { marginTop: 4, padding: 4 },
  changePhoneText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary, textDecorationLine: 'underline' },
  signinRow: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderColor: '#F0F0F0' },
  signinLabel: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary },
  signinLink: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.primary },
  referralToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    marginBottom: 8,
  },
  referralToggleText: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.xs,
    color: Colors.primary,
  },
  referralContainer: {
    backgroundColor: '#F8FAF8',
    borderRadius: BorderRadius.md,
    padding: 10,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  referralInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  referralApplyBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    height: 50,
    borderRadius: BorderRadius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  referralApplyBtnDisabled: {
    backgroundColor: Colors.textSecondary + '40',
  },
  referralApplyBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#fff',
  },
  referralHelpText: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 6,
  },
  referralErrorText: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: Colors.error,
    marginTop: 6,
  },
  referralAppliedBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#DCFCE7',
    padding: 10,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  referralAppliedCode: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#15803D',
    letterSpacing: 0.5,
  },
  referralAppliedSub: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: '#166534',
    marginTop: 2,
  },
  referralRemoveBtn: {
    padding: 4,
  },
});
