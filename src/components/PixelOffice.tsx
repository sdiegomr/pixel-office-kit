'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import type { AgentState } from '@/hooks/useOfficeState';
import { usePixelOffice, type ZoneRect } from '@/hooks/usePixelOffice';
import { loadAllOfficeAssets } from '@/office/assetLoader';
import { OfficeState } from '@/office/engine/officeState';
import { startGameLoop } from '@/office/engine/gameLoop';
import { renderFrame, renderActionLabel } from '@/office/engine/renderer';
import { CharacterState, TILE_SIZE } from '@/office/types';

// ---------------------------------------------------------------------------
// Zone definitions (tile-space rectangles, hardcoded for default 28×16 layout)
// ---------------------------------------------------------------------------

const ZONES: Record<string, ZoneRect> = {
  work_floor:   { col: 1,  row: 1,  w: 16, h: 10 },
  meeting_room: { col: 18, row: 1,  w: 10, h: 10 },
  sleep_pod:    { col: 1,  row: 12, w: 27, h: 4  },
};

const DEFAULT_PAN_X = 0;
const DEFAULT_PAN_Y = 0;

// ---------------------------------------------------------------------------
// Props
// ---------------------------------------------------------------------------

export interface PixelOfficeProps {
  agents: AgentState[];
  latestMessages: Map<string, string>;
  selectedAgentId: string | null;
  onAgentSelect: (id: string | null) => void;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------

export default function PixelOffice({
  agents,
  latestMessages,
  selectedAgentId,
  onAgentSelect,
}: PixelOfficeProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const officeStateRef = useRef<OfficeState | null>(null);
  const stopLoopRef = useRef<(() => void) | null>(null);
  const [loading, setLoading] = useState(true);
  const [pan] = useState({ x: DEFAULT_PAN_X, y: DEFAULT_PAN_Y });
  const adapter = usePixelOffice();
  const adapterRef = useRef(adapter);
  useEffect(() => { adapterRef.current = adapter; }, [adapter]);

  // Refs for closure access in game loop
  const agentsRef = useRef(agents);
  const latestMessagesRef = useRef(latestMessages);
  const selectedIdRef = useRef(selectedAgentId);
  const panRef = useRef(pan);
  const zoomRef = useRef(1);

  useEffect(() => { agentsRef.current = agents; }, [agents]);
  useEffect(() => { latestMessagesRef.current = latestMessages; }, [latestMessages]);
  useEffect(() => { selectedIdRef.current = selectedAgentId; }, [selectedAgentId]);
  useEffect(() => { panRef.current = pan; }, [pan]);

  /** Recalculate zoom to fill the canvas CSS dimensions with some padding */
  const recalcZoom = useCallback((cssW: number, cssH: number) => {
    const state = officeStateRef.current;
    const cols = state?.layout.cols ?? 20;
    const rows = state?.layout.rows ?? 13;
    const layoutPxW = cols * TILE_SIZE;
    const layoutPxH = rows * TILE_SIZE;
    const padding = 16; // px breathing room on each side
    const fitZoomX = (cssW - padding * 2) / layoutPxW;
    const fitZoomY = (cssH - padding * 2) / layoutPxH;
    const fitZoom = Math.min(fitZoomX, fitZoomY);
    zoomRef.current = Math.max(fitZoom, 1);
  }, []);

  // ---------------------------------------------------------------------------
  // Initialise: load assets → create OfficeState → start game loop
  // ---------------------------------------------------------------------------

  useEffect(() => {
    let cancelled = false;

    async function init() {
      try {
        await loadAllOfficeAssets();
        if (cancelled) return;

        // Load the default layout JSON
        let layout;
        try {
          const res = await fetch('/office-assets/default-layout.json');
          layout = await res.json();
        } catch {
          layout = undefined;
        }

        const officeState = new OfficeState(layout);
        officeStateRef.current = officeState;

        const canvas = canvasRef.current;
        if (!canvas) return;

        // Set up DPR-aware canvas
        const dpr = window.devicePixelRatio || 1;
        const parent = canvas.parentElement;
        if (parent) {
          const rect = parent.getBoundingClientRect();
          canvas.width = Math.round(rect.width * dpr);
          canvas.height = Math.round(rect.height * dpr);
          canvas.style.width = rect.width + 'px';
          canvas.style.height = rect.height + 'px';
          // Calculate initial zoom to fill available space
          recalcZoom(rect.width, rect.height);
        }

        // Start game loop
        const stop = startGameLoop(canvas, {
          update: (dt) => {
            if (cancelled) return;
            const state = officeStateRef.current;
            if (!state) return;

            // Sync agent state from latest React props
            adapterRef.current.syncAgents(agentsRef.current, ZONES, state);
            adapterRef.current.syncSelection(selectedIdRef.current, state);

            state.update(dt);
          },
          render: (ctx) => {
            if (cancelled) return;
            const state = officeStateRef.current;
            if (!state) return;

            const canvasEl = canvasRef.current;
            if (!canvasEl) return;

            const dprNow = window.devicePixelRatio || 1;
            const w = canvasEl.width;
            const h = canvasEl.height;

            // Scale ctx by DPR so we work in CSS pixels
            ctx.save();
            ctx.scale(dprNow, dprNow);
            const cssW = w / dprNow;
            const cssH = h / dprNow;

            const { offsetX, offsetY } = renderFrame(
              ctx,
              cssW,
              cssH,
              state.tileMap,
              state.furniture,
              state.getCharacters(),
              zoomRef.current,
              panRef.current.x,
              panRef.current.y,
              {
                selectedAgentId: state.selectedAgentId,
                hoveredAgentId: state.hoveredAgentId,
                hoveredTile: state.hoveredTile,
                seats: state.seats,
                characters: state.characters,
              },
              state.layout.tileColors,
              state.layout.cols,
              state.layout.rows,
            );

            // Render action labels based on journey stage
            for (const agent of agentsRef.current) {
              const intId = adapterRef.current.getIntId(agent.id);
              const ch = state.characters.get(intId);
              if (!ch) continue;
              const isPM = agent.name === 'pm-agent' || agent.name === 'orchestrator';
              const journeyStg = adapterRef.current.getJourneyStage(agent.id);
              let label: string | null = null;
              if (isPM) {
                const status = agent.status ?? 'idle';
                if (status === 'working') label = 'planning';
                else label = 'supervising';
              } else if (journeyStg) {
                // Journey-driven labels — only show when seated
                if (ch.state === CharacterState.TYPE) {
                  switch (journeyStg) {
                    case 'meeting': label = 'briefing'; break;
                    case 'working': label = 'coding'; break;
                    case 'done': label = 'done!'; break;
                    case 'resting': label = 'zzz'; break;
                  }
                }
              } else {
                // No journey (post-journey) — show based on status
                if (ch.state === CharacterState.TYPE) {
                  const status = agent.status ?? 'idle';
                  if (status === 'working' || status === 'flow') label = 'coding';
                  else if (status === 'idle' || status === 'sleeping') label = 'zzz';
                }
              }
              if (!label) continue;
              renderActionLabel(ctx, ch.x, ch.y, label, offsetX, offsetY, zoomRef.current);
            }

            ctx.restore();
          },
        });

        stopLoopRef.current = stop;
        setLoading(false);
      } catch (e) {
        console.error('PixelOffice init failed:', e);
        if (!cancelled) setLoading(false);
      }
    }

    init();

    return () => {
      cancelled = true;
      stopLoopRef.current?.();
      stopLoopRef.current = null;
      officeStateRef.current = null;
    };
  // Run once on mount
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------------------------------------------------------------------------
  // ResizeObserver: keep canvas sized to parent
  // ---------------------------------------------------------------------------

  useEffect(() => {
    const canvas = canvasRef.current;
    const parent = canvas?.parentElement;
    if (!parent) return;

    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const { width, height } = entry.contentRect;
        const dpr = window.devicePixelRatio || 1;
        if (canvas) {
          canvas.width = Math.round(width * dpr);
          canvas.height = Math.round(height * dpr);
          canvas.style.width = width + 'px';
          canvas.style.height = height + 'px';
          recalcZoom(width, height);
        }
      }
    });

    ro.observe(parent);
    return () => ro.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------------------------------------------------------------------------
  // Click handler: screen → world coords → hit-test characters
  // ---------------------------------------------------------------------------

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current;
      const state = officeStateRef.current;
      if (!canvas || !state) return;

      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const cssX = e.clientX - rect.left;
      const cssY = e.clientY - rect.top;

      // Convert CSS coords → world coords
      const cssW = canvas.width / dpr;
      const cssH = canvas.height / dpr;
      const cols = state.layout.cols ?? 20;
      const rows = state.layout.rows ?? 13;
      const mapW = cols * TILE_SIZE * zoomRef.current;
      const mapH = rows * TILE_SIZE * zoomRef.current;
      const offsetX = Math.floor((cssW - mapW) / 2) + panRef.current.x;
      const offsetY = Math.floor((cssH - mapH) / 2) + panRef.current.y;

      const worldX = (cssX - offsetX) / zoomRef.current;
      const worldY = (cssY - offsetY) / zoomRef.current;

      const charId = state.getCharacterAt(worldX, worldY);
      if (charId !== null) {
        const uuid = adapterRef.current.getUUID(charId);
        onAgentSelect(uuid);
      } else {
        onAgentSelect(null);
      }
    },
    [onAgentSelect],
  );

  // ---------------------------------------------------------------------------
  // Render
  // ---------------------------------------------------------------------------

  return (
    <div ref={containerRef} className="w-full h-full relative">
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0d1117] z-10">
          <span className="text-[#4a9eff] font-mono text-sm animate-pulse">
            Loading office...
          </span>
        </div>
      )}
      <canvas
        ref={canvasRef}
        onClick={handleClick}
        className="w-full h-full block"
        style={{ imageRendering: 'pixelated', cursor: 'default' }}
      />
    </div>
  );
}
