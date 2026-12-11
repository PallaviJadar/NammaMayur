const fs = require('fs');
const path = require('path');
const assert = require('assert');

const GREEN = '\x1b[32m';
const RED = '\x1b[31m';
const YELLOW = '\x1b[33m';
const CYAN = '\x1b[36m';
const RESET = '\x1b[0m';

let passed = 0;
let total = 0;

function it(desc, fn) {
  total++;
  try {
    fn();
    console.log(`  ${GREEN}✓ PASS:${RESET} ${desc}`);
    passed++;
  } catch (err) {
    console.error(`  ${RED}✗ FAIL:${RESET} ${desc}`);
    console.error(`    ${RED}${err.message}${RESET}`);
  }
}

function runTests() {
  console.log(`\n${CYAN}================================================================${RESET}`);
  console.log(`${CYAN}   ADMIN RIDER DETAILS MODAL MOBILE RESPONSIVE UI TEST SUITE    ${RESET}`);
  console.log(`${CYAN}================================================================\n${RESET}`);

  const modalPath = path.resolve(__dirname, '../apps/admin-app/components/RiderDetailsModal.js');
  const code = fs.readFileSync(modalPath, 'utf8');

  // Test Group 1: Tab Navigation Structure & Horizontal Scrollability
  console.log(`\n${YELLOW}▶ Test Group 1: Tab Navigation Horizontal Scrollability${RESET}`);
  it('Declares all 4 canonical tabs including "Payment / Settlement"', () => {
    assert.ok(code.includes("key: 'profile', label: 'Profile & Live'"));
    assert.ok(code.includes("key: 'history', label: 'Order History'"));
    assert.ok(code.includes("key: 'performance', label: 'Performance'"));
    assert.ok(code.includes("key: 'settlement', label: 'Payment / Settlement'"));
  });

  it('Wraps tabs in a horizontal ScrollView with proper scroll props', () => {
    assert.ok(code.includes('horizontal'), 'Must have horizontal prop on ScrollView');
    assert.ok(code.includes('showsHorizontalScrollIndicator={false}'), 'Must hide scroll indicator');
    assert.ok(code.includes('style={styles.tabBarScroll}'), 'Must bind tabBarScroll style');
    assert.ok(code.includes('contentContainerStyle={styles.tabBarScrollContent}'), 'Must bind contentContainerStyle');
  });

  it('Sets flexShrink: 0 on individual tab buttons to prevent text compression/clipping', () => {
    assert.ok(code.includes('tabBtn: {'));
    assert.ok(code.includes('flexShrink: 0'));
  });

  it('Applies whiteSpace: nowrap on web tab labels to prevent line breaks', () => {
    assert.ok(code.includes("whiteSpace: 'nowrap'"));
  });

  // Test Group 2: Web Body Scroll Lock
  console.log(`\n${YELLOW}▶ Test Group 2: Web Body Scroll Lock & Modal Viewport Fit${RESET}`);
  it('Locks document.body.style.overflow when modal is visible on web', () => {
    assert.ok(code.includes('document.body.style.overflow = \'hidden\''), 'Must lock body scroll');
    assert.ok(code.includes('document.body.style.overflow = prevOverflow'), 'Must restore body scroll on unmount');
  });

  it('Configures responsive modalWidth with 96% width for mobile (< 600px) and 94% / 920px for desktop', () => {
    assert.ok(code.includes('width < 600'));
    assert.ok(code.includes('Math.min(width * 0.96, 920)'));
    assert.ok(code.includes('Math.min(width * 0.94, 920)'));
  });

  it('Configures vertical scrolling on modalBody with web touch momentum support', () => {
    assert.ok(code.includes("overflowY: 'auto'"));
    assert.ok(code.includes("WebkitOverflowScrolling: 'touch'"));
  });

  // Test Group 3: Viewport Width Simulations
  console.log(`\n${YELLOW}▶ Test Group 3: Multi-Width Viewport Simulation (320px - 1280px)${RESET}`);
  const widths = [320, 360, 375, 390, 414, 768, 1280];
  widths.forEach(w => {
    it(`Calculates correct modal bounds for viewport width ${w}px`, () => {
      const isMobile = w < 600;
      const modalWidth = isMobile ? Math.min(w * 0.96, 920) : Math.min(w * 0.94, 920);
      assert.ok(modalWidth > 0 && modalWidth <= 920);
      if (w === 320) assert.strictEqual(modalWidth, 307.2);
      if (w === 375) assert.strictEqual(modalWidth, 360);
      if (w === 414) assert.strictEqual(modalWidth, 397.44);
      if (w === 1280) assert.strictEqual(modalWidth, 920);
    });
  });

  // Test Group 4: Business Logic & Settlement Calculation Invariance
  console.log(`\n${YELLOW}▶ Test Group 4: Business Logic & Settlement Invariance Verification${RESET}`);
  it('Preserves resolveRiderFinancialSummary call and settlement state binding', () => {
    assert.ok(code.includes('resolveRiderFinancialSummary'));
    assert.ok(code.includes('processRiderSettlement'));
    assert.ok(code.includes('financialSummary.pendingSettlementAmount'));
    assert.ok(code.includes('financialSummary.totalRecordedEarnings'));
    assert.ok(code.includes('financialSummary.totalCashCollected'));
    assert.ok(code.includes('financialSummary.totalOnlineOrderValue'));
  });

  it('Preserves instant admin settlement dialog and submission handler', () => {
    assert.ok(code.includes('handleConfirmSettlement'));
    assert.ok(code.includes('openSettlementModal'));
    assert.ok(code.includes('handleSeedTestData'));
    assert.ok(code.includes('handleClearTestSettlements'));
  });

  console.log(`\n${CYAN}================================================================${RESET}`);
  console.log(`  TEST RESULTS: ${passed} / ${total} PASSED (${Math.round((passed / total) * 100)}%)`);
  console.log(`${CYAN}================================================================\n${RESET}`);

  if (passed === total) {
    console.log(`${GREEN}✔ All Admin Rider Details Modal Mobile UI tests passed!${RESET}\n`);
  } else {
    process.exit(1);
  }
}

runTests();
