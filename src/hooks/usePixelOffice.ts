'use client';

import type { AgentState } from './useOfficeState';
import { OfficeState } from '@/office/engine/officeState';

// Consistent character skin per agent role (6 palettes: 0-5)
// Same role always gets the same look across sessions
const ROLE_PALETTES: Record<string, number> = {
  'pm-agent': 0,       // palette 0 — the boss
  'orchestrator': 0,
};
let nextAutopalette = 1; // start from 1 (0 is reserved for PM)
const nameToPaletteCache = new Map<string, number>();

function roleToPalette(name: string): number {
  // Check explicit role mapping first
  const explicit = ROLE_PALETTES[name];
  if (explicit !== undefined) return explicit;
  // Check role prefix — Coder-1 and Coder-2 get the same palette
  const prefix = name.replace(/[-_]?\d+$/, '').toLowerCase();
  const cached = nameToPaletteCache.get(prefix);
  if (cached !== undefined) return cached;
  // Assign next palette (wrap around 1-5, avoiding 0 which is PM)
  const palette = ((nextAutopalette - 1) % 5) + 1;
  nextAutopalette++;
  nameToPaletteCache.set(prefix, palette);
  return palette;
}

export interface ZoneRect {
  col: number;
  row: number;
  w: number;
  h: number;
}

export interface PixelOfficeAdapter {
  getIntId: (uuid: string) => number;
  getUUID: (intId: number) => string | null;
  syncAgents: (agents: AgentState[], zones: Record<string, ZoneRect>, officeState: OfficeState) => void;
  syncSelection: (selectedUUID: string | null, officeState: OfficeState) => void;
  getJourneyStage: (uuid: string) => string | null;
}

/** Map an agent status to its target zone name */
function statusToZone(status: string, isPM: boolean): string {
  if (isPM) return 'meeting_room'; // PM always stays on the gold chair
  if (status === 'working' || status === 'flow') return 'work_floor';
  if (status === 'meeting') return 'meeting_room';
  return 'sleep_pod'; // idle, sleeping, failed
}

/**
 * Find the first unoccupied seat whose tile position falls within the zone rect.
 * Also skips seats in the reserved set (used by journey system to avoid double-booking).
 * Returns the seat UID, or null if none available.
 */
// Seats that are exclusively reserved for specific agents (e.g. PM head chair)
const EXCLUSIVE_SEATS = new Set(['meeting-head-chair']);

function findSeatInZone(
  officeState: OfficeState,
  zone: ZoneRect,
  reserved?: Set<string>,
): string | null {
  for (const [uid, seat] of officeState.seats) {
    if (seat.assigned) continue;
    if (reserved?.has(uid)) continue;
    if (EXCLUSIVE_SEATS.has(uid)) continue; // never auto-assign PM's chair to workers
    if (
      seat.seatCol >= zone.col &&
      seat.seatCol < zone.col + zone.w &&
      seat.seatRow >= zone.row &&
      seat.seatRow < zone.row + zone.h
    ) {
      return uid;
    }
  }
  return null;
}

/**
 * Determine which zone the given seat belongs to, based on zone rects.
 * Returns the zone name or null if not in any known zone.
 */
function getSeatZone(
  officeState: OfficeState,
  seatId: string,
  zones: Record<string, ZoneRect>,
): string | null {
  const seat = officeState.seats.get(seatId);
  if (!seat) return null;
  for (const [zoneName, zone] of Object.entries(zones)) {
    if (
      seat.seatCol >= zone.col &&
      seat.seatCol < zone.col + zone.w &&
      seat.seatRow >= zone.row &&
      seat.seatRow < zone.row + zone.h
    ) {
      return zoneName;
    }
  }
  return null;
}

// ── Module-level state ─────────────────────────────────────────────────
// These survive React component unmount/remount (e.g. navigating OFFICE→OPS→OFFICE)
// so agents don't restart their visual journey from scratch on every view switch.
type JourneyStage = 'sleep' | 'toMeeting' | 'meeting' | 'toWork' | 'working' | 'done' | 'toSleep' | 'resting';

const _uuidToInt = new Map<string, number>();
const _intToUUID = new Map<number, string>();
let _nextId = 1;
const _agentZone = new Map<number, string>();
const _journeyStage = new Map<number, { stage: JourneyStage; arrivedAt: number | null; taskDone: boolean }>();
const _reservedSeats = new Set<string>();

const MEETING_SIT_MS = 2000;
const WORKING_MIN_MS = 3000;  // show "coding" for at least 3s even if task finishes instantly
const DONE_SHOW_MS = 2000;    // show "done!" for 2s before walking to sleep

