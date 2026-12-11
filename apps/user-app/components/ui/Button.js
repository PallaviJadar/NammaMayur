import React, { useRef } from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  Animated,
  ActivityIndicator,
  View,
  Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Haptics from '../../utils/haptics.js';
import { Colors, FontFamily, FontSize, BorderRadius, Spacing } from '../../constants/theme';

export default function Button({
  title,
  onPress,
  variant = 'primary', // primary | secondary | outline | ghost
  size = 'md', // sm | md | lg
  loading = false,
  disabled = false,
  icon,
  iconRight,
  style,
  textStyle,
  gradient,
}) {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    Animated.spring(scaleAnim, {
      toValue: 0.96,
      useNativeDriver: Platform.OS !== 'web',
      speed: 50,
      bounciness: 10,
    }).start();
  };

  const handlePressOut = () => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      useNativeDriver: Platform.OS !== 'web',
      speed: 30,
      bounciness: 15,
    }).start();
  };

  const handlePress = () => {
    if (disabled || loading) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (onPress) onPress();
  };

  const sizeStyles = {
    sm: { paddingVertical: Spacing.xs, paddingHorizontal: Spacing.md, minHeight: 38 },
    md: { paddingVertical: Spacing.sm + 2, paddingHorizontal: Spacing.lg, minHeight: 48 },
    lg: { paddingVertical: Spacing.md, paddingHorizontal: Spacing.xl, minHeight: 54 },
  };

  const textSizes = { sm: FontSize.sm, md: FontSize.md, lg: FontSize.base };

  const getTextColor = () => {
    switch (variant) {
      case 'secondary': return Colors.primary;
      case 'outline': return Colors.primary;
      case 'ghost': return Colors.primary;
      default: return '#FFFFFF';
    }
  };

  const content = (
    <View style={styles.inner}>
      {loading ? (
        <ActivityIndicator color={getTextColor()} size="small" />
      ) : (
        <>
          {icon && <View style={styles.iconLeft}>{icon}</View>}
          <Text style={[
            styles.text,
            { fontSize: textSizes[size], color: getTextColor() },
            textStyle,
          ]}>
            {title}
          </Text>
          {iconRight && <View style={styles.iconRight}>{iconRight}</View>}
        </>
      )}
    </View>
  );

  const isDisabled = Boolean(disabled || loading);

  if (variant === 'primary' && !disabled) {
    return (
      <Animated.View style={[{ transform: [{ scale: scaleAnim }] }, style]}>
        <TouchableOpacity
          onPress={handlePress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
          activeOpacity={0.85}
          disabled={isDisabled}
          style={styles.touchableWrapper}
        >
          <LinearGradient
            colors={gradient || [Colors.primary, Colors.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={[styles.gradient, sizeStyles[size]]}
          >
            {content}
          </LinearGradient>
        </TouchableOpacity>
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[{ transform: [{ scale: scaleAnim }] }, style]}>
      <TouchableOpacity
        onPress={handlePress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        activeOpacity={0.85}
        disabled={isDisabled}
        style={[
          styles.base,
          sizeStyles[size],
          disabled && styles.disabled,
        ]}
      >
        {content}
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  touchableWrapper: {
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
    width: '100%',
  },
  base: {
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  gradient: {
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.xs,
  },
  text: {
    fontFamily: FontFamily.bold,
    letterSpacing: 0.3,
  },
  iconLeft: { marginRight: 4 },
  iconRight: { marginLeft: 4 },
  disabled: { opacity: 0.5 },
});
