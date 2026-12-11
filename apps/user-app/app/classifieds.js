import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  TextInput,
  Dimensions,
  ScrollView,
  RefreshControl,
  ActivityIndicator,
  Modal,
  Image,
  Alert,
  Platform,
  StatusBar,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import Haptics from '../utils/haptics.js';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { getClassifiedCategories } from '@fooddelivery/shared/services/categoryService';
import { getClassifieds, addClassified } from '@fooddelivery/shared/services/classifiedService';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { Toast } from '../components/ui/Toast';
import LazyImage from '../components/ui/LazyImage';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

const { width } = Dimensions.get('window');

// ─── Promo Banners with Green System ────────────────────────────────────────
const PROMO_BANNERS = [
  {
    id: 'b1',
    title: 'Buy & Sell in Your Neighborhood',
    subtitle: 'Direct local deals with verified residents',
    emoji: '🏪',
    gradient: ['#15803D', '#166534'],
  },
  {
    id: 'b2',
    title: 'Trusted Local Services',
    subtitle: 'Find verified electricians, plumbers & builders',
    emoji: '🛠️',
    gradient: ['#0D9488', '#0F766E'],
  },
  {
    id: 'b3',
    title: 'Verified Property & Rentals',
    subtitle: 'Explore local shops, houses & plots',
    emoji: '🏢',
    gradient: ['#16A34A', '#15803D'],
  },
  {
    id: 'b4',
    title: 'Vehicles & Rides',
    subtitle: 'Bikes, cars, and commercial vehicle listings',
    emoji: '🚗',
    gradient: ['#2563EB', '#1D4ED8'],
  },
];

