/**
 * Asset loader for the browser-based pixel office engine.
 * Loads PNGs from /office-assets/ and converts them to SpriteData (2D hex string arrays).
 * Populates spriteData.ts, floorTiles.ts, wallTiles.ts, and furnitureCatalog.ts.
 */

import type { SpriteData } from './types';
import { TILE_SIZE } from './types';
import { setCharacterTemplates } from './sprites/spriteData';
import { setFloorSprites } from './floorTiles';
import { setWallSprites } from './wallTiles';
import { buildDynamicCatalog } from './layout/furnitureCatalog';
import type { LoadedAssetData } from './layout/furnitureCatalog';

// ── PNG → SpriteData ─────────────────────────────────────────────

/** Load a PNG from a URL and decode it to a SpriteData (2D hex string array). */
async function loadPngToSprite(url: string): Promise<SpriteData> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const rows: string[][] = [];
      for (let y = 0; y < height; y++) {
        const row: string[] = [];
        for (let x = 0; x < width; x++) {
          const i = (y * width + x) * 4;
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];
          if (a === 0) {
            row.push('');
          } else if (a === 255) {
            row.push(`#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`);
          } else {
            row.push(`#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}${a.toString(16).padStart(2, '0')}`);
          }
        }
        rows.push(row);
      }
      resolve(rows);
    };
    img.onerror = () => reject(new Error(`Failed to load image: ${url}`));
    img.src = url;
  });
}

/** Slice a sprite sheet into a grid of sub-sprites */
function sliceSpriteSheet(
  sheet: SpriteData,
  frameW: number,
  frameH: number,
  cols: number,
  rows: number,
): SpriteData[][] {
  const frames: SpriteData[][] = [];
  for (let row = 0; row < rows; row++) {
    const rowFrames: SpriteData[] = [];
    for (let col = 0; col < cols; col++) {
      const frame: SpriteData = [];
      for (let fy = 0; fy < frameH; fy++) {
        const srcRow = sheet[row * frameH + fy];
        if (!srcRow) { frame.push(new Array(frameW).fill('')); continue; }
        frame.push(srcRow.slice(col * frameW, col * frameW + frameW));
      }
      rowFrames.push(frame);
    }
    frames.push(rowFrames);
  }
  return frames;
}

// ── Character sprites ────────────────────────────────────────────

/**
 * Character sprite sheet layout (per char_N.png):
 * Each sheet is 16×32 frames, arranged in a 7-column × 3-row grid:
 *   Row 0 (down):  frames 0-6 → walk0, walk1, walk2, type0, type1, read0, read1
 *   Row 1 (up):    frames 0-6 → same pattern
 *   Row 2 (right): frames 0-6 → same pattern
 * Left direction is derived by flipping right sprites.
 * Each frame is 16w × 32h pixels → sheet = 112w × 96h
 */
const CHAR_FRAME_W = 16;
const CHAR_FRAME_H = 32;
const CHAR_COLS = 7;
const CHAR_ROWS = 3;

async function loadCharacterSprites(): Promise<void> {
  const characters: Array<{ down: SpriteData[]; up: SpriteData[]; right: SpriteData[] }> = [];

  for (let i = 0; i < 6; i++) {
    try {
      const sheet = await loadPngToSprite(`/office-assets/characters/char_${i}.png`);
      const grid = sliceSpriteSheet(sheet, CHAR_FRAME_W, CHAR_FRAME_H, CHAR_COLS, CHAR_ROWS);
      // grid[rowIdx][colIdx]: row 0=down, row 1=up, row 2=right; cols 0-6
      characters.push({
        down: grid[0] ?? [],
        up: grid[1] ?? [],
        right: grid[2] ?? [],
      });
    } catch (e) {
      console.warn(`Failed to load char_${i}.png:`, e);
      // Push empty arrays so indexes stay aligned
      characters.push({ down: [], up: [], right: [] });
    }
  }

  setCharacterTemplates(characters);
}

// ── Floor tiles ──────────────────────────────────────────────────

/**
 * Floor sprites: floor_0.png through floor_8.png, each a single TILE_SIZE×TILE_SIZE tile.
 * floor_0 is unused (TileType.WALL=0), so we load floor_1..floor_8 → indices 0-7 in the array
 * which maps to patternIndex 1-8 in floorTiles.ts (getFloorSprite uses idx = patternIndex - 1).
 */
