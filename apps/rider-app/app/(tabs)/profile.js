import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator, Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Toast } from '../../components/ui/Toast';
import { auth, db } from '@fooddelivery/shared/firebaseConfig';
import { logout } from '@fooddelivery/shared/services/authService';
import { doc, getDoc } from 'firebase/firestore';
import { useRiderNotifications } from '../../context/NotificationContext';

const Colors = { primary: '#FF6B35', primaryDark: '#E64A19', success: '#4CAF50', error: '#F44336', warning: '#FFC107' };
const FF = { regular: 'Poppins_400Regular', medium: 'Poppins_500Medium', semiBold: 'Poppins_600SemiBold', bold: 'Poppins_700Bold', extraBold: 'Poppins_800ExtraBold' };
const FS = { xs: 10, sm: 12, md: 14, base: 16, lg: 18, xl: 20, '2xl': 24 };

function StarRating({ rating }) {
  const num = typeof rating === 'number' ? rating : 5.0;
  return (
    <View style={{ flexDirection: 'row', gap: 3, alignItems: 'center' }}>
      {[1, 2, 3, 4, 5].map(s => (
        <Ionicons key={s} name={s <= Math.floor(num) ? 'star' : s - 0.5 <= num ? 'star-half' : 'star-outline'} size={14} color={Colors.warning} />
      ))}
      <Text style={{ fontFamily: FF.semiBold, fontSize: FS.sm, color: Colors.warning, marginLeft: 4 }}>{num.toFixed(1)}</Text>
    </View>
  );
}

function DocStatusBadge({ status }) {
  const isVerified = status === 'Verified' || status === 'Linked' || status === 'online' || status === 'active';
  return (
    <View style={[styles.docBadge, { backgroundColor: isVerified ? Colors.success + '20' : Colors.warning + '20' }]}>
      <Ionicons name={isVerified ? 'checkmark-circle' : 'time'} size={12} color={isVerified ? Colors.success : Colors.warning} />
      <Text style={[styles.docBadgeText, { color: isVerified ? Colors.success : Colors.warning }]}>{isVerified ? 'Verified' : 'Pending'}</Text>
    </View>
  );
}

