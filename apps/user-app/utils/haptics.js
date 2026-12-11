import { Platform } from 'react-native';

let Haptics = null;

// Only load on native — web doesn't support haptics
if (Platform.OS !== 'web') {
  Haptics = require('expo-haptics');
}

export const impactLight = () => {
  Haptics?.impactAsync?.(Haptics?.ImpactFeedbackStyle?.Light);
};

export const impactMedium = () => {
  Haptics?.impactAsync?.(Haptics?.ImpactFeedbackStyle?.Medium);
};

export const impactHeavy = () => {
  Haptics?.impactAsync?.(Haptics?.ImpactFeedbackStyle?.Heavy);
};

export const notificationSuccess = () => {
  Haptics?.notificationAsync?.(Haptics?.NotificationFeedbackType?.Success);
};

export const notificationError = () => {
  Haptics?.notificationAsync?.(Haptics?.NotificationFeedbackType?.Error);
};

export const notificationWarning = () => {
  Haptics?.notificationAsync?.(Haptics?.NotificationFeedbackType?.Warning);
};

// Default export mirrors expo-haptics API shape for easy drop-in
export default {
  impactAsync: (style) => Haptics?.impactAsync?.(style),
  notificationAsync: (type) => Haptics?.notificationAsync?.(type),
  selectionAsync: () => Haptics?.selectionAsync?.(),
  ImpactFeedbackStyle: Haptics?.ImpactFeedbackStyle ?? { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: Haptics?.NotificationFeedbackType ?? { Success: 'success', Warning: 'warning', Error: 'error' },
};
