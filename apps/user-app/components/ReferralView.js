import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Platform,
  Share,
  ActivityIndicator,
  Clipboard,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { FontFamily, FontSize, Spacing, BorderRadius, Colors, Shadow } from '../constants/theme';
import { Toast } from './ui/Toast';
import Haptics from '../utils/haptics.js';
import {
  getOrCreateUserReferralCode,
  listenToUserReferrals,
  REFERRAL_CONFIG,
} from '@fooddelivery/shared/services/referralService';

export default function ReferralView() {
  const { user } = useAuth();
  const { colors } = useTheme();

  const [referralCode, setReferralCode] = useState(user?.referralCode || '');
  const [loadingCode, setLoadingCode] = useState(!user?.referralCode);
  const [copiedCode, setCopiedCode] = useState(false);
  const [referrals, setReferrals] = useState([]);
  const [loadingReferrals, setLoadingReferrals] = useState(true);

  // Fetch or generate stable unique referral code for user
  useEffect(() => {
    let isMounted = true;
    if (user?.uid) {
      if (user.referralCode) {
        setReferralCode(user.referralCode);
        setLoadingCode(false);
      } else {
        setLoadingCode(true);
        getOrCreateUserReferralCode(user)
          .then((code) => {
            if (isMounted && code) {
              setReferralCode(code);
            }
          })
          .catch((err) => console.warn('[ReferralView] Code fetch notice:', err?.message))
          .finally(() => {
            if (isMounted) setLoadingCode(false);
          });
      }
    } else {
      setLoadingCode(false);
    }
    return () => {
      isMounted = false;
    };
  }, [user?.uid, user?.referralCode]);

  // Real-time listener for friends who used user's referral code
  useEffect(() => {
    if (!user?.uid) {
      setReferrals([]);
      setLoadingReferrals(false);
      return;
    }

    setLoadingReferrals(true);
    const unsubscribe = listenToUserReferrals(user.uid, (items) => {
      setReferrals(items || []);
      setLoadingReferrals(false);
    });

    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [user?.uid]);

  const activeCode = referralCode || (user?.uid ? `MAYUR${user.uid.slice(-5).toUpperCase()}` : '');
  const shareMessage = `Join NammaMayur using my referral code ${activeCode} and get rewarded when you complete your first eligible order! Download now: https://example.com`;

  // Safe clipboard helper across Web and Android/iOS
  const copyTextToClipboard = async (text) => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    if (Clipboard && typeof Clipboard.setString === 'function') {
      Clipboard.setString(text);
      return true;
    }
    return false;
  };

  // Real Copy to Clipboard
  const handleCopyCode = async () => {
    if (!activeCode) {
      Toast.warn('Referral code not ready yet.');
      return;
    }
    try {
      await copyTextToClipboard(activeCode);
      setCopiedCode(true);
      Toast.success(`Referral code "${activeCode}" copied!`);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTimeout(() => setCopiedCode(false), 3000);
    } catch (e) {
      Toast.error('Failed to copy referral code.');
    }
  };

  // Real Sharing (Web Share API + Native Android Share + Fallback)
  const handleShare = async () => {
    if (!activeCode) {
      Toast.warn('Referral code not ready yet.');
      return;
    }
    try {
      if (Platform.OS === 'web') {
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({
            title: 'Invite to NammaMayur',
            text: shareMessage,
            url: 'https://example.com',
          });
          Toast.success('Referral link shared successfully!');
        } else {
          // Web fallback: copy to clipboard
          await copyTextToClipboard(shareMessage);
          Toast.success('Invite message copied to clipboard!');
        }
      } else {
        // Native Android / iOS
        const result = await Share.share({
          message: shareMessage,
          title: 'Invite Friends to NammaMayur',
        });
        if (result.action === Share.sharedAction) {
          Toast.success('Invite shared!');
        }
      }
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.warn('[handleShare] Share notice:', err?.message);
        try {
          await copyTextToClipboard(shareMessage);
          Toast.info('Invite message copied to clipboard.');
        } catch (e) {}
      }
    }
  };

  // Calculate earnings
  const completedReferrals = referrals.filter((r) => r.status === REFERRAL_CONFIG.STATUSES.COMPLETED || r.referrerRewardStatus === REFERRAL_CONFIG.REWARD_STATUSES.CREDITED);
  const totalEarned = completedReferrals.reduce((sum, r) => sum + (r.referrerReward || REFERRAL_CONFIG.REFERRER_REWARD_AMOUNT), 0);

  return (
    <View style={{ gap: 14 }}>
      {/* 1. Main Invitation Card */}
      <LinearGradient
        colors={['#15803D', '#166534']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.referCard}
      >
        <Text style={styles.referGiftEmoji}>🎁</Text>
        <Text style={styles.referTitle}>Invite Friends & Earn ₹50</Text>
        <Text style={styles.referDesc}>
          Share your unique code with friends in Banhatti. When they place their first order, both of you receive ₹50 wallet credit!
        </Text>

        {/* Unique Code Box */}
        <View style={styles.referCodeBox}>
          {loadingCode ? (
            <ActivityIndicator size="small" color="#15803D" />
          ) : (
            <Text style={styles.referCodeText} id="customer-referral-code">{activeCode}</Text>
          )}
          <TouchableOpacity
            onPress={handleCopyCode}
            style={styles.referCopyBtn}
            activeOpacity={0.8}
            id="copy-referral-code-btn"
          >
            <Ionicons name={copiedCode ? 'checkmark' : 'copy-outline'} size={14} color="#15803D" />
            <Text style={styles.referCopyText}>{copiedCode ? 'Copied' : 'Copy Code'}</Text>
          </TouchableOpacity>
        </View>

        {/* Share Button */}
        <TouchableOpacity
          onPress={handleShare}
          style={styles.shareBtn}
          activeOpacity={0.85}
          id="share-referral-btn"
        >
          <Ionicons name="share-social-outline" size={18} color="#15803D" />
          <Text style={styles.shareBtnText}>Share Code with Friends</Text>
        </TouchableOpacity>
      </LinearGradient>

      {/* 2. Earnings Stats Card */}
      {user?.uid && (
        <View style={[styles.statsCard, { backgroundColor: colors.card }, Shadow.sm]}>
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: Colors.primary }]}>{referrals.length}</Text>
            <Text style={styles.statLabel}>Friends Invited</Text>
          </View>
          <View style={[styles.statDivider, { backgroundColor: colors.border }]} />
          <View style={styles.statItem}>
            <Text style={[styles.statValue, { color: Colors.success }]}>₹{totalEarned}</Text>
            <Text style={styles.statLabel}>Total Rewards Earned</Text>
          </View>
        </View>
      )}

      {/* 3. How Referral Works */}
      <View style={[styles.card, { backgroundColor: colors.card }, Shadow.sm]}>
        <Text style={[styles.cardTitle, { color: colors.text, marginBottom: 14 }]}>How Referral Works</Text>
        {[
          { step: '1', title: 'Share Your Code', desc: 'Send your code via WhatsApp, SMS, or Social Media.' },
          { step: '2', title: 'Friend Signs Up', desc: 'Your friend registers with their mobile number and applies your code.' },
          { step: '3', title: 'Friend Completes First Eligible Order', desc: 'Your friend places and receives their first order.' },
          { step: '4', title: 'Both Receive ₹50 Wallet Credit', desc: '₹50 is credited directly into both of your wallets instantly!' },
        ].map((s) => (
          <View key={s.step} style={styles.stepRow}>
            <View style={styles.stepCircle}>
              <Text style={styles.stepNumber}>{s.step}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.stepTitle, { color: colors.text }]}>{s.title}</Text>
              <Text style={styles.stepDesc}>{s.desc}</Text>
            </View>
          </View>
        ))}
      </View>

      {/* 4. Real-time Referral Status & History */}
      <View style={[styles.card, { backgroundColor: colors.card }, Shadow.sm]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <Text style={[styles.cardTitle, { color: colors.text }]}>Your Referrals</Text>
          {loadingReferrals && <ActivityIndicator size="small" color={Colors.primary} />}
        </View>

        {!user ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>Sign in to view your real referral history.</Text>
          </View>
        ) : loadingReferrals ? (
          <View style={styles.loadingState}>
            <ActivityIndicator size="small" color={Colors.primary} />
            <Text style={styles.loadingText}>Loading referral status...</Text>
          </View>
        ) : referrals.length === 0 ? (
          <View style={styles.emptyState}>
            <Ionicons name="people-outline" size={32} color={colors.textSecondary} style={{ opacity: 0.6, marginBottom: 6 }} />
            <Text style={styles.emptyTitle}>No Referrals Yet</Text>
            <Text style={styles.emptyText}>
              Share your code above! When a friend joins and places their first order, they will appear here.
            </Text>
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            {referrals.map((item) => {
              const isDone = item.status === REFERRAL_CONFIG.STATUSES.COMPLETED || item.referrerRewardStatus === REFERRAL_CONFIG.REWARD_STATUSES.CREDITED;
              return (
                <View key={item.id} style={[styles.referralRow, { borderBottomColor: colors.border }]}>
                  <View style={[styles.avatarCircle, { backgroundColor: isDone ? '#DCFCE7' : '#FEF3C7' }]}>
                    <Text style={{ fontSize: 16 }}>{isDone ? '🎉' : '⏳'}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.referredName, { color: colors.text }]}>
                      {item.referredName || `Friend (${item.referredPhone ? `+91 ${item.referredPhone.slice(0, 3)}***${item.referredPhone.slice(-3)}` : 'Friend'})`}
                    </Text>
                    <Text style={styles.referredStatusSub}>
                      {isDone ? 'First order completed' : 'Friend Registered • Waiting for first order'}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.rewardAmountText, { color: isDone ? Colors.success : Colors.warning }]}>
                      {isDone ? '+₹50 Credited' : '₹50 Pending'}
                    </Text>
                    <Text style={styles.rewardStatusBadge}>
                      {isDone ? '✓ Completed' : 'In Progress'}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  referCard: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.xl,
    alignItems: 'center',
  },
  referGiftEmoji: { fontSize: 44, marginBottom: 8 },
  referTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#FFFFFF', textAlign: 'center' },
  referDesc: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    color: 'rgba(255,255,255,0.9)',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  referCodeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: BorderRadius.md,
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 12,
    marginTop: 16,
    minWidth: 200,
    justifyContent: 'center',
  },
  referCodeText: { fontFamily: FontFamily.bold, fontSize: FontSize.md, color: '#15803D', letterSpacing: 1.5 },
  referCopyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
  },
  referCopyText: { fontFamily: FontFamily.bold, fontSize: 11, color: '#15803D' },
  shareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#FFFFFF',
    width: '100%',
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    marginTop: 14,
  },
  shareBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#15803D',
  },
  statsCard: {
    flexDirection: 'row',
    borderRadius: BorderRadius.lg,
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.base,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  statItem: {
    flex: 1,
    alignItems: 'center',
  },
  statValue: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xl,
    marginBottom: 2,
  },
  statLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  statDivider: {
    width: 1,
    height: 32,
  },
  card: {
    borderRadius: BorderRadius.lg,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  cardTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginBottom: 12 },
  stepCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumber: { fontFamily: FontFamily.bold, fontSize: 11, color: '#15803D' },
  stepTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.xs },
  stepDesc: { fontFamily: FontFamily.regular, fontSize: 11, color: '#6B7280', marginTop: 1, lineHeight: 16 },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 4,
  },
  emptyTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: Colors.text,
  },
  emptyText: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: '#6B7280',
    textAlign: 'center',
    lineHeight: 16,
    maxWidth: 260,
  },
  loadingState: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
  },
  loadingText: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  referralRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
  },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  referredName: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
  },
  referredStatusSub: {
    fontFamily: FontFamily.regular,
    fontSize: 10,
    color: '#6B7280',
    marginTop: 2,
  },
  rewardAmountText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
  },
  rewardStatusBadge: {
    fontFamily: FontFamily.medium,
    fontSize: 10,
    color: '#6B7280',
    marginTop: 2,
  },
});
