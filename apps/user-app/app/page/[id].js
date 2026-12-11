import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Linking,
  Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { FontFamily, FontSize, Spacing, BorderRadius, Colors, Shadow } from '../../constants/theme';
import { Toast } from '../../components/ui/Toast';
import ErrorSupportScreen from '../../components/ui/ErrorSupportScreen';
import { SUPPORT_CONFIG } from '@fooddelivery/shared/constants/supportConfig';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import Haptics from '../../utils/haptics.js';
import ReferralView from '../../components/ReferralView';

const FAQ_DATA = [
  {
    q: 'How does NammaMayur delivery work?',
    a: 'NammaMayur connects you directly with neighborhood restaurants, local grocery shops, verified service providers, and riders for rapid on-demand delivery.',
  },
  {
    q: 'How do I track my active order?',
    a: 'Go to the "My Orders" tab or tap the live tracking banner on the Home screen to view your rider’s real-time progress from store to your doorstep.',
  },
  {
    q: 'How does Custom Grocery Shopping work?',
    a: 'Enter or upload your custom shopping list in the "Grocery" section. Our local rider visits your chosen neighborhood stores, purchases the exact items, and delivers them directly to you.',
  },
  {
    q: 'How do I book a Taxi, Auto or Bike ride?',
    a: 'Open the "Rides" tab from the bottom navigation or tap "Taxi & Rides" on the Home screen, enter your pickup and drop locations, choose your vehicle, and confirm.',
  },
  {
    q: 'What payment methods are supported?',
    a: 'We support Manual UPI Payment (scan QR & pay with any UPI app) and Cash on Delivery (COD).',
  },
  {
    q: 'What is the delivery charge policy?',
    a: 'Standard local delivery is ₹35. Orders above ₹300 or orders using special promo codes (like FREEDEL) receive 100% Free Delivery.',
  },
];

