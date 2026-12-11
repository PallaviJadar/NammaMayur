import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, StyleSheet, Modal, TouchableOpacity, TextInput, ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { auth } from '@fooddelivery/shared/firebaseConfig';
import { verifyHandoverOtp, OTP_STATUS } from '@fooddelivery/shared/services/handoverOtpService';
import Haptics from '../../utils/haptics.js';
import { Toast } from './Toast';

const Colors = {
  primary: '#FF6B35',
  primaryDark: '#E64A19',
  success: '#4CAF50',
  error: '#F44336',
  warning: '#FFC107',
  card: '#1A1A2E',
  border: 'rgba(255,255,255,0.1)',
};

const FF = {
  regular: 'Poppins_400Regular',
  medium: 'Poppins_500Medium',
  semiBold: 'Poppins_600SemiBold',
  bold: 'Poppins_700Bold',
  extraBold: 'Poppins_800ExtraBold',
};

export default function RiderOtpModal({
  visible,
  onClose,
  orderId,
  customerName = 'Customer',
  pickupAddress = 'Merchant Store',
  dropAddress = 'Customer Location',
  serviceType = 'delivery',
  riderId = 'rider_001',
  riderName = 'Staff Delivery Partner',
  onVerified,
}) {
  const [digits, setDigits] = useState(['', '', '', '']);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);
  const [verifiedState, setVerifiedState] = useState(null);

  const inputRefs = [
    useRef(null),
    useRef(null),
    useRef(null),
    useRef(null),
  ];

  useEffect(() => {
    if (visible) {
      // Clear inputs completely - Rider NEVER sees customer's OTP
      setDigits(['', '', '', '']);
      setErrorMsg(null);
      setVerifiedState(null);
      setTimeout(() => {
        inputRefs[0]?.current?.focus();
      }, 300);
    }
  }, [visible]);

  const handleDigitChange = (text, index) => {
    const cleanText = text.replace(/[^0-9]/g, '');
    const newDigits = [...digits];

    if (cleanText.length > 1) {
      // Handle paste
      const pasted = cleanText.slice(0, 4).split('');
      pasted.forEach((d, i) => {
        newDigits[i] = d;
      });
      setDigits(newDigits);
      if (pasted.length === 4) {
        inputRefs[3]?.current?.focus();
      }
      return;
    }

    newDigits[index] = cleanText;
    setDigits(newDigits);
    setErrorMsg(null);

    if (cleanText && index < 3) {
      inputRefs[index + 1]?.current?.focus();
    }
  };

  const handleKeyPress = (e, index) => {
    if (e.nativeEvent.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs[index - 1]?.current?.focus();
    }
  };

  const handleVerify = async () => {
    const otpCode = digits.join('');
    if (otpCode.length !== 4) {
      setErrorMsg('Please enter the complete 4-digit code.');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }

    // Authenticated Firebase User check
    const currentUser = auth?.currentUser;
    if (!currentUser && !riderId) {
      setErrorMsg('Your session has expired. Please sign in again.');
      Toast.error('Your session has expired. Please sign in again.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const isTaxi = serviceType === 'RIDE_BOOKING' || serviceType === 'taxi';
      const actorRole = isTaxi ? 'DRIVER' : 'RIDER';

      const result = await verifyHandoverOtp({
        orderId,
        otp: otpCode,
        actorId: currentUser?.uid || riderId,
        actorName: riderName,
        actorRole: actorRole,
        collectionName: isTaxi ? 'taxiRides' : 'orders',
      });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setVerifiedState(result);
      Toast.success(isTaxi ? '✓ Passenger Verified' : '✓ Customer Verified');

      setTimeout(() => {
        if (onVerified) {
          onVerified(result);
        }
        onClose();
      }, 1200);
    } catch (err) {
      console.warn('[Rider OTP Verification notice]:', err?.message || err);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);

      let userFacingError = 'Incorrect verification code. Please ask the customer to confirm the code.';
      if (err?.code === 'OTP_LOCKED') {
        userFacingError = 'Verification temporarily locked after too many attempts.';
      } else if (err?.code === 'AUTH_SESSION_EXPIRED') {
        userFacingError = 'Your session has expired. Please sign in again.';
      } else if (err?.message && !err.message.includes('ReferenceError')) {
        userFacingError = err.message;
      }

      setErrorMsg(userFacingError);
    } finally {
      setLoading(false);
    }
  };

  const isTaxi = serviceType === 'RIDE_BOOKING' || serviceType === 'taxi';

  return (
    <Modal visible={visible} animationType="fade" transparent onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.modalCard}>
          {/* Header */}
          <View style={styles.header}>
            <View style={styles.iconCircle}>
              <Ionicons name="shield-checkmark" size={24} color={Colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.modalTitle}>
                {isTaxi ? '🔐 Verify Passenger OTP' : '🔐 Verify Customer OTP'}
              </Text>
              <Text style={styles.orderIdText}>{orderId}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} disabled={loading}>
              <Ionicons name="close" size={20} color="#aaa" />
            </TouchableOpacity>
          </View>

          {/* Context Details */}
          <View style={styles.detailsBox}>
            <View style={styles.detailRow}>
              <Ionicons name="person-outline" size={14} color="#888" />
              <Text style={styles.detailLabel}>Customer:</Text>
              <Text style={styles.detailValue} numberOfLines={1}>{customerName}</Text>
            </View>
            <View style={styles.detailRow}>
              <Ionicons name="location-outline" size={14} color={Colors.primary} />
              <Text style={styles.detailLabel}>Pickup:</Text>
              <Text style={styles.detailValue} numberOfLines={1}>{pickupAddress}</Text>
            </View>
            <View style={styles.detailRow}>
              <Ionicons name="navigate-outline" size={14} color={Colors.success} />
              <Text style={styles.detailLabel}>Drop:</Text>
              <Text style={styles.detailValue} numberOfLines={1}>{dropAddress}</Text>
            </View>
          </View>

          {/* Instruction */}
          <Text style={styles.instructionText}>
            {isTaxi
              ? 'Ask the passenger for their 4-digit ride verification code.'
              : 'Ask the customer for the 4-digit verification code.'}
          </Text>

          {/* 4 Empty Digit Input Boxes */}
          {verifiedState ? (
            <View style={styles.successBox}>
              <Ionicons name="checkmark-circle" size={40} color={Colors.success} />
              <Text style={styles.successTitle}>
                {isTaxi ? '✓ Passenger Verified' : '✓ Customer Verified'}
              </Text>
              <Text style={styles.successMeta}>
                Verified at: {new Date(verifiedState.verifiedAt || Date.now()).toLocaleTimeString()}
              </Text>
              <Text style={styles.successMeta}>
                Verified by: {verifiedState.verifiedBy || riderName}
              </Text>
            </View>
          ) : (
            <View style={styles.otpGrid}>
              {[0, 1, 2, 3].map((index) => (
                <TextInput
                  key={index}
                  ref={inputRefs[index]}
                  style={[
                    styles.otpBox,
                    digits[index] ? styles.otpBoxFilled : null,
                    errorMsg ? styles.otpBoxError : null,
                  ]}
                  value={digits[index]}
                  onChangeText={(t) => handleDigitChange(t, index)}
                  onKeyPress={(e) => handleKeyPress(e, index)}
                  keyboardType="number-pad"
                  maxLength={index === 0 ? 4 : 1}
                  selectTextOnFocus
                  autoFocus={index === 0}
                  placeholder="—"
                  placeholderTextColor="rgba(255,255,255,0.2)"
                  editable={!loading}
                />
              ))}
            </View>
          )}

          {/* Error Message */}
          {errorMsg && !verifiedState && (
            <View style={styles.errorBox}>
              <Ionicons name="alert-circle" size={16} color={Colors.error} />
              <Text style={styles.errorText}>{errorMsg}</Text>
            </View>
          )}

          {/* Actions */}
          {!verifiedState && (
            <View style={styles.actionRow}>
              <TouchableOpacity onPress={onClose} style={styles.cancelBtn} disabled={loading}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleVerify}
                style={[styles.verifyBtn, digits.join('').length !== 4 && { opacity: 0.6 }]}
                disabled={loading || digits.join('').length !== 4}
              >
                <LinearGradient
                  colors={[Colors.primary, Colors.primaryDark]}
                  style={styles.verifyBtnGradient}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                >
                  {loading ? (
                    <ActivityIndicator size="small" color="#fff" />
                  ) : (
                    <>
                      <Ionicons name="checkmark-done" size={18} color="#fff" />
                      <Text style={styles.verifyBtnText}>Verify OTP</Text>
                    </>
                  )}
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#16162A',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
  },
  iconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,107,53,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    fontFamily: FF.bold,
    fontSize: 16,
    color: '#fff',
  },
  orderIdText: {
    fontFamily: FF.regular,
    fontSize: 11,
    color: Colors.primary,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailsBox: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 12,
    padding: 12,
    gap: 6,
    marginBottom: 14,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailLabel: {
    fontFamily: FF.medium,
    fontSize: 11,
    color: '#888',
    width: 65,
  },
  detailValue: {
    flex: 1,
    fontFamily: FF.semiBold,
    fontSize: 12,
    color: '#fff',
  },
  instructionText: {
    fontFamily: FF.medium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
    marginBottom: 18,
  },
  otpGrid: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginBottom: 16,
  },
  otpBox: {
    width: 56,
    height: 64,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.15)',
    textAlign: 'center',
    fontFamily: FF.bold,
    fontSize: 26,
    color: '#fff',
  },
  otpBoxFilled: {
    borderColor: Colors.primary,
    backgroundColor: 'rgba(255,107,53,0.1)',
  },
  otpBoxError: {
    borderColor: Colors.error,
    backgroundColor: 'rgba(244,67,54,0.1)',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(244,67,54,0.15)',
    borderRadius: 10,
    padding: 10,
    marginBottom: 16,
  },
  errorText: {
    flex: 1,
    fontFamily: FF.medium,
    fontSize: 11,
    color: Colors.error,
  },
  successBox: {
    alignItems: 'center',
    backgroundColor: 'rgba(76,175,80,0.15)',
    borderRadius: 14,
    padding: 20,
    gap: 4,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(76,175,80,0.3)',
  },
  successTitle: {
    fontFamily: FF.bold,
    fontSize: 18,
    color: Colors.success,
    marginTop: 6,
  },
  successMeta: {
    fontFamily: FF.regular,
    fontSize: 12,
    color: '#ddd',
  },
  actionRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 6,
  },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontFamily: FF.semiBold,
    fontSize: 14,
    color: '#aaa',
  },
  verifyBtn: {
    flex: 2,
    borderRadius: 12,
    overflow: 'hidden',
  },
  verifyBtnGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  verifyBtnText: {
    fontFamily: FF.bold,
    fontSize: 14,
    color: '#fff',
  },
});
