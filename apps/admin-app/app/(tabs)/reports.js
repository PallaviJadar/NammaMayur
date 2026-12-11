import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Platform,
  Dimensions,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Colors, FontFamily, FontSize, Spacing, BorderRadius } from '../../constants/theme';
import { Toast } from '../../components/ui/Toast';
import {
  listenToActiveOrders,
  ORDER_STATUS,
  SERVICE_TYPE,
  resolveOrderServiceType,
} from '@fooddelivery/shared/services/orderService';
import { getAvailableRiders } from '@fooddelivery/shared/services/riderService';
import { getMerchants } from '@fooddelivery/shared/services/merchantService';
import { safeGoBack } from '@fooddelivery/shared/utils/navigationHelper';
import { db } from '@fooddelivery/shared/firebaseConfig';
import { collection, getDocs } from 'firebase/firestore';
import {
  REPORT_SERVICES,
  SERVICE_DISPLAY_NAMES,
  DATE_RANGES,
  getDateRangeBounds,
  applyReportFilters,
  calculateExecutiveOverview,
  calculateOperationalMetrics,
  calculateServiceBreakdown,
  calculateRevenueBreakdown,
  calculateTimeSeriesTrend,
  calculateRiderPerformanceReport,
  calculateMerchantPerformanceReport,
  calculateCustomerActivityReport,
  generateReportCsv,
} from '@fooddelivery/shared/services/reportService';
import { listenToAllReferrals } from '@fooddelivery/shared/services/referralService';

const { width } = Dimensions.get('window');

const REPORT_TABS = [
  { id: 'overview', label: 'Executive Overview', icon: 'stats-chart-outline' },
  { id: 'services', label: 'Service Breakdown', icon: 'layers-outline' },
  { id: 'revenue', label: 'Revenue Breakdown', icon: 'cash-outline' },
  { id: 'merchants', label: 'Merchant Performance', icon: 'storefront-outline' },
  { id: 'analytics', label: 'Order Analytics', icon: 'trending-up-outline' },
  { id: 'orders', label: 'Orders Ledger', icon: 'receipt-outline' },
  { id: 'riders', label: 'Rider Fleet', icon: 'bicycle-outline' },
  { id: 'customers', label: 'Customer Activity', icon: 'people-outline' },
];

