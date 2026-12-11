import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Modal, FlatList, Switch
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import { Toast } from '../../components/ui/Toast';
import { registerDriver, getAvailableRiders, DRIVER_TYPES, VEHICLE_TYPES } from '@fooddelivery/shared/services/riderService';
import { adminCreateRiderAccount, validateFourDigitPin } from '@fooddelivery/shared/services/authService';
import { createAdvertisement, getAdvertisements, AD_TYPE } from '@fooddelivery/shared/services/adService';
import { listenToFareSettings, updateFareSettings, DEFAULT_FARE_RULES } from '@fooddelivery/shared/services/taxiService';

const SERVICE_MODULES = [
  { id: 'drivers', title: '🛵 Driver Staff Onboarding', subtitle: 'Register & manage delivery/taxi drivers', color: '#4CAF50' },
  { id: 'grocery', title: '🛒 Grocery Request Hub', subtitle: 'Process custom customer shopping lists', color: '#FF9800' },
  { id: 'taxi', title: '🚕 Taxi Fare & Dispatch Control', subtitle: 'Dynamic base rates, per-km rates & ride settings', color: '#2196F3' },
  { id: 'advertising', title: '📢 Advertising & Campaigns', subtitle: 'Affiliate Marketing & Business Promotions', color: '#9C27B0' },
];

