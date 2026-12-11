import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { uploadOptimizedImage, pickImage } from '../services/imageUploadService';
import { getOptimizedImageUrl, IMAGE_PRESETS as OPTIMIZER_PRESETS } from '../utils/imageOptimizer';

const FALLBACK_PRESETS = {
  THUMBNAIL: { maxWidth: 200, maxHeight: 200, quality: 0.7, label: 'Thumbnail (200x200)' },
  PRODUCT: { maxWidth: 600, maxHeight: 600, quality: 0.75, label: 'Product (600x600)' },
  MERCHANT: { maxWidth: 800, maxHeight: 600, quality: 0.75, label: 'Merchant / Restaurant (800x600)' },
  BANNER: { maxWidth: 1200, maxHeight: 500, quality: 0.8, label: 'Banner (1200x500)' },
  POPUP_AD: { maxWidth: 800, maxHeight: 800, quality: 0.8, label: 'Popup Ad (800x800)' },
  PROFILE: { maxWidth: 300, maxHeight: 300, quality: 0.75, label: 'Profile / Avatar (300x300)' },
  DOCUMENT: { maxWidth: 1200, maxHeight: 1200, quality: 0.75, label: 'Document / Proof (1200x1200)' },
};

const IMAGE_PRESETS = (OPTIMIZER_PRESETS && typeof OPTIMIZER_PRESETS === 'object') ? OPTIMIZER_PRESETS : FALLBACK_PRESETS;