// ─── Classified Listing Card ────────────────────────────────────────────────
function ClassifiedItemCard({ item, onPress }) {
  const { colors } = useTheme();

  return (
    <TouchableOpacity
      onPress={() => {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        onPress(item);
      }}
      style={[styles.listingCard, { backgroundColor: colors.card }]}
      activeOpacity={0.92}
    >
      <View style={styles.cardImageContainer}>
        {item.images && item.images.length > 0 ? (
          <LazyImage
            source={{ uri: item.images[0] }}
            style={styles.cardImage}
            width={400}
            quality={75}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.cardImagePlaceholder}>
            <Ionicons name="image-outline" size={36} color={Colors.textSecondary} />
          </View>
        )}
        <View style={styles.categoryBadge}>
          <Text style={styles.categoryBadgeText}>{item.category || 'Classified'}</Text>
        </View>
      </View>

      <View style={styles.cardBody}>
        <Text style={styles.cardPrice}>₹{(item.price || 0).toLocaleString('en-IN')}</Text>
        <Text style={[styles.cardTitle, { color: colors.text }]} numberOfLines={1}>
          {item.title}
        </Text>
        <Text style={styles.cardDesc} numberOfLines={2}>
          {item.description || 'Verified local listing in NammaMayur.'}
        </Text>

        <View style={styles.cardFooter}>
          <View style={styles.locationRow}>
            <Ionicons name="location-outline" size={13} color={Colors.primary} />
            <Text style={styles.locationText} numberOfLines={1}>
              {item.location || item.address || 'Mayur Area'}
            </Text>
          </View>
          <View style={styles.verifiedChip}>
            <Ionicons name="shield-checkmark" size={11} color={Colors.primary} />
            <Text style={styles.verifiedChipText}>Verified</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

// ─── Main Classifieds Screen ────────────────────────────────────────────────
export default function ClassifiedsScreen() {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();

  const [searchText, setSearchText] = useState('');
  const [categories, setCategories] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [listings, setListings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [showPostModal, setShowPostModal] = useState(false);

  // New Post Form State
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newPrice, setNewPrice] = useState('');
  const [newLocation, setNewLocation] = useState('Mayur Area');
  const [newPhone, setNewPhone] = useState(user?.phoneNumber || '');
  const [newDescription, setNewDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const cats = await getClassifiedCategories();
      const activeCats = cats.filter((c) => c.isActive);
      setCategories(activeCats);

      // Fetch listings for the active category or all
      let allItems = [];
      for (const cat of activeCats.slice(0, 5)) {
        try {
          const items = await getClassifieds(cat.id);
          allItems = [...allItems, ...items.map((it) => ({ ...it, category: cat.name }))];
        } catch (e) {
          // ignore single category errors
        }
      }
      setListings(allItems);
    } catch (e) {
      console.warn('[Classifieds] Fetch error:', e?.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await loadData();
    setRefreshing(false);
  }, [loadData]);

  const handlePostListing = async () => {
    if (!newTitle.trim() || !newPrice.trim()) {
      Toast.error('Please enter a title and price');
      return;
    }
    setSubmitting(true);
    try {
      const chosenCat = categories.find((c) => c.name === newCategory) || categories[0];
      await addClassified({
        title: newTitle.trim(),
        categoryId: chosenCat?.id || 'cat_general',
        category: chosenCat?.name || 'General',
        price: parseFloat(newPrice) || 0,
        location: newLocation.trim() || 'Mayur Area',
        contactInfo: newPhone.trim() || user?.phoneNumber || '+91 9876543210',
        description: newDescription.trim(),
        userId: user?.uid || 'guest',
        userName: user?.fullName || user?.name || 'NammaMayur Member',
        status: 'approved',
        images: ['https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=500'],
      });
      Toast.success('Your ad was posted successfully!');
      setShowPostModal(false);
      setNewTitle('');
      setNewPrice('');
      setNewDescription('');
      loadData();
    } catch (err) {
      Toast.error('Failed to post ad. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Filter listings
  const filteredListings = listings.filter((item) => {
    if (selectedCategory !== 'All' && item.category?.toLowerCase() !== selectedCategory.toLowerCase()) {
      return false;
    }
    if (searchText.trim()) {
      const q = searchText.toLowerCase();
      const matchTitle = (item.title || '').toLowerCase().includes(q);
      const matchDesc = (item.description || '').toLowerCase().includes(q);
      const matchCat = (item.category || '').toLowerCase().includes(q);
      if (!matchTitle && !matchDesc && !matchCat) return false;
    }
    return true;
  });

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      {/* ─── 1. Header ────────────────────────────────────────────── */}
      <View style={[styles.header, { backgroundColor: colors.card }, Shadow.sm]}>
        <View style={styles.headerTop}>
          <TouchableOpacity
            onPress={() => safeGoBack(router, '/(tabs)')}
            style={{ padding: 4, marginRight: 6 }}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            id="classifieds-back-btn"
          >
            <Ionicons name="arrow-back" size={22} color={colors.text} />
          </TouchableOpacity>
          <View style={{ flex: 1 }}>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Classifieds</Text>
            <Text style={styles.headerSubtitle}>Buy & Sell Locally in NammaMayur</Text>
          </View>
          <TouchableOpacity
            onPress={() => {
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
              setShowPostModal(true);
            }}
            style={styles.postBtn}
            activeOpacity={0.85}
          >
            <Ionicons name="add-circle" size={16} color="#fff" />
            <Text style={styles.postBtnText}>Post Ad / Sell</Text>
          </TouchableOpacity>
        </View>

        {/* Search Bar */}
        <View style={[styles.searchBar, { backgroundColor: colors.background }]}>
          <Ionicons name="search" size={18} color={Colors.primary} />
          <TextInput
            style={[styles.searchInput, { color: colors.text }]}
            placeholder="Search products, services & more..."
            placeholderTextColor={Colors.textSecondary}
            value={searchText}
            onChangeText={setSearchText}
          />
          {searchText ? (
            <TouchableOpacity onPress={() => setSearchText('')} style={{ padding: 4 }}>
              <Ionicons name="close-circle" size={18} color={Colors.textSecondary} />
            </TouchableOpacity>
          ) : null}
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />}
        contentContainerStyle={styles.scrollContent}
      >
        {/* ─── 2. Promo Banner Carousel ─────────────────────────────── */}
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: Spacing.base, gap: 10 }}
          style={{ marginTop: Spacing.sm, marginBottom: Spacing.base }}
        >
          {PROMO_BANNERS.map((banner) => (
            <LinearGradient
              key={banner.id}
              colors={banner.gradient}
              style={styles.promoBanner}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.promoTitle}>{banner.title}</Text>
                <Text style={styles.promoSubtitle}>{banner.subtitle}</Text>
              </View>
              <Text style={{ fontSize: 38, marginLeft: 8 }}>{banner.emoji}</Text>
            </LinearGradient>
          ))}
        </ScrollView>

        {/* ─── 3. Category Filter Chips ─────────────────────────────── */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Categories</Text>
          <Text style={styles.categoryCount}>{categories.length + 1} categories</Text>
        </View>

        <FlatList
          data={[{ id: 'all', name: 'All', icon: '🏪' }, ...categories]}
          keyExtractor={(item) => item.id}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ paddingHorizontal: Spacing.base, gap: 8, marginBottom: Spacing.base }}
          renderItem={({ item }) => {
            const isSelected = selectedCategory === item.name;
            return (
              <TouchableOpacity
                onPress={() => {
                  Haptics.selectionAsync();
                  setSelectedCategory(item.name);
                }}
                style={[styles.catChip, isSelected && styles.catChipActive]}
                activeOpacity={0.8}
              >
                <Text style={{ fontSize: 14 }}>{item.icon || '📦'}</Text>
                <Text style={[styles.catChipText, isSelected && styles.catChipTextActive]}>
                  {item.name}
                </Text>
              </TouchableOpacity>
            );
          }}
        />

        {/* ─── 4. Classified Listings Grid ──────────────────────────── */}
        <View style={styles.sectionHeader}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>
            {selectedCategory === 'All' ? 'Recent Local Listings' : `${selectedCategory} Listings`}
          </Text>
          <Text style={styles.categoryCount}>{filteredListings.length} available</Text>
        </View>

        {loading ? (
          <View style={{ paddingVertical: 40, alignItems: 'center' }}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={{ marginTop: 8, color: Colors.textSecondary, fontSize: FontSize.xs }}>
              Loading listings...
            </Text>
          </View>
        ) : filteredListings.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Ionicons name="pricetags-outline" size={54} color={Colors.textSecondary} />
            <Text style={[styles.emptyTitle, { color: colors.text }]}>No listings found</Text>
            <Text style={styles.emptySubtitle}>
              Be the first to post a classified ad in this category!
            </Text>
            <TouchableOpacity
              onPress={() => setShowPostModal(true)}
              style={styles.emptyPostBtn}
            >
              <Text style={styles.emptyPostBtnText}>＋ Post Free Ad</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.listingsGrid}>
            {filteredListings.map((item) => (
              <ClassifiedItemCard
                key={item.id}
                item={item}
                onPress={(it) => router.push(`/classified/${it.id}`)}
              />
            ))}
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* ─── 5. Post Ad / Sell Modal ───────────────────────────────── */}
      <Modal visible={showPostModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>Post a Classified Ad</Text>
              <TouchableOpacity onPress={() => setShowPostModal(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
              <View>
                <Text style={styles.inputLabel}>Ad Title *</Text>
                <TextInput
                  style={[styles.modalInput, { color: colors.text }]}
                  placeholder="e.g. Honda Activa 2022 / 2BHK Apartment"
                  placeholderTextColor={Colors.textSecondary}
                  value={newTitle}
                  onChangeText={setNewTitle}
                />
              </View>

              <View>
                <Text style={styles.inputLabel}>Price (₹) *</Text>
                <TextInput
                  style={[styles.modalInput, { color: colors.text }]}
                  placeholder="e.g. 45000"
                  keyboardType="numeric"
                  placeholderTextColor={Colors.textSecondary}
                  value={newPrice}
                  onChangeText={setNewPrice}
                />
              </View>

              <View>
                <Text style={styles.inputLabel}>Select Category</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {categories.map((c) => (
                    <TouchableOpacity
                      key={c.id}
                      onPress={() => setNewCategory(c.name)}
                      style={[styles.modalCatChip, newCategory === c.name && styles.modalCatChipActive]}
                    >
                      <Text style={[styles.modalCatChipText, newCategory === c.name && { color: '#fff', fontFamily: FontFamily.bold }]}>
                        {c.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>

              <View>
                <Text style={styles.inputLabel}>Contact Phone</Text>
                <TextInput
                  style={[styles.modalInput, { color: colors.text }]}
                  placeholder="+91 Mobile number"
                  keyboardType="phone-pad"
                  placeholderTextColor={Colors.textSecondary}
                  value={newPhone}
                  onChangeText={setNewPhone}
                />
              </View>

              <View>
                <Text style={styles.inputLabel}>Description</Text>
                <TextInput
                  style={[styles.modalInput, styles.modalTextArea, { color: colors.text }]}
                  placeholder="Describe your item, vehicle or service..."
                  multiline
                  numberOfLines={3}
                  placeholderTextColor={Colors.textSecondary}
                  value={newDescription}
                  onChangeText={setNewDescription}
                />
              </View>

              <TouchableOpacity
                onPress={handlePostListing}
                disabled={submitting}
                style={[styles.submitPostBtn, submitting && { opacity: 0.7 }]}
                activeOpacity={0.85}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" size="small" />
                ) : (
                  <Text style={styles.submitPostBtnText}>Publish Ad Now ➔</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  headerTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
  },
  headerSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },
  postBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
  },
  postBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#fff',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: BorderRadius.full,
    paddingHorizontal: 14,
    height: 42,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  searchInput: {
    flex: 1,
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  promoBanner: {
    width: width - Spacing.base * 2,
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    ...Shadow.sm,
  },
  promoTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#fff',
    marginBottom: 2,
  },
  promoSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: 'rgba(255,255,255,0.85)',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    marginBottom: Spacing.xs,
  },
  sectionTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  categoryCount: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BorderRadius.full,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  catChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  catChipText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.text,
  },
  catChipTextActive: {
    color: '#fff',
    fontFamily: FontFamily.bold,
  },
  listingsGrid: {
    paddingHorizontal: Spacing.base,
    gap: 12,
  },
  listingCard: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    overflow: 'hidden',
    ...Shadow.sm,
  },
  cardImageContainer: {
    width: '100%',
    height: 140,
    position: 'relative',
    backgroundColor: '#F3F4F6',
  },
  cardImage: {
    width: '100%',
    height: '100%',
  },
  cardImagePlaceholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: 'rgba(21,128,61,0.9)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  categoryBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: '#fff',
  },
  cardBody: {
    padding: 12,
  },
  cardPrice: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    color: Colors.primary,
    marginBottom: 2,
  },
  cardTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    marginBottom: 4,
  },
  cardDesc: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    marginBottom: 8,
    lineHeight: 16,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#F3F4F6',
    paddingTop: 8,
  },
  locationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  locationText: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: Colors.textSecondary,
  },
  verifiedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(21,128,61,0.1)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  verifiedChipText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: Colors.primary,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    paddingHorizontal: Spacing.lg,
  },
  emptyTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    marginTop: 10,
    marginBottom: 4,
  },
  emptySubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginBottom: 16,
  },
  emptyPostBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: BorderRadius.full,
  },
  emptyPostBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#fff',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalCard: {
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: Spacing.base,
    maxHeight: '85%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  modalTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
  },
  inputLabel: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.textSecondary,
    marginBottom: 4,
  },
  modalInput: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: BorderRadius.md,
    paddingHorizontal: 12,
    height: 42,
    fontSize: FontSize.xs,
    fontFamily: FontFamily.regular,
  },
  modalTextArea: {
    height: 70,
    paddingTop: 8,
  },
  modalCatChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: '#fff',
  },
  modalCatChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  modalCatChipText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: Colors.text,
  },
  submitPostBtn: {
    backgroundColor: Colors.primary,
    borderRadius: BorderRadius.md,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    marginBottom: 20,
  },
  submitPostBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#fff',
  },
});
