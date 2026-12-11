import { Platform } from 'react-native';
let Haptics = null;
if (Platform.OS !== 'web') { Haptics = require('expo-haptics'); }
export default {
  impactAsync: (style) => Haptics?.impactAsync?.(style),
  notificationAsync: (type) => Haptics?.notificationAsync?.(type),
  ImpactFeedbackStyle: Haptics?.ImpactFeedbackStyle ?? { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: Haptics?.NotificationFeedbackType ?? { Success: 'success', Warning: 'warning', Error: 'error' },
};
