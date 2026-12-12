"use client";

import { useMemo, useState, useCallback } from "react";
import { useOffice } from "@/components/OfficeProvider";
import AgentRoster from "@/components/AgentRoster";
import NavBar from "@/components/NavBar";
import PixelOffice from "@/components/PixelOffice";
import AgentStatusDashboard from "@/components/AgentStatusDashboard";
import Sidebar from "@/components/Sidebar";
import StatusBar from "@/components/StatusBar";

const SIDEBAR_DEFAULT = 280;
const SIDEBAR_MIN = 200;
const SIDEBAR_MAX = 500;

const LEFT_PANEL_DEFAULT = 200;
const LEFT_PANEL_MIN = 140;
const LEFT_PANEL_MAX = 400;

function toOfficeZone(zone: string): "work_floor" | "meeting_room" | "sleep_pod" {
  if (zone === "meeting_room") return "meeting_room";
  if (zone === "sleep_pod") return "sleep_pod";
  return "work_floor";
}

export default function Home() {
  const { agents, tasks, messages, latestEvent, connected, pushEvent } = useOffice();
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(null);
  const [sidebarWidth, setSidebarWidth] = useState(SIDEBAR_DEFAULT);
  const [leftPanelWidth, setLeftPanelWidth] = useState(LEFT_PANEL_DEFAULT);
  const [viewMode, setViewMode] = useState<"office" | "dashboard">("office");

  const makeDragHandler = useCallback(
    (
      setter: (w: number) => void,
      currentWidth: number,
      min: number,
      max: number,
      direction: "left" | "right",
    ) =>
      (e: React.MouseEvent) => {
        e.preventDefault();
        const startX = e.clientX;
        const startW = currentWidth;

        const onMouseMove = (ev: MouseEvent) => {
          const delta = ev.clientX - startX;
          // "right" panel: dragging left makes it wider; "left" panel: dragging right makes it wider
          const newWidth =
            direction === "right"
              ? Math.min(max, Math.max(min, startW - delta))
              : Math.min(max, Math.max(min, startW + delta));
          setter(newWidth);
        };

        const onMouseUp = () => {
          window.removeEventListener("mousemove", onMouseMove);
          window.removeEventListener("mouseup", onMouseUp);
        };

        window.addEventListener("mousemove", onMouseMove);
        window.addEventListener("mouseup", onMouseUp);
      },
    [],
  );

  const agentsList = useMemo(
    () => Array.from(agents.values()).map((a) => ({ ...a, zone: toOfficeZone(a.zone) })),
    [agents]
  );
  const tasksList = useMemo(() => Array.from(tasks.values()), [tasks]);

  const latestMessages = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of messages) {
      if (m.sender !== "user" && m.sender !== "system") {
        map.set(m.sender, m.content);
      }
    }
    return map;
  }, [messages]);

  const agentCount = agentsList.length;
  const tasksDone = tasksList.filter((t) => t.status === "done").length;
  const tasksTotal = tasksList.length;
  const messageCount = messages.length;

  // El chat solo pinta el mensaje en local. Aquí es donde lo mandarías a tu backend.
  function handleSend(msg: string) {
    pushEvent({ type: "message:new", data: { sender: "user", content: msg }, timestamp: Date.now() });
  }

  return (
    <div className="flex flex-col h-screen bg-[#0d1117]">
      <NavBar />
      <div className="flex flex-1 min-h-0">
        {/* Left panel: Agents */}
        <div style={{ width: leftPanelWidth, flexShrink: 0 }}>
          <AgentRoster
            agents={agentsList}
            selectedAgentId={selectedAgentId}
            onSelect={setSelectedAgentId}
          />
        </div>
        {/* Left drag handle */}
        <div
          onMouseDown={makeDragHandler(setLeftPanelWidth, leftPanelWidth, LEFT_PANEL_MIN, LEFT_PANEL_MAX, "left")}
          className="w-1 flex-shrink-0 cursor-col-resize bg-gray-700/50 hover:bg-blue-500/60 transition-colors"
          title="Drag to resize"
        />
        {/* Center panel: toggle between pixel office and dashboard */}
        <div className="flex-1 min-w-0 relative">
          <button
            onClick={() => setViewMode(viewMode === "office" ? "dashboard" : "office")}
            className="absolute top-2 right-2 z-10 px-2 py-1 text-xs bg-gray-800 border border-gray-600 rounded text-gray-300 hover:bg-gray-700 transition-colors"
          >
            {viewMode === "office" ? "Dashboard" : "Office"}
          </button>
          {viewMode === "office" ? (
            <PixelOffice
              agents={agentsList}
              latestMessages={latestMessages}
              selectedAgentId={selectedAgentId}
              onAgentSelect={setSelectedAgentId}
            />
          ) : (
            <AgentStatusDashboard
              agents={agentsList}
              tasks={tasksList}
              selectedAgentId={selectedAgentId}
              onAgentSelect={setSelectedAgentId}
              latestMessages={latestMessages}
            />
          )}
        </div>
        {/* Right drag handle */}
        <div
          onMouseDown={makeDragHandler(setSidebarWidth, sidebarWidth, SIDEBAR_MIN, SIDEBAR_MAX, "right")}
          className="w-1 flex-shrink-0 cursor-col-resize bg-gray-700/50 hover:bg-blue-500/60 transition-colors"
          title="Drag to resize"
        />
        {/* Right panel: Tasks + Chat */}
        <div style={{ width: sidebarWidth, flexShrink: 0 }}>
          <Sidebar
            tasks={tasksList}
            messages={messages}
            requirementId={null}
            onNewRequirement={handleSend}
            onReply={handleSend}
          />
        </div>
      </div>
      <StatusBar
        agentCount={agentCount}
        tasksDone={tasksDone}
        tasksTotal={tasksTotal}
        messageCount={messageCount}
        connected={connected}
        latestEvent={latestEvent}
      />
    </div>
  );
}
