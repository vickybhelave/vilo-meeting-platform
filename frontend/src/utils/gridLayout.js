/**
 * Explicit Row Configurations for Desktop (width >= 1024px)
 * Strictly conforming to:
 * - 2 users: 1 row with 2 video tiles.
 * - 3 users: 1 row with 3 video tiles.
 * - 4 users: 2 rows with 2 tiles per row.
 * - 5 users: 2 rows, arranged 3 + 2.
 * - 6 users: 2 rows with 3 tiles per row.
 * - 7 users: 3 rows, arranged 3 + 2 + 2.
 * - 8 users: 2 rows with 4 tiles per row.
 * - 9 users: 3 rows with 3 tiles per row.
 * - 10 users: 3 rows, arranged 4 + 3 + 3.
 * - 11 users: 3 rows, arranged 4 + 4 + 3.
 * - 12 users: 3 rows with 4 tiles per row.
 * - 13 users: 4 rows, arranged 4 + 3 + 3 + 3.
 * - 14 users: 4 rows, arranged 4 + 4 + 3 + 3.
 * - 15 users: 3 rows with 5 tiles per row.
 */
export const DESKTOP_CONFIGS = {
  1: [1],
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

/**
 * Distribute N items as evenly as possible across R rows
 */
export const distributeItemsAcrossRows = (total, numRows) => {
  if (numRows <= 1) return [total];
  const base = Math.floor(total / numRows);
  const remainder = total % numRows;
  const config = [];
  for (let r = 0; r < numRows; r++) {
    config.push(base + (r < remainder ? 1 : 0));
  }
  return config;
};

/**
 * Dynamic row layout calculator taking count and viewport dimensions into account
 */
export const getRowConfiguration = (count, width = 1200, height = 800) => {
  if (count <= 0) return [1];
  if (count === 1) return [1];

  const isMobile = width < 640;
  const isTablet = width >= 640 && width < 1024;
  const isLandscapeMobile = isMobile && width > height && height < 520;

  // 1. Mobile Portrait (<640px): max 2 columns so participant faces stay clear and visible
  if (isMobile && !isLandscapeMobile) {
    if (count === 2) return [1, 1]; // 2 vertically stacked tiles for prominent face visibility
    if (count === 3) return [2, 1];
    if (count === 4) return [2, 2];
    if (count === 5) return [2, 2, 1];
    if (count === 6) return [2, 2, 2];
    if (count === 7) return [2, 2, 2, 1];
    if (count === 8) return [2, 2, 2, 2];
    if (count === 9) return [3, 3, 3];
    if (count === 10) return [2, 2, 2, 2, 2];
    if (count === 11) return [3, 3, 3, 2];
    if (count === 12) return [3, 3, 3, 3];
    if (count === 13) return [3, 3, 3, 2, 2];
    if (count === 14) return [3, 3, 3, 3, 2];
    if (count === 15) return [3, 3, 3, 3, 3];
    return distributeItemsAcrossRows(count, Math.min(5, Math.ceil(count / 2)));
  }

  // 2. Tablet (640px <= width < 1024px)
  if (isTablet) {
    if (width >= 820) {
      if (DESKTOP_CONFIGS[count]) {
        if (count === 15) return [4, 4, 4, 3]; // On medium tablet, max 4 cols prevents squeezed tiles
        return DESKTOP_CONFIGS[count];
      }
    } else {
      // Narrower tablet portrait (640 - 819px): max 3 columns
      switch (count) {
        case 2: return [2];
        case 3: return [3];
        case 4: return [2, 2];
        case 5: return [3, 2];
        case 6: return [3, 3];
        case 7: return [3, 2, 2];
        case 8: return [3, 3, 2];
        case 9: return [3, 3, 3];
        case 10: return [3, 3, 2, 2];
        case 11: return [3, 3, 3, 2];
        case 12: return [3, 3, 3, 3];
        case 13: return [4, 3, 3, 3];
        case 14: return [4, 4, 3, 3];
        case 15: return [4, 4, 4, 3];
        default: return distributeItemsAcrossRows(count, Math.ceil(count / 3));
      }
    }
  }

  // 3. Desktop (width >= 1024px) & Mobile Landscape
  if (DESKTOP_CONFIGS[count]) {
    return DESKTOP_CONFIGS[count];
  }

  // Fallback for > 15 participants on desktop
  const rows = Math.min(5, Math.ceil(Math.sqrt(count)));
  return distributeItemsAcrossRows(count, rows);
};

/**
 * Precision tile dimension calculator:
 * Guarantees all tiles have identical size, rows are centered,
 * and the entire grid fits inside available width & height without scrolling.
 */
export const calculateTileDimensions = ({
  containerWidth,
  containerHeight,
  rowConfig,
  targetAspectRatio = 16 / 9,
  gap = 12,
  padding = 8,
}) => {
  const availW = Math.max(120, containerWidth - padding * 2);
  const availH = Math.max(120, containerHeight - padding * 2);

  const numRows = Math.max(1, rowConfig.length);
  const maxCols = Math.max(1, ...rowConfig);

  const totalHGap = Math.max(0, (maxCols - 1) * gap);
  const totalVGap = Math.max(0, (numRows - 1) * gap);

  const maxSlotW = Math.max(50, (availW - totalHGap) / maxCols);
  const maxSlotH = Math.max(50, (availH - totalVGap) / numRows);

  const isMobile = containerWidth < 640;
  const isPortrait = containerHeight > containerWidth;
  const isMobilePortrait = isMobile && isPortrait;

  let effectiveTargetRatio = targetAspectRatio;

  if (isMobilePortrait) {
    if (numRows === 1 && maxCols === 1) {
      // 1 participant on mobile portrait: adapt ratio so tile fills 75-85% of screen height nicely
      effectiveTargetRatio = Math.max(9 / 16, Math.min(4 / 3, maxSlotW / (maxSlotH * 0.82)));
    } else if (numRows === 2 && maxCols === 1) {
      // 2 vertically stacked participants: adapt ratio to fill vertical slot nicely
      effectiveTargetRatio = Math.max(1.0, Math.min(16 / 9, maxSlotW / maxSlotH));
    } else if (maxCols === 2) {
      // 3-4 participants on 2 columns: square or portrait aspect ratio gives prominent face visibility
      effectiveTargetRatio = Math.max(0.85, Math.min(1.25, maxSlotW / maxSlotH));
    }
  }

  // Compute dimensions preserving effective aspect ratio clamped to available space
  let tileW = maxSlotW;
  let tileH = tileW / effectiveTargetRatio;

  if (tileH > maxSlotH) {
    tileH = maxSlotH;
    tileW = tileH * effectiveTargetRatio;
  }

  tileW = Math.min(tileW, maxSlotW);
  tileH = Math.min(tileH, maxSlotH);

  // If container is very tall and height is underutilized, adapt ratio
  const heightUtilization = (tileH * numRows + totalVGap) / availH;
  if (!isMobilePortrait && heightUtilization < 0.65 && maxSlotH > tileH * 1.25) {
    const adaptiveRatio = Math.max(4 / 3, Math.min(effectiveTargetRatio, maxSlotW / maxSlotH));
    tileH = Math.min(maxSlotH, maxSlotW / adaptiveRatio);
    tileW = tileH * adaptiveRatio;
  }

  const gridWidth = Math.round(maxCols * tileW + totalHGap);
  const gridHeight = Math.round(numRows * tileH + totalVGap);

  return {
    tileWidth: Math.floor(tileW),
    tileHeight: Math.floor(tileH),
    gridWidth,
    gridHeight,
    numRows,
    maxCols,
    gap,
  };
};

/**
 * Returns balanced UserAvatar size string matching tile height
 */
export const getAvatarSizeForTileHeight = (tileHeight) => {
  if (tileHeight < 130) return 'sm';
  if (tileHeight < 180) return 'md';
  if (tileHeight < 260) return 'lg';
  if (tileHeight < 360) return 'xl';
  if (tileHeight < 480) return '2xl';
  return '3xl';
};
