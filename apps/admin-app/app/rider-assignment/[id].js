import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import { Toast } from '../../components/ui/Toast';
import { getAvailableRiders } from '@fooddelivery/shared/services/riderService';
import { assignRiderToOrder } from '@fooddelivery/shared/services/orderService';
import { assignDriverToTaxiRide } from '@fooddelivery/shared/services/taxiService';
import { auth } from '@fooddelivery/shared/firebaseConfig';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

export default function RiderAssignmentScreen() {
  const { orderId, serviceType, vehicleType } = useLocalSearchParams();
  const [riders, setRiders] = useState([]);
  const [selectedRiderId, setSelectedRiderId] = useState(null);
  const [assigning, setAssigning] = useState(false);

  const isRide = serviceType === 'RIDE_BOOKING' || (typeof orderId === 'string' && (orderId.startsWith('#RIDE') || orderId.startsWith('ride_')));

  useEffect(() => {
    getAvailableRiders(0, 0, isRide ? 'TAXI' : 'DELIVERY').then(res => setRiders(res)).catch(() => setRiders([]));
  }, [isRide]);

  const handleAssign = async (rider) => {
    if (!orderId || !rider) return;
    setAssigning(true);
    try {
      const adminUid = auth.currentUser?.uid || 'admin_operations';
      const adminName = auth.currentUser?.displayName || 'Admin Operations';

      if (isRide) {
        await assignDriverToTaxiRide(orderId, rider.id, rider.name, {
          vehicleType: rider.vehicleType || vehicleType || 'AUTO',
          vehicleNumber: rider.vehicleNumber || 'KA-29-M-5055',
          driverPhone: rider.phone || rider.mobile || '+91 98765 00000',
          adminId: adminUid,
          adminName: adminName,
        });
        Toast.success(`Driver ${rider.name} assigned to Taxi Ride! Alert sent to driver.`);
      } else {
        await assignRiderToOrder(orderId, rider.id, rider.name, {
          adminId: adminUid,
          adminName: adminName,
        });
        Toast.success(`Assigned to ${rider.name}!`);
      }
      safeGoBack(router, '/(tabs)/orders');
    } catch (e) {
      console.error(e);
      Toast.error(e?.message || 'Assignment failed');
    } finally {
      setAssigning(false);
    }
  };

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: '#1A1A2E' }}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => safeGoBack(router, '/(tabs)/orders')}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            id="admin-rider-assign-back-btn"
          >
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>Assign Rider Staff</Text>
            {orderId && <Text style={styles.headerSubtitle}>Order {orderId}</Text>}
          </View>
        </View>
      </SafeAreaView>

      <View style={styles.infoBar}>
        <Ionicons name="information-circle-outline" size={16} color={Colors.primary} />
        <Text style={styles.infoText}>{riders.length} staff riders online in Firebase</Text>
      </View>

      <FlatList
        data={riders}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => setSelectedRiderId(item.id === selectedRiderId ? null : item.id)}
            style={[styles.riderCard, selectedRiderId === item.id && styles.riderCardSelected]}
          >
            <View style={styles.riderCardTop}>
              <View style={styles.riderAvatar}>
                <Text style={{ fontSize: 28 }}>🧑‍✈️</Text>
              </View>
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={styles.riderName}>{item.name}</Text>
                  <View style={styles.onlineDot} />
                </View>
                <Text style={styles.riderPhone}>{item.phone ? `+91 ${item.phone}` : ''}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                  <Ionicons name="star" size={12} color={Colors.warning} />
                  <Text style={styles.riderRating}>{item.rating || '5.0 ★'} • {item.totalDeliveries || 0} deliveries</Text>
                </View>
              </View>
              {selectedRiderId === item.id && (
                <View style={styles.selectedCheck}>
                  <Ionicons name="checkmark-circle" size={24} color={Colors.primary} />
                </View>
              )}
            </View>
            <View style={styles.riderMeta}>
              <View style={styles.metaItem}>
                <Ionicons name="bicycle-outline" size={13} color="rgba(255,255,255,0.4)" />
                <Text style={styles.metaText}>{item.vehicle || 'Bike'}</Text>
              </View>
              <View style={styles.metaItem}>
                <Ionicons name="map-outline" size={13} color="rgba(255,255,255,0.4)" />
                <Text style={styles.metaText}>{item.area || 'Rabkavi Banhatti'}</Text>
              </View>
            </View>
            {selectedRiderId === item.id && (
              <TouchableOpacity
                onPress={() => handleAssign(item)}
                disabled={assigning}
                style={styles.assignNowBtn}
              >
                <LinearGradient
                  colors={[Colors.success, '#1B5E20']}
                  style={styles.assignNowBtnGradient}
                  start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}
                >
                  <Ionicons name="bicycle" size={16} color="#fff" />
                  <Text style={styles.assignNowText}>{assigning ? 'Assigning...' : `Assign ${item.name}`}</Text>
                </LinearGradient>
              </TouchableOpacity>
            )}
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          <View style={{ alignItems: 'center', paddingTop: 60 }}>
            <Ionicons name="bicycle-outline" size={48} color="rgba(255,255,255,0.4)" />
            <Text style={{ fontFamily: FontFamily.medium, fontSize: FontSize.base, color: 'rgba(255,255,255,0.4)', marginTop: 12 }}>
              No riders online in Firebase
            </Text>
          </View>
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F0F23' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: Spacing.base, paddingVertical: Spacing.md },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
  headerSubtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: Colors.primary },
  infoBar: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: Spacing.base, paddingVertical: 10, backgroundColor: 'rgba(255,107,53,0.1)', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  infoText: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: 'rgba(255,255,255,0.7)' },
  list: { padding: Spacing.base, gap: Spacing.sm },
  riderCard: { backgroundColor: '#1A1A2E', borderRadius: 16, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.08)', overflow: 'hidden' },
  riderCardSelected: { borderColor: Colors.primary, backgroundColor: '#1E2A1E' },
  riderCardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, padding: Spacing.md },
  riderAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: Colors.primary },
  riderName: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
  onlineDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.success },
  riderPhone: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: 'rgba(255,255,255,0.5)', marginTop: 2 },
  riderRating: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.5)' },
  selectedCheck: { marginLeft: 'auto' },
  riderMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingHorizontal: Spacing.md, paddingBottom: Spacing.md, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)', paddingTop: Spacing.sm },
  metaItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.5)' },
  assignNowBtn: { overflow: 'hidden' },
  assignNowBtnGradient: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12 },
  assignNowText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#fff' },
});
