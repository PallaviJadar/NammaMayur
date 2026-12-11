import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Image, FlatList, ActivityIndicator, Alert, TextInput, Modal, Dimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import Haptics from '../../utils/haptics.js';

// Import services
import {
  getPendingClassifieds, updateClassifiedStatus, deleteClassified, getClassifieds, addClassified
} from '@fooddelivery/shared/services/classifiedService';
import { getClassifiedCategories } from '@fooddelivery/shared/services/categoryService';

const { width } = Dimensions.get('window');

const TABS = {
  PENDING: 'Pending Moderation',
  ACTIVE: 'Active Listings',
};

export default function ClassifiedsModerator() {
  const [activeTab, setActiveTab] = useState(TABS.PENDING);
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState([]);
  
  // Listings
  const [pendingListings, setPendingListings] = useState([]);
  const [activeListings, setActiveListings] = useState([]);

  // Create Listing Modal States
  const [modalVisible, setModalVisible] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: '',
    description: '',
    price: '',
    contactInfo: '',
    imageUrl: '',
    categoryId: '',
  });

  useEffect(() => {
    loadData();
  }, [activeTab]);

  const loadData = async () => {
    setLoading(true);
    try {
      // Fetch categories first
      const cats = await getClassifiedCategories();
      setCategories(cats);

      if (activeTab === TABS.PENDING) {
        const pending = await getPendingClassifieds();
        setPendingListings(pending);
      } else {
        // Fetch active listings for all categories
        const active = [];
        for (const cat of cats) {
          const list = await getClassifieds(cat.id);
          active.push(...list.map(item => ({ ...item, categoryName: cat.name })));
        }
        setActiveListings(active);
      }
    } catch (error) {
      console.error('Error loading classifieds:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenCreateModal = () => {
    if (categories.length === 0) {
      Alert.alert('No Categories', 'Please create a classified category first in the Content tab.');
      return;
    }
    setForm({
      title: 'Innova Crysta 2024 for Rent',
      description: 'Brand new Toyota Innova Crysta. Available for daily and weekly rentals. Professional driver included.',
      price: '2800',
      contactInfo: '+91 98765 00000',
      imageUrl: 'https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=500',
      categoryId: categories[0].id,
    });
    setModalVisible(true);
  };

  const handleCreateListing = async () => {
    if (!form.title || !form.price || !form.contactInfo || !form.categoryId) {
      Alert.alert('Missing Fields', 'Please fill in Title, Price, Contact, and Category.');
      return;
    }
    setSaving(true);
    try {
      await addClassified({
        categoryId: form.categoryId,
        title: form.title,
        description: form.description,
        price: parseFloat(form.price) || 0,
        contactInfo: form.contactInfo,
        images: form.imageUrl ? [form.imageUrl] : [],
        status: 'approved', // Pre-approved by Admin!
      });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setModalVisible(false);
      loadData();
    } catch (error) {
      console.error('Failed to create listing:', error);
      Alert.alert('Error', 'Failed to create listing.');
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async (id) => {
    try {
      await updateClassifiedStatus(id, 'approved');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      Alert.alert('Success', 'Listing approved and is now live!');
      loadData();
    } catch (error) {
      console.error('Failed to approve:', error);
      Alert.alert('Error', 'Failed to approve listing');
    }
  };

  const handleReject = async (id) => {
    Alert.alert(
      'Confirm Rejection',
      'Are you sure you want to reject this listing?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: async () => {
            try {
              await updateClassifiedStatus(id, 'rejected');
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              loadData();
            } catch (error) {
              console.error('Failed to reject:', error);
            }
          }
        }
      ]
    );
  };

  const handleDelete = async (id) => {
    Alert.alert(
      'Confirm Delete',
      'This will permanently remove the listing from the platform.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteClassified(id);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              loadData();
            } catch (error) {
              console.error('Failed to delete:', error);
            }
          }
        }
      ]
    );
  };

  const getCategoryName = (catId) => {
    const found = categories.find(c => c.id === catId);
    return found ? found.name : 'Classified';
  };

  const renderPendingItem = ({ item }) => (
    <View style={styles.card}>
      {item.images && item.images.length > 0 && (
        <Image source={{ uri: item.images[0] }} style={styles.cardImage} resizeMode="cover" />
      )}
      <View style={styles.cardContent}>
        <View style={styles.badgeRow}>
          <View style={styles.categoryBadge}>
            <Text style={styles.categoryBadgeText}>{getCategoryName(item.categoryId)}</Text>
          </View>
          <Text style={styles.cardPrice}>₹{item.price.toLocaleString('en-IN')}</Text>
        </View>

        <Text style={styles.cardTitle}>{item.title}</Text>
        <Text style={styles.cardDesc}>{item.description}</Text>

        <View style={styles.contactContainer}>
          <Ionicons name="call" size={14} color="#888" />
          <Text style={styles.contactText}>Contact: {item.contactInfo}</Text>
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity onPress={() => handleReject(item.id)} style={[styles.actionBtn, styles.btnReject]}>
            <Ionicons name="close-circle-outline" size={16} color="#fff" />
            <Text style={styles.btnText}>Reject</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => handleApprove(item.id)} style={[styles.actionBtn, styles.btnApprove]}>
            <Ionicons name="checkmark-circle-outline" size={16} color="#fff" />
            <Text style={styles.btnText}>Approve</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  const renderActiveItem = ({ item }) => (
    <View style={styles.card}>
      {item.images && item.images.length > 0 && (
        <Image source={{ uri: item.images[0] }} style={styles.cardImage} resizeMode="cover" />
      )}
      <View style={styles.cardContent}>
        <View style={styles.badgeRow}>
          <View style={[styles.categoryBadge, { backgroundColor: '#2A2A4E' }]}>
            <Text style={styles.categoryBadgeText}>{item.categoryName || getCategoryName(item.categoryId)}</Text>
          </View>
          <Text style={styles.cardPrice}>₹{item.price.toLocaleString('en-IN')}</Text>
        </View>

        <Text style={styles.cardTitle}>{item.title}</Text>
        <Text style={styles.cardDesc}>{item.description}</Text>

        <View style={styles.activeFooter}>
          <View style={styles.contactContainer}>
            <Ionicons name="call" size={14} color="#888" />
            <Text style={styles.contactText}>{item.contactInfo}</Text>
          </View>
          <TouchableOpacity onPress={() => handleDelete(item.id)} style={styles.deleteCircle}>
            <Ionicons name="trash-outline" size={16} color={Colors.error} />
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: Colors.darkBg }}>
        <View style={styles.header}>
          <View>
            <Text style={styles.headerGreeting}>Moderation Queue</Text>
            <Text style={styles.headerTitle}>Classifieds Approval</Text>
          </View>
          <TouchableOpacity onPress={handleOpenCreateModal} style={styles.createBtn}>
            <Ionicons name="add" size={18} color="#fff" />
            <Text style={styles.createBtnText}>Create Ad</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      {/* Tabs */}
      <View style={styles.tabContainer}>
        {Object.values(TABS).map((tab) => (
          <TouchableOpacity
            key={tab}
            onPress={() => {
              setActiveTab(tab);
              Haptics.selectionAsync();
            }}
            style={[styles.tabButton, activeTab === tab && styles.tabActive]}
          >
            <Text style={[styles.tabText, activeTab === tab && styles.tabTextActive]}>{tab}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Main content list */}
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Fetching Classifieds...</Text>
        </View>
      ) : (
        <FlatList
          data={activeTab === TABS.PENDING ? pendingListings : activeListings}
          keyExtractor={(item) => item.id}
          renderItem={activeTab === TABS.PENDING ? renderPendingItem : renderActiveItem}
          contentContainerStyle={styles.listContainer}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="shield-checkmark-outline" size={64} color="#555" />
              <Text style={styles.emptyText}>All clean! No items in {activeTab.toLowerCase()}</Text>
            </View>
          }
        />
      )}

      {/* Create Listing Modal */}
      <Modal visible={modalVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Create Classified Ad</Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <Ionicons name="close" size={28} color="#fff" />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.modalForm}>
              <Text style={styles.label}>Select Category</Text>
              <View style={styles.catsContainer}>
                {categories.map((cat) => (
                  <TouchableOpacity
                    key={cat.id}
                    onPress={() => setForm({ ...form, categoryId: cat.id })}
                    style={[
                      styles.catSelectBtn,
                      form.categoryId === cat.id && styles.catSelectBtnActive,
                    ]}
                  >
                    <Text style={[
                      styles.catSelectText,
                      form.categoryId === cat.id && styles.catSelectTextActive,
                    ]}>
                      {cat.icon} {cat.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.label}>Listing Title</Text>
              <TextInput
                style={styles.input}
                value={form.title}
                onChangeText={(text) => setForm({ ...form, title: text })}
                placeholder="e.g. Toyota Innova for Rent..."
                placeholderTextColor="#666"
              />

              <Text style={styles.label}>Description</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={form.description}
                onChangeText={(text) => setForm({ ...form, description: text })}
                placeholder="Describe the service/item..."
                placeholderTextColor="#666"
                multiline
                numberOfLines={4}
              />

              <Text style={styles.label}>Price (₹)</Text>
              <TextInput
                style={styles.input}
                value={form.price}
                onChangeText={(text) => setForm({ ...form, price: text })}
                placeholder="e.g. 2500"
                keyboardType="numeric"
                placeholderTextColor="#666"
              />

              <Text style={styles.label}>Contact Phone / Info</Text>
              <TextInput
                style={styles.input}
                value={form.contactInfo}
                onChangeText={(text) => setForm({ ...form, contactInfo: text })}
                placeholder="e.g. +91 98765 00000"
                placeholderTextColor="#666"
              />

              <Text style={styles.label}>Image URL (Web Link)</Text>
              <TextInput
                style={styles.input}
                value={form.imageUrl}
                onChangeText={(text) => setForm({ ...form, imageUrl: text })}
                placeholder="Paste high-res image URL..."
                placeholderTextColor="#666"
              />

              <TouchableOpacity disabled={saving} onPress={handleCreateListing} style={styles.submitBtn}>
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.submitBtnText}>Publish Approved Ad</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.darkBg },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: Spacing.base, paddingVertical: Spacing.base,
    borderBottomWidth: 1, borderBottomColor: '#2A2A4E'
  },
  headerGreeting: { fontSize: FontSize.xs, color: '#888', fontFamily: FontFamily.medium },
  headerTitle: { fontSize: FontSize.xl, color: '#fff', fontFamily: FontFamily.bold },
  createBtn: {
    flexDirection: 'row', backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.md, alignItems: 'center', gap: 6,
  },
  createBtnText: { color: '#fff', fontFamily: FontFamily.semiBold, fontSize: FontSize.sm },
  countBadge: {
    backgroundColor: '#2A2A4E', width: 28, height: 28, borderRadius: 14,
    justifyContent: 'center', alignItems: 'center'
  },
  countText: { color: '#fff', fontSize: FontSize.sm, fontFamily: FontFamily.bold },

  tabContainer: {
    flexDirection: 'row', backgroundColor: '#1A1A2E',
    padding: Spacing.xs, marginHorizontal: Spacing.base,
    borderRadius: BorderRadius.md, marginTop: Spacing.sm
  },
  tabButton: { flex: 1, paddingVertical: Spacing.sm, alignItems: 'center', borderRadius: BorderRadius.sm },
  tabActive: { backgroundColor: Colors.primary },
  tabText: { color: '#888', fontFamily: FontFamily.medium, fontSize: FontSize.sm },
  tabTextActive: { color: '#fff', fontFamily: FontFamily.bold },

  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: '#888', marginTop: Spacing.sm, fontFamily: FontFamily.medium },
  listContainer: { padding: Spacing.base, gap: Spacing.md, paddingBottom: 100 },

  card: {
    backgroundColor: Colors.darkCard, borderRadius: BorderRadius.md,
    overflow: 'hidden', borderWidth: 1, borderColor: '#2A2A4E'
  },
  cardImage: { width: '100%', height: 180 },
  cardContent: { padding: Spacing.md, gap: Spacing.xs },
  badgeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  categoryBadge: {
    backgroundColor: 'rgba(255,107,53,0.15)', paddingHorizontal: Spacing.sm,
    paddingVertical: 2, borderRadius: BorderRadius.sm
  },
  categoryBadgeText: { color: Colors.primary, fontFamily: FontFamily.semiBold, fontSize: 10 },
  cardPrice: { color: Colors.success, fontFamily: FontFamily.bold, fontSize: FontSize.base },
  cardTitle: { color: '#fff', fontSize: FontSize.base, fontFamily: FontFamily.bold, marginTop: 4 },
  cardDesc: { color: '#aaa', fontSize: FontSize.sm, fontFamily: FontFamily.regular },
  contactContainer: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  contactText: { color: '#888', fontSize: FontSize.xs, fontFamily: FontFamily.medium },

  actionRow: { flexDirection: 'row', gap: Spacing.md, marginTop: Spacing.md },
  actionBtn: {
    flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    paddingVertical: Spacing.sm, borderRadius: BorderRadius.sm, gap: 6
  },
  btnReject: { backgroundColor: Colors.error },
  btnApprove: { backgroundColor: Colors.success },
  btnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.sm },

  activeFooter: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    marginTop: Spacing.sm, borderTopWidth: 1, borderTopColor: '#2A2A4E', paddingTop: Spacing.sm
  },
  deleteCircle: {
    width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(244,67,54,0.1)',
    justifyContent: 'center', alignItems: 'center'
  },

  emptyContainer: { flex: 1, alignItems: 'center', paddingVertical: Spacing.xl * 2, gap: Spacing.sm },
  emptyText: { color: '#888', fontFamily: FontFamily.medium, fontSize: FontSize.base },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: {
    backgroundColor: '#1A1A2E', borderTopLeftRadius: BorderRadius.lg,
    borderTopRightRadius: BorderRadius.lg, maxHeight: '90%', paddingBottom: Spacing.xl
  },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: Spacing.base, borderBottomWidth: 1, borderBottomColor: '#2A2A4E'
  },
  modalTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.lg },
  modalForm: { padding: Spacing.base, gap: Spacing.md },
  label: { color: '#fff', fontFamily: FontFamily.semiBold, fontSize: FontSize.sm },
  input: {
    backgroundColor: '#16213E', color: '#fff', padding: Spacing.md,
    borderRadius: BorderRadius.md, fontSize: FontSize.base, fontFamily: FontFamily.regular,
    borderWidth: 1, borderColor: '#2A2A4E'
  },
  textArea: { height: 80, textAlignVertical: 'top' },
  catsContainer: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.xs },
  catSelectBtn: {
    paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm,
    backgroundColor: '#16213E', borderRadius: BorderRadius.md, borderWidth: 1,
    borderColor: '#2A2A4E', marginBottom: Spacing.xs,
  },
  catSelectBtnActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  catSelectText: { color: '#aaa', fontSize: FontSize.sm, fontFamily: FontFamily.medium },
  catSelectTextActive: { color: '#fff', fontFamily: FontFamily.semiBold },
  submitBtn: {
    backgroundColor: Colors.primary, paddingVertical: Spacing.md,
    borderRadius: BorderRadius.md, alignItems: 'center', marginTop: Spacing.md
  },
  submitBtnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.base },
});
