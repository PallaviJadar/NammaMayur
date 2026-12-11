import React, { useState, useRef, useImperativeHandle, forwardRef, useEffect } from 'react';
import { View, Text, StyleSheet, Animated, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
const isWeb = Platform.OS === 'web';
const Colors = { primary: '#FF6B35', success: '#4CAF50', error: '#F44336', warning: '#FFC107', text: '#fff' };
const FontFamily = { medium: isWeb ? 'system-ui, sans-serif' : 'Poppins_500Medium' };
const FontSize = { sm: 12 };
const BorderRadius = { md: 8 };

const Shadow = {
  sm: isWeb ? { boxShadow: '0 2px 3px rgba(0,0,0,0.1)' } : { shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 3, elevation: 3 },
  md: isWeb ? { boxShadow: '0 4px 6px rgba(0,0,0,0.15)' } : { shadowColor: '#000', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 6, elevation: 6 },
  lg: isWeb ? { boxShadow: '0 8px 10px rgba(0,0,0,0.2)' } : { shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.2, shadowRadius: 10, elevation: 10 },
  xl: isWeb ? { boxShadow: '0 12px 16px rgba(0,0,0,0.25)' } : { shadowColor: '#000', shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.25, shadowRadius: 16, elevation: 16 },
};

// Singleton ref accessible from anywhere
const toastRef = { current: null };

// Internal Toast component
const ToastContainer = forwardRef((_, ref) => {
  const [state, setState] = useState({ visible: false, message: '', type: 'info' });
  const translateY = useRef(new Animated.Value(-100)).current;
  const opacity = useRef(new Animated.Value(0)).current;
  const timerRef = useRef(null);

  useImperativeHandle(ref, () => ({
    show(message, type = 'info', duration = 3000) {
      if (timerRef.current) clearTimeout(timerRef.current);
      setState({ visible: true, message, type });
      translateY.setValue(-100);
      opacity.setValue(0);
      Animated.parallel([
        Animated.spring(translateY, { toValue: 0, useNativeDriver: Platform.OS !== 'web', speed: 15, bounciness: 12 }),
        Animated.timing(opacity, { toValue: 1, duration: 250, useNativeDriver: Platform.OS !== 'web' }),
      ]).start();
      timerRef.current = setTimeout(() => {
        Animated.parallel([
          Animated.timing(translateY, { toValue: -100, duration: 280, useNativeDriver: Platform.OS !== 'web' }),
          Animated.timing(opacity, { toValue: 0, duration: 280, useNativeDriver: Platform.OS !== 'web' }),
        ]).start(() => setState(s => ({ ...s, visible: false })));
      }, duration);
    },
  }));

  if (!state.visible) return null;

  const CONFIG = {
    success: { color: Colors.success, icon: 'checkmark-circle' },
    error:   { color: Colors.error,   icon: 'alert-circle' },
    warning: { color: Colors.warning, icon: 'warning' },
    info:    { color: Colors.primary, icon: 'information-circle' },
  };
  const { color, icon } = CONFIG[state.type] || CONFIG.info;

  return (
    <Animated.View style={[styles.toast, { transform: [{ translateY }], opacity }]}>
      <View style={[styles.indicator, { backgroundColor: color }]} />
      <Ionicons name={icon} size={20} color={color} />
      <Text style={styles.message} numberOfLines={2}>{state.message}</Text>
    </Animated.View>
  );
});

// Provider wraps the app — renders the singleton
export function ToastProvider({ children }) {
  const ref = useRef(null);
  useEffect(() => { toastRef.current = ref.current; }, []);
  return (
    <>
      {children}
      <ToastContainer ref={ref} />
    </>
  );
}

// Static API
export const Toast = {
  show:    (msg, type, dur) => toastRef.current?.show(msg, type, dur),
  success: (msg) => toastRef.current?.show(msg, 'success'),
  error:   (msg) => toastRef.current?.show(msg, 'error'),
  warning: (msg) => toastRef.current?.show(msg, 'warning'),
  info:    (msg) => toastRef.current?.show(msg, 'info'),
};

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    top: 54,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: BorderRadius.md,
    padding: 14,
    gap: 10,
    zIndex: 99999,
    ...Shadow.xl,
  },
  indicator: {
    position: 'absolute',
    left: 0,
    top: 8,
    bottom: 8,
    width: 4,
    borderTopLeftRadius: BorderRadius.md,
    borderBottomLeftRadius: BorderRadius.md,
  },
  message: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    color: Colors.text,
    flex: 1,
    marginLeft: 4,
  },
});
