"use client";

import { useEffect, useState } from "react";

type StatusBarProps = {
  agentCount: number;
  tasksDone: number;
  tasksTotal: number;
  messageCount: number;
  connected: boolean;
  latestEvent: string;
};

export default function StatusBar({
  agentCount,
  tasksDone,
  tasksTotal,
  messageCount,
  connected,
}: StatusBarProps) {
  const [clock, setClock] = useState("");

  useEffect(() => {
    function tick() {
      const now = new Date();
      setClock(
        now.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
      );
    }
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const tasksRunning = tasksTotal - tasksDone;

  return (
    <div className="h-7 bg-[#080b10] border-t border-gray-800/60 flex items-center px-3 gap-3 text-[10px] font-mono shrink-0">
      <span className="flex items-center gap-1.5 text-[#f0b429]">
        <span className="w-1.5 h-1.5 rounded-full bg-[#f0b429]" />
        Pixel Office
      </span>
      <span className="text-gray-700">|</span>
      <span className="text-gray-400">
        {agentCount} agent{agentCount !== 1 ? "s" : ""}
        <span className="text-gray-600"> · </span>
        {tasksRunning} task{tasksRunning !== 1 ? "s" : ""} running
        <span className="text-gray-600"> · </span>
        {messageCount} message{messageCount !== 1 ? "s" : ""}
      </span>
      <span className="flex-1" />
      <span className="flex items-center gap-1.5 text-gray-400">
        <span
          className={`w-1.5 h-1.5 rounded-full ${connected ? "bg-green-500" : "bg-red-500"}`}
        />
        {clock}
      </span>
    </div>
  );
}
