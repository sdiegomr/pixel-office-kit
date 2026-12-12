"use client";

import { useMemo } from "react";

interface Agent {
  id: string;
  name: string;
  color: string;
  status: string;
  zone: string;
}

interface Task {
  id: string;
  title: string;
  status: string;
  agentId?: string | null;
}

interface Props {
  agents: Agent[];
  tasks: Task[];
  selectedAgentId: string | null;
  onAgentSelect: (id: string) => void;
  latestMessages: Map<string, string>;
}

const STATUS_COLORS: Record<string, string> = {
  working: "bg-green-500",
  idle: "bg-blue-500",
  waiting: "bg-yellow-500",
  sleeping: "bg-gray-600",
  failed: "bg-red-500",
  meeting: "bg-purple-500",
};

const STATUS_LABELS: Record<string, string> = {
  working: "Working",
  idle: "Idle",
  waiting: "Waiting for input",
  sleeping: "Done",
  failed: "Failed",
  meeting: "Meeting",
};

export default function AgentStatusDashboard({
  agents,
  tasks,
  selectedAgentId,
  onAgentSelect,
  latestMessages,
}: Props) {
  const agentTasks = useMemo(() => {
    const map = new Map<string, Task>();
    for (const t of tasks) {
      if (t.agentId) map.set(t.agentId, t);
    }
    return map;
  }, [tasks]);

  const doneCount = tasks.filter((t) => t.status === "done").length;
  const totalCount = tasks.length;
  const progress = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  if (agents.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-gray-500">
        <div className="text-center">
          <div className="text-4xl mb-3">📋</div>
          <div className="text-sm">Waiting for agents...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col p-4 overflow-y-auto">
      {/* Progress bar */}
      <div className="mb-4">
        <div className="flex justify-between text-xs text-gray-400 mb-1">
          <span>{doneCount}/{totalCount} tasks</span>
          <span>{progress}%</span>
        </div>
        <div className="w-full bg-gray-800 rounded-full h-2">
          <div
            className="bg-green-500 h-2 rounded-full transition-all duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* Agent cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-3">
        {agents.map((agent) => {
          const task = agentTasks.get(agent.id);
          const lastMsg = latestMessages.get(agent.name);
          const isSelected = agent.id === selectedAgentId;

          return (
            <button
              key={agent.id}
              onClick={() => onAgentSelect(agent.id)}
              className={`text-left p-3 rounded-lg border transition-all ${
                isSelected
                  ? "border-blue-500 bg-blue-500/10"
                  : "border-gray-700 bg-gray-800/50 hover:border-gray-600"
              }`}
            >
              <div className="flex items-center gap-2 mb-2">
                <div
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: agent.color }}
                />
                <span className="text-sm font-medium text-white">{agent.name}</span>
                <div className={`ml-auto w-2 h-2 rounded-full ${STATUS_COLORS[agent.status] || "bg-gray-500"}`} />
              </div>

              {task && (
                <div className="text-xs text-gray-400 mb-1 truncate">
                  {task.title}
                </div>
              )}

              <div className="text-xs text-gray-500">
                {STATUS_LABELS[agent.status] || agent.status}
              </div>

              {lastMsg && (
                <div className="text-xs text-gray-500 mt-1 truncate">
                  {lastMsg.slice(0, 80)}
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
