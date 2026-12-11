// FoodDelivery Design System - Shared Theme
let Platform = { OS: 'web' };
try {
  const RN = require('react-native');
  if (RN && RN.Platform) Platform = RN.Platform;
} catch (e) {}

const isWeb = Platform.OS === 'web';

const Colors = {
  primary: '#FF6B35',
  primaryDark: '#E64A19',
  secondary: '#FFFFFF',
  accent: '#2D2D2D',
  success: '#4CAF50',
  error: '#F44336',
  warning: '#FFC107',
  background: '#F8F8F8',
  card: '#FFFFFF',
  text: '#2D2D2D',
  textSecondary: '#757575',
  textLight: '#BDBDBD',
  border: '#E0E0E0',
  shadow: 'rgba(0,0,0,0.12)',
  overlay: 'rgba(0,0,0,0.5)',
  orangeGradientStart: '#FF6B35',
  orangeGradientEnd: '#E64A19',
  whatsapp: '#25D366',
  call: '#FF4081',

  // Dark mode
  darkBackground: '#121212',
  darkCard: '#1E1E1E',
  darkText: '#FFFFFF',
  darkTextSecondary: '#AAAAAA',
  darkBorder: '#333333',
};

const FontFamily = {
  thin: isWeb ? 'system-ui, sans-serif' : 'Poppins_100Thin',
  extraLight: isWeb ? 'system-ui, sans-serif' : 'Poppins_200ExtraLight',
  light: isWeb ? 'system-ui, sans-serif' : 'Poppins_300Light',
  regular: isWeb ? 'system-ui, sans-serif' : 'Poppins_400Regular',
  medium: isWeb ? 'system-ui, sans-serif' : 'Poppins_500Medium',
  semiBold: isWeb ? 'system-ui, sans-serif' : 'Poppins_600SemiBold',
  bold: isWeb ? 'system-ui, sans-serif' : 'Poppins_700Bold',
  extraBold: isWeb ? 'system-ui, sans-serif' : 'Poppins_800ExtraBold',
  black: isWeb ? 'system-ui, sans-serif' : 'Poppins_900Black',
};

const FontSize = {
  xs: 10,
  sm: 12,
  md: 14,
  base: 16,
  lg: 18,
  xl: 20,
  '2xl': 24,
  '3xl': 28,
  '4xl': 32,
  '5xl': 36,
};

const Typography = {
  fontFamily: FontFamily,
  sizes: FontSize,
};

const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  '2xl': 32,
  '3xl': 40,
  '4xl': 48,
  '5xl': 64,
};

const BorderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  full: 9999,
};

const Shadow = {
  xs: isWeb
    ? { boxShadow: '0 1px 2px rgba(0, 0, 0, 0.05)' }
    : {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.05,
        shadowRadius: 2,
        elevation: 1,
      },
  sm: isWeb
    ? { boxShadow: '0 2px 4px rgba(0, 0, 0, 0.08)' }
    : {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
        elevation: 3,
      },
  md: isWeb
    ? { boxShadow: '0 4px 8px rgba(0, 0, 0, 0.10)' }
    : {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.10,
        shadowRadius: 8,
        elevation: 5,
      },
  lg: isWeb
    ? { boxShadow: '0 6px 12px rgba(0, 0, 0, 0.12)' }
    : {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.12,
        shadowRadius: 12,
        elevation: 8,
      },
  xl: isWeb
    ? { boxShadow: '0 8px 16px rgba(0, 0, 0, 0.15)' }
    : {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.15,
        shadowRadius: 16,
        elevation: 12,
      },
};

const Gradients = {
  primary: ['#FF6B35', '#E64A19'],
  primaryLight: ['#FF8C69', '#FF6B35'],
  dark: ['#2D2D2D', '#1A1A1A'],
  success: ['#66BB6A', '#4CAF50'],
  error: ['#EF5350', '#F44336'],
  warning: ['#FFC107', '#FF8F00'],
  banner: ['#FF6B35', '#E64A19', '#BF360C'],
  offer: ['#FF6B35', '#FF8C69'],
  offerAlt: ['#9C27B0', '#6A1B9A'],
  offerAlt2: ['#2196F3', '#0D47A1'],
  offerAlt3: ['#4CAF50', '#1B5E20'],
};

const themeObj = {
  Colors,
  FontFamily,
  FontSize,
  Typography,
  Spacing,
  BorderRadius,
  Shadow,
  Gradients,
};

if (typeof exports !== 'undefined') {
  try {
    Object.defineProperty(exports, '__esModule', { value: true });
  } catch (e) {}
  exports.Colors = Colors;
  exports.FontFamily = FontFamily;
  exports.FontSize = FontSize;
  exports.Typography = Typography;
  exports.Spacing = Spacing;
  exports.BorderRadius = BorderRadius;
  exports.Shadow = Shadow;
  exports.Gradients = Gradients;
  exports.default = themeObj;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Object.assign(themeObj, exports);
  }
}
