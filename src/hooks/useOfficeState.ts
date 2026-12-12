"use client";

import { useCallback, useState } from "react";
import { useSSE, type HQEvent } from "./useSSE";

export type AgentState = {
  id: string;
  name: string;
  color: string;
  status: string;
  zone: string;
};

export type TaskState = {
  id: string;
  title: string;
  status: string;
  agentName: string;
};

export type ChatMessage = {
  sender: string;
  content: string;
  timestamp: number;
};

// The chat keeps only the latest messages so a long-running session doesn't grow forever
const MAX_MESSAGES = 200;

export function useOfficeState() {
  const [agents, setAgents] = useState<Map<string, AgentState>>(new Map());
  const [tasks, setTasks] = useState<Map<string, TaskState>>(new Map());
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [latestEvent, setLatestEvent] = useState("");
  const [requirementStatus, setRequirementStatus] = useState("");

  const handleEvent = useCallback((event: HQEvent) => {
    const d = event.data;

    switch (event.type) {
      // Backend emits agents:spawned with an array of agents
      case "agents:spawned": {
        const spawned = d.agents as Array<{
          id: string;
          name: string;
          color: string;
          status: string;
          zone: string;
        }>;
        setAgents((prev) => {
          const next = new Map(prev);
          // Deduplicate by name: if a new agent shares a name with an existing
          // agent under a different ID, remove the stale entry first.
          const spawnedNames = new Set(spawned.map((a) => a.name));
          for (const [existingId, existing] of next) {
            if (spawnedNames.has(existing.name) && !spawned.some((a) => a.id === existingId)) {
              next.delete(existingId);
            }
          }
          for (const a of spawned) {
            next.set(a.id, {
              id: a.id,
              name: a.name,
              color: a.color,
              status: a.status ?? "idle",
              zone: a.zone ?? "work_floor",
            });
          }
          return next;
        });
        setLatestEvent(`${spawned.length} agents joined the office`);
        break;
      }

      // Backend emits agent:update with id, status, zone, name, color
      case "agent:update":
        setAgents((prev) => {
          const next = new Map(prev);
          const existing = next.get(d.id as string);
          next.set(d.id as string, {
            id: d.id as string,
            name: (d.name as string) ?? existing?.name ?? "Agent",
            color: (d.color as string) ?? existing?.color ?? "#38bdf8",
            status: (d.status as string) ?? existing?.status ?? "idle",
            zone: (d.zone as string) ?? existing?.zone ?? "work_floor",
          });
          return next;
        });
        setLatestEvent(`${d.name ?? d.id} → ${d.status} (${d.zone})`);
        break;

      // Backend emits tasks:created with an array of tasks
      case "tasks:created": {
        const created = d.tasks as Array<{
          id: string;
          title: string;
          status: string;
        }>;
        setTasks((prev) => {
          const next = new Map(prev);
          for (const t of created) {
            next.set(t.id, {
              id: t.id,
              title: t.title,
              status: t.status,
              agentName: "",
            });
          }
          return next;
        });
        setLatestEvent(`${created.length} tasks created`);
        break;
      }

      // Backend emits task:status with id, status, agentId
      case "task:status":
        setTasks((prev) => {
          const next = new Map(prev);
          const existing = next.get(d.id as string);
          if (existing) {
            next.set(d.id as string, {
              ...existing,
              status: d.status as string,
            });
          }
          return next;
        });
        setLatestEvent(`Task ${d.id} → ${d.status}`);
        break;

      // Backend emits message:new with sender, content, type
      case "message:new": {
        const sender = String(d.sender ?? "agent");
        const content = String(d.content ?? "");
        setMessages((prev) =>
          [...prev, { sender, content, timestamp: event.timestamp }].slice(-MAX_MESSAGES),
        );
        setLatestEvent(`${sender}: ${content.slice(0, 40)}`);
        break;
      }

      // agent.message removed — all chat messages now use message:new

      case "requirement:status":
      case "requirement:confirmed":
        setRequirementStatus(d.status as string ?? "confirmed");
        setLatestEvent(`Requirement: ${d.status ?? "confirmed"}`);
        break;

      case "connected":
        setLatestEvent("Connected to HQ");
        break;
    }
  }, []);

  const { connected } = useSSE(handleEvent);

  return {
    agents,
    tasks,
    messages,
    latestEvent,
    requirementStatus,
    connected,
    pushEvent: handleEvent,
  };
}
