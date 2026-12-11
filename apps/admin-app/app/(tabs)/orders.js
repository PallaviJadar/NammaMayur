import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Image, ScrollView
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import { Toast } from '../../components/ui/Toast';
import {
  listenToActiveOrders, assignRiderToOrder, acceptOrderAndRequestPrep, markFoodReady, rejectOrder,
  confirmGroceryPriceAndFulfill, SERVICE_TYPE, ORDER_STATUS, resolveOrderServiceType, getUnifiedDisplayStatus
} from '@fooddelivery/shared/services/orderService';
import { formatFullDeliveryAddress, safeAddressString } from '@fooddelivery/shared/services/addressService';
import { assignDriverToTaxiRide, adjustTaxiRideFare } from '@fooddelivery/shared/services/taxiService';
import {
  calculateLiveWaitingDetails,
  calculateAuthoritativeTaxiFare,
  formatTimerMmSs,
} from '@fooddelivery/shared/services/taxiBillingService';
import { getAvailableRiders, listenToRiders } from '@fooddelivery/shared/services/riderService';
import {
  verifyOrderPayment, rejectOrderPayment
} from '@fooddelivery/shared/services/paymentSettingsService';
import {
  getServiceAwareMeta, resolveCompatibleDrivers, formatDriverVehicleInfo, resolveOrderItemsSummary,
  resolveOrderTotalAmount, resolveOrderItemsText
} from '@fooddelivery/shared/services/dispatchResolver';
import { auth } from '@fooddelivery/shared/firebaseConfig';

const SERVICE_TABS = ['All Operations', '🍔 Food', '🏪 Shops', '🛒 Grocery', '🥩 Chicken & Mutton', '🚕 Taxi Rides', '📦 Pickup & Drop'];
const STATUS_TABS = ['New Review', 'Preparing', 'Ready for Pickup', 'Assigned', 'Out for Delivery', 'Delivered', 'Cancelled/Rejected'];

const STATUS_COLORS = {
  'New Review': '#EF4444',
  Preparing: '#F59E0B',
  'Ready for Pickup': '#FB923C',
  Assigned: '#3B82F6',
  'Out for Delivery': '#A855F7',
  Delivered: '#10B981',
  'Cancelled/Rejected': '#64748B',
};

const PRESET_CANCEL_REASONS = [
  'Service Area Unserviceable',
  'Technical Issue / System Error',
  'Item Out of Stock / Merchant Unavailable',
  'High Surge / No Drivers Available',
];