export default function AdminServicesHubScreen() {
  const [activeModule, setActiveModule] = useState('drivers');
  const [fareRules, setFareRules] = useState(DEFAULT_FARE_RULES);
  const [editingVehicle, setEditingVehicle] = useState('AUTO');
  const [savingFare, setSavingFare] = useState(false);

  // Drivers State
  const [drivers, setDrivers] = useState([]);
  const [isDriverModalOpen, setIsDriverModalOpen] = useState(false);
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [driverPin, setDriverPin] = useState('');
  const [driverEmail, setDriverEmail] = useState('');
  const [driverType, setDriverType] = useState(DRIVER_TYPES.BOTH);
  const [vehicleType, setVehicleType] = useState(VEHICLE_TYPES.BIKE);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [savingDriver, setSavingDriver] = useState(false);

  // Advertising State
  const [ads, setAds] = useState([]);
  const [isAdModalOpen, setIsAdModalOpen] = useState(false);
  const [adTitle, setAdTitle] = useState('');
  const [adType, setAdType] = useState(AD_TYPE.AFFILIATE);
  const [adDescription, setAdDescription] = useState('');
  const [adBannerUrl, setAdBannerUrl] = useState('');
  const [adAffiliateUrl, setAdAffiliateUrl] = useState('');
  const [adCtaText, setAdCtaText] = useState('Shop Now');

  useEffect(() => {
    loadData();
    const unsubFare = listenToFareSettings((rules) => {
      if (rules) setFareRules(rules);
    });
    return () => unsubFare();
  }, []);

  const loadData = async () => {
    try {
      const riderList = await getAvailableRiders(0, 0);
      setDrivers(riderList);
      const adList = await getAdvertisements();
      setAds(adList);
    } catch (err) {
      console.error(err);
    }
  };

  const handleRegisterDriver = async () => {
    if (!driverName.trim() || !driverPhone.trim()) {
      Toast.error('Please enter driver name and phone');
      return;
    }
    if (!validateFourDigitPin(driverPin)) {
      Toast.error('Please enter a valid 4-digit numeric login PIN');
      return;
    }
    setSavingDriver(true);
    try {
      await adminCreateRiderAccount({
        name: driverName.trim(),
        mobileNumber: driverPhone.trim(),
        driverType,
        vehicleType,
        vehicleNumber: vehicleNumber.trim() || 'KA-01-EX-1234',
        licenseNumber: licenseNumber.trim() || 'DL-9876543210',
        pin: driverPin.trim(),
      });
      Toast.success('Driver registered in Firebase Auth & Firestore!');
      setIsDriverModalOpen(false);
      setDriverName('');
      setDriverPhone('');
      setDriverPin('');
      loadData();
    } catch (err) {
      console.error(err);
      Toast.error(err?.message || 'Failed to register driver');
    } finally {
      setSavingDriver(false);
    }
  };

  const handleCreateAd = async () => {
    if (!adTitle.trim()) {
      Toast.error('Please enter campaign title');
      return;
    }
    try {
      await createAdvertisement({
        title: adTitle.trim(),
        type: adType,
        description: adDescription.trim(),
        bannerUrl: adBannerUrl.trim() || undefined,
        affiliateUrl: adAffiliateUrl.trim(),
        ctaText: adCtaText.trim(),
      });
      Toast.success('Advertising campaign created in Firebase!');
      setIsAdModalOpen(false);
      setAdTitle('');
      loadData();
    } catch (err) {
      console.error(err);
      Toast.error('Failed to create campaign');
    }
  };

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: '#1A1A2E' }}>
        <View style={styles.header}>
          <Text style={styles.brandingText}>NammaMayur Admin</Text>
          <Text style={styles.headerTitle}>Services & Operations Control Hub</Text>
        </View>

        {/* Module Selector Chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.moduleBar} contentContainerStyle={{ gap: 8, paddingHorizontal: Spacing.base }}>
          {SERVICE_MODULES.map(m => (
            <TouchableOpacity
              key={m.id}
              onPress={() => setActiveModule(m.id)}
              style={[styles.moduleChip, activeModule === m.id && { backgroundColor: m.color }]}
            >
              <Text style={[styles.moduleChipText, activeModule === m.id && { color: '#fff', fontFamily: FontFamily.bold }]}>{m.title}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </SafeAreaView>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content}>
        {/* DRIVERS MODULE */}
        {activeModule === 'drivers' && (
          <View>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>🛵 Driver & Rider Staff Management</Text>
                <Text style={styles.sectionSub}>Register drivers for Delivery, Taxi, or Multi-service operations</Text>
              </View>
              <TouchableOpacity onPress={() => setIsDriverModalOpen(true)} style={styles.actionBtn}>
                <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.actionGradient}>
                  <Ionicons name="person-add" size={16} color="#fff" />
                  <Text style={styles.actionBtnText}>Add Driver</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>

            {drivers.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="bicycle-outline" size={48} color="rgba(255,255,255,0.4)" />
                <Text style={styles.emptyTitle}>No active drivers registered in Firebase.</Text>
                <Text style={styles.emptySub}>Click "+ Add Driver" to onboard your first staff driver.</Text>
              </View>
            ) : (
              drivers.map(d => (
                <View key={d.id} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardName}>🧑‍✈️ {d.name}</Text>
                    <View style={[styles.badge, { backgroundColor: Colors.success + '25' }]}>
                      <Text style={[styles.badgeText, { color: Colors.success }]}>● {d.status || 'Online'}</Text>
                    </View>
                  </View>
                  <Text style={styles.cardSub}>📞 +91 {d.phone} • Type: {d.driverType || 'BOTH'}</Text>
                  <Text style={styles.cardMeta}>🚘 Vehicle: {d.vehicleType || 'BIKE'} ({d.vehicleNumber || 'KA-01-EX-1234'})</Text>
                </View>
              ))
            )}
          </View>
        )}

        {/* GROCERY MODULE */}
        {activeModule === 'grocery' && (
          <View>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>🛒 Custom Grocery Requests Hub</Text>
                <Text style={styles.sectionSub}>Manage shopping list submissions & pricing quotes</Text>
              </View>
            </View>
            <View style={styles.infoBox}>
              <Ionicons name="information-circle-outline" size={20} color={Colors.primary} />
              <Text style={styles.infoBoxText}>Customer shopping list requests appear automatically in the Operations tab for price confirmation & rider assignment.</Text>
            </View>
          </View>
        )}

        {/* TAXI MODULE */}
        {activeModule === 'taxi' && (
          <View>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>🚕 Live Dynamic Taxi Fare Engine</Text>
                <Text style={styles.sectionSub}>Configures base fares, per-km rates & minimum fares in Firebase</Text>
              </View>
            </View>

            {/* Vehicle Selector */}
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 16 }}>
              {['BIKE', 'AUTO', 'CAR'].map((v) => (
                <TouchableOpacity
                  key={v}
                  onPress={() => setEditingVehicle(v)}
                  style={[
                    styles.chip,
                    editingVehicle === v && { backgroundColor: '#2196F3', borderColor: '#2196F3' },
                    { flex: 1, alignItems: 'center' }
                  ]}
                >
                  <Text style={[styles.chipText, editingVehicle === v && { color: '#fff', fontFamily: FontFamily.bold }]}>
                    {v === 'BIKE' ? '🛵 Bike' : v === 'AUTO' ? '🛺 Auto' : '🚗 Car / Cab'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Current Vehicle Fare Card */}
            {fareRules[editingVehicle] && (
              <View style={[styles.card, { borderColor: '#2196F340' }]}>
                <View style={styles.cardHeader}>
                  <Text style={[styles.cardName, { color: '#2196F3' }]}>
                    {editingVehicle === 'BIKE' ? '🛵 Bike Taxi Rates' : editingVehicle === 'AUTO' ? '🛺 Auto Rickshaw Rates' : '🚗 Cab / Sedan Rates'}
                  </Text>
                  <View style={[styles.badge, { backgroundColor: '#2196F325' }]}>
                    <Text style={[styles.badgeText, { color: '#2196F3' }]}>Live in Firestore</Text>
                  </View>
                </View>

                <View style={{ gap: 12, marginTop: 8 }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.06)', padding: 10, borderRadius: 8 }}>
                    <View style={{ flex: 1, marginRight: 10 }}>
                      <Text style={{ color: '#fff', fontSize: 13, fontFamily: FontFamily.bold }}>Vehicle Service Status</Text>
                      <Text style={{ color: fareRules[editingVehicle]?.isActive !== false ? '#4CAF50' : '#EF4444', fontSize: 11, marginTop: 2 }}>
                        {fareRules[editingVehicle]?.isActive !== false ? '● Active & Available for Booking' : '● Disabled / Unavailable'}
                      </Text>
                    </View>
                    <Switch
                      value={fareRules[editingVehicle]?.isActive !== false}
                      onValueChange={(val) => {
                        setFareRules(prev => ({ ...prev, [editingVehicle]: { ...prev[editingVehicle], isActive: val } }));
                      }}
                      trackColor={{ false: '#767577', true: '#4CAF50' }}
                      thumbColor={fareRules[editingVehicle]?.isActive !== false ? '#fff' : '#f4f3f4'}
                    />
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>Base Fare (₹):</Text>
                    <TextInput
                      style={{ backgroundColor: 'rgba(255,255,255,0.1)', color: '#fff', padding: 8, borderRadius: 8, width: 90, textAlign: 'center', fontFamily: FontFamily.bold }}
                      keyboardType="numeric"
                      value={String(fareRules[editingVehicle].baseFare ?? 35)}
                      onChangeText={(val) => {
                        const num = parseFloat(val) || 0;
                        setFareRules(prev => ({ ...prev, [editingVehicle]: { ...prev[editingVehicle], baseFare: num } }));
                      }}
                    />
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>Base Distance (km):</Text>
                    <TextInput
                      style={{ backgroundColor: 'rgba(255,255,255,0.1)', color: '#fff', padding: 8, borderRadius: 8, width: 90, textAlign: 'center', fontFamily: FontFamily.bold }}
                      keyboardType="numeric"
                      value={String(fareRules[editingVehicle].baseDistanceKm ?? 2)}
                      onChangeText={(val) => {
                        const num = parseFloat(val) || 0;
                        setFareRules(prev => ({ ...prev, [editingVehicle]: { ...prev[editingVehicle], baseDistanceKm: num } }));
                      }}
                    />
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>Per KM Rate (₹/km):</Text>
                    <TextInput
                      style={{ backgroundColor: 'rgba(255,255,255,0.1)', color: '#fff', padding: 8, borderRadius: 8, width: 90, textAlign: 'center', fontFamily: FontFamily.bold }}
                      keyboardType="numeric"
                      value={String(fareRules[editingVehicle].perKmFare ?? 15)}
                      onChangeText={(val) => {
                        const num = parseFloat(val) || 0;
                        setFareRules(prev => ({ ...prev, [editingVehicle]: { ...prev[editingVehicle], perKmFare: num } }));
                      }}
                    />
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>Minimum Fare (₹):</Text>
                    <TextInput
                      style={{ backgroundColor: 'rgba(255,255,255,0.1)', color: '#fff', padding: 8, borderRadius: 8, width: 90, textAlign: 'center', fontFamily: FontFamily.bold }}
                      keyboardType="numeric"
                      value={String(fareRules[editingVehicle].minimumFare ?? 35)}
                      onChangeText={(val) => {
                        const num = parseFloat(val) || 0;
                        setFareRules(prev => ({ ...prev, [editingVehicle]: { ...prev[editingVehicle], minimumFare: num } }));
                      }}
                    />
                  </View>

                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>Per Minute Rate (₹/min):</Text>
                    <TextInput
                      style={{ backgroundColor: 'rgba(255,255,255,0.1)', color: '#fff', padding: 8, borderRadius: 8, width: 90, textAlign: 'center', fontFamily: FontFamily.bold }}
                      keyboardType="numeric"
                      value={String(fareRules[editingVehicle].perMinuteFare ?? 2)}
                      onChangeText={(val) => {
                        const num = parseFloat(val) || 0;
                        setFareRules(prev => ({ ...prev, [editingVehicle]: { ...prev[editingVehicle], perMinuteFare: num } }));
                      }}
                    />
                  </View>

                  <TouchableOpacity
                    onPress={async () => {
                      setSavingFare(true);
                      try {
                        await updateFareSettings(fareRules);
                        Toast.success(`Live fare rules for ${editingVehicle} updated in Firebase!`);
                      } catch (err) {
                        Toast.error('Failed to update fare settings.');
                      } finally {
                        setSavingFare(false);
                      }
                    }}
                    disabled={savingFare}
                    style={{ marginTop: 8 }}
                  >
                    <LinearGradient colors={['#2196F3', '#0D47A1']} style={[styles.actionGradient, { justifyContent: 'center' }]}>
                      <Ionicons name="save-outline" size={16} color="#fff" />
                      <Text style={styles.actionBtnText}>{savingFare ? 'Saving to Firebase...' : `Save ${editingVehicle} Rates to Firestore`}</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            <View style={[styles.infoBox, { marginTop: 12 }]}>
              <Ionicons name="shield-checkmark-outline" size={20} color="#2196F3" />
              <Text style={styles.infoBoxText}>Customer fare calculations sync immediately to these live settings without app restart.</Text>
            </View>
          </View>
        )}

        {/* ADVERTISING MODULE */}
        {activeModule === 'advertising' && (
          <View>
            <View style={styles.sectionHeader}>
              <View>
                <Text style={styles.sectionTitle}>📢 Affiliate & Local Business Campaigns</Text>
                <Text style={styles.sectionSub}>Promote affiliate links, local merchants & track impressions</Text>
              </View>
              <TouchableOpacity onPress={() => setIsAdModalOpen(true)} style={styles.actionBtn}>
                <LinearGradient colors={['#9C27B0', '#6A1B9A']} style={styles.actionGradient}>
                  <Ionicons name="megaphone" size={16} color="#fff" />
                  <Text style={styles.actionBtnText}>New Campaign</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>

            {ads.length === 0 ? (
              <View style={styles.emptyCard}>
                <Ionicons name="megaphone-outline" size={48} color="rgba(255,255,255,0.4)" />
                <Text style={styles.emptyTitle}>No advertising campaigns in Firebase.</Text>
                <Text style={styles.emptySub}>Create your first affiliate or local business promotion campaign.</Text>
              </View>
            ) : (
              ads.map(a => (
                <View key={a.id} style={styles.card}>
                  <View style={styles.cardHeader}>
                    <Text style={styles.cardName}>📢 {a.title}</Text>
                    <View style={[styles.badge, { backgroundColor: '#9C27B025' }]}>
                      <Text style={[styles.badgeText, { color: '#9C27B0' }]}>{a.type}</Text>
                    </View>
                  </View>
                  <Text style={styles.cardSub}>{a.description || 'Campaign details'}</Text>
                  <Text style={styles.cardMeta}>👀 Impressions: {a.impressions || 0} • 🖱️ Clicks: {a.clicks || 0}</Text>
                </View>
              ))
            )}
          </View>
        )}
      </ScrollView>

      {/* Add Driver Modal */}
      <Modal visible={isDriverModalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeaderTitle}>Register New Staff Driver</Text>
              <TouchableOpacity onPress={() => setIsDriverModalOpen(false)}>
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ padding: Spacing.base }}>
              <Text style={styles.inputLabel}>Full Name *</Text>
              <TextInput style={styles.formInput} placeholder="e.g. Ramesh Kumar" placeholderTextColor="rgba(255,255,255,0.4)" value={driverName} onChangeText={setDriverName} />

              <Text style={styles.inputLabel}>Phone Number *</Text>
              <TextInput style={styles.formInput} placeholder="e.g. 9876543210" placeholderTextColor="rgba(255,255,255,0.4)" keyboardType="phone-pad" value={driverPhone} onChangeText={setDriverPhone} />

              <Text style={styles.inputLabel}>Driver Type</Text>
              <View style={styles.selectorRow}>
                {[DRIVER_TYPES.BOTH, DRIVER_TYPES.DELIVERY, DRIVER_TYPES.TAXI].map(t => (
                  <TouchableOpacity key={t} onPress={() => setDriverType(t)} style={[styles.chip, driverType === t && styles.chipActive]}>
                    <Text style={[styles.chipText, driverType === t && styles.chipTextActive]}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Vehicle Type</Text>
              <View style={styles.selectorRow}>
                {[VEHICLE_TYPES.BIKE, VEHICLE_TYPES.AUTO, VEHICLE_TYPES.CAR].map(v => (
                  <TouchableOpacity key={v} onPress={() => setVehicleType(v)} style={[styles.chip, vehicleType === v && styles.chipActive]}>
                    <Text style={[styles.chipText, vehicleType === v && styles.chipTextActive]}>{v}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Vehicle Number</Text>
              <TextInput style={styles.formInput} placeholder="e.g. KA-05-MA-1234" placeholderTextColor="rgba(255,255,255,0.4)" value={vehicleNumber} onChangeText={setVehicleNumber} />

              <Text style={styles.inputLabel}>4-Digit Login PIN *</Text>
              <TextInput
                style={styles.formInput}
                placeholder="e.g. 1234"
                placeholderTextColor="rgba(255,255,255,0.4)"
                keyboardType="number-pad"
                maxLength={4}
                secureTextEntry
                value={driverPin}
                onChangeText={setDriverPin}
              />
            </ScrollView>
            <View style={styles.modalFooter}>
              <TouchableOpacity onPress={() => setIsDriverModalOpen(false)} style={styles.cancelBtn}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity onPress={handleRegisterDriver} disabled={savingDriver} style={styles.saveBtn}>
                <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.saveGradient}>
                  <Text style={styles.saveText}>{savingDriver ? 'Creating Driver...' : 'Register Driver in Firebase'}</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Ad Modal */}
      <Modal visible={isAdModalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalHeaderTitle}>Create Advertising Campaign</Text>
              <TouchableOpacity onPress={() => setIsAdModalOpen(false)}>
                <Ionicons name="close" size={24} color="#fff" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ padding: Spacing.base }}>
              <Text style={styles.inputLabel}>Campaign Title *</Text>
              <TextInput style={styles.formInput} placeholder="e.g. 20% Off Festive Sale" placeholderTextColor="rgba(255,255,255,0.4)" value={adTitle} onChangeText={setAdTitle} />

              <Text style={styles.inputLabel}>Ad Type</Text>
              <View style={styles.selectorRow}>
                {[AD_TYPE.AFFILIATE, AD_TYPE.LOCAL_BUSINESS, AD_TYPE.CAMPAIGN].map(t => (
                  <TouchableOpacity key={t} onPress={() => setAdType(t)} style={[styles.chip, adType === t && styles.chipActive]}>
                    <Text style={[styles.chipText, adType === t && styles.chipTextActive]}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Affiliate / Destination Link</Text>
              <TextInput style={styles.formInput} placeholder="https://..." placeholderTextColor="rgba(255,255,255,0.4)" value={adAffiliateUrl} onChangeText={setAdAffiliateUrl} />
            </ScrollView>
            <View style={styles.modalFooter}>
              <TouchableOpacity onPress={() => setIsAdModalOpen(false)} style={styles.cancelBtn}><Text style={styles.cancelText}>Cancel</Text></TouchableOpacity>
              <TouchableOpacity onPress={handleCreateAd} style={styles.saveBtn}>
                <LinearGradient colors={['#9C27B0', '#6A1B9A']} style={styles.saveGradient}>
                  <Text style={styles.saveText}>Save Campaign to Firebase</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F0F23' },
  header: { paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  brandingText: { color: Colors.primary, fontFamily: FontFamily.semiBold, fontSize: 10 },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#fff' },
  moduleBar: { maxHeight: 36, marginBottom: 8 },
  moduleChip: { paddingHorizontal: 14, paddingVertical: 6, borderRadius: BorderRadius.full, backgroundColor: 'rgba(255,255,255,0.06)' },
  moduleChipText: { fontFamily: FontFamily.medium, fontSize: 11, color: 'rgba(255,255,255,0.6)' },
  content: { padding: Spacing.base, paddingBottom: 100 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.md },
  sectionTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
  sectionSub: { fontFamily: FontFamily.regular, fontSize: 11, color: 'rgba(255,255,255,0.5)' },
  actionBtn: { borderRadius: BorderRadius.md, overflow: 'hidden' },
  actionGradient: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8 },
  actionBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: '#fff' },
  card: { backgroundColor: '#1A1A2E', borderRadius: BorderRadius.lg, padding: Spacing.md, marginBottom: Spacing.sm, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  cardName: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
  cardSub: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.6)' },
  cardMeta: { fontFamily: FontFamily.regular, fontSize: 11, color: Colors.primary, marginTop: 4 },
  badge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: BorderRadius.full },
  badgeText: { fontFamily: FontFamily.semiBold, fontSize: 10 },
  emptyCard: { backgroundColor: '#1A1A2E', borderRadius: BorderRadius.lg, padding: 40, alignItems: 'center', justifyContent: 'center' },
  emptyTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.base, marginTop: 12 },
  emptySub: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: FontSize.xs, marginTop: 4, textAlign: 'center' },
  infoBox: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(255,255,255,0.05)', padding: Spacing.md, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  infoBoxText: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.regular, fontSize: FontSize.xs, flex: 1 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#1A1A2E', borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: '85%' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: Spacing.base, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  modalHeaderTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.base },
  inputLabel: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.medium, fontSize: 11, marginTop: 10, marginBottom: 4 },
  formInput: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: BorderRadius.md, color: '#fff', padding: 10, fontFamily: FontFamily.regular, fontSize: FontSize.xs },
  selectorRow: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  chip: { flex: 1, paddingVertical: 8, borderRadius: BorderRadius.md, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center' },
  chipActive: { backgroundColor: Colors.primary },
  chipText: { fontFamily: FontFamily.medium, fontSize: 11, color: 'rgba(255,255,255,0.6)' },
  chipTextActive: { color: '#fff', fontFamily: FontFamily.bold },
  modalFooter: { flexDirection: 'row', gap: 12, padding: Spacing.base, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' },
  cancelBtn: { paddingHorizontal: 16, paddingVertical: 12, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)' },
  cancelText: { color: '#fff', fontFamily: FontFamily.medium, fontSize: FontSize.xs },
  saveBtn: { flex: 1, borderRadius: BorderRadius.md, overflow: 'hidden' },
  saveGradient: { paddingVertical: 12, alignItems: 'center' },
  saveText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.xs },
});
