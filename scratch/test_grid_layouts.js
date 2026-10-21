import assert from 'assert';
import {
  DESKTOP_CONFIGS,
  getRowConfiguration,
  calculateTileDimensions,
  getAvatarSizeForTileHeight,
} from '../frontend/src/utils/gridLayout.js';

console.log('====================================================');
console.log('TESTING VIDEO MEETING GRID LAYOUTS (2 to 15 users)');
console.log('====================================================\n');

// Expected Desktop Specifications:
const EXPECTED_DESKTOP = {
  2: [2],
  3: [3],
  4: [2, 2],
  5: [3, 2],
  6: [3, 3],
  7: [3, 2, 2],
  8: [4, 4],
  9: [3, 3, 3],
  10: [4, 3, 3],
  11: [4, 4, 3],
  12: [4, 4, 4],
  13: [4, 3, 3, 3],
  14: [4, 4, 3, 3],
  15: [5, 5, 5],
};

let passedTests = 0;
let totalTests = 0;

function test(description, fn) {
  totalTests++;
  try {
    fn();
    console.log(`  ✓ ${description}`);
    passedTests++;
  } catch (err) {
    console.error(`  ✗ ${description}`);
    console.error(`    Error: ${err.message}`);
  }
}

// 1. DESKTOP EXACT LAYOUT SPECIFICATIONS (2 to 15 users)
console.log('--- 1. Desktop Layout Verification (1920x1080) ---');
for (let n = 2; n <= 15; n++) {
  test(`Desktop count ${n} users: matches exact layout ${JSON.stringify(EXPECTED_DESKTOP[n])}`, () => {
    const config = getRowConfiguration(n, 1920, 1080);
    assert.deepStrictEqual(config, EXPECTED_DESKTOP[n]);
    const sum = config.reduce((a, b) => a + b, 0);
    assert.strictEqual(sum, n, `Total tiles in rows must equal ${n}`);
  });
}

// 2. DIMENSION FITTING & OVERFLOW TESTS (Desktop 1920x1080, 1366x768, 1280x800)
console.log('\n--- 2. Desktop Tile Sizing & Screen Boundary Tests ---');
const desktopViewports = [
  { name: '1080p FHD (1920x1080)', w: 1920, h: 920 },
  { name: 'Laptop HD (1366x768)', w: 1366, h: 620 },
  { name: 'MacBook 13 (1280x800)', w: 1280, h: 660 },
];

for (const vp of desktopViewports) {
  for (let n = 2; n <= 15; n++) {
    test(`${vp.name} - ${n} users fits container without scroll`, () => {
      const config = getRowConfiguration(n, vp.w, vp.h);
      const dims = calculateTileDimensions({
        containerWidth: vp.w,
        containerHeight: vp.h,
        rowConfig: config,
        gap: 12,
        padding: 16,
      });

      assert(dims.tileWidth > 0, `tileWidth must be > 0 (got ${dims.tileWidth})`);
      assert(dims.tileHeight > 0, `tileHeight must be > 0 (got ${dims.tileHeight})`);
      assert(
        dims.gridWidth <= vp.w,
        `gridWidth (${dims.gridWidth}) exceeds containerWidth (${vp.w})`
      );
      assert(
        dims.gridHeight <= vp.h,
        `gridHeight (${dims.gridHeight}) exceeds containerHeight (${vp.h})`
      );
    });
  }
}

// 3. TABLET LAYOUT TESTS (iPad 768x1024 portrait & iPad Air 820x1180)
console.log('\n--- 3. Tablet Responsive Layout Tests ---');
const tabletViewports = [
  { name: 'iPad Portrait (768x1024)', w: 768, h: 880 },
  { name: 'iPad Air (820x1180)', w: 820, h: 960 },
];

for (const vp of tabletViewports) {
  for (let n = 2; n <= 15; n++) {
    test(`${vp.name} - ${n} users fits within boundaries`, () => {
      const config = getRowConfiguration(n, vp.w, vp.h);
      const maxCol = Math.max(...config);
      assert(maxCol <= 4, `Tablet should not exceed 4 columns (got ${maxCol} for count ${n})`);

      const dims = calculateTileDimensions({
        containerWidth: vp.w,
        containerHeight: vp.h,
        rowConfig: config,
        gap: 10,
        padding: 12,
      });

      assert(dims.gridWidth <= vp.w, `gridWidth (${dims.gridWidth}) <= ${vp.w}`);
      assert(dims.gridHeight <= vp.h, `gridHeight (${dims.gridHeight}) <= ${vp.h}`);
    });
  }
}

// 4. MOBILE LAYOUT TESTS (iPhone 14 / 390x844 & Pixel 7 / 412x915)
console.log('\n--- 4. Mobile Responsive Layout Tests ---');
const mobileViewports = [
  { name: 'iPhone 14 Portrait (390x844)', w: 390, h: 680 },
  { name: 'Compact Phone (360x740)', w: 360, h: 580 },
];

for (const vp of mobileViewports) {
  for (let n = 2; n <= 15; n++) {
    test(`${vp.name} - ${n} users uses max 2 or 3 cols to keep faces clear`, () => {
      const config = getRowConfiguration(n, vp.w, vp.h);
      const maxCol = Math.max(...config);
      assert(maxCol <= 3, `Mobile portrait should have max 3 cols (got ${maxCol} for count ${n})`);

      const dims = calculateTileDimensions({
        containerWidth: vp.w,
        containerHeight: vp.h,
        rowConfig: config,
        gap: 8,
        padding: 6,
      });

      assert(dims.gridWidth <= vp.w, `gridWidth (${dims.gridWidth}) <= ${vp.w}`);
      assert(dims.gridHeight <= vp.h, `gridHeight (${dims.gridHeight}) <= ${vp.h}`);
    });
  }
}

// 5. AVATAR SIZE ADAPTIVITY
console.log('\n--- 5. Avatar Size Scaling Tests ---');
test('Avatar sizes scale smoothly with tile height', () => {
  assert.strictEqual(getAvatarSizeForTileHeight(110), 'sm');
  assert.strictEqual(getAvatarSizeForTileHeight(160), 'md');
  assert.strictEqual(getAvatarSizeForTileHeight(220), 'lg');
  assert.strictEqual(getAvatarSizeForTileHeight(320), 'xl');
  assert.strictEqual(getAvatarSizeForTileHeight(420), '2xl');
  assert.strictEqual(getAvatarSizeForTileHeight(550), '3xl');
});

console.log('\n====================================================');
console.log(`RESULTS: ${passedTests} / ${totalTests} tests passed (${Math.round((passedTests / totalTests) * 100)}%)`);
console.log('====================================================\n');

if (passedTests === totalTests) {
  process.exit(0);
} else {
  process.exit(1);
}
