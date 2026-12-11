import React from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { useCart } from '../../context/CartContext';
import { useTheme } from '../../context/ThemeContext';
import Haptics from '../../utils/haptics';

export default function MerchantConflictModal() {
  const { conflictState, confirmClearAndAdd, cancelConflict } = useCart();
  const { colors, isDark } = useTheme();

  if (!conflictState || !conflictState.isOpen) return null;

  const currentStore = conflictState.currentRestaurantName || 'your current store';
  const newStore = conflictState.newRestaurantName || 'this new store';

  const handleKeep = () => {
    Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Light);
    cancelConflict();
  };

  const handleClearAndAdd = () => {
    Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
    confirmClearAndAdd();
  };

  return (
    <Modal
      visible={true}
      transparent
      animationType="fade"
      onRequestClose={handleKeep}
    >
      <View style={styles.overlay}>
        <View style={[styles.modalCard, { backgroundColor: colors.card }, Shadow.lg]}>
          <View style={styles.iconCircle}>
            <Ionicons name="cart-outline" size={32} color="#F59E0B" />
          </View>

          <Text style={[styles.modalTitle, { color: colors.text }]}>
            Replace Cart Items?
          </Text>

          <Text style={[styles.modalMessage, { color: colors.textSecondary }]}>
            Your cart contains items from <Text style={{ fontFamily: FontFamily.bold, color: colors.text }}>{currentStore}</Text>.
          </Text>

          <Text style={[styles.modalSubMessage, { color: colors.textSecondary }]}>
            Would you like to clear your current cart and add items from <Text style={{ fontFamily: FontFamily.bold, color: Colors.primary }}>{newStore}</Text>?
          </Text>

          <View style={styles.buttonCol}>
            <TouchableOpacity
              onPress={handleClearAndAdd}
              style={[styles.confirmBtn, { backgroundColor: Colors.primary }]}
              activeOpacity={0.85}
              id="clear-and-add-new-items-btn"
            >
              <Text style={styles.confirmBtnText}>Clear & Add New Items</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={handleKeep}
              style={[styles.cancelBtn, { borderColor: colors.border, backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#F3F4F6' }]}
              activeOpacity={0.7}
              id="keep-current-cart-btn"
            >
              <Text style={[styles.cancelBtnText, { color: colors.text }]}>Keep Current Cart</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: Spacing.lg,
  },
  modalCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: BorderRadius.xl,
    padding: Spacing.xl,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.25)',
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  modalMessage: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 6,
  },
  modalSubMessage: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: Spacing.lg,
  },
  buttonCol: {
    width: '100%',
    gap: Spacing.sm,
  },
  confirmBtn: {
    width: '100%',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#FFFFFF',
  },
  cancelBtn: {
    width: '100%',
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  cancelBtnText: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.sm,
  },
});
