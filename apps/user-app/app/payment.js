import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  Image, Platform, Alert
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import Haptics from '../utils/haptics.js';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../constants/theme';
import { useCart } from '../context/CartContext';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import GlobalCartButton from '../components/cart/GlobalCartButton';
import { Toast } from '../components/ui/Toast';
import { createOrder } from '@fooddelivery/shared/services/orderService';
import { recordCouponRedemption } from '@fooddelivery/shared/services/promotionService';
import {
  listenToServicePaymentSettings,
  PAYMENT_SERVICE_KEYS,
  DEFAULT_SERVICE_PAYMENT_CONFIGS,
  uploadPaymentProofToStorage,
  compressImageDataUrl
} from '@fooddelivery/shared/services/paymentSettingsService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';

export default function PaymentScreen() {
  const { user } = useAuth();
  const { colors } = useTheme();
  const {
    cartItems,
    restaurantId,
    restaurantName,
    restaurantBusinessType,
    itemTotal,
    deliveryCharge,
    platformFee,
    packagingFee,
    taxes,
    discount,
    grandTotal,
    appliedCoupon,
    selectedAddress,
    instructions,
    clearCart,
    billingResult,
    billLines,
    specialPackaging,
  } = useCart();

  const isMeatEggs = (restaurantId && (restaurantId.startsWith('mch_meat_') || restaurantId.startsWith('meat_'))) || restaurantBusinessType === 'MEAT_AND_EGGS';
  const isShop = (restaurantId && restaurantId.startsWith('mch_shop_')) || restaurantBusinessType === 'SHOP';
  const isGrocery = (restaurantId && restaurantId.startsWith('mch_groc_')) || restaurantBusinessType === 'GROCERY';

  const resolvedServiceType = isMeatEggs
    ? 'MEAT_AND_EGGS'
    : isShop
    ? 'SHOP_ORDER'
    : isGrocery
    ? 'GROCERY_REQUEST'
    : 'FOOD_ORDER';

  const resolvedServiceKey = isMeatEggs
    ? PAYMENT_SERVICE_KEYS.MEAT_EGGS
    : isShop
    ? PAYMENT_SERVICE_KEYS.LOCAL_SHOPS
    : isGrocery
    ? PAYMENT_SERVICE_KEYS.GROCERY
    : PAYMENT_SERVICE_KEYS.FOOD_DELIVERY;

  const [paymentSettings, setPaymentSettings] = useState(DEFAULT_SERVICE_PAYMENT_CONFIGS[resolvedServiceKey]);
  const [selectedMethod, setSelectedMethod] = useState('manual_upi'); // 'manual_upi' | 'cod'
  const [proofImage, setProofImage] = useState(null);
  const [proofName, setProofName] = useState('');
  const [loading, setLoading] = useState(false);

  const displayTotal = grandTotal && grandTotal > 0 ? grandTotal : (itemTotal > 0 ? itemTotal : 40);

  // 1. Listen to Realtime Payment Configuration for the Active Service from Admin
  useEffect(() => {
    const unsubscribe = listenToServicePaymentSettings(resolvedServiceKey, (settings) => {
      if (settings) {
        setPaymentSettings(settings);
        const upiOk = settings.upiEnabled !== false;
        const cashOk = settings.cashEnabled !== false;

        // Auto-select available method if current one gets disabled
        setSelectedMethod((prev) => {
          if (prev === 'manual_upi' && !upiOk && cashOk) return 'cod';
          if (prev === 'cod' && !cashOk && upiOk) return 'manual_upi';
          if (!prev) return upiOk ? 'manual_upi' : (cashOk ? 'cod' : null);
          return prev;
        });
      }
    });
    return () => unsubscribe();
  }, [resolvedServiceKey]);

  const handleBack = () => {
    safeGoBack(router, '/cart');
  };

  const handleCopyUPI = async () => {
    const upi = paymentSettings.upiId || 'merchant@upi';
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(upi);
      }
      Toast.success(`Copied UPI ID: ${upi}`);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (e) {
      Toast.info(`UPI ID: ${upi}`);
    }
  };

  const handlePickScreenshot = async () => {
    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const fileInput = document.createElement('input');
      fileInput.type = 'file';
      fileInput.accept = 'image/jpeg,image/png,image/jpg,image/webp,image/*';
      fileInput.onchange = (e) => {
        const file = e.target.files?.[0];
        if (file) {
          if (file.size > 5 * 1024 * 1024) {
            Toast.error('Image size must be less than 5MB');
            return;
          }
          const reader = new FileReader();
          reader.onload = async (event) => {
            try {
              const rawDataUrl = event.target.result;
              const compressed = await compressImageDataUrl(rawDataUrl, 1600, 0.8);
              setProofImage(compressed);
              setProofName(file.name);
              Toast.success('Screenshot attached successfully!');
              Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
            } catch (compErr) {
              setProofImage(event.target.result);
              setProofName(file.name);
              Toast.success('Screenshot attached!');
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

        const dataUrl = asset.base64
          ? `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`
          : asset.uri;

        setProofImage(dataUrl);
        setProofName(asset.fileName || 'Payment_Proof.jpg');
        Toast.success('Screenshot attached successfully!');
        Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Success);
      } catch (err) {
        console.error('[Native ImagePicker Error]:', err);
        Toast.error('Unable to open photo picker. Please try again.');
      }
    }
  };

  const handleRemoveScreenshot = () => {
    setProofImage(null);
    setProofName('');
    Toast.info('Screenshot removed');
  };

  const handlePayment = async () => {
    if (!user) {
      Toast.error('Please sign in to complete your order');
      router.push('/auth/login');
      return;
    }

    const upiOn = paymentSettings.upiEnabled !== false;
    const cashOn = paymentSettings.cashEnabled !== false;

    if (!upiOn && !cashOn) {
      Toast.error('No payment methods are currently available for this service. Please try again later.');
      return;
    }

    if (selectedMethod === 'manual_upi') {
      if (!upiOn) {
        Toast.error(`Manual UPI Payment is currently disabled for ${paymentSettings.serviceName || 'this service'}.`);
        return;
      }
      if (!proofImage) {
        Toast.error('Please upload your payment screenshot before submitting proof.');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        return;
      }
    } else if (selectedMethod === 'cod') {
      if (!cashOn) {
        Toast.error(`Cash on Delivery (COD) is currently disabled for ${paymentSettings.serviceName || 'this service'}.`);
        return;
      }
    }

    if (loading) return;
    setLoading(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);

    const orderPrefix = isMeatEggs ? '#MEAT' : (isShop ? '#SHOP' : (isGrocery ? '#GROC' : '#FD'));
    const generatedOrderId = `${orderPrefix}${Date.now().toString().slice(-6)}`;
    const fullAddress = selectedAddress
      ? (selectedAddress.formattedAddress || `${selectedAddress.address || selectedAddress.streetAddress || ''}, ${selectedAddress.city || selectedAddress.area || 'Rabkavi Banhatti'} - ${selectedAddress.pincode || '587311'}${selectedAddress.landmark ? ` (Near ${selectedAddress.landmark})` : ''}`)
      : '';

    if (!user || !user.uid) {
      Toast.error('Please sign in with your mobile number to complete your order');
      Haptics.notificationAsync?.(Haptics.NotificationFeedbackType.Warning);
      router.push({
        pathname: '/auth/login',
        params: { returnUrl: '/payment' }
      });
      setLoading(false);
      return;
    }

    if (!fullAddress) {
      Toast.error('Please select or add a delivery address in your cart before placing order');
      setLoading(false);
      return;
    }

    const isUpi = selectedMethod === 'manual_upi';
    let finalProofUrl = null;
    let finalStoragePath = null;

    if (isUpi && proofImage) {
      try {
        Toast.info('Uploading payment screenshot...');
        const uploadRes = await uploadPaymentProofToStorage({
          imageSource: proofImage,
          userId: user.uid,
          orderId: generatedOrderId,
        });
        finalProofUrl = uploadRes.downloadUrl;
        finalStoragePath = uploadRes.storagePath;
      } catch (uploadErr) {
        console.error('[Payment] Screenshot upload failed:', uploadErr?.message);
        Toast.error(`Screenshot upload failed: ${uploadErr?.message || 'Storage error'}`);
        setLoading(false);
        return;
      }
    }

    const orderPayload = {
      orderId: generatedOrderId,
      serviceType: resolvedServiceType,
      merchantId: restaurantId || 'rest_001',
      merchantName: restaurantName || (isMeatEggs ? 'Chicken & Mutton Store' : (isShop ? 'Local Shop' : (isGrocery ? 'Grocery Store' : 'Restaurant'))),
      businessType: isMeatEggs ? 'MEAT_AND_EGGS' : (isShop ? 'SHOP' : (isGrocery ? 'GROCERY' : 'RESTAURANT')),
      customerId: user?.uid || null,
      customerName: user?.fullName || user?.name || 'Customer',
      customerPhone: user?.mobileNumber || user?.phone || '',
      restaurantName: restaurantName || (isMeatEggs ? 'Chicken & Mutton Store' : (isShop ? 'Local Shop' : (isGrocery ? 'Grocery Store' : 'Restaurant'))),
      restaurantId: restaurantId || (isMeatEggs ? 'mch_meat_default' : (isShop ? 'mch_shop_default' : (isGrocery ? 'mch_groc_default' : 'rest_001'))),
      items: cartItems.length > 0
        ? cartItems.map(i => {
            const extra = [i.selectedCut, i.selectedSkin].filter(Boolean).join(', ');
            return `${i.name}${extra ? ` (${extra})` : ''} x${i.quantity || 1}`;
          }).join(', ')
        : 'Assorted Items',
      orderedItems: cartItems.map(i => ({
        id: i.id || i.productId,
        name: i.name,
        price: i.price,
        quantity: i.quantity || 1,
        foodType: i.foodType || (i.isVeg ? 'VEG' : 'NON_VEG'),
        unit: i.unit || '',
        selectedCut: i.selectedCut || null,
        selectedSkin: i.selectedSkin || null,
        cutType: i.selectedCut || null,
        skinType: i.selectedSkin || null,
      })),
      itemTotal: itemTotal,
      deliveryCharge: deliveryCharge,
      platformFee: platformFee || 0,
      packagingFee: packagingFee || 0,
      taxes: taxes,
      discount: discount,
      couponCode: appliedCoupon?.code || null,
      totalAmount: displayTotal,
      amount: displayTotal,
      billingSnapshot: billingResult || null,
      specialPackaging: specialPackaging !== false,
      deliveryAddress: fullAddress,
      deliveryInstructions: instructions || {},
      paymentMethod: isUpi ? 'MANUAL_UPI' : 'COD',
      paymentStatus: isUpi ? 'pending_verification' : 'pending',
      paymentProofStatus: isUpi ? 'submitted' : 'none',
      paymentProofUrl: isUpi ? finalProofUrl : null,
      paymentProofStoragePath: isUpi ? finalStoragePath : null,
      paymentProofSubmittedAt: isUpi ? new Date().toISOString() : null,
    };

    try {
      await createOrder(orderPayload);

      // Record coupon redemption in promotionUsage
      if (appliedCoupon && appliedCoupon.id && user?.uid) {
        try {
          await recordCouponRedemption({
            couponId: appliedCoupon.id,
            couponCode: appliedCoupon.code,
            userId: user.uid,
            orderId: generatedOrderId,
            discountAmount: discount || 0,
            serviceType: isMeatEggs ? 'MEAT_AND_EGGS' : (isShop ? 'SHOP_ORDER' : (isGrocery ? 'GROCERY_REQUEST' : 'FOOD_ORDER')),
          });
        } catch (couponRedeemErr) {
          console.warn('[Payment] Redemption recording notice:', couponRedeemErr?.message);
        }
      }

      clearCart();
      if (isUpi) {
        Toast.success('Payment proof submitted! Awaiting Admin verification.');
      } else {
        Toast.success('Cash on Delivery order placed successfully!');
      }
      router.replace({
        pathname: `/order-tracking/${encodeURIComponent(generatedOrderId)}`,
        params: { orderId: generatedOrderId, id: generatedOrderId }
      });
    } catch (err) {
      console.error('[Payment Order Error]:', err);
      if (err.message && err.message.startsWith('Cannot place order:')) {
        Alert.alert('Store Unavailable', err.message, [{ text: 'OK' }]);
      } else {
        Toast.error(err?.message || 'Failed to submit order. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  const hasAnyMethod = paymentSettings.manualUpiEnabled || paymentSettings.codEnabled;

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Header with Safe Back Handler */}
      <View style={[styles.header, { backgroundColor: colors.card }]}>
        <TouchableOpacity
          onPress={handleBack}
          style={styles.backBtn}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Go back"
          id="payment-back-btn"
        >
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text }]}>Checkout & Payment</Text>
        <GlobalCartButton testID="payment-cart-btn" />
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>
        {/* Total Amount Card */}
        <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.amountCard}>
          <Text style={styles.amountLabel}>Total Amount Payable</Text>
          <Text style={styles.amountValue}>₹{displayTotal}</Text>
          <View style={styles.secureRow}>
            <Ionicons name="shield-checkmark" size={14} color="rgba(255,255,255,0.85)" />
            <Text style={styles.secureText}>100% Verified NammaMayur Payment</Text>
          </View>
        </LinearGradient>

        {/* Selected Delivery Address Preview */}
        <View style={[styles.section, { backgroundColor: colors.card }]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Delivering To</Text>
            <TouchableOpacity onPress={() => router.push('/cart')}>
              <Text style={{ fontFamily: FontFamily.bold, fontSize: FontSize.xs, color: Colors.primary }}>Edit in Cart</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.addressBox}>
            <Ionicons name="location-outline" size={18} color={Colors.primary} />
            <Text style={[styles.addressText, { color: colors.textSecondary }]} numberOfLines={2}>
              {selectedAddress
                ? (selectedAddress.formattedAddress || `${selectedAddress.address || selectedAddress.streetAddress || ''}, ${selectedAddress.city || selectedAddress.area || 'Rabkavi Banhatti'}`)
                : 'No delivery address selected'}
            </Text>
          </View>
        </View>

        {/* Payment Methods Section (Controlled by Admin) */}
        <View style={[styles.section, { backgroundColor: colors.card }]}>
          <Text style={[styles.sectionTitle, { color: colors.text }]}>Payment Method</Text>

          {!hasAnyMethod ? (
            <View style={styles.noMethodsBox}>
              <Ionicons name="alert-circle-outline" size={28} color={Colors.warning} />
              <Text style={[styles.noMethodsText, { color: colors.text }]}>
                No payment methods are currently available for this service. Please try again later.
              </Text>
            </View>
          ) : (
            <>
              {/* Option 1: Manual UPI Payment */}
              {paymentSettings.manualUpiEnabled && (
                <View style={styles.methodContainer}>
                  <TouchableOpacity
                    onPress={() => setSelectedMethod('manual_upi')}
                    style={[
                      styles.methodItem,
                      selectedMethod === 'manual_upi' && styles.methodItemActive,
                      { borderColor: colors.border }
                    ]}
                    activeOpacity={0.8}
                    id="payment-method-manual-upi"
                  >
                    <View style={styles.methodLeft}>
                      <View style={[styles.methodIcon, { backgroundColor: '#DCFCE7' }]}>
                        <Ionicons name="qr-code-outline" size={22} color="#15803D" />
                      </View>
                      <View>
                        <Text style={[styles.methodName, { color: colors.text }]}>Manual UPI Payment</Text>
                        <Text style={styles.methodSub}>Pay using UPI App & scan QR Code</Text>
                      </View>
                    </View>
                    <View style={[styles.radio, selectedMethod === 'manual_upi' && styles.radioActive]}>
                      {selectedMethod === 'manual_upi' && <View style={styles.radioDot} />}
                    </View>
                  </TouchableOpacity>

                  {/* Manual UPI Flow Details (When Selected) */}
                  {selectedMethod === 'manual_upi' && (
                    <View style={styles.upiDetailsCard}>
                      <View style={styles.upiQrBox}>
                        <Text style={styles.upiScanTitle}>Scan QR Code to Pay</Text>
                        <Text style={styles.upiScanAmount}>Amount: ₹{displayTotal}</Text>
                        <Image
                          source={{
                            uri: paymentSettings.upiQrCodeUrl || paymentSettings.qrCodeUrl ||
                              `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(`upi://pay?pa=${paymentSettings.upiId || 'merchant@upi'}&pn=${encodeURIComponent(paymentSettings.merchantName || paymentSettings.accountName || 'NammaMayur')}&am=${displayTotal}&cu=INR`)}`
                          }}
                          style={styles.qrImage}
                          resizeMode="contain"
                        />
                        <Text style={styles.upiAccountName}>
                          {paymentSettings.merchantName || paymentSettings.accountName || 'NammaMayur Services'}
                        </Text>
                      </View>

                      {/* Copyable UPI ID Box */}
                      <View style={styles.upiIdRow}>
                        <View style={{ flex: 1 }}>
                          <Text style={styles.upiIdLabel}>UPI ID</Text>
                          <Text style={styles.upiIdText}>{paymentSettings.upiId || 'merchant@upi'}</Text>
                        </View>
                        <TouchableOpacity
                          onPress={handleCopyUPI}
                          style={styles.copyUpiBtn}
                          activeOpacity={0.7}
                          id="copy-upi-id-btn"
                        >
                          <Ionicons name="copy-outline" size={14} color="#15803D" />
                          <Text style={styles.copyUpiText}>Copy UPI ID</Text>
                        </TouchableOpacity>
                      </View>

                      {/* Instructions */}
                      <View style={styles.instructionBox}>
                        <Ionicons name="information-circle-outline" size={16} color="#15803D" />
                        <Text style={styles.instructionText}>
                          {paymentSettings.customerInstructions || paymentSettings.instructions || 'Pay the exact amount, take a screenshot of the successful transaction, and upload below.'}
                        </Text>
                      </View>

                      {/* Screenshot Upload / Preview */}
                      <View style={styles.uploadSection}>
                        <Text style={styles.uploadTitle}>Upload Payment Screenshot <Text style={{ color: Colors.error }}>*</Text></Text>

                        {!proofImage ? (
                          <TouchableOpacity
                            onPress={handlePickScreenshot}
                            style={styles.uploadBox}
                            activeOpacity={0.8}
                            id="upload-payment-screenshot-btn"
                          >
                            <View style={styles.uploadIconWrap}>
                              <Ionicons name="cloud-upload-outline" size={28} color="#15803D" />
                            </View>
                            <Text style={styles.uploadBoxTitle}>Upload Screenshot / Proof</Text>
                            <Text style={styles.uploadBoxSub}>Supports JPG, PNG (Max 5MB)</Text>
                          </TouchableOpacity>
                        ) : (
                          <View style={styles.proofPreviewCard}>
                            <Image source={{ uri: proofImage }} style={styles.proofThumb} resizeMode="cover" />
                            <View style={{ flex: 1, gap: 4 }}>
                              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                                <Ionicons name="checkmark-circle" size={16} color="#15803D" />
                                <Text style={styles.proofReadyText}>Screenshot Attached</Text>
                              </View>
                              {proofName ? (
                                <Text style={styles.proofFileName} numberOfLines={1}>{proofName}</Text>
                              ) : null}
                              <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
                                <TouchableOpacity onPress={handlePickScreenshot} style={styles.replaceBtn}>
                                  <Text style={styles.replaceBtnText}>Replace</Text>
                                </TouchableOpacity>
                                <TouchableOpacity onPress={handleRemoveScreenshot} style={styles.removeBtn}>
                                  <Text style={styles.removeBtnText}>Remove</Text>
                                </TouchableOpacity>
                              </View>
                            </View>
                          </View>
                        )}
                      </View>
                    </View>
                  )}
                </View>
              )}

              {/* Option 2: Cash on Delivery (COD) */}
              {paymentSettings.codEnabled && (
                <TouchableOpacity
                  onPress={() => setSelectedMethod('cod')}
                  style={[
                    styles.methodItem,
                    selectedMethod === 'cod' && styles.methodItemActive,
                    { borderColor: colors.border, marginTop: 10 }
                  ]}
                  activeOpacity={0.8}
                  id="payment-method-cod"
                >
                  <View style={styles.methodLeft}>
                    <View style={[styles.methodIcon, { backgroundColor: '#FEF3C7' }]}>
                      <Ionicons name="cash-outline" size={22} color="#D97706" />
                    </View>
                    <View>
                      <Text style={[styles.methodName, { color: colors.text }]}>Cash on Delivery (COD)</Text>
                      <Text style={styles.methodSub}>Pay cash when your order is delivered</Text>
                    </View>
                  </View>
                  <View style={[styles.radio, selectedMethod === 'cod' && styles.radioActive]}>
                    {selectedMethod === 'cod' && <View style={styles.radioDot} />}
                  </View>
                </TouchableOpacity>
              )}
            </>
          )}
        </View>

        <View style={{ height: 110 }} />
      </ScrollView>

      {/* Place Order Bottom Bar */}
      <View style={[styles.footer, { backgroundColor: colors.card }]}>
        <View style={styles.footerMeta}>
          <Text style={[styles.footerItems, { color: colors.textSecondary }]}>Grand Total</Text>
          <Text style={[styles.footerTotal, { color: Colors.primary }]}>₹{displayTotal}</Text>
        </View>
        <TouchableOpacity
          onPress={handlePayment}
          disabled={loading || !hasAnyMethod}
          style={[styles.payBtn, (loading || !hasAnyMethod) && { opacity: 0.6 }]}
          activeOpacity={0.85}
          id="confirm-payment-proof-btn"
        >
          <LinearGradient
            colors={[Colors.primary, Colors.primaryDark]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.payBtnGradient}
          >
            {loading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <>
                <Text style={styles.payBtnText}>
                  {selectedMethod === 'manual_upi' ? 'Submit Payment Proof' : `Confirm COD Order (₹${displayTotal})`}
                </Text>
                <Ionicons name="checkmark-circle" size={18} color="#FFFFFF" />
              </>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: Spacing.base, paddingVertical: Spacing.md,
    ...Shadow.sm, gap: Spacing.sm,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.lg, flex: 1 },
  amountCard: {
    margin: Spacing.base, borderRadius: BorderRadius.lg,
    padding: Spacing.xl, alignItems: 'center', ...Shadow.md,
  },
  amountLabel: { fontFamily: FontFamily.medium, fontSize: FontSize.sm, color: 'rgba(255,255,255,0.85)' },
  amountValue: { fontFamily: FontFamily.bold, fontSize: FontSize['4xl'], color: '#fff', marginVertical: 4 },
  secureRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  secureText: { fontFamily: FontFamily.regular, fontSize: FontSize.xs, color: 'rgba(255,255,255,0.85)' },
  section: {
    marginHorizontal: Spacing.base, marginBottom: Spacing.md,
    borderRadius: BorderRadius.lg, padding: Spacing.base, ...Shadow.sm,
  },
  sectionTitle: { fontFamily: FontFamily.semiBold, fontSize: FontSize.base, marginBottom: Spacing.md },
  addressBox: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: '#F9FAFB', padding: 10, borderRadius: 8,
  },
  addressText: {
    flex: 1, fontFamily: FontFamily.regular, fontSize: FontSize.xs, lineHeight: 16,
  },

  noMethodsBox: {
    alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10,
    backgroundColor: '#FEF3C7', borderRadius: 10,
  },
  noMethodsText: {
    fontFamily: FontFamily.medium, fontSize: FontSize.sm, textAlign: 'center',
  },

  methodContainer: {
    marginBottom: 4,
  },
  methodItem: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    padding: Spacing.base, borderRadius: BorderRadius.md,
    borderWidth: 1.5,
  },
  methodItemActive: { borderColor: '#15803D', backgroundColor: '#F0FDF4' },
  methodLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  methodIcon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  methodName: { fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  methodSub: { fontFamily: FontFamily.regular, fontSize: 11, color: '#6B7280', marginTop: 1 },
  radio: {
    width: 20, height: 20, borderRadius: 10, borderWidth: 2,
    borderColor: '#D1D5DB', alignItems: 'center', justifyContent: 'center',
  },
  radioActive: { borderColor: '#15803D' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#15803D' },

  upiDetailsCard: {
    backgroundColor: '#F8FAF8', borderWidth: 1, borderColor: '#DCFCE7',
    borderRadius: BorderRadius.md, padding: Spacing.md, marginTop: 10, gap: 12,
  },
  upiQrBox: {
    alignItems: 'center', backgroundColor: '#FFFFFF', padding: 14,
    borderRadius: BorderRadius.md, borderWidth: 1, borderColor: '#E5E7EB',
  },
  upiScanTitle: { fontFamily: FontFamily.bold, fontSize: 13, color: '#1F2937' },
  upiScanAmount: { fontFamily: FontFamily.bold, fontSize: 14, color: '#15803D', marginTop: 2 },
  qrImage: { width: 180, height: 180, marginVertical: 10, borderRadius: 8 },
  upiAccountName: { fontFamily: FontFamily.medium, fontSize: 11, color: '#4B5563' },

  upiIdRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#FFFFFF', padding: 10, borderRadius: 8,
    borderWidth: 1, borderColor: '#E5E7EB',
  },
  upiIdLabel: { fontFamily: FontFamily.regular, fontSize: 10, color: '#6B7280' },
  upiIdText: { fontFamily: FontFamily.bold, fontSize: 13, color: '#15803D', marginTop: 1 },
  copyUpiBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    backgroundColor: '#DCFCE7', paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 6,
  },
  copyUpiText: { fontFamily: FontFamily.bold, fontSize: 11, color: '#15803D' },

  instructionBox: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 8,
    backgroundColor: '#F0FDF4', padding: 10, borderRadius: 8,
  },
  instructionText: { flex: 1, fontFamily: FontFamily.regular, fontSize: 11, color: '#166534', lineHeight: 16 },

  uploadSection: {
    gap: 8,
  },
  uploadTitle: { fontFamily: FontFamily.bold, fontSize: 12, color: '#1F2937' },
  uploadBox: {
    alignItems: 'center', justifyContent: 'center', padding: 16,
    backgroundColor: '#FFFFFF', borderRadius: 8, borderWidth: 1.5,
    borderStyle: 'dashed', borderColor: '#15803D', gap: 6,
  },
  uploadIconWrap: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#DCFCE7', alignItems: 'center', justifyContent: 'center' },
  uploadBoxTitle: { fontFamily: FontFamily.bold, fontSize: 12, color: '#15803D' },
  uploadBoxSub: { fontFamily: FontFamily.regular, fontSize: 10, color: '#6B7280' },

  proofPreviewCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#FFFFFF', padding: 10, borderRadius: 8,
    borderWidth: 1, borderColor: '#86EFAC',
  },
  proofThumb: { width: 64, height: 64, borderRadius: 6, backgroundColor: '#F3F4F6' },
  proofReadyText: { fontFamily: FontFamily.bold, fontSize: 12, color: '#15803D' },
  proofFileName: { fontFamily: FontFamily.regular, fontSize: 11, color: '#6B7280' },
  replaceBtn: { backgroundColor: '#F3F4F6', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  replaceBtnText: { fontFamily: FontFamily.bold, fontSize: 10, color: '#4B5563' },
  removeBtn: { backgroundColor: '#FEE2E2', paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  removeBtnText: { fontFamily: FontFamily.bold, fontSize: 10, color: '#DC2626' },

  footer: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingHorizontal: Spacing.base, paddingVertical: Spacing.md,
    ...Shadow.xl, borderTopWidth: 1, borderTopColor: '#E5E7EB',
  },
  footerMeta: { minWidth: 90 },
  footerItems: { fontFamily: FontFamily.regular, fontSize: FontSize.xs },
  footerTotal: { fontFamily: FontFamily.bold, fontSize: FontSize.xl },
  payBtn: { flex: 1, borderRadius: 10, overflow: 'hidden' },
  payBtnGradient: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    height: 48, gap: 8,
  },
  payBtnText: {
    fontFamily: FontFamily.bold, fontSize: FontSize.sm, color: '#FFFFFF',
  },
});
