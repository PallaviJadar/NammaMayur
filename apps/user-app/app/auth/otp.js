import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  Animated,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Haptics from '../../utils/haptics.js';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import Button from '../../components/ui/Button';
import { useAuth } from '../../context/AuthContext';
import { Toast } from '../../components/ui/Toast';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

const OTP_LENGTH = 6;
const RESEND_TIMER = 60;

export default function OTPScreen() {
  const { phone, mode } = useLocalSearchParams();
  const { login } = useAuth();
  const [otp, setOtp] = useState(Array(OTP_LENGTH).fill(''));
  const [loading, setLoading] = useState(false);
  const [timer, setTimer] = useState(RESEND_TIMER);
  const [canResend, setCanResend] = useState(false);
  const [verified, setVerified] = useState(false);
  const inputRefs = useRef([]);
  
  const successScale = useRef(new Animated.Value(0)).current;
  const shakeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const interval = setInterval(() => {
      setTimer(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          setCanResend(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const handleOtpChange = (value, index) => {
    if (value.length > 1) {
      // Handle paste
      const pastedOtp = value.slice(0, OTP_LENGTH).split('');
      const newOtp = [...otp];
      pastedOtp.forEach((digit, i) => {
        if (index + i < OTP_LENGTH) newOtp[index + i] = digit;
      });
      setOtp(newOtp);
      const nextIndex = Math.min(index + pastedOtp.length, OTP_LENGTH - 1);
      inputRefs.current[nextIndex]?.focus();
      return;
    }

    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    if (value && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
    
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleKeyPress = (e, index) => {
    if (e.nativeEvent.key === 'Backspace' && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
      const newOtp = [...otp];
      newOtp[index - 1] = '';
      setOtp(newOtp);
    }
  };

  const shakeError = () => {
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 80, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 80, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(shakeAnim, { toValue: 10, duration: 80, useNativeDriver: Platform.OS !== 'web' }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 80, useNativeDriver: Platform.OS !== 'web' }),
    ]).start();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
  };

  const handleVerify = async () => {
    const otpString = otp.join('');
    if (otpString.length !== OTP_LENGTH) {
      shakeError();
      Toast.error('Please enter the complete OTP');
      return;
    }

    setLoading(true);
    try {
      await new Promise(resolve => setTimeout(resolve, 1500));
      
      // Demo: accept any 6-digit OTP
      setVerified(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      
      Animated.spring(successScale, {
        toValue: 1,
        tension: 50,
        friction: 7,
        useNativeDriver: Platform.OS !== 'web',
      }).start();

      setTimeout(async () => {
        if (mode === 'login') {
          await login({
            id: 'user1',
            name: 'Demo User',
            phone: phone,
            email: 'demo@fooddelivery.com',
            wallet: 250,
          });
          router.replace('/(tabs)');
        } else {
          router.replace('/(tabs)');
        }
        Toast.success('Phone verified successfully!');
      }, 1500);
    } catch (error) {
      shakeError();
      Toast.error('Invalid OTP. Please try again.');
      setOtp(Array(OTP_LENGTH).fill(''));
      inputRefs.current[0]?.focus();
    } finally {
      setLoading(false);
    }
  };

  const handleResend = () => {
    if (!canResend) return;
    setTimer(RESEND_TIMER);
    setCanResend(false);
    setOtp(Array(OTP_LENGTH).fill(''));
    Toast.info('OTP sent again to +91 ' + phone);
    
    const interval = setInterval(() => {
      setTimer(prev => {
        if (prev <= 1) {
          clearInterval(interval);
          setCanResend(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  };

  const handleBack = () => {
    safeGoBack(router, '/auth/login');
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* Back Button */}
      <TouchableOpacity
        onPress={handleBack}
        style={styles.backBtn}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel="Go back"
        id="otp-back-btn"
      >
        <Ionicons name="arrow-back" size={24} color={Colors.text} />
      </TouchableOpacity>

      <View style={styles.content}>
        {verified ? (
          <Animated.View style={[styles.successContainer, { transform: [{ scale: successScale }] }]}>
            <View style={styles.successCircle}>
              <Ionicons name="checkmark-circle" size={80} color={Colors.success} />
            </View>
            <Text style={styles.successTitle}>Verified!</Text>
            <Text style={styles.successSubtitle}>Your phone number has been verified</Text>
          </Animated.View>
        ) : (
          <>
            {/* Header */}
            <View style={styles.iconContainer}>
              <LinearGradient
                colors={[Colors.primary, Colors.primaryDark]}
                style={styles.iconCircle}
              >
                <Ionicons name="phone-portrait-outline" size={36} color="#fff" />
              </LinearGradient>
            </View>
            <Text style={styles.title}>Verify Phone</Text>
            <Text style={styles.subtitle}>
              We've sent a 6-digit OTP to{'\n'}
              <Text style={styles.phoneText}>+91 {phone}</Text>
            </Text>

            {/* OTP Inputs */}
            <Animated.View style={[styles.otpRow, { transform: [{ translateX: shakeAnim }] }]}>
              {Array(OTP_LENGTH).fill(0).map((_, index) => (
                <TextInput
                  key={index}
                  ref={(ref) => inputRefs.current[index] = ref}
                  style={[
                    styles.otpInput,
                    otp[index] && styles.otpInputFilled,
                    { borderColor: otp[index] ? Colors.primary : Colors.border },
                  ]}
                  value={otp[index]}
                  onChangeText={(value) => handleOtpChange(value, index)}
                  onKeyPress={(e) => handleKeyPress(e, index)}
                  keyboardType="number-pad"
                  maxLength={6}
                  selectTextOnFocus
                  textAlign="center"
                />
              ))}
            </Animated.View>

            {/* Timer */}
            <View style={styles.timerRow}>
              {canResend ? (
                <TouchableOpacity onPress={handleResend}>
                  <Text style={styles.resendBtn}>Resend OTP</Text>
                </TouchableOpacity>
              ) : (
                <Text style={styles.timerText}>
                  Resend OTP in <Text style={styles.timerCount}>{timer}s</Text>
                </Text>
              )}
            </View>

            {/* Hint */}
            <Text style={styles.hint}>💡 Use any 6-digit OTP for demo</Text>

            <Button
              title={loading ? 'Verifying...' : 'Verify OTP'}
              onPress={handleVerify}
              loading={loading}
              size="lg"
              style={styles.verifyBtn}
            />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.card },
  backBtn: {
    padding: Spacing.base,
    marginLeft: Spacing.sm,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
  },
  iconContainer: { marginBottom: Spacing.lg },
  iconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize['3xl'],
    color: Colors.text,
    marginBottom: Spacing.sm,
  },
  subtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: Spacing['2xl'],
  },
  phoneText: {
    fontFamily: FontFamily.semiBold,
    color: Colors.primary,
  },
  otpRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: Spacing.lg,
  },
  otpInput: {
    width: 46,
    height: 54,
    borderWidth: 2,
    borderRadius: BorderRadius.md,
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xl,
    color: Colors.text,
    backgroundColor: Colors.background,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
  },
  otpInputFilled: {
    backgroundColor: 'rgba(255,107,53,0.08)',
  },
  timerRow: {
    marginBottom: Spacing.lg,
  },
  timerText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.md,
    color: Colors.textSecondary,
  },
  timerCount: {
    fontFamily: FontFamily.bold,
    color: Colors.primary,
  },
  resendBtn: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.md,
    color: Colors.primary,
  },
  hint: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: Colors.textSecondary,
    marginBottom: Spacing.xl,
  },
  verifyBtn: { width: '100%' },
  successContainer: { alignItems: 'center', marginTop: 60 },
  successCircle: { marginBottom: Spacing.lg },
  successTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize['4xl'],
    color: Colors.success,
    marginBottom: Spacing.sm,
  },
  successSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
});
