import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, Image, FlatList, ActivityIndicator, TouchableOpacity, Dimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import Haptics from '../utils/haptics.js';

// Import shared services
import { getClassifieds } from '@fooddelivery/shared/services/classifiedService';
import { getClassifiedCategories } from '@fooddelivery/shared/services/categoryService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

const { width } = Dimensions.get('window');

export default function ClassifiedListScreen() {
  const { colors } = useTheme();
  const { category } = useLocalSearchParams();
  
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [listings, setListings] = useState([]);

  const loadListings = useCallback(async () => {
    try {
      const cats = await getClassifiedCategories();
      const currentCat = cats.find(c => c.name.toLowerCase() === category.toLowerCase());
      
      if (currentCat) {
        const data = await getClassifieds(currentCat.id);
        setListings(data);
      }
    } catch (error) {
      console.error('Error fetching classifieds:', error);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [category]);

  useEffect(() => {
    loadListings();
  }, [loadListings]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadListings();
  }, [loadListings]);

  const renderAdCard = ({ item }) => (
    <TouchableOpacity
      activeOpacity={0.95}
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.push(`/classified/${item.id}`);
      }}
      style={[styles.adCard, { backgroundColor: colors.card }, Shadow.md]}
    >
      {item.images && item.images.length > 0 && (
        <Image source={{ uri: item.images[0] }} style={styles.adImage} resizeMode="cover" />
      )}
      <View style={styles.adDetails}>
        <View style={styles.adPriceRow}>
          <Text style={styles.adPrice}>₹{item.price.toLocaleString('en-IN')}</Text>
          <View style={styles.verifiedBadge}>
            <Ionicons name="shield-checkmark" size={12} color="#fff" />
            <Text style={styles.verifiedText}>Verified</Text>
          </View>
        </View>
        <Text style={[styles.adTitle, { color: colors.text }]} numberOfLines={1}>{item.title}</Text>
        <Text style={[styles.adDesc, { color: colors.textSecondary }]} numberOfLines={2}>{item.description}</Text>
        
        <View style={styles.cardActions}>
          <TouchableOpacity 
            onPress={(e) => {
              e.stopPropagation();
              Haptics.selectionAsync();
            }} 
            style={[styles.contactBtn, { backgroundColor: '#25D366' }]}
          >
            <Ionicons name="logo-whatsapp" size={14} color="#fff" />
            <Text style={styles.contactBtnText}>WhatsApp</Text>
          </TouchableOpacity>
          <TouchableOpacity 
            onPress={(e) => {
              e.stopPropagation();
              Haptics.selectionAsync();
            }} 
            style={[styles.contactBtn, { backgroundColor: Colors.success }]}
          >
            <Ionicons name="call" size={14} color="#fff" />
            <Text style={styles.contactBtnText}>Call</Text>
          </TouchableOpacity>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <SafeAreaView edges={['top']} style={{ backgroundColor: Colors.primary }}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => safeGoBack(router, '/classifieds')}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            id="classified-list-back-btn"
          >
            <Ionicons name="arrow-back" size={24} color="#fff" />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={styles.headerTitle}>{category}</Text>
            <Text style={styles.headerSubtitle}>Verified Listings Nearby</Text>
          </View>
        </View>
      </SafeAreaView>

      {/* Main List */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading listings...</Text>
        </View>
      ) : (
        <FlatList
          data={listings}
          keyExtractor={(item) => item.id}
          renderItem={renderAdCard}
          contentContainerStyle={styles.listContent}
          onRefresh={onRefresh}
          refreshing={refreshing}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="car-outline" size={80} color={colors.textSecondary} style={{ marginBottom: Spacing.sm }} />
              <Text style={[styles.emptyText, { color: colors.text }]}>No listings in {category}</Text>
              <Text style={[styles.emptySubtext, { color: colors.textSecondary }]}>Check back later for newly added listings.</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    paddingHorizontal: Spacing.base, paddingVertical: Spacing.md,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.xl, color: '#fff' },
  headerSubtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.8)' },

  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { marginTop: Spacing.sm, fontFamily: FontFamily.medium },

  listContent: { padding: Spacing.base, gap: Spacing.md },
  adCard: { borderRadius: BorderRadius.lg, overflow: 'hidden' },
  adImage: { width: '100%', height: 160 },
  adDetails: { padding: Spacing.base, gap: Spacing.xs },
  adPriceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  adPrice: { color: Colors.success, fontFamily: FontFamily.bold, fontSize: FontSize.lg },
  verifiedBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 3,
    backgroundColor: Colors.primary, paddingHorizontal: 8, paddingVertical: 3,
    borderRadius: BorderRadius.full
  },
  verifiedText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 9 },
  adTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base },
  adDesc: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, lineHeight: 18 },
  
  cardActions: { flexDirection: 'row', gap: Spacing.sm, marginTop: Spacing.sm },
  contactBtn: {
    flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    gap: 4, paddingVertical: Spacing.sm, borderRadius: BorderRadius.md
  },
  contactBtnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.sm },

  emptyContainer: { flex: 1, alignItems: 'center', paddingVertical: Spacing.xl * 3, gap: 4 },
  emptyText: { fontFamily: FontFamily.bold, fontSize: FontSize.lg },
  emptySubtext: { fontFamily: FontFamily.regular, fontSize: FontSize.sm },
});
