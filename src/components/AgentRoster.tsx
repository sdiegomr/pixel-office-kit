"use client";

import type { AgentState } from "@/hooks/useOfficeState";

const STATUS_BADGE: Record<string, { bg: string; label: string }> = {
  working:  { bg: "#22c55e", label: "working" },
  flow:     { bg: "#f97316", label: "flow" },
  meeting:  { bg: "#3b82f6", label: "meeting" },
  idle:     { bg: "#6b7280", label: "idle" },
  sleeping: { bg: "#8b5cf6", label: "sleeping" },
  failed:   { bg: "#ef4444", label: "failed" },
};

const DEFAULT_BADGE = { bg: "#6b7280", label: "idle" };

type AgentRosterProps = {
  agents: AgentState[];
  selectedAgentId: string | null;
  onSelect: (id: string | null) => void;
};

export default function AgentRoster({ agents, selectedAgentId, onSelect }: AgentRosterProps) {
  return (
    <div className="w-full h-full bg-[#13111e] flex flex-col shrink-0">
      <div className="px-3 py-2 text-[11px] font-mono text-[#f0b429] border-b border-gray-700/30 shrink-0">
        // agents
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {agents.length === 0 && (
          <div className="px-3 py-2 text-[10px] font-mono text-gray-600 italic">
            no agents spawned
          </div>
        )}
        {agents.map((agent) => {
          const badge = STATUS_BADGE[agent.status] ?? DEFAULT_BADGE;
          const isSelected = agent.id === selectedAgentId;
          return (
            <button
              key={agent.id}
              onClick={() => onSelect(isSelected ? null : agent.id)}
              className="w-full text-left px-3 py-2 flex items-center gap-2 hover:bg-white/5 transition-colors"
              style={{
                borderLeft: isSelected ? "2px solid #f0b429" : "2px solid transparent",
                background: isSelected ? "rgba(240,180,41,0.05)" : undefined,
              }}
            >
              <div
                className="w-8 h-8 shrink-0 flex items-center justify-center text-[9px] font-mono font-bold"
                style={{
                  background: agent.color + "33",
                  border: `1px solid ${agent.color}66`,
                  imageRendering: "pixelated",
                  color: agent.color,
                }}
              >
                {agent.name.slice(0, 2).toUpperCase()}
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[11px] font-mono text-gray-200 truncate">
                    {agent.name}
                  </span>
                  <span
                    className="shrink-0 px-1 py-0.5 rounded text-[8px] font-mono leading-none"
                    style={{ background: badge.bg + "33", color: badge.bg }}
                  >
                    {badge.label}
                  </span>
                </div>
                <div className="flex gap-0.5 mt-1">
                  {Array.from({ length: 10 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-1.5 flex-1"
                      style={{
                        background: i < 7 ? "#f0b429" : "rgba(240,180,41,0.15)",
                      }}
                    />
                  ))}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <div className="px-3 py-1.5 text-[9px] font-mono text-gray-600 border-t border-gray-700/30 shrink-0">
        {agents.length} agent{agents.length !== 1 ? "s" : ""} online
      </div>
    </div>
  );
}
