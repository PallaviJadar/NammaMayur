import React, { useEffect, useRef } from 'react';
import { View, Animated, StyleSheet } from 'react-native';
import { Colors, BorderRadius, Shadow } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';

function SkeletonBox({ width, height, borderRadius, style }) {
  const { isDark } = useTheme();
  const shimmerAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(shimmerAnim, { toValue: 1, duration: 1000, useNativeDriver: false }),
        Animated.timing(shimmerAnim, { toValue: 0, duration: 1000, useNativeDriver: false }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, []);

  const interpolatedBackground = shimmerAnim.interpolate({
    inputRange: [0, 1],
    outputRange: isDark
      ? ['#2A2A2A', '#3A3A3A']
      : ['#E0E0E0', '#F5F5F5'],
  });

  return (
    <Animated.View style={[
      {
        width,
        height,
        borderRadius: borderRadius || BorderRadius.sm,
        backgroundColor: interpolatedBackground,
      },
      style,
    ]} />
  );
}

export function RestaurantCardSkeleton() {
  return (
    <View style={[styles.restaurantCard, Shadow.md]}>
      <SkeletonBox width="100%" height={160} borderRadius={BorderRadius.lg} />
      <View style={styles.restaurantInfo}>
        <SkeletonBox width="70%" height={18} style={{ marginBottom: 8 }} />
        <SkeletonBox width="50%" height={14} style={{ marginBottom: 8 }} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <SkeletonBox width={60} height={14} />
          <SkeletonBox width={60} height={14} />
          <SkeletonBox width={60} height={14} />
        </View>
      </View>
    </View>
  );
}

export function MenuItemSkeleton() {
  return (
    <View style={styles.menuItem}>
      <View style={{ flex: 1 }}>
        <SkeletonBox width="80%" height={16} style={{ marginBottom: 8 }} />
        <SkeletonBox width="100%" height={12} style={{ marginBottom: 4 }} />
        <SkeletonBox width="60%" height={12} style={{ marginBottom: 8 }} />
        <SkeletonBox width={80} height={16} />
      </View>
      <SkeletonBox width={80} height={80} borderRadius={BorderRadius.md} style={{ marginLeft: 12 }} />
    </View>
  );
}

export function OrderCardSkeleton() {
  return (
    <View style={[styles.orderCard, Shadow.md]}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 }}>
        <SkeletonBox width={120} height={14} />
        <SkeletonBox width={80} height={22} borderRadius={BorderRadius.full} />
      </View>
      <SkeletonBox width="70%" height={18} style={{ marginBottom: 8 }} />
      <SkeletonBox width="50%" height={14} style={{ marginBottom: 16 }} />
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <SkeletonBox width={100} height={36} borderRadius={BorderRadius.md} />
        <SkeletonBox width={100} height={36} borderRadius={BorderRadius.md} />
      </View>
    </View>
  );
}

export default SkeletonBox;

const styles = StyleSheet.create({
  restaurantCard: {
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    backgroundColor: '#fff',
    marginBottom: 16,
  },
  restaurantInfo: { padding: 12 },
  menuItem: {
    flexDirection: 'row',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F0F0F0',
  },
  orderCard: {
    backgroundColor: '#fff',
    borderRadius: BorderRadius.lg,
    padding: 16,
    marginBottom: 12,
  },
});
