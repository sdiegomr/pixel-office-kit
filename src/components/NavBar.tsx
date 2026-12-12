"use client";

export default function NavBar() {
  return (
    <div className="h-9 bg-[#0d0b16] border-b border-gray-700/30 flex items-center px-4 gap-6 shrink-0">
      <span className="text-[12px] font-mono font-bold text-[#f0b429] mr-2">
        PIXEL_OFFICE
      </span>
      <div className="flex items-center bg-[#1a1726] rounded-xl overflow-hidden border border-gray-700/50">
        <span
          className="px-3 py-1 text-[10px] font-mono font-bold"
          style={{ background: "#f0b429", color: "#0d0b16" }}
        >
          OFFICE
        </span>
      </div>
    </div>
  );
}
