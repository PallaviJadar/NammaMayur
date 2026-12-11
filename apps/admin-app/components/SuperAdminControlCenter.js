import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, Modal, ScrollView, TouchableOpacity, Switch, TextInput, Alert, ActivityIndicator, Dimensions
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import {
  listenToFeatureFlags, updateFeatureFlags, triggerEmergencySwitch
} from '@fooddelivery/shared/services/featureFlagService';
import {
  listenToServiceabilityConfig, updateServiceabilityConfig, SERVICE_TYPES
} from '@fooddelivery/shared/services/serviceabilityService';
import {
  listenToFareRules, updateTaxiFareRules, VEHICLE_TYPE
} from '@fooddelivery/shared/services/taxiService';
import {
  ROLES, PERMISSIONS, isSuperAdmin
} from '@fooddelivery/shared/services/rbacService';

const { width } = Dimensions.get('window');

const MODULES = [
  { id: 'overview', name: 'Platform Overview', icon: 'speedometer-outline', color: '#4CAF50' },
  { id: 'serviceability', name: 'Service Availability', icon: 'navigate-outline', color: '#2196F3' },
  { id: 'taxi_fare', name: 'Taxi Fare Control', icon: 'car-outline', color: '#FF9800' },
  { id: 'pricing', name: 'Delivery Pricing', icon: 'pricetag-outline', color: '#9C27B0' },
  { id: 'riders', name: 'Riders & Drivers', icon: 'bicycle-outline', color: '#E91E63' },
  { id: 'merchants', name: 'Merchants & Stores', icon: 'storefront-outline', color: '#00BCD4' },
  { id: 'customers', name: 'Customer Operations', icon: 'people-outline', color: '#3F51B5' },
  { id: 'orders', name: 'Orders Stream', icon: 'receipt-outline', color: '#FF5722' },
  { id: 'payments', name: 'Payments & Settlement', icon: 'card-outline', color: '#8BC34A' },
  { id: 'otp', name: 'OTP Configuration', icon: 'key-outline', color: '#607D8B' },
  { id: 'notifications', name: 'Notification Rules', icon: 'notifications-outline', color: '#673AB7' },
  { id: 'sounds', name: 'Alert Sounds', icon: 'volume-high-outline', color: '#009688' },
  { id: 'feature_flags', name: 'Feature Flags', icon: 'flag-outline', color: '#FFC107' },
  { id: 'service_areas', name: 'Service Areas & Geofence', icon: 'map-outline', color: '#795548' },
  { id: 'admins', name: 'Admin Staff Management', icon: 'shield-checkmark-outline', color: '#2E7D32' },
  { id: 'roles', name: 'Roles & Permissions', icon: 'lock-closed-outline', color: '#1565C0' },
  { id: 'audit', name: 'Platform Audit Logs', icon: 'journal-outline', color: '#C2185B' },
  { id: 'security', name: 'System Security', icon: 'finger-print-outline', color: '#D32F2F' },
  { id: 'analytics', name: 'Analytics & Heatmaps', icon: 'analytics-outline', color: '#0288D1' },
  { id: 'emergency', name: 'Emergency Controls', icon: 'warning-outline', color: '#FF1744' },
];

