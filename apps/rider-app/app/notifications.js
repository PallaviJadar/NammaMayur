import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, Platform, Modal, Image, ActivityIndicator
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import { Ionicons } from '@expo/vector-icons';
import { auth, db } from '@fooddelivery/shared/firebaseConfig';
import { onAuthStateChanged } from 'firebase/auth';
import Haptics from '../utils/haptics.js';
import SoundManager from '../utils/SoundManager.js';
import { Toast } from '../components/ui/Toast';
import {
  listenToRiderNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  deleteRiderNotification,
  clearAllRiderNotifications,
  formatNotificationTime,
  NOTIFICATION_PRIORITY,
} from '@fooddelivery/shared/services/notificationService';
import { markBroadcastRead } from '@fooddelivery/shared/services/campaignService';

const Colors = {
  primary: '#FF6B35',
  primaryDark: '#E64A19',
  bg: '#0F0F23',
  card: '#1A1A2E',
  cardActive: '#22223D',
  border: '#2A2A4E',
  text: '#FFFFFF',
  textSecondary: '#9CA3AF',
  success: '#10B981',
  error: '#EF4444',
  warning: '#F59E0B',
  info: '#3B82F6',
  purple: '#8B5CF6',
};

const FF = {
  regular: 'Poppins_400Regular',
  medium: 'Poppins_500Medium',
  semiBold: 'Poppins_600SemiBold',
  bold: 'Poppins_700Bold',
};

const FILTER_TABS = ['ALL', 'UNREAD', 'ORDERS', 'EARNINGS', 'BROADCASTS'];

function getCategoryColor(type, category) {
  if (category === 'settlement' || type?.includes('SETTLEMENT') || type?.includes('PAYOUT')) return Colors.warning;
  if (category === 'order' || type?.includes('ORDER') || type?.includes('DELIVERY') || type?.includes('ASSIGNED')) return Colors.primary;
  if (category === 'broadcast' || type === 'BROADCAST') return Colors.purple;
  if (type?.includes('VERIFIED') || type?.includes('SUCCESS')) return Colors.success;
  if (type?.includes('CANCEL') || type?.includes('REJECT')) return Colors.error;
  return Colors.info;
}

function getCategoryIcon(type, category) {
  if (category === 'settlement' || type?.includes('SETTLEMENT') || type?.includes('PAYOUT')) return 'wallet-outline';
  if (category === 'order' || type?.includes('ORDER') || type?.includes('ASSIGNED')) return 'flash-outline';
  if (category === 'broadcast' || type === 'BROADCAST') return 'megaphone-outline';
  if (type?.includes('VERIFIED')) return 'checkmark-circle-outline';
  if (type?.includes('CANCEL')) return 'close-circle-outline';
  return 'notifications-outline';
}

