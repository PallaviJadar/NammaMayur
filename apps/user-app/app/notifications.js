import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, Platform, Modal, Image, ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { Toast } from '../components/ui/Toast';
import {
  listenToCustomerNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteCustomerNotification,
  clearAllCustomerNotifications,
  formatNotificationTime,
  NOTIFICATION_TYPES,
} from '@fooddelivery/shared/services/notificationService';
import { markBroadcastRead } from '@fooddelivery/shared/services/campaignService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

const CATEGORY_COLORS = {
  order: Colors.success,
  delivery: Colors.primary,
  ride: '#2563EB',
  security: '#7C3AED',
  payment: '#059669',
  system: '#64748B',
};

const FILTER_TABS = ['ALL', 'UNREAD', 'ORDERS', 'ANNOUNCEMENTS'];

function NotificationCard({ item, onDelete, onOpen, customerId }) {
  const { colors } = useTheme();
  const isUnread = !item.isRead && !item.read;
  const categoryColor = CATEGORY_COLORS[item.category] || Colors.primary;
  const formattedTime = formatNotificationTime(item.createdAt);
  const hasImage = !!(item.imageUrl || item.image);

  const handleCardPress = () => {
    Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Light);
    onOpen(item);
  };

  const handleDeletePress = () => {
    Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Medium);
    onDelete(item.id || item.notificationId);
  };

  return (
    <View style={[styles.cardWrapper, { backgroundColor: colors.card }, isUnread && styles.cardWrapperUnread]}>
      <TouchableOpacity
        onPress={handleCardPress}
        style={styles.cardMainTouchable}
        activeOpacity={0.75}
        id={`customer-notif-item-${item.id}`}
      >
        {/* Left Icon or Image */}
        {hasImage ? (
          <View style={styles.notifThumbWrap}>
            <Image source={{ uri: item.imageUrl || item.image }} style={styles.notifThumb} resizeMode="cover" />
          </View>
        ) : (
          <View style={[styles.notifIconWrap, { backgroundColor: categoryColor + '18' }]}>
            <Text style={{ fontSize: 24 }}>{item.icon || (item.type === 'BROADCAST' ? '📣' : '🔔')}</Text>
          </View>
        )}

        {/* Content */}
        <View style={styles.notifContent}>
          <View style={styles.notifHeaderRow}>
            <Text
              style={[
                styles.notifTitle,
                { color: colors.text },
                isUnread && styles.notifTitleUnread,
              ]}
              numberOfLines={1}
            >
              {item.title}
            </Text>
            <Text style={[styles.notifTime, { color: colors.textSecondary }]}>
              {formattedTime}
            </Text>
          </View>

          <Text style={[styles.notifMessage, { color: colors.textSecondary }]} numberOfLines={3}>
            {item.body || item.message}
          </Text>

          {/* Footer Metadata Row */}
          <View style={styles.notifFooterRow}>
            {item.orderId && item.orderId !== 'GENERAL' ? (
              <View style={[styles.orderIdPill, { backgroundColor: colors.background }]}>
                <Ionicons name="pricetag-outline" size={10} color={Colors.primary} />
                <Text style={styles.orderIdPillText}>{item.orderId}</Text>
              </View>
            ) : null}

            {item.type === 'BROADCAST' ? (
              <View style={[styles.orderIdPill, { backgroundColor: Colors.primary + '15' }]}>
                <Ionicons name="megaphone-outline" size={10} color={Colors.primary} />
                <Text style={[styles.orderIdPillText, { color: Colors.primary, fontWeight: '700' }]}>ANNOUNCEMENT</Text>
              </View>
            ) : null}

            {item.serviceType && item.serviceType !== 'ALL' && item.serviceType !== 'GENERAL' ? (
              <View style={[styles.orderIdPill, { backgroundColor: colors.background }]}>
                <Text style={styles.orderIdPillText}>{item.serviceType}</Text>
              </View>
            ) : null}

            {isUnread && (
              <View style={styles.unreadBadgePill}>
                <View style={styles.unreadDot} />
                <Text style={styles.unreadText}>Unread</Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>

      {/* Direct Delete Button */}
      <TouchableOpacity
        onPress={handleDeletePress}
        style={styles.deleteIconButton}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        id={`customer-notif-delete-${item.id}`}
        accessibilityLabel="Delete notification"
      >
        <Ionicons name="trash-outline" size={16} color={colors.textSecondary} />
      </TouchableOpacity>
    </View>
  );
}

export default function NotificationsScreen() {
  const { colors } = useTheme();
  const { user } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [isClearModalVisible, setIsClearModalVisible] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  useEffect(() => {
    if (!user?.uid) {
      setNotifications([]);
      setLoading(false);
      return;
    }

    // Realtime Customer-Scoped Notifications Listener
    const unsubscribe = listenToCustomerNotifications(user.uid, (notifList) => {
      setNotifications(notifList || []);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user?.uid]);

  const unreadCount = notifications.filter(n => !n.isRead && !n.read).length;

  const handleBack = () => {
    safeGoBack(router, '/(tabs)/account');
  };

  const handleMarkAllRead = async () => {
    if (!user?.uid) return;
    Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await markAllNotificationsAsRead(user.uid);
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true, read: true })));
      Toast.success('All notifications marked as read');
    } catch (e) {}
  };

  const handleDeleteNotification = async (notificationId) => {
    if (!user?.uid || !notificationId) return;
    try {
      await deleteCustomerNotification(notificationId, user.uid);
      setNotifications(prev => prev.filter(n => n.id !== notificationId));
    } catch (e) {}
  };

  const handleConfirmClearAll = async () => {
    if (!user?.uid || isClearing) return;
    setIsClearing(true);
    try {
      await clearAllCustomerNotifications(user.uid);
      setNotifications([]);
      setIsClearModalVisible(false);
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
      Toast.success('Notifications cleared');
    } catch (err) {
      console.warn('[NotificationsScreen] Clear all error:', err?.message);
      Toast.error('Could not clear notifications');
    } finally {
      setIsClearing(false);
    }
  };

  const handleOpenNotification = async (item) => {
    if (!item) return;

    // 1. Mark as read in Firestore and local state
    if (user?.uid && (!item.isRead && !item.read)) {
      markNotificationAsRead(item.id || item.notificationId, user.uid).catch(() => {});
      if (item.broadcastId) {
        markBroadcastRead(item.broadcastId, user.uid).catch(() => {});
      }
    }

    // 2. Perform Deep Link or Order Tracking Navigation
    const deepLinkTarget = item.deepLink || item.route || item.targetRoute;
    if (deepLinkTarget && typeof deepLinkTarget === 'string' && deepLinkTarget.startsWith('/')) {
      try {
        router.push(deepLinkTarget);
        return;
      } catch (err) {
        console.warn('[Notification] deep link navigation error:', err?.message);
      }
    }

    const targetOrderId = item.orderId && item.orderId !== 'GENERAL' ? item.orderId : null;
    if (targetOrderId) {
      const cleanId = typeof targetOrderId === 'string' ? decodeURIComponent(targetOrderId).trim() : targetOrderId;
      router.push({
        pathname: `/order-tracking/${encodeURIComponent(cleanId)}`,
        params: { orderId: cleanId, id: cleanId },
      });
    }
  };

  // Filtered Notifications List
  const filteredNotifications = notifications.filter((item) => {
    if (activeFilter === 'UNREAD') return !item.isRead && !item.read;
    if (activeFilter === 'ORDERS') return !!item.orderId && item.orderId !== 'GENERAL';
    if (activeFilter === 'ANNOUNCEMENTS') return item.type === 'BROADCAST' || item.category === 'broadcast';
    return true;
  });

  if (!user?.uid) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { backgroundColor: colors.card }]}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.backBtn}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            id="notif-guest-back-btn"
          >
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Notifications</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.emptyContainer}>
          <Text style={{ fontSize: 64 }}>🔔</Text>
          <Text style={[styles.emptyTitle, { color: colors.text }]}>
            Sign In to View Notifications
          </Text>
          <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
            Please sign in to receive live updates on your orders, taxi rides, and verification codes.
          </Text>
          <TouchableOpacity
            onPress={() => router.push('/auth/login')}
            style={styles.signInBtn}
            activeOpacity={0.85}
          >
            <Text style={styles.signInBtnText}>Sign In / Register</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.card }]}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          id="notif-back-btn"
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Notifications</Text>
          <Text style={[styles.headerSubTitle, { color: colors.textSecondary }]}>
            Unread: {unreadCount}
          </Text>
        </View>

        {unreadCount > 0 && (
          <TouchableOpacity
            onPress={handleMarkAllRead}
            style={styles.markAllBtn}
            activeOpacity={0.75}
            id="notif-mark-all-read-btn"
          >
            <Ionicons name="checkmark-done" size={15} color={Colors.primary} />
            <Text style={styles.markAllText}>Read All</Text>
          </TouchableOpacity>
        )}

        {notifications.length > 0 && (
          <TouchableOpacity
            onPress={() => setIsClearModalVisible(true)}
            style={styles.clearHeaderBtn}
            activeOpacity={0.75}
            id="customer-clear-notifications-btn"
          >
            <Ionicons name="trash-outline" size={15} color="#EF4444" />
            <Text style={styles.clearHeaderText}>Clear All</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Tabs */}
      {notifications.length > 0 && (
        <View style={[styles.tabsRow, { backgroundColor: colors.card }]}>
          {FILTER_TABS.map((tab) => {
            const isSelected = activeFilter === tab;
            const count = tab === 'UNREAD' ? unreadCount : null;
            return (
              <TouchableOpacity
                key={tab}
                onPress={() => {
                  Haptics.selectionAsync?.();
                  setActiveFilter(tab);
                }}
                style={[styles.tabPill, isSelected && styles.tabPillActive]}
              >
                <Text style={[styles.tabText, isSelected && styles.tabTextActive]}>
                  {tab === 'ALL' ? 'All' : tab === 'UNREAD' ? `Unread (${unreadCount})` : tab === 'ORDERS' ? 'Orders' : 'Announcements'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* List */}
      <FlatList
        data={filteredNotifications}
        keyExtractor={item => item.id || item.notificationId || String(Math.random())}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <NotificationCard
            item={item}
            customerId={user.uid}
            onDelete={handleDeleteNotification}
            onOpen={handleOpenNotification}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={{ fontSize: 64 }}>🔔</Text>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {activeFilter === 'UNREAD' ? 'No unread notifications' : "You're all caught up!"}
            </Text>
            <Text style={[styles.emptySubtitle, { color: colors.textSecondary }]}>
              You'll see order, ride, payment and delivery updates here.
            </Text>
          </View>
        }
      />

      {/* Clear All Confirmation Modal */}
      <Modal
        visible={isClearModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsClearModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { backgroundColor: colors.card }]}>
            <View style={styles.modalIconWrap}>
              <Ionicons name="trash-outline" size={28} color="#EF4444" />
            </View>
            <Text style={[styles.modalTitle, { color: colors.text }]}>Clear all notifications?</Text>
            <Text style={[styles.modalDesc, { color: colors.textSecondary }]}>
              Are you sure you want to clear your notifications? This action cannot be undone.
            </Text>

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                onPress={() => setIsClearModalVisible(false)}
                style={[styles.modalCancelBtn, { borderColor: colors.border || 'rgba(150,150,150,0.3)' }]}
                disabled={isClearing}
                id="cancel-clear-notifications-btn"
              >
                <Text style={[styles.modalCancelText, { color: colors.text }]}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleConfirmClearAll}
                style={styles.modalConfirmBtn}
                disabled={isClearing}
                id="confirm-clear-notifications-btn"
              >
                {isClearing ? (
                  <ActivityIndicator size="small" color="#fff" />
                ) : (
                  <Text style={styles.modalConfirmText}>Clear All</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(150,150,150,0.15)',
    ...Shadow.sm,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg },
  headerSubTitle: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, marginTop: 1 },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 107, 53, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  markAllText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.xs, color: Colors.primary },
  clearHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(239, 68, 68, 0.1)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  clearHeaderText: { fontFamily: FontFamily.semiBold, fontSize: FontSize.xs, color: '#EF4444' },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: Spacing.base,
    paddingVertical: 8,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(150,150,150,0.1)',
  },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(150,150,150,0.1)',
  },
  tabPillActive: {
    backgroundColor: Colors.primary,
  },
  tabText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: '#888',
  },
  tabTextActive: {
    color: '#fff',
    fontFamily: FontFamily.bold,
  },
  list: { padding: Spacing.base, gap: Spacing.sm },
  cardWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    ...Shadow.sm,
    borderWidth: 1,
    borderColor: 'rgba(150,150,150,0.1)',
  },
  cardWrapperUnread: {
    borderColor: Colors.primary + '50',
    backgroundColor: 'rgba(255, 107, 53, 0.03)',
  },
  cardMainTouchable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  notifIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notifThumbWrap: {
    width: 46,
    height: 46,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#E2E8F0',
  },
  notifThumb: {
    width: '100%',
    height: '100%',
  },
  notifContent: { flex: 1 },
  notifHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  notifTitle: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    flex: 1,
    marginRight: 8,
  },
  notifTitleUnread: {
    fontFamily: FontFamily.bold,
  },
  notifTime: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
  },
  notifMessage: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    lineHeight: 19,
    marginBottom: 8,
  },
  notifFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  orderIdPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: 'rgba(150,150,150,0.2)',
  },
  orderIdPillText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  unreadBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 107, 53, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 12,
  },
  unreadDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  unreadText: {
    fontFamily: FontFamily.medium,
    fontSize: 10,
    color: Colors.primary,
  },
  deleteIconButton: {
    padding: 8,
    marginLeft: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 100,
    paddingHorizontal: Spacing.xl,
  },
  emptyTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xl,
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
    marginBottom: 24,
  },
  signInBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: 28,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
  },
  signInBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md,
    color: '#fff',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: {
    width: '100%',
    maxWidth: 380,
    borderRadius: BorderRadius.xl,
    padding: 24,
    alignItems: 'center',
    ...Shadow.lg,
  },
  modalIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
    marginBottom: 8,
    textAlign: 'center',
  },
  modalDesc: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.sm,
  },
  modalConfirmBtn: {
    flex: 1,
    backgroundColor: '#EF4444',
    paddingVertical: 12,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#fff',
  },
});