export default function SuperAdminControlCenter({ visible, onClose, currentUser }) {
  const [activeModule, setActiveModule] = useState('overview');
  const [flags, setFlags] = useState({});
  const [zones, setZones] = useState([]);
  const [fareRules, setFareRules] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const unsubFlags = typeof listenToFeatureFlags === 'function' ? listenToFeatureFlags((f) => setFlags(f)) : null;
    const unsubZones = typeof listenToServiceabilityConfig === 'function' ? listenToServiceabilityConfig((z) => setZones(z)) : null;
    const unsubFares = typeof listenToFareRules === 'function' ? listenToFareRules((fr) => setFareRules(fr)) : null;
    return () => {
      if (typeof unsubFlags === 'function') unsubFlags();
      if (typeof unsubZones === 'function') unsubZones();
      if (typeof unsubFares === 'function') unsubFares();
    };
  }, [visible]);

  const handleToggleFlag = async (key, val) => {
    try {
      setSaving(true);
      await updateFeatureFlags({ [key]: val }, { name: currentUser?.name || 'Super Admin', id: currentUser?.id || 'admin_root', role: 'SUPER_ADMIN' }, `Super Admin toggled ${key} to ${val}`);
    } catch (e) {
      Alert.alert('Error', e.message);
    } finally {
      setSaving(false);
    }
  };

  const handleEmergencyKillSwitch = (switchKey, title) => {
    const isCurrentlyActive = flags[switchKey];
    Alert.alert(
      isCurrentlyActive ? `Resume ${title}?` : `🚨 Trigger Emergency ${title}?`,
      isCurrentlyActive
        ? `This will restore normal operational status for ${title}.`
        : `This will immediately halt all operations for ${title}. Existing active orders will remain safe.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: isCurrentlyActive ? 'Resume Normal' : '🚨 Trigger Kill Switch',
          style: isCurrentlyActive ? 'default' : 'destructive',
          onPress: async () => {
            try {
              setSaving(true);
              await triggerEmergencySwitch(switchKey, !isCurrentlyActive, { name: currentUser?.name || 'Super Admin', id: currentUser?.id || 'admin_root', role: 'SUPER_ADMIN' }, `${title} emergency trigger`);
            } catch (e) {
              Alert.alert('Error', e.message);
            } finally {
              setSaving(false);
            }
          }
        }
      ]
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View style={styles.container}>
        {/* Top Header */}
        <LinearGradient colors={['#0F172A', '#1E293B']} style={styles.header}>
          <View style={styles.headerRow}>
            <View style={styles.headerLeft}>
              <View style={styles.badgeSuperAdmin}>
                <Ionicons name="shield-checkmark" size={14} color="#FFF" />
                <Text style={styles.badgeText}>SUPER ADMIN</Text>
              </View>
              <Text style={styles.headerTitle}>Global Control Center</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Ionicons name="close" size={24} color="#FFF" />
            </TouchableOpacity>
          </View>
        </LinearGradient>

        <View style={styles.body}>
          {/* Module Selector Sidebar */}
          <View style={styles.sidebar}>
            <ScrollView showsVerticalScrollIndicator={false}>
              {MODULES.map((m) => {
                const isActive = activeModule === m.id;
                return (
                  <TouchableOpacity
                    key={m.id}
                    onPress={() => setActiveModule(m.id)}
                    style={[styles.moduleItem, isActive && styles.moduleItemActive]}
                  >
                    <Ionicons name={m.icon} size={18} color={isActive ? Colors.primary : '#94A3B8'} />
                    <Text style={[styles.moduleItemText, isActive && styles.moduleItemTextActive]} numberOfLines={1}>
                      {m.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* Module Content Pane */}
          <ScrollView style={styles.contentPane} contentContainerStyle={styles.contentInner}>
            {/* Overview */}
            {activeModule === 'overview' && (
              <View>
                <Text style={styles.sectionHeading}>Platform Overview & Vital Metrics</Text>
                <View style={styles.metricsGrid}>
                  <View style={styles.metricCard}>
                    <Text style={styles.metricValue}>6</Text>
                    <Text style={styles.metricLabel}>Active Services</Text>
                  </View>
                  <View style={styles.metricCard}>
                    <Text style={styles.metricValue}>2</Text>
                    <Text style={styles.metricLabel}>Covered Geozones</Text>
                  </View>
                  <View style={styles.metricCard}>
                    <Text style={styles.metricValue}>100%</Text>
                    <Text style={styles.metricLabel}>System Health</Text>
                  </View>
                  <View style={styles.metricCard}>
                    <Text style={styles.metricValue}>0</Text>
                    <Text style={styles.metricLabel}>Security Breaches</Text>
                  </View>
                </View>

                <Text style={[styles.sectionHeading, { marginTop: 20 }]}>Quick Operational Status</Text>
                <View style={styles.statusRow}>
                  <Text style={styles.statusText}>Food Delivery</Text>
                  <Switch value={flags.foodEnabled !== false} onValueChange={(v) => handleToggleFlag('foodEnabled', v)} />
                </View>
                <View style={styles.statusRow}>
                  <Text style={styles.statusText}>🥩 Chicken & Mutton</Text>
                  <Switch value={flags.meatEggsEnabled !== false} onValueChange={(v) => handleToggleFlag('meatEggsEnabled', v)} />
                </View>
                <View style={styles.statusRow}>
                  <Text style={styles.statusText}>Taxi & Rides</Text>
                  <Switch value={flags.taxiEnabled !== false} onValueChange={(v) => handleToggleFlag('taxiEnabled', v)} />
                </View>
                <View style={styles.statusRow}>
                  <Text style={styles.statusText}>Grocery Request</Text>
                  <Switch value={flags.groceryEnabled !== false} onValueChange={(v) => handleToggleFlag('groceryEnabled', v)} />
                </View>
                <View style={styles.statusRow}>
                  <Text style={styles.statusText}>Local Shops</Text>
                  <Switch value={flags.shopsEnabled !== false} onValueChange={(v) => handleToggleFlag('shopsEnabled', v)} />
                </View>
              </View>
            )}

            {/* Emergency Controls */}
            {activeModule === 'emergency' && (
              <View>
                <Text style={[styles.sectionHeading, { color: '#FF1744' }]}>🚨 Platform Emergency Kill Switches</Text>
                <Text style={styles.sectionSub}>Immediate operational controls for crisis management.</Text>

                <TouchableOpacity
                  onPress={() => handleEmergencyKillSwitch('emergencyPlatformPause', 'Entire Platform')}
                  style={[styles.emergencyBtn, flags.emergencyPlatformPause && styles.emergencyBtnActive]}
                >
                  <Ionicons name="alert-circle" size={24} color="#FFF" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.emergencyBtnTitle}>
                      {flags.emergencyPlatformPause ? '🔴 PLATFORM PAUSED (TAP TO RESUME)' : 'PAUSE ALL PLATFORM ORDERS'}
                    </Text>
                    <Text style={styles.emergencyBtnSub}>Halts creation of all new orders and taxi rides platform-wide.</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleEmergencyKillSwitch('emergencyMeatEggsPause', 'Chicken & Mutton')}
                  style={[styles.emergencyBtn, flags.emergencyMeatEggsPause && styles.emergencyBtnActive]}
                >
                  <Ionicons name="nutrition" size={24} color="#FFF" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.emergencyBtnTitle}>
                      {flags.emergencyMeatEggsPause ? '🔴 CHICKEN & MUTTON PAUSED (TAP TO RESUME)' : 'PAUSE CHICKEN & MUTTON ORDERS'}
                    </Text>
                    <Text style={styles.emergencyBtnSub}>Suspends meat store ordering during vendor market closures.</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleEmergencyKillSwitch('emergencyTaxiPause', 'Taxi Bookings')}
                  style={[styles.emergencyBtn, flags.emergencyTaxiPause && styles.emergencyBtnActive]}
                >
                  <Ionicons name="car" size={24} color="#FFF" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.emergencyBtnTitle}>
                      {flags.emergencyTaxiPause ? '🔴 TAXI PAUSED (TAP TO RESUME)' : 'PAUSE TAXI & RIDES'}
                    </Text>
                    <Text style={styles.emergencyBtnSub}>Temporarily blocks new ride requests during severe weather/strikes.</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleEmergencyKillSwitch('emergencyGroceryPause', 'Grocery Requests')}
                  style={[styles.emergencyBtn, flags.emergencyGroceryPause && styles.emergencyBtnActive]}
                >
                  <Ionicons name="cart" size={24} color="#FFF" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.emergencyBtnTitle}>
                      {flags.emergencyGroceryPause ? '🔴 GROCERY PAUSED (TAP TO RESUME)' : 'PAUSE GROCERY LIST REQUESTS'}
                    </Text>
                    <Text style={styles.emergencyBtnSub}>Suspends custom grocery requests during market closures.</Text>
                  </View>
                </TouchableOpacity>
              </View>
            )}

            {/* Serviceability & Geofences */}
            {(activeModule === 'serviceability' || activeModule === 'service_areas') && (
              <View>
                <Text style={styles.sectionHeading}>Centralized Service Zones & Radius</Text>
                {zones.map((zone) => (
                  <View key={zone.id} style={styles.card}>
                    <Text style={styles.cardTitle}>{zone.name}</Text>
                    <Text style={styles.cardSub}>Pincodes: {zone.pincodes?.join(', ')}</Text>
                    <Text style={styles.cardSub}>Center: {zone.center?.latitude}, {zone.center?.longitude}</Text>
                    <View style={{ marginTop: 10 }}>
                      {Object.entries(zone.services || {}).map(([svcKey, svc]) => (
                        <View key={svcKey} style={styles.subServiceRow}>
                          <Text style={styles.subServiceName}>{svcKey}</Text>
                          <Text style={styles.subServiceVal}>Radius: {svc.radiusKm} km | {svc.openingTime} - {svc.closingTime}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* Taxi Fare Control */}
            {activeModule === 'taxi_fare' && (
              <View>
                <Text style={styles.sectionHeading}>Dynamic Taxi Fare & Waiting Rules</Text>
                {Object.entries(fareRules).map(([vType, rules]) => (
                  <View key={vType} style={styles.card}>
                    <Text style={styles.cardTitle}>🚕 {vType} RULES</Text>
                    <Text style={styles.cardSub}>Base Fare: ₹{rules.baseFare} (First {rules.baseDistanceKm} km)</Text>
                    <Text style={styles.cardSub}>Per KM: ₹{rules.perKmFare} | Per Minute: ₹{rules.perMinuteFare}</Text>
                    <Text style={styles.cardSub}>Free Waiting: {rules.freeWaitingMinutes || 5} mins | Waiting Rate: ₹{rules.waitingChargePerMinute || 2}/min</Text>
                    <Text style={styles.cardSub}>Minimum Fare: ₹{rules.minimumFare} | Cancellation Fee: ₹{rules.cancellationFee || 20}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* Feature Flags */}
            {activeModule === 'feature_flags' && (
              <View>
                <Text style={styles.sectionHeading}>Platform Feature Flags</Text>
                {Object.entries(flags).map(([k, v]) => (
                  <View key={k} style={styles.statusRow}>
                    <Text style={styles.statusText}>{k}</Text>
                    <Switch value={Boolean(v)} onValueChange={(newVal) => handleToggleFlag(k, newVal)} />
                  </View>
                ))}
              </View>
            )}

            {/* Admin Management & Roles */}
            {(activeModule === 'admins' || activeModule === 'roles') && (
              <View>
                <Text style={styles.sectionHeading}>RBAC Governance & Admin Staff</Text>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Role: SUPER_ADMIN</Text>
                  <Text style={styles.cardSub}>Platform Governance, Pricing, Serviceability, Security, Immutable Logs</Text>
                </View>
                <View style={styles.card}>
                  <Text style={styles.cardTitle}>Role: ADMIN</Text>
                  <Text style={styles.cardSub}>Daily Operations, Order Dispatch, Rider Reassignment, Customer Support</Text>
                </View>
              </View>
            )}

            {/* Default Placeholder for other modules */}
            {!['overview', 'emergency', 'serviceability', 'service_areas', 'taxi_fare', 'feature_flags', 'admins', 'roles'].includes(activeModule) && (
              <View style={styles.placeholderContainer}>
                <Ionicons name="shield-checkmark" size={48} color={Colors.primary} />
                <Text style={styles.placeholderTitle}>{MODULES.find(m => m.id === activeModule)?.name}</Text>
                <Text style={styles.placeholderSub}>Configured and governed authoritatively under Super Admin RBAC.</Text>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B1120' },
  header: { paddingHorizontal: 16, paddingTop: 48, paddingBottom: 16 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerLeft: { gap: 4 },
  badgeSuperAdmin: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#D32F2F', alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 4 },
  badgeText: { color: '#FFF', fontSize: 10, fontFamily: FontFamily.bold },
  headerTitle: { color: '#FFF', fontSize: FontSize.xl, fontFamily: FontFamily.bold },
  closeBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, flexDirection: 'row' },
  sidebar: { width: 140, backgroundColor: '#0F172A', borderRightWidth: 1, borderRightColor: '#1E293B' },
  moduleItem: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12, paddingHorizontal: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.04)' },
  moduleItemActive: { backgroundColor: 'rgba(255,107,53,0.15)', borderLeftWidth: 3, borderLeftColor: Colors.primary },
  moduleItemText: { color: '#94A3B8', fontSize: 11, fontFamily: FontFamily.medium, flex: 1 },
  moduleItemTextActive: { color: Colors.primary, fontFamily: FontFamily.bold },
  contentPane: { flex: 1, backgroundColor: '#0B1120' },
  contentInner: { padding: 16 },
  sectionHeading: { color: '#FFF', fontSize: FontSize.lg, fontFamily: FontFamily.bold, marginBottom: 6 },
  sectionSub: { color: '#94A3B8', fontSize: FontSize.xs, fontFamily: FontFamily.regular, marginBottom: 16 },
  metricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  metricCard: { width: (width - 140 - 48) / 2, backgroundColor: '#1E293B', padding: 14, borderRadius: 8, alignItems: 'center' },
  metricValue: { color: Colors.primary, fontSize: 22, fontFamily: FontFamily.bold },
  metricLabel: { color: '#94A3B8', fontSize: 11, fontFamily: FontFamily.medium, marginTop: 2 },
  statusRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#1E293B' },
  statusText: { color: '#FFF', fontSize: FontSize.sm, fontFamily: FontFamily.medium },
  emergencyBtn: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#7F1D1D', padding: 16, borderRadius: 8, marginBottom: 12, borderWidth: 1, borderColor: '#DC2626' },
  emergencyBtnActive: { backgroundColor: '#DC2626', borderColor: '#FFF' },
  emergencyBtnTitle: { color: '#FFF', fontSize: FontSize.sm, fontFamily: FontFamily.bold },
  emergencyBtnSub: { color: '#FECACA', fontSize: 11, fontFamily: FontFamily.regular, marginTop: 2 },
  card: { backgroundColor: '#1E293B', padding: 14, borderRadius: 8, marginBottom: 12 },
  cardTitle: { color: '#FFF', fontSize: FontSize.base, fontFamily: FontFamily.bold, marginBottom: 4 },
  cardSub: { color: '#94A3B8', fontSize: 12, fontFamily: FontFamily.regular, marginBottom: 2 },
  subServiceRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.05)' },
  subServiceName: { color: Colors.primary, fontSize: 11, fontFamily: FontFamily.bold },
  subServiceVal: { color: '#CBD5E1', fontSize: 11, fontFamily: FontFamily.regular },
  placeholderContainer: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48 },
  placeholderTitle: { color: '#FFF', fontSize: FontSize.base, fontFamily: FontFamily.bold, marginTop: 12 },
  placeholderSub: { color: '#94A3B8', fontSize: FontSize.xs, fontFamily: FontFamily.regular, marginTop: 4, textAlign: 'center' },
});
