import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, TextInput, Alert, ActivityIndicator, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { Toast } from '../components/ui/Toast';
import {
  listenToUserSavedAddresses,
  addUserAddress,
  updateUserAddress,
  deleteUserAddress,
  setDefaultUserAddress,
  saveCurrentGpsAsAddress,
  ADDRESS_SOURCE,
  ADDRESS_TYPE,
} from '@fooddelivery/shared/services/addressService';
import { getCurrentDeviceLocation, isValidCoordinate } from '@fooddelivery/shared/services/deviceLocationService';
import { useCart } from '../context/CartContext';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import LocationMapPickerModal from '@fooddelivery/shared/components/LocationMapPickerModal';

const ADDRESS_TYPES = [
  { key: 'home', label: 'Home', icon: 'home' },
  { key: 'work', label: 'Work', icon: 'briefcase' },
  { key: 'other', label: 'Other', icon: 'location' },
];

function AddressCard({ item, onEdit, onDelete, onSetDefault, isDeleting }) {
  const { colors } = useTheme();
  const typeConfig = ADDRESS_TYPES.find(t => t.key === (item.type || '').toLowerCase()) || ADDRESS_TYPES[2];

  const handleDeletePress = () => {
    const targetId = item?.addressId || item?.id;
    if (!targetId) {
      Toast.error('Invalid address identifier');
      return;
    }
    const label = item.label || 'this address';
    const confirmMsg = `Are you sure you want to remove "${label}"?`;

    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
        if (window.confirm(confirmMsg)) {
          onDelete(targetId);
        }
      } else {
        onDelete(targetId);
      }
    } else {
      Alert.alert('Delete Address', confirmMsg, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => onDelete(targetId) },
      ]);
    }
  };

  return (
    <View style={[styles.addressCard, { backgroundColor: colors.card }, item.isDefault && styles.addressCardDefault]}>
      {item.isDefault && (
        <View style={styles.defaultBadge}>
          <Text style={styles.defaultBadgeText}>Default</Text>
        </View>
      )}
      <View style={styles.addressCardTop}>
        <View style={[styles.addressTypeIcon, { backgroundColor: Colors.primary + '15' }]}>
          <Ionicons name={typeConfig.icon} size={20} color={Colors.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={[styles.addressLabel, { color: colors.text }]}>{item.label || typeConfig.label}</Text>
            {item.source === 'GPS' && (
              <View style={styles.sourceBadge}>
                <Text style={styles.sourceBadgeText}>GPS Verified</Text>
              </View>
            )}
          </View>
          <Text style={[styles.addressText, { color: colors.textSecondary }]}>
            {item.formattedAddress || `${item.address || item.streetAddress || ''}, ${item.city || 'Rabkavi Banhatti'} - ${item.pincode || '587311'}`}
          </Text>
          {item.landmark ? (
            <Text style={[styles.addressLandmark, { color: colors.textSecondary }]}>
              📍 Landmark: {item.landmark}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={[styles.addressCardActions, { borderTopColor: colors.border }]}>
        {!item.isDefault && (
          <TouchableOpacity
            onPress={() => onSetDefault(item.addressId || item.id)}
            style={styles.actionBtn}
            disabled={isDeleting}
          >
            <Text style={styles.setDefaultText}>Set as Default</Text>
          </TouchableOpacity>
        )}
        <TouchableOpacity
          onPress={() => onEdit(item)}
          style={styles.actionBtn}
          disabled={isDeleting}
        >
          <Ionicons name="create-outline" size={16} color={Colors.primary} />
          <Text style={[styles.actionBtnText, { color: Colors.primary }]}>Edit</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={handleDeletePress}
          disabled={isDeleting}
          style={[styles.actionBtn, isDeleting && { opacity: 0.5 }]}
          id={`address-delete-btn-${item.addressId || item.id}`}
        >
          {isDeleting ? (
            <ActivityIndicator size="small" color={Colors.error} />
          ) : (
            <Ionicons name="trash-outline" size={16} color={Colors.error} />
          )}
          <Text style={[styles.actionBtnText, { color: Colors.error }]}>
            {isDeleting ? 'Deleting...' : 'Delete'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function AddressModal({ visible, onClose, editAddress, onSave, isSaving }) {
  const { colors } = useTheme();
  const [showInnerMapPicker, setShowInnerMapPicker] = useState(false);
  const isEditing = Boolean(editAddress?.addressId || editAddress?.id);
  const [form, setForm] = useState({
    type: 'home',
    label: 'Home',
    streetAddress: '',
    area: 'Rabkavi Banhatti',
    city: 'Rabkavi Banhatti',
    pincode: '587311',
    landmark: '',
    latitude: null,
    longitude: null,
    source: 'MANUAL',
  });

  useEffect(() => {
    if (editAddress) {
      setForm({
        type: editAddress.type || 'home',
        label: editAddress.label || (editAddress.type === 'work' ? 'Work' : editAddress.type === 'other' ? 'Other' : 'Home'),
        streetAddress: editAddress.streetAddress || editAddress.address || editAddress.street || '',
        area: editAddress.area || 'Rabkavi Banhatti',
        city: editAddress.city || 'Rabkavi Banhatti',
        pincode: editAddress.pincode || '587311',
        landmark: editAddress.landmark || '',
        latitude: editAddress.latitude ?? editAddress.lat ?? null,
        longitude: editAddress.longitude ?? editAddress.lng ?? null,
        source: editAddress.source || (editAddress.latitude ? 'MAP_PIN' : 'MANUAL'),
      });
    } else {
      setForm({
        type: 'home',
        label: 'Home',
        streetAddress: '',
        area: 'Rabkavi Banhatti',
        city: 'Rabkavi Banhatti',
        pincode: '587311',
        landmark: '',
        latitude: null,
        longitude: null,
        source: 'MANUAL',
      });
    }
  }, [editAddress, visible]);

  const handleSave = () => {
    if (!form.streetAddress?.trim()) {
      Toast.error('Please enter street address / house number');
      return;
    }
    if (!form.pincode?.trim() || form.pincode.length < 6) {
      Toast.error('Please enter a valid 6-digit pincode');
      return;
    }
    const cleanStreet = form.streetAddress.trim();
    const formattedAddress = [
      cleanStreet,
      form.area?.trim() || '',
      form.city?.trim() || 'Rabkavi Banhatti',
      form.pincode?.trim() ? `- ${form.pincode.trim()}` : '',
    ].filter(Boolean).join(', ');

    onSave({
      ...form,
      streetAddress: cleanStreet,
      address: cleanStreet,
      formattedAddress,
    });
  };

  const handleMapLocationSelected = (loc) => {
    if (loc) {
      setForm(prev => ({
        ...prev,
        placeName: loc.placeName || '',
        streetAddress: loc.street || loc.streetAddress || loc.formattedAddress || prev.streetAddress,
        area: loc.area || prev.area,
        city: loc.city || prev.city,
        pincode: loc.pincode || loc.postalCode || prev.pincode,
        landmark: loc.landmark || loc.placeName || prev.landmark,
        latitude: loc.latitude,
        longitude: loc.longitude,
        lat: loc.latitude,
        lng: loc.longitude,
        source: loc.source || 'MAP',
      }));
      Toast.success('Location & coordinates updated from map pin!');
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.modalOverlay}>
        <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
          <View style={styles.modalHandle} />
          <Text style={[styles.modalTitle, { color: colors.text }]}>
            {isEditing ? 'Edit Saved Address' : 'Add New Address'}
          </Text>

          {/* Map Pin Selector Button */}
          <TouchableOpacity
            onPress={() => setShowInnerMapPicker(true)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              paddingVertical: 10,
              backgroundColor: 'rgba(255, 107, 53, 0.1)',
              borderRadius: BorderRadius.md,
              borderWidth: 1,
              borderColor: 'rgba(255, 107, 53, 0.3)',
              marginBottom: Spacing.sm,
            }}
            id="address-modal-pick-map-btn"
          >
            <Ionicons name="map-outline" size={16} color={Colors.primary} />
            <Text style={{ fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.primary }}>
              {form.latitude ? '📍 Change Pin on Map' : '📍 Select Exact Location on Map'}
            </Text>
          </TouchableOpacity>

          {form.latitude && form.longitude ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: Spacing.sm }}>
              <Ionicons name="checkmark-circle" size={14} color="#10B981" />
              <Text style={{ fontFamily: FontFamily.medium, fontSize: 11, color: '#10B981' }}>
                Map Pin Set ({Number(form.latitude).toFixed(4)}, {Number(form.longitude).toFixed(4)})
              </Text>
            </View>
          ) : null}

          {/* Type Selector */}
          <View style={styles.typeRow}>
            {ADDRESS_TYPES.map(t => (
              <TouchableOpacity
                key={t.key}
                onPress={() => setForm(prev => ({ ...prev, type: t.key, label: t.label }))}
                style={[styles.typeBtn, form.type === t.key && styles.typeBtnActive]}
              >
                <Ionicons name={t.icon} size={16} color={form.type === t.key ? '#fff' : Colors.textSecondary} />
                <Text style={[styles.typeBtnText, form.type === t.key && styles.typeBtnTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <LocationMapPickerModal
            visible={showInnerMapPicker}
            onClose={() => setShowInnerMapPicker(false)}
            onSelectLocation={handleMapLocationSelected}
            title={isEditing ? 'Change Pin for Saved Address' : 'Pin Address on Map'}
            mode="address"
            initialCoords={form.latitude && form.longitude ? { latitude: form.latitude, longitude: form.longitude } : null}
            initialAddress={form.streetAddress}
          />

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Street / House / Building *</Text>
            <TextInput
              style={[styles.fieldInput, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
              placeholder="e.g. House #14, Main Road"
              placeholderTextColor={colors.textSecondary}
              value={form.streetAddress}
              onChangeText={v => setForm(prev => ({ ...prev, streetAddress: v }))}
            />
          </View>

          <View style={styles.fieldRow}>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Area / Locality *</Text>
              <TextInput
                style={[styles.fieldInput, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                placeholder="e.g. Gandhi Nagar"
                placeholderTextColor={colors.textSecondary}
                value={form.area}
                onChangeText={v => setForm(prev => ({ ...prev, area: v }))}
              />
            </View>
            <View style={[styles.fieldGroup, { flex: 1 }]}>
              <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Pincode *</Text>
              <TextInput
                style={[styles.fieldInput, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
                placeholder="587311"
                placeholderTextColor={colors.textSecondary}
                value={form.pincode}
                onChangeText={v => setForm(prev => ({ ...prev, pincode: v.replace(/\D/g, '').slice(0, 6) }))}
                keyboardType="number-pad"
              />
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <Text style={[styles.fieldLabel, { color: colors.textSecondary }]}>Nearby Landmark (Optional)</Text>
            <TextInput
              style={[styles.fieldInput, { borderColor: colors.border, color: colors.text, backgroundColor: colors.background }]}
              placeholder="e.g. Near Someshwar Temple"
              placeholderTextColor={colors.textSecondary}
              value={form.landmark}
              onChangeText={v => setForm(prev => ({ ...prev, landmark: v }))}
            />
          </View>

          <View style={styles.modalActions}>
            <TouchableOpacity onPress={onClose} style={[styles.cancelBtn, { borderColor: colors.border }]}>
              <Text style={[{ fontFamily: FontFamily.semiBold, fontSize: FontSize.md }, { color: colors.textSecondary }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handleSave} disabled={isSaving} style={styles.saveBtn}>
              <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.saveBtnGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
                {isSaving ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={{ fontFamily: FontFamily.bold, fontSize: FontSize.md, color: '#fff' }}>Save Address</Text>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export default function AddressesScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [addresses, setAddresses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editAddress, setEditAddress] = useState(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);

  useEffect(() => {
    if (!user?.uid) {
      setAddresses([]);
      setLoading(false);
      return;
    }

    const unsubscribe = listenToUserSavedAddresses(user.uid, (list) => {
      setAddresses(list || []);
      setLoading(false);
    });

    return () => {
      try { unsubscribe(); } catch (e) {}
    };
  }, [user?.uid]);

  const handleSave = async (form) => {
    if (!user?.uid) {
      Toast.error('Please sign in to save addresses');
      return;
    }
    setIsSaving(true);
    try {
      const addressIdToUpdate = editAddress?.addressId || editAddress?.id;
      if (addressIdToUpdate) {
        await updateUserAddress(user.uid, addressIdToUpdate, form);
        Toast.success('Address updated successfully');
      } else {
        await addUserAddress(user.uid, form);
        Toast.success('New address saved successfully');
      }
      setShowModal(false);
      setEditAddress(null);
    } catch (err) {
      console.error('[AddressesScreen] handleSave error:', err);
      Toast.error(err?.message || 'Failed to save address');
    } finally {
      setIsSaving(false);
    }
  };

  const { selectedAddress, setSelectedAddress } = useCart();
  const [deletingId, setDeletingId] = useState(null);

  const handleDelete = async (addressId) => {
    if (!user?.uid) {
      Toast.error('Please sign in to manage addresses');
      return;
    }
    if (!addressId) {
      Toast.error('Invalid address identifier');
      return;
    }
    setDeletingId(addressId);
    try {
      await deleteUserAddress(user.uid, addressId);
      // Clean up editing modal if user was editing this address
      if (editAddress && (editAddress.addressId === addressId || editAddress.id === addressId)) {
        setEditAddress(null);
        setShowModal(false);
      }
      // Clean up cart selectedAddress if deleted address was selected
      if (selectedAddress && (selectedAddress.id === addressId || selectedAddress.addressId === addressId)) {
        if (typeof setSelectedAddress === 'function') {
          setSelectedAddress(null);
        }
      }
      Toast.success('Address removed');
    } catch (err) {
      console.error('[AddressesScreen] handleDelete error:', err);
      Toast.error(err?.message || 'Failed to delete address');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSetDefault = async (addressId) => {
    if (!user?.uid || !addressId) return;
    try {
      await setDefaultUserAddress(user.uid, addressId);
      Toast.success('Default address updated');
    } catch (err) {
      Toast.error(err?.message || 'Failed to set default address');
    }
  };

  const handleSaveCurrentGps = async () => {
    if (!user?.uid) {
      Toast.error('Please sign in to save addresses');
      return;
    }
    setIsLocating(true);
    try {
      const loc = await getCurrentDeviceLocation({ highAccuracy: true, timeoutMs: 15000 });
      const lat = loc?.coords?.latitude ?? loc?.latitude;
      const lng = loc?.coords?.longitude ?? loc?.longitude;
      const accuracy = loc?.coords?.accuracy ?? loc?.accuracy ?? 15;

      if (!loc.success || !isValidCoordinate(lat, lng)) {
        Toast.error(loc.message || 'Unable to acquire accurate GPS location');
        return;
      }

      await saveCurrentGpsAsAddress(user.uid, {
        latitude: lat,
        longitude: lng,
        accuracy,
      }, {
        label: 'Current GPS Location',
        type: 'other',
      });
      Toast.success(`Current GPS location saved (±${accuracy}m)`);
    } catch (err) {
      console.error('[AddressesScreen] handleSaveCurrentGps error:', err);
      Toast.error(err?.message || 'GPS location capture failed');
    } finally {
      setIsLocating(false);
    }
  };

  const handleBack = () => {
    safeGoBack(router, '/(tabs)/account');
  };

  if (!user) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { backgroundColor: colors.card }]}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.backBtn}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            id="addresses-guest-back-btn"
          >
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>My Saved Addresses</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
          <Text style={{ fontSize: 64 }}>📍</Text>
          <Text style={{ fontFamily: FontFamily.bold, fontSize: FontSize.xl, color: colors.text, marginTop: 16 }}>
            Sign In to Manage Addresses
          </Text>
          <Text style={{ fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: colors.textSecondary, textAlign: 'center', marginTop: 8, marginBottom: 24 }}>
            Please sign in to save your personal delivery addresses and manage one-tap checkout.
          </Text>
          <TouchableOpacity onPress={() => router.push('/auth/login')} style={{ backgroundColor: Colors.primary, paddingHorizontal: 24, paddingVertical: 12, borderRadius: BorderRadius.md }}>
            <Text style={{ fontFamily: FontFamily.bold, fontSize: FontSize.md, color: '#fff' }}>Sign In / Register</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={[styles.header, { backgroundColor: colors.card }]}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          id="addresses-back-btn"
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>My Saved Addresses</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Quick Action: Use & Save Current GPS + Pin on Map */}
      <View style={styles.gpsBannerWrap}>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity
            onPress={handleSaveCurrentGps}
            disabled={isLocating}
            style={[styles.gpsActionBtn, { flex: 1, backgroundColor: colors.card, borderColor: Colors.primary + '30' }]}
            activeOpacity={0.7}
            id="addresses-save-gps-btn"
          >
            {isLocating ? (
              <ActivityIndicator size="small" color={Colors.primary} />
            ) : (
              <Ionicons name="locate" size={18} color={Colors.primary} />
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.gpsActionTitle, { color: colors.text }]}>Auto GPS</Text>
              <Text style={styles.gpsActionSub} numberOfLines={1}>Capture coordinates</Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setShowMapPicker(true)}
            style={[styles.gpsActionBtn, { flex: 1, backgroundColor: colors.card, borderColor: '#38BDF850' }]}
            activeOpacity={0.7}
            id="addresses-pin-map-btn"
          >
            <Ionicons name="map-outline" size={18} color="#38BDF8" />
            <View style={{ flex: 1 }}>
              <Text style={[styles.gpsActionTitle, { color: colors.text }]}>Pin on Map</Text>
              <Text style={styles.gpsActionSub} numberOfLines={1}>Select visually</Text>
            </View>
          </TouchableOpacity>
        </View>
      </View>

      {loading ? (
        <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : addresses.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Text style={{ fontSize: 56 }}>🏠</Text>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>No saved addresses yet</Text>
          <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
            You haven't saved any addresses. Add your home, work, or favorite locations for quick access across Food, Grocery, and Taxi.
          </Text>
          <TouchableOpacity
            onPress={() => { setEditAddress(null); setShowModal(true); }}
            style={styles.emptyAddBtn}
            activeOpacity={0.8}
          >
            <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.emptyAddBtnGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Ionicons name="add" size={20} color="#fff" />
              <Text style={styles.emptyAddBtnText}>+ Add New Address</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={addresses}
          keyExtractor={item => item.addressId || item.id}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <AddressCard
              item={item}
              isDeleting={deletingId === (item.addressId || item.id)}
              onEdit={(a) => { setEditAddress(a); setShowModal(true); }}
              onDelete={handleDelete}
              onSetDefault={handleSetDefault}
            />
          )}
          ListFooterComponent={
            <TouchableOpacity
              onPress={() => { setEditAddress(null); setShowModal(true); }}
              style={[styles.addAddressBtn, { backgroundColor: colors.card }]}
              activeOpacity={0.8}
            >
              <LinearGradient colors={[Colors.primary + '15', Colors.primary + '08']} style={styles.addAddressBtnInner}>
                <Ionicons name="add-circle" size={24} color={Colors.primary} />
                <Text style={styles.addAddressBtnText}>Add Another Address</Text>
              </LinearGradient>
            </TouchableOpacity>
          }
        />
      )}

      <AddressModal
        visible={showModal}
        editAddress={editAddress}
        onClose={() => { setShowModal(false); setEditAddress(null); }}
        onSave={handleSave}
        isSaving={isSaving}
      />

      <LocationMapPickerModal
        visible={showMapPicker}
        title="Pinpoint Address Location"
        mode="address"
        onClose={() => setShowMapPicker(false)}
        onSelectLocation={(loc) => {
          setShowMapPicker(false);
          const streetValue = loc?.street || loc?.streetAddress || loc?.formattedAddress || '';
          setEditAddress({
            street: streetValue,
            streetAddress: streetValue,
            address: loc?.formattedAddress || streetValue,
            formattedAddress: loc?.formattedAddress || streetValue,
            area: loc?.area || 'Rabkavi Banhatti',
            city: loc?.city || 'Rabkavi Banhatti',
            pincode: loc?.pincode || loc?.postalCode || '587311',
            landmark: loc?.landmark || loc?.placeName || '',
            latitude: loc?.latitude ?? null,
            longitude: loc?.longitude ?? null,
            type: 'other',
            source: loc?.source || 'MAP_PIN',
            label: 'Pinned Location',
          });
          setShowModal(true);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: Spacing.base, paddingVertical: Spacing.md, ...Shadow.sm,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { flex: 1, textAlign: 'center', fontFamily: FontFamily.semiBold, fontSize: FontSize.lg },
  gpsBannerWrap: { paddingHorizontal: Spacing.base, paddingTop: Spacing.sm },
  gpsActionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: Spacing.base, borderRadius: BorderRadius.lg, borderWidth: 1.5, ...Shadow.sm,
  },
  gpsActionTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base },
  gpsActionSub: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.textSecondary, marginTop: 2 },
  list: { padding: Spacing.base, gap: Spacing.md },
  addressCard: {
    borderRadius: BorderRadius.lg, ...Shadow.md, overflow: 'hidden', position: 'relative',
  },
  addressCardDefault: { borderWidth: 1.5, borderColor: Colors.primary },
  defaultBadge: {
    position: 'absolute', top: 12, right: 12,
    backgroundColor: Colors.primary, paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  defaultBadgeText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.xs, color: '#fff' },
  sourceBadge: {
    backgroundColor: '#10B98120', paddingHorizontal: 6, paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  sourceBadgeText: { fontFamily: FontFamily.medium, fontSize: 10, color: '#10B981' },
  addressCardTop: { flexDirection: 'row', gap: 12, padding: Spacing.base },
  addressTypeIcon: {
    width: 44, height: 44, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center',
  },
  addressLabel: { fontFamily: FontFamily.bold, fontSize: FontSize.base, marginBottom: 4 },
  addressText: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, lineHeight: 20 },
  addressLandmark: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, marginTop: 4 },
  addressCardActions: {
    flexDirection: 'row', borderTopWidth: 1, paddingHorizontal: Spacing.sm,
  },
  actionBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 5, paddingVertical: Spacing.sm,
  },
  setDefaultText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary },
  actionBtnText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs },
  addAddressBtn: { borderRadius: BorderRadius.lg, overflow: 'hidden', ...Shadow.sm, marginTop: Spacing.sm },
  addAddressBtnInner: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 10, padding: Spacing.lg,
    borderWidth: 1.5, borderColor: Colors.primary, borderStyle: 'dashed', borderRadius: BorderRadius.lg,
  },
  addAddressBtnText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.base, color: Colors.primary },
  emptyContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: Spacing.xl },
  emptyTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.xl, marginTop: Spacing.base },
  emptySub: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, textAlign: 'center', marginTop: Spacing.xs, marginBottom: Spacing.xl, lineHeight: 20 },
  emptyAddBtn: { borderRadius: BorderRadius.md, overflow: 'hidden', ...Shadow.sm },
  emptyAddBtnGradient: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 24, paddingVertical: 14 },
  emptyAddBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: Spacing.xl, paddingTop: Spacing.md },
  modalHandle: { width: 40, height: 4, borderRadius: 2, backgroundColor: Colors.border, alignSelf: 'center', marginBottom: Spacing.lg },
  modalTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.xl, marginBottom: Spacing.lg },
  typeRow: { flexDirection: 'row', gap: 10, marginBottom: Spacing.md },
  typeBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    paddingVertical: 10, borderRadius: BorderRadius.md, borderWidth: 1.5, borderColor: Colors.border,
  },
  typeBtnActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  typeBtnText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: Colors.textSecondary },
  typeBtnTextActive: { color: '#fff' },
  fieldGroup: { marginBottom: Spacing.md },
  fieldRow: { flexDirection: 'row', gap: 12 },
  fieldLabel: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, marginBottom: 6 },
  fieldInput: {
    borderWidth: 1.5, borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md, paddingVertical: 12,
    fontFamily: FontFamily.regular, fontSize: FontSize.base,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
  },
  modalActions: { flexDirection: 'row', gap: 12, marginTop: Spacing.sm },
  cancelBtn: {
    flex: 1, borderWidth: 1.5, borderRadius: BorderRadius.md,
    paddingVertical: Spacing.md, alignItems: 'center',
  },
  saveBtn: { flex: 2, borderRadius: BorderRadius.md, overflow: 'hidden' },
  saveBtnGradient: { paddingVertical: Spacing.md, alignItems: 'center' },
});
