"use client";

import type { TaskState } from "@/hooks/useOfficeState";

type TaskListProps = {
  tasks: TaskState[];
};

const statusDot: Record<string, string> = {
  todo: "bg-gray-500",
  doing: "bg-blue-500",
  done: "bg-green-500",
  failed: "bg-red-500",
};

export default function TaskList({ tasks }: TaskListProps) {
  const doneCount = tasks.filter((t) => t.status === "done").length;
  const total = tasks.length;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;

  return (
    <div className="flex flex-col">
      <div className="px-2 py-1 text-[10px] font-bold text-gray-500 uppercase tracking-wider border-b border-gray-700/50">
        Tasks
      </div>
      <div className="px-2 py-1 space-y-0.5 max-h-[140px] overflow-y-auto">
        {tasks.length === 0 && (
          <div className="text-[10px] text-gray-600 italic">No tasks yet</div>
        )}
        {tasks.map((task) => (
          <div key={task.id} className="flex items-center gap-1.5 text-[10px]">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot[task.status] ?? "bg-gray-500"}`}
            />
            <span
              className={`truncate ${task.status === "done" ? "line-through text-gray-500" : "text-gray-300"}`}
            >
              {task.title}
            </span>
            {task.agentName && (
              <span className="text-gray-600 ml-auto shrink-0 font-mono">
                {task.agentName}
              </span>
            )}
          </div>
        ))}
      </div>
      {total > 0 && (
        <div className="px-2 py-1 border-t border-gray-700/50">
          <div className="flex items-center justify-between text-[10px] text-gray-500 mb-0.5 font-mono">
            <span>
              {doneCount}/{total} done
            </span>
            <span>{pct}%</span>
          </div>
          <div className="h-1 bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-green-600 to-green-400 transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
