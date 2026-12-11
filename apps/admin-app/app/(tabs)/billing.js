import React, { useState, useEffect, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Modal,
  Platform,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { Toast } from '../../components/ui/Toast';
import { auth } from '@fooddelivery/shared/firebaseConfig';
import {
  BILLING_SERVICES,
  BILLING_CONFIG_STATUS,
  DEFAULT_BILLING_CONFIGS,
  getActiveBillingConfig,
  listenToActiveBillingConfigs,
  calculateFoodBill,
  calculateShopBill,
  calculateMeatBill,
  calculateGroceryBill,
  calculateTaxiBill,
  calculatePickupDropBill,
  saveBillingConfigDraft,
  activateBillingConfig,
  archiveBillingConfig,
  listenToBillingHistory,
  listenToBillingAuditLogs,
  safeNumber,
  safePositiveNumber,
  seedInitialBillingConfigs,
} from '@fooddelivery/shared/services/billingService';

const SERVICES_LIST = [
  { id: BILLING_SERVICES.FOOD_ORDER, label: 'Food Delivery', emoji: '🍔', color: '#FF6B35' },
  { id: BILLING_SERVICES.SHOP_ORDER, label: 'Local Shops', emoji: '🏪', color: '#06B6D4' },
  { id: BILLING_SERVICES.GROCERY_REQUEST, label: 'Grocery Lists', emoji: '🛒', color: '#10B981' },
  { id: BILLING_SERVICES.MEAT_AND_EGGS, label: 'Chicken & Mutton', emoji: '🥩', color: '#EF4444' },
  { id: BILLING_SERVICES.RIDE_BOOKING, label: 'Taxi & Rides', emoji: '🚕', color: '#F59E0B' },
  { id: BILLING_SERVICES.PICKUP_DROP, label: 'Pickup & Drop', emoji: '📦', color: '#8B5CF6' },
];

export default function AdminBillingControlCenter() {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;

  const [activeConfigs, setActiveConfigs] = useState(DEFAULT_BILLING_CONFIGS);
  const [selectedService, setSelectedService] = useState(BILLING_SERVICES.FOOD_ORDER);
  const [activeSubTab, setActiveSubTab] = useState('EDITOR'); // 'EDITOR' | 'PREVIEW' | 'HISTORY' | 'AUDIT'
  
  // Active editing component and rules state
  const [editableComponents, setEditableComponents] = useState(null);
  const [editableRules, setEditableRules] = useState(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [activating, setActivating] = useState(false);
  const [draftNotes, setDraftNotes] = useState('');

  // Taxi & Parcel sub-vehicle selector
  const [taxiVehicle, setTaxiVehicle] = useState('AUTO');
  const [parcelVehicle, setParcelVehicle] = useState('BIKE');

  // Preview Simulator State
  const [simDistanceKm, setSimDistanceKm] = useState('4.5');
  const [simItemPrice, setSimItemPrice] = useState('350');
  const [simWaitingMinutes, setSimWaitingMinutes] = useState('8');
  const [simParcelSize, setSimParcelSize] = useState('SMALL');

  // History & Audit Logs
  const [historyList, setHistoryList] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [inspectConfigModal, setInspectConfigModal] = useState(null);

  // 1. Subscribe to active billing configurations & initial seeder
  useEffect(() => {
    seedInitialBillingConfigs(auth?.currentUser).catch(() => {});
    const unsub = listenToActiveBillingConfigs((configs) => {
      if (configs) {
        setActiveConfigs(configs);
      }
    });
    return () => unsub();
  }, []);

  // 2. Subscribe to history & audit logs for selected service
  useEffect(() => {
    const unsubHist = listenToBillingHistory(selectedService, (hist) => {
      setHistoryList(hist || []);
    });
    const unsubAudit = listenToBillingAuditLogs(selectedService, (logs) => {
      setAuditLogs(logs || []);
    });
    return () => {
      unsubHist();
      unsubAudit();
    };
  }, [selectedService]);

  // 3. Populate editor with selected service active config
  useEffect(() => {
    const currentActive = activeConfigs[selectedService] || DEFAULT_BILLING_CONFIGS[selectedService];
    const defComp = DEFAULT_BILLING_CONFIGS[selectedService]?.components || {};
    
    // Merge active components with defaults to guarantee all keys exist
    const mergedComponents = { ...defComp };
    if (currentActive?.components) {
      Object.keys(currentActive.components).forEach((k) => {
        mergedComponents[k] = { ...defComp[k], ...currentActive.components[k] };
      });
    }

    setEditableComponents(JSON.parse(JSON.stringify(mergedComponents)));
    if (currentActive?.rules) {
      setEditableRules(JSON.parse(JSON.stringify(currentActive.rules)));
    } else {
      setEditableRules(JSON.parse(JSON.stringify(DEFAULT_BILLING_CONFIGS[selectedService]?.rules || {})));
    }
  }, [selectedService, activeConfigs]);

  const currentServiceMeta = useMemo(() => {
    return SERVICES_LIST.find(s => s.id === selectedService) || SERVICES_LIST[0];
  }, [selectedService]);

  const currentActiveConfig = useMemo(() => {
    return activeConfigs[selectedService] || DEFAULT_BILLING_CONFIGS[selectedService];
  }, [selectedService, activeConfigs]);

  // Toggle Component ON/OFF helper
  const toggleComponent = (key) => {
    setEditableComponents((prev) => {
      if (!prev || !prev[key]) return prev;
      const currentEnabled = prev[key].enabled === true;
      return {
        ...prev,
        [key]: {
          ...prev[key],
          enabled: !currentEnabled,
        },
      };
    });
  };

  // Update Component Value helper
  const updateComponentValue = (key, val) => {
    setEditableComponents((prev) => {
      if (!prev || !prev[key]) return prev;
      return {
        ...prev,
        [key]: {
          ...prev[key],
          value: safeNumber(val, prev[key].value),
        },
      };
    });
  };

  // Live Simulated Bill Calculation based on current editor components & rules
  const simulationResult = useMemo(() => {
    if (!editableComponents && !editableRules) return null;
    const tempConfig = {
      service: selectedService,
      version: (currentActiveConfig.version || 1) + 1,
      components: editableComponents,
      rules: editableRules,
    };

    const dist = safePositiveNumber(simDistanceKm, 4.5);
    const itemP = safePositiveNumber(simItemPrice, 350);

    if (selectedService === BILLING_SERVICES.FOOD_ORDER) {
      return calculateFoodBill({
        items: [{ price: itemP, quantity: 1 }],
        distanceKm: dist,
        config: tempConfig,
      });
    } else if (selectedService === BILLING_SERVICES.SHOP_ORDER) {
      return calculateShopBill({
        items: [{ price: itemP, quantity: 1 }],
        distanceKm: dist,
        config: tempConfig,
      });
    } else if (selectedService === BILLING_SERVICES.MEAT_AND_EGGS) {
      return calculateMeatBill({
        items: [{ price: itemP, quantity: 1 }],
        distanceKm: dist,
        config: tempConfig,
      });
    } else if (selectedService === BILLING_SERVICES.GROCERY_REQUEST) {
      return calculateGroceryBill({
        itemPrice: itemP,
        config: tempConfig,
      });
    } else if (selectedService === BILLING_SERVICES.RIDE_BOOKING) {
      const waitSec = safePositiveNumber(simWaitingMinutes, 8) * 60;
      return calculateTaxiBill({
        vehicleType: taxiVehicle,
        distanceKm: dist,
        durationMinutes: Math.round(dist * 3),
        waitingSeconds: waitSec,
        config: tempConfig,
      });
    } else if (selectedService === BILLING_SERVICES.PICKUP_DROP) {
      return calculatePickupDropBill({
        vehicleType: parcelVehicle,
        sizeId: simParcelSize,
        distanceKm: dist,
        config: tempConfig,
      });
    }
    return null;
  }, [selectedService, editableComponents, editableRules, currentActiveConfig, simDistanceKm, simItemPrice, simWaitingMinutes, taxiVehicle, parcelVehicle, simParcelSize]);

  // Handler: Save DRAFT
  const handleSaveDraft = async () => {
    if (!editableComponents && !editableRules) return;
    setSavingDraft(true);
    try {
      const adminUser = auth?.currentUser ? {
        uid: auth.currentUser.uid,
        displayName: auth.currentUser.displayName || auth.currentUser.email || 'Admin Operations',
        role: 'SUPER_ADMIN',
      } : null;

      const created = await saveBillingConfigDraft({
        service: selectedService,
        components: editableComponents,
        rules: editableRules,
        adminUser,
        notes: draftNotes || `Draft saved by Admin for ${currentServiceMeta.label}`,
      });

      Toast.success(`Draft configuration v${created.version} saved successfully!`);
      setDraftNotes('');
    } catch (e) {
      console.error(e);
      Toast.error(`Failed to save draft: ${e?.message}`);
    } finally {
      setSavingDraft(false);
    }
  };

  // Handler: Direct Activate Configuration
  const handleActivateNewVersion = async () => {
    if (!editableComponents && !editableRules) return;
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const confirmMsg = `Are you sure you want to activate new pricing for ${currentServiceMeta.label}? Previous active version v${currentActiveConfig.version || 1} will be safely archived.`;
      if (!window.confirm(confirmMsg)) return;
    }

    setActivating(true);
    try {
      const adminUser = auth?.currentUser ? {
        uid: auth.currentUser.uid,
        displayName: auth.currentUser.displayName || auth.currentUser.email || 'Super Admin',
        role: 'SUPER_ADMIN',
      } : null;

      // 1. Save draft
      const draft = await saveBillingConfigDraft({
        service: selectedService,
        components: editableComponents,
        rules: editableRules,
        adminUser,
        notes: draftNotes || `Direct activation for ${currentServiceMeta.label}`,
      });

      // 2. Activate draft
      await activateBillingConfig({
        configId: draft.configId,
        adminUser,
        notes: draftNotes || `Activated v${draft.version} by Admin`,
      });

      Toast.success(`🚀 Activated v${draft.version} for ${currentServiceMeta.label}! Live across customer checkouts.`);
      setDraftNotes('');
    } catch (e) {
      console.error(e);
      Toast.error(`Failed to activate pricing: ${e?.message}`);
    } finally {
      setActivating(false);
    }
  };

  const updateTaxiVehicleRule = (vehicle, field, value) => {
    setEditableRules(prev => {
      if (!prev || !prev[vehicle]) return prev;
      return {
        ...prev,
        [vehicle]: {
          ...prev[vehicle],
          [field]: safeNumber(value, prev[vehicle][field]),
        },
      };
    });
  };

  const updateParcelVehicleRule = (vehicle, field, value) => {
    setEditableRules(prev => {
      if (!prev || !prev.VEHICLES || !prev.VEHICLES[vehicle]) return prev;
      return {
        ...prev,
        VEHICLES: {
          ...prev.VEHICLES,
          [vehicle]: {
            ...prev.VEHICLES[vehicle],
            [field]: safeNumber(value, prev.VEHICLES[vehicle][field]),
          },
        },
      };
    });
  };

  const updateParcelSizeSurcharge = (sizeKey, value) => {
    setEditableRules(prev => {
      if (!prev || !prev.SIZE_SURCHARGES) return prev;
      return {
        ...prev,
        SIZE_SURCHARGES: {
          ...prev.SIZE_SURCHARGES,
          [sizeKey]: safeNumber(value, prev.SIZE_SURCHARGES[sizeKey]),
        },
      };
    });
  };

  const activeConfigsCount = Object.keys(activeConfigs).length;
  const draftConfigsCount = historyList.filter(h => h.status === BILLING_CONFIG_STATUS.DRAFT).length;

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* ─── HEADER BAR ────────────────────────────────────────────── */}
      <View style={styles.headerBar}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={styles.headerIconWrap}>
            <Ionicons name="calculator" size={20} color="#FF6B35" />
          </View>
          <View>
            <Text style={styles.headerTitle}>Billing & Pricing Control Center</Text>
            <Text style={styles.headerSubtitle}>
              Component-Level Controls • Dynamic Toggles • Realtime Sync
            </Text>
          </View>
        </View>
        <View style={styles.statusLivePill}>
          <View style={styles.livePulseDot} />
          <Text style={styles.statusLiveText}>LIVE ENGINE</Text>
        </View>
      </View>

      {/* ─── SUMMARY KPI METRICS ───────────────────────────────────── */}
      <View style={styles.metricsRow}>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Total Services</Text>
          <Text style={styles.metricValue}>6</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Active Versions</Text>
          <Text style={[styles.metricValue, { color: Colors.success }]}>{activeConfigsCount}</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Pending Drafts</Text>
          <Text style={[styles.metricValue, { color: Colors.warning }]}>{draftConfigsCount}</Text>
        </View>
        <View style={styles.metricCard}>
          <Text style={styles.metricLabel}>Current Active</Text>
          <Text style={[styles.metricValue, { color: currentServiceMeta.color }]}>
            v{currentActiveConfig.version || 1}
          </Text>
        </View>
      </View>

      {/* ─── SERVICE SELECTOR TABS ─────────────────────────────────── */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.serviceTabsScroll}
        contentContainerStyle={styles.serviceTabsContent}
      >
        {SERVICES_LIST.map((srv) => {
          const isSelected = selectedService === srv.id;
          const conf = activeConfigs[srv.id] || DEFAULT_BILLING_CONFIGS[srv.id];
          return (
            <TouchableOpacity
              key={srv.id}
              onPress={() => setSelectedService(srv.id)}
              style={[
                styles.serviceTabChip,
                isSelected && { borderColor: srv.color, backgroundColor: `${srv.color}22` },
              ]}
              activeOpacity={0.8}
            >
              <Text style={{ fontSize: 16 }}>{srv.emoji}</Text>
              <View>
                <Text style={[styles.serviceTabLabel, isSelected && { color: srv.color, fontFamily: FontFamily.bold }]}>
                  {srv.label}
                </Text>
                <Text style={styles.serviceTabVersion}>
                  Active: v{conf.version || 1}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* ─── SUB-NAVIGATION (EDITOR / PREVIEW / HISTORY / AUDIT) ─────── */}
      <View style={styles.subNavRow}>
        {[
          { id: 'EDITOR', label: 'Pricing Components', icon: 'toggle-outline' },
          { id: 'PREVIEW', label: 'Live Simulator', icon: 'play-circle-outline' },
          { id: 'HISTORY', label: `Versions (${historyList.length})`, icon: 'time-outline' },
          { id: 'AUDIT', label: `Audit Log (${auditLogs.length})`, icon: 'shield-checkmark-outline' },
        ].map((tab) => (
          <TouchableOpacity
            key={tab.id}
            onPress={() => setActiveSubTab(tab.id)}
            style={[styles.subNavItem, activeSubTab === tab.id && styles.subNavItemActive]}
          >
            <Ionicons
              name={tab.icon}
              size={15}
              color={activeSubTab === tab.id ? Colors.primary : 'rgba(255,255,255,0.6)'}
            />
            <Text style={[styles.subNavText, activeSubTab === tab.id && styles.subNavTextActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* ─── MAIN CONTENT CONTAINER ────────────────────────────────── */}
      <ScrollView style={styles.contentScroll} contentContainerStyle={{ paddingBottom: 100 }}>
        {/* 1. PRICING CONFIGURATION EDITOR */}
        {activeSubTab === 'EDITOR' && (
          <View style={styles.editorCard}>
            <View style={styles.cardHeaderRow}>
              <View>
                <Text style={styles.cardTitle}>
                  {currentServiceMeta.emoji} {currentServiceMeta.label} — Active: v{currentActiveConfig.version || 1}
                </Text>
                <Text style={styles.cardSub}>
                  Toggle components ON/OFF and edit rates below. Inactive items are excluded from customer checkout.
                </Text>
              </View>
              <View style={styles.activeBadge}>
                <Ionicons name="checkmark-circle" size={14} color="#10B981" />
                <Text style={styles.activeBadgeText}>ACTIVE v{currentActiveConfig.version || 1}</Text>
              </View>
            </View>

            {/* COMPONENT TOGGLE ROWS */}
            {editableComponents && (
              <View style={styles.componentsContainer}>
                <Text style={styles.sectionDividerHeading}>⚙️ Configurable Line Items & Components</Text>
                {Object.entries(editableComponents).map(([compKey, comp]) => {
                  const isEnabled = comp.enabled === true;
                  const isPercent = comp.type === 'percentage';
                  const isMultiplier = comp.type === 'multiplier';
                  const isPerKm = comp.type === 'per_km';

                  return (
                    <View
                      key={compKey}
                      style={[
                        styles.componentRow,
                        isEnabled ? styles.componentRowEnabled : styles.componentRowDisabled,
                      ]}
                    >
                      <View style={styles.componentLeft}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                          <Text style={styles.componentLabel}>{comp.label || compKey}</Text>
                          <View style={[styles.stateBadge, isEnabled ? styles.stateBadgeOn : styles.stateBadgeOff]}>
                            <Text style={[styles.stateBadgeText, isEnabled ? { color: '#10B981' } : { color: '#EF4444' }]}>
                              {isEnabled ? 'ENABLED' : 'DISABLED'}
                            </Text>
                          </View>
                        </View>
                        <Text style={styles.componentDescription}>
                          {compKey === 'baseDeliveryFee' && 'Standard base delivery fee for customer orders'}
                          {compKey === 'freeDeliveryThreshold' && 'Order amount threshold where delivery fee becomes ₹0'}
                          {compKey === 'perKmDeliveryRate' && 'Extra delivery charge per km beyond standard radius'}
                          {compKey === 'platformFee' && 'Fixed technology / service fee per order'}
                          {compKey === 'packagingFee' && 'Hygienic container / packaging charge'}
                          {compKey === 'gst' && 'GST / Tax percentage applied to items subtotal'}
                          {compKey === 'tax' && 'Tax percentage on order subtotal'}
                          {compKey === 'merchantCommission' && 'Platform revenue share percentage deducted from merchant'}
                          {compKey === 'surgeMultiplier' && 'Dynamic surge pricing multiplier'}
                          {compKey === 'waitingCharge' && 'Waiting charge rate per minute after free grace period'}
                          {compKey === 'cancellationFee' && 'Charge applied on post-assignment cancellation'}
                          {compKey === 'defaultServiceFee' && 'Personal shopper curation & procurement fee'}
                          {compKey === 'defaultDeliveryFee' && 'Standard courier delivery fee'}
                        </Text>
                      </View>

                      <View style={styles.componentRight}>
                        {/* Numeric Value Input */}
                        <View style={styles.inputWithUnit}>
                          <Text style={styles.unitPrefix}>{isPercent ? '%' : isMultiplier ? 'x' : '₹'}</Text>
                          <TextInput
                            style={[
                              styles.compValueInput,
                              !isEnabled && styles.compValueInputDisabled,
                            ]}
                            keyboardType="numeric"
                            value={String(comp.value ?? 0)}
                            onChangeText={(val) => updateComponentValue(compKey, val)}
                          />
                          {isPerKm && <Text style={styles.unitSuffix}>/km</Text>}
                        </View>

                        {/* Toggle Button */}
                        <TouchableOpacity
                          onPress={() => toggleComponent(compKey)}
                          style={[
                            styles.toggleBtn,
                            isEnabled ? styles.toggleBtnOn : styles.toggleBtnOff,
                          ]}
                          activeOpacity={0.8}
                        >
                          <Ionicons
                            name={isEnabled ? 'checkmark-circle' : 'close-circle'}
                            size={16}
                            color={isEnabled ? '#fff' : '#fff'}
                          />
                          <Text style={styles.toggleBtnText}>
                            {isEnabled ? 'ON' : 'OFF'}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  );
                })}
              </View>
            )}

            {/* TAXI VEHICLE RULES */}
            {selectedService === BILLING_SERVICES.RIDE_BOOKING && editableRules && (
              <View style={{ marginTop: 24 }}>
                <Text style={styles.sectionDividerHeading}>🚕 Vehicle Fares & Thresholds</Text>
                
                {/* Vehicle Sub-Selector */}
                <View style={styles.vehicleSelectorRow}>
                  {['BIKE', 'AUTO', 'CAR'].map((v) => (
                    <TouchableOpacity
                      key={v}
                      onPress={() => setTaxiVehicle(v)}
                      style={[
                        styles.vehicleChip,
                        taxiVehicle === v && styles.vehicleChipActive,
                      ]}
                    >
                      <Text style={{ fontSize: 16 }}>{v === 'BIKE' ? '🛵' : v === 'AUTO' ? '🛺' : '🚗'}</Text>
                      <Text style={[styles.vehicleChipText, taxiVehicle === v && styles.vehicleChipTextActive]}>
                        {v === 'BIKE' ? 'Namma Bike' : v === 'AUTO' ? 'Namma Auto' : 'Namma Cab'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {editableRules[taxiVehicle] && (
                  <View style={styles.formGrid}>
                    <View style={styles.inputGroup}>
                      <Text style={styles.fieldLabel}>Base Fare (₹)</Text>
                      <TextInput
                        style={styles.fieldInput}
                        keyboardType="numeric"
                        value={String(editableRules[taxiVehicle].baseFare ?? 35)}
                        onChangeText={(val) => updateTaxiVehicleRule(taxiVehicle, 'baseFare', val)}
                      />
                      <Text style={styles.fieldHint}>Starting fare covering base km</Text>
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.fieldLabel}>Included Distance (KM)</Text>
                      <TextInput
                        style={styles.fieldInput}
                        keyboardType="numeric"
                        value={String(editableRules[taxiVehicle].baseDistanceKm ?? 2.0)}
                        onChangeText={(val) => updateTaxiVehicleRule(taxiVehicle, 'baseDistanceKm', val)}
                      />
                      <Text style={styles.fieldHint}>Distance included in base fare</Text>
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.fieldLabel}>Per-KM Rate (₹/km)</Text>
                      <TextInput
                        style={styles.fieldInput}
                        keyboardType="numeric"
                        value={String(editableRules[taxiVehicle].perKmFare ?? 15)}
                        onChangeText={(val) => updateTaxiVehicleRule(taxiVehicle, 'perKmFare', val)}
                      />
                      <Text style={styles.fieldHint}>Charge per extra kilometer beyond base</Text>
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.fieldLabel}>Minimum Fare (₹)</Text>
                      <TextInput
                        style={styles.fieldInput}
                        keyboardType="numeric"
                        value={String(editableRules[taxiVehicle].minimumFare ?? 35)}
                        onChangeText={(val) => updateTaxiVehicleRule(taxiVehicle, 'minimumFare', val)}
                      />
                      <Text style={styles.fieldHint}>Absolute trip minimum charge</Text>
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.fieldLabel}>Free Waiting Time (Mins)</Text>
                      <TextInput
                        style={styles.fieldInput}
                        keyboardType="numeric"
                        value={String(editableRules[taxiVehicle].freeWaitingMinutes ?? 5)}
                        onChangeText={(val) => updateTaxiVehicleRule(taxiVehicle, 'freeWaitingMinutes', val)}
                      />
                      <Text style={styles.fieldHint}>Grace waiting time at pickup</Text>
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.fieldLabel}>Waiting Charge (₹/min)</Text>
                      <TextInput
                        style={styles.fieldInput}
                        keyboardType="numeric"
                        value={String(editableRules[taxiVehicle].waitingChargePerMinute ?? 2)}
                        onChangeText={(val) => updateTaxiVehicleRule(taxiVehicle, 'waitingChargePerMinute', val)}
                      />
                      <Text style={styles.fieldHint}>Per minute charge after free waiting period</Text>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* PICKUP & DROP PARCEL RULES */}
            {selectedService === BILLING_SERVICES.PICKUP_DROP && editableRules && (
              <View style={{ marginTop: 24 }}>
                <Text style={styles.sectionDividerHeading}>📦 Vehicle Rates & Package Surcharges</Text>
                
                <View style={styles.vehicleSelectorRow}>
                  {['BIKE', 'AUTO', 'CAR'].map((v) => (
                    <TouchableOpacity
                      key={v}
                      onPress={() => setParcelVehicle(v)}
                      style={[
                        styles.vehicleChip,
                        parcelVehicle === v && styles.vehicleChipActive,
                      ]}
                    >
                      <Text style={{ fontSize: 16 }}>{v === 'BIKE' ? '🛵' : v === 'AUTO' ? '🛺' : '🚗'}</Text>
                      <Text style={[styles.vehicleChipText, parcelVehicle === v && styles.vehicleChipTextActive]}>
                        {v === 'BIKE' ? 'Courier Bike' : v === 'AUTO' ? 'Parcel Auto' : 'Parcel Cab'}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {editableRules.VEHICLES?.[parcelVehicle] && (
                  <View style={styles.formGrid}>
                    <View style={styles.inputGroup}>
                      <Text style={styles.fieldLabel}>Base Fare (₹)</Text>
                      <TextInput
                        style={styles.fieldInput}
                        keyboardType="numeric"
                        value={String(editableRules.VEHICLES[parcelVehicle].baseFare ?? 25)}
                        onChangeText={(val) => updateParcelVehicleRule(parcelVehicle, 'baseFare', val)}
                      />
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.fieldLabel}>Included Base KM</Text>
                      <TextInput
                        style={styles.fieldInput}
                        keyboardType="numeric"
                        value={String(editableRules.VEHICLES[parcelVehicle].baseDistanceKm ?? 1.5)}
                        onChangeText={(val) => updateParcelVehicleRule(parcelVehicle, 'baseDistanceKm', val)}
                      />
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.fieldLabel}>Per-KM Rate (₹/km)</Text>
                      <TextInput
                        style={styles.fieldInput}
                        keyboardType="numeric"
                        value={String(editableRules.VEHICLES[parcelVehicle].perKmRate ?? 10)}
                        onChangeText={(val) => updateParcelVehicleRule(parcelVehicle, 'perKmRate', val)}
                      />
                    </View>

                    <View style={styles.inputGroup}>
                      <Text style={styles.fieldLabel}>Minimum Fare (₹)</Text>
                      <TextInput
                        style={styles.fieldInput}
                        keyboardType="numeric"
                        value={String(editableRules.VEHICLES[parcelVehicle].minFare ?? 25)}
                        onChangeText={(val) => updateParcelVehicleRule(parcelVehicle, 'minFare', val)}
                      />
                    </View>
                  </View>
                )}

                {/* Parcel Size Surcharges */}
                <Text style={[styles.fieldLabel, { marginTop: 16, marginBottom: 8, fontSize: 13 }]}>
                  📦 Package Size Surcharges
                </Text>
                <View style={styles.formGrid}>
                  {['SMALL', 'MEDIUM', 'LARGE', 'EXTRA_LARGE'].map((sKey) => (
                    <View key={sKey} style={styles.inputGroup}>
                      <Text style={styles.fieldLabel}>{sKey} (₹ extra)</Text>
                      <TextInput
                        style={styles.fieldInput}
                        keyboardType="numeric"
                        value={String(editableRules.SIZE_SURCHARGES?.[sKey] ?? 0)}
                        onChangeText={(val) => updateParcelSizeSurcharge(sKey, val)}
                      />
                    </View>
                  ))}
                </View>
              </View>
            )}

            {/* Note & Action Buttons */}
            <View style={{ marginTop: 24, paddingTop: 16, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)' }}>
              <Text style={styles.fieldLabel}>Audit / Change Reason Note (Optional)</Text>
              <TextInput
                style={[styles.fieldInput, { height: 38, marginBottom: 16 }]}
                placeholder="e.g. Enabled ₹5 platform fee, disabled GST, updated taxi rates"
                placeholderTextColor="rgba(255,255,255,0.3)"
                value={draftNotes}
                onChangeText={setDraftNotes}
              />

              <View style={styles.actionButtonsRow}>
                <TouchableOpacity
                  onPress={handleSaveDraft}
                  disabled={savingDraft || activating}
                  style={[styles.btnSecondary, savingDraft && { opacity: 0.6 }]}
                >
                  <Ionicons name="document-text-outline" size={16} color="#fff" />
                  <Text style={styles.btnSecondaryText}>
                    {savingDraft ? 'Saving Draft...' : `Save Draft (v${(currentActiveConfig.version || 1) + 1})`}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handleActivateNewVersion}
                  disabled={activating || savingDraft}
                  style={[styles.btnPrimary, activating && { opacity: 0.6 }]}
                >
                  <LinearGradient
                    colors={[Colors.primary, Colors.primaryDark]}
                    style={styles.btnGradient}
                  >
                    <Ionicons name="rocket-outline" size={16} color="#fff" />
                    <Text style={styles.btnPrimaryText}>
                      {activating ? 'Activating in Firebase...' : `Activate v${(currentActiveConfig.version || 1) + 1} Live`}
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* 2. LIVE SIMULATOR & PREVIEW TAB */}
        {activeSubTab === 'PREVIEW' && simulationResult && (
          <View style={styles.previewCard}>
            <Text style={styles.cardTitle}>
              🧪 Live Calculator & Simulator: {currentServiceMeta.label}
            </Text>
            <Text style={styles.cardSub}>
              Tests the exact production calculation formula with live parameters and toggled states before activation.
            </Text>

            {/* Inputs Grid */}
            <View style={[styles.formGrid, { marginVertical: 14 }]}>
              <View style={styles.inputGroup}>
                <Text style={styles.fieldLabel}>Sample Distance (KM)</Text>
                <TextInput
                  style={styles.fieldInput}
                  keyboardType="numeric"
                  value={simDistanceKm}
                  onChangeText={setSimDistanceKm}
                />
              </View>

              {(selectedService === BILLING_SERVICES.FOOD_ORDER ||
                selectedService === BILLING_SERVICES.SHOP_ORDER ||
                selectedService === BILLING_SERVICES.MEAT_AND_EGGS ||
                selectedService === BILLING_SERVICES.GROCERY_REQUEST) && (
                <View style={styles.inputGroup}>
                  <Text style={styles.fieldLabel}>Sample Items Value (₹)</Text>
                  <TextInput
                    style={styles.fieldInput}
                    keyboardType="numeric"
                    value={simItemPrice}
                    onChangeText={setSimItemPrice}
                  />
                </View>
              )}

              {selectedService === BILLING_SERVICES.RIDE_BOOKING && (
                <View style={styles.inputGroup}>
                  <Text style={styles.fieldLabel}>Elapsed Waiting Time (Mins)</Text>
                  <TextInput
                    style={styles.fieldInput}
                    keyboardType="numeric"
                    value={simWaitingMinutes}
                    onChangeText={setSimWaitingMinutes}
                  />
                </View>
              )}
            </View>

            {/* Simulation Results Breakdown */}
            <View style={styles.simResultBox}>
              <Text style={styles.simResultHeading}>Generated Customer Bill Lines</Text>
              
              {simulationResult.lines && simulationResult.lines.length > 0 ? (
                simulationResult.lines.map((line, lIdx) => (
                  <View key={line.key || lIdx} style={styles.simRow}>
                    <Text style={styles.simLabel}>{line.label}:</Text>
                    <Text style={[styles.simVal, line.amount < 0 && { color: Colors.success }]}>
                      {line.isFree ? 'FREE' : `${line.amount < 0 ? '-₹' : '₹'}${Math.abs(line.amount)}`}
                    </Text>
                  </View>
                ))
              ) : (
                <View style={styles.simRow}>
                  <Text style={styles.simLabel}>Base / Items Subtotal:</Text>
                  <Text style={styles.simVal}>₹{simulationResult.baseAmount || simulationResult.itemTotal || 0}</Text>
                </View>
              )}

              <View style={[styles.simRow, styles.simTotalRow]}>
                <Text style={styles.simTotalLabel}>Total Customer Payable:</Text>
                <Text style={styles.simTotalVal}>
                  ₹{simulationResult.grandTotal || simulationResult.finalFare || simulationResult.totalFare || 0}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* 3. VERSION HISTORY TAB */}
        {activeSubTab === 'HISTORY' && (
          <View style={styles.historyCard}>
            <Text style={styles.cardTitle}>📜 Version History: {currentServiceMeta.label}</Text>
            <Text style={styles.cardSub}>Immutable record of all published and draft configurations.</Text>

            {historyList.length === 0 ? (
              <View style={styles.emptyWrap}>
                <Ionicons name="documents-outline" size={32} color="rgba(255,255,255,0.3)" />
                <Text style={styles.emptyText}>No historical records found for this service.</Text>
              </View>
            ) : (
              <View style={styles.tableContainer}>
                <View style={styles.tableHeaderRow}>
                  <Text style={[styles.tableTh, { width: 70 }]}>Version</Text>
                  <Text style={[styles.tableTh, { width: 100 }]}>Status</Text>
                  <Text style={[styles.tableTh, { flex: 1 }]}>Created / Activated</Text>
                  <Text style={[styles.tableTh, { width: 80, textAlign: 'right' }]}>Action</Text>
                </View>

                {historyList.map((item) => (
                  <View key={item.id} style={styles.tableDataRow}>
                    <Text style={[styles.tableTd, { width: 70, fontFamily: FontFamily.bold }]}>
                      v{item.version || 1}
                    </Text>
                    <View style={{ width: 100 }}>
                      <View style={[
                        styles.statusBadgeSmall,
                        item.status === 'ACTIVE' ? styles.statusActive : item.status === 'DRAFT' ? styles.statusDraft : styles.statusArchived
                      ]}>
                        <Text style={[
                          styles.statusBadgeTextSmall,
                          item.status === 'ACTIVE' ? { color: Colors.success } : item.status === 'DRAFT' ? { color: Colors.warning } : { color: 'rgba(255,255,255,0.5)' }
                        ]}>
                          {item.status}
                        </Text>
                      </View>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.tableTdSmall}>
                        By: {item.activatedByName || item.createdByName || 'Admin Operations'}
                      </Text>
                      <Text style={styles.tableTdTiny}>
                        {new Date(item.activatedAt || item.createdAt || Date.now()).toLocaleString('en-IN')}
                      </Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => setInspectConfigModal(item)}
                      style={styles.inspectBtn}
                    >
                      <Text style={styles.inspectBtnText}>Inspect</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* 4. AUDIT LOG TAB */}
        {activeSubTab === 'AUDIT' && (
          <View style={styles.auditCard}>
            <Text style={styles.cardTitle}>🛡️ Audit Log: {currentServiceMeta.label}</Text>
            <Text style={styles.cardSub}>Append-only immutable audit trail of all pricing changes.</Text>

            {auditLogs.length === 0 ? (
              <View style={styles.emptyWrap}>
                <Ionicons name="shield-outline" size={32} color="rgba(255,255,255,0.3)" />
                <Text style={styles.emptyText}>No audit logs recorded for this service yet.</Text>
              </View>
            ) : (
              <View style={{ gap: 8, marginTop: 12 }}>
                {auditLogs.map((log) => (
                  <View key={log.id} style={styles.auditRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <View style={[
                          styles.actionPill,
                          log.action === 'ACTIVATED' ? { backgroundColor: 'rgba(16,185,129,0.15)' } : { backgroundColor: 'rgba(59,130,246,0.15)' }
                        ]}>
                          <Text style={[
                            styles.actionPillText,
                            log.action === 'ACTIVATED' ? { color: '#10B981' } : { color: '#3B82F6' }
                          ]}>
                            {log.action} v{log.version}
                          </Text>
                        </View>
                        <Text style={styles.auditActorText}>
                          {log.actorName} ({log.actorRole})
                        </Text>
                      </View>
                      <Text style={styles.auditTimeText}>
                        {new Date(log.timestamp).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                      </Text>
                    </View>
                    {log.notes ? (
                      <Text style={styles.auditNotesText}>Note: "{log.notes}"</Text>
                    ) : null}
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </ScrollView>

      {/* ─── INSPECT VERSION MODAL ─────────────────────────────────── */}
      <Modal visible={!!inspectConfigModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                Configuration v{inspectConfigModal?.version} ({inspectConfigModal?.status})
              </Text>
              <TouchableOpacity onPress={() => setInspectConfigModal(null)}>
                <Ionicons name="close" size={22} color="#fff" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ padding: Spacing.base, maxHeight: 400 }}>
              <Text style={styles.jsonText}>
                {JSON.stringify(inspectConfigModal?.components || inspectConfigModal?.rules || {}, null, 2)}
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#121212',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: 12,
    backgroundColor: '#1E1E1E',
    borderBottomWidth: 1,
    borderBottomColor: '#2A2A2A',
  },
  headerIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 8,
    backgroundColor: 'rgba(255,107,53,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md,
    color: '#FFFFFF',
  },
  headerSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: 'rgba(255,255,255,0.5)',
  },
  statusLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16,185,129,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.3)',
  },
  livePulseDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
  },
  statusLiveText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: '#10B981',
    letterSpacing: 0.5,
  },

  // KPI Metrics
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: Spacing.base,
    paddingVertical: 10,
    backgroundColor: '#181818',
    borderBottomWidth: 1,
    borderBottomColor: '#2A2A2A',
  },
  metricCard: {
    flex: 1,
    backgroundColor: '#1E1E1E',
    borderRadius: 8,
    padding: 8,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  metricLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 10,
    color: 'rgba(255,255,255,0.5)',
    textTransform: 'uppercase',
  },
  metricValue: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md,
    color: '#FFFFFF',
    marginTop: 2,
  },

  // Service Tabs
  serviceTabsScroll: {
    maxHeight: 60,
    backgroundColor: '#161616',
    borderBottomWidth: 1,
    borderBottomColor: '#2A2A2A',
  },
  serviceTabsContent: {
    paddingHorizontal: Spacing.base,
    paddingVertical: 8,
    gap: 8,
    alignItems: 'center',
  },
  serviceTabChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#202020',
    borderWidth: 1.5,
    borderColor: '#2A2A2A',
  },
  serviceTabLabel: {
    fontFamily: FontFamily.semiBold,
    fontSize: 12,
    color: 'rgba(255,255,255,0.85)',
  },
  serviceTabVersion: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255,255,255,0.45)',
  },

  // Sub Navigation
  subNavRow: {
    flexDirection: 'row',
    backgroundColor: '#181818',
    borderBottomWidth: 1,
    borderBottomColor: '#2A2A2A',
    paddingHorizontal: Spacing.base,
  },
  subNavItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  subNavItemActive: {
    borderBottomColor: Colors.primary,
  },
  subNavText: {
    fontFamily: FontFamily.medium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.6)',
  },
  subNavTextActive: {
    color: Colors.primary,
    fontFamily: FontFamily.bold,
  },

  contentScroll: {
    flex: 1,
    padding: Spacing.base,
  },

  // Cards
  editorCard: {
    backgroundColor: '#1E1E1E',
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  previewCard: {
    backgroundColor: '#1E1E1E',
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  historyCard: {
    backgroundColor: '#1E1E1E',
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },
  auditCard: {
    backgroundColor: '#1E1E1E',
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: '#2A2A2A',
  },

  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.06)',
  },
  cardTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md,
    color: '#FFFFFF',
  },
  cardSub: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: 'rgba(255,255,255,0.5)',
    marginTop: 2,
  },
  activeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16,185,129,0.15)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  activeBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#10B981',
  },

  sectionDividerHeading: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
    color: 'rgba(255,255,255,0.85)',
    marginBottom: 12,
  },

  // Components List
  componentsContainer: {
    gap: 10,
    marginBottom: 12,
  },
  componentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#252525',
    borderRadius: BorderRadius.md,
    padding: 12,
    borderWidth: 1.5,
    gap: 12,
  },
  componentRowEnabled: {
    borderColor: 'rgba(16,185,129,0.3)',
  },
  componentRowDisabled: {
    borderColor: 'rgba(239,68,68,0.2)',
    opacity: 0.85,
  },
  componentLeft: {
    flex: 1,
  },
  componentLabel: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  componentDescription: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255,255,255,0.45)',
    marginTop: 3,
  },
  stateBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  stateBadgeOn: {
    backgroundColor: 'rgba(16,185,129,0.15)',
  },
  stateBadgeOff: {
    backgroundColor: 'rgba(239,68,68,0.15)',
  },
  stateBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    letterSpacing: 0.5,
  },

  componentRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inputWithUnit: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1E1E',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#333',
    paddingHorizontal: 8,
    height: 38,
    minWidth: 85,
  },
  unitPrefix: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
    color: 'rgba(255,255,255,0.4)',
    marginRight: 4,
  },
  unitSuffix: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: 'rgba(255,255,255,0.4)',
    marginLeft: 2,
  },
  compValueInput: {
    flex: 1,
    fontFamily: FontFamily.bold,
    fontSize: 13,
    color: '#FFFFFF',
    paddingVertical: 0,
    textAlign: 'right',
  },
  compValueInputDisabled: {
    color: 'rgba(255,255,255,0.4)',
  },
  toggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    height: 38,
    borderRadius: 6,
    justifyContent: 'center',
  },
  toggleBtnOn: {
    backgroundColor: '#10B981',
  },
  toggleBtnOff: {
    backgroundColor: '#4B5563',
  },
  toggleBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#FFFFFF',
  },

  // Form Inputs
  formGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  inputGroup: {
    flex: 1,
    minWidth: 140,
  },
  fieldLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: 'rgba(255,255,255,0.7)',
    marginBottom: 4,
  },
  fieldInput: {
    backgroundColor: '#262626',
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#333',
    paddingHorizontal: 10,
    paddingVertical: 6,
    fontFamily: FontFamily.semiBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  fieldHint: {
    fontFamily: FontFamily.regular,
    fontSize: 9,
    color: 'rgba(255,255,255,0.35)',
    marginTop: 2,
  },

  // Vehicles
  vehicleSelectorRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  vehicleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#262626',
    borderWidth: 1,
    borderColor: '#333',
  },
  vehicleChipActive: {
    borderColor: '#F59E0B',
    backgroundColor: 'rgba(245,158,11,0.15)',
  },
  vehicleChipText: {
    fontFamily: FontFamily.medium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
  },
  vehicleChipTextActive: {
    color: '#F59E0B',
    fontFamily: FontFamily.bold,
  },

  // Action Buttons
  actionButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  btnSecondary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#333333',
    paddingVertical: 10,
    borderRadius: 8,
  },
  btnSecondaryText: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  btnPrimary: {
    flex: 1.2,
    borderRadius: 8,
    overflow: 'hidden',
  },
  btnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
  },
  btnPrimaryText: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#FFFFFF',
  },

  // Simulator
  simResultBox: {
    backgroundColor: '#161616',
    borderRadius: BorderRadius.md,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: '#262626',
    gap: 8,
  },
  simResultHeading: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#FF6B35',
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  simRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  simLabel: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: 'rgba(255,255,255,0.7)',
  },
  simVal: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#FFFFFF',
  },
  simTotalRow: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.1)',
  },
  simTotalLabel: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md,
    color: '#FFFFFF',
  },
  simTotalVal: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    color: '#10B981',
  },

  // History & Table
  tableContainer: {
    backgroundColor: '#181818',
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#2A2A2A',
    overflow: 'hidden',
  },
  tableHeaderRow: {
    flexDirection: 'row',
    backgroundColor: '#202020',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#2A2A2A',
  },
  tableTh: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: 'rgba(255,255,255,0.5)',
    textTransform: 'uppercase',
  },
  tableDataRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.04)',
  },
  tableTd: {
    fontFamily: FontFamily.medium,
    fontSize: 12,
    color: '#FFFFFF',
  },
  tableTdSmall: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: 'rgba(255,255,255,0.85)',
  },
  tableTdTiny: {
    fontFamily: FontFamily.regular,
    fontSize: 9,
    color: 'rgba(255,255,255,0.4)',
  },
  statusBadgeSmall: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    alignSelf: 'flex-start',
  },
  statusActive: {
    backgroundColor: 'rgba(16,185,129,0.15)',
  },
  statusDraft: {
    backgroundColor: 'rgba(245,158,11,0.15)',
  },
  statusArchived: {
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  statusBadgeTextSmall: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  inspectBtn: {
    backgroundColor: '#2A2A2A',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    alignSelf: 'flex-end',
  },
  inspectBtnText: {
    fontFamily: FontFamily.medium,
    fontSize: 10,
    color: '#FFFFFF',
  },

  // Audit Logs
  auditRow: {
    backgroundColor: '#181818',
    borderRadius: 6,
    padding: 10,
    borderWidth: 1,
    borderColor: '#262626',
    gap: 4,
  },
  actionPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  actionPillText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
  },
  auditActorText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 11,
    color: '#FFFFFF',
  },
  auditTimeText: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255,255,255,0.4)',
  },
  auditNotesText: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255,255,255,0.6)',
    fontStyle: 'italic',
  },

  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    gap: 8,
  },
  emptyText: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    color: 'rgba(255,255,255,0.4)',
  },

  // Modal
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.base,
  },
  modalCard: {
    width: '100%',
    maxWidth: 500,
    backgroundColor: '#1E1E1E',
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#333',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: Spacing.base,
    borderBottomWidth: 1,
    borderBottomColor: '#2A2A2A',
  },
  modalTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md,
    color: '#FFFFFF',
  },
  jsonText: {
    fontFamily: 'monospace',
    fontSize: 11,
    color: '#10B981',
    lineHeight: 16,
  },
});