export default function AdminReportsScreen() {
  // Navigation & Active View
  const [activeTab, setActiveTab] = useState('overview');

  // Filter States
  const [dateRange, setDateRange] = useState(DATE_RANGES.LAST_7_DAYS);
  const [selectedService, setSelectedService] = useState(REPORT_SERVICES.ALL);
  const [paymentMethod, setPaymentMethod] = useState('ALL');
  const [paymentStatus, setPaymentStatus] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [showCustomDateModal, setShowCustomDateModal] = useState(false);

  // Sorting for Merchant Tab
  const [merchantSortBy, setMerchantSortBy] = useState('sales'); // 'sales' | 'orders' | 'aov' | 'cancellations'

  // Raw Database Data
  const [rawOrders, setRawOrders] = useState([]);
  const [ridersList, setRidersList] = useState([]);
  const [merchantsList, setMerchantsList] = useState([]);
  const [usersList, setUsersList] = useState([]);
  const [referralsList, setReferralsList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [isExporting, setIsExporting] = useState(false);

  // Pagination for tables
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Real-time Orders & Core Collections Listener
  useEffect(() => {
    setLoading(true);
    setError(null);

    // 1. Fetch Riders, Merchants, and Registered Users for enrichment
    Promise.all([
      getAvailableRiders(0, 0).catch(() => []),
      getMerchants().catch(() => []),
      getDocs(collection(db, 'users')).then(snap => snap.docs.map(d => ({ id: d.id, ...d.data() }))).catch(() => []),
    ]).then(([rList, mList, uList]) => {
      setRidersList(rList || []);
      setMerchantsList(mList || []);
      setUsersList(uList || []);
    });

    // 2. Real-time Orders Listener
    let unsubscribeOrders = () => {};
    try {
      unsubscribeOrders = listenToActiveOrders((orders) => {
        setRawOrders(orders || []);
        setLoading(false);
      });
    } catch (err) {
      console.error('[AdminReports] Subscription error:', err);
      setError(err?.message || 'Failed to initialize real-time report listener.');
      setLoading(false);
    }

    // 3. Real-time Referrals Listener
    let unsubscribeReferrals = () => {};
    try {
      unsubscribeReferrals = listenToAllReferrals((refs) => {
        setReferralsList(refs || []);
      });
    } catch (err) {
      console.warn('[AdminReports] Referrals listener notice:', err?.message);
    }

    return () => {
      try {
        unsubscribeOrders();
        unsubscribeReferrals();
      } catch (e) {}
    };
  }, []);

  // Filtered Orders Dataset
  const filteredOrders = useMemo(() => {
    return applyReportFilters(rawOrders, {
      dateRange,
      customStart: customStart ? new Date(customStart) : null,
      customEnd: customEnd ? new Date(customEnd) : null,
      service: selectedService,
      paymentMethod,
      paymentStatus,
      searchQuery,
    });
  }, [rawOrders, dateRange, customStart, customEnd, selectedService, paymentMethod, paymentStatus, searchQuery]);

  // Aggregated Realtime Metrics
  const overview = useMemo(() => calculateExecutiveOverview(filteredOrders, {
    merchants: merchantsList,
    riders: ridersList,
    users: usersList,
  }), [filteredOrders, merchantsList, ridersList, usersList]);

  const operational = useMemo(() => calculateOperationalMetrics(filteredOrders), [filteredOrders]);
  const serviceBreakdown = useMemo(() => calculateServiceBreakdown(filteredOrders), [filteredOrders]);
  const revenueBreakdown = useMemo(() => calculateRevenueBreakdown(filteredOrders), [filteredOrders]);
  const timeTrend = useMemo(() => calculateTimeSeriesTrend(filteredOrders, 7), [filteredOrders]);
  const riderReport = useMemo(() => calculateRiderPerformanceReport(filteredOrders, ridersList), [filteredOrders, ridersList]);
  const merchantReport = useMemo(() => calculateMerchantPerformanceReport(filteredOrders, merchantsList, merchantSortBy), [filteredOrders, merchantsList, merchantSortBy]);
  const customerReport = useMemo(() => calculateCustomerActivityReport(filteredOrders), [filteredOrders]);

  // Reset pagination on filter or tab change
  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, dateRange, selectedService, paymentMethod, paymentStatus, searchQuery]);

  // Date Range Label Helper
  const activeDateBounds = useMemo(() => {
    return getDateRangeBounds(dateRange, customStart, customEnd);
  }, [dateRange, customStart, customEnd]);

  // Safe pagination helper
  const paginate = (items) => {
    const start = (currentPage - 1) * itemsPerPage;
    return items.slice(start, start + itemsPerPage);
  };

  // Mask sensitive customer phone
  const maskPhone = (phone) => {
    if (!phone || phone.length < 5) return 'Protected';
    const visible = phone.slice(0, 3);
    return `${visible}*****`;
  };

  // Handle Export CSV
  const handleExportCsv = useCallback(() => {
    setIsExporting(true);
    try {
      let exportType = 'orders';
      let exportDataset = filteredOrders;

      if (activeTab === 'services') {
        exportType = 'services';
        exportDataset = Object.entries(serviceBreakdown).map(([k, v]) => ({ key: k, ...v }));
      } else if (activeTab === 'merchants') {
        exportType = 'merchants';
        exportDataset = merchantReport;
      } else if (activeTab === 'riders') {
        exportType = 'riders';
        exportDataset = riderReport;
      } else if (activeTab === 'customers') {
        exportType = 'customers';
        exportDataset = customerReport;
      }

      const csvString = generateReportCsv(exportType, exportDataset, {
        dateRange,
        service: selectedService,
      });

      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        const fileName = `NammaMayur_${exportType}_report_${new Date().toISOString().slice(0, 10)}.csv`;
        link.setAttribute('download', fileName);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
        Toast.success(`Exported ${exportDataset.length} rows to CSV!`);
      } else {
        Toast.success(`Report prepared for ${exportDataset.length} rows.`);
      }
    } catch (err) {
      console.error('[Export CSV error]:', err);
      Toast.error('Failed to export CSV.');
    } finally {
      setIsExporting(false);
    }
  }, [activeTab, filteredOrders, serviceBreakdown, merchantReport, riderReport, customerReport, dateRange, selectedService]);

  return (
    <View style={styles.container}>
      {/* Header */}
      <SafeAreaView edges={['top']} style={styles.headerSafe}>
        <View style={styles.header}>
          <TouchableOpacity
            onPress={() => safeGoBack(router, '/(tabs)')}
            style={styles.backBtn}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            id="admin-reports-back-btn"
          >
            <Ionicons name="arrow-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>

          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text style={styles.brandingSub}>NammaMayur Administration</Text>
              <View style={styles.liveIndicator}>
                <View style={styles.liveDot} />
                <Text style={styles.liveText}>REALTIME</Text>
              </View>
            </View>
            <Text style={styles.headerTitle}>Business Reports & Analytics</Text>
          </View>

          <TouchableOpacity
            onPress={handleExportCsv}
            disabled={isExporting || (filteredOrders.length === 0 && activeTab !== 'services')}
            style={[styles.exportBtn, filteredOrders.length === 0 && activeTab !== 'services' && { opacity: 0.5 }]}
            id="admin-reports-export-btn"
            accessibilityLabel="Export Report Data as CSV"
          >
            <LinearGradient colors={[Colors.primary, Colors.primaryDark]} style={styles.exportBtnInner} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }}>
              <Ionicons name="download-outline" size={16} color="#fff" />
              <Text style={styles.exportBtnText}>{isExporting ? 'Exporting...' : 'Export CSV'}</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* Date Range Selector Bar */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dateSelectorContainer}>
          {[
            { id: DATE_RANGES.TODAY, label: 'Today' },
            { id: DATE_RANGES.YESTERDAY, label: 'Yesterday' },
            { id: DATE_RANGES.LAST_7_DAYS, label: 'Last 7 Days' },
            { id: DATE_RANGES.LAST_30_DAYS, label: 'Last 30 Days' },
            { id: DATE_RANGES.THIS_MONTH, label: 'This Month' },
            { id: DATE_RANGES.CUSTOM, label: 'Custom Range' },
          ].map((d) => (
            <TouchableOpacity
              key={d.id}
              onPress={() => {
                setDateRange(d.id);
                if (d.id === DATE_RANGES.CUSTOM) {
                  setShowCustomDateModal(!showCustomDateModal);
                } else {
                  setShowCustomDateModal(false);
                }
              }}
              style={[styles.dateChip, dateRange === d.id && styles.dateChipActive]}
              id={`date-filter-${d.id}`}
            >
              <Text style={[styles.dateChipText, dateRange === d.id && styles.dateChipTextActive]}>
                {d.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* Custom Date Range Inline Inputs */}
        {dateRange === DATE_RANGES.CUSTOM && (
          <View style={styles.customDateBox}>
            <View style={styles.customDateInputWrap}>
              <Text style={styles.customDateLabel}>Start Date:</Text>
              <TextInput
                style={styles.customDateInput}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={customStart}
                onChangeText={setCustomStart}
                id="custom-date-start-input"
              />
            </View>
            <View style={styles.customDateInputWrap}>
              <Text style={styles.customDateLabel}>End Date:</Text>
              <TextInput
                style={styles.customDateInput}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="rgba(255,255,255,0.4)"
                value={customEnd}
                onChangeText={setCustomEnd}
                id="custom-date-end-input"
              />
            </View>
          </View>
        )}

        {/* Service Filters Bar */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.serviceFilterContainer}>
          {[
            { id: REPORT_SERVICES.ALL, label: 'All Services' },
            { id: REPORT_SERVICES.FOOD_ORDER, label: '🍔 Food Delivery' },
            { id: REPORT_SERVICES.SHOP_ORDER, label: '🛍️ Local Shops' },
            { id: REPORT_SERVICES.GROCERY_REQUEST, label: '🛒 Grocery' },
            { id: REPORT_SERVICES.MEAT_AND_EGGS, label: '🥩 Chicken & Mutton' },
            { id: REPORT_SERVICES.RIDE_BOOKING, label: '🚕 Taxi & Rides' },
            { id: REPORT_SERVICES.PICKUP_DROP, label: '📦 Pickup & Drop' },
          ].map((s) => (
            <TouchableOpacity
              key={s.id}
              onPress={() => setSelectedService(s.id)}
              style={[styles.serviceChip, selectedService === s.id && styles.serviceChipActive]}
              id={`service-filter-${s.id}`}
            >
              <Text style={[styles.serviceChipText, selectedService === s.id && styles.serviceChipTextActive]}>
                {s.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </SafeAreaView>

      {/* Navigation Sub-Tabs */}
      <View style={styles.tabsNavWrapper}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsNavContent}>
          {REPORT_TABS.map((tab) => (
            <TouchableOpacity
              key={tab.id}
              onPress={() => setActiveTab(tab.id)}
              style={[styles.tabButton, activeTab === tab.id && styles.tabButtonActive]}
              id={`report-tab-${tab.id}`}
            >
              <Ionicons
                name={tab.icon}
                size={16}
                color={activeTab === tab.id ? Colors.primary : 'rgba(255,255,255,0.6)'}
              />
              <Text style={[styles.tabButtonText, activeTab === tab.id && styles.tabButtonTextActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Main Content Area */}
      {loading ? (
        <View style={styles.centerLoading}>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.loadingText}>Loading live business reports from Firestore...</Text>
        </View>
      ) : error ? (
        <View style={styles.errorBox}>
          <Ionicons name="alert-circle-outline" size={48} color={Colors.error} />
          <Text style={styles.errorTitle}>Unable to load reports</Text>
          <Text style={styles.errorSub}>{error}</Text>
          <TouchableOpacity
            onPress={() => {
              setLoading(true);
              setError(null);
            }}
            style={styles.retryBtn}
          >
            <Text style={styles.retryBtnText}>Retry Connection</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {/* Active Period & Summary Banner */}
          <View style={styles.periodBanner}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
              <Ionicons name="calendar-outline" size={16} color={Colors.primary} />
              <Text style={styles.periodBannerText}>
                Period: <Text style={{ color: '#fff', fontWeight: 'bold' }}>{activeDateBounds.label}</Text>
                {' • '}
                Service: <Text style={{ color: '#fff', fontWeight: 'bold' }}>{SERVICE_DISPLAY_NAMES[selectedService] || selectedService}</Text>
              </Text>
            </View>
            <Text style={styles.periodCountBadge}>{filteredOrders.length} records</Text>
          </View>

          {/* Genuine Empty State Check for filtered dataset */}
          {filteredOrders.length === 0 && activeTab !== 'merchants' && activeTab !== 'riders' && (
            <View style={styles.emptyNoticeBox}>
              <Ionicons name="information-circle-outline" size={32} color="rgba(255,255,255,0.4)" />
              <Text style={styles.emptyNoticeTitle}>No business data available</Text>
              <Text style={styles.emptyNoticeSub}>No order transactions recorded for this period.</Text>
            </View>
          )}

          {/* TAB 1: EXECUTIVE OVERVIEW */}
          {activeTab === 'overview' && (
            <View style={styles.tabSection}>
              {/* Primary 13-KPI Grid */}
              <View style={styles.kpiGrid}>
                {/* Orders KPIs */}
                <LinearGradient colors={['#3B82F6', '#1D4ED8']} style={styles.kpiCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View style={styles.kpiIconWrap}>
                    <Ionicons name="receipt" size={18} color="#fff" />
                  </View>
                  <Text style={styles.kpiValue}>{overview.totalOrders}</Text>
                  <Text style={styles.kpiLabel}>Total Orders</Text>
                  <Text style={styles.kpiSub}>{overview.completedOrders} completed • {overview.cancelledOrders} cancelled</Text>
                </LinearGradient>

                <LinearGradient colors={['#10B981', '#059669']} style={styles.kpiCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View style={styles.kpiIconWrap}>
                    <Ionicons name="checkmark-circle" size={18} color="#fff" />
                  </View>
                  <Text style={styles.kpiValue}>{overview.completedOrders}</Text>
                  <Text style={styles.kpiLabel}>Completed Orders</Text>
                  <Text style={styles.kpiSub}>{overview.completionRate}% completion rate</Text>
                </LinearGradient>

                <LinearGradient colors={['#F59E0B', '#D97706']} style={styles.kpiCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View style={styles.kpiIconWrap}>
                    <Ionicons name="time" size={18} color="#fff" />
                  </View>
                  <Text style={styles.kpiValue}>{overview.pendingOrders}</Text>
                  <Text style={styles.kpiLabel}>Pending Orders</Text>
                  <Text style={styles.kpiSub}>Active operations in queue</Text>
                </LinearGradient>

                <LinearGradient colors={['#EF4444', '#B91C1C']} style={styles.kpiCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View style={styles.kpiIconWrap}>
                    <Ionicons name="close-circle" size={18} color="#fff" />
                  </View>
                  <Text style={styles.kpiValue}>{overview.cancelledOrders}</Text>
                  <Text style={styles.kpiLabel}>Cancelled Orders</Text>
                  <Text style={styles.kpiSub}>{overview.cancellationRate}% cancellation rate</Text>
                </LinearGradient>

                {/* Financial KPIs */}
                <LinearGradient colors={['#10B981', '#047857']} style={styles.kpiCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View style={styles.kpiIconWrap}>
                    <Ionicons name="cash" size={18} color="#fff" />
                  </View>
                  <Text style={styles.kpiValue}>₹{overview.totalRevenue.toLocaleString()}</Text>
                  <Text style={styles.kpiLabel}>Total Revenue (Gross)</Text>
                  <Text style={styles.kpiSub}>Avg Order Value: ₹{overview.avgOrderValue}</Text>
                </LinearGradient>

                <LinearGradient colors={['#6366F1', '#4338CA']} style={styles.kpiCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View style={styles.kpiIconWrap}>
                    <Ionicons name="bicycle" size={18} color="#fff" />
                  </View>
                  <Text style={styles.kpiValue}>₹{overview.deliveryRevenue.toLocaleString()}</Text>
                  <Text style={styles.kpiLabel}>Delivery Revenue</Text>
                  <Text style={styles.kpiSub}>Distance & delivery fees</Text>
                </LinearGradient>

                <LinearGradient colors={['#8B5CF6', '#6D28D9']} style={styles.kpiCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View style={styles.kpiIconWrap}>
                    <Ionicons name="briefcase" size={18} color="#fff" />
                  </View>
                  <Text style={styles.kpiValue}>₹{overview.platformFees.toLocaleString()}</Text>
                  <Text style={styles.kpiLabel}>Platform Fees</Text>
                  <Text style={styles.kpiSub}>Convenience & platform service fees</Text>
                </LinearGradient>

                <LinearGradient colors={['#06B6D4', '#0891B2']} style={styles.kpiCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View style={styles.kpiIconWrap}>
                    <Ionicons name="calculator" size={18} color="#fff" />
                  </View>
                  <Text style={styles.kpiValue}>₹{overview.taxes.toLocaleString()}</Text>
                  <Text style={styles.kpiLabel}>GST / Taxes</Text>
                  <Text style={styles.kpiSub}>Tax collected from customer bills</Text>
                </LinearGradient>

                <LinearGradient colors={['#EC4899', '#BE185D']} style={styles.kpiCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View style={styles.kpiIconWrap}>
                    <Ionicons name="pricetag" size={18} color="#fff" />
                  </View>
                  <Text style={styles.kpiValue}>₹{overview.discounts.toLocaleString()}</Text>
                  <Text style={styles.kpiLabel}>Discounts Granted</Text>
                  <Text style={styles.kpiSub}>Promotional coupons & offers</Text>
                </LinearGradient>

                <LinearGradient colors={['#14B8A6', '#0F766E']} style={styles.kpiCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View style={styles.kpiIconWrap}>
                    <Ionicons name="wallet" size={18} color="#fff" />
                  </View>
                  <Text style={styles.kpiValue}>₹{overview.netRevenue.toLocaleString()}</Text>
                  <Text style={styles.kpiLabel}>Net Platform Revenue</Text>
                  <Text style={styles.kpiSub}>Commission + platform service fees</Text>
                </LinearGradient>

                {/* Ecosystem Entities */}
                <View style={styles.entityCard}>
                  <Text style={[styles.kpiValue, { color: '#38BDF8' }]}>{overview.activeMerchants}</Text>
                  <Text style={styles.kpiLabel}>Active Merchants</Text>
                  <Text style={styles.kpiSub}>Registered stores & restaurants</Text>
                </View>

                <View style={styles.entityCard}>
                  <Text style={[styles.kpiValue, { color: '#10B981' }]}>{overview.activeRiders}</Text>
                  <Text style={styles.kpiLabel}>Active Riders</Text>
                  <Text style={styles.kpiSub}>Fleet delivery partners</Text>
                </View>

                <View style={styles.entityCard}>
                  <Text style={[styles.kpiValue, { color: '#F59E0B' }]}>{overview.registeredCustomers}</Text>
                  <Text style={styles.kpiLabel}>Registered Customers</Text>
                  <Text style={styles.kpiSub}>Active customer user accounts</Text>
                </View>
              </View>

              {/* Operational Realtime Status Grid */}
              <View style={styles.sectionBox}>
                <Text style={styles.sectionBoxTitle}>⚡ Real-Time Operational Pipeline</Text>
                <View style={styles.opGrid}>
                  <View style={[styles.opCard, { borderColor: 'rgba(245, 158, 11, 0.4)' }]}>
                    <Text style={[styles.opCount, { color: '#F59E0B' }]}>{operational.awaitingReview || 0}</Text>
                    <Text style={styles.opLabel}>Awaiting Review</Text>
                  </View>
                  <View style={[styles.opCard, { borderColor: 'rgba(59, 130, 246, 0.4)' }]}>
                    <Text style={[styles.opCount, { color: '#3B82F6' }]}>{operational.preparing || 0}</Text>
                    <Text style={styles.opLabel}>Preparing / Kitchen</Text>
                  </View>
                  <View style={[styles.opCard, { borderColor: 'rgba(139, 92, 246, 0.4)' }]}>
                    <Text style={[styles.opCount, { color: '#8B5CF6' }]}>{operational.readyForPickup || 0}</Text>
                    <Text style={styles.opLabel}>Ready for Pickup</Text>
                  </View>
                  <View style={[styles.opCard, { borderColor: 'rgba(16, 185, 129, 0.4)' }]}>
                    <Text style={[styles.opCount, { color: '#10B981' }]}>{operational.outForDelivery || 0}</Text>
                    <Text style={styles.opLabel}>Out for Delivery</Text>
                  </View>
                  <View style={[styles.opCard, { borderColor: 'rgba(239, 68, 68, 0.4)' }]}>
                    <Text style={[styles.opCount, { color: '#EF4444' }]}>{operational.cancelled || 0}</Text>
                    <Text style={styles.opLabel}>Cancelled</Text>
                  </View>
                </View>
              </View>
            </View>
          )}

          {/* TAB 2: SERVICE-WISE REPORTS */}
          {activeTab === 'services' && (
            <View style={styles.tabSection}>
              <View style={styles.sectionBox}>
                <Text style={styles.sectionBoxTitle}>📊 Service Performance Breakdown (All 6 Services)</Text>
                
                <View style={styles.servicesGrid}>
                  {[
                    { key: 'FOOD_ORDER', name: 'Food Delivery', icon: 'fast-food', color: '#FF6B35' },
                    { key: 'SHOP_ORDER', name: 'Local Shops', icon: 'bag-handle', color: '#38BDF8' },
                    { key: 'GROCERY_REQUEST', name: 'Grocery & Shopper', icon: 'cart', color: '#10B981' },
                    { key: 'MEAT_AND_EGGS', name: 'Chicken & Mutton', icon: 'restaurant', color: '#EF4444' },
                    { key: 'RIDE_BOOKING', name: 'Taxi & Rides', icon: 'car', color: '#F59E0B' },
                    { key: 'PICKUP_DROP', name: 'Pickup & Drop', icon: 'cube', color: '#8B5CF6' },
                  ].map((svc) => {
                    const data = serviceBreakdown[svc.key] || {};
                    return (
                      <View key={svc.key} style={styles.serviceDetailCard}>
                        <View style={styles.serviceHeaderRow}>
                          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                            <View style={[styles.serviceIconWrap, { backgroundColor: `${svc.color}20` }]}>
                              <Ionicons name={svc.icon} size={18} color={svc.color} />
                            </View>
                            <Text style={styles.serviceCardTitle}>{svc.name}</Text>
                          </View>
                          <Text style={[styles.serviceSalesHeader, { color: svc.color }]}>₹{(data.grossSales || 0).toLocaleString()}</Text>
                        </View>

                        <View style={styles.serviceMetricsGrid}>
                          <View style={styles.serviceMetricBox}>
                            <Text style={styles.serviceMetricLabel}>Orders</Text>
                            <Text style={styles.serviceMetricValue}>{data.orders || 0}</Text>
                          </View>
                          <View style={styles.serviceMetricBox}>
                            <Text style={styles.serviceMetricLabel}>Completed</Text>
                            <Text style={[styles.serviceMetricValue, { color: '#10B981' }]}>{data.completed || 0}</Text>
                          </View>
                          <View style={styles.serviceMetricBox}>
                            <Text style={styles.serviceMetricLabel}>Cancelled</Text>
                            <Text style={[styles.serviceMetricValue, { color: '#EF4444' }]}>{data.cancelled || 0}</Text>
                          </View>
                          <View style={styles.serviceMetricBox}>
                            <Text style={styles.serviceMetricLabel}>Discounts</Text>
                            <Text style={[styles.serviceMetricValue, { color: '#EC4899' }]}>- ₹{data.discounts || 0}</Text>
                          </View>
                          <View style={styles.serviceMetricBox}>
                            <Text style={styles.serviceMetricLabel}>Delivery Fees</Text>
                            <Text style={styles.serviceMetricValue}>+ ₹{data.deliveryCharges || 0}</Text>
                          </View>
                          <View style={styles.serviceMetricBox}>
                            <Text style={styles.serviceMetricLabel}>Platform Fees</Text>
                            <Text style={styles.serviceMetricValue}>+ ₹{data.platformFees || 0}</Text>
                          </View>
                          <View style={styles.serviceMetricBox}>
                            <Text style={styles.serviceMetricLabel}>GST / Taxes</Text>
                            <Text style={styles.serviceMetricValue}>+ ₹{data.taxes || 0}</Text>
                          </View>
                          <View style={styles.serviceMetricBox}>
                            <Text style={styles.serviceMetricLabel}>Net Revenue</Text>
                            <Text style={[styles.serviceMetricValue, { color: '#38BDF8' }]}>₹{data.netRevenue || 0}</Text>
                          </View>
                        </View>
                      </View>
                    );
                  })}
                </View>
              </View>
            </View>
          )}

          {/* TAB 3: REVENUE BREAKDOWN */}
          {activeTab === 'revenue' && (
            <View style={styles.tabSection}>
              <View style={styles.sectionBox}>
                <Text style={styles.sectionBoxTitle}>💰 Authoritative Revenue Waterfall Breakdown</Text>
                <Text style={styles.waterfallNotice}>
                  Derived from locked historical billing snapshots recorded at order creation time.
                </Text>

                <View style={styles.waterfallContainer}>
                  <View style={styles.waterfallStep}>
                    <View style={styles.waterfallBadge}>
                      <Text style={styles.waterfallBadgeText}>1</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.waterfallLabel}>Gross Order Value</Text>
                      <Text style={styles.waterfallSub}>Base item total & unadjusted fare</Text>
                    </View>
                    <Text style={[styles.waterfallVal, { color: '#fff' }]}>₹{revenueBreakdown.grossOrderValue.toLocaleString()}</Text>
                  </View>

                  <View style={styles.waterfallStep}>
                    <View style={[styles.waterfallBadge, { backgroundColor: 'rgba(236, 72, 153, 0.2)' }]}>
                      <Text style={[styles.waterfallBadgeText, { color: '#EC4899' }]}>-</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.waterfallLabel}>Promotional Discounts Granted</Text>
                      <Text style={styles.waterfallSub}>Coupon deductions funded or absorbed</Text>
                    </View>
                    <Text style={[styles.waterfallVal, { color: '#EC4899' }]}>- ₹{revenueBreakdown.discounts.toLocaleString()}</Text>
                  </View>

                  <View style={styles.waterfallStep}>
                    <View style={[styles.waterfallBadge, { backgroundColor: 'rgba(99, 102, 241, 0.2)' }]}>
                      <Text style={[styles.waterfallBadgeText, { color: '#6366F1' }]}>+</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.waterfallLabel}>Delivery / Distance Charges</Text>
                      <Text style={styles.waterfallSub}>Collected for rider fulfillment</Text>
                    </View>
                    <Text style={[styles.waterfallVal, { color: '#6366F1' }]}>+ ₹{revenueBreakdown.deliveryCharges.toLocaleString()}</Text>
                  </View>

                  <View style={styles.waterfallStep}>
                    <View style={[styles.waterfallBadge, { backgroundColor: 'rgba(139, 92, 246, 0.2)' }]}>
                      <Text style={[styles.waterfallBadgeText, { color: '#8B5CF6' }]}>+</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.waterfallLabel}>Platform & Convenience Fees</Text>
                      <Text style={styles.waterfallSub}>Platform software service fee</Text>
                    </View>
                    <Text style={[styles.waterfallVal, { color: '#8B5CF6' }]}>+ ₹{revenueBreakdown.platformFees.toLocaleString()}</Text>
                  </View>

                  <View style={styles.waterfallStep}>
                    <View style={[styles.waterfallBadge, { backgroundColor: 'rgba(245, 158, 11, 0.2)' }]}>
                      <Text style={[styles.waterfallBadgeText, { color: '#F59E0B' }]}>+</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.waterfallLabel}>Packaging Charges</Text>
                      <Text style={styles.waterfallSub}>Restaurant/merchant container fees</Text>
                    </View>
                    <Text style={[styles.waterfallVal, { color: '#F59E0B' }]}>+ ₹{revenueBreakdown.packagingCharges.toLocaleString()}</Text>
                  </View>

                  <View style={styles.waterfallStep}>
                    <View style={[styles.waterfallBadge, { backgroundColor: 'rgba(6, 182, 212, 0.2)' }]}>
                      <Text style={[styles.waterfallBadgeText, { color: '#06B6D4' }]}>+</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.waterfallLabel}>GST / Government Taxes</Text>
                      <Text style={styles.waterfallSub}>Authoritative statutory tax collection</Text>
                    </View>
                    <Text style={[styles.waterfallVal, { color: '#06B6D4' }]}>+ ₹{revenueBreakdown.taxes.toLocaleString()}</Text>
                  </View>

                  <View style={styles.waterfallDivider} />

                  <View style={styles.waterfallTotalBox}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.waterfallTotalTitle}>Net / Total Collected Amount</Text>
                      <Text style={styles.waterfallTotalSub}>Actual payable amount received from completed orders</Text>
                    </View>
                    <Text style={styles.waterfallTotalAmount}>₹{revenueBreakdown.netCollectedAmount.toLocaleString()}</Text>
                  </View>
                </View>
              </View>
            </View>
          )}

          {/* TAB: REFERRALS & REWARDS */}
          {activeTab === 'referrals' && (
            <View style={styles.tabSection}>
              {/* Referrals KPI Summary Grid */}
              <View style={styles.kpiGrid}>
                <LinearGradient colors={['#3B82F6', '#1D4ED8']} style={styles.kpiCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View style={styles.kpiIconWrap}>
                    <Ionicons name="gift" size={18} color="#fff" />
                  </View>
                  <Text style={styles.kpiValue}>{referralsList.length}</Text>
                  <Text style={styles.kpiLabel}>Total Referrals</Text>
                  <Text style={styles.kpiSub}>Customer referral relationships</Text>
                </LinearGradient>

                <LinearGradient colors={['#F59E0B', '#D97706']} style={styles.kpiCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View style={styles.kpiIconWrap}>
                    <Ionicons name="time" size={18} color="#fff" />
                  </View>
                  <Text style={styles.kpiValue}>{referralsList.filter(r => r.status !== 'completed' && r.referrerRewardStatus !== 'credited').length}</Text>
                  <Text style={styles.kpiLabel}>First Order Pending</Text>
                  <Text style={styles.kpiSub}>Registered • Awaiting order</Text>
                </LinearGradient>

                <LinearGradient colors={['#10B981', '#059669']} style={styles.kpiCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View style={styles.kpiIconWrap}>
                    <Ionicons name="checkmark-circle" size={18} color="#fff" />
                  </View>
                  <Text style={styles.kpiValue}>{referralsList.filter(r => r.status === 'completed' || r.referrerRewardStatus === 'credited').length}</Text>
                  <Text style={styles.kpiLabel}>Completed & Rewarded</Text>
                  <Text style={styles.kpiSub}>First order completed</Text>
                </LinearGradient>

                <LinearGradient colors={['#10B981', '#047857']} style={styles.kpiCard} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}>
                  <View style={styles.kpiIconWrap}>
                    <Ionicons name="wallet" size={18} color="#fff" />
                  </View>
                  <Text style={styles.kpiValue}>
                    ₹{(referralsList.filter(r => r.status === 'completed' || r.referrerRewardStatus === 'credited').length * 100).toLocaleString()}
                  </Text>
                  <Text style={styles.kpiLabel}>Total Rewards Credited</Text>
                  <Text style={styles.kpiSub}>₹50 Referrer + ₹50 Friend</Text>
                </LinearGradient>
              </View>

              {/* Referrals Ledger Table */}
              <View style={styles.sectionBox}>
                <Text style={styles.sectionBoxTitle}>🎁 Customer Referral Ledger ({referralsList.length})</Text>

                {referralsList.length === 0 ? (
                  <View style={styles.emptyTableBox}>
                    <Text style={styles.emptyTableText}>No referral attributions created yet.</Text>
                  </View>
                ) : (
                  <View style={styles.tableWrap}>
                    {paginate(referralsList).map((r) => {
                      const isDone = r.status === 'completed' || r.referrerRewardStatus === 'credited';
                      return (
                        <View key={r.id || r.referralId} style={styles.partnerRowCard}>
                          <View style={{ flex: 2 }}>
                            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                              <Text style={[styles.partnerName, { color: '#38BDF8', letterSpacing: 0.5 }]}>
                                {r.referralCode}
                              </Text>
                              <View style={[styles.statusPill, { backgroundColor: isDone ? 'rgba(16,185,129,0.15)' : 'rgba(245,158,11,0.15)' }]}>
                                <Text style={[styles.statusPillText, { color: isDone ? '#10B981' : '#F59E0B' }]}>
                                  {isDone ? 'Completed' : 'Order Pending'}
                                </Text>
                              </View>
                            </View>
                            <Text style={styles.partnerSub}>
                              Referrer: <Text style={{ color: '#fff' }}>{r.referrerName || 'Customer'}</Text> ({maskPhone(r.referrerPhone)})
                            </Text>
                            <Text style={styles.partnerSub}>
                              Referred: <Text style={{ color: '#fff' }}>{r.referredName || 'Friend'}</Text> ({maskPhone(r.referredPhone)})
                            </Text>
                            {r.firstEligibleOrderId && (
                              <Text style={[styles.partnerSub, { color: '#38BDF8' }]}>
                                Qualifying Order: #{r.firstEligibleOrderId}
                              </Text>
                            )}
                          </View>
                          <View style={{ flex: 1, alignItems: 'flex-end' }}>
                            <Text style={[styles.partnerMetricVal, { color: isDone ? '#10B981' : '#F59E0B' }]}>
                              {isDone ? '₹50 + ₹50' : '₹50 Pending'}
                            </Text>
                            <Text style={styles.partnerMetricLabel}>
                              {isDone ? 'Credited' : 'Pending First Order'}
                            </Text>
                            <Text style={[styles.partnerSub, { marginTop: 4, fontSize: 9 }]}>
                              {r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-IN') : ''}
                            </Text>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                )}
              </View>
            </View>
          )}

          {/* TAB 4: MERCHANT PERFORMANCE */}
          {activeTab === 'merchants' && (
            <View style={styles.tabSection}>
              {/* Sort Selector Bar */}
              <View style={styles.sortBar}>
                <Text style={styles.sortBarLabel}>Sort By:</Text>
                {[
                  { id: 'sales', label: 'Highest Sales' },
                  { id: 'orders', label: 'Most Orders' },
                  { id: 'aov', label: 'Highest AOV' },
                  { id: 'cancellations', label: 'Most Cancellations' },
                ].map((s) => (
                  <TouchableOpacity
                    key={s.id}
                    onPress={() => setMerchantSortBy(s.id)}
                    style={[styles.sortChip, merchantSortBy === s.id && styles.sortChipActive]}
                    id={`sort-merchant-${s.id}`}
                  >
                    <Text style={[styles.sortChipText, merchantSortBy === s.id && styles.sortChipTextActive]}>
                      {s.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <View style={styles.sectionBox}>
                <Text style={styles.sectionBoxTitle}>🏪 Merchant Performance Ledger ({merchantReport.length})</Text>

                {merchantReport.length === 0 ? (
                  <View style={styles.emptyTableBox}>
                    <Text style={styles.emptyTableText}>No merchant order activity found for this period.</Text>
                  </View>
                ) : (
                  <View style={styles.tableWrap}>
                    {paginate(merchantReport).map((m) => (
                      <TouchableOpacity
                        key={m.merchantId}
                        style={styles.merchantCard}
                        onPress={() => {
                          router.push('/(tabs)/merchants');
                          Toast.info(`Viewing merchant: ${m.merchantName}`);
                        }}
                        activeOpacity={0.7}
                      >
                        <View style={styles.merchantCardTop}>
                          <View style={{ flex: 1 }}>
                            <Text style={styles.merchantName}>{m.merchantName}</Text>
                            <Text style={styles.merchantCategory}>Category: {m.category}</Text>
                          </View>
                          <View style={{ alignItems: 'flex-end' }}>
                            <Text style={styles.merchantSales}>₹{m.grossSales.toLocaleString()}</Text>
                            <Text style={styles.merchantSalesLabel}>Gross Sales</Text>
                          </View>
                        </View>

                        <View style={styles.merchantMetricsRow}>
                          <View style={styles.merchantMetricItem}>
                            <Text style={styles.merchantMetricVal}>{m.ordersCount}</Text>
                            <Text style={styles.merchantMetricLbl}>Orders</Text>
                          </View>
                          <View style={styles.merchantMetricItem}>
                            <Text style={[styles.merchantMetricVal, { color: '#10B981' }]}>{m.completedCount}</Text>
                            <Text style={styles.merchantMetricLbl}>Completed</Text>
                          </View>
                          <View style={styles.merchantMetricItem}>
                            <Text style={[styles.merchantMetricVal, { color: '#EF4444' }]}>{m.cancelledCount}</Text>
                            <Text style={styles.merchantMetricLbl}>Cancelled</Text>
                          </View>
                          <View style={styles.merchantMetricItem}>
                            <Text style={styles.merchantMetricVal}>₹{m.avgOrderValue}</Text>
                            <Text style={styles.merchantMetricLbl}>Avg Order Value</Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                    ))}

                    {/* Pagination */}
                    {merchantReport.length > itemsPerPage && (
                      <View style={styles.paginationRow}>
                        <TouchableOpacity
                          onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
                          disabled={currentPage === 1}
                          style={[styles.pageBtn, currentPage === 1 && { opacity: 0.4 }]}
                        >
                          <Ionicons name="chevron-back" size={16} color="#fff" />
                          <Text style={styles.pageBtnText}>Previous</Text>
                        </TouchableOpacity>

                        <Text style={styles.pageIndicator}>
                          Page {currentPage} of {Math.ceil(merchantReport.length / itemsPerPage)}
                        </Text>

                        <TouchableOpacity
                          onPress={() => setCurrentPage((p) => Math.min(Math.ceil(merchantReport.length / itemsPerPage), p + 1))}
                          disabled={currentPage >= Math.ceil(merchantReport.length / itemsPerPage)}
                          style={[styles.pageBtn, currentPage >= Math.ceil(merchantReport.length / itemsPerPage) && { opacity: 0.4 }]}
                        >
                          <Text style={styles.pageBtnText}>Next</Text>
                          <Ionicons name="chevron-forward" size={16} color="#fff" />
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                )}
              </View>
            </View>
          )}

          {/* TAB 5: ORDER ANALYTICS */}
          {activeTab === 'analytics' && (
            <View style={styles.tabSection}>
              {/* Operational Ratios */}
              <View style={styles.kpiGrid}>
                <View style={styles.ratioCard}>
                  <Text style={[styles.ratioValue, { color: '#10B981' }]}>{overview.completionRate}%</Text>
                  <Text style={styles.ratioLabel}>Completion Rate</Text>
                </View>
                <View style={styles.ratioCard}>
                  <Text style={[styles.ratioValue, { color: '#EF4444' }]}>{overview.cancellationRate}%</Text>
                  <Text style={styles.ratioLabel}>Cancellation Rate</Text>
                </View>
                <View style={styles.ratioCard}>
                  <Text style={[styles.ratioValue, { color: '#38BDF8' }]}>₹{overview.avgOrderValue}</Text>
                  <Text style={styles.ratioLabel}>Average Order Value</Text>
                </View>
              </View>

              {/* Orders by Day */}
              <View style={styles.sectionBox}>
                <Text style={styles.sectionBoxTitle}>📅 Orders by Day (Last 7 Days Trend)</Text>
                <View style={styles.timeTrendContainer}>
                  {timeTrend.map((t) => (
                    <View key={t.key} style={styles.timeTrendRow}>
                      <View style={{ width: 90 }}>
                        <Text style={styles.timeTrendDate}>{t.label}</Text>
                      </View>
                      <View style={styles.timeTrendBarWrap}>
                        <View
                          style={[
                            styles.timeTrendBar,
                            {
                              width: `${Math.min(100, (t.orders / Math.max(1, ...timeTrend.map(x => x.orders))) * 100)}%`
                            }
                          ]}
                        />
                      </View>
                      <View style={{ width: 80, alignItems: 'flex-end' }}>
                        <Text style={styles.timeTrendCount}>{t.orders} orders</Text>
                        <Text style={styles.timeTrendRev}>₹{t.revenue.toLocaleString()}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              </View>

              {/* Orders by Status */}
              <View style={styles.sectionBox}>
                <Text style={styles.sectionBoxTitle}>🏷️ Orders by Operational Status</Text>
                <View style={styles.statusBreakdownGrid}>
                  <View style={styles.statusCard}>
                    <Text style={[styles.statusCardVal, { color: '#10B981' }]}>{overview.completedOrders}</Text>
                    <Text style={styles.statusCardLbl}>Delivered / Completed</Text>
                  </View>
                  <View style={styles.statusCard}>
                    <Text style={[styles.statusCardVal, { color: '#F59E0B' }]}>{operational.preparing || 0}</Text>
                    <Text style={styles.statusCardLbl}>In Preparation</Text>
                  </View>
                  <View style={styles.statusCard}>
                    <Text style={[styles.statusCardVal, { color: '#3B82F6' }]}>{operational.outForDelivery || 0}</Text>
                    <Text style={styles.statusCardLbl}>Out for Delivery</Text>
                  </View>
                  <View style={styles.statusCard}>
                    <Text style={[styles.statusCardVal, { color: '#EF4444' }]}>{overview.cancelledOrders}</Text>
                    <Text style={styles.statusCardLbl}>Cancelled / Rejected</Text>
                  </View>
                </View>
              </View>
            </View>
          )}

          {/* TAB 6: ORDERS LEDGER */}
          {activeTab === 'orders' && (
            <View style={styles.tabSection}>
              {/* Search Bar */}
              <View style={styles.searchBarWrap}>
                <Ionicons name="search" size={18} color="rgba(255,255,255,0.4)" />
                <TextInput
                  style={styles.searchInput}
                  placeholder="Search by Order ID, Customer, Merchant, Rider..."
                  placeholderTextColor="rgba(255,255,255,0.4)"
                  value={searchQuery}
                  onChangeText={setSearchQuery}
                  id="admin-reports-search-input"
                />
                {searchQuery ? (
                  <TouchableOpacity onPress={() => setSearchQuery('')}>
                    <Ionicons name="close-circle" size={18} color="rgba(255,255,255,0.4)" />
                  </TouchableOpacity>
                ) : null}
              </View>

              {/* Orders Table */}
              <View style={styles.sectionBox}>
                <Text style={styles.sectionBoxTitle}>📋 Orders Ledger ({filteredOrders.length})</Text>

                {filteredOrders.length === 0 ? (
                  <View style={styles.emptyTableBox}>
                    <Ionicons name="document-text-outline" size={40} color="rgba(255,255,255,0.3)" />
                    <Text style={styles.emptyTableText}>No orders match the selected filters.</Text>
                  </View>
                ) : (
                  <>
                    <View style={styles.tableWrap}>
                      {paginate(filteredOrders).map((o) => {
                        const sType = resolveOrderServiceType(o);
                        const isDelivered = o.status === 'delivered' || o.status === 'completed';
                        const isCanc = o.status === 'cancelled' || o.status === 'rejected';

                        return (
                          <View key={o.id || o.orderId} style={styles.orderRowCard}>
                            <View style={styles.orderRowTop}>
                              <View>
                                <Text style={styles.orderRowId}>{o.orderId || o.id}</Text>
                                <Text style={styles.orderRowService}>{SERVICE_DISPLAY_NAMES[sType] || sType}</Text>
                              </View>
                              <View style={{ alignItems: 'flex-end' }}>
                                <Text style={styles.orderRowAmount}>₹{o.totalAmount || o.confirmedPrice || o.billingSnapshot?.grandTotal || 0}</Text>
                                <View style={[styles.statusBadge, isDelivered ? styles.badgeSuccess : isCanc ? styles.badgeError : styles.badgeWarning]}>
                                  <Text style={styles.statusBadgeText}>{o.status || 'placed'}</Text>
                                </View>
                              </View>
                            </View>

                            <View style={styles.orderRowDetails}>
                              <Text style={styles.orderRowDetailText}>👤 {o.customerName || 'Customer'} (📱 {maskPhone(o.customerPhone)})</Text>
                              <Text style={styles.orderRowDetailText}>🏪 {o.merchantName || o.restaurantName || '-'}</Text>
                              <Text style={styles.orderRowDetailText}>🛵 {o.riderName || o.driverName || 'Unassigned'}</Text>
                              <Text style={styles.orderRowDetailText}>💳 {o.paymentMethod || 'COD'} • {o.paymentStatus || 'pending'}</Text>
                            </View>
                          </View>
                        );
                      })}
                    </View>

                    {/* Pagination */}
                    {filteredOrders.length > itemsPerPage && (
                      <View style={styles.paginationRow}>
                        <TouchableOpacity
                          onPress={() => setCurrentPage((p) => Math.max(1, p - 1))}
                          disabled={currentPage === 1}
                          style={[styles.pageBtn, currentPage === 1 && { opacity: 0.4 }]}
                        >
                          <Ionicons name="chevron-back" size={16} color="#fff" />
                          <Text style={styles.pageBtnText}>Previous</Text>
                        </TouchableOpacity>

                        <Text style={styles.pageIndicator}>
                          Page {currentPage} of {Math.ceil(filteredOrders.length / itemsPerPage)}
                        </Text>

                        <TouchableOpacity
                          onPress={() => setCurrentPage((p) => Math.min(Math.ceil(filteredOrders.length / itemsPerPage), p + 1))}
                          disabled={currentPage >= Math.ceil(filteredOrders.length / itemsPerPage)}
                          style={[styles.pageBtn, currentPage >= Math.ceil(filteredOrders.length / itemsPerPage) && { opacity: 0.4 }]}
                        >
                          <Text style={styles.pageBtnText}>Next</Text>
                          <Ionicons name="chevron-forward" size={16} color="#fff" />
                        </TouchableOpacity>
                      </View>
                    )}
                  </>
                )}
              </View>
            </View>
          )}

          {/* TAB 7: RIDER FLEET */}
          {activeTab === 'riders' && (
            <View style={styles.tabSection}>
              <View style={styles.sectionBox}>
                <Text style={styles.sectionBoxTitle}>🛵 Rider Fleet Performance ({riderReport.length})</Text>
                {riderReport.length === 0 ? (
                  <View style={styles.emptyTableBox}>
                    <Text style={styles.emptyTableText}>No rider trip activity found for this period.</Text>
                  </View>
                ) : (
                  <View style={styles.tableWrap}>
                    {paginate(riderReport).map((r) => (
                      <View key={r.riderId} style={styles.partnerRowCard}>
                        <View style={{ flex: 2 }}>
                          <Text style={styles.partnerName}>{r.riderName}</Text>
                          <Text style={styles.partnerSub}>📱 {r.riderPhone} • {r.vehicleType}</Text>
                        </View>
                        <View style={{ flex: 1, alignItems: 'center' }}>
                          <Text style={styles.partnerMetricVal}>{r.deliveredCount} / {r.assignedCount}</Text>
                          <Text style={styles.partnerMetricLabel}>Completed ({r.completionRate}%)</Text>
                        </View>
                        <View style={{ flex: 1, alignItems: 'flex-end' }}>
                          <Text style={[styles.partnerMetricVal, { color: '#10B981' }]}>₹{r.earnings.toLocaleString()}</Text>
                          <Text style={styles.partnerMetricLabel}>Earnings</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </View>
          )}

          {/* TAB 8: CUSTOMERS */}
          {activeTab === 'customers' && (
            <View style={styles.tabSection}>
              <View style={styles.sectionBox}>
                <Text style={styles.sectionBoxTitle}>👥 Customer Activity & Frequency ({customerReport.length})</Text>
                {customerReport.length === 0 ? (
                  <View style={styles.emptyTableBox}>
                    <Text style={styles.emptyTableText}>No customer activity recorded for this period.</Text>
                  </View>
                ) : (
                  <View style={styles.tableWrap}>
                    {paginate(customerReport).map((c) => (
                      <View key={c.customerId} style={styles.partnerRowCard}>
                        <View style={{ flex: 2 }}>
                          <Text style={styles.partnerName}>{c.customerName}</Text>
                          <Text style={styles.partnerSub}>📱 {maskPhone(c.customerPhone)} • {SERVICE_DISPLAY_NAMES[c.favoriteService] || 'Service'}</Text>
                        </View>
                        <View style={{ flex: 1, alignItems: 'center' }}>
                          <Text style={styles.partnerMetricVal}>{c.completedOrders} orders</Text>
                          <Text style={styles.partnerMetricLabel}>Avg: ₹{c.avgOrderValue}</Text>
                        </View>
                        <View style={{ flex: 1, alignItems: 'flex-end' }}>
                          <Text style={[styles.partnerMetricVal, { color: '#10B981' }]}>₹{c.totalSpent.toLocaleString()}</Text>
                          <Text style={styles.partnerMetricLabel}>Total Spent</Text>
                        </View>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            </View>
          )}

          <View style={{ height: 100 }} />
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F0F23' },
  headerSafe: { backgroundColor: '#1A1A2E', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.08)' },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: Spacing.base, paddingVertical: Spacing.sm, gap: 10 },
  backBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.06)' },
  brandingSub: { color: Colors.primary, fontFamily: FontFamily.semiBold, fontSize: 10, letterSpacing: 0.5 },
  headerTitle: { fontFamily: FontFamily.bold, fontSize: FontSize.base, color: '#fff' },
  liveIndicator: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(16,185,129,0.15)', paddingHorizontal: 5, paddingVertical: 2, borderRadius: 4 },
  liveDot: { width: 4, height: 4, borderRadius: 2, backgroundColor: '#10B981' },
  liveText: { color: '#10B981', fontFamily: FontFamily.bold, fontSize: 8 },

  exportBtn: { borderRadius: BorderRadius.md, overflow: 'hidden' },
  exportBtnInner: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8 },
  exportBtnText: { color: '#fff', fontFamily: FontFamily.semiBold, fontSize: FontSize.xs },

  dateSelectorContainer: { paddingHorizontal: Spacing.base, paddingVertical: 6, gap: 8 },
  dateChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: BorderRadius.full, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)' },
  dateChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  dateChipText: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.medium, fontSize: FontSize.xs },
  dateChipTextActive: { color: '#fff', fontWeight: 'bold' },

  customDateBox: { flexDirection: 'row', paddingHorizontal: Spacing.base, paddingBottom: 8, gap: 10 },
  customDateInputWrap: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: BorderRadius.sm, paddingHorizontal: 8, height: 36, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  customDateLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 10, fontFamily: FontFamily.medium, marginRight: 6 },
  customDateInput: { flex: 1, color: '#fff', fontSize: 11, fontFamily: FontFamily.regular },

  serviceFilterContainer: { paddingHorizontal: Spacing.base, paddingBottom: 8, gap: 8 },
  serviceChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: BorderRadius.md, backgroundColor: 'rgba(255,255,255,0.05)' },
  serviceChipActive: { backgroundColor: 'rgba(56, 189, 248, 0.2)', borderWidth: 1, borderColor: '#38BDF8' },
  serviceChipText: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.medium, fontSize: 11 },
  serviceChipTextActive: { color: '#38BDF8', fontWeight: 'bold' },

  tabsNavWrapper: { backgroundColor: '#131326', borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  tabsNavContent: { paddingHorizontal: Spacing.base, gap: 6, paddingVertical: 6 },
  tabButton: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: BorderRadius.md },
  tabButtonActive: { backgroundColor: 'rgba(255,107,53,0.12)' },
  tabButtonText: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.medium, fontSize: FontSize.xs },
  tabButtonTextActive: { color: Colors.primary, fontWeight: 'bold' },

  content: { padding: Spacing.base, gap: Spacing.base, paddingBottom: 100 },
  centerLoading: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 40, gap: 12 },
  loadingText: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.medium, fontSize: FontSize.sm },
  errorBox: { margin: Spacing.base, padding: 30, backgroundColor: '#1A1A2E', borderRadius: BorderRadius.lg, alignItems: 'center', gap: 10 },
  errorTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.base },
  errorSub: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.regular, fontSize: FontSize.xs, textAlign: 'center' },
  retryBtn: { marginTop: 10, backgroundColor: Colors.primary, paddingHorizontal: 20, paddingVertical: 10, borderRadius: BorderRadius.md },
  retryBtnText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.xs },

  periodBanner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#1A1A2E', padding: 12, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  periodBannerText: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.regular, fontSize: FontSize.xs },
  periodCountBadge: { backgroundColor: 'rgba(56, 189, 248, 0.15)', color: '#38BDF8', paddingHorizontal: 8, paddingVertical: 3, borderRadius: BorderRadius.full, fontSize: 10, fontFamily: FontFamily.bold },

  emptyNoticeBox: { padding: 24, backgroundColor: '#1A1A2E', borderRadius: BorderRadius.lg, alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  emptyNoticeTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  emptyNoticeSub: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: FontSize.xs, textAlign: 'center' },

  tabSection: { gap: Spacing.base },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  kpiCard: { flex: 1, minWidth: '47%', borderRadius: BorderRadius.lg, padding: 14, gap: 4 },
  kpiIconWrap: { width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  kpiValue: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.xl },
  kpiLabel: { color: 'rgba(255,255,255,0.9)', fontFamily: FontFamily.medium, fontSize: FontSize.xs },
  kpiSub: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.regular, fontSize: 10, marginTop: 2 },

  entityCard: { flex: 1, minWidth: '30%', backgroundColor: '#1A1A2E', borderRadius: BorderRadius.lg, padding: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)', gap: 4 },

  sectionBox: { backgroundColor: '#1A1A2E', borderRadius: BorderRadius.lg, padding: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)', gap: 12 },
  sectionBoxTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.sm },

  opGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  opCard: { flex: 1, minWidth: '28%', backgroundColor: 'rgba(255,255,255,0.02)', padding: 10, borderRadius: BorderRadius.md, borderWidth: 1, alignItems: 'center' },
  opCount: { fontFamily: FontFamily.bold, fontSize: FontSize.lg },
  opLabel: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.regular, fontSize: 10, marginTop: 2, textAlign: 'center' },

  servicesGrid: { gap: 12 },
  serviceDetailCard: { backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: BorderRadius.md, padding: 12, gap: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  serviceHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  serviceIconWrap: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  serviceCardTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  serviceSalesHeader: { fontFamily: FontFamily.bold, fontSize: FontSize.base },
  serviceMetricsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  serviceMetricBox: { flex: 1, minWidth: '22%', backgroundColor: 'rgba(255,255,255,0.03)', padding: 8, borderRadius: BorderRadius.sm, alignItems: 'center' },
  serviceMetricLabel: { color: 'rgba(255,255,255,0.5)', fontSize: 9, fontFamily: FontFamily.regular },
  serviceMetricValue: { color: '#fff', fontSize: 11, fontFamily: FontFamily.bold, marginTop: 2 },

  waterfallNotice: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: 11 },
  waterfallContainer: { gap: 10 },
  waterfallStep: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 },
  waterfallBadge: { width: 24, height: 24, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
  waterfallBadgeText: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 11 },
  waterfallLabel: { color: '#fff', fontFamily: FontFamily.semiBold, fontSize: FontSize.xs },
  waterfallSub: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 10 },
  waterfallVal: { fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  waterfallDivider: { height: 1, backgroundColor: 'rgba(255,255,255,0.08)', marginVertical: 4 },
  waterfallTotalBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(16, 185, 129, 0.12)', padding: 12, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.3)' },
  waterfallTotalTitle: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  waterfallTotalSub: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.regular, fontSize: 10 },
  waterfallTotalAmount: { color: '#10B981', fontFamily: FontFamily.bold, fontSize: FontSize.lg },

  sortBar: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  sortBarLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 11, fontFamily: FontFamily.medium },
  sortChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: BorderRadius.full, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)' },
  sortChipActive: { backgroundColor: 'rgba(56, 189, 248, 0.2)', borderColor: '#38BDF8' },
  sortChipText: { color: 'rgba(255,255,255,0.6)', fontSize: 10, fontFamily: FontFamily.medium },
  sortChipTextActive: { color: '#38BDF8', fontWeight: 'bold' },

  merchantCard: { backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: BorderRadius.md, padding: 12, gap: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)' },
  merchantCardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  merchantName: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.xs },
  merchantCategory: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: 10, marginTop: 1 },
  merchantSales: { color: '#38BDF8', fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  merchantSalesLabel: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 9 },
  merchantMetricsRow: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: 'rgba(255,255,255,0.03)', padding: 8, borderRadius: BorderRadius.sm },
  merchantMetricItem: { alignItems: 'center' },
  merchantMetricVal: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 11 },
  merchantMetricLbl: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 9, marginTop: 1 },

  ratioCard: { flex: 1, minWidth: '30%', backgroundColor: '#1A1A2E', borderRadius: BorderRadius.lg, padding: 14, borderWidth: 1, borderColor: 'rgba(255,255,255,0.06)', alignItems: 'center', gap: 4 },
  ratioValue: { fontFamily: FontFamily.bold, fontSize: FontSize.xl },
  ratioLabel: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.medium, fontSize: 10, textAlign: 'center' },

  timeTrendContainer: { gap: 8 },
  timeTrendRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  timeTrendDate: { color: 'rgba(255,255,255,0.7)', fontFamily: FontFamily.regular, fontSize: 10 },
  timeTrendBarWrap: { flex: 1, height: 12, backgroundColor: 'rgba(255,255,255,0.05)', borderRadius: 6, overflow: 'hidden' },
  timeTrendBar: { height: '100%', backgroundColor: Colors.primary, borderRadius: 6 },
  timeTrendCount: { color: '#fff', fontFamily: FontFamily.bold, fontSize: 10 },
  timeTrendRev: { color: '#10B981', fontFamily: FontFamily.regular, fontSize: 9 },

  statusBreakdownGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statusCard: { flex: 1, minWidth: '45%', backgroundColor: 'rgba(255,255,255,0.02)', padding: 10, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.04)', alignItems: 'center' },
  statusCardVal: { fontFamily: FontFamily.bold, fontSize: FontSize.lg },
  statusCardLbl: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.regular, fontSize: 10, marginTop: 2 },

  searchBarWrap: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#1A1A2E', borderRadius: BorderRadius.md, paddingHorizontal: 12, height: 42, gap: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  searchInput: { flex: 1, color: '#fff', fontFamily: FontFamily.regular, fontSize: FontSize.xs },

  tableWrap: { gap: 8 },
  orderRowCard: { backgroundColor: 'rgba(255,255,255,0.02)', borderRadius: BorderRadius.md, padding: 12, gap: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.04)' },
  orderRowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  orderRowId: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.xs },
  orderRowService: { color: '#38BDF8', fontFamily: FontFamily.medium, fontSize: 10, marginTop: 1 },
  orderRowAmount: { color: '#10B981', fontFamily: FontFamily.bold, fontSize: FontSize.sm },
  statusBadge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: BorderRadius.full, marginTop: 3 },
  badgeSuccess: { backgroundColor: 'rgba(16,185,129,0.2)' },
  badgeWarning: { backgroundColor: 'rgba(245,158,11,0.2)' },
  badgeError: { backgroundColor: 'rgba(239,68,68,0.2)' },
  statusBadgeText: { color: '#fff', fontSize: 9, fontFamily: FontFamily.bold },
  orderRowDetails: { gap: 3 },
  orderRowDetailText: { color: 'rgba(255,255,255,0.6)', fontFamily: FontFamily.regular, fontSize: 10 },

  partnerRowCard: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.02)', padding: 10, borderRadius: BorderRadius.md, borderWidth: 1, borderColor: 'rgba(255,255,255,0.04)' },
  partnerName: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.xs },
  partnerSub: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: 10, marginTop: 2 },
  partnerMetricVal: { color: '#fff', fontFamily: FontFamily.bold, fontSize: FontSize.xs },
  partnerMetricLabel: { color: 'rgba(255,255,255,0.4)', fontFamily: FontFamily.regular, fontSize: 9, marginTop: 1 },

  emptyTableBox: { padding: 30, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyTableText: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.medium, fontSize: FontSize.xs, textAlign: 'center' },

  paginationRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 8 },
  pageBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 6, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: BorderRadius.sm },
  pageBtnText: { color: '#fff', fontFamily: FontFamily.medium, fontSize: 11 },
  pageIndicator: { color: 'rgba(255,255,255,0.5)', fontFamily: FontFamily.regular, fontSize: 11 },
});
