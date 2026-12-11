import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image, Dimensions, ActivityIndicator,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import { Toast } from '../../components/ui/Toast';
import { getClassifiedById } from '@fooddelivery/shared/services/classifiedService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

const { width } = Dimensions.get('window');

export default function ClassifiedDetailScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams();
  const [currentImage, setCurrentImage] = useState(0);
  const [showEnquireModal, setShowEnquireModal] = useState(false);
  const [business, setBusiness] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadDetails = async () => {
      try {
        const item = await getClassifiedById(params.id);
        if (item) {
          setBusiness({
            id: item.id,
            name: item.title,
            category: 'Classified Listing',
            rating: item.rating || 4.8,
            reviewCount: item.reviewCount || 24,
            description: item.description,
            phone: item.contactInfo || '9876543210',
            whatsapp: item.contactInfo || '9876543210',
            email: item.email || 'seller@fooddelivery.com',
            address: item.address || 'Koramangala, Bangalore',
            timings: item.timings || 'Mon-Sun: 9 AM - 9 PM',
            services: item.services || ['Verified Seller', 'Quality Vetted', 'Local Delivery available'],
            images: item.images && item.images.length > 0 ? item.images : ['https://images.unsplash.com/photo-1549317661-bd32c8ce0db2?w=500'],
            isVerified: true,
            yearsInBusiness: item.yearsInBusiness || 2,
            price: item.price
          });
        }
      } catch (err) {
        console.error('Error fetching classified details:', err);
      } finally {
        setLoading(false);
      }
    };
    if (params.id) {
      loadDetails();
    }
  }, [params.id]);

  if (loading) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color={Colors.primary} />
        <Text style={{ marginTop: 12, color: colors.textSecondary, fontFamily: FontFamily.medium }}>Loading details...</Text>
      </View>
    );
  }

  if (!business) {
    return (
      <View style={[styles.container, { backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }]}>
        <Ionicons name="alert-circle-outline" size={64} color={Colors.error} />
        <Text style={{ marginTop: 12, color: colors.text, fontFamily: FontFamily.bold, fontSize: FontSize.lg }}>Listing Not Found</Text>
        <TouchableOpacity onPress={() => safeGoBack(router, '/classifieds')} style={{ marginTop: Spacing.md, backgroundColor: Colors.primary, paddingHorizontal: 20, paddingVertical: 10, borderRadius: BorderRadius.md }}>
          <Text style={{ color: '#fff', fontFamily: FontFamily.bold }}>Go Back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Image Carousel */}
        <View style={styles.imageCarousel}>
          <ScrollView
            horizontal pagingEnabled showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => setCurrentImage(Math.round(e.nativeEvent.contentOffset.x / width))}
          >
            {business.images.map((img, i) => (
              <Image key={i} source={{ uri: img }} style={styles.carouselImage} resizeMode="cover" />
            ))}
          </ScrollView>
          {/* Back button */}
          <SafeAreaView edges={['top']} style={styles.imageOverlay}>
            <TouchableOpacity
              onPress={() => safeGoBack(router, '/classifieds')}
              style={styles.imageBackBtn}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              id="classified-detail-back-btn"
            >
              <Ionicons name="arrow-back" size={22} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => Toast.success('Share link copied!')} style={styles.imageShareBtn}>
              <Ionicons name="share-outline" size={22} color="#fff" />
            </TouchableOpacity>
          </SafeAreaView>
          {/* Image dots */}
          <View style={styles.imageDots}>
            {business.images.map((_, i) => (
              <View key={i} style={[styles.imageDot, i === currentImage && styles.imageDotActive]} />
            ))}
          </View>
        </View>

        {/* Business Info */}
        <View style={[styles.infoCard, { backgroundColor: colors.card }]}>
          <View style={styles.infoHeader}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={[styles.businessName, { color: colors.text }]}>{business.name}</Text>
                {business.isVerified && <Ionicons name="checkmark-circle" size={18} color={Colors.primary} />}
              </View>
              <Text style={[styles.businessCategory, { color: colors.textSecondary }]}>{business.category}</Text>
              {business.price && (
                <Text style={{ color: Colors.success, fontFamily: FontFamily.bold, fontSize: FontSize.lg, marginTop: 4 }}>
                  ₹{business.price.toLocaleString('en-IN')}
                </Text>
              )}
            </View>
            <View style={styles.ratingBadge}>
              <Ionicons name="star" size={14} color={Colors.warning} />
              <Text style={styles.ratingText}>{business.rating}</Text>
              <Text style={[styles.ratingCount, { color: colors.textSecondary }]}>({business.reviewCount})</Text>
            </View>
          </View>


          <Text style={[styles.description, { color: colors.textSecondary }]}>{business.description}</Text>

          <View style={styles.infoStats}>
            <View style={styles.infoStatItem}>
              <Text style={styles.infoStatValue}>{business.yearsInBusiness}+</Text>
              <Text style={[styles.infoStatLabel, { color: colors.textSecondary }]}>Years</Text>
            </View>
            <View style={styles.infoStatDivider} />
            <View style={styles.infoStatItem}>
              <Text style={styles.infoStatValue}>{business.reviewCount}</Text>
              <Text style={[styles.infoStatLabel, { color: colors.textSecondary }]}>Reviews</Text>
            </View>
            <View style={styles.infoStatDivider} />
            <View style={styles.infoStatItem}>
              <Text style={styles.infoStatValue}>{business.rating}⭐</Text>
              <Text style={[styles.infoStatLabel, { color: colors.textSecondary }]}>Rating</Text>
            </View>
          </View>
        </View>

        {/* Contact Info */}
        <View style={[styles.contactCard, { backgroundColor: colors.card }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>📞 Contact Information</Text>
          {[
            { icon: 'call', label: business.phone, color: Colors.success },
            { icon: 'logo-whatsapp', label: `WhatsApp: ${business.whatsapp}`, color: '#25D366' },
            { icon: 'mail', label: business.email, color: Colors.primary },
            { icon: 'location', label: business.address, color: Colors.error },
            { icon: 'time', label: business.timings, color: Colors.warning },
          ].map((item, i) => (
            <View key={i} style={[styles.contactRow, { borderBottomColor: colors.border }]}>
              <View style={[styles.contactIcon, { backgroundColor: item.color + '15' }]}>
                <Ionicons name={item.icon} size={16} color={item.color} />
              </View>
              <Text style={[styles.contactText, { color: colors.textSecondary }]} numberOfLines={2}>{item.label}</Text>
            </View>
          ))}
        </View>

        {/* Services */}
        <View style={[styles.servicesCard, { backgroundColor: colors.card }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>🛠️ Services Offered</Text>
          <View style={styles.servicesGrid}>
            {business.services.map((service, i) => (
              <View key={i} style={[styles.serviceChip, { backgroundColor: Colors.primary + '12', borderColor: Colors.primary + '30' }]}>
                <Ionicons name="checkmark-circle" size={14} color={Colors.primary} />
                <Text style={styles.serviceText}>{service}</Text>
              </View>
            ))}
          </View>
        </View>

        {/* Map Placeholder */}
        <View style={[styles.mapCard, { backgroundColor: colors.card }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>📍 Location</Text>
          <View style={styles.mapPlaceholder}>
            <Text style={{ fontSize: 40 }}>🗺️</Text>
            <Text style={[{ fontFamily: FontFamily.medium, fontSize: FontSize.sm, marginTop: 8 }, { color: colors.textSecondary }]}>
              {business.address}
            </Text>
          </View>
        </View>

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Action Buttons */}
      <View style={[styles.footer, { backgroundColor: colors.card }]}>
        <TouchableOpacity onPress={() => Toast.success('Opening WhatsApp...')} style={[styles.footerBtn, { backgroundColor: '#25D366' }]}>
          <Ionicons name="logo-whatsapp" size={20} color="#fff" />
          <Text style={styles.footerBtnText}>WhatsApp</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => Toast.success('Calling...')} style={[styles.footerBtn, { backgroundColor: Colors.success }]}>
          <Ionicons name="call" size={20} color="#fff" />
          <Text style={styles.footerBtnText}>Call Now</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => Toast.success('Enquiry sent!')} style={[styles.footerBtnPrimary]}>
          <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.footerBtnPrimaryGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
            <Ionicons name="chatbubble-outline" size={20} color="#fff" />
            <Text style={styles.footerBtnText}>Enquire</Text>
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  imageCarousel: { height: 280, position: 'relative' },
  carouselImage: { width, height: 280 },
  imageOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0,
    flexDirection: 'row', justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
  },
  imageBackBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center',
  },
  imageShareBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center',
  },
  imageDots: {
    position: 'absolute', bottom: 12, left: 0, right: 0,
    flexDirection: 'row', justifyContent: 'center', gap: 6,
  },
  imageDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  imageDotActive: { width: 18, backgroundColor: '#fff' },
  infoCard: {
    marginHorizontal: Spacing.base, marginTop: -20, borderRadius: BorderRadius.xl,
    padding: Spacing.base, ...Shadow.lg, marginBottom: Spacing.sm,
  },
  infoHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: Spacing.sm },
  businessName: { fontFamily: FontFamily.bold, fontSize: FontSize.xl },
  businessCategory: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, marginTop: 2 },
  ratingBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: Colors.warning + '20', paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  ratingText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.text },
  ratingCount: { fontFamily: FontFamily.regular, fontSize: FontSize.xs },
  description: {
    fontFamily: FontFamily.regular, fontSize: FontSize.md, lineHeight: 22,
    marginBottom: Spacing.md,
  },
  infoStats: { flexDirection: 'row', justifyContent: 'space-around', paddingTop: Spacing.sm, borderTopWidth: 1, borderTopColor: Colors.border },
  infoStatItem: { alignItems: 'center' },
  infoStatValue: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: Colors.primary },
  infoStatLabel: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, marginTop: 2 },
  infoStatDivider: { width: 1, backgroundColor: Colors.border },
  contactCard: {
    marginHorizontal: Spacing.base, borderRadius: BorderRadius.lg,
    padding: Spacing.base, ...Shadow.sm, marginBottom: Spacing.sm,
  },
  sectionTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, marginBottom: Spacing.md },
  contactRow: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    paddingVertical: 10, borderBottomWidth: 1,
  },
  contactIcon: { width: 34, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  contactText: { flex: 1, fontFamily: FontFamily.regular, fontSize: FontSize.sm, lineHeight: 20 },
  servicesCard: {
    marginHorizontal: Spacing.base, borderRadius: BorderRadius.lg,
    padding: Spacing.base, ...Shadow.sm, marginBottom: Spacing.sm,
  },
  servicesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  serviceChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: BorderRadius.full, borderWidth: 1,
  },
  serviceText: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.primary },
  mapCard: {
    marginHorizontal: Spacing.base, borderRadius: BorderRadius.lg,
    padding: Spacing.base, ...Shadow.sm,
  },
  mapPlaceholder: {
    height: 120, borderRadius: BorderRadius.md,
    backgroundColor: Colors.background, alignItems: 'center', justifyContent: 'center',
  },
  footer: {
    flexDirection: 'row', gap: 10,
    paddingHorizontal: Spacing.base, paddingVertical: Spacing.md,
    ...Shadow.xl, borderTopWidth: 1, borderTopColor: Colors.border,
  },
  footerBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: 12, borderRadius: BorderRadius.md,
  },
  footerBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#fff' },
  footerBtnPrimary: { flex: 1, borderRadius: BorderRadius.md, overflow: 'hidden' },
  footerBtnPrimaryGradient: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: 12,
  },
});
