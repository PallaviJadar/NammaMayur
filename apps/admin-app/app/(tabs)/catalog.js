import React, { useState, useEffect, useMemo } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Modal, ScrollView, ActivityIndicator, Alert, Platform, Image
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { Toast } from '../../components/ui/Toast';
import ImageUploader from '@fooddelivery/shared/components/ImageUploader';
import { getOptimizedImageUrl } from '@fooddelivery/shared/utils/imageOptimizer';
import {
  listenToProducts, createProduct, updateProduct, deleteProduct, PRODUCT_AVAILABILITY
} from '@fooddelivery/shared/services/catalogService';
import { getMerchants, BUSINESS_TYPES } from '@fooddelivery/shared/services/merchantService';

const PRODUCT_TYPES = {
  FOOD: 'FOOD',
  SHOP: 'SHOP',
  GROCERY: 'GROCERY',
  MEAT_AND_EGGS: 'MEAT_AND_EGGS',
};

const FOOD_TYPE = {
  VEG: 'VEG',
  NON_VEG: 'NON_VEG',
  EGG: 'EGG',
  VEGAN: 'VEGAN',
  JAIN: 'JAIN',
};

const FILTER_TABS = [
  'All',
  '🍔 Food',
  '🛒 Grocery',
  '🏪 Shops',
  '🥩 Chicken & Mutton',
];

const PRESET_CATEGORIES = {
  FOOD: ['Biryani', 'Starters', 'Main Course', 'South Indian', 'Chinese', 'Breads & Roti', 'Desserts', 'Beverages'],
  GROCERY: ['Rice & Grains', 'Pulses & Dals', 'Flour & Atta', 'Cooking Oils', 'Spices & Masalas', 'Dairy & Eggs', 'Daily Staples', 'Snacks'],
  SHOP: ['Daily Essentials', 'Personal Care', 'Cleaning & Household', 'Stationery', 'Beverages & Snacks', 'Pooja Items'],
  MEAT_AND_EGGS: ['Fresh Chicken', 'Mutton & Lamb', 'Country Chicken (Nati)', 'Eggs & Farm Fresh', 'Fish & Seafood', 'Special Cuts'],
};

