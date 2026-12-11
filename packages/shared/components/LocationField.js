import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../theme';
import LocationMapPickerModal from './LocationMapPickerModal';
import { isValidCoordinate } from '../services/firestoreSanitizer';

// Safe font family resolver
const safeFont = (weight = 'regular') => {
  if (FontFamily && typeof FontFamily === 'object' && FontFamily[weight]) {
    return FontFamily[weight];
  }
  return 'System';
};

export default function LocationField({
  label = 'Full Address & Location *',
  value = '',
  latitude = null,
  longitude = null,
  onLocationSelected,
  onChangeText,
  placeholder = 'Enter full street address & location',
  mode = 'address', // 'pickup' | 'drop' | 'address'
  required = false,
  disabled = false,
  showCoordinatesBadge = true,
  modalTitle = 'Select Location on Map',
  style = {},
  inputStyle = {},
  testID = 'location-field',
}) {
  const [isMapModalOpen, setIsMapModalOpen] = useState(false);

  const hasValidCoords = isValidCoordinate(latitude, longitude);

  const handleSelectFromMap = (loc) => {
    if (loc) {
      if (typeof onChangeText === 'function') {
        onChangeText(loc.formattedAddress || loc.address || value);
      }
      if (typeof onLocationSelected === 'function') {
        onLocationSelected(loc);
      }
    }
  };

  return (
    <View style={[styles.container, style]}>
      {/* Label and Map Trigger Row */}
      <View style={styles.labelRow}>
        <Text style={styles.label}>
          {label} {required && !label.includes('*') ? '*' : ''}
        </Text>
        <TouchableOpacity
          onPress={() => setIsMapModalOpen(true)}
          disabled={disabled}
          style={styles.mapPinTrigger}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Select location on interactive map"
          id={`${testID}-select-map-btn`}
        >
          <Ionicons name="map-outline" size={13} color={Colors?.primary || '#FF6B35'} />
          <Text style={styles.mapPinTriggerText}>📍 Select on Map</Text>
        </TouchableOpacity>
      </View>

      {/* Address Input Row */}
      <View style={styles.inputWrap}>
        <TextInput
          style={[styles.input, inputStyle]}
          placeholder={placeholder}
          placeholderTextColor="rgba(255, 255, 255, 0.4)"
          value={value}
          onChangeText={onChangeText}
          editable={!disabled}
          id={`${testID}-address-input`}
        />
      </View>

      {/* Verified Coordinates Badge */}
      {showCoordinatesBadge && (
        <View style={styles.badgeContainer}>
          {hasValidCoords ? (
            <View style={styles.verifiedBadge}>
              <Ionicons name="checkmark-circle" size={13} color="#10B981" />
              <Text style={styles.verifiedBadgeText}>
                ✓ Map Pin Selected ({Number(latitude).toFixed(5)}, {Number(longitude).toFixed(5)})
              </Text>
              <TouchableOpacity
                onPress={() => setIsMapModalOpen(true)}
                disabled={disabled}
                style={styles.changeLink}
                accessibilityRole="button"
                accessibilityLabel="Change selected location"
              >
                <Text style={styles.changeLinkText}>Change</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              onPress={() => setIsMapModalOpen(true)}
              disabled={disabled}
              style={styles.unverifiedRow}
              activeOpacity={0.7}
            >
              <Ionicons name="alert-circle-outline" size={12} color="#F59E0B" />
              <Text style={styles.unverifiedText}>
                Map coordinates not yet pinned. Tap "📍 Select on Map" to set exact GPS pin.
              </Text>
            </TouchableOpacity>
          )}
        </View>
      )}

      {/* Interactive Map Picker Modal */}
      <LocationMapPickerModal
        visible={isMapModalOpen}
        onClose={() => setIsMapModalOpen(false)}
        onSelectLocation={handleSelectFromMap}
        title={modalTitle}
        mode={mode}
        initialCoords={hasValidCoords ? { latitude: Number(latitude), longitude: Number(longitude) } : null}
        initialAddress={value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  label: {
    color: '#fff',
    fontSize: 12,
    fontFamily: safeFont('medium'),
    fontWeight: '500',
  },
  mapPinTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 107, 53, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 107, 53, 0.3)',
  },
  mapPinTriggerText: {
    color: Colors?.primary || '#FF6B35',
    fontSize: 11,
    fontFamily: safeFont('bold'),
    fontWeight: '700',
  },
  inputWrap: {
    position: 'relative',
  },
  input: {
    backgroundColor: '#1E1E38',
    borderRadius: BorderRadius?.md || 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#fff',
    fontSize: 13,
    fontFamily: safeFont('regular'),
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
  },
  badgeContainer: {
    marginTop: 4,
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  verifiedBadgeText: {
    color: '#10B981',
    fontSize: 10,
    fontFamily: safeFont('medium'),
    flex: 1,
  },
  changeLink: {
    paddingHorizontal: 4,
    paddingVertical: 2,
  },
  changeLinkText: {
    color: '#10B981',
    fontSize: 10,
    fontFamily: safeFont('bold'),
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  unverifiedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  unverifiedText: {
    color: 'rgba(245, 158, 11, 0.9)',
    fontSize: 10,
    fontFamily: safeFont('regular'),
    flex: 1,
  },
});