async function loadFloorSprites(): Promise<void> {
  const sprites: SpriteData[] = [];

  for (let i = 1; i <= 9; i++) {
    try {
      const sprite = await loadPngToSprite(`/office-assets/floors/floor_${i - 1}.png`);
      sprites.push(sprite);
    } catch {
      // Fill with empty placeholder (solid gray)
      const placeholder: SpriteData = Array.from({ length: TILE_SIZE }, () =>
        Array(TILE_SIZE).fill('#808080'),
      );
      sprites.push(placeholder);
    }
  }

  setFloorSprites(sprites);
}

// ── Wall tiles ───────────────────────────────────────────────────

/**
 * Wall sprite sheet: wall_0.png contains 16 bitmask variants in a 4×4 grid.
 * Each tile is TILE_SIZE pixels wide, but may be taller (up to 2× for walls).
 * We detect tile height from sheet.height / 4.
 */
async function loadWallSprites(): Promise<void> {
  try {
    const sheet = await loadPngToSprite('/office-assets/walls/wall_0.png');
    const sheetW = sheet[0]?.length ?? 0;
    const sheetH = sheet.length;
    const tileW = Math.floor(sheetW / 4);
    const tileH = Math.floor(sheetH / 4);

    const tiles: SpriteData[] = [];
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const tile: SpriteData = [];
        for (let y = 0; y < tileH; y++) {
          const srcRow = sheet[row * tileH + y];
          if (!srcRow) { tile.push(new Array(tileW).fill('')); continue; }
          tile.push(srcRow.slice(col * tileW, col * tileW + tileW));
        }
        tiles.push(tile);
      }
    }

    // setWallSprites expects SpriteData[][] (one set of 16 sprites)
    setWallSprites([tiles]);
  } catch (e) {
    console.warn('Failed to load wall sprites:', e);
  }
}

// ── Furniture ────────────────────────────────────────────────────

interface ManifestAsset {
  type: 'asset';
  id: string;
  file: string;
  width: number;
  height: number;
  footprintW: number;
  footprintH: number;
  orientation?: string;
  state?: string;
  frame?: number;
  mirrorSide?: boolean;
  animationGroup?: string;
}

interface ManifestGroup {
  type: 'group';
  groupType: 'rotation' | 'state' | 'animation';
  orientation?: string;
  state?: string;
  members: ManifestNode[];
}

type ManifestNode = ManifestAsset | ManifestGroup;

interface FurnitureManifest {
  id: string;
  name: string;
  category: string;
  type: 'asset' | 'group';
  groupType?: string;
  rotationScheme?: string;
  canPlaceOnWalls?: boolean;
  canPlaceOnSurfaces?: boolean;
  backgroundTiles?: number;
  // For top-level asset manifests
  file?: string;
  width?: number;
  height?: number;
  footprintW?: number;
  footprintH?: number;
  mirrorSide?: boolean;
  members?: ManifestNode[];
}

/** List of all furniture folder names (derived from directory listing) */
const FURNITURE_FOLDERS = [
  'BIN', 'BOOKSHELF', 'CACTUS', 'CLOCK', 'COFFEE', 'COFFEE_TABLE',
  'CUSHIONED_BENCH', 'CUSHIONED_CHAIR', 'DESK', 'DOUBLE_BOOKSHELF',
  'HANGING_PLANT', 'LARGE_PAINTING', 'LARGE_PLANT', 'PC', 'PLANT',
  'PLANT_2', 'POT', 'SMALL_PAINTING', 'SMALL_PAINTING_2', 'SMALL_TABLE',
  'SOFA', 'TABLE_FRONT', 'WHITEBOARD', 'WOODEN_BENCH', 'WOODEN_CHAIR',
] as const;