export default function RiderProfileScreen() {
  const { unreadCount = 0 } = useRiderNotifications?.() || {};
  const [rider, setRider] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProfile = async () => {
      const user = auth.currentUser;
      if (!user) {
        router.replace('/');
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'riders', user.uid));
        if (snap.exists()) {
          setRider(snap.data());
        } else {
          setRider({
            name: 'Staff Rider',
            phone: user.email?.split('@')[0] || '9876543210',
            vehicleType: 'BIKE',
            vehicleNumber: 'KA-01-EX-1234',
            rating: 5.0,
            totalDeliveries: 0,
          });
        }
      } catch (e) {
        console.error('[RiderProfile] Error:', e?.message);
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, []);

  const handleLogout = async () => {
    const doLogout = async () => {
      try {
        await logout();
        Toast.success('Signed out successfully');
        router.replace('/');
      } catch (err) {
        console.error('[RiderProfile] Logout error:', err);
        router.replace('/');
      }
    };

    if (Platform.OS === 'web') {
      const confirmed = typeof window !== 'undefined' && window.confirm
        ? window.confirm('Are you sure you want to sign out of the Rider App?')
        : true;
      if (confirmed) {
        await doLogout();
      }
    } else {
      Alert.alert('Sign Out', 'Are you sure you want to sign out of the Rider App?', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: doLogout,
        },
      ]);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  const rData = rider || {
    name: 'Rider Staff',
    phone: '',
    vehicleType: 'BIKE',
    vehicleNumber: 'KA-01',
    rating: 5.0,
    totalDeliveries: 0,
  };

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: '#1A1A2E' }}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>My Profile</Text>
        </View>
      </SafeAreaView>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Profile Card */}
        <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.profileCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
          <View style={styles.profileBg} />
          <View style={styles.profileAvatar}>
            <Text style={{ fontSize: 40 }}>🧑‍✈️</Text>
          </View>
          <Text style={styles.profileName}>{rData.name || 'Suresh Kumar'}</Text>
          <Text style={styles.profilePhone}>
            {(rData.mobileNumber || rData.phone || '').startsWith('+91')
              ? (rData.mobileNumber || rData.phone)
              : `+91 ${rData.mobileNumber || rData.phone || '9876500000'}`}
          </Text>
          <StarRating rating={rData.rating} />
          <View style={styles.profileStats}>
            <View style={styles.profileStat}>
              <Text style={styles.profileStatValue}>{rData.totalDeliveries || 0}</Text>
              <Text style={styles.profileStatLabel}>Deliveries</Text>
            </View>
            <View style={styles.profileStatSep} />
            <View style={styles.profileStat}>
              <Text style={styles.profileStatValue}>{(rData.rating || 5.0).toFixed(1)}</Text>
              <Text style={styles.profileStatLabel}>Rating</Text>
            </View>
            <View style={styles.profileStatSep} />
            <View style={styles.profileStat}>
              <Text style={styles.profileStatValue}>{rData.driverType || 'BOTH'}</Text>
              <Text style={styles.profileStatLabel}>Duty Type</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Vehicle Info */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>🛵 Vehicle Details</Text>
          {[
            { label: 'Vehicle Type', value: rData.vehicleType || 'BIKE', icon: 'bicycle' },
            { label: 'Plate Number', value: rData.vehicleNumber || 'KA-01-EX-1234', icon: 'card' },
            { label: 'License No.', value: rData.licenseNumber || 'Verified', icon: 'document-text' },
          ].map((item, i) => (
            <View key={i} style={styles.detailRow}>
              <Ionicons name={item.icon} size={16} color={Colors.primary} />
              <Text style={styles.detailLabel}>{item.label}</Text>
              <Text style={styles.detailValue}>{item.value}</Text>
            </View>
          ))}
        </View>

        {/* Document Status */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>📋 Verification Status</Text>
          {[
            { label: "Driver's License", status: 'Verified', icon: 'document-text' },
            { label: 'Vehicle Registration (RC)', status: 'Verified', icon: 'car' },
            { label: 'Fleet Status', status: rData.status || 'online', icon: 'shield-checkmark' },
          ].map((docItem, i) => (
            <View key={i} style={styles.docRow}>
              <View style={[styles.docIcon, { backgroundColor: Colors.primary + '15' }]}>
                <Ionicons name={docItem.icon} size={18} color={Colors.primary} />
              </View>
              <Text style={styles.docLabel}>{docItem.label}</Text>
              <DocStatusBadge status={docItem.status} />
            </View>
          ))}
        </View>

        {/* Operational Alerts & Notifications */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>🔔 Operational Alerts & Updates</Text>
          <TouchableOpacity
            onPress={() => router.push('/notifications')}
            style={[styles.menuRow, { borderBottomWidth: 0 }]}
            id="rider-profile-notifications-btn"
          >
            <View style={[styles.docIcon, { backgroundColor: Colors.primary + '15' }]}>
              <Ionicons name="notifications-outline" size={18} color={Colors.primary} />
            </View>
            <Text style={styles.docLabel}>Rider Notifications Inbox</Text>
            {unreadCount > 0 ? (
              <View style={{ backgroundColor: Colors.error, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, marginRight: 8 }}>
                <Text style={{ color: '#fff', fontSize: 11, fontFamily: FF.bold }}>{unreadCount} New</Text>
              </View>
            ) : null}
            <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.4)" />
          </TouchableOpacity>
        </View>

        {/* Legal, Safety & Support */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>⚖️ Legal, Safety & Support</Text>
          <TouchableOpacity onPress={() => router.push('/support')} style={styles.menuRow}>
            <View style={[styles.docIcon, { backgroundColor: '#3B82F615' }]}>
              <Ionicons name="headset-outline" size={18} color="#3B82F6" />
            </View>
            <Text style={styles.docLabel}>Help & Fleet Support</Text>
            <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.4)" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/privacy-policy')} style={styles.menuRow}>
            <View style={[styles.docIcon, { backgroundColor: '#10B98115' }]}>
              <Ionicons name="shield-checkmark-outline" size={18} color="#10B981" />
            </View>
            <Text style={styles.docLabel}>Rider Privacy Policy</Text>
            <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.4)" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/terms')} style={styles.menuRow}>
            <View style={[styles.docIcon, { backgroundColor: '#F59E0B15' }]}>
              <Ionicons name="document-text-outline" size={18} color="#F59E0B" />
            </View>
            <Text style={styles.docLabel}>Terms & Conditions</Text>
            <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.4)" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/delete-account')} style={[styles.menuRow, { borderBottomWidth: 0 }]}>
            <View style={[styles.docIcon, { backgroundColor: Colors.error + '15' }]}>
              <Ionicons name="trash-outline" size={18} color={Colors.error} />
            </View>
            <Text style={[styles.docLabel, { color: Colors.error }]}>Delete Rider Account</Text>
            <Ionicons name="chevron-forward" size={16} color={Colors.error} />
          </TouchableOpacity>
        </View>

        {/* Logout */}
        <TouchableOpacity onPress={handleLogout} style={styles.logoutBtn}>
          <Ionicons name="log-out-outline" size={20} color={Colors.error} />
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>

        <Text style={styles.version}>NammaMayur Rider v1.0.0 • Verified Staff</Text>
        <View style={{ height: 80 }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F0F23' },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 12,
  },
  headerTitle: { fontFamily: FF.bold, fontSize: FS.xl, color: '#fff' },
  profileCard: {
    marginHorizontal: 16, borderRadius: 24, padding: 20,
    alignItems: 'center', marginBottom: 12, overflow: 'hidden', position: 'relative',
  },
  profileBg: {
    position: 'absolute', width: 200, height: 200, borderRadius: 100,
    backgroundColor: 'rgba(255,255,255,0.08)', top: -80, right: -60,
  },
  profileAvatar: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: 'rgba(255,255,255,0.4)', marginBottom: 10,
  },
  profileName: { fontFamily: FF.bold, fontSize: FS['2xl'], color: '#fff', marginBottom: 4 },
  profilePhone: { fontFamily: FF.regular, fontSize: FS.sm, color: 'rgba(255,255,255,0.8)', marginBottom: 10 },
  profileStats: { flexDirection: 'row', marginTop: 16, width: '100%' },
  profileStat: { flex: 1, alignItems: 'center' },
  profileStatValue: { fontFamily: FF.bold, fontSize: FS.base, color: '#fff' },
  profileStatLabel: { fontFamily: FF.regular, fontSize: FS.xs, color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  profileStatSep: { width: 1, backgroundColor: 'rgba(255,255,255,0.3)' },
  card: {
    marginHorizontal: 16, backgroundColor: '#1A1A2E', borderRadius: 20,
    padding: 16, marginBottom: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)',
  },
  cardTitle: { fontFamily: FF.bold, fontSize: FS.base, color: '#fff', marginBottom: 14 },
  detailRow: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  detailLabel: { fontFamily: FF.regular, fontSize: FS.sm, color: 'rgba(255,255,255,0.5)', width: 100 },
  detailValue: { flex: 1, fontFamily: FF.medium, fontSize: FS.sm, color: '#fff', textAlign: 'right' },
  docRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  menuRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  docIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  docLabel: { flex: 1, fontFamily: FF.medium, fontSize: FS.sm, color: '#fff' },
  docBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 20 },
  docBadgeText: { fontFamily: FF.semiBold, fontSize: FS.xs },
  logoutBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
    marginHorizontal: 16, marginBottom: 12, paddingVertical: 14,
    backgroundColor: Colors.error + '15', borderRadius: 16,
    borderWidth: 1, borderColor: Colors.error + '30',
  },
  logoutText: { fontFamily: FF.bold, fontSize: FS.base, color: Colors.error },
  version: {
    textAlign: 'center', fontFamily: FF.regular,
    fontSize: FS.xs, color: 'rgba(255,255,255,0.3)', marginBottom: 8,
  },
});