function RiderNotificationCard({ item, onDelete, onOpen, riderId }) {
  const isUnread = !item.isRead && !item.read;
  const categoryColor = getCategoryColor(item.type, item.category);
  const iconName = getCategoryIcon(item.type, item.category);
  const formattedTime = formatNotificationTime(item.createdAt);
  const hasImage = !!(item.imageUrl || item.image);
  const isCritical = (item.priority || '').toUpperCase() === NOTIFICATION_PRIORITY.CRITICAL;

  const handleCardPress = () => {
    Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Light);
    onOpen(item);
  };

  const handleDeletePress = () => {
    Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Medium);
    onDelete(item.id || item.notificationId);
  };

  return (
    <View style={[styles.cardWrapper, isUnread && styles.cardWrapperUnread]}>
      <TouchableOpacity
        onPress={handleCardPress}
        style={styles.cardMainTouchable}
        activeOpacity={0.8}
        id={`rider-notif-item-${item.id}`}
      >
        {/* Thumbnail or Icon */}
        {hasImage ? (
          <View style={styles.notifThumbWrap}>
            <Image source={{ uri: item.imageUrl || item.image }} style={styles.notifThumb} resizeMode="cover" />
          </View>
        ) : (
          <View style={[styles.notifIconWrap, { backgroundColor: categoryColor + '20', borderColor: categoryColor + '40' }]}>
            <Ionicons name={iconName} size={22} color={categoryColor} />
          </View>
        )}

        {/* Content */}
        <View style={styles.notifContent}>
          <View style={styles.notifHeaderRow}>
            <Text
              style={[
                styles.notifTitle,
                isUnread && styles.notifTitleUnread,
              ]}
              numberOfLines={1}
            >
              {item.title}
            </Text>
            <Text style={styles.notifTime}>
              {formattedTime}
            </Text>
          </View>

          <Text style={styles.notifMessage} numberOfLines={3}>
            {item.body || item.message}
          </Text>

          {/* Footer Badges */}
          <View style={styles.notifFooterRow}>
            {item.orderId && item.orderId !== 'GENERAL' ? (
              <View style={[styles.badgePill, { backgroundColor: 'rgba(255,107,53,0.15)', borderColor: Colors.primary + '40' }]}>
                <Ionicons name="pricetag-outline" size={10} color={Colors.primary} />
                <Text style={[styles.badgePillText, { color: Colors.primary }]}>{item.orderId}</Text>
              </View>
            ) : null}

            {item.settlementId ? (
              <View style={[styles.badgePill, { backgroundColor: 'rgba(245,158,11,0.15)', borderColor: Colors.warning + '40' }]}>
                <Ionicons name="cash-outline" size={10} color={Colors.warning} />
                <Text style={[styles.badgePillText, { color: Colors.warning }]}>{item.settlementId}</Text>
              </View>
            ) : null}

            {item.type === 'BROADCAST' ? (
              <View style={[styles.badgePill, { backgroundColor: 'rgba(139,92,246,0.15)', borderColor: Colors.purple + '40' }]}>
                <Ionicons name="megaphone-outline" size={10} color={Colors.purple} />
                <Text style={[styles.badgePillText, { color: Colors.purple }]}>BROADCAST</Text>
              </View>
            ) : null}

            {isCritical && (
              <View style={[styles.badgePill, { backgroundColor: 'rgba(239,68,68,0.2)', borderColor: Colors.error + '50' }]}>
                <Text style={[styles.badgePillText, { color: Colors.error, fontFamily: FF.bold }]}>URGENT</Text>
              </View>
            )}

            {isUnread && (
              <View style={styles.unreadBadgePill}>
                <View style={styles.unreadDot} />
                <Text style={styles.unreadText}>New</Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>

      {/* Delete Item */}
      <TouchableOpacity
        onPress={handleDeletePress}
        style={styles.deleteIconButton}
        hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        id={`rider-notif-delete-${item.id}`}
        accessibilityLabel="Delete notification"
      >
        <Ionicons name="trash-outline" size={16} color={Colors.textSecondary} />
      </TouchableOpacity>
    </View>
  );
}

export default function RiderNotificationsScreen() {
  const [riderId, setRiderId] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeFilter, setActiveFilter] = useState('ALL');
  const [isClearModalVisible, setIsClearModalVisible] = useState(false);
  const [isClearing, setIsClearing] = useState(false);

  useEffect(() => {
    const unsubAuth = onAuthStateChanged(auth, (user) => {
      if (user) {
        setRiderId(user.uid);
      } else {
        setRiderId(null);
        setNotifications([]);
        setLoading(false);
        router.replace('/');
      }
    });
    return () => unsubAuth();
  }, []);

  useEffect(() => {
    if (!riderId) return;

    // Realtime Rider-Scoped Notifications Listener (onSnapshot)
    const unsubscribe = listenToRiderNotifications(riderId, (notifList) => {
      setNotifications(notifList || []);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [riderId]);

  const unreadCount = notifications.filter(n => !n.isRead && !n.read).length;

  const handleBack = () => {
    safeGoBack(router, '/(tabs)');
  };

  const handleMarkAllRead = async () => {
    if (!riderId) return;
    Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Medium);
    try {
      await markAllNotificationsAsRead(riderId, 'notifications', 'riderId');
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true, read: true })));
      Toast.success('All marked as read');
    } catch (e) {}
  };

  const handleDeleteNotification = async (notificationId) => {
    if (!riderId || !notificationId) return;
    try {
      await deleteRiderNotification(notificationId, riderId);
      setNotifications(prev => prev.filter(n => n.id !== notificationId));
    } catch (e) {}
  };

  const handleConfirmClearAll = async () => {
    if (!riderId || isClearing) return;
    setIsClearing(true);
    try {
      await clearAllRiderNotifications(riderId);
      setNotifications([]);
      setIsClearModalVisible(false);
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
      Toast.success('Notifications cleared');
    } catch (err) {
      console.warn('[RiderNotifications] Clear all error:', err?.message);
      Toast.error('Could not clear notifications');
    } finally {
      setIsClearing(false);
    }
  };

  const handleOpenNotification = async (item) => {
    if (!item) return;

    // 1. Mark as read
    if (riderId && (!item.isRead && !item.read)) {
      markNotificationAsRead(item.id || item.notificationId, 'notifications').catch(() => {});
      if (item.broadcastId) {
        markBroadcastRead(item.broadcastId, riderId).catch(() => {});
      }
    }

    // 2. Navigation
    const deepLink = item.deepLink || item.route;
    if (deepLink && typeof deepLink === 'string' && deepLink.startsWith('/')) {
      try {
        router.push(deepLink);
        return;
      } catch (e) {}
    }

    if (item.orderId && item.orderId !== 'GENERAL') {
      router.push('/(tabs)');
    } else if (item.settlementId || item.category === 'settlement') {
      router.push('/(tabs)/earnings');
    }
  };

  // Filtered Notifications List
  const filteredNotifications = notifications.filter((item) => {
    if (activeFilter === 'UNREAD') return !item.isRead && !item.read;
    if (activeFilter === 'ORDERS') return !!item.orderId && item.orderId !== 'GENERAL';
    if (activeFilter === 'EARNINGS') return item.category === 'settlement' || item.type?.includes('SETTLEMENT') || !!item.settlementId;
    if (activeFilter === 'BROADCASTS') return item.type === 'BROADCAST' || item.category === 'broadcast';
    return true;
  });

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          id="rider-notif-back-btn"
        >
          <Ionicons name="arrow-back" size={22} color="#fff" />
        </TouchableOpacity>

        <View style={{ flex: 1 }}>
          <Text style={styles.headerTitle}>Rider Notifications</Text>
          <Text style={styles.headerSubTitle}>
            Unread Alerts: {unreadCount}
          </Text>
        </View>

        {unreadCount > 0 && (
          <TouchableOpacity
            onPress={handleMarkAllRead}
            style={styles.markAllBtn}
            activeOpacity={0.75}
            id="rider-mark-all-read-btn"
          >
            <Ionicons name="checkmark-done" size={14} color={Colors.primary} />
            <Text style={styles.markAllText}>Read All</Text>
          </TouchableOpacity>
        )}

        {notifications.length > 0 && (
          <TouchableOpacity
            onPress={() => setIsClearModalVisible(true)}
            style={styles.clearHeaderBtn}
            activeOpacity={0.75}
            id="rider-clear-notifications-btn"
          >
            <Ionicons name="trash-outline" size={14} color="#EF4444" />
            <Text style={styles.clearHeaderText}>Clear All</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Filter Tabs */}
      {notifications.length > 0 && (
        <View style={styles.tabsRow}>
          {FILTER_TABS.map((tab) => {
            const isSelected = activeFilter === tab;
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
                  {tab === 'ALL' ? 'All' : tab === 'UNREAD' ? `Unread (${unreadCount})` : tab === 'ORDERS' ? 'Orders' : tab === 'EARNINGS' ? 'Earnings' : 'Announcements'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Main List */}
      <FlatList
        data={filteredNotifications}
        keyExtractor={item => item.id || item.notificationId || String(Math.random())}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        renderItem={({ item }) => (
          <RiderNotificationCard
            item={item}
            riderId={riderId}
            onDelete={handleDeleteNotification}
            onOpen={handleOpenNotification}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Text style={{ fontSize: 56 }}>🛵</Text>
            <Text style={styles.emptyTitle}>
              {activeFilter === 'UNREAD' ? 'No unread notifications' : "You're all caught up!"}
            </Text>
            <Text style={styles.emptySubtitle}>
              New delivery dispatches, ride requests, settlements, and admin broadcasts will appear here in real-time.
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
          <View style={styles.modalBox}>
            <View style={styles.modalIconWrap}>
              <Ionicons name="trash-outline" size={28} color="#EF4444" />
            </View>
            <Text style={styles.modalTitle}>Clear all notifications?</Text>
            <Text style={styles.modalDesc}>
              Are you sure you want to clear your notifications? This action cannot be undone.
            </Text>

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                onPress={() => setIsClearModalVisible(false)}
                style={styles.modalCancelBtn}
                disabled={isClearing}
                id="cancel-rider-clear-btn"
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleConfirmClearAll}
                style={styles.modalConfirmBtn}
                disabled={isClearing}
                id="confirm-rider-clear-btn"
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
  container: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: Colors.card,
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: {
    fontFamily: FF.bold,
    fontSize: 16,
    color: Colors.text,
  },
  headerSubTitle: {
    fontFamily: FF.regular,
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  markAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 107, 53, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.primary + '30',
  },
  markAllText: {
    fontFamily: FF.semiBold,
    fontSize: 11,
    color: Colors.primary,
  },
  clearHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.error + '30',
  },
  clearHeaderText: {
    fontFamily: FF.semiBold,
    fontSize: 11,
    color: Colors.error,
  },
  tabsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  tabPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  tabPillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryDark,
  },
  tabText: {
    fontFamily: FF.medium,
    fontSize: 11,
    color: Colors.textSecondary,
  },
  tabTextActive: {
    color: '#fff',
    fontFamily: FF.bold,
  },
  list: {
    padding: 16,
    gap: 12,
  },
  cardWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardWrapperUnread: {
    borderColor: Colors.primary + '70',
    backgroundColor: 'rgba(255, 107, 53, 0.05)',
  },
  cardMainTouchable: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  notifIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  notifThumbWrap: {
    width: 44,
    height: 44,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: '#2A2A4E',
  },
  notifThumb: {
    width: '100%',
    height: '100%',
  },
  notifContent: {
    flex: 1,
  },
  notifHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  notifTitle: {
    fontFamily: FF.medium,
    fontSize: 13,
    color: Colors.text,
    flex: 1,
    marginRight: 8,
  },
  notifTitleUnread: {
    fontFamily: FF.bold,
    color: '#fff',
  },
  notifTime: {
    fontFamily: FF.regular,
    fontSize: 10,
    color: Colors.textSecondary,
  },
  notifMessage: {
    fontFamily: FF.regular,
    fontSize: 12,
    color: '#D1D5DB',
    lineHeight: 18,
    marginBottom: 8,
  },
  notifFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
  },
  badgePillText: {
    fontFamily: FF.semiBold,
    fontSize: 10,
  },
  unreadBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255, 107, 53, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.primary + '40',
  },
  unreadDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  unreadText: {
    fontFamily: FF.bold,
    fontSize: 10,
    color: Colors.primary,
  },
  deleteIconButton: {
    padding: 8,
    marginLeft: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 80,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    fontFamily: FF.bold,
    fontSize: 16,
    color: '#fff',
    marginTop: 16,
    textAlign: 'center',
  },
  emptySubtitle: {
    fontFamily: FF.regular,
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalBox: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  modalIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontFamily: FF.bold,
    fontSize: 16,
    color: '#fff',
    marginBottom: 8,
    textAlign: 'center',
  },
  modalDesc: {
    fontFamily: FF.regular,
    fontSize: 12,
    color: Colors.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  modalCancelBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: 'rgba(255,255,255,0.05)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontFamily: FF.semiBold,
    fontSize: 13,
    color: '#fff',
  },
  modalConfirmBtn: {
    flex: 1,
    backgroundColor: Colors.error,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    fontFamily: FF.bold,
    fontSize: 13,
    color: '#fff',
  },
});
