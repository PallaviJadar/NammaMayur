import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Animated, Dimensions, Modal,
  Image, Platform, ActivityIndicator, TextInput
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';
import { useTheme } from '../../context/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import Haptics from '../../utils/haptics.js';
import { Toast } from '../../components/ui/Toast';
import LiveTrackingMap from '../../components/ui/LiveTrackingMap';
import ErrorSupportScreen from '../../components/ui/ErrorSupportScreen';
import {
  listenToOrder, cancelOrder, submitOrderFeedback, requestNewOtp, ORDER_STATUS,
  isOrderCancellableByCustomer, getCachedOrder
} from '@fooddelivery/shared/services/orderService';
import { listenToActiveOrderLocation, listenToRiderLocation, calculateDistance } from '@fooddelivery/shared/services/riderService';
import { formatFullDeliveryAddress, safeAddressString } from '@fooddelivery/shared/services/addressService';
import { acceptGroceryQuote, rejectGroceryQuote } from '@fooddelivery/shared/services/groceryService';
import { submitOrderPaymentProof, uploadPaymentProofToStorage, compressImageDataUrl } from '@fooddelivery/shared/services/paymentSettingsService';
import {
  calculateLiveWaitingDetails,
  calculateAuthoritativeTaxiFare,
  formatTimerMmSs,
  formatWaitingDurationText,
} from '@fooddelivery/shared/services/taxiBillingService';
import { initiatePhoneCall } from '@fooddelivery/shared/utils/phoneCaller';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

const { width } = Dimensions.get('window');

const TIMELINE_STEPS = [
  { key: 'placed', label: 'Order Placed', desc: 'Order received & recorded in system', icon: 'checkmark-circle' },
  { key: 'confirmed', label: 'Store Confirmed', desc: 'Restaurant accepted your order', icon: 'restaurant' },
  { key: 'preparing', label: 'Chef Preparing', desc: 'Fresh meal is being cooked', icon: 'flame' },
  { key: 'ready', label: 'Ready for Pickup', desc: 'Food is packed and ready', icon: 'bag-check' },
  { key: 'dispatched', label: 'Rider Dispatched', desc: 'Rider assigned to collect package', icon: 'bicycle' },
  { key: 'out_for_delivery', label: 'Out for Delivery', desc: 'Rider is on the way to your door', icon: 'navigate' },
  { key: 'delivered', label: 'Delivered', desc: 'Package handed over successfully', icon: 'home' },
];

const GROCERY_TIMELINE_STEPS = [
  { key: 'placed', label: 'Order Placed', desc: 'Grocery request submitted to Operations', icon: 'clipboard' },
  { key: 'quote_ready', label: 'Quote Ready', desc: 'Admin prepared your grocery price quote', icon: 'pricetag' },
  { key: 'confirmed', label: 'Order Confirmed', desc: 'Quote accepted & order confirmed', icon: 'checkmark-circle' },
  { key: 'preparing', label: 'Preparing', desc: 'Personal shopper is preparing items', icon: 'basket' },
  { key: 'ready', label: 'Ready for Pickup', desc: 'Groceries are packed and ready', icon: 'bag-check' },
  { key: 'rider_assigned', label: 'Rider Assigned', desc: 'Delivery partner assigned', icon: 'bicycle' },
  { key: 'out_for_delivery', label: 'Out for Delivery', desc: 'Rider is on the way to your door', icon: 'navigate' },
  { key: 'delivered', label: 'Delivered', desc: 'Groceries handed over successfully', icon: 'home' },
];

const TAXI_TIMELINE_STEPS = [
  { key: 'requested', label: 'Ride Requested', desc: 'Request submitted to Operations for review', icon: 'checkmark-circle' },
  { key: 'driver_assigned', label: 'Driver Assigned', desc: 'Driver confirmed & dispatched', icon: 'car-sport' },
  { key: 'driver_arriving', label: 'Driver Arriving', desc: 'Driver is on the way to your pickup point', icon: 'navigate' },
  { key: 'arrived', label: 'Driver Arrived', desc: 'Driver has arrived at pickup point', icon: 'location' },
  { key: 'ride_started', label: 'Ride in Progress', desc: 'Heading towards your destination', icon: 'speedometer' },
  { key: 'ride_completed', label: 'Ride Completed', desc: 'Reached destination successfully', icon: 'checkmark-done-circle' },
];

function formatOrderDate(isoString) {
  if (!isoString) return '';
  try {
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }) + ' • ' + d.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch (e) {
    return '';
  }
}

