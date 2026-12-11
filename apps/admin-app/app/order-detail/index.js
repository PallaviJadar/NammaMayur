import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { router } from 'expo-router';
import { Colors, FontFamily } from '../../constants/theme';

export default function OrderDetailIndexFallback() {
  useEffect(() => {
    // Redirect safely to Orders tab if accessed without dynamic [id]
    router.replace('/(tabs)/orders');
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.text}>Redirecting to Orders...</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0F19',
    justifyContent: 'center',
    alignItems: 'center',
  },
  text: {
    color: '#9CA3AF',
    fontFamily: FontFamily.medium,
    fontSize: 14,
  },
});
