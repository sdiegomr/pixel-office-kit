"use client";

import { useEffect, useRef, useState } from "react";
import type { ChatMessage } from "@/hooks/useOfficeState";

type ChatPanelProps = {
  messages: ChatMessage[];
  requirementId: string | null;
  onNewRequirement: (msg: string) => void;
  onReply: (msg: string) => void;
};

/** Strip markdown noise so chat is readable at 10px */
function cleanMarkdown(text: string): string {
  return text
    .replace(/^#{1,6}\s+/gm, "")        // strip headings
    .replace(/\*\*(.+?)\*\*/g, "$1")     // bold → plain
    .replace(/\*(.+?)\*/g, "$1")         // italic → plain
    .replace(/__(.+?)__/g, "$1")         // bold alt
    .replace(/_(.+?)_/g, "$1")           // italic alt
    .replace(/`{3}[\s\S]*?`{3}/g, "")   // remove code blocks
    .replace(/`(.+?)`/g, "$1")           // inline code → plain
    .replace(/^[-*]\s+/gm, "• ")         // list markers → bullet
    .replace(/^\d+\.\s+/gm, "• ")        // numbered list → bullet
    .replace(/\[(.+?)\]\(.+?\)/g, "$1")  // links → text only
    .replace(/^>\s+/gm, "")             // blockquotes
    .replace(/\n{2,}/g, "\n")           // collapse blank lines
    .trim();
}

const senderColor: Record<string, string> = {
  user: "text-green-400",
  pm: "text-red-400",
  system: "text-gray-500",
};

function getSenderColor(sender: string): string {
  return senderColor[sender] ?? "text-blue-400";
}

export default function ChatPanel({
  messages,
  requirementId,
  onNewRequirement,
  onReply,
}: ChatPanelProps) {
  const [input, setInput] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  function send() {
    const text = input.trim();
    if (!text) return;
    if (requirementId) {
      onReply(text);
    } else {
      onNewRequirement(text);
    }
    setInput("");
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <div className="px-2 py-1 text-[10px] font-bold text-gray-500 uppercase tracking-wider border-b border-gray-700/50">
        Chat
      </div>
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-2 py-1 space-y-1 min-h-0"
      >
        {messages.map((msg, i) => (
          <div key={i} className="text-[10px] leading-tight">
            <span className={`font-bold ${getSenderColor(msg.sender)}`}>
              {msg.sender}
            </span>
            <span className="text-gray-300"> {cleanMarkdown(msg.content)}</span>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-1 p-1 border-t border-gray-700/50">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={requirementId ? "Reply..." : "What do you need?"}
          className="flex-1 bg-[#1e1b2e] text-[10px] text-gray-200 px-2 py-1 rounded outline-none placeholder-gray-600"
        />
        <button
          onClick={send}
          className="text-[10px] px-2 py-1 bg-blue-600 hover:bg-blue-500 rounded text-white font-bold"
        >
          Send
        </button>
      </div>
    </div>
  );
}
