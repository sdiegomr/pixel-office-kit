"use client";

import type { TaskState, ChatMessage } from "@/hooks/useOfficeState";
import TaskList from "./TaskList";
import ChatPanel from "./ChatPanel";

type SidebarProps = {
  tasks: TaskState[];
  messages: ChatMessage[];
  requirementId: string | null;
  onNewRequirement: (msg: string) => void;
  onReply: (msg: string) => void;
};

export default function Sidebar({
  tasks,
  messages,
  requirementId,
  onNewRequirement,
  onReply,
}: SidebarProps) {
  return (
    <div className="w-full h-full bg-[#1a1726] flex flex-col min-h-0">
      <div className="px-3 py-2 text-[11px] font-mono text-[#f0b429] border-b border-gray-700/30 shrink-0">
        TASKS
      </div>
      <TaskList tasks={tasks} />
      <div className="border-t border-gray-700/50 flex-1 flex flex-col min-h-0">
        <ChatPanel
          messages={messages}
          requirementId={requirementId}
          onNewRequirement={onNewRequirement}
          onReply={onReply}
        />
      </div>
    </div>
  );
}
