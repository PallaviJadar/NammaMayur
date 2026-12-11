import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity,
  KeyboardAvoidingView, Platform, TextInput, ActivityIndicator, Alert, Image,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../constants/theme';
import { Toast } from '../components/ui/Toast';
import { loginAdmin } from '@fooddelivery/shared/services/authService';
import { auth } from '@fooddelivery/shared/firebaseConfig';
import { onAuthStateChanged } from 'firebase/auth';

const theme = {
  primary: '#FF6B35',
  primaryDark: '#E64A19',
  accent: '#2D2D2D',
  background: '#F0F2F5',
  card: '#FFFFFF',
  text: '#2D2D2D',
  textSecondary: '#757575',
  border: '#E0E0E0',
};

export default function AdminLoginScreen() {
  const [email, setEmail] = useState('admin@example.com');
  const [password, setPassword] = useState('admin123456');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);

  // Check if admin is already authenticated
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (user) {
        router.replace('/(tabs)');
      }
      setCheckingAuth(false);
    });
    return () => unsub();
  }, []);

  const handleLogin = async () => {
    const cleanIdentifier = email.trim();
    if (!cleanIdentifier || !password) {
      Toast.error('Please enter administrator email/phone and password.');
      return;
    }

    setLoading(true);
    try {
      await loginAdmin(cleanIdentifier, password);
      Toast.success('Admin authenticated successfully!');
      router.replace('/(tabs)');
    } catch (err) {
      console.error('[Admin Login Error]:', err?.message);
      let msg = err?.message || 'Authentication failed.';
      if (
        err?.code === 'auth/invalid-credential' ||
        err?.code === 'auth/wrong-password' ||
        err?.code === 'auth/user-not-found' ||
        msg.includes('invalid-credential') ||
        msg.includes('wrong-password') ||
        msg.includes('user-not-found') ||
        msg.includes('INVALID_LOGIN_CREDENTIALS')
      ) {
        msg = 'Invalid administrator credentials.';
      } else if (err?.code === 'auth/network-request-failed' || msg.includes('network-request-failed') || msg.includes('Network request failed')) {
        msg = 'Unable to connect to authentication service. Please check your internet connection and try again.';
      }
      Alert.alert('Authentication Failed', msg);
      Toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  if (checkingAuth) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center', backgroundColor: '#0F0F23' }]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={{ color: '#fff', fontFamily: FontFamily.medium, marginTop: 12 }}>
          Checking Administrator Session...
        </Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LinearGradient colors={['#1A1A2E', '#0F0F23']} style={styles.container}>
        <SafeAreaView style={{ flex: 1, justifyContent: 'center', padding: Spacing.xl }}>
          {/* Logo */}
          <View style={styles.logoSection}>
            <View style={styles.logoCard}>
              <Image source={require('../assets/logo.png')} style={{ width: 150, height: 95 }} resizeMode="contain" />
            </View>
            <View style={styles.adminBadge}>
              <Ionicons name="shield-checkmark" size={14} color={theme.primary} />
              <Text style={styles.adminBadgeText}>Admin Operations Center</Text>
            </View>
          </View>

          {/* Form */}
          <View style={styles.formCard}>
            <Text style={styles.loginTitle}>Admin Sign In</Text>
            <Text style={styles.loginSubtitle}>Central Operations Controller Access</Text>

            <View style={styles.inputWrapper}>
              <Ionicons name="person-outline" size={20} color={theme.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                placeholder="Admin Email or Registered Phone"
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={email}
                onChangeText={setEmail}
                keyboardType="default"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>

            <View style={styles.inputWrapper}>
              <Ionicons name="lock-closed-outline" size={20} color={theme.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder="Password"
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={{ padding: 8 }}>
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={20} color={theme.textSecondary} />
              </TouchableOpacity>
            </View>

            <TouchableOpacity onPress={handleLogin} disabled={loading} style={styles.loginBtn}>
              <LinearGradient colors={[theme.primary, theme.primaryDark]} style={styles.loginBtnGradient} start={{x:0,y:0}} end={{x:1,y:0}}>
                {loading ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <>
                    <Text style={styles.loginBtnText}>Sign In to NammaMayur Admin</Text>
                    <Ionicons name="arrow-forward" size={20} color="#fff" />
                  </>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>

          <Text style={styles.footer}>NammaMayur Multi-Service Operations Center • Secure Access</Text>
        </SafeAreaView>
      </LinearGradient>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  logoSection: { alignItems: 'center', marginBottom: Spacing.xl },
  logoCard: {
    backgroundColor: '#fff',
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    ...Platform.select({
      web: { boxShadow: '0 4px 10px rgba(0,0,0,0.25)' },
      default: {
        shadowColor: '#000',
        shadowOpacity: 0.25,
        shadowRadius: 10,
        elevation: 8,
      },
    }),
  },
  adminBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: 'rgba(255,107,53,0.2)', paddingHorizontal: 16, paddingVertical: 6,
    borderRadius: BorderRadius.full, borderWidth: 1, borderColor: 'rgba(255,107,53,0.3)',
  },
  adminBadgeText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: Colors.primary || '#FF6B35' },
  formCard: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: BorderRadius.xl, padding: Spacing.xl,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
  },
  loginTitle: { fontFamily: FontFamily.bold, fontSize: FontSize['2xl'], color: '#fff', marginBottom: 4 },
  loginSubtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.md, color: 'rgba(255,255,255,0.6)', marginBottom: Spacing.lg },
  inputWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md, marginBottom: Spacing.md,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)', height: 52,
  },
  inputIcon: { marginRight: 10 },
  input: {
    flex: 1, fontFamily: FontFamily.regular,
    fontSize: FontSize.md, color: '#fff',
  },
  loginBtn: { borderRadius: BorderRadius.md, overflow: 'hidden', marginTop: Spacing.sm },
  loginBtnGradient: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, paddingVertical: Spacing.md,
  },
  loginBtnText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.base, color: '#fff' },
  footer: {
    textAlign: 'center', marginTop: Spacing.xl,
    fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.4)',
  },
});
