import React, { createContext, useContext, useState, useEffect } from 'react';
import { useColorScheme } from 'react-native';
import { Colors } from '../constants/theme';

const defaultColors = {
  primary: Colors.primary,
  primaryDark: Colors.primaryDark,
  primaryLight: Colors.primaryLight,
  secondary: Colors.secondary,
  accent: Colors.accent,
  success: Colors.success,
  error: Colors.error,
  warning: Colors.warning,
  background: Colors.background,
  card: Colors.card,
  text: Colors.text,
  textSecondary: Colors.textSecondary,
  textLight: Colors.textLight,
  border: Colors.border,
  shadow: Colors.shadow,
  overlay: Colors.overlay,
  whatsapp: Colors.whatsapp,
  call: Colors.call,
};

const defaultTheme = {
  isDark: false,
  colors: defaultColors,
  toggleTheme: () => {},
};

const ThemeContext = createContext(defaultTheme);

export function ThemeProvider({ children }) {
  const systemScheme = useColorScheme();
  const [isDark, setIsDark] = useState(systemScheme === 'dark');

  useEffect(() => {
    setIsDark(systemScheme === 'dark');
  }, [systemScheme]);

  const theme = {
    isDark,
    colors: {
      primary: Colors.primary,
      primaryDark: Colors.primaryDark,
      primaryLight: Colors.primaryLight,
      secondary: Colors.secondary,
      accent: Colors.accent,
      success: Colors.success,
      error: Colors.error,
      warning: Colors.warning,
      background: isDark ? Colors.darkBackground : Colors.background,
      card: isDark ? Colors.darkCard : Colors.card,
      text: isDark ? Colors.darkText : Colors.text,
      textSecondary: isDark ? Colors.darkTextSecondary : Colors.textSecondary,
      textLight: Colors.textLight,
      border: isDark ? Colors.darkBorder : Colors.border,
      shadow: Colors.shadow,
      overlay: Colors.overlay,
      whatsapp: Colors.whatsapp,
      call: Colors.call,
    },
    toggleTheme: () => setIsDark(prev => !prev),
  };

  return (
    <ThemeContext.Provider value={theme}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context || !context.colors) {
    return defaultTheme;
  }
  return context;
}
