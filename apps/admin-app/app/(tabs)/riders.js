import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, TextInput,
  ScrollView, ActivityIndicator, Alert, Platform
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import { Toast } from '../../components/ui/Toast';
import {
  listenToRiders,
  listenToAllRiderLocations,
  updateDriver,
  deleteDriver,
  DRIVER_TYPES,
  VEHICLE_TYPES,
  DRIVER_STATUS,
} from '@fooddelivery/shared/services/riderService';
import {
  adminCreateRiderAccount,
  validateFourDigitPin,
  validateMobileNumber,
} from '@fooddelivery/shared/services/authService';
import RiderDetailsModal from '../../components/RiderDetailsModal';

const STATUS_CONFIG = {
  online: { color: Colors.success, label: '● Online', bg: 'rgba(76,175,80,0.2)' },
  busy: { color: Colors.primary, label: '● Busy', bg: 'rgba(255,107,53,0.2)' },
  offline: { color: '#888', label: '● Offline', bg: 'rgba(255,255,255,0.08)' },
  disabled: { color: Colors.error, label: '● Disabled', bg: 'rgba(244,67,54,0.2)' },
  suspended: { color: '#F59E0B', label: '● Suspended', bg: 'rgba(245,158,11,0.2)' },
};

function RiderCard({ rider, telemetry, onEdit, onToggleStatus, onViewDetails }) {
  const statusKey = (rider.status || 'offline').toLowerCase();
  const statusConf = STATUS_CONFIG[statusKey] || STATUS_CONFIG.offline;
  const isSuspendedOrDisabled = statusKey === 'disabled' || statusKey === 'suspended';

  const hasLiveGps = telemetry && typeof telemetry.latitude === 'number' && typeof telemetry.longitude === 'number';
  const telemetryTimestamp = telemetry?.updatedAt;
  const telemetryAgeSec = telemetryTimestamp
    ? Math.max(0, Math.round((Date.now() - new Date(telemetryTimestamp).getTime()) / 1000))
    : null;
  const isGpsFresh = telemetryAgeSec !== null && telemetryAgeSec <= 60;

  const activeOrderId = telemetry?.activeOrderId || rider.currentOrderId || rider.activeOrder;
  const driverType = (rider.driverType || 'BOTH').toUpperCase();
  const vehicleType = (rider.vehicleType || rider.vehicle || 'BIKE').toUpperCase();
  const vehiclePlate = rider.vehicleNumber || 'Plate not registered';
  const displayId = rider.uid || rider.id || rider.driverId || 'N/A';
  const shortId = displayId.length > 12 ? `${displayId.slice(0, 6)}...${displayId.slice(-4)}` : displayId;

  return (
    <View style={[styles.riderCard, isSuspendedOrDisabled && styles.riderCardDisabled]}>
      {/* Top Row: Avatar, Info, Status Pill */}
      <View style={styles.riderCardHeader}>
        <View style={[styles.riderAvatar, isSuspendedOrDisabled && { borderColor: '#555' }]}>
          <Text style={{ fontSize: 26 }}>{vehicleType === 'CAR' ? '🚖' : vehicleType === 'AUTO' ? '🛺' : '🛵'}</Text>
        </View>

        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
            <Text style={styles.riderName} numberOfLines={1}>{rider.name || 'Staff Driver'}</Text>
            {hasLiveGps && !isSuspendedOrDisabled && (
              <View style={[styles.gpsPill, { backgroundColor: isGpsFresh ? 'rgba(76,175,80,0.2)' : 'rgba(255,193,7,0.2)' }]}>
                <View style={[styles.gpsDot, { backgroundColor: isGpsFresh ? Colors.success : Colors.warning }]} />
                <Text style={[styles.gpsPillText, { color: isGpsFresh ? Colors.success : Colors.warning }]}>
                  {isGpsFresh ? 'GPS LIVE' : 'GPS STALE'}
                </Text>
              </View>
            )}
          </View>

          <Text style={styles.riderPhone}>
            📞 {rider.phone ? `+91 ${rider.phone}` : rider.mobileNumber ? `+91 ${rider.mobileNumber}` : 'No phone'}
            <Text style={styles.riderIdText}> • ID: {shortId}</Text>
          </Text>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 }}>
            <View style={styles.typeBadge}>
              <Text style={styles.typeBadgeText}>{driverType}</Text>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <Ionicons name="star" size={11} color={Colors.warning} />
              <Text style={styles.riderRating}>{rider.rating || '5.0 ★'} • {rider.totalDeliveries || 0} trips</Text>
            </View>
          </View>
        </View>

        <View style={[styles.statusBadge, { backgroundColor: statusConf.bg }]}>
          <Text style={[styles.statusText, { color: statusConf.color }]}>{statusConf.label}</Text>
        </View>
      </View>

      {/* Realtime RTDB Telemetry Row */}
      {hasLiveGps && !isSuspendedOrDisabled ? (
        <View style={styles.telemetryHud}>
          <View style={styles.telemetryItem}>
            <Ionicons name="navigate" size={12} color={Colors.primary} />
            <Text style={styles.telemetryCoords}>
              {telemetry.latitude.toFixed(5)}, {telemetry.longitude.toFixed(5)}
            </Text>
          </View>
          <View style={styles.telemetryItem}>
            <Ionicons name="speedometer-outline" size={12} color={Colors.success} />
            <Text style={styles.telemetryText}>
              {telemetry.speed ? `${(telemetry.speed * 3.6).toFixed(0)} km/h` : 'Stationary'}
            </Text>
          </View>
          <View style={styles.telemetryItem}>
            <Ionicons name="locate-outline" size={12} color="#aaa" />
            <Text style={styles.telemetryText}>±{Math.round(telemetry.accuracy || 15)}m</Text>
          </View>
          {telemetryAgeSec !== null && (
            <View style={styles.telemetryItem}>
              <Ionicons name="time-outline" size={12} color="#aaa" />
              <Text style={styles.telemetryText}>
                {telemetryAgeSec < 60 ? `${telemetryAgeSec}s ago` : `${Math.round(telemetryAgeSec / 60)}m ago`}
              </Text>
            </View>
          )}
        </View>
      ) : null}

      {/* Vehicle & Operational Metadata Row */}
      <View style={styles.riderDetails}>
        <View style={styles.detailItem}>
          <Ionicons name="car-sport-outline" size={13} color="rgba(255,255,255,0.5)" />
          <Text style={styles.detailText}>
            {vehicleType} • <Text style={styles.plateText}>{vehiclePlate}</Text>
          </Text>
        </View>
        <View style={styles.detailItem}>
          <Ionicons name="map-outline" size={13} color="rgba(255,255,255,0.5)" />
          <Text style={styles.detailText}>{rider.area || 'Rabkavi Banhatti'}</Text>
        </View>
        {activeOrderId ? (
          <View style={[styles.detailItem, styles.activeOrderBadge]}>
            <Ionicons name="receipt" size={13} color={Colors.primary} />
            <Text style={[styles.detailText, { color: Colors.primary, fontFamily: FontFamily.bold }]}>
              Active: #{activeOrderId.replace(/^#/, '')}
            </Text>
          </View>
        ) : (
          <View style={styles.detailItem}>
            <Ionicons name="checkmark-circle-outline" size={13} color="rgba(255,255,255,0.4)" />
            <Text style={[styles.detailText, { color: 'rgba(255,255,255,0.4)' }]}>No active order</Text>
          </View>
        )}
      </View>

      {/* Bottom Actions Bar */}
      <View style={styles.riderActions}>
        <TouchableOpacity
          onPress={() => onViewDetails && onViewDetails(rider)}
          style={[
            styles.actionBtnSecondary,
            { borderColor: 'rgba(255, 107, 53, 0.4)', backgroundColor: 'rgba(255, 107, 53, 0.08)' }
          ]}
          id={`view-details-btn-${rider.id}`}
        >
          <Ionicons name="eye-outline" size={14} color={Colors.primary} />
          <Text style={[styles.actionBtnText, { color: Colors.primary, fontFamily: FontFamily.semiBold }]}>View Details</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            const phone = rider.phone || rider.mobileNumber;
            if (phone) {
              Toast.info(`Contact: +91 ${phone}`);
              if (Platform.OS === 'web' && typeof window !== 'undefined') {
                window.location.href = `tel:+91${phone}`;
              }
            } else {
              Toast.error('No contact phone available');
            }
          }}
          style={styles.actionBtnSecondary}
        >
          <Ionicons name="call-outline" size={14} color={Colors.success} />
          <Text style={[styles.actionBtnText, { color: Colors.success }]}>Call</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => onEdit(rider)}
          style={styles.actionBtnSecondary}
        >
          <Ionicons name="create-outline" size={14} color="#60A5FA" />
          <Text style={[styles.actionBtnText, { color: '#60A5FA' }]}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => onToggleStatus(rider, activeOrderId)}
          style={[
            styles.actionBtnSecondary,
            isSuspendedOrDisabled ? { borderColor: Colors.success } : { borderColor: '#F59E0B' }
          ]}
        >
          <Ionicons
            name={isSuspendedOrDisabled ? 'power-outline' : 'pause-circle-outline'}
            size={14}
            color={isSuspendedOrDisabled ? Colors.success : '#F59E0B'}
          />
          <Text
            style={[
              styles.actionBtnText,
              { color: isSuspendedOrDisabled ? Colors.success : '#F59E0B' }
            ]}
          >
            {isSuspendedOrDisabled ? 'Reactivate' : 'Suspend'}
          </Text>
        </TouchableOpacity>

        {statusKey === 'online' && !isSuspendedOrDisabled && (
          <TouchableOpacity
            onPress={() => {
              router.push('/(tabs)/orders');
              Toast.info(`Select an order to assign ${rider.name || 'this rider'}`);
            }}
            style={styles.assignBtn}
          >
            <LinearGradient
              colors={[Colors.primary, Colors.primaryDark]}
              style={styles.assignGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
            >
              <Ionicons name="bicycle" size={13} color="#fff" />
              <Text style={styles.assignText}>Assign</Text>
            </LinearGradient>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

export default function AdminRidersScreen() {
  const [riders, setRiders] = useState([]);
  const [telemetryMap, setTelemetryMap] = useState({});
  const [filterStatus, setFilterStatus] = useState('all');

  // View Details Modal State
  const [viewingDetailsRider, setViewingDetailsRider] = useState(null);

  // Add Rider Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newPin, setNewPin] = useState('');
  const [newDriverType, setNewDriverType] = useState(DRIVER_TYPES.BOTH);
  const [newVehicleType, setNewVehicleType] = useState(VEHICLE_TYPES.BIKE);
  const [newVehiclePlate, setNewVehiclePlate] = useState('');
  const [newLicenseNumber, setNewLicenseNumber] = useState('');
  const [addingDriver, setAddingDriver] = useState(false);

  // Edit Rider Modal State
  const [editingRider, setEditingRider] = useState(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editDriverType, setEditDriverType] = useState(DRIVER_TYPES.BOTH);
  const [editVehicleType, setEditVehicleType] = useState(VEHICLE_TYPES.BIKE);
  const [editVehiclePlate, setEditVehiclePlate] = useState('');
  const [editLicenseNumber, setEditLicenseNumber] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // 1. Real-time Firestore Staff Registry Listener
  useEffect(() => {
    const unsubRiders = listenToRiders((data) => {
      setRiders(data || []);
    });
    return () => unsubRiders();
  }, []);

  // 2. Real-time RTDB Fleet Location Listener (/riderLocations)
  useEffect(() => {
    const unsubTelemetry = listenToAllRiderLocations((locations) => {
      const map = {};
      if (Array.isArray(locations)) {
        locations.forEach((loc) => {
          if (loc && loc.riderId) {
            map[loc.riderId] = loc;
          }
        });
      }
      setTelemetryMap(map);
    });
    return () => unsubTelemetry();
  }, []);

  // Filter Math
  const onlineCount = riders.filter((r) => r.status === 'online').length;
  const busyCount = riders.filter((r) => r.status === 'busy').length;
  const suspendedOrDisabledCount = riders.filter(
    (r) => r.status === 'disabled' || r.status === 'suspended'
  ).length;
  const offlineCount = riders.length - onlineCount - busyCount - suspendedOrDisabledCount;

  const filteredRiders = riders.filter((r) => {
    if (filterStatus === 'all') return true;
    if (filterStatus === 'online') return r.status === 'online';
    if (filterStatus === 'busy') return r.status === 'busy';
    if (filterStatus === 'offline') return r.status === 'offline';
    if (filterStatus === 'inactive') return r.status === 'disabled' || r.status === 'suspended';
    return true;
  });

  // Action: Add Staff Rider
  const handleCreateRider = async () => {
    if (!newName.trim()) {
      Toast.error('Please enter the rider full name');
      return;
    }
    if (!validateMobileNumber(newPhone)) {
      Toast.error('Please enter a valid 10-digit mobile number');
      return;
    }
    if (!validateFourDigitPin(newPin)) {
      Toast.error('4-digit numeric login PIN is required (not 0000)');
      return;
    }

    setAddingDriver(true);
    try {
      await adminCreateRiderAccount({
        name: newName.trim(),
        mobileNumber: newPhone.trim(),
        driverType: newDriverType,
        vehicleType: newVehicleType,
        vehicleNumber: newVehiclePlate.trim() || 'KA-01-EX-1234',
        licenseNumber: newLicenseNumber.trim() || 'DL-9876543210',
        pin: newPin.trim(),
      });

      Toast.success(`Staff Rider "${newName.trim()}" onboarded successfully!`);
      setIsAddModalOpen(false);
      setNewName('');
      setNewPhone('');
      setNewPin('');
      setNewVehiclePlate('');
      setNewLicenseNumber('');
    } catch (err) {
      console.error('[Admin Add Rider Error]:', err);
      Toast.error(err?.message || 'Failed to onboard staff rider');
    } finally {
      setAddingDriver(false);
    }
  };

  // Action: Open Edit Rider Modal
  const handleOpenEdit = (rider) => {
    setEditingRider(rider);
    setEditName(rider.name || '');
    setEditPhone(rider.phone || rider.mobileNumber || '');
    setEditDriverType(rider.driverType || DRIVER_TYPES.BOTH);
    setEditVehicleType(rider.vehicleType || VEHICLE_TYPES.BIKE);
    setEditVehiclePlate(rider.vehicleNumber || '');
    setEditLicenseNumber(rider.licenseNumber || '');
  };

  // Action: Save Edited Rider Details
  const handleSaveEdit = async () => {
    if (!editingRider) return;
    if (!editName.trim()) {
      Toast.error('Rider name cannot be empty');
      return;
    }
    if (!validateMobileNumber(editPhone)) {
      Toast.error('Please enter a valid 10-digit phone number');
      return;
    }

    setSavingEdit(true);
    try {
      const cleanPhone = editPhone.replace(/\D/g, '').slice(-10);
      await updateDriver(editingRider.id, {
        name: editName.trim(),
        fullName: editName.trim(),
        phone: cleanPhone,
        mobileNumber: cleanPhone,
        driverType: editDriverType,
        vehicleType: editVehicleType,
        vehicleNumber: editVehiclePlate.trim(),
        licenseNumber: editLicenseNumber.trim(),
      });

      Toast.success('Rider details updated successfully!');
      setEditingRider(null);
    } catch (err) {
      console.error('[Admin Edit Rider Error]:', err);
      Toast.error(err?.message || 'Failed to update rider');
    } finally {
      setSavingEdit(false);
    }
  };

  // Action: Toggle Rider Status (Enable / Suspend / Reactivate)
  const handleToggleStatus = (rider, activeOrderId) => {
    const isInactive = rider.status === 'disabled' || rider.status === 'suspended';
    const riderId = rider.id;
    const riderName = rider.name || 'this rider';

    if (!isInactive && activeOrderId) {
      const warningMsg = `Cannot suspend ${riderName} while they are assigned to active order #${activeOrderId.replace(/^#/, '')}.\nPlease reassign or complete the active order first.`;
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(warningMsg);
      } else {
        Alert.alert('Active Delivery Safety Lock', warningMsg);
      }
      return;
    }

    const promptText = isInactive
      ? `Reactivate ${riderName}? This will restore their access to the Rider App and mark them offline (ready for shift).`
      : `Are you sure you want to suspend ${riderName}? They will be immediately disconnected from fleet assignment and prevented from logging in.`;

    const confirmAction = async () => {
      try {
        if (isInactive) {
          await updateDriver(riderId, {
            status: DRIVER_STATUS.OFFLINE,
            isAvailable: true,
            active: true,
          });
          Toast.success(`${riderName} reactivated successfully!`);
        } else {
          await updateDriver(riderId, {
            status: 'suspended',
            isAvailable: false,
            active: false,
          });
          Toast.info(`${riderName} suspended from fleet.`);
        }
      } catch (err) {
        console.error('[Toggle Status Error]:', err);
        Toast.error(err?.message || 'Failed to update status');
      }
    };

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      if (window.confirm(promptText)) {
        confirmAction();
      }
    } else {
      Alert.alert(
        isInactive ? 'Reactivate Staff Rider' : 'Suspend Staff Rider',
        promptText,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: isInactive ? 'Reactivate' : 'Suspend',
            style: isInactive ? 'default' : 'destructive',
            onPress: confirmAction,
          },
        ]
      );
    }
  };

  return (
    <View style={styles.container}>
      {/* Top Header */}
      <SafeAreaView edges={['top']} style={{ backgroundColor: '#101124' }}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.brandingText}>NammaMayur Admin</Text>
            <Text style={styles.headerTitle}>Fleet Telemetry & Staff Control</Text>
          </View>

          {/* Direct + Add Staff Rider Action */}
          <TouchableOpacity
            onPress={() => setIsAddModalOpen(true)}
            style={styles.addRiderHeaderBtn}
          >
            <LinearGradient
              colors={[Colors.primary, Colors.primaryDark]}
              style={styles.addRiderHeaderGradient}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
            >
              <Ionicons name="person-add" size={15} color="#fff" />
              <Text style={styles.addRiderHeaderText}>+ Add Staff Rider</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* Operational Status Summary Filters */}
        <View style={styles.summary}>
          {[
            { label: 'All', value: riders.length, color: '#fff', key: 'all' },
            { label: 'Online', value: onlineCount, color: Colors.success, key: 'online' },
            { label: 'Busy', value: busyCount, color: Colors.primary, key: 'busy' },
            { label: 'Offline', value: Math.max(0, offlineCount), color: '#888', key: 'offline' },
            { label: 'Suspended', value: suspendedOrDisabledCount, color: '#F59E0B', key: 'inactive' },
          ].map((s) => (
            <TouchableOpacity
              key={s.key}
              onPress={() => setFilterStatus(s.key)}
              style={[styles.summaryItem, filterStatus === s.key && styles.summaryActive]}
            >
              <Text style={[styles.summaryValue, { color: s.color }]}>{s.value}</Text>
              <Text style={styles.summaryLabel}>{s.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </SafeAreaView>

      {/* Staff Riders List */}
      <FlatList
        data={filteredRiders}
        keyExtractor={(item) => item.id || item.uid || item.driverId}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <RiderCard
            rider={item}
            telemetry={telemetryMap[item.id || item.uid || item.driverId]}
            onEdit={handleOpenEdit}
            onToggleStatus={handleToggleStatus}
            onViewDetails={(r) => setViewingDetailsRider(r)}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <Ionicons name="bicycle-outline" size={48} color="rgba(255,255,255,0.3)" />
            <Text style={styles.emptyText}>No staff riders found in this filter.</Text>
            <TouchableOpacity
              onPress={() => setIsAddModalOpen(true)}
              style={styles.emptyActionBtn}
            >
              <Text style={styles.emptyActionText}>+ Onboard First Rider</Text>
            </TouchableOpacity>
          </View>
        }
      />

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* MODAL 1: ADD STAFF RIDER                                           */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <Modal
        visible={isAddModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsAddModalOpen(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="person-add" size={20} color={Colors.primary} />
                <Text style={styles.modalTitle}>Onboard Staff Delivery Partner</Text>
              </View>
              <TouchableOpacity onPress={() => setIsAddModalOpen(false)} style={{ padding: 4 }}>
                <Ionicons name="close" size={20} color="#fff" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 480 }} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Full Name *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. Suresh Kumar"
                placeholderTextColor="rgba(255,255,255,0.3)"
                value={newName}
                onChangeText={setNewName}
              />

              <Text style={styles.inputLabel}>10-Digit Mobile Number *</Text>
              <View style={styles.phoneInputWrapper}>
                <Text style={styles.phonePrefix}>+91</Text>
                <TextInput
                  style={[styles.modalInput, { flex: 1, borderTopLeftRadius: 0, borderBottomLeftRadius: 0 }]}
                  placeholder="e.g. 9876543210"
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  value={newPhone}
                  onChangeText={(val) => setNewPhone(val.replace(/\D/g, '').slice(0, 10))}
                  keyboardType="phone-pad"
                  maxLength={10}
                />
              </View>

              <Text style={styles.inputLabel}>4-Digit Login PIN * (For Rider App sign-in)</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. 1234 (Numeric only)"
                placeholderTextColor="rgba(255,255,255,0.3)"
                value={newPin}
                onChangeText={(val) => setNewPin(val.replace(/\D/g, '').slice(0, 4))}
                keyboardType="number-pad"
                maxLength={4}
                secureTextEntry
              />

              <Text style={styles.inputLabel}>Driver Capability Type</Text>
              <View style={styles.chipRow}>
                {[
                  { key: DRIVER_TYPES.DELIVERY, label: '🍔 Delivery Only' },
                  { key: DRIVER_TYPES.TAXI, label: '🚖 Taxi Only' },
                  { key: DRIVER_TYPES.BOTH, label: '⚡ Both Services' },
                ].map((t) => (
                  <TouchableOpacity
                    key={t.key}
                    onPress={() => setNewDriverType(t.key)}
                    style={[styles.chip, newDriverType === t.key && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, newDriverType === t.key && styles.chipTextActive]}>
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Vehicle Type</Text>
              <View style={styles.chipRow}>
                {[
                  { key: VEHICLE_TYPES.BIKE, label: '🛵 Bike' },
                  { key: VEHICLE_TYPES.AUTO, label: '🛺 Auto' },
                  { key: VEHICLE_TYPES.CAR, label: '🚘 Car' },
                ].map((v) => (
                  <TouchableOpacity
                    key={v.key}
                    onPress={() => setNewVehicleType(v.key)}
                    style={[styles.chip, newVehicleType === v.key && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, newVehicleType === v.key && styles.chipTextActive]}>
                      {v.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Vehicle Plate Number</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. KA-48-E-5055"
                placeholderTextColor="rgba(255,255,255,0.3)"
                value={newVehiclePlate}
                onChangeText={(val) => setNewVehiclePlate(val.toUpperCase())}
                autoCapitalize="characters"
              />

              <Text style={styles.inputLabel}>Driving License Number</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. DL-9876543210"
                placeholderTextColor="rgba(255,255,255,0.3)"
                value={newLicenseNumber}
                onChangeText={(val) => setNewLicenseNumber(val.toUpperCase())}
                autoCapitalize="characters"
              />

              <View style={styles.infoBanner}>
                <Ionicons name="shield-checkmark-outline" size={16} color={Colors.primary} />
                <Text style={styles.infoBannerText}>
                  This creates an official Firebase Auth identity and registers the rider into the NammaMayur fleet.
                </Text>
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                onPress={() => setIsAddModalOpen(false)}
                disabled={addingDriver}
                style={styles.modalCancelBtn}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCreateRider}
                disabled={addingDriver}
                style={styles.modalSubmitBtn}
              >
                <LinearGradient
                  colors={[Colors.primary, Colors.primaryDark]}
                  style={styles.modalSubmitGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  {addingDriver ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-circle" size={16} color="#fff" />
                      <Text style={styles.modalSubmitText}>Create Staff Account</Text>
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* MODAL 2: EDIT RIDER DETAILS                                        */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <Modal
        visible={!!editingRider}
        transparent
        animationType="fade"
        onRequestClose={() => setEditingRider(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="create" size={20} color="#60A5FA" />
                <Text style={styles.modalTitle}>Edit Staff Rider Details</Text>
              </View>
              <TouchableOpacity onPress={() => setEditingRider(null)} style={{ padding: 4 }}>
                <Ionicons name="close" size={20} color="#fff" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Full Name</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="Rider Full Name"
                placeholderTextColor="rgba(255,255,255,0.3)"
                value={editName}
                onChangeText={setEditName}
              />

              <Text style={styles.inputLabel}>10-Digit Mobile Phone</Text>
              <View style={styles.phoneInputWrapper}>
                <Text style={styles.phonePrefix}>+91</Text>
                <TextInput
                  style={[styles.modalInput, { flex: 1, borderTopLeftRadius: 0, borderBottomLeftRadius: 0 }]}
                  placeholder="10-digit number"
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  value={editPhone}
                  onChangeText={(val) => setEditPhone(val.replace(/\D/g, '').slice(0, 10))}
                  keyboardType="phone-pad"
                  maxLength={10}
                />
              </View>

              <Text style={styles.inputLabel}>Driver Capability Type</Text>
              <View style={styles.chipRow}>
                {[
                  { key: DRIVER_TYPES.DELIVERY, label: '🍔 Delivery Only' },
                  { key: DRIVER_TYPES.TAXI, label: '🚖 Taxi Only' },
                  { key: DRIVER_TYPES.BOTH, label: '⚡ Both Services' },
                ].map((t) => (
                  <TouchableOpacity
                    key={t.key}
                    onPress={() => setEditDriverType(t.key)}
                    style={[styles.chip, editDriverType === t.key && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, editDriverType === t.key && styles.chipTextActive]}>
                      {t.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Vehicle Type</Text>
              <View style={styles.chipRow}>
                {[
                  { key: VEHICLE_TYPES.BIKE, label: '🛵 Bike' },
                  { key: VEHICLE_TYPES.AUTO, label: '🛺 Auto' },
                  { key: VEHICLE_TYPES.CAR, label: '🚘 Car' },
                ].map((v) => (
                  <TouchableOpacity
                    key={v.key}
                    onPress={() => setEditVehicleType(v.key)}
                    style={[styles.chip, editVehicleType === v.key && styles.chipActive]}
                  >
                    <Text style={[styles.chipText, editVehicleType === v.key && styles.chipTextActive]}>
                      {v.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.inputLabel}>Vehicle Plate Number</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. KA-48-E-5055"
                placeholderTextColor="rgba(255,255,255,0.3)"
                value={editVehiclePlate}
                onChangeText={(val) => setEditVehiclePlate(val.toUpperCase())}
                autoCapitalize="characters"
              />

              <Text style={styles.inputLabel}>Driving License Number</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. DL-9876543210"
                placeholderTextColor="rgba(255,255,255,0.3)"
                value={editLicenseNumber}
                onChangeText={(val) => setEditLicenseNumber(val.toUpperCase())}
                autoCapitalize="characters"
              />

              <View style={styles.infoBanner}>
                <Ionicons name="information-circle-outline" size={16} color="#60A5FA" />
                <Text style={styles.infoBannerText}>
                  Protected operational fields (trips, rating, current order, and UID) are preserved authoritatively.
                </Text>
              </View>
            </ScrollView>

            <View style={styles.modalFooter}>
              <TouchableOpacity
                onPress={() => setEditingRider(null)}
                disabled={savingEdit}
                style={styles.modalCancelBtn}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSaveEdit}
                disabled={savingEdit}
                style={styles.modalSubmitBtn}
              >
                <LinearGradient
                  colors={['#2563EB', '#1D4ED8']}
                  style={styles.modalSubmitGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  {savingEdit ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="save" size={16} color="#fff" />
                      <Text style={styles.modalSubmitText}>Save Changes</Text>
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ─────────────────────────────────────────────────────────────────── */}
      {/* MODAL 3: RIDER DETAILS, OPERATIONAL HISTORY & EARNINGS             */}
      {/* ─────────────────────────────────────────────────────────────────── */}
      <RiderDetailsModal
        visible={!!viewingDetailsRider}
        rider={viewingDetailsRider}
        telemetry={
          viewingDetailsRider
            ? telemetryMap[viewingDetailsRider.id || viewingDetailsRider.uid || viewingDetailsRider.driverId]
            : null
        }
        onClose={() => setViewingDetailsRider(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F0F23' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    gap: 12,
  },
  brandingText: { color: Colors.primary, fontFamily: FontFamily.semiBold, fontSize: 10 },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#fff' },

  addRiderHeaderBtn: { borderRadius: BorderRadius.sm, overflow: 'hidden' },
  addRiderHeaderGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  addRiderHeaderText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: '#fff' },

  summary: { flexDirection: 'row', paddingHorizontal: Spacing.base, paddingBottom: Spacing.md, gap: 8 },
  summaryItem: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  summaryActive: { borderColor: Colors.primary, backgroundColor: 'rgba(255,107,53,0.1)' },
  summaryValue: { fontFamily: FontFamily.bold, fontSize: FontSize.lg },
  summaryLabel: { fontFamily: FontFamily.regular, fontSize: 9, color: 'rgba(255,255,255,0.5)', marginTop: 2 },

  list: { padding: Spacing.base, gap: Spacing.sm, paddingBottom: 100 },
  riderCard: {
    backgroundColor: '#16172E',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  riderCardDisabled: {
    opacity: 0.75,
    backgroundColor: '#131424',
    borderColor: 'rgba(244,67,54,0.3)',
  },
  riderCardHeader: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: Spacing.xs },
  riderAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderColor: Colors.primary,
  },
  riderName: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
  riderPhone: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.6)', marginTop: 1 },
  riderIdText: { color: 'rgba(255,255,255,0.4)', fontSize: 10 },

  typeBadge: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
  },
  typeBadgeText: { color: 'rgba(255,255,255,0.7)', fontSize: 9, fontFamily: FontFamily.bold },

  gpsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    gap: 4,
  },
  gpsDot: { width: 5, height: 5, borderRadius: 2.5 },
  gpsPillText: { fontSize: 9, fontFamily: FontFamily.bold },

  riderRating: { fontFamily: FontFamily.regular, fontSize: 10, color: 'rgba(255,255,255,0.6)' },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: BorderRadius.full },
  statusText: { fontFamily: FontFamily.semiBold, fontSize: 10 },

  telemetryHud: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.3)',
    padding: 8,
    borderRadius: BorderRadius.sm,
    marginVertical: 6,
    gap: 12,
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  telemetryItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  telemetryCoords: { color: '#fff', fontSize: 10, fontFamily: FontFamily.bold },
  telemetryText: { color: '#aaa', fontSize: 10, fontFamily: FontFamily.regular },

  riderDetails: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginVertical: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)',
  },
  detailItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  detailText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.6)' },
  plateText: { color: '#fff', fontFamily: FontFamily.semiBold },
  activeOrderBadge: {
    backgroundColor: 'rgba(255,107,53,0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },

  riderActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4, alignItems: 'center' },
  actionBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: BorderRadius.sm,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  actionBtnText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.xs },

  assignBtn: { flex: 1, borderRadius: BorderRadius.sm, overflow: 'hidden', marginLeft: 'auto' },
  assignGradient: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 7 },
  assignText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: '#fff' },

  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyText: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.medium, marginTop: 8, textAlign: 'center' },
  emptyActionBtn: {
    marginTop: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.sm,
  },
  emptyActionText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.xs },

  // Modal Styles
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.base,
  },
  modalCard: {
    backgroundColor: '#16172E',
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    width: '100%',
    maxWidth: 520,
    padding: Spacing.base,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    marginBottom: Spacing.sm,
  },
  modalTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
  inputLabel: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.xs,
    color: 'rgba(255,255,255,0.7)',
    marginTop: Spacing.sm,
    marginBottom: 4,
  },
  modalInput: {
    backgroundColor: '#121324',
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: '#fff',
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
  },
  phoneInputWrapper: { flexDirection: 'row', alignItems: 'center' },
  phonePrefix: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderTopLeftRadius: BorderRadius.sm,
    borderBottomLeftRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    borderRightWidth: 0,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: 'rgba(255,255,255,0.7)',
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.sm,
  },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginVertical: 4 },
  chip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.sm,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: { color: 'rgba(255,255,255,0.7)', fontSize: FontSize.xs, fontFamily: FontFamily.medium },
  chipTextActive: { color: '#fff', fontFamily: FontFamily.bold },

  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(255,255,255,0.04)',
    padding: 10,
    borderRadius: BorderRadius.sm,
    marginTop: Spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  infoBannerText: { color: 'rgba(255,255,255,0.6)', fontSize: 11, fontFamily: FontFamily.regular, flex: 1 },

  modalFooter: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  modalCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.sm,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  modalCancelText: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.semiBold, fontSize: FontSize.sm },
  modalSubmitBtn: { borderRadius: BorderRadius.sm, overflow: 'hidden' },
  modalSubmitGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  modalSubmitText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.sm },
});