export default function ImageUploader({
  value,
  onChangeImage,
  folder = 'products',
  presetKey = 'PRODUCT',
  label = 'Upload Image',
  hint = 'Click to choose image (auto-compressed)',
  style = {},
  disabled = false,
  testID = 'image-uploader',
}) {
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState(null);
  const fileInputRef = useRef(null);

  const preset = (IMAGE_PRESETS && (IMAGE_PRESETS[presetKey] || IMAGE_PRESETS.PRODUCT)) || FALLBACK_PRESETS.PRODUCT;
  const isBanner = presetKey === 'BANNER';
  const previewHeight = isBanner ? 120 : 130;

  const handleFileChange = async (event) => {
    const file = event?.target?.files?.[0];
    if (!file) return;

    // Reset input value so same file can be re-selected if needed
    if (event.target) event.target.value = '';

    setUploading(true);
    setUploadProgress(10);
    setErrorMsg(null);

    try {
      const res = await uploadOptimizedImage({
        fileOrUri: file,
        folder,
        presetKey,
        fileName: file.name ? file.name.split('.')[0] : 'upload',
        onProgress: (pct) => setUploadProgress(pct),
      });

      if (res?.url) {
        onChangeImage?.(res.url);
      }
    } catch (err) {
      console.error('[ImageUploader] Upload error:', err);
      setErrorMsg(err?.message || 'Failed to upload image');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleTriggerPick = async () => {
    if (disabled || uploading) return;
    if (Platform.OS === 'web' && fileInputRef.current) {
      fileInputRef.current.click();
      return;
    }

    // Native Image Picker (Android / iOS)
    try {
      setUploading(true);
      setUploadProgress(15);
      setErrorMsg(null);

      const picked = await pickImage({
        allowsEditing: false,
        quality: preset.quality || 0.8,
      });

      if (!picked) {
        setUploading(false);
        setUploadProgress(0);
        return;
      }

      const res = await uploadOptimizedImage({
        fileOrUri: picked.dataUrl || picked.uri,
        folder,
        presetKey,
        fileName: picked.name ? picked.name.split('.')[0] : 'upload',
        onProgress: (pct) => setUploadProgress(pct),
      });

      if (res?.url) {
        onChangeImage?.(res.url);
      }
    } catch (err) {
      console.error('[ImageUploader Native] Upload error:', err);
      setErrorMsg(err?.message || 'Failed to pick/upload image');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const handleRemove = (e) => {
    e?.stopPropagation?.();
    if (disabled || uploading) return;
    onChangeImage?.('');
    setErrorMsg(null);
  };

  const optimizedPreview = value ? getOptimizedImageUrl(value, { width: 600, quality: 80 }) : null;

  return (
    <View style={[styles.container, style]}>
      {/* Hidden File Input for Web */}
      {Platform.OS === 'web' && (
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/jpg"
          style={{ display: 'none' }}
          onChange={handleFileChange}
          disabled={disabled || uploading}
          id={`${testID}-file-input`}
        />
      )}

      {label ? <Text style={styles.label}>{label}</Text> : null}

      {value ? (
        <View style={[styles.previewContainer, { height: previewHeight }]}>
          <Image
            source={{ uri: optimizedPreview }}
            style={styles.previewImage}
            resizeMode="cover"
          />

          {uploading ? (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator size="small" color="#FF6B35" />
              <Text style={styles.loadingText}>
                {uploadProgress > 0 ? `Uploading... ${uploadProgress}%` : 'Compressing & Uploading...'}
              </Text>
            </View>
          ) : (
            <View style={styles.actionOverlay}>
              <TouchableOpacity
                onPress={handleTriggerPick}
                style={styles.replaceBtn}
                activeOpacity={0.8}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel="Replace image"
              >
                <Ionicons name="camera-reverse-outline" size={13} color="#fff" />
                <Text style={styles.replaceBtnText}>Replace</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleRemove}
                style={styles.removeBtn}
                activeOpacity={0.8}
                disabled={disabled}
                accessibilityRole="button"
                accessibilityLabel="Remove image"
              >
                <Ionicons name="trash-outline" size={13} color="#fff" />
                <Text style={styles.removeBtnText}>Remove</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      ) : (
        <TouchableOpacity
          onPress={handleTriggerPick}
          style={[styles.dropZone, { height: previewHeight }, (disabled || uploading) && styles.disabledDropZone]}
          activeOpacity={0.7}
          disabled={disabled || uploading}
          accessibilityRole="button"
          accessibilityLabel={label || 'Upload Image'}
        >
          {uploading ? (
            <View style={styles.uploadingCenter}>
              <ActivityIndicator size="small" color="#FF6B35" />
              <Text style={styles.loadingText}>
                {uploadProgress > 0 ? `Uploading... ${uploadProgress}%` : 'Optimizing image...'}
              </Text>
            </View>
          ) : (
            <View style={styles.dropZoneContent}>
              <View style={styles.iconCircle}>
                <Ionicons name="cloud-upload-outline" size={20} color="#FF6B35" />
              </View>
              <Text style={styles.hintText}>{hint}</Text>
              <Text style={styles.presetBadgeText}>{preset.label}</Text>
            </View>
          )}
        </TouchableOpacity>
      )}

      {errorMsg ? (
        <View style={styles.errorRow}>
          <Ionicons name="alert-circle" size={12} color="#EF4444" />
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 12,
  },
  label: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 11,
    fontWeight: '600',
    marginBottom: 6,
  },
  dropZone: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 107, 53, 0.35)',
    borderStyle: 'dashed',
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  disabledDropZone: {
    opacity: 0.5,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  dropZoneContent: {
    alignItems: 'center',
    gap: 4,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 107, 53, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  hintText: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontSize: 11,
    fontWeight: '500',
  },
  presetBadgeText: {
    color: '#FF6B35',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  previewContainer: {
    borderRadius: 8,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    backgroundColor: '#0F0F23',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 15, 35, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  loadingText: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
  },
  actionOverlay: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    flexDirection: 'row',
    gap: 6,
  },
  replaceBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  replaceBtnText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '600',
  },
  removeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(220, 38, 38, 0.85)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  removeBtnText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '600',
  },
  uploadingCenter: {
    alignItems: 'center',
    gap: 6,
  },
  errorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  errorText: {
    color: '#EF4444',
    fontSize: 10,
  },
});
