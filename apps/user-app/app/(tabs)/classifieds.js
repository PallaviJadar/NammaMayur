import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput,
  Dimensions, ScrollView, RefreshControl, ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Haptics from '../../utils/haptics.js';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { getClassifiedCategories } from '@fooddelivery/shared/services/categoryService';
import { useTheme } from '../../context/ThemeContext';

const { width } = Dimensions.get('window');

const PROMO_BANNERS = [
  { id: 'b1', title: 'Find Verified Car Rentals', subtitle: 'Browse top-rated cars and vehicles near you', emoji: '🚗', gradient: ['#FF6B35', '#E64A19'] },
  { id: 'b2', title: 'Trusted Local Services', subtitle: 'Find verified electricians, plumbers & builders', emoji: '🛠️', gradient: ['#9C27B0', '#6A1B9A'] },
  { id: 'b3', title: 'Verified Property Listings', subtitle: 'Explore apartments, offices & houses for rent', emoji: '🏢', gradient: ['#2196F3', '#0D47A1'] },
  { id: 'b4', title: 'Safe & Verified Directory', subtitle: 'All options are vetted by our administrator', emoji: '🛡️', gradient: ['#4CAF50', '#1B5E20'] },
];

function ClassifiedCategoryItem({ item }) {
  const { colors } = useTheme();
  return (
    <TouchableOpacity
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        router.push({ pathname: '/classified-list', params: { category: item.name } });
      }}
      style={[styles.categoryItem, { backgroundColor: colors.card }]}
      activeOpacity={0.8}
    >
      <View style={[styles.categoryIconCircle, { borderColor: item.color, backgroundColor: item.color + '15' }]}>
        <Text style={{ fontSize: 24 }}>{item.icon}</Text>
      </View>
      <Text style={[styles.categoryName, { color: colors.text }]} numberOfLines={2}>{item.name}</Text>
    </TouchableOpacity>
  );
}

