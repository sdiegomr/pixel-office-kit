"use client";

import { useEffect, useRef, useState } from "react";
import { startMockFeed } from "@/demo/mockFeed";

export type HQEvent = {
  type: string;
  data: Record<string, unknown>;
  timestamp: number;
};

// URL del stream de eventos (Server-Sent Events) de tu backend.
// Sin ella, la oficina se alimenta con datos de ejemplo (src/demo/mockFeed.ts).
const EVENTS_URL = process.env.NEXT_PUBLIC_EVENTS_URL;

export function useSSE(onEvent: (event: HQEvent) => void) {
  const [connected, setConnected] = useState(false);
  const onEventRef = useRef(onEvent);
  onEventRef.current = onEvent;

  useEffect(() => {
    if (!EVENTS_URL) {
      setConnected(true);
      return startMockFeed((event) => onEventRef.current(event));
    }

    const es = new EventSource(EVENTS_URL);

    es.onmessage = (e) => {
      try {
        const event: HQEvent = JSON.parse(e.data);
        if (event.type === "connected") setConnected(true);
        onEventRef.current(event);
      } catch {}
    };

    es.onerror = () => setConnected(false);
    es.onopen = () => setConnected(true);

    return () => es.close();
  }, []);

  return { connected };
}