function OrderCard({
  order,
  onOpenAssignRider,
  onAccept,
  onMarkReady,
  onReject,
  onOpenGroceryFulfill,
  onPromptVerifyPayment,
  onRejectPayment,
  onPreviewScreenshot,
  onOpenAdjustFare,
}) {
  const statusColor = STATUS_COLORS[order.displayStatus] || Colors.textSecondary;
  const resolvedService = resolveOrderServiceType(order);
  const isGrocery = resolvedService === SERVICE_TYPE.GROCERY_REQUEST;
  const isRide = resolvedService === SERVICE_TYPE.RIDE_BOOKING;
  const isShop = resolvedService === SERVICE_TYPE.SHOP_ORDER;
  const isMeatEggs = resolvedService === SERVICE_TYPE.MEAT_AND_EGGS;
  const isParcel = resolvedService === SERVICE_TYPE.PICKUP_DROP || order.isParcel;
  const isManualUpi = order.paymentMethod === 'MANUAL_UPI' || (typeof order.paymentMethod === 'string' && order.paymentMethod.includes('UPI'));
  const paymentStatus = order.paymentStatus || 'pending';

  const serviceTagBg = isParcel
    ? 'rgba(2,132,199,0.15)'
    : isMeatEggs
    ? 'rgba(239,68,68,0.15)'
    : isRide
    ? 'rgba(56,189,248,0.15)'
    : isGrocery
    ? 'rgba(245,158,11,0.15)'
    : isShop
    ? 'rgba(168,85,247,0.15)'
    : 'rgba(255,107,53,0.15)';

  const serviceTagColor = isParcel
    ? '#38BDF8'
    : isMeatEggs
    ? '#EF4444'
    : isRide
    ? '#38BDF8'
    : isGrocery
    ? '#F59E0B'
    : isShop
    ? '#C084FC'
    : Colors.primary;

  return (
    <View style={[styles.orderCard, { borderTopColor: statusColor }]}>
      {/* 1. Header: Service Pill, ID, Timestamp, Status Badge */}
      <View style={styles.orderHeader}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={[styles.serviceTag, { backgroundColor: serviceTagBg }]}>
            <Text style={[styles.serviceTagText, { color: serviceTagColor }]}>
              {isParcel ? '📦 PARCEL' : isMeatEggs ? '🥩 CHICKEN & MUTTON' : isRide ? '🚕 TAXI' : isGrocery ? '🛒 GROCERY' : isShop ? '🏪 SHOP' : '🍔 FOOD'}
            </Text>
          </View>
          <Text style={styles.orderId}>{order.displayId}</Text>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <View style={styles.timeBadge}>
            <Ionicons name="time-outline" size={10} color="rgba(255,255,255,0.45)" />
            <Text style={styles.timeBadgeText}>
              {order.time || (order.createdAt ? new Date(order.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : 'Just now')}
            </Text>
          </View>
          <View style={[styles.statusBadge, { backgroundColor: statusColor + '20', borderColor: statusColor + '40' }]}>
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.statusText, { color: statusColor }]}>{order.displayStatus}</Text>
          </View>
        </View>
      </View>

      {/* 2. Order Details Body */}
      <View style={styles.orderBody}>
        {/* Customer Row */}
        <View style={styles.orderRow}>
          <Ionicons name="person-outline" size={12} color="rgba(255,255,255,0.5)" />
          <Text style={styles.orderInfo}>
            <Text style={styles.boldText}>{order.customerName || order.customer || 'Customer'}</Text>
            {order.customerPhone || order.phone ? ` • 📞 ${order.customerPhone || order.phone}` : ''}
          </Text>
        </View>

        {/* Payment & OTP Status Row */}
        <View style={styles.paymentMethodRow}>
          <View style={[styles.paymentMethodBadge, { backgroundColor: isManualUpi ? 'rgba(96,165,250,0.1)' : 'rgba(16,185,129,0.1)' }]}>
            <Ionicons
              name={isManualUpi ? "qr-code-outline" : "cash-outline"}
              size={11}
              color={isManualUpi ? "#60A5FA" : Colors.success}
            />
            <Text style={[styles.paymentMethodText, { color: isManualUpi ? "#60A5FA" : Colors.success }]}>
              {isManualUpi ? 'MANUAL UPI' : 'CASH ON DELIVERY'}
            </Text>
          </View>

          {isManualUpi && (
            <View style={[
              styles.paymentStatusPill,
              paymentStatus === 'verified' && styles.paymentPillVerified,
              paymentStatus === 'pending_verification' && styles.paymentPillPending,
              paymentStatus === 'rejected' && styles.paymentPillRejected,
            ]}>
              <Text style={[
                styles.paymentStatusText,
                paymentStatus === 'verified' && { color: Colors.success },
                paymentStatus === 'pending_verification' && { color: '#F59E0B' },
                paymentStatus === 'rejected' && { color: Colors.error },
              ]}>
                {paymentStatus === 'verified' ? '✓ VERIFIED' : paymentStatus === 'rejected' ? '✗ REJECTED' : '⏳ PENDING'}
              </Text>
            </View>
          )}

          {order.recoveryState === 'payment_retry_requested' && (
            <View style={[styles.paymentStatusPill, { backgroundColor: 'rgba(234,179,8,0.15)', borderColor: 'rgba(234,179,8,0.4)', borderWidth: 1 }]}>
              <Text style={[styles.paymentStatusText, { color: '#EAB308', fontWeight: 'bold' }]}>
                🔄 RETRY PROOF SUBMITTED
              </Text>
            </View>
          )}

          {/* OTP Pill */}
          {order.otp?.status === 'VERIFIED' || order.otpVerified ? (
            <View style={[styles.paymentStatusPill, styles.paymentPillVerified]}>
              <Text style={[styles.paymentStatusText, { color: '#10B981' }]}>OTP VERIFIED ✓</Text>
            </View>
          ) : order.otp?.status === 'LOCKED' || order.otpLocked ? (
            <View style={[styles.paymentStatusPill, styles.paymentPillRejected]}>
              <Text style={[styles.paymentStatusText, { color: '#EF4444' }]}>OTP LOCKED</Text>
            </View>
          ) : (
            <View style={[styles.paymentStatusPill, { backgroundColor: 'rgba(255,255,255,0.05)' }]}>
              <Text style={[styles.paymentStatusText, { color: 'rgba(255,255,255,0.55)' }]}>
                OTP Active ({order.otp?.attempts || 0}/5)
              </Text>
            </View>
          )}
        </View>

        {/* Manual UPI Dedicated Verification Card */}
        {isManualUpi && (order.paymentProofUrl || paymentStatus === 'pending_verification') && (
          <View style={styles.proofCardContainer}>
            <View style={styles.proofHeaderRow}>
              <Ionicons name="receipt-outline" size={13} color="#60A5FA" />
              <Text style={styles.proofLabel}>Payment Proof Attached</Text>
              <Text style={styles.proofAmountBadge}>₹{resolveOrderTotalAmount(order)}</Text>
            </View>

            {order.paymentProofUrl ? (
              <View style={styles.proofThumbWrapper}>
                <TouchableOpacity
                  onPress={() => onPreviewScreenshot(order)}
                  style={styles.proofThumbButton}
                  activeOpacity={0.8}
                  id={`admin-thumb-screenshot-btn-${order.id}`}
                >
                  <Image source={{ uri: order.paymentProofUrl }} style={styles.proofThumbImg} resizeMode="cover" />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.proofTitle}>Receipt Screenshot Attached</Text>
                    <Text style={styles.proofSub}>Click to inspect full image</Text>
                  </View>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => onPreviewScreenshot(order)}
                  style={styles.viewScreenshotBtn}
                  activeOpacity={0.8}
                  id={`admin-view-screenshot-btn-${order.id}`}
                >
                  <Ionicons name="eye-outline" size={12} color="#fff" />
                  <Text style={styles.viewScreenshotText}>Inspect</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <Text style={styles.noProofText}>Customer has not uploaded screenshot yet.</Text>
            )}

            {paymentStatus === 'pending_verification' && (
              <View style={styles.proofActionsRow}>
                <TouchableOpacity
                  onPress={() => onRejectPayment(order)}
                  style={styles.proofRejectBtn}
                  activeOpacity={0.8}
                  id={`admin-reject-payment-btn-${order.id}`}
                >
                  <Ionicons name="close-circle-outline" size={12} color={Colors.error} />
                  <Text style={styles.proofRejectText}>Reject Proof</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => onPromptVerifyPayment(order)}
                  style={styles.proofVerifyBtn}
                  activeOpacity={0.8}
                  id={`admin-verify-payment-btn-${order.id}`}
                >
                  <LinearGradient colors={[Colors.success, '#1B5E20']} style={styles.proofVerifyGradient}>
                    <Ionicons name="checkmark-circle" size={12} color="#fff" />
                    <Text style={styles.proofVerifyText}>Verify Payment</Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {/* Route / Items / Merchant Summary */}
        {isParcel ? (
          <View style={styles.rideBox}>
            <View style={styles.orderRow}>
              <Ionicons name="cube-outline" size={12} color="#38BDF8" />
              <Text style={styles.orderInfo} numberOfLines={1}>
                Package: <Text style={styles.boldText}>{order.parcelCategory || 'Parcel'}</Text> {order.parcelDescription ? `(${order.parcelDescription})` : ''} • <Text style={{ color: '#93C5FD', fontWeight: 'bold' }}>{order.vehicleType || 'BIKE'}</Text>
              </Text>
            </View>
            <View style={styles.orderRow}>
              <Ionicons name="location" size={12} color={Colors.primary} />
              <Text style={styles.orderInfo} numberOfLines={1}>Pickup: {safeAddressString(order.pickupAddress, 'Pickup Location')}</Text>
            </View>
            <View style={styles.orderRow}>
              <Ionicons name="navigate" size={12} color={Colors.success} />
              <Text style={styles.orderInfo} numberOfLines={1}>
                Drop: {safeAddressString(order.dropAddress, 'Destination')} {order.receiverName ? `(To: ${order.receiverName} • ${order.receiverPhone || ''})` : ''}
              </Text>
            </View>
          </View>
        ) : isRide ? (
          <View style={styles.rideBox}>
            <View style={styles.orderRow}>
              <Ionicons name="location" size={12} color={Colors.primary} />
              <Text style={styles.orderInfo} numberOfLines={1}>Pickup: {safeAddressString(order.pickupAddress, 'Pickup Location')}</Text>
            </View>
            <View style={styles.orderRow}>
              <Ionicons name="navigate" size={12} color={Colors.success} />
              <Text style={styles.orderInfo} numberOfLines={1}>
                Drop: {safeAddressString(order.dropAddress, 'Destination')} • <Text style={{ color: '#93C5FD', fontWeight: 'bold' }}>{order.vehicleType || 'AUTO'}</Text> {order.distanceKm ? `(${order.distanceKm})` : ''}
              </Text>
            </View>
          </View>
        ) : isGrocery ? (
          <>
            <View style={styles.orderRow}>
              <Ionicons name="list" size={12} color="#FF9800" />
              <Text style={styles.orderInfo} numberOfLines={2}>
                Items List: {(Array.isArray(order.itemsList) && order.itemsList.length > 0) ? order.itemsList.map(i => `${i.name} (${i.qty})`).join(', ') : resolveOrderItemsText(order)}
              </Text>
            </View>
          </>
        ) : (
          <>
            <View style={styles.orderRow}>
              <Ionicons name={isMeatEggs ? "fast-food-outline" : isShop ? "storefront-outline" : "restaurant-outline"} size={12} color="rgba(255,255,255,0.5)" />
              <Text style={styles.orderInfo}>
                {order.restaurantName || order.merchantName || order.restaurant || (isMeatEggs ? 'Chicken & Mutton Vendor' : isShop ? 'Local Shop' : 'Merchant Store')}
              </Text>
            </View>
            <View style={styles.orderRow}>
              <Ionicons name="basket-outline" size={12} color="rgba(255,255,255,0.5)" />
              <Text style={styles.orderInfo} numberOfLines={1}>
                {resolveOrderItemsText(order)}
              </Text>
            </View>
          </>
        )}

        {/* Structured Delivery Address Section for non-ride & non-parcel orders */}
        {!isRide && !isParcel && (() => {
          const addrSnapshot = order.deliveryAddressSnapshot || order.selectedAddress || order.deliveryAddress || order.address || order.dropAddress;
          const formattedAddr = formatFullDeliveryAddress(addrSnapshot);
          const lat = addrSnapshot?.latitude || order.deliveryCoords?.latitude || order.dropCoords?.latitude || order.customerLat || order.dropLat;
          const lng = addrSnapshot?.longitude || order.deliveryCoords?.longitude || order.dropCoords?.longitude || order.customerLng || order.dropLng;
          const hasGps = typeof lat === 'number' && typeof lng === 'number' && !isNaN(lat) && !isNaN(lng) && (lat !== 0 || lng !== 0);

          return (
            <View style={styles.addressBox}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                <Ionicons name="location" size={13} color={Colors.primary} style={{ marginTop: 2 }} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.addressLabel}>DELIVERY ADDRESS:</Text>
                  <Text style={styles.addressText}>{formattedAddr}</Text>
                  {hasGps && (
                    <View style={styles.gpsCoordsRow}>
                      <Ionicons name="navigate-circle-outline" size={11} color="#38BDF8" />
                      <Text style={styles.gpsCoordsText}>GPS: {Number(lat).toFixed(5)}, {Number(lng).toFixed(5)}</Text>
                    </View>
                  )}
                </View>
              </View>
            </View>
          );
        })()}

        {/* Quote Sent Banner for Grocery Orders in Quote Ready State */}
        {isGrocery && order.status === 'quote_ready' && (
          <View style={styles.quoteSentBanner}>
            <Ionicons name="pricetag" size={13} color="#F59E0B" />
            <View style={{ flex: 1 }}>
              <Text style={styles.quoteSentBannerTitle}>Quote Sent: ₹{resolveOrderTotalAmount(order)}</Text>
              <Text style={styles.quoteSentBannerSub}>Awaiting Customer Acceptance (Real-time)</Text>
            </View>
          </View>
        )}

        {/* Assigned Staff Row */}
        {(order.riderName || order.driverName) && (
          <View style={styles.assignedRow}>
            <Ionicons name="bicycle" size={12} color={Colors.primary} />
            <Text style={styles.assignedText}>
              Assigned: {order.riderName || order.driverName} ({order.riderId || order.driverId})
            </Text>
          </View>
        )}

        {/* Live Taxi Waiting Monitor Badge */}
        {isRide && order.driverArrivedAt && !order.rideStartedAt && (() => {
          const waiting = calculateLiveWaitingDetails({
            driverArrivedAt: order.driverArrivedAt,
            waitingTimerStopsAt: order.waitingTimerStopsAt,
            rideStartedAt: order.rideStartedAt,
            currentTime: new Date(),
            fareConfig: order.fareConfigSnapshot,
          });

          return (
            <View style={[styles.liveWaitingAdminBadge, { backgroundColor: waiting.isFreeWaiting ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)', borderColor: waiting.isFreeWaiting ? '#10B981' : '#F59E0B' }]}>
              <Ionicons name="time" size={12} color={waiting.isFreeWaiting ? '#10B981' : '#F59E0B'} />
              <Text style={[styles.liveWaitingAdminText, { color: waiting.isFreeWaiting ? '#10B981' : '#F59E0B' }]}>
                {waiting.isFreeWaiting
                  ? `🟢 Free Waiting: ${waiting.freeTimerDisplay} remaining`
                  : `🟠 Paid Waiting: +${waiting.paidTimerDisplay} (₹${waiting.accruedWaitingCharge} accrued)`}
              </Text>
            </View>
          );
        })()}

        {/* Delivered / Rating Row */}
        {order.displayStatus === 'Delivered' && (
          <View style={styles.deliveredRow}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Ionicons name="checkmark-circle" size={12} color={Colors.success} />
              <Text style={styles.deliveredText}>
                {order.paymentMethod === 'MANUAL_UPI' ? 'Manual UPI Verified' : 'COD Cash Collected'}
                {order.deliveredAt ? ` • ${new Date(order.deliveredAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}
              </Text>
            </View>
            {order.riderPayout || order.driverPayout ? (
              <Text style={{ fontSize: 11, color: '#38BDF8', fontFamily: FontFamily.bold }}>
                Payout: ₹{order.riderPayout || order.driverPayout}
              </Text>
            ) : null}
            {order.rating ? (
              <Text style={styles.ratingText}>⭐ {order.rating}/5 {order.feedback ? `("${order.feedback}")` : ''}</Text>
            ) : null}
          </View>
        )}
      </View>

      {/* 3. Footer: Amount & Dispatch Actions */}
      <View style={styles.orderFooter}>
        <View>
          <Text style={styles.amountLabel}>Total Value</Text>
          <Text style={styles.orderAmount}>₹{resolveOrderTotalAmount(order)}</Text>
        </View>

        <View style={styles.orderActions}>
          {isRide && order.displayStatus !== 'Cancelled/Rejected' && order.status !== 'cancelled' && order.status !== 'rejected' && (
            <TouchableOpacity
              onPress={() => onOpenAdjustFare(order)}
              style={styles.adjustFareBtn}
              id={`admin-adjust-fare-btn-${order.id}`}
              activeOpacity={0.8}
            >
              <Ionicons name="cash-outline" size={12} color="#60A5FA" />
              <Text style={styles.adjustFareBtnText}>Adjust Fare</Text>
            </TouchableOpacity>
          )}

          {order.displayStatus === 'Cancelled/Rejected' && (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(239, 68, 68, 0.1)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 6 }}>
              <Ionicons name="close-circle" size={14} color="#EF4444" />
              <Text style={{ fontSize: 11, color: '#EF4444', fontFamily: FontFamily.bold }}>
                Cancelled by {(order.cancellationActor || order.cancelledBy || 'Operations').toUpperCase()}
                {order.cancelReason || order.cancellationReason || order.rejectionReason ? ` • ${order.cancelReason || order.cancellationReason || order.rejectionReason}` : ''}
              </Text>
            </View>
          )}

          {order.displayStatus === 'New Review' && !(order.riderId || order.driverId) && (
            <>
              <TouchableOpacity
                onPress={() => onReject(order.id)}
                style={styles.rejectBtn}
                activeOpacity={0.8}
              >
                <Text style={styles.rejectText}>Reject</Text>
              </TouchableOpacity>

              {isRide ? (
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  {order.status !== 'admin_accepted' && (
                    <TouchableOpacity
                      onPress={() => onAccept(order.id)}
                      style={[styles.acceptBtn, { paddingHorizontal: 12 }]}
                      activeOpacity={0.8}
                      id={`admin-accept-ride-btn-${order.id}`}
                    >
                      <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.acceptGradient}>
                        <Ionicons name="checkmark-circle" size={12} color="#fff" />
                        <Text style={styles.acceptText}>Accept Ride</Text>
                      </LinearGradient>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    onPress={() => onOpenAssignRider(order.id)}
                    style={styles.assignBtn}
                    activeOpacity={0.8}
                    id={`admin-assign-driver-btn-${order.id}`}
                  >
                    <LinearGradient colors={['#2563EB', '#1D4ED8']} style={styles.assignGradient}>
                      <Ionicons name="car-sport" size={12} color="#fff" />
                      <Text style={styles.assignText}>Assign Driver</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              ) : isGrocery ? (
                order.status === 'quote_ready' ? (
                  <TouchableOpacity
                    onPress={() => onOpenGroceryFulfill(order)}
                    style={styles.recalculateBtn}
                    activeOpacity={0.8}
                  >
                    <Ionicons name="receipt-outline" size={12} color="#F59E0B" />
                    <Text style={styles.recalculateText}>Quote Sent (₹{resolveOrderTotalAmount(order)}) • Edit</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    onPress={() => onOpenGroceryFulfill(order)}
                    style={styles.acceptBtn}
                    activeOpacity={0.8}
                  >
                    <LinearGradient colors={['#FF9800', '#E65100']} style={styles.acceptGradient}>
                      <Text style={styles.acceptText}>Calculate & Fulfill</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                )
              ) : isManualUpi && paymentStatus !== 'verified' ? (
                <View style={[styles.acceptBtn, { opacity: 0.7, backgroundColor: 'rgba(255,255,255,0.08)' }]}>
                  <Text style={[styles.acceptText, { color: 'rgba(255,255,255,0.6)', fontSize: 11 }]}>
                    {paymentStatus === 'rejected' ? 'Proof Rejected (Waiting Re-upload)' : 'Verify Payment to Accept'}
                  </Text>
                </View>
              ) : isMeatEggs ? (
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                  <TouchableOpacity
                    onPress={() => onAccept(order.id)}
                    style={styles.acceptBtn}
                    activeOpacity={0.8}
                    id={`admin-accept-btn-${order.id}`}
                  >
                    <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.acceptGradient}>
                      <Text style={styles.acceptText}>Accept</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={async () => {
                      await onAccept(order.id);
                      onOpenAssignRider(order.id);
                    }}
                    style={styles.assignBtn}
                    activeOpacity={0.8}
                    id={`admin-accept-assign-btn-${order.id}`}
                  >
                    <LinearGradient colors={['#2563EB', '#1D4ED8']} style={styles.assignGradient}>
                      <Ionicons name="bicycle" size={12} color="#fff" />
                      <Text style={styles.assignText}>Accept & Assign</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => onAccept(order.id)}
                  style={styles.acceptBtn}
                  activeOpacity={0.8}
                  id={`admin-accept-btn-${order.id}`}
                >
                  <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.acceptGradient}>
                    <Text style={styles.acceptText}>Accept Order</Text>
                  </LinearGradient>
                </TouchableOpacity>
              )}
            </>
          )}

          {order.displayStatus === 'Preparing' && !isRide && (
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              {isGrocery && order.status === 'quote_ready' && (
                <TouchableOpacity
                  onPress={() => onOpenGroceryFulfill(order)}
                  style={[styles.recalculateBtn, { flex: 1, minWidth: 90 }]}
                  activeOpacity={0.8}
                  id={`admin-edit-quote-btn-${order.id}`}
                >
                  <Ionicons name="receipt-outline" size={12} color="#F59E0B" />
                  <Text style={styles.recalculateText}>Edit Quote</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={() => onMarkReady(order.id)}
                style={[styles.acceptBtn, { flex: 1, minWidth: 90 }]}
                activeOpacity={0.8}
                id={`admin-mark-ready-btn-${order.id}`}
              >
                <LinearGradient colors={['#FF9800', '#E65100']} style={styles.acceptGradient}>
                  <Text style={styles.acceptText}>Mark Ready</Text>
                </LinearGradient>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => onOpenAssignRider(order.id)}
                style={[styles.assignBtn, { flex: 1, minWidth: 90 }]}
                activeOpacity={0.8}
                id={`admin-assign-rider-btn-${order.id}`}
              >
                <LinearGradient colors={['#2563EB', '#1D4ED8']} style={styles.assignGradient}>
                  <Ionicons name="bicycle" size={12} color="#fff" />
                  <Text style={styles.assignText}>Assign Rider</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          )}

          {order.displayStatus === 'Ready for Pickup' && !isRide && !(order.riderId || order.driverId) && (
            <TouchableOpacity
              onPress={() => onOpenAssignRider(order.id)}
              style={styles.assignBtn}
              activeOpacity={0.8}
            >
              <LinearGradient colors={['#2563EB', '#1D4ED8']} style={styles.assignGradient}>
                <Ionicons name="bicycle" size={12} color="#fff" />
                <Text style={styles.assignText}>Assign Rider</Text>
              </LinearGradient>
            </TouchableOpacity>
          )}

          {order.displayStatus === 'Assigned' && (
            <TouchableOpacity
              onPress={() => onOpenAssignRider(order.id)}
              style={styles.reassignBtn}
              activeOpacity={0.8}
            >
              <Ionicons name="swap-horizontal" size={12} color="#60A5FA" />
              <Text style={styles.reassignText}>{isRide ? 'Reassign Driver' : 'Reassign Rider'}</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
}

export default function AdminOrdersScreen() {
  const [selectedServiceTab, setSelectedServiceTab] = useState('All Operations');
  const [selectedStatusTab, setSelectedStatusTab] = useState('New Review');
  const [searchText, setSearchText] = useState('');
  const [orders, setOrders] = useState([]);
  const [availableRiders, setAvailableRiders] = useState([]);

  // Modals
  const [targetRiderOrderId, setTargetRiderOrderId] = useState(null);
  const [selectedRider, setSelectedRider] = useState(null);

  const [targetGroceryOrder, setTargetGroceryOrder] = useState(null);
  const [groceryItemsState, setGroceryItemsState] = useState([]);
  const [groceryServiceFee, setGroceryServiceFee] = useState('20');
  const [groceryDeliveryFee, setGroceryDeliveryFee] = useState('30');
  const [groceryDiscount, setGroceryDiscount] = useState('0');
  const [groceryAdminNotes, setGroceryAdminNotes] = useState('');
  const [isSubmittingGroceryFulfill, setIsSubmittingGroceryFulfill] = useState(false);

  const [targetCancelOrderId, setTargetCancelOrderId] = useState(null);
  const [selectedCancelReason, setSelectedCancelReason] = useState(PRESET_CANCEL_REASONS[0]);
  const [customReasonText, setCustomReasonText] = useState('');

  // Payment Verification Modals
  const [previewScreenshotOrder, setPreviewScreenshotOrder] = useState(null);
  const [targetPaymentVerifyOrder, setTargetPaymentVerifyOrder] = useState(null);
  const [targetPaymentRejectOrder, setTargetPaymentRejectOrder] = useState(null);
  const [paymentRejectReason, setPaymentRejectReason] = useState('Screenshot is unreadable or transaction amount mismatch.');

  // Fare Adjustment Modal
  const [targetFareAdjustOrder, setTargetFareAdjustOrder] = useState(null);
  const [fareAdjustmentAmount, setFareAdjustmentAmount] = useState('');
  const [fareAdjustmentReason, setFareAdjustmentReason] = useState('');
  const [isAdjustingFare, setIsAdjustingFare] = useState(false);

  useEffect(() => {
    const unsubscribeOrders = listenToActiveOrders((realtimeOrders) => {
      const formatted = realtimeOrders.map(o => {
        const displayStatus = getUnifiedDisplayStatus(o);
        return {
          ...o,
          displayId: o.orderId || `#NM${o.id.substring(0, 6)}`,
          displayStatus,
        };
      });

      setOrders(formatted);
    });

    const unsubscribeRiders = listenToRiders((ridersList) => {
      setAvailableRiders(ridersList);
      if (ridersList.length > 0 && !selectedRider) {
        setSelectedRider(ridersList[0]);
      }
    });

    return () => {
      unsubscribeOrders();
      unsubscribeRiders();
    };
  }, []);

  const handlePromptVerifyPayment = (order) => {
    setTargetPaymentVerifyOrder(order);
  };

  const confirmPaymentVerification = async () => {
    if (!targetPaymentVerifyOrder) return;
    try {
      const adminUid = auth.currentUser?.uid || 'admin_0fHXQL';
      await verifyOrderPayment(targetPaymentVerifyOrder.id, adminUid, targetPaymentVerifyOrder.paymentProofVersion || 1);
      Toast.success('Manual UPI Payment Verified! Store acceptance unlocked.');
      setTargetPaymentVerifyOrder(null);
    } catch (e) {
      Toast.error('Failed to verify payment: ' + (e?.message || 'Error'));
    }
  };

  const handleRejectPayment = (order) => {
    setTargetPaymentRejectOrder(order);
    setPaymentRejectReason('Screenshot is unreadable or transaction amount mismatch.');
  };

  const confirmPaymentRejection = async () => {
    if (!targetPaymentRejectOrder) return;
    try {
      const adminUid = auth.currentUser?.uid || 'admin_0fHXQL';
      await rejectOrderPayment(targetPaymentRejectOrder.id, paymentRejectReason.trim(), adminUid, targetPaymentRejectOrder.paymentProofVersion || 1);
      Toast.success('Payment proof marked as rejected. Customer can upload replacement.');
      setTargetPaymentRejectOrder(null);
    } catch (e) {
      Toast.error('Failed to reject payment: ' + (e?.message || 'Error'));
    }
  };

  const handleAccept = async (id) => {
    const target = orders.find(o => o.id === id);
    if (!target || target.status === 'cancelled' || target.status === 'rejected' || target.displayStatus === 'Cancelled/Rejected') {
      Toast.error('Cannot accept: Order has already been cancelled.');
      return;
    }
    if (target && target.paymentMethod === 'MANUAL_UPI' && target.paymentStatus !== 'verified') {
      Toast.error('Please verify the Manual UPI payment proof before accepting this order.');
      return;
    }

    try {
      const isRide = resolveOrderServiceType(target) === SERVICE_TYPE.RIDE_BOOKING;
      if (isRide) {
        const { acceptTaxiRideByAdmin } = require('@fooddelivery/shared/services/taxiService');
        const adminUid = auth.currentUser?.uid || 'admin_operations';
        const adminName = auth.currentUser?.displayName || 'Admin Operations';
        await acceptTaxiRideByAdmin(id, { uid: adminUid, displayName: adminName });
        Toast.success('Taxi Ride Accepted! You can now assign a driver.');
      } else {
        const adminUid = auth.currentUser?.uid || 'admin_operations';
        await acceptOrderAndRequestPrep(id, adminUid);
        Toast.success('Order Accepted! Merchant preparation dispatched.');
      }
    } catch (e) {
      console.error(e);
      Toast.error(e?.message || 'Failed to accept order');
    }
  };

  const handleMarkReady = async (id) => {
    const target = orders.find(o => o.id === id);
    if (!target || target.status === 'cancelled' || target.status === 'rejected' || target.displayStatus === 'Cancelled/Rejected') {
      Toast.error('Cannot mark ready: Order has already been cancelled.');
      return;
    }
    try {
      await markFoodReady(id);
      Toast.success('Order marked Ready for Pickup! You can now assign a rider.');
    } catch (e) {
      console.error(e);
      Toast.error(e?.message || 'Failed to mark ready');
    }
  };

  const handleOpenGroceryFulfill = (order) => {
    setTargetGroceryOrder(order);
    const rawItems = Array.isArray(order.itemsList) ? order.itemsList : [];
    const itemsWithPrices = rawItems.map((item, idx) => ({
      id: item.id || String(idx + 1),
      name: item.name || 'Item',
      qty: item.qty || '1',
      note: item.note || '',
      price: item.price !== undefined && item.price !== null ? String(item.price) : '',
      availableQty: item.availableQty || item.qty || 'Full',
    }));
    setGroceryItemsState(itemsWithPrices.length > 0 ? itemsWithPrices : [{ id: '1', name: 'Custom Grocery Item', qty: '1', note: '', price: '', availableQty: '1' }]);
    setGroceryServiceFee(order.quote?.serviceFee !== undefined ? String(order.quote.serviceFee) : '20');
    setGroceryDeliveryFee(order.quote?.deliveryFee !== undefined ? String(order.quote.deliveryFee) : '30');
    setGroceryDiscount(order.quote?.discount !== undefined ? String(order.quote.discount) : '0');
    setGroceryAdminNotes(order.quote?.notes || '');
  };

  const confirmGroceryFulfillment = async () => {
    if (!targetGroceryOrder || isSubmittingGroceryFulfill) return;
    if (targetGroceryOrder.status === 'cancelled' || targetGroceryOrder.status === 'rejected' || targetGroceryOrder.displayStatus === 'Cancelled/Rejected') {
      Toast.error('Cannot quote/fulfill: Grocery request has already been cancelled.');
      setTargetGroceryOrder(null);
      return;
    }
    setIsSubmittingGroceryFulfill(true);

    try {
      const itemsTotal = groceryItemsState.reduce((sum, i) => sum + (parseFloat(i.price) || 0), 0);
      const servFee = parseFloat(groceryServiceFee) || 0;
      const delFee = parseFloat(groceryDeliveryFee) || 0;
      const disc = parseFloat(groceryDiscount) || 0;
      const total = Math.max(0, itemsTotal + servFee + delFee - disc);

      if (total <= 0) {
        Toast.error('Please enter valid purchase prices for requested items');
        setIsSubmittingGroceryFulfill(false);
        return;
      }

      const formattedItems = groceryItemsState.map(i => ({
        name: i.name,
        qty: i.qty,
        note: i.note,
        price: parseFloat(i.price) || 0,
        availableQty: i.availableQty,
      }));

      const quoteData = {
        itemPrice: itemsTotal,
        serviceFee: servFee,
        deliveryFee: delFee,
        discount: disc,
        total,
        items: formattedItems,
        notes: groceryAdminNotes.trim(),
      };

      const adminUid = auth.currentUser?.uid || 'admin_operations';
      const adminName = auth.currentUser?.displayName || 'Admin Operations';

      await confirmGroceryPriceAndFulfill(targetGroceryOrder.id, quoteData, adminUid, adminName);
      Toast.success(`Quote of ₹${total} sent to customer in realtime!`);
      setTargetGroceryOrder(null);
    } catch (e) {
      console.error(e);
      Toast.error('Failed to submit quote: ' + (e?.message || 'Error'));
    } finally {
      setIsSubmittingGroceryFulfill(false);
    }
  };

  const handleOpenAssignModal = async (orderId) => {
    const targetOrder = orders.find(o => o.id === orderId);
    if (!targetOrder || targetOrder.status === 'cancelled' || targetOrder.status === 'rejected' || targetOrder.displayStatus === 'Cancelled/Rejected') {
      Toast.error('Cannot assign driver/rider: Order has already been cancelled.');
      return;
    }
    setTargetRiderOrderId(orderId);
    try {
      const isRide = targetOrder?.serviceType === 'RIDE_BOOKING' || (!!targetOrder?.pickupAddress && !!targetOrder?.dropAddress);
      const reqVehicle = (targetOrder?.vehicleType || 'AUTO').toUpperCase();

      const riders = await getAvailableRiders(0, 0, isRide ? 'TAXI' : 'DELIVERY');
      if (riders && riders.length > 0) {
        let filtered = riders;
        if (isRide) {
          filtered = riders.filter(r => {
            const role = (r.driverType || r.role || '').toUpperCase();
            const isEligibleRole = role === 'TAXI' || role === 'BOTH';
            const vType = (r.vehicleType || 'AUTO').toUpperCase();
            const isMatchingVehicle = !targetOrder?.vehicleType || vType === reqVehicle;
            return isEligibleRole && isMatchingVehicle && r.active !== false;
          });
        } else {
          filtered = riders.filter(r => {
            const role = (r.driverType || r.role || '').toUpperCase();
            return (role === 'DELIVERY' || role === 'FOOD' || role === 'BOTH' || !role) && r.active !== false;
          });
        }
        const finalRiders = filtered.length > 0 ? filtered : riders;
        setAvailableRiders(finalRiders);

        const availableFirst = finalRiders.find(r => {
          const isBusy = isRide && orders.some(o =>
            (o.riderId === r.id || o.driverId === r.id) &&
            (o.serviceType === 'RIDE_BOOKING' || (!!o.pickupAddress && !!o.dropAddress)) &&
            !['delivered', 'ride_completed', 'cancelled', 'rejected'].includes(o.status)
          );
          return !isBusy && (r.status === 'online' || r.status === 'available' || r.active !== false);
        });

        setSelectedRider(availableFirst || finalRiders[0]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const confirmRiderAssignment = async () => {
    if (!targetRiderOrderId || !selectedRider) return;
    const targetOrder = orders.find(o => o.id === targetRiderOrderId);
    if (!targetOrder || targetOrder.status === 'cancelled' || targetOrder.status === 'rejected' || targetOrder.displayStatus === 'Cancelled/Rejected') {
      Toast.error('Cannot assign: Order has already been cancelled.');
      setTargetRiderOrderId(null);
      return;
    }
    try {
      const isRide = targetOrder?.serviceType === 'RIDE_BOOKING' || (!!targetOrder?.pickupAddress && !!targetOrder?.dropAddress);

      if (isRide) {
        const activeRideCount = orders.filter(o =>
          (o.riderId === selectedRider.id || o.driverId === selectedRider.id) &&
          (o.serviceType === 'RIDE_BOOKING' || (!!o.pickupAddress && !!o.dropAddress)) &&
          !['delivered', 'ride_completed', 'cancelled', 'rejected'].includes(o.status)
        ).length;

        if (activeRideCount >= 1) {
          Toast.error(`Driver ${selectedRider.name} is currently BUSY with another active passenger ride.`);
          return;
        }

        const adminUid = auth.currentUser?.uid || 'admin_operations';
        const adminName = auth.currentUser?.displayName || 'Admin Operations';

        await assignDriverToTaxiRide(targetRiderOrderId, selectedRider.id, selectedRider.name, {
          vehicleType: selectedRider.vehicleType || targetOrder?.vehicleType || 'AUTO',
          vehicleNumber: selectedRider.vehicleNumber || 'KA-29-M-5055',
          driverPhone: selectedRider.phone || selectedRider.mobile || '+91 98765 00000',
          adminId: adminUid,
          adminName: adminName,
        });
        Toast.success(`Driver ${selectedRider.name} assigned to Taxi Ride! Alert sent to driver.`);
      } else {
        await assignRiderToOrder(targetRiderOrderId, selectedRider.id, selectedRider.name);
        Toast.success(`Assigned to ${selectedRider.name}!`);
      }
      setTargetRiderOrderId(null);
    } catch (e) {
      console.error(e);
      Toast.error(e?.message || 'Assignment failed');
    }
  };

  const confirmCancellation = async () => {
    if (!targetCancelOrderId) return;
    const finalReason = customReasonText.trim() || selectedCancelReason;
    try {
      const targetOrder = orders.find(o => o.id === targetCancelOrderId);
      const isRide = targetOrder?.serviceType === 'RIDE_BOOKING' || (!!targetOrder?.pickupAddress && !!targetOrder?.dropAddress);
      const adminUid = auth.currentUser?.uid || 'admin_operations';
      const adminName = auth.currentUser?.displayName || 'Admin Operations';

      if (isRide) {
        try {
          const { cancelTaxiRideByAdmin } = require('@fooddelivery/shared/services/taxiService');
          await cancelTaxiRideByAdmin(targetCancelOrderId, finalReason, adminUid, adminName);
        } catch (e) {
          await rejectOrder(targetCancelOrderId, finalReason);
        }
      } else {
        await rejectOrder(targetCancelOrderId, finalReason);
      }
      Toast.success(`Request rejected: "${finalReason}"`);
      setTargetCancelOrderId(null);
      setCustomReasonText('');
    } catch (e) {
      console.error(e);
    }
  };

  const handleOpenAdjustFare = (order) => {
    if (!order || order.status === 'cancelled' || order.status === 'rejected' || order.displayStatus === 'Cancelled/Rejected') {
      Toast.error('Cannot adjust fare: Ride has already been cancelled.');
      return;
    }
    setTargetFareAdjustOrder(order);
    setFareAdjustmentAmount(order.adjustmentAmount ? String(order.adjustmentAmount) : '');
    setFareAdjustmentReason(order.adjustmentReason || '');
  };

  const confirmFareAdjustment = async () => {
    if (!targetFareAdjustOrder) return;
    const amountNum = parseFloat(fareAdjustmentAmount);
    if (isNaN(amountNum) || amountNum === 0) {
      Toast.error('Please enter a valid non-zero adjustment amount (+/- ₹)');
      return;
    }
    if (!fareAdjustmentReason.trim()) {
      Toast.error('Please provide a mandatory reason for the fare adjustment');
      return;
    }

    setIsAdjustingFare(true);
    try {
      const adminUid = auth.currentUser?.uid || 'admin_operations';
      const adminName = auth.currentUser?.displayName || 'Admin Operations';

      const res = await adjustTaxiRideFare({
        rideId: targetFareAdjustOrder.id,
        adjustmentAmount: amountNum,
        reason: fareAdjustmentReason.trim(),
        adminUser: { uid: adminUid, displayName: adminName },
      });

      Toast.success(`Ride fare adjusted by ₹${amountNum > 0 ? '+' : ''}${amountNum}! New Fare: ₹${res.newFare}`);
      setTargetFareAdjustOrder(null);
      setFareAdjustmentAmount('');
      setFareAdjustmentReason('');
    } catch (err) {
      console.error(err);
      Toast.error(err?.message || 'Failed to adjust fare');
    } finally {
      setIsAdjustingFare(false);
    }
  };

  const matchesServiceTab = (order, selectedTab) => {
    if (selectedTab === 'All Operations') return true;
    const resolved = resolveOrderServiceType(order);
    if (selectedTab === '🍔 Food') return resolved === SERVICE_TYPE.FOOD_ORDER;
    if (selectedTab === '🏪 Shops') return resolved === SERVICE_TYPE.SHOP_ORDER;
    if (selectedTab === '🛒 Grocery') return resolved === SERVICE_TYPE.GROCERY_REQUEST;
    if (selectedTab === '🥩 Chicken & Mutton' || selectedTab === '🥩 Meat & Eggs') return resolved === SERVICE_TYPE.MEAT_AND_EGGS;
    if (selectedTab === '🚕 Taxi Rides') return resolved === SERVICE_TYPE.RIDE_BOOKING;
    if (selectedTab === '📦 Pickup & Drop') return resolved === SERVICE_TYPE.PICKUP_DROP;
    return true;
  };

  const serviceOrders = orders.filter(o => matchesServiceTab(o, selectedServiceTab));

  const filteredOrders = serviceOrders.filter(o => {
    const matchesStatus = o.displayStatus === selectedStatusTab;
    const q = searchText.trim().toLowerCase();
    const matchesSearch = !q ||
      (o.displayId && o.displayId.toLowerCase().includes(q)) ||
      (o.customerName && o.customerName.toLowerCase().includes(q)) ||
      (o.restaurantName && o.restaurantName.toLowerCase().includes(q)) ||
      (o.merchantName && o.merchantName.toLowerCase().includes(q)) ||
      (o.customerPhone && o.customerPhone.toLowerCase().includes(q));
    return matchesStatus && matchesSearch;
  });

  const pendingReviewCount = orders.filter(o => o.displayStatus === 'New Review').length;

  return (
    <View style={styles.container}>
      {/* 1. PAGE HEADER */}
      <SafeAreaView edges={['top']} style={styles.safeHeader}>
        <View style={styles.header}>
          <View style={styles.headerTitleGroup}>
            <View style={styles.brandRow}>
              <Text style={styles.brandingText}>NAMMAMAYUR</Text>
              <View style={styles.headerCountBadge}>
                <Text style={styles.headerCountText}>{orders.length} ACTIVE</Text>
              </View>
              {pendingReviewCount > 0 && (
                <View style={[styles.headerCountBadge, { backgroundColor: 'rgba(239,68,68,0.15)', borderColor: 'rgba(239,68,68,0.3)' }]}>
                  <Text style={[styles.headerCountText, { color: '#EF4444' }]}>{pendingReviewCount} PENDING</Text>
                </View>
              )}
            </View>
            <Text style={styles.headerTitle}>Operations Control</Text>
            <Text style={styles.headerSubtitle}>Live Multi-Service Orders & Realtime Dispatch Grid</Text>
          </View>

          <View style={styles.liveIndicator}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>Realtime Sync</Text>
          </View>
        </View>

        {/* 2. Service Selector Bar */}
        <FlatList
          horizontal
          data={SERVICE_TABS}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item}
          contentContainerStyle={{ paddingHorizontal: Spacing.base, gap: 6 }}
          style={styles.serviceTabsList}
          renderItem={({ item }) => {
            const isActive = selectedServiceTab === item;
            return (
              <TouchableOpacity
                onPress={() => setSelectedServiceTab(item)}
                style={[styles.serviceTab, isActive && styles.serviceTabActive]}
                activeOpacity={0.8}
              >
                <Text style={[styles.serviceTabText, isActive && styles.serviceTabTextActive]}>{item}</Text>
              </TouchableOpacity>
            );
          }}
        />

        {/* 3. Search Bar */}
        <View style={styles.searchContainer}>
          <Ionicons name="search" size={14} color="rgba(255,255,255,0.4)" style={{ marginRight: 6 }} />
          <TextInput
            placeholder="Search Order ID, Customer, Merchant..."
            placeholderTextColor="rgba(255,255,255,0.4)"
            style={styles.searchInput}
            value={searchText}
            onChangeText={setSearchText}
          />
          {!!searchText && (
            <TouchableOpacity onPress={() => setSearchText('')}>
              <Ionicons name="close-circle" size={14} color="rgba(255,255,255,0.4)" />
            </TouchableOpacity>
          )}
        </View>

        {/* 4. Status Filter Tabs */}
        <FlatList
          horizontal
          data={STATUS_TABS}
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item}
          contentContainerStyle={{ paddingHorizontal: Spacing.base, gap: 6 }}
          style={styles.tabsList}
          renderItem={({ item }) => {
            const isActive = selectedStatusTab === item;
            const count = serviceOrders.filter(o => o.displayStatus === item).length;
            return (
              <TouchableOpacity
                onPress={() => setSelectedStatusTab(item)}
                style={[styles.tabItem, isActive && styles.tabItemActive]}
                activeOpacity={0.8}
              >
                <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                  {item} <Text style={[styles.tabBadgeCount, isActive && styles.tabBadgeCountActive]}>({count})</Text>
                </Text>
              </TouchableOpacity>
            );
          }}
        />
      </SafeAreaView>

      {/* Orders List */}
      <FlatList
        data={filteredOrders}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={({ item }) => (
          <OrderCard
            order={item}
            onOpenAssignRider={handleOpenAssignModal}
            onAccept={handleAccept}
            onMarkReady={handleMarkReady}
            onReject={(id) => { setTargetCancelOrderId(id); setSelectedCancelReason(PRESET_CANCEL_REASONS[0]); }}
            onOpenGroceryFulfill={(o) => { handleOpenGroceryFulfill(o); }}
            onPromptVerifyPayment={handlePromptVerifyPayment}
            onRejectPayment={handleRejectPayment}
            onPreviewScreenshot={(o) => setPreviewScreenshotOrder(o)}
            onOpenAdjustFare={handleOpenAdjustFare}
          />
        )}
        ListEmptyComponent={
          <View style={styles.emptyState}>
            <View style={styles.emptyIconWrap}>
              <Ionicons name="file-tray-outline" size={28} color="rgba(255,255,255,0.3)" />
            </View>
            <Text style={styles.emptyTitle}>No Orders in "{selectedStatusTab}"</Text>
            <Text style={styles.emptySub}>
              {selectedServiceTab === 'All Operations'
                ? `Currently no requests matching status "${selectedStatusTab}".`
                : `No ${selectedServiceTab} requests in status "${selectedStatusTab}".`}
            </Text>
          </View>
        }
      />

      {/* 1. Payment Screenshot Full Preview Modal */}
      {!!previewScreenshotOrder && (
        <View style={styles.webModalOverlay}>
          <View style={[styles.modalCard, { maxWidth: 480 }]}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalTitle}>📷 Payment Confirmation Proof</Text>
                <Text style={styles.modalSub}>
                  {previewScreenshotOrder.displayId} • Total: ₹{previewScreenshotOrder.totalAmount || previewScreenshotOrder.amount || 0}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setPreviewScreenshotOrder(null)} id="close-screenshot-modal-btn">
                <Ionicons name="close-circle" size={22} color="rgba(255,255,255,0.6)" />
              </TouchableOpacity>
            </View>
            <Image
              source={{ uri: previewScreenshotOrder.paymentProofUrl }}
              style={styles.modalScreenshotImg}
              resizeMode="contain"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setPreviewScreenshotOrder(null)} style={styles.cancelModalBtn}>
                <Text style={styles.cancelModalText}>Close Preview</Text>
              </TouchableOpacity>
              {previewScreenshotOrder.paymentStatus === 'pending_verification' && (
                <TouchableOpacity
                  onPress={() => {
                    const orderToVerify = previewScreenshotOrder;
                    setPreviewScreenshotOrder(null);
                    setTargetPaymentVerifyOrder(orderToVerify);
                  }}
                  style={styles.proofVerifyBtn}
                >
                  <LinearGradient colors={[Colors.success, '#1B5E20']} style={styles.proofVerifyGradient}>
                    <Ionicons name="checkmark-circle" size={13} color="#fff" />
                    <Text style={styles.proofVerifyText}>Verify Payment</Text>
                  </LinearGradient>
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      )}

      {/* 2. Verify Payment Confirmation Modal */}
      {!!targetPaymentVerifyOrder && (
        <View style={styles.webModalOverlay}>
          <View style={styles.modalCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <Ionicons name="shield-checkmark" size={20} color={Colors.success} />
              <Text style={styles.modalTitle}>Verify Manual UPI Payment?</Text>
            </View>
            <Text style={styles.modalSub}>
              Order {targetPaymentVerifyOrder.displayId || targetPaymentVerifyOrder.orderId || targetPaymentVerifyOrder.id}
            </Text>

            <View style={styles.verifyAmountCard}>
              <Text style={styles.verifyAmountLabel}>Payment Amount</Text>
              <Text style={styles.verifyAmountValue}>
                ₹{targetPaymentVerifyOrder.totalAmount || targetPaymentVerifyOrder.amount || targetPaymentVerifyOrder.confirmedPrice || 0}
              </Text>
              <Text style={styles.verifyAmountSub}>
                Customer: {targetPaymentVerifyOrder.customerName || 'Customer'}
              </Text>
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setTargetPaymentVerifyOrder(null)}
                style={styles.cancelModalBtn}
                id="cancel-verify-payment-btn"
              >
                <Text style={styles.cancelModalText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={confirmPaymentVerification}
                style={styles.confirmVerifyBtn}
                id="confirm-verify-payment-btn"
              >
                <LinearGradient colors={[Colors.success, '#1B5E20']} style={styles.confirmGradient}>
                  <Text style={styles.confirmModalText}>Confirm Verification</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* 3. Payment Rejection Reason Modal */}
      {!!targetPaymentRejectOrder && (
        <View style={styles.webModalOverlay}>
          <View style={styles.modalCard}>
            <Text style={[styles.modalTitle, { color: Colors.error }]}>✗ Reject Payment Proof</Text>
            <Text style={styles.modalSub}>
              Order {targetPaymentRejectOrder.displayId} (₹{targetPaymentRejectOrder.totalAmount || targetPaymentRejectOrder.amount})
            </Text>
            <Text style={styles.inputLabel}>Reason for Customer & Rider</Text>
            <TextInput
              style={styles.customReasonInput}
              placeholder="e.g. Transaction not found or amount does not match"
              placeholderTextColor="rgba(255,255,255,0.4)"
              value={paymentRejectReason}
              onChangeText={setPaymentRejectReason}
              id="admin-payment-reject-reason-input"
            />
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setTargetPaymentRejectOrder(null)} style={styles.cancelModalBtn} id="cancel-reject-payment-btn">
                <Text style={styles.cancelModalText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmPaymentRejection} style={styles.cancelConfirmBtn} id="confirm-reject-payment-btn">
                <Text style={styles.cancelConfirmText}>Reject Payment</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* 4. Grocery Fulfillment Price Confirmation Modal */}
      {!!targetGroceryOrder && (
        <View style={styles.webModalOverlay}>
          <View style={[styles.modalCard, { maxWidth: 500, maxHeight: '90%' }]}>
            <View style={styles.modalHeaderRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.modalTitle}>🧺 Calculate & Fulfill Grocery Request</Text>
                <Text style={styles.modalSub}>
                  {targetGroceryOrder.displayId || targetGroceryOrder.id} • {targetGroceryOrder.customerName || 'Customer'}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setTargetGroceryOrder(null)} id="admin-close-grocery-fulfill-btn">
                <Ionicons name="close-circle" size={22} color="rgba(255,255,255,0.6)" />
              </TouchableOpacity>
            </View>

            <View style={styles.groceryAddressBanner}>
              <Ionicons name="location" size={12} color={Colors.primary} />
              <Text style={styles.groceryAddressText} numberOfLines={2}>
                {targetGroceryOrder.deliveryAddress || 'Customer Address, Banhatti'}
              </Text>
            </View>

            <Text style={[styles.inputLabel, { marginTop: 4, marginBottom: 4 }]}>
              Requested Items & Actual Purchase Prices:
            </Text>

            <ScrollView style={{ maxHeight: 180, marginBottom: 8 }} showsVerticalScrollIndicator={false}>
              {groceryItemsState.map((item, idx) => (
                <View key={item.id || idx} style={styles.groceryItemRow}>
                  <View style={{ flex: 1.8 }}>
                    <Text style={styles.groceryItemName}>
                      {idx + 1}. {item.name}
                    </Text>
                    <Text style={styles.groceryItemSub}>
                      Req: <Text style={{ fontFamily: FontFamily.bold, color: '#fff' }}>{item.qty}</Text>
                      {item.note ? ` • ${item.note}` : ''}
                    </Text>
                  </View>

                  <View style={{ flex: 1.2, flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={{ color: 'rgba(255,255,255,0.6)', fontSize: 11, fontFamily: FontFamily.bold }}>₹</Text>
                    <TextInput
                      style={styles.groceryPriceInput}
                      placeholder="Price"
                      placeholderTextColor="rgba(255,255,255,0.3)"
                      keyboardType="numeric"
                      value={item.price}
                      onChangeText={(val) => {
                        const updated = [...groceryItemsState];
                        updated[idx].price = val;
                        setGroceryItemsState(updated);
                      }}
                      id={`grocery-item-price-input-${idx}`}
                    />
                  </View>
                </View>
              ))}
            </ScrollView>

            {/* Price Breakdown Calculation Card */}
            {(() => {
              const itemsTotal = groceryItemsState.reduce((sum, i) => sum + (parseFloat(i.price) || 0), 0);
              const servFee = parseFloat(groceryServiceFee) || 0;
              const delFee = parseFloat(groceryDeliveryFee) || 0;
              const disc = parseFloat(groceryDiscount) || 0;
              const grandTotal = Math.max(0, itemsTotal + servFee + delFee - disc);

              return (
                <View style={styles.groceryCalcCard}>
                  <View style={styles.calcRow}>
                    <Text style={styles.calcLabel}>Items Total</Text>
                    <Text style={styles.calcValue}>₹{itemsTotal}</Text>
                  </View>

                  <View style={styles.calcFeeRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 }}>
                      <Text style={styles.calcLabelSmall}>Service Fee:</Text>
                      <TextInput
                        style={styles.calcMiniInput}
                        keyboardType="numeric"
                        value={groceryServiceFee}
                        onChangeText={setGroceryServiceFee}
                        id="admin-grocery-service-fee-input"
                      />
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flex: 1 }}>
                      <Text style={styles.calcLabelSmall}>Delivery Fee:</Text>
                      <TextInput
                        style={styles.calcMiniInput}
                        keyboardType="numeric"
                        value={groceryDeliveryFee}
                        onChangeText={setGroceryDeliveryFee}
                        id="admin-grocery-delivery-fee-input"
                      />
                    </View>
                  </View>

                  <View style={[styles.calcRow, { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', paddingTop: 4, marginTop: 2 }]}>
                    <Text style={styles.calcGrandLabel}>Grand Total (Customer Quote):</Text>
                    <Text style={styles.calcGrandValue}>₹{grandTotal}</Text>
                  </View>
                </View>
              );
            })()}

            <TextInput
              style={[styles.customReasonInput, { marginTop: 4, marginBottom: 8, height: 36 }]}
              placeholder="Optional Note to Customer (e.g. Packed from Supermarket)"
              placeholderTextColor="rgba(255,255,255,0.4)"
              value={groceryAdminNotes}
              onChangeText={setGroceryAdminNotes}
              id="admin-grocery-notes-input"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setTargetGroceryOrder(null)} style={styles.cancelModalBtn} id="admin-cancel-fulfill-btn">
                <Text style={styles.cancelModalText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={confirmGroceryFulfillment}
                disabled={isSubmittingGroceryFulfill}
                style={[styles.confirmVerifyBtn, isSubmittingGroceryFulfill && { opacity: 0.7 }]}
                id="admin-confirm-fulfill-btn"
              >
                <LinearGradient colors={['#FF9800', '#E65100']} style={styles.proofVerifyGradient}>
                  <Ionicons name="send" size={13} color="#fff" />
                  <Text style={styles.proofVerifyText}>
                    {isSubmittingGroceryFulfill ? 'Sending...' : 'Confirm & Send Quote ➔'}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* 5. Select & Assign Rider / Driver Modal */}
      {!!targetRiderOrderId && (() => {
        const targetOrder = orders.find(o => o.id === targetRiderOrderId);
        const meta = getServiceAwareMeta(targetOrder);
        const isRide = meta.isRide;
        const reqVehicle = (targetOrder?.vehicleType || 'AUTO').toUpperCase();
        const compatibleDrivers = resolveCompatibleDrivers(targetOrder, availableRiders, orders);

        const pickupLoc = isRide
          ? safeAddressString(targetOrder?.pickupAddress, 'Passenger Pickup Location')
          : (targetOrder?.restaurantName || targetOrder?.storeName || safeAddressString(targetOrder?.pickupAddress, 'Merchant Store'));
        const dropLoc = isRide
          ? safeAddressString(targetOrder?.dropAddress, 'Destination Drop Location')
          : safeAddressString(targetOrder?.deliveryAddress || targetOrder?.dropAddress, 'Customer Address');
        const amountDisplay = targetOrder?.totalAmount || targetOrder?.confirmedPrice || targetOrder?.estimatedFare || 0;
        const paymentDisplay = targetOrder?.paymentMethod || 'Cash on Drop';

        return (
          <View style={styles.webModalOverlay}>
            <View style={[styles.modalCard, { maxWidth: 500 }]}>
              <Text style={[styles.modalTitle, { color: isRide ? '#60A5FA' : Colors.primary }]}>
                {meta.adminModalTitle}
              </Text>

              {/* Order / Ride Summary Card */}
              <View style={styles.orderSummaryModalCard}>
                <View style={styles.summaryTopRow}>
                  <Text style={styles.summaryOrderId}>{targetOrder?.id || targetOrder?.orderId}</Text>
                  <View style={[styles.summaryServiceBadge, { backgroundColor: meta.accentColor + '20' }]}>
                    <Text style={{ fontSize: 11 }}>{meta.icon}</Text>
                    <Text style={[styles.summaryServiceText, { color: meta.accentColor }]}>{meta.serviceName}</Text>
                  </View>
                </View>

                <View style={styles.summaryInfoRow}>
                  <Ionicons name="person-outline" size={12} color="rgba(255,255,255,0.7)" />
                  <Text style={styles.summaryInfoText}>
                    <Text style={{ fontWeight: 'bold' }}>Customer: </Text>
                    {targetOrder?.customerName || 'Customer'} {targetOrder?.customerPhone ? `(${targetOrder?.customerPhone})` : ''}
                  </Text>
                </View>

                <View style={styles.summaryInfoRow}>
                  <Ionicons name="location-outline" size={12} color={isRide ? '#60A5FA' : Colors.primary} />
                  <Text style={styles.summaryInfoText} numberOfLines={1}>
                    <Text style={{ fontWeight: 'bold' }}>{meta.pickupLabel}: </Text>
                    {pickupLoc}
                  </Text>
                </View>

                <View style={styles.summaryInfoRow}>
                  <Ionicons name="flag-outline" size={12} color={Colors.success} />
                  <Text style={styles.summaryInfoText} numberOfLines={1}>
                    <Text style={{ fontWeight: 'bold' }}>{meta.dropLabel}: </Text>
                    {dropLoc}
                  </Text>
                </View>

                <View style={styles.summaryMetaRow}>
                  {isRide ? (
                    <View style={styles.summaryPill}>
                      <Text style={styles.summaryPillText}>Vehicle: {reqVehicle === 'CAR' ? '🚗 CAR' : reqVehicle === 'BIKE' ? '🛵 BIKE' : '🛺 AUTO'}</Text>
                    </View>
                  ) : null}
                  <View style={styles.summaryPill}>
                    <Text style={[styles.summaryPillText, { color: Colors.success, fontWeight: 'bold' }]}>₹{amountDisplay}</Text>
                  </View>
                  <View style={styles.summaryPill}>
                    <Text style={styles.summaryPillText}>{paymentDisplay}</Text>
                  </View>
                </View>
              </View>

              <Text style={styles.modalSub}>
                {isRide
                  ? `Select compatible ${reqVehicle} driver (1 active ride policy):`
                  : 'Select compatible staff delivery partner:'}
              </Text>

              {compatibleDrivers.length === 0 ? (
                <Text style={styles.emptyText}>
                  {isRide
                    ? `No available ${reqVehicle} taxi drivers found online.`
                    : 'No staff riders found in Firebase.'}
                </Text>
              ) : (
                <ScrollView style={{ maxHeight: 220 }} showsVerticalScrollIndicator={false}>
                  <View style={styles.riderList}>
                    {compatibleDrivers.map((rider) => {
                      const isSelected = selectedRider?.id === rider.id;
                      const isOnline = rider.status === 'online' || rider.status === 'available' || rider.active !== false;

                      return (
                        <TouchableOpacity
                          key={rider.id}
                          disabled={!rider.isCompatible}
                          onPress={() => setSelectedRider(rider)}
                          style={[
                            styles.riderOption,
                            isSelected && styles.riderOptionActive,
                            !rider.isCompatible && { opacity: 0.45, borderColor: '#EF4444' }
                          ]}
                          id={`admin-select-rider-${rider.id}`}
                          activeOpacity={0.8}
                        >
                          <View style={styles.riderOptionLeft}>
                            <Text style={{ fontSize: 20 }}>
                              {rider.vehicleType === 'CAR' ? '🚗' : rider.vehicleType === 'BIKE' ? '🛵' : '🛺'}
                            </Text>
                            <View style={{ flex: 1 }}>
                              <Text style={styles.riderOptionName}>
                                {rider.name} • {rider.phone}
                              </Text>

                              <Text style={[
                                styles.riderOptionSub,
                                !rider.isCompatible && { color: '#EF4444', fontFamily: FontFamily.bold }
                              ]}>
                                {rider.isCompatible
                                  ? (isOnline ? '🟢 Online' : '🔴 Offline') + ` • Active: ${rider.activeDeliveries + rider.activeTaxiRides} • Completed: ${rider.totalCompleted}`
                                  : `🔴 ${rider.incompatibleReason || 'Incompatible'}`}
                              </Text>

                              <Text style={[
                                styles.riderOptionVehicle,
                                !rider.isVehicleRegistered && { color: '#F59E0B', fontFamily: FontFamily.bold }
                              ]}>
                                {rider.vehicleDisplayText} • ⭐ {rider.rating.toFixed(1)} {rider.driverType ? `[${rider.driverType}]` : ''}
                              </Text>
                            </View>
                          </View>
                          <Ionicons
                            name={isSelected ? "checkmark-circle" : !rider.isCompatible ? "close-circle" : "ellipse-outline"}
                            size={20}
                            color={isSelected ? Colors.success : !rider.isCompatible ? "#EF4444" : "rgba(255,255,255,0.3)"}
                          />
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </ScrollView>
              )}

              <View style={styles.modalActions}>
                <TouchableOpacity onPress={() => setTargetRiderOrderId(null)} style={styles.cancelModalBtn} id="admin-cancel-assign-rider-btn">
                  <Text style={styles.cancelModalText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={confirmRiderAssignment}
                  disabled={!selectedRider || !compatibleDrivers.find(d => d.id === selectedRider?.id)?.isCompatible}
                  style={[
                    styles.confirmModalBtn,
                    (!selectedRider || !compatibleDrivers.find(d => d.id === selectedRider?.id)?.isCompatible) && { opacity: 0.5 }
                  ]}
                  id="admin-confirm-assign-rider-btn"
                >
                  <LinearGradient colors={isRide ? ['#2563EB', '#1D4ED8'] : [Colors.primary, Colors.primaryDark]} style={styles.confirmGradient}>
                    <Text style={styles.confirmModalText}>
                      Assign {selectedRider?.name || (isRide ? 'Driver' : 'Rider')}
                    </Text>
                  </LinearGradient>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        );
      })()}

      {/* 6. Order Cancellation Modal */}
      {!!targetCancelOrderId && (
        <View style={styles.webModalOverlay}>
          <View style={styles.modalCard}>
            <Text style={[styles.modalTitle, { color: Colors.error }]}>🚫 Reject Request</Text>
            <Text style={styles.modalSub}>Select or type reason for rejection:</Text>
            <View style={styles.riderList}>
              {PRESET_CANCEL_REASONS.map((reason) => {
                const isSelected = selectedCancelReason === reason && !customReasonText;
                return (
                  <TouchableOpacity
                    key={reason}
                    onPress={() => { setSelectedCancelReason(reason); setCustomReasonText(''); }}
                    style={[styles.riderOption, isSelected && styles.cancelOptionActive]}
                    activeOpacity={0.8}
                  >
                    <Text style={styles.riderOptionName}>{reason}</Text>
                    <Ionicons
                      name={isSelected ? "checkmark-circle" : "ellipse-outline"}
                      size={18}
                      color={isSelected ? Colors.error : "rgba(255,255,255,0.3)"}
                    />
                  </TouchableOpacity>
                );
              })}
              <TextInput
                style={styles.customReasonInput}
                placeholder="Or type custom reason..."
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={customReasonText}
                onChangeText={setCustomReasonText}
              />
            </View>
            <View style={styles.modalActions}>
              <TouchableOpacity onPress={() => setTargetCancelOrderId(null)} style={styles.cancelModalBtn}>
                <Text style={styles.cancelModalText}>Back</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={confirmCancellation} style={styles.cancelConfirmBtn}>
                <Text style={styles.cancelConfirmText}>Confirm Rejection</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}

      {/* 7. Admin Taxi Fare Adjustment Modal */}
      {!!targetFareAdjustOrder && (
        <View style={styles.webModalOverlay}>
          <View style={[styles.modalCard, { maxWidth: 500 }]}>
            <View style={styles.modalHeaderRow}>
              <View>
                <Text style={styles.modalTitle}>🚕 Ride Fare Review & Adjustment</Text>
                <Text style={styles.modalSub}>
                  {targetFareAdjustOrder.displayId} • {targetFareAdjustOrder.customerName || 'Customer'}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setTargetFareAdjustOrder(null)} id="close-fare-adjust-modal-btn">
                <Ionicons name="close-circle" size={22} color="rgba(255,255,255,0.6)" />
              </TouchableOpacity>
            </View>

            {/* Authoritative Fare Breakdown Display */}
            {(() => {
              const fareResult = calculateAuthoritativeTaxiFare({
                ride: targetFareAdjustOrder,
                actualDistanceKm: targetFareAdjustOrder.actualDistanceKm,
                actualDurationMinutes: targetFareAdjustOrder.actualDurationMinutes,
              });
              const b = fareResult.breakdown;
              const inputAdj = parseFloat(fareAdjustmentAmount) || 0;
              const simulatedFinal = Math.max(0, fareResult.calculatedFare + inputAdj);

              return (
                <View style={styles.fareReviewContainer}>
                  <View style={styles.fareReviewRow}>
                    <Text style={styles.fareReviewLabel}>Base Fare ({b.baseDistanceKm} km)</Text>
                    <Text style={styles.fareReviewVal}>₹{b.baseFare}</Text>
                  </View>
                  <View style={styles.fareReviewRow}>
                    <Text style={styles.fareReviewLabel}>Distance Cost ({b.actualDistanceKm} km)</Text>
                    <Text style={styles.fareReviewVal}>₹{b.distanceCost}</Text>
                  </View>
                  <View style={styles.fareReviewRow}>
                    <Text style={styles.fareReviewLabel}>Trip Duration ({b.actualDurationMinutes} mins)</Text>
                    <Text style={styles.fareReviewVal}>₹{b.timeCost}</Text>
                  </View>
                  <View style={styles.fareReviewRow}>
                    <Text style={styles.fareReviewLabel}>Free Waiting ({b.freeWaitingMinutes} mins)</Text>
                    <Text style={[styles.fareReviewVal, { color: Colors.success }]}>₹0 (Free)</Text>
                  </View>
                  <View style={styles.fareReviewRow}>
                    <Text style={styles.fareReviewLabel}>Paid Waiting ({b.billableWaitingMinutes} mins @ ₹{b.waitingRatePerMinute}/min)</Text>
                    <Text style={[styles.fareReviewVal, { color: '#F59E0B' }]}>₹{b.waitingCost}</Text>
                  </View>
                  {b.discount > 0 && (
                    <View style={styles.fareReviewRow}>
                      <Text style={styles.fareReviewLabel}>Discount Applied</Text>
                      <Text style={[styles.fareReviewVal, { color: Colors.success }]}>-₹{b.discount}</Text>
                    </View>
                  )}
                  <View style={[styles.fareReviewRow, styles.fareReviewTotalRow]}>
                    <Text style={styles.fareReviewTotalLabel}>Calculated Fare</Text>
                    <Text style={styles.fareReviewTotalVal}>₹{fareResult.calculatedFare}</Text>
                  </View>
                  <View style={[styles.fareReviewRow, { marginTop: 4 }]}>
                    <Text style={[styles.fareReviewLabel, { color: '#60A5FA', fontFamily: FontFamily.bold }]}>
                      Simulated Final Total:
                    </Text>
                    <Text style={[styles.fareReviewVal, { color: '#60A5FA', fontFamily: FontFamily.bold, fontSize: 15 }]}>
                      ₹{simulatedFinal}
                    </Text>
                  </View>
                </View>
              );
            })()}

            <Text style={[styles.inputLabel, { marginTop: 8 }]}>
              Adjustment Amount (in ₹, e.g. -20 for discount or +15 for toll) *
            </Text>
            <TextInput
              style={styles.customReasonInput}
              keyboardType="numeric"
              placeholder="+/- ₹ Amount"
              placeholderTextColor="rgba(255,255,255,0.4)"
              value={fareAdjustmentAmount}
              onChangeText={setFareAdjustmentAmount}
              id="admin-fare-adjustment-amount-input"
            />

            <Text style={[styles.inputLabel, { marginTop: 4 }]}>
              Reason for Adjustment (Mandatory Audit Trail) *
            </Text>
            <TextInput
              style={[styles.customReasonInput, { height: 36 }]}
              placeholder="e.g. Route toll reimbursement / Waiting dispute"
              placeholderTextColor="rgba(255,255,255,0.4)"
              value={fareAdjustmentReason}
              onChangeText={setFareAdjustmentReason}
              id="admin-fare-adjustment-reason-input"
            />

            <View style={styles.modalActions}>
              <TouchableOpacity
                onPress={() => setTargetFareAdjustOrder(null)}
                style={styles.cancelModalBtn}
                id="cancel-fare-adjust-btn"
              >
                <Text style={styles.cancelModalText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={confirmFareAdjustment}
                disabled={isAdjustingFare}
                style={[styles.confirmCancelBtn, { backgroundColor: '#2563EB' }]}
                id="confirm-fare-adjust-btn"
              >
                <Text style={styles.confirmCancelText}>
                  {isAdjustingFare ? 'Applying...' : 'Apply Adjustment'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B0B18' },
  safeHeader: { backgroundColor: '#101124', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.base,
    paddingTop: 10,
    paddingBottom: 8,
  },
  headerTitleGroup: { flex: 1 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  brandingText: {
    color: 'rgba(255,255,255,0.5)',
    fontFamily: FontFamily.bold,
    fontSize: 9.5,
    letterSpacing: 1.1,
  },
  headerCountBadge: {
    backgroundColor: 'rgba(16,185,129,0.12)',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.25)',
  },
  headerCountText: {
    color: '#10B981',
    fontFamily: FontFamily.bold,
    fontSize: 8.5,
  },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: 16, color: '#fff', letterSpacing: -0.2 },
  headerSubtitle: { fontFamily: FontFamily.regular, fontSize: 10, color: 'rgba(255,255,255,0.4)', marginTop: 1 },

  liveIndicator: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(16,185,129,0.1)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
    borderColor: 'rgba(16,185,129,0.25)',
  },
  liveDot: { width: 5, height: 5, borderRadius: 2.5, backgroundColor: '#10B981' },
  liveText: { color: '#10B981', fontFamily: FontFamily.bold, fontSize: 10 },

  serviceTabsList: { maxHeight: 34, marginVertical: 4 },
  serviceTab: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.sm,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  serviceTabActive: {
    backgroundColor: 'rgba(255,107,53,0.18)',
    borderColor: Colors.primary,
  },
  serviceTabText: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.medium, fontSize: 11 },
  serviceTabTextActive: { color: '#fff', fontFamily: FontFamily.bold },

  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16172E',
    marginHorizontal: Spacing.base,
    marginVertical: 4,
    borderRadius: BorderRadius.sm,
    paddingHorizontal: 10,
    height: 34,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  searchInput: { flex: 1, color: '#fff', fontFamily: FontFamily.regular, fontSize: 11 },

  serviceTabsList: { maxHeight: 36, marginBottom: 4, flexGrow: 0 },
  tabsList: { maxHeight: 36, marginBottom: 6, marginTop: 2, flexGrow: 0 },
  tabItem: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: BorderRadius.sm,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  tabItemActive: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderColor: 'rgba(255,255,255,0.2)',
  },
  tabText: { fontFamily: FontFamily.medium, fontSize: 10.5, color: 'rgba(255,255,255,0.65)' },
  tabTextActive: { color: '#fff', fontFamily: FontFamily.bold },
  tabBadgeCount: { color: 'rgba(255,255,255,0.4)', fontSize: 9.5 },
  tabBadgeCountActive: { color: Colors.primary, fontWeight: 'bold' },

  listContent: { padding: Spacing.base, gap: 10, paddingBottom: 100 },

  /* Order Card */
  orderCard: {
    backgroundColor: '#121324',
    borderRadius: BorderRadius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.07)',
    borderTopWidth: 2,
    width: '100%',
    overflow: 'hidden',
  },
  orderHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
    flexWrap: 'wrap',
    gap: 4,
  },
  serviceTag: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 3 },
  serviceTagText: { fontFamily: FontFamily.bold, fontSize: 9 },
  orderId: { fontFamily: FontFamily.bold, fontSize: 12, color: '#fff' },

  timeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255,255,255,0.04)',
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 3,
  },
  timeBadgeText: { color: 'rgba(255,255,255,0.45)', fontFamily: FontFamily.medium, fontSize: 9.5 },

  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 3,
    borderWidth: 1,
  },
  statusDot: { width: 5, height: 5, borderRadius: 2.5 },
  statusText: { fontFamily: FontFamily.bold, fontSize: 9.5 },

  orderBody: {
    gap: 5,
    paddingVertical: 6,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(255,255,255,0.05)',
  },
  orderRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  orderInfo: { fontFamily: FontFamily.regular, fontSize: 11, color: 'rgba(255,255,255,0.7)', flex: 1, flexShrink: 1 },
  boldText: { color: '#fff', fontFamily: FontFamily.semiBold },

  paymentMethodRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
    marginVertical: 1,
  },
  paymentMethodBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 3,
  },
  paymentMethodText: { fontFamily: FontFamily.bold, fontSize: 9.5 },

  paymentStatusPill: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 3 },
  paymentPillVerified: { backgroundColor: 'rgba(16,185,129,0.15)' },
  paymentPillPending: { backgroundColor: 'rgba(245,158,11,0.15)' },
  paymentPillRejected: { backgroundColor: 'rgba(239,68,68,0.15)' },
  paymentStatusText: { fontFamily: FontFamily.bold, fontSize: 9.5 },

  proofCardContainer: {
    backgroundColor: 'rgba(96, 165, 250, 0.06)',
    borderRadius: BorderRadius.sm,
    padding: 8,
    marginVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.2)',
    gap: 6,
  },
  proofHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  proofLabel: { fontFamily: FontFamily.bold, fontSize: 10.5, color: '#93C5FD', flex: 1, marginLeft: 4 },
  proofAmountBadge: { fontFamily: FontFamily.bold, fontSize: 11, color: Colors.success },
  proofThumbWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.25)',
    padding: 6,
    borderRadius: 4,
  },
  proofThumbButton: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 },
  proofThumbImg: { width: 32, height: 32, borderRadius: 3, backgroundColor: '#000' },
  proofTitle: { fontFamily: FontFamily.bold, fontSize: 10.5, color: '#fff' },
  proofSub: { fontFamily: FontFamily.regular, fontSize: 9, color: 'rgba(255,255,255,0.45)' },
  viewScreenshotBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 3,
  },
  viewScreenshotText: { fontFamily: FontFamily.bold, fontSize: 9.5, color: '#fff' },
  noProofText: { fontFamily: FontFamily.regular, fontSize: 9.5, color: 'rgba(255,255,255,0.4)', fontStyle: 'italic' },
  proofActionsRow: { flexDirection: 'row', gap: 6, marginTop: 2, flexWrap: 'wrap' },
  proofRejectBtn: {
    flex: 1,
    minWidth: 100,
    paddingVertical: 6,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    borderColor: Colors.error,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 3,
  },
  proofRejectText: { color: Colors.error, fontFamily: FontFamily.bold, fontSize: 10 },
  proofVerifyBtn: { flex: 1, minWidth: 110, borderRadius: BorderRadius.xs, overflow: 'hidden' },
  proofVerifyGradient: { paddingVertical: 6, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 3 },
  proofVerifyText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10 },
  addressBox: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderRadius: BorderRadius.xs,
    padding: 7,
    marginVertical: 2,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  addressLabel: {
    fontFamily: FontFamily.bold,
    fontSize: 9,
    color: 'rgba(255,255,255,0.5)',
    letterSpacing: 0.5,
    marginBottom: 2,
  },
  addressText: {
    fontFamily: FontFamily.regular,
    fontSize: 10.5,
    color: 'rgba(255,255,255,0.85)',
    lineHeight: 14,
    flexShrink: 1,
  },
  gpsCoordsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  gpsCoordsText: {
    fontFamily: FontFamily.medium,
    fontSize: 9.5,
    color: '#38BDF8',
  },
  quoteSentBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
    borderRadius: BorderRadius.xs,
    padding: 7,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
    marginVertical: 2,
  },
  quoteSentBannerTitle: {
    fontFamily: FontFamily.bold,
    fontSize: 11,
    color: '#F59E0B',
  },
  quoteSentBannerSub: {
    fontFamily: FontFamily.regular,
    fontSize: 9.5,
    color: 'rgba(255,255,255,0.6)',
  },

  rideBox: {
    backgroundColor: 'rgba(56,189,248,0.04)',
    padding: 6,
    borderRadius: BorderRadius.xs,
    gap: 3,
  },
  assignedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,107,53,0.08)',
    padding: 5,
    borderRadius: BorderRadius.xs,
  },
  assignedText: {
    color: Colors.primary,
    fontFamily: FontFamily.bold,
    fontSize: 10.5,
  },

  deliveredRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 2,
  },
  deliveredText: { color: Colors.success, fontFamily: FontFamily.bold, fontSize: 10.5 },
  ratingText: { color: '#F59E0B', fontFamily: FontFamily.bold, fontSize: 10.5 },

  orderFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    flexWrap: 'wrap',
    gap: 6,
  },
  amountLabel: { fontSize: 8.5, color: 'rgba(255,255,255,0.35)', fontFamily: FontFamily.regular },
  orderAmount: { fontFamily: FontFamily.bold, fontSize: 14, color: Colors.success },

  orderActions: { flexDirection: 'row', gap: 6, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end', flex: 1, flexShrink: 1 },
  rejectBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.5)',
    backgroundColor: 'rgba(239,68,68,0.06)',
  },
  rejectText: { color: Colors.error, fontFamily: FontFamily.semiBold, fontSize: 10 },
  acceptBtn: { borderRadius: BorderRadius.xs, overflow: 'hidden' },
  acceptGradient: { paddingHorizontal: 12, paddingVertical: 6 },
  acceptText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10 },

  assignBtn: { borderRadius: BorderRadius.xs, overflow: 'hidden' },
  assignGradient: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 11, paddingVertical: 6 },
  assignText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10 },

  reassignBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(96, 165, 250, 0.1)',
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.3)',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: BorderRadius.xs,
  },
  reassignText: { color: '#93C5FD', fontFamily: FontFamily.bold, fontSize: 10 },

  recalculateBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(245,158,11,0.12)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: BorderRadius.xs,
  },
  recalculateText: { color: '#F59E0B', fontFamily: FontFamily.bold, fontSize: 10 },

  adjustFareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(96, 165, 250, 0.1)',
    borderWidth: 1,
    borderColor: '#60A5FA',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: BorderRadius.xs,
  },
  adjustFareBtnText: { color: '#93C5FD', fontFamily: FontFamily.bold, fontSize: 10 },

  /* Empty State */
  emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 48 },
  emptyIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.04)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptyTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 13 },
  emptySub: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 10.5, marginTop: 2, textAlign: 'center' },

  /* Modals */
  webModalOverlay: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
    zIndex: 99999,
  },
  modalCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#121324',
    borderRadius: BorderRadius.lg,
    padding: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  modalTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 14, marginBottom: 2 },
  modalSub: { color: 'rgba(255,255,255,0.55)', fontFamily: FontFamily.regular, fontSize: 10.5, marginBottom: 10 },
  inputLabel: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.medium, fontSize: 10.5, marginBottom: 3 },
  modalScreenshotImg: { width: '100%', height: 320, borderRadius: 6, backgroundColor: '#000', marginVertical: 8 },

  verifyAmountCard: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: BorderRadius.sm,
    padding: 12,
    alignItems: 'center',
    marginVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  verifyAmountLabel: { fontFamily: FontFamily.regular, fontSize: 10, color: 'rgba(255,255,255,0.5)' },
  verifyAmountValue: { fontFamily: FontFamily.bold, fontSize: 18, color: Colors.success, marginVertical: 3 },
  verifyAmountSub: { fontFamily: FontFamily.medium, fontSize: 11, color: 'rgba(255,255,255,0.8)' },

  groceryAddressBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(255,255,255,0.04)',
    padding: 6,
    borderRadius: BorderRadius.xs,
    marginBottom: 6,
  },
  groceryAddressText: { color: 'rgba(255,255,255,0.7)', fontSize: 10.5, fontFamily: FontFamily.regular, flex: 1 },
  groceryItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)',
    gap: 6,
  },
  groceryItemName: { color: '#fff', fontSize: 11, fontFamily: FontFamily.bold },
  groceryItemSub: { color: 'rgba(255,255,255,0.45)', fontSize: 9.5, marginTop: 1 },
  groceryPriceInput: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: BorderRadius.xs,
    paddingHorizontal: 6,
    paddingVertical: 3,
    color: Colors.success,
    fontFamily: FontFamily.bold,
    fontSize: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  groceryCalcCard: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: BorderRadius.sm,
    padding: 8,
    marginVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  calcRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 1.5 },
  calcLabel: { color: 'rgba(255,255,255,0.55)', fontSize: 10.5, fontFamily: FontFamily.regular },
  calcValue: { color: '#fff', fontSize: 11, fontFamily: FontFamily.bold },
  calcFeeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 3, gap: 6 },
  calcLabelSmall: { color: 'rgba(255,255,255,0.45)', fontSize: 9.5, fontFamily: FontFamily.regular },
  calcMiniInput: {
    width: 44,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 3,
    paddingHorizontal: 4,
    paddingVertical: 2,
    color: '#fff',
    fontSize: 10.5,
    fontFamily: FontFamily.bold,
    textAlign: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  calcGrandLabel: { color: '#FF9800', fontSize: 11, fontFamily: FontFamily.bold },
  calcGrandValue: { color: Colors.success, fontSize: 13, fontFamily: FontFamily.bold },

  riderList: { gap: 6, marginBottom: 8 },
  riderOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 10,
    borderRadius: BorderRadius.sm,
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  riderOptionActive: { borderColor: Colors.success, backgroundColor: 'rgba(16,185,129,0.1)' },
  cancelOptionActive: { borderColor: Colors.error, backgroundColor: 'rgba(239,68,68,0.1)' },
  riderOptionLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
  riderOptionName: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 11 },
  riderOptionSub: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.regular, fontSize: 9.5, marginTop: 1 },
  riderOptionVehicle: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 9, marginTop: 1 },
  customReasonInput: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: BorderRadius.sm,
    padding: 8,
    color: '#fff',
    fontFamily: FontFamily.regular,
    fontSize: 11,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    marginTop: 3,
    marginBottom: 10,
  },

  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 8 },
  cancelModalBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: BorderRadius.sm,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  cancelModalText: { color: '#fff', fontFamily: FontFamily.medium, fontSize: 10.5 },
  confirmModalBtn: { borderRadius: BorderRadius.sm, overflow: 'hidden' },
  confirmVerifyBtn: { borderRadius: BorderRadius.sm, overflow: 'hidden' },
  confirmGradient: { paddingHorizontal: 14, paddingVertical: 7 },
  confirmModalText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10.5 },
  cancelConfirmBtn: {
    backgroundColor: Colors.error,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: BorderRadius.sm,
  },
  cancelConfirmText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10.5 },

  orderSummaryModalCard: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: BorderRadius.sm,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 4,
  },
  summaryTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  summaryOrderId: { fontFamily: FontFamily.bold, fontSize: 12, color: '#fff' },
  summaryServiceBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingVertical: 2, borderRadius: BorderRadius.full },
  summaryServiceText: { fontFamily: FontFamily.bold, fontSize: 9.5 },
  summaryInfoRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  summaryInfoText: { fontFamily: FontFamily.regular, fontSize: 10.5, color: 'rgba(255,255,255,0.8)', flex: 1 },
  summaryMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 },
  summaryPill: {
    backgroundColor: 'rgba(0,0,0,0.25)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  summaryPillText: { fontFamily: FontFamily.medium, fontSize: 9.5, color: 'rgba(255,255,255,0.8)' },

  liveWaitingAdminBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: BorderRadius.xs,
    borderWidth: 1,
    marginTop: 2,
  },
  liveWaitingAdminText: { fontFamily: FontFamily.bold, fontSize: 10 },

  fareReviewContainer: {
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderRadius: BorderRadius.sm,
    padding: 10,
    marginVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
    gap: 4,
  },
  fareReviewRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  fareReviewLabel: { color: 'rgba(255,255,255,0.65)', fontFamily: FontFamily.regular, fontSize: 10.5 },
  fareReviewVal: { color: '#fff', fontFamily: FontFamily.semiBold, fontSize: 11 },
  fareReviewTotalRow: { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)', paddingTop: 4, marginTop: 2 },
  fareReviewTotalLabel: { color: '#F59E0B', fontFamily: FontFamily.bold, fontSize: 11 },
  fareReviewTotalVal: { color: Colors.success, fontFamily: FontFamily.bold, fontSize: 13 },
  confirmCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: BorderRadius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmCancelText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10.5 },
});