export default function ClassifiedsScreen() {
  const { colors } = useTheme();
  const [searchText, setSearchText] = useState('');
  const [currentBanner, setCurrentBanner] = useState(0);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const scrollViewRef = useRef(null);

  const fetchCategories = useCallback(async () => {
    try {
      const data = await getClassifiedCategories();
      setCategories(data.filter(c => c.isActive));
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCategories();
  }, [fetchCategories]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await fetchCategories();
    setRefreshing(false);
  }, [fetchCategories]);

  const filteredCategories = categories.filter(c =>
    c.name.toLowerCase().includes(searchText.toLowerCase())
  );

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.header}>
        <Text style={styles.headerTitle}>🏪 Classifieds</Text>
        <Text style={styles.headerSubtitle}>Find local businesses & services</Text>
        {/* Search Bar */}
        <View style={[styles.searchBar, { backgroundColor: 'rgba(255,255,255,0.95)' }]}>
          <Ionicons name="search" size={18} color={Colors.textSecondary} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search categories..."
            placeholderTextColor={Colors.textSecondary}
            value={searchText}
            onChangeText={setSearchText}
          />
          {searchText ? (
            <TouchableOpacity onPress={() => setSearchText('')}>
              <Ionicons name="close-circle" size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
          ) : null}
        </View>
      </LinearGradient>

      <ScrollView
        ref={scrollViewRef}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />}
      >
        {/* Promo Banners Carousel */}
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={(e) => setCurrentBanner(Math.round(e.nativeEvent.contentOffset.x / (width - Spacing.base * 2)))}
          contentContainerStyle={{ paddingHorizontal: Spacing.base, gap: Spacing.sm }}
          style={{ marginTop: Spacing.base }}
        >
          {PROMO_BANNERS.map(banner => (
            <LinearGradient key={banner.id} colors={banner.gradient} style={styles.promoBanner} start={{x:0,y:0}} end={{x:1,y:1}}>
              <View style={styles.promoBannerBg} />
              <View style={{ flex: 1 }}>
                <Text style={styles.promoBannerTitle}>{banner.title}</Text>
                <Text style={styles.promoBannerSubtitle}>{banner.subtitle}</Text>
                <TouchableOpacity 
                  onPress={() => {
                    Haptics.selectionAsync();
                    scrollViewRef.current?.scrollTo({ y: 280, animated: true });
                  }} 
                  style={styles.promoBannerBtn}
                >
                  <Text style={styles.promoBannerBtnText}>Explore →</Text>
                </TouchableOpacity>
              </View>
              <Text style={{ fontSize: 52 }}>{banner.emoji}</Text>
            </LinearGradient>
          ))}
        </ScrollView>

        {/* All Categories */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>All Categories</Text>
          <Text style={[styles.categoryCount, { color: colors.textSecondary }]}>{filteredCategories.length} categories</Text>
        </View>

        {loading ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <ActivityIndicator size="large" color={Colors.primary} />
          </View>
        ) : (
          <FlatList
            data={filteredCategories}
            keyExtractor={item => item.id}
            numColumns={4}
            scrollEnabled={false}
            columnWrapperStyle={styles.categoryRow}
            contentContainerStyle={styles.categoryGrid}
            renderItem={({ item }) => <ClassifiedCategoryItem item={item} />}
            ListEmptyComponent={
              <View style={{ alignItems: 'center', padding: Spacing.xl }}>
                <Text style={{ fontSize: 48 }}>🔍</Text>
                <Text style={[{ fontFamily: FontFamily.medium, fontSize: FontSize.base, color: colors.textSecondary, marginTop: 12 }]}>
                  No categories found
                </Text>
              </View>
            }
          />
        )}

        <View style={{ height: 80 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { padding: Spacing.base, paddingTop: Spacing.lg, paddingBottom: Spacing['2xl'] },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize['2xl'], color: '#fff', marginBottom: 4 },
  headerSubtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: 'rgba(255,255,255,0.8)', marginBottom: Spacing.md },
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: Spacing.sm,
    borderRadius: BorderRadius.full, paddingHorizontal: Spacing.md, height: 46,
  },
  searchInput: { flex: 1, fontFamily: FontFamily.regular, fontSize: FontSize.md, color: Colors.text },
  promoBanner: {
    width: width - Spacing.base * 2 - 8,
    borderRadius: BorderRadius.lg, padding: Spacing.base,
    flexDirection: 'row', alignItems: 'center',
    overflow: 'hidden', position: 'relative',
  },
  promoBannerBg: {
    position: 'absolute', width: 100, height: 100, borderRadius: 50,
    backgroundColor: 'rgba(255,255,255,0.1)', top: -20, right: 60,
  },
  promoBannerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#fff', marginBottom: 4 },
  promoBannerSubtitle: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: 'rgba(255,255,255,0.85)', marginBottom: 10 },
  promoBannerBtn: {
    backgroundColor: 'rgba(255,255,255,0.25)',
    paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: BorderRadius.full, alignSelf: 'flex-start',
  },
  promoBannerBtnText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.sm, color: '#fff' },
  sectionHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: Spacing.base, marginTop: Spacing.lg, marginBottom: Spacing.sm,
  },
  sectionTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg },
  categoryCount: { fontFamily: FontFamily.regular, fontSize: FontSize.sm },
  categoryGrid: { paddingHorizontal: Spacing.sm },
  categoryRow: { justifyContent: 'space-between', marginBottom: Spacing.sm },
  categoryItem: {
    width: (width - Spacing.sm * 2 - 12) / 4,
    alignItems: 'center', paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md, ...Shadow.sm,
  },
  categoryIconCircle: {
    width: 54, height: 54, borderRadius: 27, borderWidth: 2,
    alignItems: 'center', justifyContent: 'center', marginBottom: 6,
  },
  categoryName: {
    fontFamily: FontFamily.medium, fontSize: 11,
    textAlign: 'center', lineHeight: 14,
  },
});