export default function AdminCatalogScreen() {
  const [products, setProducts] = useState([]);
  const [merchants, setMerchants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('All');
  const [searchText, setSearchText] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [savingProduct, setSavingProduct] = useState(false);

  // Form State
  const [name, setName] = useState('');
  const [selectedMerchantId, setSelectedMerchantId] = useState('');
  const [productType, setProductType] = useState(PRODUCT_TYPES.FOOD);
  const [category, setCategory] = useState('Biryani');
  const [price, setPrice] = useState('');
  const [discount, setDiscount] = useState('0');
  const [stock, setStock] = useState('100');
  const [foodType, setFoodType] = useState('VEG');
  const [availability, setAvailability] = useState(PRODUCT_AVAILABILITY.AVAILABLE || 'Available');
  const [image, setImage] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    const unsubscribe = listenToProducts((data) => {
      setProducts(data || []);
      setLoading(false);
    });

    getMerchants().then((mList) => {
      setMerchants(mList || []);
      if (mList && mList.length > 0) setSelectedMerchantId(mList[0].id);
    });

    return () => unsubscribe();
  }, []);

  const totalFood = products.filter(p => p.productType === PRODUCT_TYPES.FOOD || p.serviceType === 'FOOD_ORDER').length;
  const totalGrocery = products.filter(p => p.productType === PRODUCT_TYPES.GROCERY || (p.category && p.category.toLowerCase().includes('grocery'))).length;
  const totalShop = products.filter(p => p.productType === PRODUCT_TYPES.SHOP).length;
  const totalMeat = products.filter(p => p.productType === PRODUCT_TYPES.MEAT_AND_EGGS || p.productType === 'MEAT_EGGS').length;
  const outOfStockCount = products.filter(p => p.availability === 'Out of Stock' || p.stock === 0).length;

  const handleProductTypeChange = (newType) => {
    setProductType(newType);
    const defaultCat = (PRESET_CATEGORIES[newType] && PRESET_CATEGORIES[newType][0]) || 'General';
    setCategory(defaultCat);

    const eligible = merchants.filter(m => {
      if (newType === PRODUCT_TYPES.FOOD) return m.businessType === 'RESTAURANT' || m.businessType === BUSINESS_TYPES.RESTAURANT;
      if (newType === PRODUCT_TYPES.GROCERY) return m.businessType === 'GROCERY' || m.businessType === BUSINESS_TYPES.GROCERY || m.serviceType === 'GROCERY';
      if (newType === PRODUCT_TYPES.MEAT_AND_EGGS) return m.businessType === 'MEAT_AND_EGGS' || m.businessType === BUSINESS_TYPES.MEAT_AND_EGGS || m.id?.includes('meat');
      if (newType === PRODUCT_TYPES.SHOP) return m.businessType === 'SHOP' || m.businessType === BUSINESS_TYPES.SHOP;
      return true;
    });

    if (eligible.length > 0) {
      setSelectedMerchantId(eligible[0].id);
    } else if (merchants.length > 0) {
      setSelectedMerchantId(merchants[0].id);
    }
  };

  const openAddModal = () => {
    setEditingProduct(null);
    setName('');
    const eligible = merchants.filter(m => m.businessType === 'RESTAURANT');
    if (eligible.length > 0) setSelectedMerchantId(eligible[0].id);
    else if (merchants.length > 0) setSelectedMerchantId(merchants[0].id);
    setProductType(PRODUCT_TYPES.FOOD);
    setCategory('Biryani');
    setPrice('');
    setDiscount('0');
    setStock('100');
    setFoodType('VEG');
    setAvailability('Available');
    setImage('');
    setDescription('');
    setIsModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingProduct(item);
    setName(item.name || '');
    setSelectedMerchantId(item.merchantId || item.restaurantId || '');
    const resolvedType = item.productType || (item.category?.toLowerCase().includes('chicken') ? PRODUCT_TYPES.MEAT_AND_EGGS : PRODUCT_TYPES.FOOD);
    setProductType(resolvedType);
    setCategory(item.category || 'General');
    setPrice(item.price?.toString() || '');
    setDiscount(item.discount?.toString() || '0');
    setStock(item.stock?.toString() || '100');
    setFoodType(item.foodType || 'VEG');
    setAvailability(item.availability || 'Available');
    setImage(item.image || item.imageUrl || '');
    setDescription(item.description || '');
    setIsModalOpen(true);
  };

  const handleSaveProduct = async () => {
    if (!name.trim() || !price || isNaN(parseFloat(price))) {
      Toast.error('Please enter valid product name and price');
      return;
    }

    setSavingProduct(true);
    const selectedMerchant = merchants.find(m => m.id === selectedMerchantId);
    const priceNum = parseFloat(price);
    const discNum = parseFloat(discount) || 0;

    const payload = {
      name: name.trim(),
      merchantId: selectedMerchantId,
      merchantName: selectedMerchant ? selectedMerchant.name : 'NammaMayur Merchant',
      restaurantId: selectedMerchantId,
      restaurantName: selectedMerchant ? selectedMerchant.name : 'NammaMayur Merchant',
      productType,
      category: category.trim() || 'General',
      price: priceNum,
      discount: discNum,
      finalPrice: priceNum - (priceNum * (discNum / 100)),
      stock: parseInt(stock) || 100,
      availability,
      foodType: productType === PRODUCT_TYPES.FOOD ? foodType : undefined,
      image: image.trim() || undefined,
      imageUrl: image.trim() || undefined,
      description: description.trim(),
      updatedAt: new Date().toISOString(),
    };

    try {
      if (editingProduct) {
        await updateProduct(editingProduct.id, payload);
        Toast.success('Product updated in real-time catalog!');
      } else {
        await createProduct({ ...payload, createdAt: new Date().toISOString() });
        Toast.success('New product created & published to customer apps!');
      }
      setIsModalOpen(false);
    } catch (err) {
      console.error(err);
      Toast.error(err?.message || 'Failed to save product');
    } finally {
      setSavingProduct(false);
    }
  };

  const handleQuickStockAdjust = async (product, delta) => {
    const newStock = Math.max(0, (parseInt(product.stock) || 0) + delta);
    const newAvailability = newStock === 0 ? 'Out of Stock' : (product.availability === 'Out of Stock' ? 'Available' : product.availability);
    try {
      await updateProduct(product.id, { stock: newStock, availability: newAvailability });
      Toast.success(`Stock updated: ${newStock} units`);
    } catch (e) {
      Toast.error('Failed to update stock');
    }
  };

  const handleToggleAvailability = async (product) => {
    const nextAvailability = product.availability === 'Available' ? 'Out of Stock' : 'Available';
    try {
      await updateProduct(product.id, { availability: nextAvailability });
      Toast.success(`Status set to ${nextAvailability}`);
    } catch (e) {
      Toast.error('Failed to update availability');
    }
  };

  const handleDeleteProduct = (product) => {
    const doDelete = async () => {
      try {
        await deleteProduct(product.id);
        Toast.success('Product removed from catalog');
      } catch (e) {
        Toast.error('Failed to delete product');
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm(`Delete "${product.name}" from catalog?`)) doDelete();
    } else {
      Alert.alert('Confirm Delete', `Delete "${product.name}"?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: doDelete },
      ]);
    }
  };

  // Filter products
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchesSearch = !searchText ||
        (p.name && p.name.toLowerCase().includes(searchText.toLowerCase())) ||
        (p.category && p.category.toLowerCase().includes(searchText.toLowerCase())) ||
        (p.merchantName && p.merchantName.toLowerCase().includes(searchText.toLowerCase()));

      let matchesTab = true;
      if (activeFilter === '🍔 Food') {
        matchesTab = p.productType === PRODUCT_TYPES.FOOD || p.serviceType === 'FOOD_ORDER';
      } else if (activeFilter === '🛒 Grocery') {
        matchesTab = p.productType === PRODUCT_TYPES.GROCERY || (p.category && p.category.toLowerCase().includes('grocery'));
      } else if (activeFilter === '🏪 Shops') {
        matchesTab = p.productType === PRODUCT_TYPES.SHOP;
      } else if (activeFilter === '🥩 Chicken & Mutton') {
        matchesTab = p.productType === PRODUCT_TYPES.MEAT_AND_EGGS || p.productType === 'MEAT_EGGS' || (p.category && (p.category.toLowerCase().includes('chicken') || p.category.toLowerCase().includes('mutton')));
      }

      return matchesSearch && matchesTab;
    });
  }, [products, searchText, activeFilter]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Top Header */}
      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Text style={styles.title}>📦 Catalog & Inventory Hub</Text>
            <View style={styles.liveBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.liveBadgeText}>LIVE</Text>
            </View>
          </View>
          <Text style={styles.subTitle}>Manage items, stock, availability & prices across all 4 services</Text>
        </View>

        <TouchableOpacity onPress={openAddModal} style={styles.addBtn} id="admin-add-product-btn" activeOpacity={0.8}>
          <Ionicons name="add" size={16} color="#fff" />
          <Text style={styles.addBtnText}>+ Add Item</Text>
        </TouchableOpacity>
      </View>

      {/* Stats Counter Row */}
      <View style={styles.statsRow}>
        <View style={styles.statCard}>
          <Text style={styles.statNum}>{products.length}</Text>
          <Text style={styles.statLabel}>Total Items</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNum, { color: Colors.primary }]}>{totalFood}</Text>
          <Text style={styles.statLabel}>🍔 Food</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNum, { color: '#F59E0B' }]}>{totalGrocery}</Text>
          <Text style={styles.statLabel}>🛒 Grocery</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNum, { color: '#EF4444' }]}>{totalMeat}</Text>
          <Text style={styles.statLabel}>🥩 Meat</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={[styles.statNum, { color: outOfStockCount > 0 ? '#EF4444' : '#10B981' }]}>{outOfStockCount}</Text>
          <Text style={styles.statLabel}>Out of Stock</Text>
        </View>
      </View>

      {/* Search Bar */}
      <View style={styles.searchSection}>
        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={16} color="rgba(255,255,255,0.4)" style={{ marginRight: 6 }} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search products, categories, stores..."
            placeholderTextColor="rgba(255,255,255,0.4)"
            value={searchText}
            onChangeText={setSearchText}
          />
          {!!searchText && (
            <TouchableOpacity onPress={() => setSearchText('')}>
              <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.5)" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Service Filter Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroll} contentContainerStyle={styles.filterContainer}>
        {FILTER_TABS.map((tab) => {
          const isSelected = activeFilter === tab;
          return (
            <TouchableOpacity
              key={tab}
              style={[styles.filterChip, isSelected && styles.filterChipActive]}
              onPress={() => setActiveFilter(tab)}
            >
              <Text style={[styles.filterText, isSelected && styles.filterTextActive]}>{tab}</Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Products List */}
      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Syncing inventory catalog...</Text>
        </View>
      ) : filteredProducts.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="cube-outline" size={44} color="rgba(255,255,255,0.2)" />
          <Text style={styles.emptyTitle}>No products found</Text>
          <Text style={styles.emptySubtitle}>Try adjusting your filter or add a new catalog product</Text>
          <TouchableOpacity style={styles.addBtn} onPress={openAddModal}>
            <Text style={styles.addBtnText}>+ Add First Product</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredProducts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={({ item }) => {
            const isOutOfStock = item.availability === 'Out of Stock' || item.stock === 0;
            const isAvail = item.availability === 'Available';
            const imgUrl = item.image || item.imageUrl;
            const pType = item.productType || 'FOOD';
            const badgeColor = pType === 'MEAT_AND_EGGS' ? '#EF4444' : pType === 'GROCERY' ? '#F59E0B' : pType === 'SHOP' ? '#C084FC' : Colors.primary;

            return (
              <View style={styles.productCard}>
                <View style={styles.cardHeaderRow}>
                  <View style={[styles.typeBadge, { backgroundColor: badgeColor + '20', borderColor: badgeColor + '40' }]}>
                    <Text style={[styles.typeBadgeText, { color: badgeColor }]}>
                      {pType === 'MEAT_AND_EGGS' ? '🥩 MEAT' : pType === 'GROCERY' ? '🛒 GROCERY' : pType === 'SHOP' ? '🏪 SHOP' : '🍔 FOOD'}
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => handleToggleAvailability(item)}
                    style={[styles.availBadge, { backgroundColor: isAvail ? 'rgba(16, 185, 129, 0.15)' : 'rgba(239, 68, 68, 0.15)' }]}
                  >
                    <View style={[styles.availDot, { backgroundColor: isAvail ? '#10B981' : '#EF4444' }]} />
                    <Text style={[styles.availText, { color: isAvail ? '#10B981' : '#EF4444' }]}>
                      {item.availability || 'Available'}
                    </Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.cardBody}>
                  {imgUrl ? (
                    <Image source={{ uri: getOptimizedImageUrl(imgUrl, { width: 120, quality: 70 }) }} style={styles.productImg} resizeMode="cover" />
                  ) : (
                    <View style={styles.productImgPlaceholder}>
                      <Ionicons name="cube-outline" size={24} color="rgba(255,255,255,0.3)" />
                    </View>
                  )}

                  <View style={{ flex: 1 }}>
                    <Text style={styles.productName}>{item.name}</Text>
                    <Text style={styles.productMeta}>
                      {item.category || 'General'} • {item.merchantName || 'Store'}
                    </Text>

                    <View style={styles.priceRow}>
                      <Text style={styles.productPrice}>₹{item.price}</Text>
                      {item.discount > 0 && (
                        <View style={styles.discountBadge}>
                          <Text style={styles.discountText}>{item.discount}% OFF</Text>
                        </View>
                      )}
                    </View>

                    {/* Stock Quick Adjustment */}
                    <View style={styles.stockControlRow}>
                      <Text style={styles.stockLabel}>Stock: <Text style={{ color: isOutOfStock ? '#EF4444' : '#10B981', fontWeight: 'bold' }}>{item.stock ?? 100}</Text></Text>
                      <View style={styles.stockBtnGroup}>
                        <TouchableOpacity onPress={() => handleQuickStockAdjust(item, -5)} style={styles.stockMiniBtn}>
                          <Text style={styles.stockMiniText}>-5</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleQuickStockAdjust(item, 5)} style={styles.stockMiniBtn}>
                          <Text style={styles.stockMiniText}>+5</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => handleQuickStockAdjust(item, 20)} style={styles.stockMiniBtn}>
                          <Text style={styles.stockMiniText}>+20</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                </View>

                {/* Actions Footer */}
                <View style={styles.cardFooter}>
                  <TouchableOpacity onPress={() => openEditModal(item)} style={styles.actionBtn}>
                    <Ionicons name="pencil-outline" size={13} color="#fff" />
                    <Text style={styles.actionBtnText}>Edit Details</Text>
                  </TouchableOpacity>

                  <TouchableOpacity onPress={() => handleDeleteProduct(item)} style={[styles.actionBtn, { backgroundColor: 'rgba(239, 68, 68, 0.15)', marginLeft: 'auto' }]}>
                    <Ionicons name="trash-outline" size={13} color="#EF4444" />
                    <Text style={[styles.actionBtnText, { color: '#EF4444' }]}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />
      )}

      {/* Product Create / Edit Modal */}
      <Modal visible={isModalOpen} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContainer}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                {editingProduct ? 'Edit Catalog Product' : 'Add New Product to Catalog'}
              </Text>
              <TouchableOpacity onPress={() => setIsModalOpen(false)}>
                <Ionicons name="close-circle" size={24} color="#fff" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} showsVerticalScrollIndicator={false}>
              {/* Product Service Type */}
              <Text style={styles.inputLabel}>Product Service Type *</Text>
              <View style={styles.typeSelectorRow}>
                {[
                  { id: PRODUCT_TYPES.FOOD, label: '🍔 Food' },
                  { id: PRODUCT_TYPES.GROCERY, label: '🛒 Grocery' },
                  { id: PRODUCT_TYPES.SHOP, label: '🏪 Shop' },
                  { id: PRODUCT_TYPES.MEAT_AND_EGGS, label: '🥩 Meat' },
                ].map((t) => (
                  <TouchableOpacity
                    key={t.id}
                    style={[styles.typeChip, productType === t.id && styles.typeChipActive]}
                    onPress={() => handleProductTypeChange(t.id)}
                  >
                    <Text style={[styles.typeChipText, productType === t.id && styles.typeChipTextActive]}>{t.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Product Name */}
              <Text style={styles.inputLabel}>Product / Dish Name *</Text>
              <TextInput
                style={styles.modalInput}
                placeholder="e.g. Chicken Biryani / Basmati Rice 5kg"
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={name}
                onChangeText={setName}
              />

              {/* Category Quick Presets */}
              <Text style={styles.inputLabel}>Category *</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 8 }}>
                {(PRESET_CATEGORIES[productType] || []).map((cat) => (
                  <TouchableOpacity
                    key={cat}
                    style={[styles.catPresetPill, category === cat && styles.catPresetPillActive]}
                    onPress={() => setCategory(cat)}
                  >
                    <Text style={[styles.catPresetText, category === cat && styles.catPresetTextActive]}>{cat}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <TextInput
                style={styles.modalInput}
                placeholder="Custom category name"
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={category}
                onChangeText={setCategory}
              />

              {/* Pricing & Stock */}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Base Price (₹) *</Text>
                  <TextInput
                    style={styles.modalInput}
                    keyboardType="numeric"
                    placeholder="e.g. 220"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    value={price}
                    onChangeText={setPrice}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Discount (%)</Text>
                  <TextInput
                    style={styles.modalInput}
                    keyboardType="numeric"
                    placeholder="e.g. 10"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    value={discount}
                    onChangeText={setDiscount}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.inputLabel}>Stock Qty</Text>
                  <TextInput
                    style={styles.modalInput}
                    keyboardType="numeric"
                    placeholder="100"
                    placeholderTextColor="rgba(255,255,255,0.4)"
                    value={stock}
                    onChangeText={setStock}
                  />
                </View>
              </View>

              {/* Image Upload Pipeline */}
              <Text style={styles.inputLabel}>Product Image</Text>
              <ImageUploader
                value={image}
                onChangeImage={setImage}
                folder="products"
                presetKey="PRODUCT"
                label=""
                hint="Click to upload optimized product photo"
              />

              {/* Availability Status */}
              <Text style={styles.inputLabel}>Initial Availability</Text>
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
                {['Available', 'Out of Stock', 'Disabled'].map((st) => (
                  <TouchableOpacity
                    key={st}
                    style={[styles.availOptionChip, availability === st && styles.availOptionChipActive]}
                    onPress={() => setAvailability(st)}
                  >
                    <Text style={[styles.availOptionText, availability === st && styles.availOptionTextActive]}>{st}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* Description */}
              <Text style={styles.inputLabel}>Description / Notes (Optional)</Text>
              <TextInput
                style={[styles.modalInput, { height: 60 }]}
                multiline
                placeholder="Fresh ingredients, sourced locally"
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={description}
                onChangeText={setDescription}
              />

              {/* Save Button */}
              <TouchableOpacity
                style={[styles.modalSaveBtn, savingProduct && { opacity: 0.7 }]}
                onPress={handleSaveProduct}
                disabled={savingProduct}
                id="admin-save-product-modal-btn"
              >
                {savingProduct ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.modalSaveBtnText}>
                    {editingProduct ? 'Update Product' : 'Save & Publish Product'}
                  </Text>
                )}
              </TouchableOpacity>

              <View style={{ height: 30 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0B18',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: 12,
    backgroundColor: '#101124',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  title: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 15,
  },
  subTitle: {
    color: 'rgba(255, 255, 255, 0.55)',
    fontFamily: FontFamily.regular,
    fontSize: 10,
    marginTop: 2,
  },
  liveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: '#10B981',
  },
  liveBadgeText: {
    color: '#10B981',
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: Colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: BorderRadius.md,
  },
  addBtnText: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 12,
  },
  statsRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.base,
    paddingVertical: 10,
    backgroundColor: '#101124',
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  statCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 6,
    paddingVertical: 6,
    alignItems: 'center',
  },
  statNum: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  statLabel: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontFamily: FontFamily.medium,
    fontSize: 9,
    marginTop: 2,
  },
  searchSection: {
    paddingHorizontal: Spacing.base,
    paddingTop: 10,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: BorderRadius.md,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  searchInput: {
    flex: 1,
    color: '#fff',
    fontFamily: FontFamily.regular,
    fontSize: 12,
    padding: 0,
  },
  filterScroll: {
    maxHeight: 46,
    paddingVertical: 8,
  },
  filterContainer: {
    paddingHorizontal: Spacing.base,
    gap: 6,
    alignItems: 'center',
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  filterChipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  filterText: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontFamily: FontFamily.medium,
    fontSize: 11,
  },
  filterTextActive: {
    color: '#fff',
    fontFamily: FontFamily.bold,
  },
  listContent: {
    padding: Spacing.base,
    gap: 12,
    paddingBottom: 100,
  },
  productCard: {
    backgroundColor: '#121324',
    borderRadius: BorderRadius.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  typeBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    borderWidth: 1,
  },
  typeBadgeText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  availBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  availDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  availText: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  cardBody: {
    flexDirection: 'row',
    gap: 10,
  },
  productImg: {
    width: 65,
    height: 65,
    borderRadius: 8,
    backgroundColor: '#0F0F23',
  },
  productImgPlaceholder: {
    width: 65,
    height: 65,
    borderRadius: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productName: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  productMeta: {
    color: 'rgba(255, 255, 255, 0.55)',
    fontFamily: FontFamily.regular,
    fontSize: 10,
    marginTop: 2,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  productPrice: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  discountBadge: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 3,
  },
  discountText: {
    color: '#EF4444',
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  stockControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.05)',
  },
  stockLabel: {
    color: 'rgba(255, 255, 255, 0.7)',
    fontFamily: FontFamily.medium,
    fontSize: 10,
  },
  stockBtnGroup: {
    flexDirection: 'row',
    gap: 4,
  },
  stockMiniBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
  },
  stockMiniText: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontFamily: FontFamily.bold,
    fontSize: 9,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.06)',
    gap: 8,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 4,
  },
  actionBtnText: {
    color: '#fff',
    fontFamily: FontFamily.medium,
    fontSize: 10,
  },
  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 30,
    gap: 10,
  },
  loadingText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 12,
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 40,
    gap: 8,
  },
  emptyTitle: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 15,
  },
  emptySubtitle: {
    color: 'rgba(255, 255, 255, 0.5)',
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 12,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.85)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    backgroundColor: '#121324',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
    paddingBottom: 24,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  modalTitle: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 15,
  },
  modalBody: {
    padding: 16,
  },
  inputLabel: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontFamily: FontFamily.medium,
    fontSize: 11,
    marginBottom: 4,
  },
  modalInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 8,
    color: '#fff',
    padding: 10,
    fontFamily: FontFamily.regular,
    fontSize: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    marginBottom: 12,
  },
  typeSelectorRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
  },
  typeChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  typeChipActive: {
    backgroundColor: 'rgba(255, 107, 53, 0.2)',
    borderColor: Colors.primary,
  },
  typeChipText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontFamily: FontFamily.medium,
    fontSize: 11,
  },
  typeChipTextActive: {
    color: Colors.primary,
    fontFamily: FontFamily.bold,
  },
  catPresetPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    marginRight: 6,
  },
  catPresetPillActive: {
    backgroundColor: Colors.primary,
  },
  catPresetText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontSize: 10,
  },
  catPresetTextActive: {
    color: '#fff',
    fontFamily: FontFamily.bold,
  },
  availOptionChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    alignItems: 'center',
  },
  availOptionChipActive: {
    backgroundColor: Colors.primary,
  },
  availOptionText: {
    color: 'rgba(255, 255, 255, 0.6)',
    fontFamily: FontFamily.medium,
    fontSize: 11,
  },
  availOptionTextActive: {
    color: '#fff',
    fontFamily: FontFamily.bold,
  },
  modalSaveBtn: {
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    marginTop: 6,
  },
  modalSaveBtnText: {
    color: '#fff',
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
});
