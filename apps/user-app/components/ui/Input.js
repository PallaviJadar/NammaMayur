import React, { useState, useRef } from 'react';
import {
  View,
  TextInput,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, BorderRadius, Spacing } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';

export default function Input({
  label,
  placeholder,
  value,
  onChangeText,
  error,
  helper,
  type = 'text',
  icon,
  iconRight,
  onIconRightPress,
  secureTextEntry,
  multiline,
  numberOfLines,
  keyboardType,
  autoCapitalize = 'none',
  style,
  inputStyle,
  prefix,
  disabled = false,
  required = false,
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const borderAnim = useRef(new Animated.Value(0)).current;
  const labelAnim = useRef(new Animated.Value(0)).current;

  const handleFocus = () => {
    setFocused(true);
    Animated.parallel([
      Animated.spring(borderAnim, { toValue: 1, useNativeDriver: false, speed: 20 }),
      Animated.spring(labelAnim, { toValue: 1, useNativeDriver: false, speed: 20 }),
    ]).start();
  };

  const handleBlur = () => {
    setFocused(false);
    Animated.parallel([
      Animated.spring(borderAnim, { toValue: 0, useNativeDriver: false, speed: 20 }),
      Animated.spring(labelAnim, { toValue: 0, useNativeDriver: false, speed: 20 }),
    ]).start();
  };

  const borderColor = borderAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [error ? Colors.error : colors.border, error ? Colors.error : Colors.primary],
  });

  const isPassword = type === 'password' || secureTextEntry;

  return (
    <View style={[styles.container, style]}>
      {label && (
        <Text style={[styles.label, { color: error ? Colors.error : focused ? Colors.primary : colors.textSecondary }]}>
          {label}{required && <Text style={{ color: Colors.error }}> *</Text>}
        </Text>
      )}
      <Animated.View style={[
        styles.inputWrapper,
        {
          borderColor,
          backgroundColor: disabled ? colors.border : colors.card,
        },
      ]}>
        {icon && (
          <View style={styles.iconLeft}>
            {typeof icon === 'string'
              ? <Ionicons name={icon} size={20} color={focused ? Colors.primary : colors.textSecondary} />
              : icon}
          </View>
        )}
        {prefix && (
          <Text style={[styles.prefix, { color: colors.text }]}>{prefix}</Text>
        )}
        <TextInput
          style={[
            styles.input,
            { color: colors.text, flex: 1 },
            multiline && { textAlignVertical: 'top', paddingTop: Spacing.sm },
            inputStyle,
          ]}
          placeholder={placeholder}
          placeholderTextColor={colors.textLight}
          value={value}
          onChangeText={onChangeText}
          onFocus={handleFocus}
          onBlur={handleBlur}
          secureTextEntry={isPassword && !showPassword}
          multiline={multiline}
          numberOfLines={numberOfLines}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          editable={!disabled}
        />
        {isPassword && (
          <TouchableOpacity onPress={() => setShowPassword(!showPassword)} style={styles.iconRight}>
            <Ionicons
              name={showPassword ? 'eye-off-outline' : 'eye-outline'}
              size={20}
              color={colors.textSecondary}
            />
          </TouchableOpacity>
        )}
        {iconRight && !isPassword && (
          <TouchableOpacity onPress={onIconRightPress} style={styles.iconRight}>
            {typeof iconRight === 'string'
              ? <Ionicons name={iconRight} size={20} color={colors.textSecondary} />
              : iconRight}
          </TouchableOpacity>
        )}
      </Animated.View>
      {error && (
        <Text style={styles.error}>
          <Ionicons name="alert-circle-outline" size={12} /> {error}
        </Text>
      )}
      {helper && !error && (
        <Text style={[styles.helper, { color: colors.textSecondary }]}>{helper}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginBottom: Spacing.md },
  label: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    marginBottom: Spacing.xs,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 50,
  },
  iconLeft: { marginRight: Spacing.sm },
  iconRight: { marginLeft: Spacing.sm },
  prefix: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.base,
    marginRight: Spacing.xs,
  },
  input: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.base,
    paddingVertical: Spacing.sm,
    ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}),
  },
  error: {
    color: Colors.error,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    marginTop: Spacing.xs,
  },
  helper: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    marginTop: Spacing.xs,
  },
});
