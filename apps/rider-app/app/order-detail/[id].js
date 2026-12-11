import React, { useEffect } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { View, ActivityIndicator } from 'react-native';

export default function OrderDetailForwarder() {
  const { id, orderId } = useLocalSearchParams();
  const effectiveId = id || orderId;

  useEffect(() => {
    if (effectiveId) {
      router.replace({
        pathname: '/active-delivery',
        params: { orderId: effectiveId },
      });
    } else {
      router.replace('/(tabs)');
    }
  }, [effectiveId]);

  return (
    <View style={{ flex: 1, backgroundColor: '#0B0F19', justifyContent: 'center', alignItems: 'center' }}>
      <ActivityIndicator size="large" color="#FF6B35" />
    </View>
  );
}
