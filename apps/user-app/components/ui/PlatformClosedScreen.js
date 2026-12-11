import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  Linking,
  ActivityIndicator,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import { usePlatformStatus } from '../../context/PlatformStatusContext';
import { SUPPORT_CONFIG } from '@fooddelivery/shared/constants/supportConfig';

export default function PlatformClosedScreen() {
  const {
    closedTitle,
    closedMessage,
    reopeningMessage,
    operatingHoursText,
    formattedOpeningTime,
    formattedClosingTime,
    countdownText,
    badgeText,
    badgeColor,
    currentTimeIST,
    windowProgressPct,
    reason,
    forceStatus,
    customer,
    refreshStatus,
  } = usePlatformStatus();

  const [isRefreshing, setIsRefreshing] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [liveCountdown, setLiveCountdown] = useState(countdownText || '');

  const displayTitle = customer?.title || closedTitle || (reason === 'MANUALLY_INACTIVE' ? 'NammaMayur is Temporarily Closed' : "We're Currently Closed");
  const displayMessage = customer?.message || closedMessage || 'We are currently unavailable. Please come back during our operating hours.';
  const displayReopen = customer?.reopeningMessage || reopeningMessage || (reason === 'SCHEDULE_CLOSED' ? `New orders will open at ${formattedOpeningTime || '7:00 AM'}.` : 'We will resume operations shortly.');
  const displayHours = operatingHoursText || `${formattedOpeningTime || '7:00 AM'} – ${formattedClosingTime || '12:00 AM'}`;

  const isMaintenance = reason === 'MANUALLY_INACTIVE' || forceStatus === 'FORCE_CLOSED';

  // Live timer tick for real-time countdown display
  useEffect(() => {
    setLiveCountdown(countdownText);
    const interval = setInterval(() => {
      if (typeof refreshStatus === 'function') {
        // Subtle local time refresh
        setLiveCountdown(countdownText);
      }
    }, 10000);
    return () => clearInterval(interval);
  }, [countdownText, refreshStatus]);

  const handleCall = () => {
    const phone = SUPPORT_CONFIG.helplineNumber || '+91 98765 00000';
    Linking.openURL(`tel:${phone}`).catch(() => {});
  };

  const handleWhatsApp = () => {
    const wa = SUPPORT_CONFIG.whatsappNumber || '+91 98765 00000';
    const cleanWa = wa.replace(/[^0-9]/g, '');
    const url = `https://wa.me/${cleanWa}?text=${encodeURIComponent('Hello NammaMayur Support, I have a query regarding platform availability.')}`;
    Linking.openURL(url).catch(() => {});
  };

  const handleEmail = () => {
    const email = SUPPORT_CONFIG.supportEmail || 'support@example.com';
    Linking.openURL(`mailto:${email}?subject=NammaMayur Platform Query`).catch(() => {});
  };

  const handleRefresh = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      if (typeof refreshStatus === 'function') {
        await refreshStatus();
      }
    } catch (e) {}
    setTimeout(() => {
      setIsRefreshing(false);
    }, 600);
  };

  return (
    <View style={styles.container} id="platform-closed-screen">
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* 1. Brand Header */}
        <View style={styles.brandHeader}>
          <View style={styles.brandBadge}>
            <View style={styles.greenPulseDot} />
            <Text style={styles.brandBadgeText}>NAMMAMAYUR</Text>
          </View>
          <Text style={styles.brandSub}>Delivery & Mobility Platform</Text>
        </View>

        {/* 2. Main Live Status Card */}
        <View style={styles.heroCard}>
          {/* Hero Icon with Ambient Glow */}
          <View style={[styles.iconWrapper, isMaintenance ? styles.iconWrapperMaintenance : styles.iconWrapperSchedule]}>
            <Ionicons
              name={isMaintenance ? 'build-outline' : 'moon-outline'}
              size={48}
              color={isMaintenance ? '#EF4444' : '#F59E0B'}
            />
          </View>

          {/* Status Badge */}
          <View style={[styles.statusChip, isMaintenance ? styles.statusChipMaintenance : styles.statusChipSchedule]}>
            <View style={[styles.statusDot, { backgroundColor: isMaintenance ? '#EF4444' : '#F59E0B' }]} />
            <Text style={[styles.statusChipText, { color: isMaintenance ? '#EF4444' : '#F59E0B' }]}>
              {badgeText || (isMaintenance ? 'TEMPORARILY CLOSED' : 'CURRENTLY CLOSED')}
            </Text>
          </View>

          {/* Admin Configured Title & Message */}
          <Text style={styles.title} id="platform-closed-title">{displayTitle}</Text>
          <Text style={styles.message} id="platform-closed-message">{displayMessage}</Text>

          {/* Live Countdown & Operating Window Visual */}
          <View style={styles.operatingWindowCard}>
            <View style={styles.windowHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="time-outline" size={16} color="#94A3B8" />
                <Text style={styles.windowHeaderLabel}>Operating Window</Text>
              </View>
              <Text style={styles.istTimeText}>IST Time: {currentTimeIST || 'India'}</Text>
            </View>

            {/* Operating Window Track Visualization */}
            <View style={styles.windowTrackContainer}>
              <View style={styles.timeMarker}>
                <Text style={styles.timeMarkerLabel}>{formattedOpeningTime || '7:00 AM'}</Text>
                <View style={[styles.timeMarkerDot, { backgroundColor: '#10B981' }]} />
              </View>

              <View style={styles.trackLineWrapper}>
                <View style={styles.trackLineBackground} />
                <View style={[styles.trackLineFill, { width: `${Math.max(5, Math.min(100, windowProgressPct || 0))}%` }]} />
              </View>

              <View style={styles.timeMarker}>
                <Text style={styles.timeMarkerLabel}>{formattedClosingTime || '12:00 AM'}</Text>
                <View style={[styles.timeMarkerDot, { backgroundColor: '#64748B' }]} />
              </View>
            </View>

            <View style={styles.windowDivider} />

            {/* Reopening & Live Countdown */}
            <View style={styles.countdownRow}>
              <Ionicons name="sparkles-outline" size={16} color={Colors.primaryLight || '#22C55E'} />
              <Text style={styles.countdownText}>
                {liveCountdown ? liveCountdown : displayReopen}
              </Text>
            </View>
          </View>

          {/* Check Availability Action Button */}
          <TouchableOpacity
            style={styles.refreshBtn}
            onPress={handleRefresh}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel="Check Platform Availability"
            id="platform-closed-refresh-btn"
          >
            {isRefreshing ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Ionicons name="refresh" size={16} color="#FFFFFF" />
                <Text style={styles.refreshBtnText}>Check Availability</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* 3. Interactive Customer Support & Help Desk */}
        <View style={styles.supportCard}>
          <Text style={styles.supportCardTitle}>Need Assistance or Have a Query?</Text>
          <Text style={styles.supportCardSub}>Our customer care desk and support helpline remain available.</Text>

          <View style={styles.actionsGrid}>
            <TouchableOpacity
              style={styles.actionBtnCall}
              onPress={handleCall}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Call Support Helpline"
              id="platform-closed-call-btn"
            >
              <Ionicons name="call" size={18} color="#FFFFFF" />
              <Text style={styles.actionBtnText}>Call Helpline</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionBtnWhatsApp}
              onPress={handleWhatsApp}
              activeOpacity={0.8}
              accessibilityRole="button"
              accessibilityLabel="Chat on WhatsApp Support"
              id="platform-closed-whatsapp-btn"
            >
              <Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" />
              <Text style={styles.actionBtnText}>WhatsApp</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.secondarySupportBtn}
            onPress={() => setShowSupportModal(true)}
            activeOpacity={0.8}
            id="platform-closed-support-info-btn"
          >
            <Ionicons name="help-circle-outline" size={18} color="#94A3B8" />
            <Text style={styles.secondarySupportBtnText}>Help Center, Policies & Support</Text>
          </TouchableOpacity>
        </View>

        {/* 4. Footer info */}
        <View style={styles.footer}>
          <Text style={styles.footerText}>
            NammaMayur · Food, Grocery, Meat, Shops, Rides & Express Delivery
          </Text>
        </View>
      </ScrollView>

      {/* Embedded Support Info Modal */}
      <Modal
        visible={showSupportModal}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setShowSupportModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="headset" size={20} color={Colors.primaryLight || '#22C55E'} />
                <Text style={styles.modalTitle}>NammaMayur Help & Policies</Text>
              </View>
              <TouchableOpacity onPress={() => setShowSupportModal(false)}>
                <Ionicons name="close-circle" size={24} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ padding: Spacing.base || 16 }}>
              <View style={styles.modalCard}>
                <Text style={styles.modalCardTitle}>Customer Care Channels</Text>
                <Text style={styles.modalCardText}>• 24/7 Helpline: +91 99808 38188</Text>
                <Text style={styles.modalCardText}>• WhatsApp Support: +91 99808 38188</Text>
                <Text style={styles.modalCardText}>• Official Email: support@example.com</Text>
                <Text style={styles.modalCardText}>• Daily Hours: {displayHours} IST</Text>
              </View>

              <View style={styles.modalCard}>
                <Text style={styles.modalCardTitle}>Order Fulfillment & Policy Notice</Text>
                <Text style={styles.modalCardText}>• New orders and ride bookings are accepted only during active operating hours.</Text>
                <Text style={styles.modalCardText}>• Your active cart items and saved addresses remain safely preserved.</Text>
                <Text style={styles.modalCardText}>• All past order invoices and payment records are accessible in your profile.</Text>
              </View>

              <TouchableOpacity
                style={[styles.actionBtnCall, { marginTop: 8, marginBottom: 20 }]}
                onPress={handleEmail}
              >
                <Ionicons name="mail-outline" size={18} color="#FFFFFF" />
                <Text style={styles.actionBtnText}>Send an Email to Support</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0F19',
    width: '100%',
    height: '100%',
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: Spacing.lg || 20,
    paddingVertical: 36,
    maxWidth: 540,
    alignSelf: 'center',
    width: '100%',
  },
  brandHeader: {
    alignItems: 'center',
    marginBottom: 20,
  },
  brandBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(34, 197, 94, 0.12)',
    borderColor: 'rgba(34, 197, 94, 0.3)',
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
  },
  greenPulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  brandBadgeText: {
    color: '#22C55E',
    fontFamily: FontFamily.bold,
    fontSize: 13,
    letterSpacing: 1.5,
  },
  brandSub: {
    color: '#94A3B8',
    fontSize: 12,
    fontFamily: FontFamily.medium,
    marginTop: 6,
  },
  heroCard: {
    backgroundColor: '#131D31',
    borderRadius: 22,
    padding: 22,
    width: '100%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 16,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 10px 36px rgba(0, 0, 0, 0.45)' }
      : { elevation: 8 }),
  },
  iconWrapper: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  iconWrapperSchedule: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderColor: 'rgba(245, 158, 11, 0.3)',
    borderWidth: 1.5,
  },
  iconWrapperMaintenance: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    borderColor: 'rgba(239, 68, 68, 0.3)',
    borderWidth: 1.5,
  },
  statusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 14,
    marginBottom: 12,
  },
  statusChipSchedule: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
  },
  statusChipMaintenance: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
  },
  statusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  statusChipText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    letterSpacing: 0.5,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 21,
    fontFamily: FontFamily.bold,
    textAlign: 'center',
    marginBottom: 8,
    lineHeight: 28,
  },
  message: {
    color: '#CBD5E1',
    fontSize: 14,
    fontFamily: FontFamily.regular,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 18,
  },
  operatingWindowCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    borderRadius: 16,
    padding: 16,
    width: '100%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.07)',
    marginBottom: 16,
  },
  windowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  windowHeaderLabel: {
    color: '#94A3B8',
    fontSize: 12,
    fontFamily: FontFamily.medium,
  },
  istTimeText: {
    color: '#64748B',
    fontSize: 11,
    fontFamily: FontFamily.regular,
  },
  windowTrackContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 4,
  },
  timeMarker: {
    alignItems: 'center',
    gap: 4,
  },
  timeMarkerLabel: {
    color: '#F8FAFC',
    fontSize: 12,
    fontFamily: FontFamily.bold,
  },
  timeMarkerDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  trackLineWrapper: {
    flex: 1,
    height: 4,
    marginHorizontal: 12,
    justifyContent: 'center',
  },
  trackLineBackground: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  trackLineFill: {
    height: 4,
    borderRadius: 2,
    backgroundColor: '#10B981',
  },
  windowDivider: {
    width: '100%',
    height: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    marginVertical: 10,
  },
  countdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  countdownText: {
    color: Colors.primaryLight || '#22C55E',
    fontSize: 13,
    fontFamily: FontFamily.semiBold,
    textAlign: 'center',
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 12,
    width: '100%',
    minHeight: 44,
  },
  refreshBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: FontFamily.semiBold,
  },
  supportCard: {
    backgroundColor: '#131D31',
    borderRadius: 18,
    padding: 18,
    width: '100%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 16,
  },
  supportCardTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontFamily: FontFamily.bold,
    marginBottom: 4,
  },
  supportCardSub: {
    color: '#94A3B8',
    fontSize: 12,
    fontFamily: FontFamily.regular,
    marginBottom: 14,
  },
  actionsGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  actionBtnCall: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#15803D',
    paddingVertical: 12,
    borderRadius: 12,
    minHeight: 44,
  },
  actionBtnWhatsApp: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#25D366',
    paddingVertical: 12,
    borderRadius: 12,
    minHeight: 44,
  },
  actionBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontFamily: FontFamily.bold,
  },
  secondarySupportBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    paddingVertical: 12,
    borderRadius: 12,
    marginTop: 4,
    minHeight: 44,
  },
  secondarySupportBtnText: {
    color: '#94A3B8',
    fontSize: 12,
    fontFamily: FontFamily.medium,
  },
  footer: {
    marginTop: 6,
    alignItems: 'center',
  },
  footerText: {
    color: '#64748B',
    fontSize: 11,
    fontFamily: FontFamily.regular,
    textAlign: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#131D31',
    borderRadius: 20,
    width: '100%',
    maxWidth: 480,
    maxHeight: '85%',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base || 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  modalTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontFamily: FontFamily.bold,
  },
  modalCard: {
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
  },
  modalCardTitle: {
    color: '#22C55E',
    fontSize: 13,
    fontFamily: FontFamily.bold,
    marginBottom: 8,
  },
  modalCardText: {
    color: '#CBD5E1',
    fontSize: 12,
    fontFamily: FontFamily.regular,
    lineHeight: 18,
    marginBottom: 4,
  },
});
