import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const Colors = { primary: '#FF6B35' };
const FF = { medium: 'Poppins_500Medium', semiBold: 'Poppins_600SemiBold' };

const TABS = [
  { name: 'index', label: 'Home', icon: 'home-outline', iconActive: 'home' },
  { name: 'earnings', label: 'Earnings', icon: 'wallet-outline', iconActive: 'wallet' },
  { name: 'history', label: 'History', icon: 'time-outline', iconActive: 'time' },
  { name: 'profile', label: 'Profile', icon: 'person-outline', iconActive: 'person' },
];

function RiderTabBar({ state, navigation }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.tabBar, { paddingBottom: insets.bottom || 8 }]}>
      {state.routes.map((route, index) => {
        const tab = TABS[index];
        const focused = state.index === index;
        return (
          <TouchableOpacity key={route.key} onPress={() => navigation.navigate(route.name)} style={styles.tabItem}>
            <Ionicons name={focused ? tab.iconActive : tab.icon} size={22} color={focused ? Colors.primary : '#888'} />
            <Text style={[styles.tabLabel, { color: focused ? Colors.primary : '#888', fontFamily: focused ? FF.semiBold : FF.medium }]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function RiderTabsLayout() {
  return (
    <Tabs tabBar={(props) => <RiderTabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="earnings" />
      <Tabs.Screen name="history" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    flexDirection: 'row', backgroundColor: '#1A1A2E',
    paddingTop: 8, borderTopWidth: 1, borderTopColor: '#2A2A4E',
  },
  tabItem: { flex: 1, alignItems: 'center', paddingVertical: 4, gap: 2 },
  tabLabel: { fontSize: 10 },
});