const POLICIES = {
  terms: {
    title: 'Terms & Conditions',
    subtitle: 'Platform Usage Agreement',
    icon: 'document-text-outline',
    sections: [
      { heading: '1. Platform Overview', content: 'NammaMayur is a hyper-local multi-service platform operating in Rabkavi-Banhatti and surrounding areas, facilitating food delivery, grocery requests, classifieds, and taxi/ride dispatch.' },
      { heading: '2. User Accounts', content: 'You are responsible for maintaining the confidentiality of your 4-digit PIN and mobile authentication credentials.' },
      { heading: '3. Order Placement & Fulfillment', content: 'All restaurant menu prices, availability, and delivery estimates are maintained directly with verified local merchant partners.' },
      { heading: '4. Cancellations', content: 'Orders may be cancelled before merchant preparation begins. Once food preparation has commenced, cancellations may incur merchant costs.' },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    subtitle: 'Data Protection & Security',
    icon: 'shield-checkmark-outline',
    sections: [
      { heading: '1. Information We Collect', content: 'We collect your mobile number, delivery addresses, order history, and device GPS coordinates solely to fulfill delivery and ride services.' },
      { heading: '2. Security', content: 'Account PINs are secured using PBKDF2 hashing with unique cryptographic salts. We never store plaintext passwords or payment card secrets.' },
      { heading: '3. Location Data', content: 'GPS location is accessed exclusively upon your explicit permission to autofill your delivery destination and calculate travel distance.' },
    ],
  },
  refund: {
    title: 'Refund Policy',
    subtitle: 'Customer Protection & Returns',
    icon: 'card-outline',
    sections: [
      { heading: '1. Eligibility for Refunds', content: 'Refunds are provided in cases of incorrect items, missing items, damaged food packages, or delivery cancellations prior to dispatch.' },
      { heading: '2. Processing Timeline', content: 'UPI refunds are credited back to your original bank account within 2 to 24 hours.' },
      { heading: '3. Quality Issues', content: 'If you encounter any issues with item quality, report it via Customer Care within 2 hours of delivery for immediate resolution.' },
    ],
  },
  'delivery-policy': {
    title: 'Delivery Policy',
    subtitle: 'Logistics & Timelines',
    icon: 'bicycle-outline',
    sections: [
      { heading: '1. Delivery Radius & Timelines', content: 'We service the entire Rabkavi-Banhatti municipal region with average delivery times ranging from 25 to 40 minutes depending on kitchen prep time.' },
      { heading: '2. Contactless Delivery', content: 'You can choose "Leave at door" or "Ring doorbell" instructions during checkout for safe, contactless handover.' },
      { heading: '3. Inclement Weather', content: 'During peak rain or festival traffic, estimated delivery times may be slightly extended to ensure rider safety.' },
    ],
  },
  about: {
    title: 'About Us',
    subtitle: 'Connecting Our Town Locally',
    icon: 'information-circle-outline',
    sections: [
      { heading: 'Our Mission', content: 'NammaMayur was built to empower local neighborhood businesses in Rabkavi-Banhatti, bringing world-class food delivery, personal grocery shopping, local classifieds, and taxi mobility to everyone.' },
      { heading: 'Local Merchants First', content: 'We charge zero predatory commissions to our partner restaurants and stores, ensuring fair earnings for vendors and honest pricing for consumers.' },
      { heading: 'Dedicated Fleet', content: 'Our community riders and drivers are verified local residents committed to speedy and polite service.' },
    ],
  },
};

export default function GenericPageScreen() {
  const { id } = useLocalSearchParams();
  const { user } = useAuth();
  const { colors } = useTheme();
  const [expandedFaq, setExpandedFaq] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  const pageId = (id || '').toLowerCase();
  const policyConfig = POLICIES[pageId] || (pageId === 'privacy-policy' ? POLICIES['privacy'] : null);
  const isKnownPage = !!policyConfig || [
    'contact', 'support', 'help', 'help-support', 'faq',
    'favourites', 'terms', 'privacy',
    'privacy-policy', 'refund', 'delivery-policy', 'about'
  ].includes(pageId);

  if (!isKnownPage) {
    return (
      <ErrorSupportScreen
        title="Page Not Found"
        message="The information page you are looking for does not exist or has been moved."
        errorCode="404_PAGE_NOT_FOUND"
        icon="document-outline"
        onHome={() => router.replace('/(tabs)/account')}
        onBack={() => safeGoBack(router, '/(tabs)/account')}
      />
    );
  }

  const title = policyConfig?.title || (id || '')
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

  const handleCall = () => {
    Linking.openURL(SUPPORT_CONFIG.telUrl);
  };

  const handleWhatsApp = () => {
    Linking.openURL(SUPPORT_CONFIG.whatsappUrl);
  };

  const handleEmail = () => {
    Linking.openURL(SUPPORT_CONFIG.mailtoUrl);
  };

  const handleCopyReferral = () => {
    const code = user?.uid ? `MAYUR${user.uid.slice(-4).toUpperCase()}` : 'MAYUR2026';
    setCopiedCode(true);
    Toast.success(`Referral code "${code}" copied!`);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setTimeout(() => setCopiedCode(false), 3000);
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Top Header */}
      <View style={[styles.header, { backgroundColor: colors.card }, Shadow.sm]}>
        <TouchableOpacity
          onPress={() => safeGoBack(router, '/(tabs)/account')}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          id="page-back-btn"
        >
          <Ionicons name="arrow-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>{title}</Text>
        <TouchableOpacity
          onPress={() => router.replace('/(tabs)')}
          style={{ padding: 4 }}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go to Home"
          id="page-home-btn"
        >
          <Ionicons name="home-outline" size={20} color={colors.text} />
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* 1. CUSTOMER SERVICE & SUPPORT */}
        {(pageId === 'contact' || pageId === 'support' || pageId === 'help' || pageId === 'help-support') && (
          <View style={{ gap: Spacing.base }}>
            <View style={[styles.card, { backgroundColor: colors.card }, Shadow.sm]}>
              <View style={styles.cardHeader}>
                <View style={styles.headsetIconWrap}>
                  <Ionicons name="headset" size={26} color="#15803D" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.cardTitle, { color: colors.text }]}>NammaMayur Customer Care</Text>
                  <Text style={styles.cardSub}>We are here to assist you 7 days a week (7 AM - 11 PM)</Text>
                </View>
              </View>

              <View style={styles.actionGrid}>
                <TouchableOpacity onPress={handleCall} style={styles.contactActionBtn} activeOpacity={0.8}>
                  <View style={[styles.actionIconWrap, { backgroundColor: 'rgba(21,128,61,0.12)' }]}>
                    <Ionicons name="call" size={22} color="#15803D" />
                  </View>
                  <Text style={styles.actionBtnLabel}>Call Helpline</Text>
                  <Text style={styles.actionBtnSub}>{SUPPORT_CONFIG.displayPhone}</Text>
                </TouchableOpacity>

                <TouchableOpacity onPress={handleWhatsApp} style={styles.contactActionBtn} activeOpacity={0.8}>
                  <View style={[styles.actionIconWrap, { backgroundColor: 'rgba(37,211,102,0.15)' }]}>
                    <Ionicons name="logo-whatsapp" size={22} color="#25D366" />
                  </View>
                  <Text style={styles.actionBtnLabel}>WhatsApp Chat</Text>
                  <Text style={styles.actionBtnSub}>Instant Reply</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity onPress={handleEmail} style={[styles.emailRow, { borderColor: colors.border }]} activeOpacity={0.7}>
                <Ionicons name="mail-outline" size={20} color="#15803D" />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.emailLabel, { color: colors.text }]}>Email Support</Text>
                  <Text style={styles.emailSub}>{SUPPORT_CONFIG.email}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {/* Quick FAQs */}
            <View style={[styles.card, { backgroundColor: colors.card }, Shadow.sm]}>
              <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 12 }]}>Common Questions</Text>
              {FAQ_DATA.slice(0, 3).map((item, idx) => (
                <View key={idx} style={[styles.faqItem, { borderBottomColor: colors.border }]}>
                  <Text style={[styles.faqQuestion, { color: colors.text }]}>{item.q}</Text>
                  <Text style={styles.faqAnswer}>{item.a}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* 2. FAQ PAGE */}
        {pageId === 'faq' && (
          <View style={[styles.card, { backgroundColor: colors.card }, Shadow.sm]}>
            <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 16 }]}>
              Frequently Asked Questions
            </Text>
            {FAQ_DATA.map((item, idx) => {
              const isExpanded = expandedFaq === idx;
              return (
                <TouchableOpacity
                  key={idx}
                  onPress={() => setExpandedFaq(isExpanded ? null : idx)}
                  style={[styles.faqItem, { borderBottomColor: colors.border }]}
                  activeOpacity={0.8}
                >
                  <View style={styles.faqHeader}>
                    <Text style={[styles.faqQuestion, { color: colors.text, flex: 1 }]}>{item.q}</Text>
                    <Ionicons
                      name={isExpanded ? 'chevron-up' : 'chevron-down'}
                      size={18}
                      color="#15803D"
                    />
                  </View>
                  {isExpanded && <Text style={styles.faqAnswer}>{item.a}</Text>}
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {/* 3. REFER A FRIEND */}
        {(pageId === 'refer' || pageId === 'referral') && (
          <ReferralView />
        )}

        {/* 4. MY FAVOURITES */}
        {pageId === 'favourites' && (
          <View style={[styles.card, { backgroundColor: colors.card }, Shadow.sm]}>
            <View style={styles.favouritesEmpty}>
              <Ionicons name="heart-outline" size={54} color="#15803D" />
              <Text style={[styles.favouritesEmptyTitle, { color: colors.text }]}>No Favourites Saved</Text>
              <Text style={styles.favouritesEmptySub}>
                Tap the heart icon on any restaurant or dish to quickly re-order them from here.
              </Text>
              <TouchableOpacity
                onPress={() => router.replace('/restaurants')}
                style={styles.browseFavsBtn}
              >
                <Text style={styles.browseFavsBtnText}>Explore Restaurants</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* 5. LEGAL POLICIES & ABOUT US */}
        {policyConfig && (
          <View style={[styles.card, { backgroundColor: colors.card }, Shadow.sm]}>
            <View style={styles.genericHeader}>
              <View style={styles.policyIconCircle}>
                <Ionicons name={policyConfig.icon || 'shield-checkmark-outline'} size={28} color="#15803D" />
              </View>
              <Text style={[styles.cardTitle, { color: colors.text, marginTop: 8 }]}>{policyConfig.title}</Text>
              <Text style={styles.cardSub}>{policyConfig.subtitle}</Text>
            </View>

            <View style={{ gap: 14, marginTop: 16 }}>
              {policyConfig.sections.map((sec, i) => (
                <View key={i} style={styles.policySection}>
                  <Text style={[styles.policyHeading, { color: colors.text }]}>{sec.heading}</Text>
                  <Text style={[styles.bodyText, { color: colors.textSecondary }]}>{sec.content}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
  },
  backBtn: { padding: 4 },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.md },
  scrollContent: { padding: Spacing.base },
  card: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: Spacing.md },
  headsetIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base },
  cardSub: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: '#6B7280', marginTop: 2 },
  actionGrid: { flexDirection: 'row', gap: 12, marginBottom: Spacing.md },
  contactActionBtn: {
    flex: 1,
    backgroundColor: '#F8FAF8',
    borderRadius: BorderRadius.md,
    padding: Spacing.md,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  actionIconWrap: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  actionBtnLabel: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: '#1F2937' },
  actionBtnSub: { fontFamily: FontFamily.medium, fontSize: 10, color: '#15803D', marginTop: 2 },
  emailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  emailLabel: { fontFamily: FontFamily.bold, fontSize: FontSize.xs },
  emailSub: { fontFamily: FontFamily.regular, fontSize: 11, color: '#6B7280' },
  faqItem: { paddingVertical: 12, borderBottomWidth: 1 },
  faqHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  faqQuestion: { fontFamily: FontFamily.semiBold, fontSize: FontSize.xs, lineHeight: 18 },
  faqAnswer: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: '#6B7280', marginTop: 6, lineHeight: 18 },
  genericHeader: { alignItems: 'center', paddingVertical: 8 },
  policyIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  policySection: {
    gap: 4,
  },
  policyHeading: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
  },
  bodyText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, lineHeight: 18 },

  // Refer styles
  referCard: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
    alignItems: 'center',
  },
  referGiftEmoji: { fontSize: 44, marginBottom: 8 },
  referTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#FFFFFF', textAlign: 'center' },
  referDesc: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.9)', textAlign: 'center', marginTop: 6, lineHeight: 18 },
  referCodeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 12,
    marginTop: 16,
  },
  referCodeText: { fontFamily: FontFamily.bold, fontSize: FontSize.md, color: '#15803D', letterSpacing: 1 },
  referCopyBtn: { backgroundColor: '#DCFCE7', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 },
  referCopyText: { fontFamily: FontFamily.bold, fontSize: 11, color: '#15803D' },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  stepCircle: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#DCFCE7', alignItems: 'center', justifyContent: 'center' },
  stepNumber: { fontFamily: FontFamily.bold, fontSize: 11, color: '#15803D' },
  stepTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.xs },
  stepDesc: { fontFamily: FontFamily.regular, fontSize: 11, color: '#6B7280', marginTop: 1 },

  // Favourites styles
  favouritesEmpty: { alignItems: 'center', paddingVertical: 28, gap: 8 },
  favouritesEmptyTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.md },
  favouritesEmptySub: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: '#6B7280', textAlign: 'center', maxWidth: 260, lineHeight: 18 },
  browseFavsBtn: { backgroundColor: '#15803D', paddingHorizontal: 16, paddingVertical: 10, borderRadius: 8, marginTop: 10 },
  browseFavsBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: '#FFFFFF' },
});