/** Flatten a manifest node tree into a list of asset descriptors */
function flattenManifestAssets(
  node: ManifestNode,
  manifest: FurnitureManifest,
  inherited: { groupId?: string; orientation?: string; state?: string; animationGroup?: string },
): Array<LoadedAssetData['catalog'][number]> {
  if (node.type === 'asset') {
    const a = node as ManifestAsset;
    // Determine animation group name: use groupId:state for animation groups
    let animationGroup: string | undefined;
    if (inherited.animationGroup) {
      animationGroup = inherited.animationGroup;
    }

    return [{
      id: a.id,
      label: `${manifest.name}${a.orientation ? ` - ${a.orientation.charAt(0).toUpperCase() + a.orientation.slice(1)}` : ''}${inherited.state ? ` - ${inherited.state.charAt(0).toUpperCase() + inherited.state.slice(1)}` : ''}`,
      category: manifest.category,
      width: a.width,
      height: a.height,
      footprintW: a.footprintW,
      footprintH: a.footprintH,
      isDesk: manifest.category === 'desks',
      groupId: inherited.groupId,
      orientation: a.orientation ?? inherited.orientation,
      state: inherited.state,
      canPlaceOnSurfaces: manifest.canPlaceOnSurfaces,
      backgroundTiles: manifest.backgroundTiles,
      canPlaceOnWalls: manifest.canPlaceOnWalls,
      mirrorSide: a.mirrorSide,
      rotationScheme: manifest.rotationScheme,
      animationGroup,
      frame: a.frame,
    }];
  } else {
    // group node
    const g = node as ManifestGroup;
    const childInherited = { ...inherited };

    if (g.orientation) childInherited.orientation = g.orientation;
    if (g.state) childInherited.state = g.state;

    // For animation groups, generate a unique animationGroup ID
    if (g.groupType === 'animation') {
      // Use groupId + orientation + state to make a unique animation group ID
      childInherited.animationGroup = `${inherited.groupId ?? manifest.id}:${inherited.orientation ?? g.orientation ?? ''}:${inherited.state ?? g.state ?? 'on'}`;
    }

    const results: Array<LoadedAssetData['catalog'][number]> = [];
    for (const member of g.members) {
      results.push(...flattenManifestAssets(member, manifest, childInherited));
    }
    return results;
  }
}

async function loadFurnitureAssets(): Promise<void> {
  const catalogEntries: LoadedAssetData['catalog'] = [];
  const sprites: Record<string, SpriteData> = {};

  for (const folder of FURNITURE_FOLDERS) {
    try {
      const manifestUrl = `/office-assets/furniture/${folder}/manifest.json`;
      const resp = await fetch(manifestUrl);
      if (!resp.ok) { console.warn(`No manifest for ${folder}`); continue; }
      const manifest: FurnitureManifest = await resp.json();

      // Collect all asset descriptors from this manifest
      let assets: Array<LoadedAssetData['catalog'][number]> = [];

      if (manifest.type === 'asset') {
        // Simple single-asset manifest
        assets = [{
          id: manifest.id,
          label: manifest.name,
          category: manifest.category,
          width: manifest.width ?? 16,
          height: manifest.height ?? 16,
          footprintW: manifest.footprintW ?? 1,
          footprintH: manifest.footprintH ?? 1,
          isDesk: manifest.category === 'desks',
          canPlaceOnSurfaces: manifest.canPlaceOnSurfaces,
          backgroundTiles: manifest.backgroundTiles,
          canPlaceOnWalls: manifest.canPlaceOnWalls,
          mirrorSide: manifest.mirrorSide,
        }];
      } else if (manifest.type === 'group' && manifest.members) {
        // Group manifest: flatten all members
        for (const member of manifest.members) {
          assets.push(
            ...flattenManifestAssets(member, manifest, {
              groupId: manifest.id,
              rotationScheme: manifest.rotationScheme,
            } as { groupId?: string; orientation?: string; state?: string; animationGroup?: string }),
          );
        }
      }

      // Load sprite PNG for each asset
      for (const asset of assets) {
        catalogEntries.push(asset);
        if (!sprites[asset.id]) {
          const pngUrl = `/office-assets/furniture/${folder}/${asset.id}.png`;
          try {
            sprites[asset.id] = await loadPngToSprite(pngUrl);
          } catch {
            console.warn(`Failed to load sprite for ${asset.id} at ${pngUrl}`);
          }
        }
      }
    } catch (e) {
      console.warn(`Failed to load furniture folder ${folder}:`, e);
    }
  }

  buildDynamicCatalog({ catalog: catalogEntries, sprites });
}

// ── Public API ───────────────────────────────────────────────────

/** Load all office assets. Call once on mount before starting the game loop. */
export async function loadAllOfficeAssets(): Promise<void> {
  await Promise.all([
    loadCharacterSprites(),
    loadFloorSprites(),
    loadWallSprites(),
    loadFurnitureAssets(),
  ]);
}