function CancelledOrderView({ order, colors, onExplore, onViewOrders }) {
  const cancelDate = formatOrderDate(order?.cancelledAt || order?.updatedAt || order?.createdAt);
  const placedDate = formatOrderDate(order?.createdAt);
  const confirmedDate = order?.timeline?.admin_accepted || order?.timeline?.confirmed
    ? formatOrderDate(order?.timeline?.admin_accepted || order?.timeline?.confirmed)
    : null;
  const preparingDate = order?.timeline?.preparing
    ? formatOrderDate(order?.timeline?.preparing)
    : null;

  const isRide = order?.serviceType === 'RIDE_BOOKING' || (!!order?.pickupAddress && !!order?.dropAddress);
  const byRole = (order?.cancellationActor || order?.cancelledByRole || order?.cancelledBy || (isRide && (order?.paymentStatus === 'rejected' || order?.paymentProofStatus === 'rejected') ? 'admin' : '')).toLowerCase();
  const cancelledByText = byRole.includes('admin')
    ? (isRide ? 'This ride was cancelled by Operations' : 'This order was cancelled by Operations')
    : byRole.includes('restaurant') || byRole.includes('store') || byRole.includes('merchant')
    ? 'This order was cancelled by the store/merchant'
    : byRole.includes('driver') || byRole.includes('rider')
    ? (isRide ? 'This ride was cancelled by the driver' : 'This order was cancelled by the rider')
    : (isRide ? 'This ride was cancelled by customer' : 'This order was cancelled by customer');

  const cancellationReason = order?.cancelReason || order?.cancellationReason || order?.rejectionReason || order?.paymentRejectReason || 'Cancelled by Operations';

  return (
    <View style={styles.cancelledContainer}>
      {/* ─── 1. PREMIUM CANCELLATION HERO CARD ─────────────────────── */}
      <View style={[styles.cancelHeroCard, Shadow.sm]}>
        <View style={styles.cancelIconCircle}>
          <Ionicons name="close" size={30} color="#DC2626" />
        </View>
        <Text style={styles.cancelHeroTitle}>{isRide ? 'Ride Cancelled' : 'Order Cancelled'}</Text>
        <Text style={styles.cancelHeroSubtitle}>{cancelledByText}</Text>
        {cancelDate ? (
          <View style={styles.cancelTimeBadge}>
            <Ionicons name="time-outline" size={13} color="#991B1B" />
            <Text style={styles.cancelTimeText}>Cancelled • {cancelDate}</Text>
          </View>
        ) : null}
      </View>

      {/* ─── 2. CANCELLATION REASON MESSAGE CARD ───────────────────── */}
      <View style={[styles.cancelCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
        <View style={styles.cancelCardHeader}>
          <Ionicons name="information-circle" size={20} color="#DC2626" />
          <Text style={[styles.cancelCardTitle, { color: colors.text }]}>Cancellation Details</Text>
        </View>
        <View style={styles.cancelReasonBox}>
          <Text style={styles.cancelReasonLabel}>Reason provided:</Text>
          <Text style={styles.cancelReasonText}>"{cancellationReason}"</Text>
        </View>
        <Text style={[styles.cancelRefundNote, { color: colors.textSecondary }]}>
          {order?.paymentMethod === 'MANUAL_UPI'
            ? '💳 Any paid advance amount will be refunded to your original UPI account within 24-48 hours.'
            : '💵 No payment was deducted as Cash on Delivery was selected.'}
        </Text>
      </View>

      {/* ─── 3. ORDER / RIDE LIFECYCLE (ACTUAL OCCURRED STAGES) ───────────── */}
      <View style={[styles.cancelCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
        <Text style={[styles.cancelCardTitle, { color: colors.text, marginBottom: Spacing.md }]}>
          {isRide ? 'Ride Lifecycle' : 'Order Lifecycle'}
        </Text>

        {/* Stage 1: Request Placed / Submitted */}
        <View style={styles.cancelTimelineItem}>
          <View style={styles.cancelTimelineLeft}>
            <View style={[styles.cancelTimelineDot, { backgroundColor: '#15803D' }]}>
              <Ionicons name="checkmark" size={12} color="#FFFFFF" />
            </View>
            <View style={styles.cancelTimelineLine} />
          </View>
          <View style={styles.cancelTimelineRight}>
            <Text style={[styles.cancelTimelineLabel, { color: colors.text }]}>
              {isRide ? 'Ride Requested' : 'Order Placed'}
            </Text>
            {placedDate ? <Text style={[styles.cancelTimelineSub, { color: colors.textSecondary }]}>{placedDate}</Text> : null}
          </View>
        </View>

        {/* Optional Stage 2: Accepted / Confirmed */}
        {confirmedDate && (
          <View style={styles.cancelTimelineItem}>
            <View style={styles.cancelTimelineLeft}>
              <View style={[styles.cancelTimelineDot, { backgroundColor: '#15803D' }]}>
                <Ionicons name="checkmark" size={12} color="#FFFFFF" />
              </View>
              <View style={styles.cancelTimelineLine} />
            </View>
            <View style={styles.cancelTimelineRight}>
              <Text style={[styles.cancelTimelineLabel, { color: colors.text }]}>
                {isRide ? 'Operations Accepted' : 'Restaurant Confirmed'}
              </Text>
              <Text style={[styles.cancelTimelineSub, { color: colors.textSecondary }]}>{confirmedDate}</Text>
            </View>
          </View>
        )}

        {/* Optional Stage 3: Driver Assigned (Ride) / Preparing (Food) */}
        {isRide ? (
          (order?.driverName || order?.riderName || order?.timeline?.driver_assigned) && (
            <View style={styles.cancelTimelineItem}>
              <View style={styles.cancelTimelineLeft}>
                <View style={[styles.cancelTimelineDot, { backgroundColor: '#15803D' }]}>
                  <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                </View>
                <View style={styles.cancelTimelineLine} />
              </View>
              <View style={styles.cancelTimelineRight}>
                <Text style={[styles.cancelTimelineLabel, { color: colors.text }]}>
                  Driver Assigned ({order?.driverName || order?.riderName || 'Staff Driver'})
                </Text>
                {order?.timeline?.driver_assigned ? (
                  <Text style={[styles.cancelTimelineSub, { color: colors.textSecondary }]}>
                    {formatOrderDate(order.timeline.driver_assigned)}
                  </Text>
                ) : null}
              </View>
            </View>
          )
        ) : (
          preparingDate && (
            <View style={styles.cancelTimelineItem}>
              <View style={styles.cancelTimelineLeft}>
                <View style={[styles.cancelTimelineDot, { backgroundColor: '#15803D' }]}>
                  <Ionicons name="checkmark" size={12} color="#FFFFFF" />
                </View>
                <View style={styles.cancelTimelineLine} />
              </View>
              <View style={styles.cancelTimelineRight}>
                <Text style={[styles.cancelTimelineLabel, { color: colors.text }]}>Food Preparing</Text>
                <Text style={[styles.cancelTimelineSub, { color: colors.textSecondary }]}>{preparingDate}</Text>
              </View>
            </View>
          )
        )}

        {/* Terminal Stage: Cancelled */}
        <View style={styles.cancelTimelineItem}>
          <View style={styles.cancelTimelineLeft}>
            <View style={[styles.cancelTimelineDot, { backgroundColor: '#DC2626' }]}>
              <Ionicons name="close" size={12} color="#FFFFFF" />
            </View>
          </View>
          <View style={styles.cancelTimelineRight}>
            <Text style={[styles.cancelTimelineLabel, { color: '#DC2626', fontFamily: FontFamily.bold }]}>Cancelled</Text>
            {cancelDate ? <Text style={[styles.cancelTimelineSub, { color: colors.textSecondary }]}>{cancelDate}</Text> : null}
          </View>
        </View>
      </View>

      {/* ─── 4. COMPACT PREMIUM ORDER SUMMARY ──────────────────────── */}
      <View style={[styles.cancelCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
        <View style={styles.cancelSummaryHeader}>
          <Ionicons name={isRide ? "car-sport" : "restaurant"} size={18} color={Colors.primary} />
          <Text style={[styles.cancelRestaurantName, { color: colors.text }]} numberOfLines={1}>
            {isRide ? `🚕 ${order?.vehicleType || 'Auto'} Ride • ${order?.displayId || order?.orderId || order?.id || 'Ride'}` : (order?.restaurantName || 'Restaurant Order')}
          </Text>
        </View>

        {isRide ? (
          <View style={{ gap: 8, paddingVertical: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="radio-button-on" size={14} color="#15803D" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 10, color: '#94A3B8', fontFamily: FontFamily.bold }}>PICKUP</Text>
                <Text style={{ fontSize: 12, color: colors.text, fontFamily: FontFamily.medium }}>{safeAddressString(order?.pickupAddress, 'Pickup Point')}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="location" size={14} color="#DC2626" />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 10, color: '#94A3B8', fontFamily: FontFamily.bold }}>DESTINATION</Text>
                <Text style={{ fontSize: 12, color: colors.text, fontFamily: FontFamily.medium }}>{safeAddressString(order?.dropAddress, 'Destination')}</Text>
              </View>
            </View>
          </View>
        ) : (
          <>
            {/* Ordered items */}
            <View style={styles.cancelItemsList}>
              {Array.isArray(order?.orderedItems) && order.orderedItems.length > 0 ? (
                order.orderedItems.map((item, idx) => (
                  <View key={idx} style={styles.cancelItemRow}>
                    <View style={[styles.vegDot, { borderColor: item.isVeg !== false ? Colors.success : Colors.error }]}>
                      <View style={[styles.vegDotInner, { backgroundColor: item.isVeg !== false ? Colors.success : Colors.error }]} />
                    </View>
                    <Text style={[styles.cancelItemName, { color: colors.text }]} numberOfLines={1}>
                      {item.name} <Text style={{ color: colors.textSecondary }}>×{item.quantity || 1}</Text>
                    </Text>
                    <Text style={[styles.cancelItemPrice, { color: colors.text }]}>₹{(item.price || 0) * (item.quantity || 1)}</Text>
                  </View>
                ))
              ) : (
                <Text style={[styles.cancelSimpleItems, { color: colors.text }]}>
                  {typeof order?.items === 'string' ? order.items : 'Items in order'}
                </Text>
              )}
            </View>

            <View style={[styles.cancelDivider, { backgroundColor: colors.border }]} />

            {/* Address */}
            <View style={styles.cancelAddressRow}>
              <Ionicons name="location-sharp" size={16} color={Colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={[styles.cancelAddressLabel, { color: colors.textSecondary }]}>Delivery Address</Text>
                <Text style={[styles.cancelAddressText, { color: colors.text }]} numberOfLines={3}>
                  {formatFullDeliveryAddress(order?.deliveryAddressSnapshot || order?.selectedAddress || order?.deliveryAddress) || 'Customer Address, Rabkavi Banhatti'}
                </Text>
              </View>
            </View>
          </>
        )}

        {/* Bill breakdown */}
        <View style={styles.cancelBillDetails}>
          <View style={styles.cancelBillRow}>
            <Text style={[styles.cancelBillLabel, { color: colors.textSecondary }]}>Payment Method</Text>
            <Text style={[styles.cancelBillValue, { color: colors.text }]}>
              {order?.paymentMethod === 'MANUAL_UPI' ? '📱 Manual UPI' : '💵 Cash on Delivery'}
            </Text>
          </View>
          <View style={styles.cancelBillRow}>
            <Text style={[styles.cancelBillLabel, { color: colors.textSecondary }]}>Payment Status</Text>
            <View style={styles.cancelStatusPill}>
              <Text style={styles.cancelStatusPillText}>Cancelled</Text>
            </View>
          </View>
          <View style={[styles.cancelBillRow, { marginTop: 4 }]}>
            <Text style={[styles.cancelBillTotalLabel, { color: colors.text }]}>Total Amount</Text>
            <Text style={[styles.cancelBillTotalValue, { color: Colors.primary }]}>₹{order?.totalAmount || order?.amount || 0}</Text>
          </View>
        </View>
      </View>

      {/* ─── 5. PRIMARY & SECONDARY ACTION BUTTONS ─────────────────── */}
      <View style={styles.cancelActionsWrap}>
        <TouchableOpacity
          onPress={onExplore}
          style={styles.cancelExploreBtn}
          activeOpacity={0.85}
          id="cancelled-explore-food-btn"
        >
          <LinearGradient
            colors={['#15803D', '#166534']}
            style={styles.cancelExploreGradient}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
          >
            <Ionicons name={isRide ? "car-sport" : "restaurant"} size={18} color="#FFFFFF" />
            <Text style={styles.cancelExploreText}>{isRide ? 'Book a New Ride' : 'Explore Restaurants & Shops'}</Text>
          </LinearGradient>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={onViewOrders}
          style={[styles.cancelOrdersBtn, { borderColor: colors.border, backgroundColor: colors.card }]}
          activeOpacity={0.8}
          id="cancelled-view-orders-btn"
        >
          <Ionicons name="receipt-outline" size={16} color={colors.text} />
          <Text style={[styles.cancelOrdersText, { color: colors.text }]}>{isRide ? 'View My Rides' : 'View My Orders'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function DeliveredOrderView({ order, colors, onOrderAgain, onBackHome }) {
  const isRide = order?.serviceType === 'RIDE_BOOKING' || (!!order?.pickupAddress && !!order?.dropAddress);
  const initialRating = order?.rating || 5;
  const initialFeedback = order?.feedback || '';
  const isAlreadySubmitted = Boolean(order?.rating || order?.feedbackSubmittedAt);

  const [rating, setRating] = useState(initialRating);
  const [feedbackText, setFeedbackText] = useState(initialFeedback);
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [feedbackSubmitted, setFeedbackSubmitted] = useState(isAlreadySubmitted);
  const [submittedRating, setSubmittedRating] = useState(order?.rating || null);

  const driverName = order?.driverName || order?.riderName || order?.assignedDriver?.driverName || null;
  const restaurantName = order?.restaurantName || order?.storeName || 'Merchant Store';
  const totalAmount = order?.totalAmount || order?.amount || order?.estimatedFare || 0;
  const isCod = order?.paymentMethod === 'COD' || order?.paymentMethod === 'cod' || !order?.paymentMethod;
  const deliveredDate = formatOrderDate(order?.deliveredAt || order?.completedAt || order?.timeline?.delivered || order?.timeline?.ride_completed || order?.updatedAt);

  const handleSubmitFeedback = async () => {
    if (feedbackSubmitted || isSubmittingFeedback) return;
    setIsSubmittingFeedback(true);
    try {
      await submitOrderFeedback(
        order?.id || order?.orderId,
        order?.customerId || 'cust_guest',
        rating,
        feedbackText,
        order?.restaurantId || null
      );
      setFeedbackSubmitted(true);
      setSubmittedRating(rating);
      Toast.success(isRide ? 'Thank you for rating your driver! ⭐' : 'Thank you for your feedback! ⭐');
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
    } catch (err) {
      console.error('[Feedback Submission Notice]:', err);
      Toast.error(err?.message || 'Could not submit feedback');
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  return (
    <View style={styles.deliveredContainer}>
      {/* ─── 1. HERO CELEBRATION CARD ───────────────────────────────── */}
      <LinearGradient
        colors={isRide ? ['#2196F3', '#0D47A1'] : [Colors.primary, Colors.primaryDark]}
        style={[styles.deliveredHeroCard, Shadow.md]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      >
        <View style={styles.deliveredHeroIconWrap}>
          <Text style={{ fontSize: 36 }}>{isRide ? '🚕' : '🎉'}</Text>
        </View>
        <Text style={styles.deliveredHeroTitle}>{isRide ? '🎉 Ride Completed' : '🎉 Enjoy Your Order!'}</Text>
        <Text style={styles.deliveredHeroSubtitle}>
          {isRide
            ? 'Thanks for riding with NammaMayur!'
            : `Your order from ${restaurantName} has been delivered successfully.`}
        </Text>
        {deliveredDate ? (
          <View style={styles.deliveredTimeBadge}>
            <Ionicons name="checkmark-done-circle" size={13} color="#DCFCE7" />
            <Text style={styles.deliveredTimeText}>Delivered Successfully • {deliveredDate}</Text>
          </View>
        ) : null}
      </LinearGradient>

      {/* ─── 2. FINAL PAYMENT STATUS CARD ───────────────────────────── */}
      <View style={[styles.deliveredCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
        <View style={styles.deliveredPaymentRow}>
          <View style={styles.deliveredPaymentIconWrap}>
            <Ionicons name="checkmark-circle" size={22} color="#15803D" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.deliveredPaymentTitle, { color: colors.text }]}>
              {isCod ? (isRide ? '✓ Fare Paid (Cash)' : '✓ Cash Collected') : '✓ Payment Verified'}
            </Text>
            <Text style={[styles.deliveredPaymentSub, { color: colors.textSecondary }]}>
              {isRide
                ? (isCod ? `Driver ${driverName || 'Staff Driver'} confirmed cash collection of ₹${totalAmount}` : `UPI payment of ₹${totalAmount} verified`)
                : (isCod ? `Rider collected ₹${totalAmount} via Cash on Delivery` : `Manual UPI payment of ₹${totalAmount} verified`)}
            </Text>
          </View>
          <Text style={[styles.deliveredPaymentAmount, { color: isRide ? '#2196F3' : Colors.primary }]}>₹{totalAmount}</Text>
        </View>
      </View>

      {/* ─── 2B. RIDER / DRIVER INFORMATION (IF AVAILABLE) ──────────── */}
      {driverName ? (
        <View style={[styles.deliveredCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(37,99,235,0.12)', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={isRide ? "car-sport" : "bicycle"} size={20} color="#2563EB" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 11, color: colors.textSecondary, fontFamily: FontFamily.semiBold }}>
                {isRide ? 'TAXI DRIVER' : 'DELIVERY PARTNER'}
              </Text>
              <Text style={{ fontSize: 14, color: colors.text, fontFamily: FontFamily.bold }}>
                {driverName}
              </Text>
            </View>
            <View style={{ backgroundColor: 'rgba(16,185,129,0.12)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 12 }}>
              <Text style={{ fontSize: 11, color: '#10B981', fontFamily: FontFamily.bold }}>✓ Completed</Text>
            </View>
          </View>
        </View>
      ) : null}

      {/* ─── 3. CUSTOMER FEEDBACK & 1-5 STAR RATING CARD ─────────────── */}
      <View style={[styles.deliveredCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
        <View style={styles.feedbackHeader}>
          <Text style={{ fontSize: 20 }}>⭐</Text>
          <Text style={[styles.feedbackTitle, { color: colors.text }]}>{isRide ? 'Rate your ride & driver' : 'How was your experience?'}</Text>
        </View>

        {feedbackSubmitted ? (
          <View style={styles.feedbackSuccessBox}>
            <View style={styles.feedbackSuccessStars}>
              {[1, 2, 3, 4, 5].map((star) => (
                <Ionicons
                  key={star}
                  name={star <= (submittedRating || rating) ? 'star' : 'star-outline'}
                  size={24}
                  color="#F59E0B"
                />
              ))}
            </View>
            <Text style={styles.feedbackSuccessText}>✓ Thank you for your feedback! ({submittedRating || rating}/5 ★)</Text>
            {feedbackText ? (
              <Text style={[styles.feedbackCommentPreview, { color: colors.textSecondary }]}>
                "{feedbackText}"
              </Text>
            ) : null}
          </View>
        ) : (
          <>
            <Text style={[styles.feedbackSubtitle, { color: colors.textSecondary }]}>
              {isRide ? 'Rate your trip and driver experience (optional)' : 'Rate your food and delivery partner (optional)'}
            </Text>

            <View style={styles.interactiveStarRow}>
              {[1, 2, 3, 4, 5].map((star) => (
                <TouchableOpacity
                  key={star}
                  onPress={() => {
                    setRating(star);
                    Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Light);
                  }}
                  style={styles.starTouchTarget}
                  activeOpacity={0.7}
                  id={`rating-star-${star}`}
                >
                  <Ionicons
                    name={star <= rating ? 'star' : 'star-outline'}
                    size={36}
                    color={star <= rating ? '#F59E0B' : 'rgba(156, 163, 175, 0.4)'}
                  />
                  <Text style={[styles.starNumberText, { color: star <= rating ? '#F59E0B' : colors.textSecondary }]}>
                    {star}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={[styles.feedbackInputBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <TextInput
                style={[styles.feedbackTextInput, { color: colors.text }]}
                placeholder={isRide ? "Tell us about your ride (driver courteous, safe driving, etc.)..." : "Tell us about your experience (optional)..."}
                placeholderTextColor={colors.textSecondary}
                value={feedbackText}
                onChangeText={setFeedbackText}
                multiline
                numberOfLines={3}
                id="feedback-text-input"
              />
            </View>

            <TouchableOpacity
              onPress={handleSubmitFeedback}
              disabled={isSubmittingFeedback}
              style={styles.submitFeedbackBtn}
              activeOpacity={0.8}
              id="submit-feedback-btn"
            >
              <LinearGradient colors={isRide ? ['#2196F3', '#0D47A1'] : [Colors.primary, Colors.primaryDark]} style={styles.submitFeedbackGradient}>
                <Ionicons name="send" size={16} color="#FFFFFF" />
                <Text style={styles.submitFeedbackBtnText}>
                  {isSubmittingFeedback ? 'Submitting...' : 'Submit Feedback'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
          </>
        )}
      </View>

      {/* ─── 4. TRIP / ORDER SUMMARY RECAP ─────────────────────────── */}
      <View style={[styles.deliveredCard, { backgroundColor: colors.card, borderColor: colors.border }, Shadow.sm]}>
        <Text style={[styles.recapTitle, { color: colors.text }]}>{isRide ? 'Trip Summary & Route' : 'Delivered Items'}</Text>
        
        {isRide ? (
          <View style={{ gap: 12, marginTop: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <Ionicons name="location" size={18} color="#2196F3" style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, color: colors.textSecondary, fontFamily: FontFamily.semiBold }}>PICKUP LOCATION</Text>
                <Text style={{ fontSize: 13, color: colors.text, fontFamily: FontFamily.medium }}>{safeAddressString(order?.pickupAddress, 'Banhatti')}</Text>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
              <Ionicons name="navigate" size={18} color="#15803D" style={{ marginTop: 2 }} />
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 11, color: colors.textSecondary, fontFamily: FontFamily.semiBold }}>DESTINATION DROP</Text>
                <Text style={{ fontSize: 13, color: colors.text, fontFamily: FontFamily.medium }}>{safeAddressString(order?.dropAddress, 'Destination')}</Text>
              </View>
            </View>
            <View style={[styles.divider, { backgroundColor: colors.border }]} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ fontSize: 12, color: colors.textSecondary }}>Vehicle: <Text style={{ color: colors.text, fontFamily: FontFamily.bold }}>Namma {order?.vehicleType || 'Taxi'}</Text></Text>
              <Text style={{ fontSize: 12, color: colors.textSecondary }}>Distance: <Text style={{ color: colors.text, fontFamily: FontFamily.bold }}>{order?.distanceKm || 'Direct'}</Text></Text>
            </View>
          </View>
        ) : (
          <>
            <View style={styles.recapItemsWrap}>
              {Array.isArray(order?.orderedItems) && order.orderedItems.length > 0 ? (
                order.orderedItems.map((item, idx) => (
                  <View key={idx} style={styles.recapItemRow}>
                    <View style={[styles.vegDot, { borderColor: item.isVeg !== false ? Colors.success : Colors.error }]}>
                      <View style={[styles.vegDotInner, { backgroundColor: item.isVeg !== false ? Colors.success : Colors.error }]} />
                    </View>
                    <Text style={[styles.recapItemName, { color: colors.text }]} numberOfLines={1}>
                      {item.name} <Text style={{ color: colors.textSecondary }}>x{item.quantity || 1}</Text>
                    </Text>
                    <Text style={[styles.recapItemPrice, { color: colors.text }]}>₹{(item.price || 0) * (item.quantity || 1)}</Text>
                  </View>
                ))
              ) : Array.isArray(order?.items) && order.items.length > 0 ? (
                order.items.map((item, idx) => (
                  <View key={idx} style={styles.recapItemRow}>
                    <View style={[styles.vegDot, { borderColor: item.isVeg !== false ? Colors.success : Colors.error }]}>
                      <View style={[styles.vegDotInner, { backgroundColor: item.isVeg !== false ? Colors.success : Colors.error }]} />
                    </View>
                    <Text style={[styles.recapItemName, { color: colors.text }]} numberOfLines={1}>
                      {typeof item === 'string' ? item : item.name || 'Item'} <Text style={{ color: colors.textSecondary }}>x{item.quantity || 1}</Text>
                    </Text>
                    <Text style={[styles.recapItemPrice, { color: colors.text }]}>₹{(item.price || 0) * (item.quantity || 1)}</Text>
                  </View>
                ))
              ) : (
                <Text style={[styles.recapSimpleText, { color: colors.text }]}>
                  {typeof order?.items === 'string' ? order.items : 'Items in order'}
                </Text>
              )}
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View style={styles.recapAddressRow}>
              <Ionicons name="location-sharp" size={16} color={Colors.primary} />
              <Text style={[styles.recapAddressText, { color: colors.textSecondary }]}>
                {formatFullDeliveryAddress(order?.deliveryAddressSnapshot || order?.selectedAddress || order?.deliveryAddress) || 'Customer Address, Banahatti'}
              </Text>
            </View>
          </>
        )}
      </View>

      {/* ─── 5. POST-DELIVERY ACTIONS ───────────────────────────────── */}
      <View style={styles.deliveredActionsCard}>
        <TouchableOpacity
          onPress={onOrderAgain}
          style={styles.orderAgainBtn}
          activeOpacity={0.8}
          id="delivered-order-again-btn"
        >
          <LinearGradient colors={isRide ? ['#2196F3', '#0D47A1'] : [Colors.primary, Colors.primaryDark]} style={styles.orderAgainGradient}>
            <Ionicons name={isRide ? "car-sport-outline" : "repeat"} size={18} color="#FFFFFF" />
            <Text style={styles.orderAgainBtnText}>{isRide ? 'Book Another Ride' : 'Order Again'}</Text>
          </LinearGradient>
        </TouchableOpacity>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
          <TouchableOpacity
            onPress={() => router.replace(isRide ? '/(tabs)/taxi' : '/(tabs)/orders')}
            style={[styles.backHomeBtn, { flex: 1, borderColor: colors.border, backgroundColor: colors.card }]}
            activeOpacity={0.8}
            id="delivered-view-orders-btn"
          >
            <Ionicons name="receipt-outline" size={16} color={colors.text} />
            <Text style={[styles.backHomeBtnText, { color: colors.text }]}>
              {isRide ? 'My Rides' : 'My Orders'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            onPress={onBackHome}
            style={[styles.backHomeBtn, { flex: 1, borderColor: colors.border, backgroundColor: colors.card }]}
            activeOpacity={0.8}
            id="delivered-back-home-btn"
          >
            <Ionicons name="home-outline" size={16} color={colors.text} />
            <Text style={[styles.backHomeBtnText, { color: colors.text }]}>Home</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

function DeliveryVerificationCard({ order, isRide, colors, onRequestNewOtp, isRequestingOtp }) {
  const isVerified = order?.otp?.status === 'VERIFIED' || order?.otpVerified === true;
  const isLocked = order?.otp?.status === 'LOCKED' || order?.otpLocked === true || (order?.otp?.attempts || order?.otpAttempts || 0) >= 5;
  const expiresAtDate = order?.otp?.expiresAt ? new Date(order.otp.expiresAt) : order?.otpExpiresAt ? new Date(order.otpExpiresAt) : null;
  const isExpired = expiresAtDate && expiresAtDate < new Date();
  const rawOtpCode = order?.otp?.code || order?.deliveryOtp || null;
  const digits = rawOtpCode ? String(rawOtpCode).padStart(4, '0').split('') : null;

  const title = isRide ? '🚕 Passenger Ride Verification' : '🔐 Delivery Verification Code';
  const advisory = isRide
    ? 'Share this 4-digit code with your driver upon boarding to start the ride.'
    : 'Share this 4-digit code with your delivery partner only when you receive your order.';

  return (
    <View style={[styles.otpCard, { backgroundColor: colors.card }, Shadow.sm]}>
      <View style={styles.otpCardHeader}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={[styles.otpIconBadge, isVerified && styles.otpIconBadgeVerified]}>
            <Ionicons name={isVerified ? "checkmark-circle" : "shield-checkmark"} size={18} color={isVerified ? "#15803D" : Colors.primary} />
          </View>
          <Text style={[styles.otpCardTitle, { color: colors.text }]}>{title}</Text>
        </View>
        {isVerified && (
          <View style={styles.verifiedPill}>
            <Ionicons name="checkmark" size={12} color="#15803D" />
            <Text style={styles.verifiedPillText}>{isRide ? 'Passenger Verified' : 'Delivery Verified'}</Text>
          </View>
        )}
      </View>

      {isVerified ? (
        <View style={styles.otpVerifiedContent}>
          <View style={styles.otpMaskedDigitsRow}>
            {['•', '•', '•', '•'].map((d, i) => (
              <View key={i} style={[styles.otpMaskedBox, { backgroundColor: 'rgba(21, 128, 61, 0.1)', borderColor: '#15803D' }]}>
                <Text style={[styles.otpMaskedText, { color: '#15803D' }]}>{d}</Text>
              </View>
            ))}
          </View>
          <View style={{ alignItems: 'center', marginTop: 4 }}>
            <Text style={[styles.otpVerifiedSuccessNote, { color: '#15803D', fontFamily: FontFamily.bold, fontSize: FontSize.sm }]}>
              {isRide ? '✓ Passenger Verified' : '✓ Delivery Verification Completed'}
            </Text>
            <Text style={{ fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: colors.textSecondary, marginTop: 2 }}>
              Verified at {order?.otp?.verifiedAt ? new Date(order.otp.verifiedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : (order?.otpVerifiedAt ? new Date(order.otpVerifiedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : 'Just now')} • {order?.otp?.verifiedByName || order?.driverName || order?.riderName || 'Staff Partner'}
            </Text>
          </View>
        </View>
      ) : isLocked ? (
        <View style={styles.otpLockedBox}>
          <Ionicons name="alert-circle" size={24} color="#DC2626" />
          <Text style={styles.otpLockedTitle}>Verification Locked</Text>
          <Text style={styles.otpLockedDesc}>Too many incorrect attempts (5/5). Please generate a new code.</Text>
          <TouchableOpacity
            onPress={onRequestNewOtp}
            disabled={isRequestingOtp}
            style={styles.requestNewOtpBtn}
            id="request-new-otp-locked-btn"
          >
            <Ionicons name="refresh" size={16} color="#FFFFFF" />
            <Text style={styles.requestNewOtpText}>{isRequestingOtp ? 'Generating...' : 'Request New Code'}</Text>
          </TouchableOpacity>
        </View>
      ) : isExpired ? (
        <View style={styles.otpLockedBox}>
          <Ionicons name="time" size={24} color="#F59E0B" />
          <Text style={[styles.otpLockedTitle, { color: '#B45309' }]}>Verification Code Expired</Text>
          <Text style={styles.otpLockedDesc}>The code validity has expired. Tap below to generate a new code.</Text>
          <TouchableOpacity
            onPress={onRequestNewOtp}
            disabled={isRequestingOtp}
            style={[styles.requestNewOtpBtn, { backgroundColor: '#F59E0B' }]}
            id="request-new-otp-expired-btn"
          >
            <Ionicons name="refresh" size={16} color="#FFFFFF" />
            <Text style={styles.requestNewOtpText}>{isRequestingOtp ? 'Generating...' : 'Generate New Code'}</Text>
          </TouchableOpacity>
        </View>
      ) : digits ? (
        <>
          <Text style={[styles.otpAdvisory, { color: colors.textSecondary }]}>{advisory}</Text>
          <View style={styles.otpDigitsRow}>
            {digits.map((digit, index) => (
              <View key={index} style={styles.otpDigitBox}>
                <Text style={styles.otpDigitText}>{digit}</Text>
              </View>
            ))}
          </View>
          <View style={styles.otpSecurityWarningRow}>
            <Ionicons name="information-circle" size={14} color="#DC2626" />
            <Text style={styles.otpSecurityWarningText}>
              Do not share this code before receiving your order / boarding.
            </Text>
          </View>
        </>
      ) : (
        <View style={{ paddingVertical: 16, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={Colors.primary} />
          <Text style={{ fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: colors.textSecondary, marginTop: 6 }}>
            Generating secure verification code...
          </Text>
        </View>
      )}
    </View>
  );
}

function TaxiWaitingLiveCard({ order, colors }) {
  const [now, setNow] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  if (!order || !order.driverArrivedAt) return null;

  const waitingDetails = calculateLiveWaitingDetails({
    driverArrivedAt: order.driverArrivedAt,
    waitingTimerStopsAt: order.waitingTimerStopsAt,
    rideStartedAt: order.rideStartedAt,
    currentTime: now,
    fareConfig: order.fareConfigSnapshot,
  });

  const isTripInProgress = order.status === 'ride_started' || order.status === 'in_progress';
  const isTripCompleted = order.status === 'ride_completed' || order.status === 'delivered';

  if (isTripCompleted) return null;

  const driverName = order.driverName || order.riderName || order.assignedDriver?.driverName || 'Driver';
  const vehicleType = (order.vehicleType || 'AUTO').toUpperCase();
  const vehicleNumber = order.vehicleNumber || order.assignedDriver?.vehicleNumber || 'KA-XX-XX-XXXX';

  if (isTripInProgress) {
    const rideStartedMs = order.rideStartedAt ? new Date(order.rideStartedAt).getTime() : now.getTime();
    const tripElapsedSec = Math.max(0, Math.floor((now.getTime() - rideStartedMs) / 1000));
    const tripTimerDisplay = formatTimerMmSs(tripElapsedSec);

    return (
      <View style={[styles.taxiWaitingCard, { backgroundColor: colors.card, borderColor: '#3B82F6' }, Shadow.sm]}>
        <View style={styles.taxiWaitingHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={[styles.waitingPulseDot, { backgroundColor: '#3B82F6' }]} />
            <Text style={[styles.taxiWaitingBadge, { color: '#3B82F6' }]}>🟢 TRIP IN PROGRESS</Text>
          </View>
          <Text style={[styles.taxiWaitingTimer, { color: '#3B82F6' }]}>{tripTimerDisplay}</Text>
        </View>
        <Text style={[styles.taxiWaitingSubtext, { color: colors.textSecondary }]}>
          En route to destination with {driverName} ({vehicleType} • {vehicleNumber})
        </Text>
        {waitingDetails.billableWaitingMinutes > 0 && (
          <View style={styles.waitingSummaryRow}>
            <Text style={[styles.waitingSummaryText, { color: '#F59E0B' }]}>
              ⏱ Pickup Waiting: {waitingDetails.billableWaitingMinutes} min billable (₹{waitingDetails.accruedWaitingCharge})
            </Text>
          </View>
        )}
      </View>
    );
  }

  // Driver Arrived Waiting State
  if (waitingDetails.isFreeWaiting) {
    return (
      <View style={[styles.taxiWaitingCard, { backgroundColor: colors.card, borderColor: '#10B981' }, Shadow.sm]}>
        <View style={styles.taxiWaitingHeader}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={[styles.waitingPulseDot, { backgroundColor: '#10B981' }]} />
            <Text style={[styles.taxiWaitingBadge, { color: '#10B981' }]}>🟢 DRIVER HAS ARRIVED</Text>
          </View>
          <View style={styles.freeTimerPill}>
            <Ionicons name="time-outline" size={14} color="#065F46" />
            <Text style={styles.freeTimerText}>{waitingDetails.freeTimerDisplay}</Text>
          </View>
        </View>

        <Text style={[styles.taxiWaitingTitle, { color: colors.text }]}>
          {driverName} is waiting at your pickup point
        </Text>
        <Text style={[styles.taxiWaitingSubtext, { color: colors.textSecondary }]}>
          {vehicleType} • {vehicleNumber} • Share OTP with driver to start ride.
        </Text>

        <View style={styles.freeWaitingInfoBox}>
          <Ionicons name="shield-checkmark" size={15} color="#10B981" />
          <Text style={styles.freeWaitingInfoText}>
            FREE WAITING: {waitingDetails.freeTimerDisplay} remaining (No waiting charge during this 5-minute grace period).
          </Text>
        </View>
      </View>
    );
  }

  // Paid Waiting State (> 5 Minutes)
  return (
    <View style={[styles.taxiWaitingCard, { backgroundColor: colors.card, borderColor: '#F59E0B' }, Shadow.sm]}>
      <View style={styles.taxiWaitingHeader}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <View style={[styles.waitingPulseDot, { backgroundColor: '#F59E0B' }]} />
          <Text style={[styles.taxiWaitingBadge, { color: '#D97706' }]}>🟠 WAITING CHARGE ACTIVE</Text>
        </View>
        <View style={styles.paidTimerPill}>
          <Ionicons name="time" size={14} color="#9A3412" />
          <Text style={styles.paidTimerText}>+{waitingDetails.paidTimerDisplay}</Text>
        </View>
      </View>

      <Text style={[styles.taxiWaitingTitle, { color: colors.text }]}>
        Driver is waiting for passenger
      </Text>

      <View style={styles.waitingMetricsGrid}>
        <View style={styles.waitingMetricItem}>
          <Text style={styles.waitingMetricLabel}>Grace Period</Text>
          <Text style={[styles.waitingMetricValue, { color: colors.text }]}>05:00 Free</Text>
        </View>
        <View style={styles.waitingMetricItem}>
          <Text style={styles.waitingMetricLabel}>Paid Waiting</Text>
          <Text style={[styles.waitingMetricValue, { color: '#F59E0B' }]}>{waitingDetails.paidTimerDisplay}</Text>
        </View>
        <View style={styles.waitingMetricItem}>
          <Text style={styles.waitingMetricLabel}>Rate</Text>
          <Text style={[styles.waitingMetricValue, { color: colors.text }]}>₹{waitingDetails.waitingRatePerMinute}/min</Text>
        </View>
        <View style={styles.waitingMetricItem}>
          <Text style={styles.waitingMetricLabel}>Waiting Fee</Text>
          <Text style={[styles.waitingMetricValue, { color: '#DC2626', fontFamily: FontFamily.bold }]}>₹{waitingDetails.accruedWaitingCharge}</Text>
        </View>
      </View>

      <View style={styles.paidWaitingAlertBox}>
        <Ionicons name="alert-circle" size={15} color="#D97706" />
        <Text style={styles.paidWaitingAlertText}>
          Waiting charges of ₹{waitingDetails.waitingRatePerMinute}/min are active. Share your OTP with the driver to start the trip and stop the timer.
        </Text>
      </View>
    </View>
  );
}

function TaxiFareBreakdownCard({ order, colors }) {
  const [expanded, setExpanded] = useState(false);

  if (!order) return null;

  const fareResult = calculateAuthoritativeTaxiFare({
    ride: order,
    actualDistanceKm: order.actualDistanceKm,
    actualDurationMinutes: order.actualDurationMinutes,
  });

  const b = fareResult.breakdown;
  const isCompleted = order.status === 'ride_completed' || order.status === 'delivered';
  const currentTotal = Number(isCompleted ? (order.finalFare || fareResult.finalFare) : (order.totalAmount || order.estimatedFare)) || 0;

  return (
    <View style={[styles.taxiBillCard, { backgroundColor: colors.card }, Shadow.sm]}>
      <View style={styles.taxiBillHeader}>
        <View style={{ flex: 1 }}>
          <Text style={[styles.taxiBillTitle, { color: colors.text }]}>
            {isCompleted ? '🏁 Final Trip Fare' : '🚕 Live Taxi Fare Breakdown'}
          </Text>
          <Text style={[styles.taxiBillSubtitle, { color: colors.textSecondary }]}>
            {isCompleted ? 'Calculated from actual lifecycle timestamps' : 'Dynamic rate based on distance and live waiting'}
          </Text>
        </View>
        <Text style={[styles.taxiBillMainAmount, { color: Colors.primary }]}>
          ₹{currentTotal}
        </Text>
      </View>

      {/* Comparison: Estimated vs Final Difference */}
      {isCompleted && Number(fareResult.fareDifference || 0) !== 0 && (
        <View style={[styles.fareDiffBadge, { backgroundColor: fareResult.fareDifference > 0 ? '#FEF3C7' : '#DCFCE7' }]}>
          <Ionicons
            name={fareResult.fareDifference > 0 ? 'trending-up' : 'trending-down'}
            size={14}
            color={fareResult.fareDifference > 0 ? '#92400E' : '#166534'}
          />
          <Text style={[styles.fareDiffText, { color: fareResult.fareDifference > 0 ? '#92400E' : '#166534' }]}>
            Estimated: ₹{Number(fareResult.estimatedFare) || 0} • Final: ₹{Number(fareResult.finalFare) || 0} ({fareResult.fareDifference > 0 ? `+₹${fareResult.fareDifference}` : `-₹${Math.abs(fareResult.fareDifference)}`})
          </Text>
        </View>
      )}

      {/* Admin Adjustment Note */}
      {fareResult.isFareAdjusted && (
        <View style={styles.fareAdjustmentBanner}>
          <Ionicons name="information-circle" size={15} color="#2563EB" />
          <Text style={styles.fareAdjustmentBannerText}>
            Admin Adjustment: {fareResult.adjustmentAmount >= 0 ? `+₹${fareResult.adjustmentAmount}` : `-₹${Math.abs(fareResult.adjustmentAmount)}`} ({b.adjustmentReason || 'Operational correction'})
          </Text>
        </View>
      )}

      {/* Toggle View Fare Breakdown */}
      <TouchableOpacity
        onPress={() => setExpanded(!expanded)}
        style={styles.expandBreakdownBtn}
        activeOpacity={0.7}
        id="toggle-taxi-fare-breakdown-btn"
      >
        <Text style={styles.expandBreakdownText}>
          {expanded ? '▲ Hide Fare Breakdown' : '▼ View Detailed Fare Breakdown'}
        </Text>
      </TouchableOpacity>

      {expanded && (
        <View style={styles.detailedBreakdownList}>
          <View style={styles.breakdownItemRow}>
            <Text style={[styles.breakdownItemLabel, { color: colors.textSecondary }]}>Base Fare ({Number(b.baseDistanceKm) || 2} km included)</Text>
            <Text style={[styles.breakdownItemVal, { color: colors.text }]}>₹{Number(b.baseFare) || 35}</Text>
          </View>

          <View style={styles.breakdownItemRow}>
            <Text style={[styles.breakdownItemLabel, { color: colors.textSecondary }]}>
              Distance Charge ({Number(b.actualDistanceKm) || 0} km • extra {Number(b.extraDistanceKm) || 0} km @ ₹{Number(b.perKmFare) || 15}/km)
            </Text>
            <Text style={[styles.breakdownItemVal, { color: colors.text }]}>₹{Number(b.distanceCost) || 0}</Text>
          </View>

          <View style={styles.breakdownItemRow}>
            <Text style={[styles.breakdownItemLabel, { color: colors.textSecondary }]}>
              Trip Duration ({Number(b.actualDurationMinutes) || 0} mins @ ₹{Number(b.perMinuteFare) || 0}/min)
            </Text>
            <Text style={[styles.breakdownItemVal, { color: colors.text }]}>₹{Number(b.timeCost) || 0}</Text>
          </View>

          <View style={styles.breakdownItemRow}>
            <Text style={[styles.breakdownItemLabel, { color: colors.textSecondary }]}>
              Free Waiting Allowance ({Number(b.freeWaitingMinutes) || 5} mins)
            </Text>
            <Text style={[styles.breakdownItemVal, { color: '#10B981' }]}>₹0 (Free)</Text>
          </View>

          {Number(b.billableWaitingMinutes || 0) > 0 && (
            <View style={styles.breakdownItemRow}>
              <Text style={[styles.breakdownItemLabel, { color: '#D97706', fontFamily: FontFamily.semiBold }]}>
                Paid Waiting Charge ({b.billableWaitingMinutes} mins @ ₹{Number(b.waitingRatePerMinute) || 2}/min)
              </Text>
              <Text style={[styles.breakdownItemVal, { color: '#D97706', fontFamily: FontFamily.bold }]}>
                ₹{Number(b.waitingCost) || 0}
              </Text>
            </View>
          )}

          {Number(b.discount || 0) > 0 && (
            <View style={styles.breakdownItemRow}>
              <Text style={[styles.breakdownItemLabel, { color: Colors.success }]}>Promo Discount</Text>
              <Text style={[styles.breakdownItemVal, { color: Colors.success }]}>-₹{b.discount}</Text>
            </View>
          )}

          {Number(b.adjustmentAmount || 0) !== 0 && (
            <View style={styles.breakdownItemRow}>
              <Text style={[styles.breakdownItemLabel, { color: '#2563EB' }]}>Admin Fare Adjustment</Text>
              <Text style={[styles.breakdownItemVal, { color: '#2563EB' }]}>
                {b.adjustmentAmount > 0 ? `+₹${b.adjustmentAmount}` : `-₹${Math.abs(b.adjustmentAmount)}`}
              </Text>
            </View>
          )}

          <View style={[styles.breakdownItemRow, styles.breakdownTotalRow, { borderTopColor: colors.border }]}>
            <Text style={[styles.breakdownTotalLabel, { color: colors.text }]}>Final Total</Text>
            <Text style={[styles.breakdownTotalVal, { color: Colors.primary }]}>₹{currentTotal}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

export function resolveTrackingStepAndStatus(data) {
  if (!data) {
    return { stepIndex: 0, statusText: 'Waiting for confirmation...' };
  }
  const isRideOrder = data.serviceType === 'RIDE_BOOKING' || (!!data.pickupAddress && !!data.dropAddress);
  const isGrocery = data.serviceType === 'GROCERY_REQUEST' || (typeof data.id === 'string' && (data.id.startsWith('#GROC') || data.id.startsWith('GROC')));
  const rawStatus = String(data.status || 'pending_admin_review').toLowerCase().trim();

  const isCancelled = (
    rawStatus === 'cancelled' ||
    rawStatus === 'rejected'
  );

  if (isCancelled) {
    const isCancelledByAdmin = (
      data.cancelledBy === 'ADMIN' ||
      data.cancelledByRole === 'ADMIN' ||
      data.cancellationActor === 'ADMIN' ||
      rawStatus === 'rejected'
    );
    const defaultReason = isCancelledByAdmin ? 'Cancelled by Operations' : 'Cancelled by customer';
    const reasonText = data.cancelReason || data.cancellationReason || data.rejectionReason || defaultReason;
    return {
      stepIndex: -1,
      statusText: isCancelledByAdmin ? `${isRideOrder ? 'Ride' : isGrocery ? 'Grocery Request' : 'Order'} Cancelled by Operations • ${reasonText}` : `${isRideOrder ? 'Ride' : isGrocery ? 'Grocery Request' : 'Order'} Cancelled • ${reasonText}`
    };
  }

  const isManualUpi = data.paymentMethod === 'MANUAL_UPI' || data.paymentMethod === 'manual_upi';
  const isPaymentRejected = isManualUpi && (data.paymentStatus === 'rejected' || data.paymentProofStatus === 'rejected');
  const isPaymentPending = isManualUpi && (data.paymentStatus === 'pending_verification' || !data.paymentStatus);
  const isPaymentVerified = !isManualUpi || (data.paymentStatus === 'verified' || data.paymentStatus === 'paid');
  const isDeliveredTerminal = rawStatus === 'delivered' || rawStatus === 'completed' || rawStatus === 'ride_completed' || Boolean(data.deliveredAt) || Boolean(data.completedAt);

  if (isRideOrder) {
    const rideStatusMap = {
      placed: 0,
      requested: 0,
      pending_admin_review: 0,
      admin_accepted: 0,
      pending_driver_assignment: 0,
      driver_assigned: 1,
      rider_assigned: 1,
      driver_accepted: 2,
      rider_accepted: 2,
      driver_arriving: 2,
      arrived: 3,
      driver_arrived: 3,
      ride_started: 4,
      in_progress: 4,
      ride_completed: 5,
      completed: 5,
      delivered: 5,
      cancelled: -1,
      rejected: -1,
    };
    let stepIndex = rideStatusMap[rawStatus] !== undefined ? rideStatusMap[rawStatus] : 0;
    if (isDeliveredTerminal) stepIndex = 5;

    // Manual UPI rides that are not verified must stay at Step 0
    if (isManualUpi && !isPaymentVerified && !isDeliveredTerminal) {
      stepIndex = 0;
    }

    let text = 'Ride Request Submitted • Waiting for Operations confirmation';
    if (stepIndex === 0) {
      if (isPaymentRejected) {
        text = 'Payment proof rejected • Please upload replacement screenshot';
      } else if (isPaymentPending) {
        if (data.recoveryState === 'payment_retry_requested' || data.paymentProofResubmittedAt) {
          text = `Replacement proof (v${data.paymentProofVersion || 2}) submitted • Awaiting Admin verification`;
        } else {
          text = 'Payment proof uploaded • Awaiting Admin verification';
        }
      } else if (rawStatus === 'admin_accepted') {
        text = 'Ride Accepted • Operations is assigning a driver';
      } else {
        text = 'Ride Request Submitted • Waiting for Operations confirmation';
      }
    } else if (stepIndex === 1) {
      text = (data.driverName || data.riderName ? `Driver ${data.driverName || data.riderName} assigned • Awaiting driver confirmation` : 'Driver assigned • Awaiting driver confirmation');
    } else if (stepIndex === 2) {
      text = (data.driverName || data.riderName ? `Driver ${data.driverName || data.riderName} is on the way to your pickup point` : 'Driver is on the way to your pickup point');
    } else if (stepIndex === 3) {
      text = (data.driverName || data.riderName ? `Driver ${data.driverName || data.riderName} has arrived at pickup point` : 'Driver has arrived at pickup point');
    } else if (stepIndex === 4) {
      text = 'Trip in progress • Heading towards your destination';
    } else if (stepIndex === 5) {
      text = 'Ride completed! Thank you for riding with NammaMayur 🚖';
    } else if (stepIndex === -1) {
      const isCancelledByAdmin = (data.cancelledBy === 'ADMIN' || data.cancelledByRole === 'ADMIN' || rawStatus === 'rejected');
      text = isCancelledByAdmin ? `Ride Cancelled by Operations • ${data.cancelReason || 'Trip cancelled'}` : `Ride Cancelled • ${data.cancelReason || 'Cancelled by customer'}`;
    }
    return { stepIndex, statusText: text };
  } else if (isGrocery) {
    // Canonical 8-Step Custom Grocery Status Map
    const groceryStatusMap = {
      placed: 0,
      submitted: 0,
      pending_admin_review: 0,
      quote_ready: 1,
      admin_accepted: 2,
      confirmed: 2,
      preparing: 3,
      ready_for_pickup: 4,
      ready: 4,
      rider_assigned: 5,
      rider_accepted: 5,
      dispatched: 5,
      picked_up: 6,
      out_for_delivery: 6,
      on_the_way: 6,
      delivered: 7,
      completed: 7,
      cancelled: -1,
      rejected: -1,
    };

    let stepIndex = groceryStatusMap[rawStatus] !== undefined ? groceryStatusMap[rawStatus] : 0;
    if (isDeliveredTerminal) stepIndex = 7;

    let text = 'Grocery list submitted • Admin calculating live price quote';
    if (stepIndex === 0) {
      text = 'Grocery list submitted • Admin calculating live price quote';
    } else if (stepIndex === 1) {
      text = 'Your grocery quote is ready. Please review and accept.';
    } else if (stepIndex === 2) {
      text = 'Your grocery order is confirmed.';
    } else if (stepIndex === 3) {
      text = 'Your groceries are being prepared.';
    } else if (stepIndex === 4) {
      text = 'Your groceries are packed and ready.';
    } else if (stepIndex === 5) {
      text = (data.riderName ? `Your personal shopper ${data.riderName} has been assigned.` : 'Your personal shopper/rider has been assigned.');
    } else if (stepIndex === 6) {
      text = (data.riderName ? `Your personal shopper ${data.riderName} is on the way to your door.` : 'Your groceries are on the way.');
    } else if (stepIndex === 7) {
      text = 'Groceries delivered! Thank you for shopping with NammaMayur 🧺';
    } else if (stepIndex === -1) {
      text = (data.cancelReason || 'Grocery Request Cancelled');
    }
    return { stepIndex, statusText: text };
  } else {
    // Standard Food/Shop status map
    const statusMap = {
      placed: 0,
      pending_admin_review: 0,
      quote_ready: 0,
      admin_accepted: 1,
      confirmed: 1,
      preparing: 2,
      ready_for_pickup: 3,
      rider_assigned: 4,
      rider_accepted: 4,
      picked_up: 5,
      out_for_delivery: 5,
      on_the_way: 5,
      delivered: 6,
      completed: 6,
      ride_completed: 6,
      cancelled: -1,
      rejected: -1,
    };

    let stepIndex = statusMap[rawStatus] !== undefined ? statusMap[rawStatus] : 0;
    if (isDeliveredTerminal) stepIndex = 6;

    // CRITICAL: Manual UPI orders that are not verified MUST NOT show store acceptance, preparing, or fulfillment
    if (isManualUpi && !isPaymentVerified && !isDeliveredTerminal) {
      stepIndex = 0;
    }

    let text = 'Order placed • Waiting for restaurant confirmation';
    if (stepIndex === 0) {
      if (isPaymentRejected) {
        text = 'Payment proof rejected • Please upload replacement screenshot';
      } else if (isPaymentPending) {
        if (data.recoveryState === 'payment_retry_requested' || data.paymentProofResubmittedAt) {
          text = `Replacement proof (v${data.paymentProofVersion || 2}) submitted • Awaiting Admin verification`;
        } else {
          text = 'Payment proof uploaded • Awaiting Admin verification';
        }
      } else {
        text = 'Order placed • Waiting for restaurant confirmation';
      }
    } else if (stepIndex === 1) {
      text = 'Restaurant has confirmed and accepted your order';
    } else if (stepIndex === 2) {
      text = 'Chef is preparing your fresh meal in the kitchen';
    } else if (stepIndex === 3) {
      text = 'Food is freshly prepared and packed for pickup';
    } else if (stepIndex === 4) {
      text = (data.riderName ? `Delivery rider ${data.riderName} assigned to pickup` : 'Delivery rider assigned to pickup');
    } else if (stepIndex === 5) {
      text = (data.riderName ? `Rider ${data.riderName} is on the way to your address` : 'Rider has picked up food and is heading to your address');
    } else if (stepIndex === 6) {
      text = 'Order has been delivered! Enjoy your meal 🦚';
    } else if (stepIndex === -1) {
      text = (data.cancelReason || 'Order Cancelled');
    }
    return { stepIndex, statusText: text };
  }
}

function isOrderOwnedByCustomer(orderData, currentUser) {
  if (!currentUser || !orderData) {
    if (__DEV__) {
      console.log('[TRACKING_OWNERSHIP] Bypass validation: currentUser or orderData empty', { hasUser: Boolean(currentUser), hasOrder: Boolean(orderData) });
    }
    return true; // Don't block if not yet authenticated or guest
  }

  if (currentUser.role === 'admin' || currentUser.role === 'superadmin' || currentUser.role === 'rider' || currentUser.role === 'driver') {
    if (__DEV__) console.log('[TRACKING_OWNERSHIP] Staff role bypass:', currentUser.role);
    return true;
  }

  const rawUserPhone = currentUser.phone || currentUser.mobileNumber || currentUser.phoneNumber || '';
  const cleanUserPhone = rawUserPhone ? String(rawUserPhone).replace(/\D/g, '').slice(-10) : '';

  const userIds = new Set([
    currentUser.uid,
    currentUser.id,
    currentUser.userId,
    currentUser.phone,
    currentUser.mobileNumber,
    currentUser.phoneNumber,
    cleanUserPhone,
  ].filter(Boolean));

  const rawOrderPhone = orderData.customerPhone || orderData.phone || orderData.customerMobile || orderData.mobileNumber || '';
  const cleanOrderPhone = rawOrderPhone ? String(rawOrderPhone).replace(/\D/g, '').slice(-10) : '';

  const orderCustomerIds = [
    orderData.customerId,
    orderData.userId,
    orderData.uid,
    orderData.customerPhone,
    orderData.phone,
    orderData.customerMobile,
    orderData.mobileNumber,
    cleanOrderPhone,
  ].filter(Boolean);

  // If order has no customer identifier or is guest order, allow access
  if (orderCustomerIds.length === 0 || orderData.customerId === 'cust_guest' || orderData.customerId === 'customer' || !orderData.customerId) {
    if (__DEV__) console.log('[TRACKING_OWNERSHIP] Guest/unassigned order accepted');
    return true;
  }

  // Check if any order customer identifier matches any current user identifier
  const isMatch = orderCustomerIds.some(id => userIds.has(id));

  if (__DEV__) {
    console.log('[TRACKING_OWNERSHIP]', {
      isMatch,
      userIds: Array.from(userIds),
      orderCustomerIds,
      cleanUserPhone,
      cleanOrderPhone,
    });
  }

  return isMatch;
}

export default function OrderTrackingScreen() {
  const mountTimeRef = useRef(Date.now());
  const { colors } = useTheme();
  const { user } = useAuth();
  const userRef = useRef(user);
  userRef.current = user;

  const params = useLocalSearchParams();
  const rawId = params.id || params.orderId;
  const orderId = rawId ? decodeURIComponent(String(rawId)).trim() : '';

  // Synchronously seed initial state from memory cache if available for instant zero-wait render
  const initialCached = React.useMemo(() => (orderId ? getCachedOrder(orderId) : null), [orderId]);
  const initialResolved = React.useMemo(() => (initialCached ? resolveTrackingStepAndStatus(initialCached) : null), [initialCached]);

  if (__DEV__) {
    console.log('[TRACKING_DEBUG] Mount initialized:', {
      orderId,
      rawId,
      hasCached: Boolean(initialCached),
      userUid: user?.uid,
      userId: user?.id,
      userPhone: user?.mobileNumber || user?.phone,
    });
  }

  const [loading, setLoading] = useState(() => !initialCached);
  const [currentStep, setCurrentStep] = useState(() => (initialResolved ? initialResolved.stepIndex : 0));
  const [liveOrder, setLiveOrder] = useState(() => initialCached || null);
  const [statusText, setStatusText] = useState(() => (initialResolved ? initialResolved.statusText : 'Waiting for confirmation...'));
  const [countdown, setCountdown] = useState(25 * 60);
  const [distance, setDistance] = useState('Calculating...');
  const [rtdbLocation, setRtdbLocation] = useState(null);
  const [lastTelemetryUpdate, setLastTelemetryUpdate] = useState(null);
  const [isResubmittingProof, setIsResubmittingProof] = useState(false);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [selectedRating, setSelectedRating] = useState(5);
  const [isUnauthorized, setIsUnauthorized] = useState(false);
  const [isRequestingOtp, setIsRequestingOtp] = useState(false);

  // Grocery Quote Accept / Decline Modal & State
  const [isAcceptingQuote, setIsAcceptingQuote] = useState(false);
  const [isRejectingQuote, setIsRejectingQuote] = useState(false);
  const [showGroceryPaymentModal, setShowGroceryPaymentModal] = useState(false);
  const [groceryPaymentMethod, setGroceryPaymentMethod] = useState('COD');
  const [groceryUtr, setGroceryUtr] = useState('');

  const scrollRef = useRef(null);
  const stepAnims = useRef(GROCERY_TIMELINE_STEPS.map(() => new Animated.Value(0))).current;

  const handleBack = () => {
    const isRide = liveOrder?.serviceType === 'RIDE_BOOKING' || (!!liveOrder?.pickupAddress && !!liveOrder?.dropAddress);
    const isGroc = liveOrder?.serviceType === 'GROCERY_REQUEST' || (typeof liveOrder?.id === 'string' && (liveOrder.id.startsWith('#GROC') || liveOrder.id.startsWith('GROC')));
    safeGoBack(router, isRide ? '/(tabs)/taxi' : isGroc ? '/grocery-request' : '/(tabs)/orders');
  };

  const handleRequestNewOtp = async () => {
    setIsRequestingOtp(true);
    try {
      await requestNewOtp(orderId, user?.uid || 'cust_guest');
      Toast.success('New 4-digit verification code generated!');
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      Toast.error(e?.message || 'Failed to generate new code');
    } finally {
      setIsRequestingOtp(false);
    }
  };

  const handleAcceptGroceryQuote = async () => {
    if (isAcceptingQuote) return;
    setIsAcceptingQuote(true);
    try {
      await acceptGroceryQuote(orderId, {
        customerId: user?.uid || liveOrder?.customerId || 'customer',
        paymentMethod: groceryPaymentMethod,
        utrNumber: groceryPaymentMethod === 'MANUAL_UPI' ? groceryUtr.trim() : null,
      });
      setShowGroceryPaymentModal(false);
      Toast.success(`Quote accepted with ${groceryPaymentMethod === 'MANUAL_UPI' ? 'Manual UPI' : 'Cash on Delivery'}! Order confirmed.`);
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      console.error(e);
      Toast.error('Failed to accept quote. Please try again.');
    } finally {
      setIsAcceptingQuote(false);
    }
  };

  const handleRejectGroceryQuote = async () => {
    if (isRejectingQuote) return;
    setIsRejectingQuote(true);
    try {
      await rejectGroceryQuote(orderId, 'Customer declined quote price');
      Toast.info('Quote rejected. Request has been cancelled.');
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Warning);
    } catch (e) {
      console.error(e);
      Toast.error('Failed to decline quote.');
    } finally {
      setIsRejectingQuote(false);
    }
  };

  // 1. Real-time Firestore Single Order Listener
  useEffect(() => {
    if (!orderId) {
      if (__DEV__) console.warn('[TRACKING_DEBUG] No orderId provided, ending loading state.');
      setLoading(false);
      return;
    }

    if (__DEV__) {
      console.log(`[TRACKING_LISTENER] listenToOrder registered for ${orderId} at +${Date.now() - mountTimeRef.current}ms`);
    }

    const safetyTimer = setTimeout(() => {
      if (__DEV__) {
        console.log(`[TRACKING_DEBUG] Safety timer fired after 2000ms for ${orderId}`);
      }
      setLoading(false);
    }, 2000);

    const unsubscribe = listenToOrder(orderId, (data) => {
      clearTimeout(safetyTimer);
      setLoading(false);

      if (__DEV__) {
        console.log(`[TRACKING_LISTENER] Callback invoked for ${orderId} at +${Date.now() - mountTimeRef.current}ms:`, {
          hasData: Boolean(data),
          docId: data?.id,
          orderId: data?.orderId,
          status: data?.status,
          customerId: data?.customerId,
          customerPhone: data?.customerPhone,
        });
      }

      if (data) {
        const currentUser = userRef.current;
        const isMatch = isOrderOwnedByCustomer(data, currentUser);

        if (!isMatch) {
          if (__DEV__) {
            console.warn('[TRACKING_OWNERSHIP] Mismatch detected -> setting isUnauthorized=true');
          }
          setIsUnauthorized(true);
          return;
        }

        setIsUnauthorized(false);
        setLiveOrder(data);

        const { stepIndex, statusText: resolvedText } = resolveTrackingStepAndStatus(data);
        setCurrentStep(stepIndex);
        setStatusText(resolvedText);
      } else {
        if (__DEV__) {
          console.warn(`[TRACKING_LISTENER] Received null order data for ${orderId}`);
        }
        setLiveOrder(null);
      }
    });

    return () => {
      if (__DEV__) {
        console.log(`[TRACKING_LISTENER] Cleanup / unsubscribe called for ${orderId}`);
      }
      clearTimeout(safetyTimer);
      unsubscribe();
    };
  }, [orderId]);

  // 2. Real-time RTDB Active Telemetry Listener (Decoupled, activates when rider is assigned/active)
  useEffect(() => {
    const isRideOrder = liveOrder?.serviceType === 'RIDE_BOOKING' || (!!liveOrder?.pickupAddress && !!liveOrder?.dropAddress);
    const isGrocery = liveOrder?.serviceType === 'GROCERY_REQUEST' || (typeof liveOrder?.id === 'string' && (liveOrder.id.startsWith('#GROC') || liveOrder.id.startsWith('GROC')));
    const activeThreshold = isRideOrder ? 1 : (isGrocery ? 5 : 4);
    const terminalStep = isRideOrder ? 5 : (isGrocery ? 7 : 6);

    if (!orderId || currentStep < activeThreshold || currentStep === terminalStep || currentStep === -1) {
      setRtdbLocation(null);
      return;
    }

    const rawDropLat = liveOrder?.deliveryAddressSnapshot?.latitude ?? liveOrder?.deliveryAddressSnapshot?.lat ?? liveOrder?.selectedAddress?.latitude ?? liveOrder?.selectedAddress?.lat ?? liveOrder?.dropCoords?.latitude ?? liveOrder?.dropCoords?.lat ?? liveOrder?.deliveryCoords?.latitude ?? liveOrder?.deliveryCoords?.lat ?? liveOrder?.dropLat ?? liveOrder?.customerLat ?? liveOrder?.latitude ?? liveOrder?.lat;
    const rawDropLng = liveOrder?.deliveryAddressSnapshot?.longitude ?? liveOrder?.deliveryAddressSnapshot?.lng ?? liveOrder?.selectedAddress?.longitude ?? liveOrder?.selectedAddress?.lng ?? liveOrder?.dropCoords?.longitude ?? liveOrder?.dropCoords?.lng ?? liveOrder?.deliveryCoords?.longitude ?? liveOrder?.deliveryCoords?.lng ?? liveOrder?.dropLng ?? liveOrder?.customerLng ?? liveOrder?.longitude ?? liveOrder?.lng;

    const parsedDropLat = typeof rawDropLat === 'number' ? rawDropLat : parseFloat(rawDropLat);
    const parsedDropLng = typeof rawDropLng === 'number' ? rawDropLng : parseFloat(rawDropLng);
    const hasValidDropCoords = !isNaN(parsedDropLat) && !isNaN(parsedDropLng) && (parsedDropLat !== 0 || parsedDropLng !== 0) && parsedDropLat >= -90 && parsedDropLat <= 90 && parsedDropLng >= -180 && parsedDropLng <= 180;
    const dropLat = hasValidDropCoords ? parsedDropLat : null;
    const dropLng = hasValidDropCoords ? parsedDropLng : null;

    const handleTelemetry = (telemetry) => {
      if (telemetry && (telemetry.latitude !== 0 || telemetry.longitude !== 0)) {
        setRtdbLocation(telemetry);
        setLastTelemetryUpdate(new Date(telemetry.updatedAt || Date.now()));

        if (dropLat && dropLng) {
          const distKm = calculateDistance(telemetry.latitude, telemetry.longitude, dropLat, dropLng);
          if (distKm !== null && distKm > 0) {
            setDistance(`${distKm} km`);
          } else if (distKm === 0) {
            setDistance('Arrived at your location');
          }
        } else if (liveOrder?.deliveryAddress || liveOrder?.deliveryAddressSnapshot?.address) {
          setDistance('Destination pending');
        }
      }
    };

    const unsubs = [];

    // 1. Listen to active order location channel
    if (orderId) {
      unsubs.push(listenToActiveOrderLocation(orderId, handleTelemetry));
    }
    if (liveOrder?.id && liveOrder.id !== orderId) {
      unsubs.push(listenToActiveOrderLocation(liveOrder.id, handleTelemetry));
    }
    if (liveOrder?.orderId && liveOrder.orderId !== orderId && liveOrder.orderId !== liveOrder.id) {
      unsubs.push(listenToActiveOrderLocation(liveOrder.orderId, handleTelemetry));
    }

    // 2. Also listen directly to the assigned rider's personal fleet telemetry channel
    const riderId = liveOrder?.riderId || liveOrder?.driverId || liveOrder?.assignedDriver?.driverId || liveOrder?.assignedDriverId;
    if (riderId) {
      unsubs.push(listenToRiderLocation(riderId, handleTelemetry));
    }

    return () => {
      unsubs.forEach((u) => {
        try { if (typeof u === 'function') u(); } catch (e) {}
      });
    };
  }, [orderId, currentStep, liveOrder?.id, liveOrder?.orderId, liveOrder?.riderId, liveOrder?.driverId, liveOrder?.assignedDriver?.driverId, liveOrder?.assignedDriverId, liveOrder?.dropLat, liveOrder?.dropLng, liveOrder?.dropCoords, liveOrder?.deliveryCoords, liveOrder?.deliveryAddressSnapshot, liveOrder?.serviceType]);

  // Step animations
  useEffect(() => {
    const isRideOrder = liveOrder?.serviceType === 'RIDE_BOOKING' || (!!liveOrder?.pickupAddress && !!liveOrder?.dropAddress);
    const isGrocery = liveOrder?.serviceType === 'GROCERY_REQUEST' || (typeof liveOrder?.id === 'string' && (liveOrder.id.startsWith('#GROC') || liveOrder.id.startsWith('GROC')));
    const activeTimeline = isRideOrder ? TAXI_TIMELINE_STEPS : (isGrocery ? GROCERY_TIMELINE_STEPS : TIMELINE_STEPS);
    activeTimeline.forEach((_, i) => {
      if (i <= currentStep && stepAnims[i]) {
        Animated.spring(stepAnims[i], {
          toValue: 1,
          delay: i * 120,
          useNativeDriver: Platform.OS !== 'web',
          tension: 50,
          friction: 7,
        }).start();
      }
    });
  }, [currentStep, liveOrder?.serviceType, liveOrder?.id]);

  // Countdown timer
  useEffect(() => {
    const timer = setInterval(() => setCountdown(prev => Math.max(0, prev - 1)), 1000);
    return () => clearInterval(timer);
  }, []);

  // Re-upload Screenshot on Rejection
  const handleReuploadProof = async () => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/jpeg,image/png,image/jpg,image/webp,image/*';
      fileInput.onchange = async (e) => {
        const file = e.target.files?.[0];
        if (file) {
          if (file.size > 5 * 1024 * 1024) {
            Toast.error('Image size must be less than 5MB');
            return;
          }
          const reader = new FileReader();
          reader.onload = async (event) => {
            setIsResubmittingProof(true);
            try {
              Toast.info('Compressing and uploading replacement screenshot...');
              const rawDataUrl = event.target.result;
              const compressed = await compressImageDataUrl(rawDataUrl, 1600, 0.8);
              const uploadRes = await uploadPaymentProofToStorage({
                imageSource: compressed,
                userId: user?.uid || liveOrder?.customerId || 'customer',
                orderId: orderId,
              });
              await submitOrderPaymentProof(orderId, uploadRes.downloadUrl, user?.uid || liveOrder?.customerId || 'customer');
              Toast.success('Replacement payment proof submitted! Admin will re-verify.');
              Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
            } catch (err) {
              console.error('[Reupload Error]:', err);
              Toast.error(err?.message || 'Failed to submit proof. Try again.');
            } finally {
              setIsResubmittingProof(false);
            }
          };
          reader.readAsDataURL(file);
        }
      };
      fileInput.click();
    } else {
      try {
        const permResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!permResult.granted && permResult.status !== 'granted') {
          Toast.error('Permission to access photo gallery was denied.');
          return;
        }

        const result = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: false,
          quality: 0.85,
          base64: true,
        });

        if (result.canceled || !result.assets || result.assets.length === 0) {
          return;
        }

        const asset = result.assets[0];

        if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
          Toast.error('Image size must be less than 5MB');
          return;
        }

        const mime = (asset.mimeType || '').toLowerCase();
        const uriLower = (asset.uri || '').toLowerCase();
        const nameLower = (asset.fileName || '').toLowerCase();
        const isValidFormat =
          mime.includes('jpeg') || mime.includes('jpg') || mime.includes('png') || mime.includes('webp') || mime.startsWith('image/') ||
          uriLower.endsWith('.jpg') || uriLower.endsWith('.jpeg') || uriLower.endsWith('.png') || uriLower.endsWith('.webp') ||
          nameLower.endsWith('.jpg') || nameLower.endsWith('.jpeg') || nameLower.endsWith('.png') || nameLower.endsWith('.webp') ||
          (!mime && !uriLower.includes('.'));

        if (!isValidFormat) {
          Toast.error('Please select a valid image (JPG, JPEG, or PNG)');
          return;
        }

        setIsResubmittingProof(true);
        try {
          Toast.info('Uploading replacement screenshot...');
          const dataUrl = asset.base64
            ? `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`
            : asset.uri;

          const uploadRes = await uploadPaymentProofToStorage({
            imageSource: dataUrl,
            userId: user?.uid || liveOrder?.customerId || 'customer',
            orderId: orderId,
          });
          await submitOrderPaymentProof(orderId, uploadRes.downloadUrl, user?.uid || liveOrder?.customerId || 'customer');
          Toast.success('Replacement payment proof submitted! Admin will re-verify.');
          Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
        } catch (err) {
          console.error('[Reupload Error]:', err);
          Toast.error(err?.message || 'Failed to submit proof. Try again.');
        } finally {
          setIsResubmittingProof(false);
        }
      } catch (err) {
        console.error('[Native ImagePicker Error]:', err);
        Toast.error('Unable to open photo picker. Please try again.');
      }
    }
  };

  // Real-time Cancel Handler
  const handleCancelOrder = async () => {
    const isRide = liveOrder?.serviceType === 'RIDE_BOOKING' || (!!liveOrder?.pickupAddress && !!liveOrder?.dropAddress);

    // Hard Lockout: If the order has already been accepted by Admin Operations, Merchant, or Driver, customer cannot cancel
    if (!liveOrder || !isOrderCancellableByCustomer(liveOrder)) {
      Toast.error(isRide
        ? 'Cannot cancel ride: This ride has already been accepted by Operations / Driver.'
        : 'Cannot cancel order: This order has already been accepted by the store and is being fulfilled.'
      );
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      return;
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const confirmMsg = isRide ? 'Are you sure you want to cancel this ride request?' : 'Are you sure you want to cancel this order?';
      if (!window.confirm(confirmMsg)) return;
    }

    if (isRide) {
      try {
        const { cancelTaxiRideByCustomer } = require('@fooddelivery/shared/services/taxiService');
        await cancelTaxiRideByCustomer(orderId, 'Cancelled by customer', user?.uid, user?.fullName || user?.name || 'Customer');
        setCurrentStep(-1);
        setStatusText('Ride Cancelled • Cancelled by customer');
        setLiveOrder((prev) => {
          if (!prev) return null;
          return {
            ...prev,
            status: 'cancelled',
            cancellationActor: 'CUSTOMER',
            cancelledBy: 'CUSTOMER',
            cancelledByRole: 'CUSTOMER',
            cancelledByName: user?.fullName || user?.name || 'Customer',
            cancelledById: user?.uid || 'cust_guest',
            cancelReason: 'Cancelled by customer',
            cancellationReason: 'Cancelled by customer',
            rejectionReason: 'Cancelled by customer',
            cancelledAt: new Date().toISOString(),
            updatedAt: new Date().toISOString(),
          };
        });
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        Toast.success('Ride cancelled successfully.');
      } catch (e) {
        console.error('Cancel taxi ride error:', e);
        Toast.error(e?.message || 'Failed to cancel ride');
      }
      return;
    }

    try {
      setCurrentStep(-1);
      setStatusText('Order Cancelled');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      Toast.success('Order cancelled successfully.');
      await cancelOrder(orderId, 'Cancelled by customer');
    } catch (e) {
      console.error('Cancel order error:', e);
      Toast.error(e?.message || 'Failed to cancel order');
    }
  };

  const minutes = Math.floor(countdown / 60);
  const seconds = countdown % 60;

  // ─── ERROR STATE 1: MISSING ORDER ID ──────────────────────────────────
  if (!orderId) {
    return (
      <ErrorSupportScreen
        title="Order Reference Missing"
        message="No valid order ID was provided. Please open your order from the Home or My Orders tab."
        errorCode="ERR_NO_ORDER_ID"
        icon="alert-circle-outline"
        onHome={() => router.replace('/(tabs)/orders')}
      />
    );
  }

  // ─── ERROR STATE 2: UNAUTHORIZED ACCESS ─────────────────────────────────
  if (isUnauthorized) {
    return (
      <ErrorSupportScreen
        title="Unauthorized Order Access"
        message="This order belongs to a different customer account. You cannot view another user's private tracking details."
        errorCode="ERR_UNAUTHORIZED_ORDER"
        icon="lock-closed-outline"
        iconBg="#FEE2E2"
        iconColor="#DC2626"
        onHome={() => router.replace('/(tabs)/orders')}
      />
    );
  }

  // ─── LOADING STATE ───────────────────────────────────────────────────────
  if (loading) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
        <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
          <TouchableOpacity
            onPress={handleBack}
            style={styles.backBtn}
            activeOpacity={0.7}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            id="tracking-loading-back-btn"
          >
            <Ionicons name="arrow-back" size={24} color={colors.text} />
          </TouchableOpacity>
          <Text style={[styles.headerTitle, { color: colors.text }]}>Live Order Tracking</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={[styles.loadingText, { color: colors.textSecondary }]}>Loading live order updates...</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ─── ERROR STATE 3: ORDER NOT FOUND ─────────────────────────────────────
  if (!liveOrder) {
    return (
      <ErrorSupportScreen
        title="Order Not Found"
        message={`We couldn't locate order "${orderId}". It may have expired, been cancelled, or the ID is incorrect.`}
        errorCode="ERR_ORDER_NOT_FOUND"
        icon="search-outline"
        onRetry={() => router.replace('/(tabs)/orders')}
        onHome={() => router.replace('/(tabs)')}
      />
    );
  }

  // ─── MAIN RENDER: COMPLETE NAMMAMAYUR TRACKING SCREEN ────────────────────
  const isRideOrder = liveOrder?.serviceType === 'RIDE_BOOKING' || (!!liveOrder?.pickupAddress && !!liveOrder?.dropAddress);
  const isGrocery = liveOrder?.serviceType === 'GROCERY_REQUEST' || (typeof liveOrder?.id === 'string' && (liveOrder.id.startsWith('#GROC') || liveOrder.id.startsWith('GROC')));
  const rawStatus = String(liveOrder?.status || '').toLowerCase().trim();
  const isCancelled = rawStatus === 'cancelled' || rawStatus === 'rejected' || currentStep === -1;
  const isTripFinished = !isCancelled && (rawStatus === 'delivered' || rawStatus === 'completed' || rawStatus === 'ride_completed' || Boolean(liveOrder?.deliveredAt) || Boolean(liveOrder?.completedAt) || (isRideOrder ? currentStep === 5 : (isGrocery ? currentStep === 7 : currentStep === 6)));
  const timelineToUse = isRideOrder ? TAXI_TIMELINE_STEPS : (isGrocery ? GROCERY_TIMELINE_STEPS : TIMELINE_STEPS);
  const isDriverAssigned = !isCancelled && (
    isRideOrder ? currentStep >= 1 : (isGrocery ? currentStep >= 5 : currentStep >= 4)
  ) && Boolean(liveOrder?.riderId || liveOrder?.driverId || liveOrder?.assignedDriver?.driverId);

  const hasRiderGps = Boolean(rtdbLocation && (rtdbLocation.latitude || rtdbLocation.longitude));

  const isManualUpi = liveOrder?.paymentMethod === 'MANUAL_UPI' || liveOrder?.paymentMethod === 'manual_upi';
  const isPaymentRejected = !isCancelled && isManualUpi && (liveOrder?.paymentStatus === 'rejected' || liveOrder?.paymentProofStatus === 'rejected');
  const isPaymentPending = !isCancelled && isManualUpi && (liveOrder?.paymentStatus === 'pending_verification' || !liveOrder?.paymentStatus);
  const isPaymentVerified = !isManualUpi || (liveOrder?.paymentStatus === 'verified' || liveOrder?.paymentStatus === 'paid');
  const paymentStatus = liveOrder?.paymentStatus || 'pending';

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header with Order ID Badge */}
      <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          id="tracking-back-btn"
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={[styles.headerTitle, { color: colors.text }]}>
            {isTripFinished ? (isRideOrder ? '🚖 Ride Completed' : isGrocery ? '🧺 Groceries Delivered' : '🎉 Order Delivered') : (isRideOrder ? '🚕 Live Ride Tracking' : isGrocery ? '🧺 Grocery Order Tracking' : 'Live Order Tracking')}
          </Text>
          <Text style={styles.headerSubtitle}>{orderId}</Text>
        </View>
        <View style={[styles.headerBadge, { backgroundColor: isCancelled ? '#FEE2E2' : isTripFinished ? '#DCFCE7' : isPaymentRejected ? '#FEE2E2' : (isGrocery && rawStatus === 'quote_ready') ? '#DCFCE7' : '#FEF3C7' }]}>
          <Text style={[styles.headerBadgeText, { color: isCancelled ? '#DC2626' : isTripFinished ? '#15803D' : isPaymentRejected ? '#DC2626' : (isGrocery && rawStatus === 'quote_ready') ? '#15803D' : '#B45309' }]}>
            {isCancelled ? 'CANCELLED' : isTripFinished ? (isRideOrder ? 'COMPLETED' : 'DELIVERED') : isPaymentRejected ? 'PAYMENT REVIEW' : (isGrocery && rawStatus === 'quote_ready') ? 'QUOTE READY' : 'LIVE'}
          </Text>
        </View>
      </View>

      <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
        {isCancelled ? (
          <CancelledOrderView
            order={liveOrder}
            colors={colors}
            onExplore={() => router.replace(isRideOrder ? '/(tabs)/taxi' : isGrocery ? '/grocery-request' : '/(tabs)')}
            onViewOrders={() => router.replace(isRideOrder ? '/(tabs)/taxi' : isGrocery ? '/grocery-request' : '/(tabs)/orders')}
          />
        ) : isTripFinished ? (
          <DeliveredOrderView
            order={liveOrder}
            colors={colors}
            onOrderAgain={() => {
              if (isRideOrder) {
                router.replace('/(tabs)/taxi');
              } else if (isGrocery) {
                router.replace('/grocery-request');
              } else if (liveOrder?.restaurantId) {
                router.replace(`/restaurant/${liveOrder.restaurantId}`);
              } else {
                router.replace('/(tabs)');
              }
            }}
            onBackHome={() => router.replace(isRideOrder ? '/(tabs)/taxi' : isGrocery ? '/grocery-request' : '/(tabs)')}
          />
        ) : (
          <>
            {/* ─── A. LARGE STATUS HEADLINE BANNER ───────────────────────────── */}
            <LinearGradient
              colors={
                isTripFinished
                  ? [Colors.primary, Colors.primaryDark]
                  : isPaymentRejected
                  ? ['#DC2626', '#991B1B']
                  : isPaymentPending
                  ? ['#D97706', '#92400E']
                  : isRideOrder
                  ? ['#2196F3', '#0D47A1']
                  : isGrocery
                  ? (rawStatus === 'quote_ready' ? ['#15803D', '#166534'] : ['#1E3A8A', '#1E40AF'])
                  : ['#15803D', '#166534']
              }
              style={styles.headlineBanner}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
            >
              <View style={styles.headlineTopRow}>
                <View style={styles.headlineIconWrap}>
                  <Ionicons
                    name={
                      isTripFinished
                        ? 'checkmark-done-circle'
                        : isPaymentRejected
                        ? 'alert-circle'
                        : isPaymentPending
                        ? 'time'
                        : isRideOrder
                        ? 'car-sport'
                        : isGrocery
                        ? (rawStatus === 'quote_ready' ? 'pricetag' : 'basket')
                        : 'time'
                    }
                    size={28}
                    color="#FFFFFF"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.headlineTag}>
                    {isTripFinished
                      ? 'COMPLETED'
                      : isPaymentRejected
                      ? 'MANUAL UPI PAYMENT REVIEW'
                      : isPaymentPending
                      ? (liveOrder?.recoveryState === 'payment_retry_requested' || liveOrder?.paymentProofResubmittedAt ? `REPLACEMENT PROOF (v${liveOrder?.paymentProofVersion || 2}) SUBMITTED` : 'PAYMENT VERIFICATION PENDING')
                      : isRideOrder
                      ? (currentStep === 0 ? 'WAITING FOR DRIVER ASSIGNMENT' : currentStep === 1 ? 'DRIVER ASSIGNED' : currentStep === 2 ? 'DRIVER ARRIVING' : currentStep === 3 ? 'DRIVER AT PICKUP' : 'RIDE IN PROGRESS')
                      : isGrocery
                      ? (rawStatus === 'quote_ready' ? 'QUOTE READY FOR REVIEW' : rawStatus === 'confirmed' ? 'ORDER CONFIRMED' : rawStatus === 'preparing' ? 'PREPARING GROCERIES' : rawStatus === 'ready_for_pickup' ? 'READY FOR PICKUP' : currentStep >= 5 ? 'DELIVERY IN PROGRESS' : 'WAITING FOR ADMIN QUOTE')
                      : 'ESTIMATED DELIVERY'}
                  </Text>
                  <Text style={styles.headlineTitle}>
                    {isTripFinished
                      ? 'Finished'
                      : isPaymentRejected
                      ? 'Payment Proof Rejected'
                      : isPaymentPending
                      ? (liveOrder?.recoveryState === 'payment_retry_requested' || liveOrder?.paymentProofResubmittedAt ? 'Replacement Proof Submitted' : 'Verification Pending')
                      : isRideOrder
                      ? (currentStep === 0 ? '🚕 Ride Requested' : currentStep === 1 ? '👤 Driver Assigned' : currentStep === 2 ? '📍 Driver is Arriving' : currentStep === 3 ? '🚕 Driver has Arrived' : '🛣️ Ride in Progress')
                      : isGrocery
                      ? (rawStatus === 'quote_ready' ? `₹${liveOrder.totalAmount || liveOrder.quote?.total || 0} Quote Ready` : rawStatus === 'confirmed' ? 'Order Confirmed' : rawStatus === 'preparing' ? 'Preparing Items' : rawStatus === 'ready_for_pickup' ? 'Packed & Ready' : currentStep >= 5 ? (distance !== 'Calculating...' ? `Rider ${distance}` : 'On the Way') : 'Reviewing List')
                      : `${minutes}:${seconds.toString().padStart(2, '0')} mins`}
                  </Text>
                </View>
              </View>
              <Text style={styles.headlineDesc}>{statusText}</Text>
            </LinearGradient>

            {/* ─── D. GROCERY QUOTE REVIEW & ACCEPTANCE CARD (WHEN STATUS IS QUOTE_READY) ──── */}
            {isGrocery && (rawStatus === 'quote_ready' || liveOrder?.status === 'quote_ready') && (
              <View style={[styles.quoteReviewCard, { backgroundColor: colors.card, borderColor: '#15803D' }, Shadow.md]}>
                <View style={styles.quoteReviewHeader}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={styles.quoteIconBadge}>
                      <Ionicons name="pricetag" size={20} color="#15803D" />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.quoteReviewTitle, { color: colors.text }]}>Admin Price Quote Ready</Text>
                      <Text style={[styles.quoteReviewSubtitle, { color: colors.textSecondary }]}>
                        Review live pricing & confirm your grocery order
                      </Text>
                    </View>
                  </View>
                  <View style={styles.quoteTotalPill}>
                    <Text style={styles.quoteTotalPillText}>₹{liveOrder.totalAmount || liveOrder.quote?.total || 0}</Text>
                  </View>
                </View>

                {/* Quote Breakdown */}
                <View style={[styles.quoteBreakdownBox, { backgroundColor: colors.background, borderColor: colors.border }]}>
                  <View style={styles.quoteBreakdownRow}>
                    <Text style={[styles.quoteBreakdownLabel, { color: colors.textSecondary }]}>Estimated Items Total</Text>
                    <Text style={[styles.quoteBreakdownVal, { color: colors.text }]}>
                      ₹{liveOrder.quote?.itemsTotal || liveOrder.itemsTotal || liveOrder.totalAmount || 0}
                    </Text>
                  </View>
                  <View style={styles.quoteBreakdownRow}>
                    <Text style={[styles.quoteBreakdownLabel, { color: colors.textSecondary }]}>Delivery Partner Fee</Text>
                    <Text style={[styles.quoteBreakdownVal, { color: colors.text }]}>
                      ₹{liveOrder.quote?.deliveryFee || liveOrder.deliveryFee || 0}
                    </Text>
                  </View>
                  {Number(liveOrder.quote?.platformFee || liveOrder.platformFee || 0) > 0 && (
                    <View style={styles.quoteBreakdownRow}>
                      <Text style={[styles.quoteBreakdownLabel, { color: colors.textSecondary }]}>Platform Service Fee</Text>
                      <Text style={[styles.quoteBreakdownVal, { color: colors.text }]}>
                        ₹{liveOrder.quote?.platformFee || liveOrder.platformFee}
                      </Text>
                    </View>
                  )}
                  <View style={[styles.quoteBreakdownRow, { borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 6, marginTop: 4 }]}>
                    <Text style={[styles.quoteBreakdownTotalLabel, { color: colors.text }]}>Final Quoted Total</Text>
                    <Text style={[styles.quoteBreakdownTotalVal, { color: Colors.primary }]}>
                      ₹{liveOrder.totalAmount || liveOrder.quote?.total || 0}
                    </Text>
                  </View>
                </View>

                {Boolean(liveOrder.quote?.notes || liveOrder.adminQuoteNote) && (
                  <View style={styles.quoteNoteBox}>
                    <Ionicons name="information-circle-outline" size={16} color="#15803D" />
                    <Text style={styles.quoteNoteText}>
                      Admin Note: "{liveOrder.quote?.notes || liveOrder.adminQuoteNote}"
                    </Text>
                  </View>
                )}

                {/* Accept / Decline Action Buttons */}
                <View style={styles.quoteActionsRow}>
                  <TouchableOpacity
                    onPress={() => setShowGroceryPaymentModal(true)}
                    disabled={isAcceptingQuote || isRejectingQuote}
                    style={styles.acceptQuoteBtn}
                    activeOpacity={0.85}
                    id="accept-grocery-quote-btn"
                  >
                    <LinearGradient colors={['#15803D', '#166534']} style={styles.acceptQuoteGradient}>
                      {isAcceptingQuote ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
                          <Text style={styles.acceptQuoteBtnText}>Accept & Confirm Order ➔</Text>
                        </>
                      )}
                    </LinearGradient>
                  </TouchableOpacity>

                  <TouchableOpacity
                    onPress={handleRejectGroceryQuote}
                    disabled={isAcceptingQuote || isRejectingQuote}
                    style={[styles.declineQuoteBtn, { borderColor: colors.border }]}
                    activeOpacity={0.85}
                    id="decline-grocery-quote-btn"
                  >
                    {isRejectingQuote ? (
                      <ActivityIndicator size="small" color={Colors.error} />
                    ) : (
                      <Text style={styles.declineQuoteBtnText}>Decline</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* ─── B. REALTIME LIVE RIDER & DELIVERY MAP / NEUTRAL GPS CARD ──── */}
            {isDriverAssigned ? (
              <LiveTrackingMap
                order={liveOrder}
                rtdbLocation={rtdbLocation}
                currentStep={isRideOrder ? (currentStep === 5 ? 6 : currentStep >= 4 ? 5 : 4) : (isGrocery ? (currentStep === 7 ? 6 : currentStep >= 6 ? 5 : 4) : currentStep)}
                distance={distance}
                height={280}
              />
            ) : (
              <View style={[styles.neutralGpsCard, { backgroundColor: colors.card }, Shadow.sm]}>
                <View style={styles.neutralGpsIconWrap}>
                  <Ionicons name="location-outline" size={24} color={Colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.neutralGpsTitle, { color: colors.text }]}>
                    {isRideOrder ? 'Live Taxi GPS Tracking' : isGrocery ? 'Live Personal Shopper GPS' : 'Live GPS Delivery Tracking'}
                  </Text>
                  <Text style={[styles.neutralGpsSub, { color: colors.textSecondary }]}>
                    {isRideOrder
                      ? 'Live tracking will appear once your driver is assigned.'
                      : isGrocery
                      ? (currentStep < 2 ? 'Live tracking will appear once the quote is accepted and a shopper is assigned.' : 'Waiting for personal shopper / rider assignment.')
                      : 'Live map and real-time rider tracking will activate automatically once your delivery partner is assigned.'}
                  </Text>
                </View>
              </View>
            )}

            {/* ─── C. MANUAL UPI PAYMENT PROOF STATUS CARD ──────────────────── */}
            {isManualUpi && (
              <View style={[
                styles.paymentProofStatusCard,
                isPaymentPending && styles.paymentPendingCard,
                isPaymentRejected && styles.paymentRejectedCard,
                paymentStatus === 'verified' && styles.paymentVerifiedCard,
              ]}>
                {isPaymentPending && (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Ionicons name="time" size={20} color="#D97706" />
                      <Text style={styles.paymentPendingTitle}>
                        {liveOrder?.recoveryState === 'payment_retry_requested' || liveOrder?.paymentProofResubmittedAt
                          ? `Replacement Proof (v${liveOrder?.paymentProofVersion || 2}) — Awaiting Verification`
                          : 'Manual UPI Payment — Verification Pending'}
                      </Text>
                    </View>
                    <Text style={styles.paymentPendingDesc}>
                      {liveOrder?.recoveryState === 'payment_retry_requested' || liveOrder?.paymentProofResubmittedAt
                        ? 'Your replacement screenshot was uploaded and sent to Operations. Store confirmation will unlock as soon as payment is verified.'
                        : 'Your payment screenshot proof has been submitted. Our Operations team is verifying the transaction.'}
                    </Text>
                    {liveOrder?.paymentProofUrl && (
                      <View style={styles.proofThumbWrap}>
                        <Image source={{ uri: liveOrder.paymentProofUrl }} style={styles.proofThumbImg} resizeMode="cover" />
                        <Text style={styles.proofThumbText}>Uploaded Screenshot Proof (v{liveOrder?.paymentProofVersion || 1})</Text>
                      </View>
                    )}
                  </>
                )}

                {isPaymentRejected && (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Ionicons name="alert-circle" size={22} color="#DC2626" />
                      <Text style={styles.paymentRejectedTitle}>Payment Proof Rejected by Operations</Text>
                    </View>
                    <View style={{ backgroundColor: 'rgba(220,38,38,0.08)', borderRadius: 8, padding: 12, marginTop: 10, marginBottom: 12, borderColor: 'rgba(220,38,38,0.2)', borderWidth: 1 }}>
                      <Text style={{ fontSize: 11, fontWeight: '700', color: '#DC2626', textTransform: 'uppercase', marginBottom: 4 }}>Reason from Operations:</Text>
                      <Text style={{ fontSize: 13, color: colors.text, fontWeight: '600', lineHeight: 18 }}>
                        "{liveOrder?.paymentRejectReason || 'The payment screenshot was unreadable or amount mismatch. Please re-upload a clear screenshot.'}"
                      </Text>
                    </View>
                    <Text style={{ fontSize: 12, color: colors.textSecondary, marginBottom: 14, lineHeight: 16 }}>
                      Your order (#{orderId}) and items are reserved. Please upload a replacement screenshot of your UPI payment so the store can accept and prepare your order.
                    </Text>
                    <TouchableOpacity
                      onPress={handleReuploadProof}
                      disabled={isResubmittingProof}
                      style={[styles.reuploadProofBtn, { backgroundColor: '#DC2626' }]}
                      activeOpacity={0.8}
                      id="reupload-payment-proof-btn"
                    >
                      <Ionicons name={isResubmittingProof ? "refresh" : "cloud-upload"} size={16} color="#FFFFFF" />
                      <Text style={styles.reuploadProofBtnText}>
                        {isResubmittingProof ? 'Uploading Replacement Screenshot...' : 'Upload Replacement Screenshot'}
                      </Text>
                    </TouchableOpacity>
                  </>
                )}

                {paymentStatus === 'verified' && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons name="checkmark-circle" size={20} color="#15803D" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.paymentVerifiedTitle}>Manual UPI Payment Verified</Text>
                      <Text style={styles.paymentVerifiedDesc}>
                        Your UPI payment of ₹{liveOrder?.totalAmount || liveOrder?.amount || 0} is confirmed by Operations.
                      </Text>
                    </View>
                  </View>
                )}
              </View>
            )}

            {/* ─── F. REALTIME PROGRESS TIMELINE ─────────────────────────────── */}
            <View style={[styles.timelineCard, { backgroundColor: colors.card }, Shadow.sm]}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>
                {isRideOrder ? '🚕 Trip Progress Timeline' : isGrocery ? '🧺 Grocery Progress Timeline' : 'Order Progress Timeline'}
              </Text>
              {timelineToUse.map((step, index) => {
                const isCompleted = index < currentStep;
                const isActive = index === currentStep;
                return (
                  <Animated.View
                    key={step.key}
                    style={[styles.timelineItem, { opacity: stepAnims[index] || 1 }]}
                  >
                    <View style={styles.timelineLeft}>
                      <View style={[
                        styles.timelineIconCircle,
                        isCompleted && styles.timelineIconCompleted,
                        isActive && styles.timelineIconActive,
                        !isCompleted && !isActive && styles.timelineIconPending,
                      ]}>
                        {isCompleted ? (
                          <Ionicons name="checkmark" size={14} color="#FFFFFF" />
                        ) : (
                          <Ionicons name={step.icon} size={14} color={isActive ? '#FFFFFF' : Colors.textLight} />
                        )}
                      </View>
                      {index < timelineToUse.length - 1 && (
                        <View style={[styles.timelineLine, isCompleted && styles.timelineLineCompleted]} />
                      )}
                    </View>
                    <View style={styles.timelineContent}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                        <Text style={[styles.timelineLabel, {
                          color: isActive ? Colors.primary : isCompleted ? colors.text : colors.textSecondary,
                          fontFamily: isActive ? FontFamily.bold : FontFamily.medium,
                        }]}>{step.label}</Text>
                        {isActive && <Text style={styles.timelineActiveTag}>● IN PROGRESS</Text>}
                      </View>
                      <Text style={[styles.timelineDesc, { color: colors.textSecondary }]}>{step.desc}</Text>
                    </View>
                  </Animated.View>
                );
              })}
            </View>

            {/* ─── F1. TAXI LIVE WAITING-TIME & TRIP MONITOR ──────────────── */}
            {isRideOrder && liveOrder?.driverArrivedAt && (
              <TaxiWaitingLiveCard order={liveOrder} colors={colors} />
            )}

            {/* ─── F2. UNIVERSAL OTP HANDOVER VERIFICATION CARD ─────────────── */}
            {((isRideOrder && currentStep >= 1 && currentStep < 5) || (isGrocery && currentStep >= 5 && currentStep < 7) || (!isRideOrder && !isGrocery && currentStep >= 4 && currentStep < 6)) && (
              <DeliveryVerificationCard
                order={liveOrder}
                isRide={isRideOrder}
                colors={colors}
                onRequestNewOtp={handleRequestNewOtp}
                isRequestingOtp={isRequestingOtp}
              />
            )}

            {/* ─── G. ASSIGNED RIDER / DRIVER & VEHICLE DETAILS ─────────────── */}
            {isDriverAssigned ? (() => {
              const driverObj = liveOrder.assignedDriver || {};
              const dName = driverObj.driverName || liveOrder.driverName || liveOrder.riderName || (isGrocery ? 'Personal Shopper' : 'Staff Partner');
              const dVehicle = (driverObj.vehicleType || liveOrder.vehicleType || (isRideOrder ? 'AUTO' : 'BIKE')).toUpperCase();
              const rawVNum = (driverObj.vehicleNumber || liveOrder.vehicleNumber || '').trim();
              const isVNumValid = rawVNum.length >= 4 && !rawVNum.toLowerCase().includes('unavailable') && !rawVNum.toLowerCase().includes('not registered');
              const dVehicleNumber = isVNumValid ? rawVNum : '⚠️ Vehicle number not registered';
              const dRating = Number(driverObj.driverRating || liveOrder.driverRating || 5.0).toFixed(1);
              const dPhone = driverObj.driverPhone || liveOrder.driverPhone || liveOrder.riderPhone;
              const vEmoji = dVehicle === 'CAR' ? '🚗' : dVehicle === 'AUTO' ? '🛺' : '🛵';

              return (
                <View style={[styles.riderCard, { backgroundColor: colors.card }, Shadow.sm]}>
                  {/* Card Header with Icon, Title, Online Status & Star Rating */}
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.sm }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={{ fontSize: 18 }}>{isRideOrder ? '🚕' : isGrocery ? '🧺' : '🛵'}</Text>
                      <Text style={[styles.sectionTitle, { color: colors.text, marginBottom: 0 }]}>
                        {isRideOrder ? 'Your Driver' : isGrocery ? 'Your Personal Shopper' : 'Assigned Delivery Partner'}
                      </Text>
                    </View>
                    <View style={styles.driverRatingBadge}>
                      <Ionicons name="star" size={12} color="#F59E0B" />
                      <Text style={styles.driverRatingText}>{dRating}</Text>
                    </View>
                  </View>

                  {/* Driver Name, Online Status & Vehicle Info */}
                  <View style={styles.riderRow}>
                    <View style={styles.riderAvatar}>
                      <Text style={{ fontSize: 28 }}>{vEmoji}</Text>
                    </View>

                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={[styles.riderName, { color: colors.text }]}>
                          {dName}
                        </Text>
                        <View style={{ backgroundColor: 'rgba(76,175,80,0.15)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 }}>
                          <Text style={{ fontFamily: FontFamily.bold, fontSize: 10, color: Colors.success }}>
                            {isRideOrder ? '🟢 Driver Assigned' : '🟢 Active Partner'}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                        <View style={styles.vehicleTypeTag}>
                          <Text style={styles.vehicleTypeTagText}>
                            {vEmoji} {dVehicle}
                          </Text>
                        </View>
                        <Text style={[
                          styles.vehicleNumberText,
                          { color: isVNumValid ? colors.textSecondary : '#F59E0B' },
                          !isVNumValid && { fontFamily: FontFamily.bold }
                        ]}>
                          {dVehicleNumber}
                        </Text>
                      </View>
                    </View>
                  </View>

                  {/* Dual Action Buttons Row: [ 📞 Call / Call Driver ] and [ 🗺️ Track Live / Track Driver ] */}
                  <View style={styles.driverActionsRow}>
                    <TouchableOpacity
                      onPress={() => {
                        Haptics.impactAsync?.(Haptics.ImpactFeedbackStyle.Light);
                        initiatePhoneCall(dPhone, dName || (isRideOrder ? 'Driver' : isGrocery ? 'Shopper' : 'Delivery Partner'));
                      }}
                      style={[
                        styles.driverActionBtn,
                        { backgroundColor: isRideOrder ? '#2563EB' : Colors.primary },
                        !dPhone && { opacity: 0.6 }
                      ]}
                      id="call-driver-btn"
                      activeOpacity={0.85}
                    >
                      <Ionicons name="call" size={15} color="#FFFFFF" />
                      <Text style={styles.driverActionBtnText}>{isRideOrder ? 'Call Driver' : isGrocery ? 'Call Shopper' : 'Call'}</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      onPress={() => {
                        scrollRef.current?.scrollTo({ y: 120, animated: true });
                        Toast.info(isRideOrder ? 'Viewing Live Driver Location' : 'Viewing Live Partner Location');
                      }}
                      style={[styles.driverActionBtn, styles.driverActionTrackBtn, { borderColor: isRideOrder ? '#60A5FA' : Colors.primary }]}
                      id="track-driver-live-btn"
                      activeOpacity={0.85}
                    >
                      <Ionicons name="navigate-circle" size={17} color={isRideOrder ? '#60A5FA' : Colors.primary} />
                      <Text style={[styles.driverActionBtnText, { color: isRideOrder ? '#60A5FA' : Colors.primary }]}>
                        {isRideOrder ? 'Track Driver' : 'Track Live'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })() : (
              <View style={[styles.findingRiderCard, { backgroundColor: colors.card }, Shadow.sm]}>
                <View style={styles.findingSpinnerWrap}>
                  <ActivityIndicator size="small" color={Colors.primary} />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={[styles.findingRiderTitle, { color: colors.text }]}>
                    {isRideOrder
                      ? (liveOrder?.status === 'admin_accepted' ? 'Ride Accepted' : 'Ride Request Submitted')
                      : isGrocery
                      ? (rawStatus === 'quote_ready' ? 'Waiting for Quote Acceptance' : rawStatus === 'pending_admin_review' ? 'Reviewing Grocery List' : 'Finding Personal Shopper...')
                      : 'Finding a delivery partner...'}
                  </Text>
                  <Text style={[styles.findingRiderSubtitle, { color: colors.textSecondary }]}>
                    {isRideOrder
                      ? (liveOrder?.status === 'admin_accepted'
                          ? 'Operations is assigning an available driver'
                          : 'Operations is reviewing your ride request')
                      : isGrocery
                      ? (rawStatus === 'quote_ready' ? 'Accept quote to start preparation & shopper dispatch' : 'Operations is processing your grocery items')
                      : 'Assigning the nearest express delivery partner'}
                  </Text>
                </View>
              </View>
            )}

            {/* ─── H. RESTAURANT OR TAXI TRIP SUMMARY ───────────────────────── */}
            <View style={[styles.summaryCard, { backgroundColor: colors.card }, Shadow.sm]}>
              <View style={styles.summaryHeader}>
                <Ionicons
                  name={isRideOrder ? 'car-sport' : liveOrder.serviceType === 'GROCERY_REQUEST' ? 'basket' : liveOrder.serviceType === 'SHOP_ORDER' ? 'storefront' : 'restaurant'}
                  size={20}
                  color={Colors.primary}
                />
                <Text style={[styles.summaryRestaurantName, { color: colors.text }]}>
                  {isRideOrder ? 'Taxi Trip Route & Details' : liveOrder.restaurantName || (liveOrder.serviceType === 'GROCERY_REQUEST' ? 'NammaMayur Personal Shopper' : liveOrder.serviceType === 'SHOP_ORDER' ? 'Local Shop' : 'Restaurant')}
                </Text>
              </View>

              {/* Ride Route Details or Food Items List */}
              {isRideOrder ? (
                <View style={{ gap: 8, marginVertical: 6 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons name="radio-button-on" size={16} color="#15803D" />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 11, color: '#94A3B8', fontFamily: FontFamily.bold }}>PICKUP</Text>
                      <Text style={{ fontSize: 13, color: colors.text, fontFamily: FontFamily.medium }}>{safeAddressString(liveOrder?.pickupAddress, 'Pickup Point')}</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Ionicons name="location" size={16} color="#DC2626" />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 11, color: '#94A3B8', fontFamily: FontFamily.bold }}>DESTINATION</Text>
                      <Text style={{ fontSize: 13, color: colors.text, fontFamily: FontFamily.medium }}>{safeAddressString(liveOrder?.dropAddress, 'Destination')}</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4, paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.border }}>
                    <Text style={{ fontSize: 12, color: colors.textSecondary }}>Vehicle & Distance:</Text>
                    <Text style={{ fontSize: 12, fontFamily: FontFamily.bold, color: colors.text }}>{liveOrder.vehicleType || 'AUTO'} • {liveOrder.distanceKm || '3.5 km'}</Text>
                  </View>
                </View>
              ) : (
                <View style={styles.itemsListWrap}>
                  {Array.isArray(liveOrder.itemsList) && liveOrder.itemsList.length > 0 ? (
                    liveOrder.itemsList.map((item, idx) => (
                      <View key={idx} style={styles.itemRow}>
                        <Ionicons name="basket-outline" size={15} color={Colors.primary} style={{ marginRight: 6 }} />
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.itemNameText, { color: colors.text }]} numberOfLines={1}>
                            {item.name} <Text style={{ color: colors.textSecondary }}>({item.qty})</Text>
                          </Text>
                          {item.note ? <Text style={{ color: colors.textSecondary, fontSize: 11 }}>Note: {item.note}</Text> : null}
                        </View>
                      </View>
                    ))
                  ) : Array.isArray(liveOrder.orderedItems) && liveOrder.orderedItems.length > 0 ? (
                    liveOrder.orderedItems.map((item, idx) => (
                      <View key={idx} style={styles.itemRow}>
                        <View style={[styles.vegDot, { borderColor: item.isVeg !== false ? Colors.success : Colors.error }]}>
                          <View style={[styles.vegDotInner, { backgroundColor: item.isVeg !== false ? Colors.success : Colors.error }]} />
                        </View>
                        <Text style={[styles.itemNameText, { color: colors.text }]} numberOfLines={1}>
                          {item.name} <Text style={{ color: colors.textSecondary }}>x{item.quantity || 1}</Text>
                        </Text>
                        <Text style={[styles.itemPriceText, { color: colors.text }]}>₹{(item.price || 0) * (item.quantity || 1)}</Text>
                      </View>
                    ))
                  ) : (
                    <Text style={[styles.simpleItemsText, { color: colors.text }]}>
                      {typeof liveOrder.items === 'string' ? liveOrder.items : 'Items in order'}
                    </Text>
                  )}
                </View>
              )}

              {!isRideOrder && (
                <>
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                  <View style={styles.addressRow}>
                    <Ionicons name="location-sharp" size={18} color={Colors.primary} />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.addressLabel, { color: colors.textSecondary }]}>DELIVERY ADDRESS</Text>
                      <Text style={[styles.addressText, { color: colors.text, lineHeight: 20 }]}>
                        {formatFullDeliveryAddress(liveOrder.deliveryAddressSnapshot || liveOrder.selectedAddress || liveOrder.deliveryAddress) || 'Customer Address, Rabkavi Banhatti'}
                      </Text>
                      {(liveOrder.dropLat || liveOrder.customerLat || liveOrder.deliveryAddressSnapshot?.latitude) ? (
                        <Text style={{ fontSize: 11, color: colors.textSecondary, marginTop: 4 }}>
                          📍 GPS Pin: {Number(liveOrder.dropLat || liveOrder.customerLat || liveOrder.deliveryAddressSnapshot?.latitude).toFixed(5)}, {Number(liveOrder.dropLng || liveOrder.customerLng || liveOrder.deliveryAddressSnapshot?.longitude).toFixed(5)}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </>
              )}

              <View style={[styles.divider, { backgroundColor: colors.border }]} />

              {/* Bill Breakdown */}
              {isRideOrder ? (
                <TaxiFareBreakdownCard order={liveOrder} colors={colors} />
              ) : (
                <View style={styles.billDetails}>
                  <View style={styles.billRow}>
                    <Text style={[styles.billLabel, { color: colors.textSecondary }]}>Payment Method</Text>
                    <Text style={[styles.billValue, { color: colors.text }]}>
                      {liveOrder.paymentMethod === 'MANUAL_UPI' ? '📱 Manual UPI' : '💵 Cash on Delivery'}
                    </Text>
                  </View>
                  <View style={styles.billRow}>
                    <Text style={[styles.billLabel, { color: colors.textSecondary }]}>Payment Status</Text>
                    <Text style={[styles.billValue, {
                      color: paymentStatus === 'verified' ? '#15803D' : paymentStatus === 'rejected' ? '#DC2626' : '#B45309',
                      fontFamily: FontFamily.bold,
                    }]}>
                      {paymentStatus === 'verified' ? '✓ Verified' : paymentStatus === 'rejected' ? '✗ Rejected' : 'Pending'}
                    </Text>
                  </View>
                  <View style={styles.billRow}>
                    <Text style={[styles.billLabel, { color: colors.textSecondary }]}>
                      Grand Total
                    </Text>
                    <Text style={[styles.billTotalValue, { color: Colors.primary }]}>
                      ₹{liveOrder.totalAmount || liveOrder.estimatedFare || liveOrder.amount || 0}
                    </Text>
                  </View>
                </View>
              )}
            </View>

            {/* ─── I. CANCEL BUTTON (Strictly enabled ONLY prior to Store/Operations acceptance) ───────────────────────────────────────── */}
            {isOrderCancellableByCustomer(liveOrder) ? (
              <TouchableOpacity
                style={[styles.cancelOrderBtn, { borderColor: Colors.error }]}
                onPress={handleCancelOrder}
                activeOpacity={0.8}
                id="cancel-order-action-btn"
              >
                <Ionicons name="close-circle-outline" size={18} color={Colors.error} />
                <Text style={styles.cancelOrderBtnText}>
                  {isRideOrder ? 'Cancel Ride' : isGrocery ? 'Cancel Grocery Request' : 'Cancel Order'}
                </Text>
              </TouchableOpacity>
            ) : (
              currentStep !== -1 && currentStep !== 5 && currentStep !== 6 && currentStep !== 7 && (
                <View style={[styles.cancelLockedBadge, { backgroundColor: colors.card, borderColor: colors.border }]}>
                  <Ionicons name="shield-checkmark" size={16} color="#15803D" />
                  <Text style={[styles.cancelLockedText, { color: colors.textSecondary }]}>
                    {isRideOrder
                      ? 'Ride Accepted & Confirmed • Driver dispatch in progress'
                      : isGrocery
                      ? 'Grocery Order Confirmed • Preparation & delivery in progress'
                      : 'Order Accepted & Confirmed • Preparation in progress'}
                  </Text>
                </View>
              )
            )}

            <View style={{ height: 40 }} />
          </>
        )}
      </ScrollView>

      {/* ─── GROCERY QUOTE ACCEPTANCE MODAL ───────────────────────────── */}
      <Modal visible={showGroceryPaymentModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="shield-checkmark" size={22} color="#15803D" />
                <Text style={[styles.modalTitle, { color: colors.text }]}>Accept Grocery Quote</Text>
              </View>
              <TouchableOpacity onPress={() => setShowGroceryPaymentModal(false)}>
                <Ionicons name="close" size={22} color={colors.text} />
              </TouchableOpacity>
            </View>

            <View style={[styles.quoteBreakdownBox, { backgroundColor: colors.background, borderColor: colors.border, marginBottom: 16 }]}>
              <View style={styles.quoteBreakdownRow}>
                <Text style={[styles.quoteBreakdownLabel, { color: colors.textSecondary }]}>Payable Grand Total</Text>
                <Text style={[styles.quoteBreakdownTotalVal, { color: Colors.primary }]}>
                  ₹{liveOrder?.totalAmount || liveOrder?.quote?.total || 0}
                </Text>
              </View>
            </View>

            <Text style={{ fontFamily: FontFamily.semiBold, fontSize: 13, color: colors.text, marginBottom: 8 }}>
              Select Payment Method:
            </Text>

            <View style={{ gap: 10, marginBottom: 16 }}>
              <TouchableOpacity
                onPress={() => setGroceryPaymentMethod('COD')}
                style={[
                  styles.paymentOptionCard,
                  { borderColor: groceryPaymentMethod === 'COD' ? '#15803D' : colors.border },
                  groceryPaymentMethod === 'COD' && { backgroundColor: 'rgba(21,128,61,0.06)' },
                ]}
                activeOpacity={0.8}
              >
                <Ionicons name="cash-outline" size={20} color={groceryPaymentMethod === 'COD' ? '#15803D' : colors.textSecondary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.paymentOptionTitle, { color: colors.text }]}>Cash on Delivery (COD)</Text>
                  <Text style={[styles.paymentOptionSub, { color: colors.textSecondary }]}>Pay upon receiving groceries</Text>
                </View>
                <Ionicons
                  name={groceryPaymentMethod === 'COD' ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={groceryPaymentMethod === 'COD' ? '#15803D' : colors.border}
                />
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setGroceryPaymentMethod('MANUAL_UPI')}
                style={[
                  styles.paymentOptionCard,
                  { borderColor: groceryPaymentMethod === 'MANUAL_UPI' ? '#15803D' : colors.border },
                  groceryPaymentMethod === 'MANUAL_UPI' && { backgroundColor: 'rgba(21,128,61,0.06)' },
                ]}
                activeOpacity={0.8}
              >
                <Ionicons name="phone-portrait-outline" size={20} color={groceryPaymentMethod === 'MANUAL_UPI' ? '#15803D' : colors.textSecondary} />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.paymentOptionTitle, { color: colors.text }]}>Manual UPI</Text>
                  <Text style={[styles.paymentOptionSub, { color: colors.textSecondary }]}>Pay directly via PhonePe / GPay</Text>
                </View>
                <Ionicons
                  name={groceryPaymentMethod === 'MANUAL_UPI' ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={groceryPaymentMethod === 'MANUAL_UPI' ? '#15803D' : colors.border}
                />
              </TouchableOpacity>
            </View>

            {groceryPaymentMethod === 'MANUAL_UPI' && (
              <View style={{ marginBottom: 16 }}>
                <Text style={{ fontFamily: FontFamily.medium, fontSize: 12, color: colors.textSecondary, marginBottom: 4 }}>
                  UTR / Transaction ID (Optional):
                </Text>
                <TextInput
                  style={[styles.groceryUtrInput, { color: colors.text, borderColor: colors.border }]}
                  placeholder="Enter 12-digit UTR reference"
                  placeholderTextColor={colors.textSecondary}
                  value={groceryUtr}
                  onChangeText={setGroceryUtr}
                />
              </View>
            )}

            <TouchableOpacity
              onPress={handleAcceptGroceryQuote}
              disabled={isAcceptingQuote}
              style={styles.modalSubmitBtn}
              id="confirm-quote-accept-btn"
            >
              <LinearGradient colors={['#15803D', '#166534']} style={styles.modalSubmitGradient}>
                {isAcceptingQuote ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalSubmitText}>Confirm & Start Order ➔</Text>
                )}
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ─── REVIEW MODAL ────────────────────────────────────────────── */}
      <Modal visible={showReviewModal} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, { backgroundColor: colors.card }]}>
            <View style={styles.modalHeader}>
              <Ionicons name="star" size={24} color={Colors.warning} />
              <Text style={[styles.modalTitle, { color: colors.text }]}>Rate Your Experience</Text>
            </View>
            <Text style={styles.modalSub}>How was your food and delivery experience?</Text>
            <View style={styles.starRow}>
              {[1, 2, 3, 4, 5].map((s) => (
                <TouchableOpacity
                  key={s}
                  onPress={() => setSelectedRating(s)}
                  style={styles.starBtn}
                >
                  <Ionicons name={s <= selectedRating ? 'star' : 'star-outline'} size={34} color={Colors.warning} />
                </TouchableOpacity>
              ))}
            </View>
            <TouchableOpacity
              onPress={() => {
                setShowReviewModal(false);
                Toast.success('Thank you for your rating!');
                Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
              }}
              style={styles.modalSubmitBtn}
              id="submit-review-btn"
            >
              <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.modalSubmitGradient}>
                <Text style={styles.modalSubmitText}>Submit Feedback</Text>
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: Spacing.base, paddingVertical: Spacing.md,
    borderBottomWidth: 1, ...Shadow.sm, gap: Spacing.sm,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg },
  headerSubtitle: { fontFamily: FontFamily.medium, fontSize: FontSize.xs, color: Colors.textSecondary },
  headerBadge: { paddingHorizontal: Spacing.sm, paddingVertical: 4, borderRadius: BorderRadius.full },
  headerBadgeText: { fontFamily: FontFamily.bold, fontSize: 10, letterSpacing: 0.5 },
  scrollContent: { paddingBottom: Spacing.xl },
  centerBox: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: Spacing.xl },
  loadingText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, marginTop: Spacing.md },
  errorCard: {
    width: '100%', maxWidth: 440, backgroundColor: '#FFFBEB',
    borderRadius: BorderRadius.xl, padding: Spacing.xl,
    alignItems: 'center', borderWidth: 1, borderColor: '#FDE68A', ...Shadow.sm,
  },
  errorTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, marginTop: Spacing.sm, textAlign: 'center' },
  errorSub: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, textAlign: 'center', lineHeight: 20, marginTop: Spacing.xs, marginBottom: Spacing.lg },
  primaryActionBtn: {
    backgroundColor: Colors.primary, paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, ...Shadow.sm,
  },
  primaryActionText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#FFFFFF' },
  outlineActionBtn: {
    borderWidth: 1.5, borderColor: Colors.primary, paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md, borderRadius: BorderRadius.lg,
  },
  outlineActionText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.primary },

  headlineBanner: {
    margin: Spacing.base, borderRadius: BorderRadius.xl,
    padding: Spacing.lg, ...Shadow.md,
  },
  headlineTopRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md, marginBottom: Spacing.sm },
  headlineIconWrap: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  headlineTag: { fontFamily: FontFamily.bold, fontSize: 10, color: 'rgba(255,255,255,0.85)', letterSpacing: 0.8 },
  headlineTitle: { fontFamily: FontFamily.bold, fontSize: FontSize['2xl'], color: '#FFFFFF' },
  headlineDesc: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: 'rgba(255,255,255,0.95)', lineHeight: 20 },

  mapContainer: { marginHorizontal: Spacing.base, marginBottom: Spacing.md, borderRadius: BorderRadius.lg, overflow: 'hidden', ...Shadow.sm },
  telemetryCard: { padding: Spacing.base, borderRadius: BorderRadius.lg },
  gpsStatusBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: Spacing.md },
  liveIndicator: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  liveText: { fontFamily: FontFamily.bold, fontSize: 10, letterSpacing: 0.8 },
  gpsSpeed: { fontFamily: FontFamily.bold, fontSize: 12 },
  hudGrid: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', paddingVertical: Spacing.sm, borderTopWidth: 1, borderBottomWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  hudItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  hudLabel: { fontFamily: FontFamily.regular, fontSize: 9, color: 'rgba(255,255,255,0.5)' },
  hudValue: { fontFamily: FontFamily.bold, fontSize: 11, marginTop: 1 },
  hudDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.1)' },
  hudFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: Spacing.sm },
  hudStatusText: { fontFamily: FontFamily.medium, fontSize: 11, flex: 1 },
  hudTimeText: { fontFamily: FontFamily.regular, fontSize: 9, color: 'rgba(255,255,255,0.4)', marginLeft: 8 },

  paymentProofStatusCard: {
    marginHorizontal: Spacing.base, marginBottom: Spacing.md,
    padding: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1.5, gap: 6,
  },
  paymentPendingCard: { backgroundColor: '#FFFBEB', borderColor: '#F59E0B' },
  paymentPendingTitle: { fontFamily: FontFamily.bold, fontSize: 13, color: '#92400E' },
  paymentPendingDesc: { fontFamily: FontFamily.regular, fontSize: 11, color: '#78350F', lineHeight: 16 },
  proofThumbWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, backgroundColor: '#FEF3C7', padding: 6, borderRadius: 6 },
  proofThumbImg: { width: 44, height: 44, borderRadius: 4, backgroundColor: '#E5E7EB' },
  proofThumbText: { fontFamily: FontFamily.medium, fontSize: 11, color: '#92400E' },
  paymentRejectedCard: { backgroundColor: '#FEF2F2', borderColor: '#EF4444' },
  paymentRejectedTitle: { fontFamily: FontFamily.bold, fontSize: 13, color: '#B91C1C' },
  paymentRejectedDesc: { fontFamily: FontFamily.regular, fontSize: 11, color: '#7F1D1D', lineHeight: 16 },
  reuploadProofBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: '#DC2626', paddingVertical: 8, borderRadius: 6, marginTop: 4,
  },
  reuploadProofBtnText: { fontFamily: FontFamily.bold, fontSize: 11, color: '#FFFFFF' },
  paymentVerifiedCard: { backgroundColor: '#F0FDF4', borderColor: '#15803D' },
  paymentVerifiedTitle: { fontFamily: FontFamily.bold, fontSize: 13, color: '#15803D' },
  paymentVerifiedDesc: { fontFamily: FontFamily.regular, fontSize: 11, color: '#166534', marginTop: 2 },

  // ─── CANCELLED STATE STYLES ──────────────────────────────────────
  cancelledContainer: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.xs,
    gap: Spacing.md,
  },
  cancelHeroCard: {
    backgroundColor: '#FFF5F5',
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  cancelIconCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.sm,
  },
  cancelHeroTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xl,
    color: '#991B1B',
    marginBottom: 2,
  },
  cancelHeroSubtitle: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    color: '#7F1D1D',
    textAlign: 'center',
    marginBottom: Spacing.sm,
  },
  cancelTimeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(254, 226, 226, 0.8)',
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: BorderRadius.full,
  },
  cancelTimeText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: '#991B1B',
  },
  cancelCard: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.base,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0.06)',
  },
  cancelCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: Spacing.sm,
  },
  cancelCardTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  cancelReasonBox: {
    backgroundColor: '#FFF8F8',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#FEE2E2',
    marginBottom: Spacing.sm,
  },
  cancelReasonLabel: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: '#991B1B',
    marginBottom: 2,
  },
  cancelReasonText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    color: '#7F1D1D',
    fontStyle: 'italic',
    lineHeight: 20,
  },
  cancelRefundNote: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    lineHeight: 16,
  },
  cancelTimelineItem: {
    flexDirection: 'row',
    minHeight: 44,
  },
  cancelTimelineLeft: {
    alignItems: 'center',
    width: 24,
    marginRight: Spacing.md,
  },
  cancelTimelineDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelTimelineLine: {
    width: 2,
    flex: 1,
    backgroundColor: Colors.border,
    marginVertical: 2,
  },
  cancelTimelineRight: {
    flex: 1,
    paddingBottom: Spacing.sm,
  },
  cancelTimelineLabel: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.sm,
  },
  cancelTimelineSub: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    marginTop: 1,
  },
  cancelSummaryHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  cancelRestaurantName: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md,
    flex: 1,
  },
  cancelItemsList: {
    gap: Spacing.xs,
  },
  cancelItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  cancelItemName: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    flex: 1,
  },
  cancelItemPrice: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  cancelSimpleItems: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
  },
  cancelDivider: {
    height: 1,
    marginVertical: Spacing.md,
  },
  cancelAddressRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  cancelAddressLabel: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
  },
  cancelAddressText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    marginTop: 2,
    lineHeight: 18,
  },
  cancelBillDetails: {
    gap: 6,
  },
  cancelBillRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cancelBillLabel: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
  },
  cancelBillValue: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
  },
  cancelStatusPill: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  cancelStatusPillText: {
    fontFamily: FontFamily.bold,
    fontSize: 10,
    color: '#DC2626',
  },
  cancelBillTotalLabel: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  cancelBillTotalValue: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
  },
  cancelActionsWrap: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
    marginBottom: Spacing.lg,
  },
  cancelExploreBtn: {
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
    ...Shadow.sm,
  },
  cancelExploreGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
  },
  cancelExploreText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#FFFFFF',
  },
  cancelOrdersBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
  },
  cancelOrdersText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },

  deliveredCelebrationCard: {
    marginHorizontal: Spacing.base, marginBottom: Spacing.md,
    padding: Spacing.lg, borderRadius: BorderRadius.xl,
    borderWidth: 1.5, alignItems: 'center',
  },
  deliveredIconCircle: { width: 56, height: 56, borderRadius: 28, backgroundColor: '#DCFCE7', alignItems: 'center', justifyContent: 'center', marginBottom: Spacing.sm },
  deliveredCelebrationTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, color: '#15803D', textAlign: 'center' },
  deliveredCelebrationSub: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: '#166534', textAlign: 'center', marginTop: 4, marginBottom: Spacing.base },
  deliveredActionRow: { flexDirection: 'row', gap: Spacing.md, width: '100%' },
  reviewPromptBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#FEF3C7', paddingVertical: Spacing.md, borderRadius: BorderRadius.lg, borderWidth: 1, borderColor: '#FDE68A' },
  reviewPromptText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#B45309' },
  orderHistoryBtn: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.primary, paddingVertical: Spacing.md, borderRadius: BorderRadius.lg },
  orderHistoryText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#FFFFFF' },

  timelineCard: {
    marginHorizontal: Spacing.base, marginBottom: Spacing.md,
    borderRadius: BorderRadius.xl, padding: Spacing.lg,
  },
  sectionTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.md, marginBottom: Spacing.md },
  timelineItem: { flexDirection: 'row', minHeight: 48 },
  timelineLeft: { alignItems: 'center', width: 28, marginRight: Spacing.md },
  timelineIconCircle: { width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  timelineIconCompleted: { backgroundColor: Colors.primary },
  timelineIconActive: { backgroundColor: Colors.warning },
  timelineIconPending: { backgroundColor: Colors.border },
  timelineLine: { width: 2, flex: 1, backgroundColor: Colors.border, marginVertical: 3 },
  timelineLineCompleted: { backgroundColor: Colors.primary },
  timelineContent: { flex: 1, paddingBottom: Spacing.md },
  timelineLabel: { fontSize: FontSize.sm },
  timelineActiveTag: { fontFamily: FontFamily.bold, fontSize: 9, color: Colors.warning },
  timelineDesc: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, marginTop: 2 },

  riderCard: {
    marginHorizontal: Spacing.base, marginBottom: Spacing.md,
    borderRadius: BorderRadius.xl, padding: Spacing.base,
  },
  riderRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  riderAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#DCFCE7', alignItems: 'center', justifyContent: 'center' },
  riderName: { fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  riderPhone: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, marginTop: 2 },
  callRiderBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.primary, paddingHorizontal: Spacing.md, paddingVertical: Spacing.sm, borderRadius: BorderRadius.md },
  callRiderText: { fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: '#FFFFFF' },

  driverActionsRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
    paddingTop: Spacing.xs,
  },
  driverActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: BorderRadius.md,
  },
  driverActionTrackBtn: {
    backgroundColor: 'transparent',
    borderWidth: 1.5,
  },
  driverActionBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#FFFFFF',
  },

  summaryCard: {
    marginHorizontal: Spacing.base, marginBottom: Spacing.md,
    borderRadius: BorderRadius.xl, padding: Spacing.lg,
  },
  summaryHeader: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm, marginBottom: Spacing.md },
  summaryRestaurantName: { fontFamily: FontFamily.bold, fontSize: FontSize.md },
  itemsListWrap: { gap: Spacing.xs, marginBottom: Spacing.sm },
  itemRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  vegDot: { width: 14, height: 14, borderWidth: 1.5, borderRadius: 3, alignItems: 'center', justifyContent: 'center' },
  vegDotInner: { width: 6, height: 6, borderRadius: 3 },
  itemNameText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, flex: 1 },
  itemPriceText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  simpleItemsText: { fontFamily: FontFamily.medium, fontSize: FontSize.sm },
  divider: { height: 1, marginVertical: Spacing.md },
  addressRow: { flexDirection: 'row', gap: Spacing.sm },
  addressLabel: { fontFamily: FontFamily.medium, fontSize: FontSize.xs },
  addressText: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, marginTop: 2, lineHeight: 18 },
  billDetails: { gap: 6 },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  billLabel: { fontFamily: FontFamily.regular, fontSize: FontSize.xs },
  billValue: { fontFamily: FontFamily.medium, fontSize: FontSize.xs },
  billTotalValue: { fontFamily: FontFamily.bold, fontSize: FontSize.lg },

  cancelOrderBtn: {
    marginHorizontal: Spacing.base, paddingVertical: Spacing.md,
    borderRadius: BorderRadius.lg, borderWidth: 1.5, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 6,
  },
  cancelOrderBtnText: { fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: Colors.error },
  cancelLockedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    paddingHorizontal: Spacing.base,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    marginHorizontal: Spacing.base,
    marginBottom: Spacing.sm,
  },
  cancelLockedText: {
    fontFamily: FontFamily.semiBold,
    fontSize: FontSize.xs,
  },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalCard: { borderTopLeftRadius: BorderRadius.xl, borderTopRightRadius: BorderRadius.xl, padding: Spacing.xl, alignItems: 'center' },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 },
  modalTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg },
  modalSub: { fontFamily: FontFamily.regular, fontSize: FontSize.sm, color: Colors.textSecondary, marginBottom: Spacing.lg },
  starRow: { flexDirection: 'row', gap: 12, marginBottom: Spacing.xl },
  starBtn: { padding: 4 },
  modalSubmitBtn: { width: '100%', borderRadius: BorderRadius.lg, overflow: 'hidden' },
  modalSubmitGradient: { paddingVertical: Spacing.md, alignItems: 'center' },
  modalSubmitText: { fontFamily: FontFamily.bold, fontSize: FontSize.md, color: '#fff' },

  neutralGpsCard: {
    marginHorizontal: Spacing.base,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius.xl,
    padding: Spacing.base,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    borderWidth: 1,
    borderColor: 'rgba(21,128,61,0.15)',
  },
  neutralGpsIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  neutralGpsTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  neutralGpsSub: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    marginTop: 2,
    lineHeight: 16,
  },

  // ─── DELIVERED SUCCESS VIEW STYLES ──────────────────────────
  deliveredContainer: {
    paddingBottom: Spacing.xl,
  },
  deliveredHeroCard: {
    marginHorizontal: Spacing.base,
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius['2xl'],
    padding: Spacing.xl,
    alignItems: 'center',
    textAlign: 'center',
  },
  deliveredHeroIconWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  deliveredHeroTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize['2xl'],
    color: '#FFFFFF',
    marginBottom: 6,
    textAlign: 'center',
  },
  deliveredHeroSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    color: 'rgba(255, 255, 255, 0.9)',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: Spacing.md,
  },
  deliveredTimeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.2)',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: BorderRadius.full,
  },
  deliveredTimeText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    color: '#DCFCE7',
  },
  deliveredCard: {
    marginHorizontal: Spacing.base,
    marginBottom: Spacing.md,
    borderRadius: BorderRadius.xl,
    padding: Spacing.lg,
    borderWidth: 1,
  },
  deliveredPaymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  deliveredPaymentIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deliveredPaymentTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  deliveredPaymentSub: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    marginTop: 2,
  },
  deliveredPaymentAmount: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.lg,
  },
  feedbackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  feedbackTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.md,
  },
  feedbackSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    marginBottom: Spacing.md,
  },
  feedbackSuccessBox: {
    backgroundColor: '#FEF3C7',
    borderRadius: BorderRadius.lg,
    padding: Spacing.md,
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  feedbackSuccessStars: {
    flexDirection: 'row',
    gap: 4,
  },
  feedbackSuccessText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#92400E',
  },
  feedbackCommentPreview: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.xs,
    fontStyle: 'italic',
    textAlign: 'center',
  },
  interactiveStarRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginVertical: Spacing.md,
  },
  starTouchTarget: {
    alignItems: 'center',
    padding: 4,
  },
  starNumberText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    marginTop: 2,
  },
  feedbackInputBox: {
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  feedbackTextInput: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.sm,
    minHeight: 60,
    textAlignVertical: 'top',
  },
  submitFeedbackBtn: {
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
  },
  submitFeedbackGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
  },
  submitFeedbackBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    color: '#FFFFFF',
  },
  recapTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
    marginBottom: Spacing.sm,
  },
  recapItemsWrap: {
    gap: Spacing.xs,
  },
  recapItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  recapItemName: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
    flex: 1,
  },
  recapItemPrice: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  recapSimpleText: {
    fontFamily: FontFamily.medium,
    fontSize: FontSize.sm,
  },
  recapAddressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  recapAddressText: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    flex: 1,
  },
  deliveredActionsCard: {
    marginHorizontal: Spacing.base,
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  orderAgainBtn: {
    borderRadius: BorderRadius.lg,
    overflow: 'hidden',
  },
  orderAgainGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
  },
  orderAgainBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
    color: '#FFFFFF',
  },
  backHomeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: BorderRadius.lg,
    paddingVertical: 14,
    borderWidth: 1,
  },
  backHomeBtnText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
  },
  // ─── Universal OTP Handover Styles ───
  otpCard: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.base,
    marginHorizontal: Spacing.base,
    marginBottom: Spacing.md,
  },
  otpCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  otpIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 107, 53, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpIconBadgeVerified: {
    backgroundColor: 'rgba(21, 128, 61, 0.12)',
  },
  otpCardTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.base,
  },
  verifiedPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  verifiedPillText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#15803D',
  },
  otpDigitsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
    marginVertical: 12,
  },
  otpDigitBox: {
    width: 54,
    height: 60,
    borderRadius: BorderRadius.lg,
    backgroundColor: '#F8FAFC',
    borderWidth: 2,
    borderColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      web: { boxShadow: '0 2px 4px rgba(21, 128, 61, 0.15)' },
      default: {
        shadowColor: Colors.primary,
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.15,
        shadowRadius: 4,
        elevation: 2,
      },
    }),
  },
  otpDigitText: {
    fontFamily: FontFamily.bold,
    fontSize: 28,
    color: Colors.primary,
    letterSpacing: 2,
  },
  otpAdvisory: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.medium,
    lineHeight: 18,
  },
  otpSecurityWarningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF2F2',
    padding: 8,
    borderRadius: BorderRadius.md,
    marginTop: 4,
  },
  otpSecurityWarningText: {
    fontSize: 11,
    fontFamily: FontFamily.medium,
    color: '#DC2626',
    flex: 1,
  },
  otpVerifiedContent: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  otpMaskedDigitsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 6,
  },
  otpMaskedBox: {
    width: 38,
    height: 42,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpMaskedText: {
    fontSize: 18,
    fontFamily: FontFamily.bold,
  },
  otpVerifiedSuccessNote: {
    fontSize: 12,
    fontFamily: FontFamily.bold,
    marginTop: 4,
  },
  otpLockedBox: {
    alignItems: 'center',
    paddingVertical: 12,
    gap: 6,
  },
  otpLockedTitle: {
    fontSize: FontSize.base,
    fontFamily: FontFamily.bold,
    color: '#DC2626',
  },
  otpLockedDesc: {
    fontSize: FontSize.xs,
    fontFamily: FontFamily.regular,
    textAlign: 'center',
    color: '#64748B',
    marginBottom: 6,
  },
  requestNewOtpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: Colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.lg,
  },
  requestNewOtpText: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.xs,
    color: '#FFFFFF',
  },
  vehicleTypeTag: {
    backgroundColor: 'rgba(255, 107, 53, 0.12)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.sm,
  },
  vehicleTypeTagText: {
    fontSize: 10,
    fontFamily: FontFamily.bold,
    color: Colors.primary,
  },
  vehicleNumberText: {
    fontSize: 12,
    fontFamily: FontFamily.bold,
  },
  driverRatingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: BorderRadius.full,
  },
  driverRatingText: {
    fontSize: 11,
    fontFamily: FontFamily.bold,
    color: '#B45309',
  },
  findingRiderCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: BorderRadius.xl,
    padding: Spacing.base,
    marginHorizontal: Spacing.base,
    marginBottom: Spacing.md,
  },
  findingSpinnerWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 107, 53, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  findingRiderTitle: {
    fontFamily: FontFamily.bold,
    fontSize: FontSize.sm,
  },
  findingRiderSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: FontSize.xs,
    marginTop: 2,
  },

  // Taxi Live Waiting & Fare Breakdown Styles
  taxiWaitingCard: {
    borderRadius: BorderRadius.xl,
    padding: Spacing.base,
    marginHorizontal: Spacing.base,
    marginBottom: Spacing.md,
    borderWidth: 1.5,
  },
  taxiWaitingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  waitingPulseDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  taxiWaitingBadge: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    letterSpacing: 0.5,
  },
  taxiWaitingTimer: {
    fontFamily: FontFamily.bold,
    fontSize: 16,
  },
  freeTimerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  freeTimerText: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#065F46',
  },
  paidTimerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFEDD5',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: BorderRadius.full,
  },
  paidTimerText: {
    fontFamily: FontFamily.bold,
    fontSize: 12,
    color: '#9A3412',
  },
  taxiWaitingTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 14,
    marginBottom: 2,
  },
  taxiWaitingSubtext: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  waitingSummaryRow: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(245, 158, 11, 0.2)',
  },
  waitingSummaryText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 12,
  },
  freeWaitingInfoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    padding: 8,
    borderRadius: BorderRadius.md,
    marginTop: 8,
  },
  freeWaitingInfoText: {
    flex: 1,
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: '#065F46',
    lineHeight: 15,
  },
  waitingMetricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
    backgroundColor: 'rgba(0,0,0,0.02)',
    padding: 8,
    borderRadius: BorderRadius.md,
  },
  waitingMetricItem: {
    width: '47%',
    padding: 4,
  },
  waitingMetricLabel: {
    fontFamily: FontFamily.medium,
    fontSize: 10,
    color: '#94A3B8',
    textTransform: 'uppercase',
  },
  waitingMetricValue: {
    fontFamily: FontFamily.semiBold,
    fontSize: 12,
    marginTop: 1,
  },
  paidWaitingAlertBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FEF3C7',
    padding: 8,
    borderRadius: BorderRadius.md,
    marginTop: 8,
  },
  paidWaitingAlertText: {
    flex: 1,
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: '#92400E',
    lineHeight: 15,
  },

  // Taxi Bill Card
  taxiBillCard: {
    padding: Spacing.sm,
    borderRadius: BorderRadius.lg,
    marginTop: 6,
  },
  taxiBillHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  taxiBillTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  taxiBillSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    marginTop: 1,
  },
  taxiBillMainAmount: {
    fontFamily: FontFamily.bold,
    fontSize: 18,
    marginLeft: 8,
  },
  fareDiffBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.md,
    marginTop: 4,
    marginBottom: 6,
  },
  fareDiffText: {
    fontFamily: FontFamily.semiBold,
    fontSize: 11,
  },
  fareAdjustmentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#EFF6FF',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.md,
    marginBottom: 6,
  },
  fareAdjustmentBannerText: {
    fontFamily: FontFamily.medium,
    fontSize: 11,
    color: '#1E40AF',
  },
  expandBreakdownBtn: {
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
    marginTop: 4,
  },
  expandBreakdownText: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: Colors.primary,
  },
  detailedBreakdownList: {
    marginTop: 6,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(0,0,0,0.06)',
    gap: 6,
  },
  breakdownItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  breakdownItemLabel: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    flex: 1,
    marginRight: 8,
  },
  breakdownItemVal: {
    fontFamily: FontFamily.semiBold,
    fontSize: 11,
  },
  breakdownTotalRow: {
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
  },
  breakdownTotalLabel: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  breakdownTotalVal: {
    fontFamily: FontFamily.bold,
    fontSize: 14,
  },

  // Grocery Quote Review Card Styles
  quoteReviewCard: {
    marginHorizontal: Spacing.base,
    marginBottom: Spacing.md,
    padding: Spacing.base,
    borderRadius: BorderRadius.xl,
    borderWidth: 1.5,
  },
  quoteReviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  quoteIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(21,128,61,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quoteReviewTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 14,
  },
  quoteReviewSubtitle: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    marginTop: 1,
  },
  quoteTotalPill: {
    backgroundColor: '#15803D',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
  },
  quoteTotalPillText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  quoteBreakdownBox: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    padding: Spacing.sm,
    gap: 4,
    marginVertical: 6,
  },
  quoteBreakdownRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  quoteBreakdownLabel: {
    fontFamily: FontFamily.regular,
    fontSize: 12,
  },
  quoteBreakdownVal: {
    fontFamily: FontFamily.semiBold,
    fontSize: 12,
  },
  quoteBreakdownTotalLabel: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  quoteBreakdownTotalVal: {
    fontFamily: FontFamily.bold,
    fontSize: 14,
  },
  quoteNoteBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(21,128,61,0.08)',
    padding: 8,
    borderRadius: BorderRadius.md,
    marginBottom: 8,
  },
  quoteNoteText: {
    flex: 1,
    fontSize: 11,
    fontFamily: FontFamily.medium,
    color: '#15803D',
  },
  quoteActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  acceptQuoteBtn: {
    flex: 1,
    borderRadius: BorderRadius.md,
    overflow: 'hidden',
  },
  acceptQuoteGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  acceptQuoteBtnText: {
    color: '#FFFFFF',
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  declineQuoteBtn: {
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineQuoteBtnText: {
    color: Colors.error,
    fontFamily: FontFamily.semiBold,
    fontSize: 12,
  },

  // Payment Selection Options Modal
  paymentOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: Spacing.md,
    borderRadius: BorderRadius.lg,
    borderWidth: 1.5,
  },
  paymentOptionTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 13,
  },
  paymentOptionSub: {
    fontFamily: FontFamily.regular,
    fontSize: 11,
    marginTop: 1,
  },
  groceryUtrInput: {
    borderWidth: 1,
    borderRadius: BorderRadius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
    fontSize: 13,
    fontFamily: FontFamily.medium,
  },
});