/**
 * Maps agent UUID strings to sequential integer IDs (as required by OfficeState).
 * Handles add/remove of agents, status→CharacterState mapping, and zone-based seat hints.
 */
export function usePixelOffice(): PixelOfficeAdapter {

  function getIntId(uuid: string): number {
    const existing = _uuidToInt.get(uuid);
    if (existing !== undefined) return existing;
    const id = _nextId++;
    _uuidToInt.set(uuid, id);
    _intToUUID.set(id, uuid);
    return id;
  }

  function getUUID(intId: number): string | null {
    return _intToUUID.get(intId) ?? null;
  }

  function syncAgents(
    agents: AgentState[],
    zones: Record<string, ZoneRect>,
    officeState: OfficeState,
  ): void {
    const currentUUIDs = new Set(agents.map((a) => a.id));
    const knownUUIDs = new Set(_uuidToInt.keys());

    // Remove agents that are no longer present
    for (const uuid of knownUUIDs) {
      if (!currentUUIDs.has(uuid)) {
        const intId = _uuidToInt.get(uuid)!;
        officeState.removeAgent(intId);
        _uuidToInt.delete(uuid);
        _intToUUID.delete(intId);
        _agentZone.delete(intId);
      }
    }

    // Add or update agents
    for (const agent of agents) {
      const intId = getIntId(agent.id);
      const isNew = !officeState.characters.has(intId);
      const status = agent.status ?? 'idle';

      const isPM = agent.name === 'pm-agent' || agent.name === 'orchestrator';

      if (isNew) {
        const palette = roleToPalette(agent.name);
        // If this agent already has journey state (from a previous mount), skip
        // the spawn animation — just place them where they should be now.
        const existingJourney = _journeyStage.get(intId);

        if (isPM) {
          officeState.addAgent(intId, palette, 0, 'meeting-head-chair');
          _agentZone.set(intId, 'meeting_room');
        } else if (existingJourney) {
          // Returning agent — place in the zone matching their journey stage
          const resumeZone = journeyStageToZone(existingJourney.stage);
          const zoneRect = zones[resumeZone];
          const seat = zoneRect ? findSeatInZone(officeState, zoneRect) : null;
          officeState.addAgent(intId, palette, 0, seat ?? undefined);
          _agentZone.set(intId, resumeZone);
        } else {
          // Fresh agent — start in sleep_pod
          const sleepZone = zones['sleep_pod'];
          const sleepSeat = sleepZone
            ? findSeatInZone(officeState, sleepZone, _reservedSeats)
            : null;
          if (sleepSeat) _reservedSeats.add(sleepSeat);
          officeState.addAgent(intId, palette, 0, sleepSeat ?? undefined);
          _agentZone.set(intId, 'sleep_pod');
          _journeyStage.set(intId, { stage: 'sleep', arrivedAt: null, taskDone: false });
        }
      }

      // --- Journey system for non-PM workers ---
      const journey = _journeyStage.get(intId);
      const ch = officeState.characters.get(intId);
      if (journey && !isPM && ch) {
        const isSeated = ch.state === 'type';

        // Track if backend task completed (status goes idle/sleeping after working)
        if ((status === 'idle' || status === 'sleeping') && !journey.taskDone) {
          journey.taskDone = true;
        }

        if (journey.stage === 'sleep' || journey.stage === 'resting') {
          // Stay sleeping until backend says this agent is actually working
          if (status === 'waiting' || status === 'idle' || status === 'sleeping') {
            // Not our turn yet — stay in sleep_pod
            if (isSeated && !journey.arrivedAt) journey.arrivedAt = Date.now();
          } else if (status === 'working' || status === 'flow') {
            // Backend says go — skip meeting, go straight to work
            const workZone = zones['work_floor'];
            if (workZone) {
              const ws = findSeatInZone(officeState, workZone);
              if (ws) { officeState.reassignSeat(intId, ws); _agentZone.set(intId, 'work_floor'); }
            }
            _journeyStage.set(intId, { stage: 'toWork', arrivedAt: null, taskDone: false });
          }

        } else if (journey.stage === 'toMeeting') {
          if (isSeated) {
            _journeyStage.set(intId, { stage: 'meeting', arrivedAt: Date.now(), taskDone: journey.taskDone });
          }

        } else if (journey.stage === 'meeting') {
          if (journey.arrivedAt && Date.now() - journey.arrivedAt >= MEETING_SIT_MS) {
            const workZone = zones['work_floor'];
            if (workZone) {
              const ws = findSeatInZone(officeState, workZone);
              if (ws) { officeState.reassignSeat(intId, ws); _agentZone.set(intId, 'work_floor'); }
            }
            _journeyStage.set(intId, { stage: 'toWork', arrivedAt: null, taskDone: journey.taskDone });
            _reservedSeats.clear();
          }

        } else if (journey.stage === 'toWork') {
          if (isSeated) {
            _journeyStage.set(intId, { stage: 'working', arrivedAt: Date.now(), taskDone: journey.taskDone });
            officeState.setAgentActive(intId, true);
            officeState.setAgentTool(intId, 'Write');
          }

        } else if (journey.stage === 'working') {
          // New work arrived before the agent left its desk: keep working
          if (status === 'working' || status === 'flow') journey.taskDone = false;
          const elapsed = journey.arrivedAt ? Date.now() - journey.arrivedAt : 0;
          if (elapsed >= WORKING_MIN_MS && journey.taskDone) {
            _journeyStage.set(intId, { stage: 'done', arrivedAt: Date.now(), taskDone: true });
            officeState.setAgentTool(intId, null);
          }

        } else if (journey.stage === 'done') {
          if (status === 'working' || status === 'flow') {
            // New work arrived while showing "done!": back to the keyboard
            _journeyStage.set(intId, { stage: 'working', arrivedAt: Date.now(), taskDone: false });
            officeState.setAgentTool(intId, 'Write');
          } else if (journey.arrivedAt && Date.now() - journey.arrivedAt >= DONE_SHOW_MS) {
            const sleepZone = zones['sleep_pod'];
            if (sleepZone) {
              const ss = findSeatInZone(officeState, sleepZone);
              if (ss) { officeState.reassignSeat(intId, ss); _agentZone.set(intId, 'sleep_pod'); }
            }
            _journeyStage.set(intId, { stage: 'toSleep', arrivedAt: null, taskDone: true });
          }

        } else if (journey.stage === 'toSleep') {
          if (isSeated) {
            _journeyStage.set(intId, { stage: 'resting', arrivedAt: Date.now(), taskDone: true });
            officeState.setAgentTool(intId, null);
          }
        }
      }

      // --- Normal status-based zone mapping (post-journey or PM) ---
      const journeyNow = _journeyStage.get(intId);
      const inJourney = !!journeyNow;

      if (isPM) {
        officeState.setAgentActive(intId, true);
        officeState.setAgentTool(intId, null);
      } else if (inJourney) {
        // Journey system controls — don't override
      } else {
        const targetZone = statusToZone(status, false);
        const currentZone = _agentZone.get(intId) ?? 'sleep_pod';

        if (!isNew && targetZone !== currentZone) {
          const zoneRect = zones[targetZone];
          if (zoneRect) {
            const newSeat = findSeatInZone(officeState, zoneRect);
            if (newSeat) {
              officeState.reassignSeat(intId, newSeat);
              _agentZone.set(intId, targetZone);
            }
          }
        }

        const isActive = status === 'working' || status === 'flow' || status === 'meeting';
        officeState.setAgentActive(intId, isActive);

        if (status === 'working' || status === 'flow') {
          officeState.setAgentTool(intId, 'Write');
        } else {
          officeState.setAgentTool(intId, null);
        }
      }

      // Show waiting bubble for failed agents
      const char = officeState.characters.get(intId);
      if (char) {
        if (status === 'failed' && char.bubbleType !== 'waiting') {
          officeState.showWaitingBubble(intId);
        } else if (status !== 'failed' && char.bubbleType === 'waiting') {
          char.bubbleType = null;
          char.bubbleTimer = 0;
        }
      }
    }
  }

  function syncSelection(selectedUUID: string | null, officeState: OfficeState): void {
    if (selectedUUID === null) {
      officeState.selectedAgentId = null;
      return;
    }
    const intId = _uuidToInt.get(selectedUUID);
    officeState.selectedAgentId = intId ?? null;
  }

  function getJourneyStage(uuid: string): string | null {
    const intId = _uuidToInt.get(uuid);
    if (intId === undefined) return null;
    const j = _journeyStage.get(intId);
    return j?.stage ?? null;
  }

  return { getIntId, getUUID, syncAgents, syncSelection, getJourneyStage };
}

/** Map a journey stage back to its target zone (for resuming after remount) */
function journeyStageToZone(stage: JourneyStage): string {
  switch (stage) {
    case 'sleep': case 'toSleep': case 'resting': return 'sleep_pod';
    case 'toMeeting': case 'meeting': return 'meeting_room';
    case 'toWork': case 'working': case 'done': return 'work_floor';
  }
}
