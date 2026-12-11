import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Platform,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { auth } from '@fooddelivery/shared/firebaseConfig';
import { Toast } from '../../components/ui/Toast';
import {
  listenToRiderFinancials,
  PAYOUT_STATUS
} from '@fooddelivery/shared/services/riderSettlementService';

import { Colors as ThemeColors, FontFamily, FontSize, Spacing, BorderRadius, Shadow } from '../../constants/theme';

const Colors = {
  ...ThemeColors,
  accent: '#38BDF8',
  purple: '#A855F7',
};

const FF = FontFamily;
const FS = FontSize;

export default function EarningsScreen() {
  const [financials, setFinancials] = useState({
    totalRecordedEarnings: 0,
    totalSettledAmount: 0,
    pendingSettlementAmount: 0,
    totalCashCollected: 0,
    totalOnlineOrderValue: 0,
    todayEarnings: 0,
    tripsWithRecordedPayout: 0,
    transactions: [],
    settlementHistory: [],
  });

  useEffect(() => {
    const currentUid = auth.currentUser?.uid || 'rider_1';
    const unsub = listenToRiderFinancials(currentUid, (summary) => {
      if (summary) {
        setFinancials(summary);
      }
    });
    return () => {
      if (unsub) unsub();
    };
  }, []);

  const {
    totalRecordedEarnings,
    totalSettledAmount,
    pendingSettlementAmount,
    totalCashCollected,
    todayEarnings,
    tripsWithRecordedPayout,
    transactions,
    settlementHistory,
  } = financials;

  return (
    <View style={styles.container}>
      <SafeAreaView edges={['top']} style={{ backgroundColor: '#1A1A2E' }}>
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>My Earnings & Payouts</Text>
            <Text style={styles.headerSub}>Live balance and settlement tracking</Text>
          </View>
          <TouchableOpacity
            onPress={() => Toast.info('⚡ Payouts are settled directly by Admin to your registered UPI / Bank account on demand.')}
            style={styles.infoPill}
          >
            <Ionicons name="information-circle-outline" size={16} color="#38BDF8" />
            <Text style={styles.infoPillText}>Payout Policy</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Main Balance Hero Card */}
        <LinearGradient
          colors={[Colors.primary, Colors.primaryDark]}
          style={styles.balanceCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <Text style={styles.balanceLabel}>Total Recorded Earnings</Text>
          <Text style={styles.balanceValue}>₹{totalRecordedEarnings.toLocaleString()}</Text>

          <View style={styles.balanceRow}>
            <View style={styles.balanceItem}>
              <Text style={styles.balanceItemLabel}>Pending Payout</Text>
              <Text style={[styles.balanceItemValue, { color: '#FEF08A' }]}>
                ₹{pendingSettlementAmount.toLocaleString()}
              </Text>
            </View>
            <View style={styles.balanceSep} />
            <View style={styles.balanceItem}>
              <Text style={styles.balanceItemLabel}>Settled / Disbursed</Text>
              <Text style={[styles.balanceItemValue, { color: '#BBF7D0' }]}>
                ₹{totalSettledAmount.toLocaleString()}
              </Text>
            </View>
            <View style={styles.balanceSep} />
            <View style={styles.balanceItem}>
              <Text style={styles.balanceItemLabel}>Today's Earnings</Text>
              <Text style={styles.balanceItemValue}>₹{todayEarnings.toLocaleString()}</Text>
            </View>
          </View>
        </LinearGradient>

        {/* 2 Mini Summary Cards */}
        <View style={styles.miniCardsRow}>
          <View style={[styles.miniCard, { backgroundColor: 'rgba(168,85,247,0.12)', borderColor: 'rgba(168,85,247,0.3)' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="cash-outline" size={16} color="#C084FC" />
              <Text style={styles.miniCardTitle}>Cash Collected (COD)</Text>
            </View>
            <Text style={[styles.miniCardVal, { color: '#C084FC' }]}>₹{totalCashCollected.toLocaleString()}</Text>
            <Text style={styles.miniCardSub}>Customer cash kept by you</Text>
          </View>

          <View style={[styles.miniCard, { backgroundColor: 'rgba(56,189,248,0.12)', borderColor: 'rgba(56,189,248,0.3)' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="bicycle-outline" size={16} color="#38BDF8" />
              <Text style={styles.miniCardTitle}>Completed Trips</Text>
            </View>
            <Text style={[styles.miniCardVal, { color: '#38BDF8' }]}>{tripsWithRecordedPayout}</Text>
            <Text style={styles.miniCardSub}>Trips with payout recorded</Text>
          </View>
        </View>

        {/* Settlement Batches Section */}
        {settlementHistory.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>🏦 Recent Admin Disbursements</Text>
            <View style={styles.settlementList}>
              {settlementHistory.map((st, idx) => (
                <View key={st.id || idx} style={styles.settlementItem}>
                  <View style={styles.settlementLeft}>
                    <View style={styles.settlementIdRow}>
                      <Text style={styles.settlementIdText}>{st.id}</Text>
                      <View style={styles.settlementMethodBadge}>
                        <Text style={styles.settlementMethodText}>{st.paymentMethod || 'UPI'}</Text>
                      </View>
                    </View>
                    <Text style={styles.settlementDateText}>
                      {st.createdAt ? new Date(st.createdAt).toLocaleDateString() : 'Recent'}
                      {st.reference ? ` • Ref: ${st.reference}` : ''}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.settlementAmt}>+₹{Number(st.amount || 0).toLocaleString()}</Text>
                    <View style={styles.settledBadge}>
                      <Text style={styles.settledBadgeText}>PAID</Text>
                    </View>
                  </View>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Trip-Level Payout Breakdown */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>💰 Trip-Level Payouts</Text>
          {transactions.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name="wallet-outline" size={40} color="rgba(255,255,255,0.3)" />
              <Text style={styles.emptyText}>No completed trip payouts recorded yet.</Text>
              <Text style={styles.emptySub}>Completed delivery and ride trips will reflect here in real-time.</Text>
            </View>
          ) : (
            transactions.map((item, idx) => {
              const isSettled = item.payoutStatus === PAYOUT_STATUS.SETTLED;
              const isCash = item.isCash;

              return (
                <View key={item.id || idx} style={styles.txItem}>
                  <View style={[styles.txIcon, { backgroundColor: isSettled ? 'rgba(76,175,80,0.15)' : 'rgba(245,158,11,0.15)' }]}>
                    <Ionicons
                      name={isSettled ? "checkmark-circle" : "time-outline"}
                      size={20}
                      color={isSettled ? Colors.success : Colors.warning}
                    />
                  </View>
                  <View style={styles.txInfo}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.txDesc}>Trip #{item.id ? String(item.id).slice(-8).toUpperCase() : idx}</Text>
                      <View style={styles.serviceBadge}>
                        <Text style={styles.serviceBadgeText}>{item.service}</Text>
                      </View>
                      <View style={[styles.paymentBadge, isCash ? styles.cashBadge : styles.onlineBadge]}>
                        <Text style={[styles.paymentBadgeText, { color: isCash ? '#4ADE80' : '#60A5FA' }]}>
                          {isCash ? 'Cash' : 'Online'}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.txTime}>
                      {item.date ? new Date(item.date).toLocaleString() : 'Date N/A'} • Order Total: ₹{item.orderTotal || 0}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.txAmtCredit}>+₹{item.payout || 0}</Text>
                    <View style={[styles.txStatusPill, { backgroundColor: isSettled ? 'rgba(76,175,80,0.15)' : 'rgba(245,158,11,0.15)' }]}>
                      <Text style={[styles.txStatusText, { color: isSettled ? Colors.success : Colors.warning }]}>
                        {isSettled ? 'SETTLED' : 'PENDING'}
                      </Text>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F0F23' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  headerTitle: { color: '#fff', fontSize: FS.lg, fontFamily: FF.bold },
  headerSub: { color: 'rgba(255,255,255,0.5)', fontSize: FS.xs, fontFamily: FF.regular, marginTop: 1 },
  infoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(56,189,248,0.12)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.25)',
  },
  infoPillText: { color: '#38BDF8', fontSize: FS.xs, fontFamily: FF.medium },

  // Hero Card
  balanceCard: {
    margin: 16,
    borderRadius: 20,
    padding: 20,
    ...Platform.select({
      web: { boxShadow: '0 10px 25px rgba(255, 107, 53, 0.25)' },
      default: { elevation: 6 },
    }),
  },
  balanceLabel: { color: 'rgba(255,255,255,0.85)', fontSize: FS.sm, fontFamily: FF.medium },
  balanceValue: { color: '#fff', fontSize: FS['3xl'], fontFamily: FF.extraBold, marginVertical: 6 },
  balanceRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.2)',
    paddingTop: 14,
    marginTop: 4,
  },
  balanceItem: { flex: 1, alignItems: 'center' },
  balanceItemLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 10, fontFamily: FF.regular },
  balanceItemValue: { color: '#fff', fontSize: FS.md, fontFamily: FF.bold, marginTop: 2 },
  balanceSep: { width: 1, backgroundColor: 'rgba(255,255,255,0.2)' },

  // Mini Cards
  miniCardsRow: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    gap: 12,
    marginBottom: 8,
  },
  miniCard: {
    flex: 1,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
  },
  miniCardTitle: {
    fontFamily: FontFamily?.medium || FF.medium,
    fontSize: 10,
    color: 'rgba(255,255,255,0.7)',
  },
  miniCardVal: {
    fontFamily: FF.extraBold,
    fontSize: FS.lg,
    marginVertical: 4,
  },
  miniCardSub: {
    fontFamily: FF.regular,
    fontSize: 9,
    color: 'rgba(255,255,255,0.4)',
  },

  // Sections
  section: { paddingHorizontal: 16, marginTop: 16 },
  sectionTitle: { color: '#fff', fontSize: FS.sm, fontFamily: FF.bold, marginBottom: 10, letterSpacing: 0.3 },

  // Settlements
  settlementList: { gap: 8 },
  settlementItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#16172E',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  settlementLeft: { flex: 1 },
  settlementIdRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  settlementIdText: { color: '#38BDF8', fontSize: FS.xs, fontFamily: FF.bold },
  settlementMethodBadge: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  settlementMethodText: { color: '#fff', fontSize: 9, fontFamily: FF.bold },
  settlementDateText: { color: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: FF.regular, marginTop: 2 },
  settlementAmt: { color: '#38BDF8', fontSize: FS.md, fontFamily: FF.bold },
  settledBadge: {
    backgroundColor: 'rgba(56,189,248,0.15)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    marginTop: 2,
  },
  settledBadgeText: { color: '#38BDF8', fontSize: 8, fontFamily: FF.bold },

  // Transactions
  txItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16172E',
    borderRadius: 12,
    padding: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.06)',
  },
  txIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', marginRight: 10 },
  txInfo: { flex: 1 },
  txDesc: { color: '#fff', fontSize: FS.xs, fontFamily: FF.bold },
  serviceBadge: {
    backgroundColor: 'rgba(96,165,250,0.15)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  serviceBadgeText: { color: '#60A5FA', fontSize: 8, fontFamily: FF.bold },
  paymentBadge: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  cashBadge: { backgroundColor: 'rgba(74,222,128,0.12)' },
  onlineBadge: { backgroundColor: 'rgba(96,165,250,0.12)' },
  paymentBadgeText: { fontSize: 8, fontFamily: FF.bold },
  txTime: { color: 'rgba(255,255,255,0.4)', fontSize: 10, fontFamily: FF.regular, marginTop: 2 },
  txAmtCredit: { color: Colors.success, fontSize: FS.sm, fontFamily: FF.bold },
  txStatusPill: {
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
    marginTop: 2,
  },
  txStatusText: { fontSize: 8, fontFamily: FF.bold },

  // Empty State
  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 32 },
  emptyText: { color: 'rgba(255,255,255,0.6)', fontSize: FS.sm, fontFamily: FF.medium, marginTop: 8 },
  emptySub: { color: 'rgba(255,255,255,0.4)', fontSize: FS.xs, fontFamily: FF.regular, marginTop: 2, textAlign: 'center' },
});
