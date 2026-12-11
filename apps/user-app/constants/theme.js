let Platform = { OS: 'web' };
try {
  const RN = require('react-native');
  if (RN && RN.Platform) Platform = RN.Platform;
} catch (e) {}

const isWeb = Platform.OS === 'web';

const Colors = {
  primary: '#15803D',       // Dark NammaMayur Green (primary brand)
  primaryDark: '#166534',   // Deep Forest Green
  primaryLight: '#22C55E',  // Bright / Lime Green from logo
  lime: '#84CC16',          // Fresh Lime accent
  secondary: '#FFFFFF',
  accent: '#1F2937',
  success: '#16A34A',
  error: '#DC2626',
  warning: '#F59E0B',
  background: '#F8FAF8',    // Very light fresh neutral
  card: '#FFFFFF',
  text: '#1F2937',
  textSecondary: '#6B7280',
  textLight: '#9CA3AF',
  border: '#E5E7EB',
  shadow: 'rgba(0,0,0,0.08)',
  overlay: 'rgba(0,0,0,0.5)',
  whatsapp: '#25D366',
  call: '#15803D',

  // Dark mode
  darkBackground: '#121814',
  darkCard: '#1C241E',
  darkText: '#FFFFFF',
  darkTextSecondary: '#9CA3AF',
  darkBorder: '#2E3A31',
  darkPrimary: '#22C55E',
};

const FontFamily = {
  thin: isWeb ? 'system-ui, sans-serif' : 'Poppins_300Light',
  extraLight: isWeb ? 'system-ui, sans-serif' : 'Poppins_300Light',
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
    ? { boxShadow: '0 2px 4px rgba(0, 0, 0, 0.06)' }
    : {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.06,
        shadowRadius: 4,
        elevation: 2,
      },
  md: isWeb
    ? { boxShadow: '0 4px 8px rgba(0, 0, 0, 0.08)' }
    : {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
        elevation: 4,
      },
  lg: isWeb
    ? { boxShadow: '0 6px 12px rgba(0, 0, 0, 0.10)' }
    : {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.10,
        shadowRadius: 12,
        elevation: 7,
      },
  xl: isWeb
    ? { boxShadow: '0 8px 16px rgba(0, 0, 0, 0.12)' }
    : {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 16,
        elevation: 10,
      },
};

const Gradients = {
  primary: ['#15803D', '#166534'],
  primaryLight: ['#22C55E', '#15803D'],
  lime: ['#84CC16', '#16A34A'],
  dark: ['#1F2937', '#111827'],
  success: ['#22C55E', '#15803D'],
  error: ['#EF4444', '#DC2626'],
  warning: ['#FBBF24', '#F59E0B'],
  offer1: ['#15803D', '#166534'],
  offer2: ['#0D9488', '#0F766E'],
  offer3: ['#2563EB', '#1D4ED8'],
  offer4: ['#16A34A', '#15803D'],
};

const themeObj = {
  Colors,
  FontFamily,
  FontSize,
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
  exports.Spacing = Spacing;
  exports.BorderRadius = BorderRadius;
  exports.Shadow = Shadow;
  exports.Gradients = Gradients;
  exports.default = themeObj;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Object.assign(themeObj, exports);
  }
}
