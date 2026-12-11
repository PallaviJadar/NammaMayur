import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  KeyboardAvoidingView, Platform, TextInput, ScrollView, ActivityIndicator, Alert, Image,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { loginRider, validateMobileNumber, validateFourDigitPin } from '@fooddelivery/shared/services/authService';
import { auth, db } from '@fooddelivery/shared/firebaseConfig';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';

const Colors = { primary: '#FF6B35', primaryDark: '#E64A19', success: '#4CAF50', error: '#F44336' };
const FF = { regular: 'Poppins_400Regular', medium: 'Poppins_500Medium', semiBold: 'Poppins_600SemiBold', bold: 'Poppins_700Bold', extraBold: 'Poppins_800ExtraBold' };
const FS = { xs: 10, sm: 12, md: 14, base: 16, lg: 18, xl: 20, '2xl': 24 };

import { getPendingOrderId, clearPendingOrderId } from '../utils/navigationStore';

export default function RiderLoginScreen() {
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [error, setError] = useState('');

  // Check if rider already has an active session
  useEffect(() => {
    let isMounted = true;
    const safetyTimer = setTimeout(() => {
      if (isMounted) setCheckingAuth(false);
    }, 1500);

    const unsub = onAuthStateChanged(auth, (user) => {
      clearTimeout(safetyTimer);
      if (!isMounted) return;
      if (user) {
        const pending = getPendingOrderId();
        if (pending) {
          clearPendingOrderId();
          router.replace({
            pathname: '/active-delivery',
            params: { orderId: pending },
          });
        } else {
          router.replace('/(tabs)');
        }
      } else {
        setCheckingAuth(false);
      }
    });

    return () => {
      isMounted = false;
      clearTimeout(safetyTimer);
      unsub();
    };
  }, []);

  const handleLogin = async () => {
    setError('');
    if (!validateMobileNumber(phone)) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    if (!validateFourDigitPin(pin)) {
      setError('Please enter your 4-digit numeric login PIN.');
      return;
    }

    setLoading(true);
    try {
      await loginRider(phone.trim(), pin.trim());
      const pending = getPendingOrderId();
      if (pending) {
        clearPendingOrderId();
        router.replace({
          pathname: '/active-delivery',
          params: { orderId: pending },
        });
      } else {
        router.replace('/(tabs)');
      }
    } catch (err) {
      console.error('[Rider Login Error]:', err?.message);
      const userFriendlyMsg = err?.message || 'Authentication failed. Please check your credentials.';
      setError(userFriendlyMsg);
      Alert.alert('Sign In Failed', userFriendlyMsg);
    } finally {
      setLoading(false);
    }
  };

  if (checkingAuth) {
    return (
      <View style={[styles.loadingContainer, { backgroundColor: '#1A1A2E' }]}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={styles.loadingText}>Checking Rider Session...</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LinearGradient colors={['#FF6B35', '#E64A19', '#BF360C']} style={{ flex: 1 }} start={{x:0,y:0}} end={{x:1,y:1}}>
        <SafeAreaView style={{ flex: 1 }}>
          <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
            {/* Logo */}
            <View style={styles.logoSection}>
              <View style={styles.logoCard}>
                <Image source={require('../assets/logo.png')} style={{ width: 150, height: 95 }} resizeMode="contain" />
              </View>
              <View style={styles.riderBadge}>
                <Ionicons name="bicycle" size={14} color={Colors.primary} />
                <Text style={styles.riderBadgeText}>Rider & Driver Staff</Text>
              </View>
            </View>

            {/* Form */}
            <View style={styles.formCard}>
              <Text style={styles.title}>Rider Sign In</Text>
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
                  placeholderTextColor="#BDBDBD"
                  value={phone}
                  onChangeText={(val) => { setPhone(val.replace(/\D/g, '')); setError(''); }}
                  keyboardType="phone-pad"
                  maxLength={10}
                />
              </View>

              <Text style={styles.fieldLabel}>4-Digit Login PIN</Text>
              <View style={styles.inputWrapper}>
                <Ionicons name="key-outline" size={18} color="#BDBDBD" style={{ marginRight: 10 }} />
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  placeholder="Enter 4-digit PIN"
                  placeholderTextColor="#BDBDBD"
                  value={pin}
                  onChangeText={(val) => { setPin(val.replace(/\D/g, '')); setError(''); }}
                  keyboardType="number-pad"
                  maxLength={4}
                  secureTextEntry={!showPin}
                />
                <TouchableOpacity onPress={() => setShowPin(!showPin)} style={{ padding: 4 }}>
                  <Ionicons name={showPin ? 'eye-off-outline' : 'eye-outline'} size={18} color="#BDBDBD" />
                </TouchableOpacity>
              </View>

              <TouchableOpacity onPress={handleLogin} disabled={loading} style={styles.loginBtn}>
                <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.loginBtnGradient} start={{x:0,y:0}} end={{x:1,y:0}}>
                  {loading ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <Text style={styles.loginBtnText}>Sign In to Fleet</Text>
                      <Ionicons name="arrow-forward" size={18} color="#fff" />
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>

              <View style={styles.noticeBox}>
                <Ionicons name="information-circle-outline" size={16} color="rgba(0,0,0,0.5)" />
                <Text style={styles.noticeText}>
                  Rider accounts are registered by NammaMayur Admin. If you need account access, please contact Central Operations.
                </Text>
              </View>
            </View>

            {/* Features */}
            <View style={styles.features}>
              {[
                { icon: '💰', label: 'Live Payouts' },
                { icon: '📍', label: 'Real GPS Telemetry' },
                { icon: '⚡', label: 'Direct Operations Dispatch' },
              ].map((f, i) => (
                <View key={i} style={styles.feature}>
                  <Text style={{ fontSize: 20 }}>{f.icon}</Text>
                  <Text style={styles.featureText}>{f.label}</Text>
                </View>
              ))}
            </View>
          </ScrollView>
        </SafeAreaView>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: '#fff', fontFamily: FF.medium, marginTop: 12, fontSize: FS.sm },
  container: { padding: 24, flexGrow: 1 },
  logoSection: { alignItems: 'center', marginBottom: 28, marginTop: 16 },
  logoCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 8,
  },
  riderBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(255,255,255,0.95)', paddingHorizontal: 16,
    paddingVertical: 6, borderRadius: 20,
  },
  riderBadgeText: { fontFamily: FF.semiBold, fontSize: FS.sm, color: Colors.primary },
  formCard: {
    backgroundColor: '#fff', borderRadius: 24, padding: 24,
    marginBottom: 24,
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15, shadowRadius: 16, elevation: 10,
  },
  title: { fontFamily: FF.bold, fontSize: FS['2xl'], color: '#2D2D2D', marginBottom: 4 },
  subtitle: { fontFamily: FF.regular, fontSize: FS.md, color: '#757575', marginBottom: 16 },
  errorBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#FFEBEE', padding: 12, borderRadius: 10, marginBottom: 16,
    borderWidth: 1, borderColor: '#FFCDD2',
  },
  errorText: { fontFamily: FF.medium, fontSize: FS.xs, color: Colors.error, flex: 1 },
  fieldLabel: { fontFamily: FF.medium, fontSize: FS.xs, color: '#555', marginBottom: 6 },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1.5, borderColor: '#E0E0E0', borderRadius: 12,
    paddingHorizontal: 14, height: 52, marginBottom: 14,
  },
  prefix: { fontFamily: FF.semiBold, fontSize: FS.base, color: '#2D2D2D', marginRight: 8 },
  input: { flex: 1, fontFamily: FF.regular, fontSize: FS.base, color: '#2D2D2D' },
  loginBtn: { borderRadius: 12, overflow: 'hidden', marginTop: 6, marginBottom: 16 },
  loginBtnGradient: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, paddingVertical: 14,
  },
  loginBtnText: { fontFamily: FF.bold, fontSize: FS.base, color: '#fff' },
  noticeBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: 'rgba(0,0,0,0.04)', padding: 10, borderRadius: 8,
  },
  noticeText: { fontFamily: FF.regular, fontSize: FS.xs, color: 'rgba(0,0,0,0.6)', flex: 1, lineHeight: 16 },
  features: { flexDirection: 'row', justifyContent: 'space-around' },
  feature: { alignItems: 'center', gap: 6 },
  featureText: { fontFamily: FF.medium, fontSize: FS.xs, color: 'rgba(255,255,255,0.9)', textAlign: 'center' },
});
