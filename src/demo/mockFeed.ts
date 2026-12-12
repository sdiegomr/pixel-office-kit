import type { HQEvent } from "@/hooks/useSSE";

// Datos de ejemplo para ver la oficina sin backend.
// Emite los mismos eventos que tendría que mandar tu backend (ver README).

const AGENTS = [
  { id: "a-orchestrator", name: "orchestrator", color: "#f0b429" },
  { id: "a-coder", name: "coder", color: "#38bdf8" },
  { id: "a-researcher", name: "researcher", color: "#34d399" },
  { id: "a-reviewer", name: "reviewer", color: "#f472b6" },
  { id: "a-designer", name: "designer", color: "#a78bfa" },
  { id: "a-tester", name: "tester", color: "#fb923c" },
];

const TASKS = [
  "Fix login redirect",
  "Write API docs",
  "Review PR #42",
  "Design onboarding screen",
  "Research competitor pricing",
  "Add e2e tests for checkout",
  "Refactor billing module",
  "Update dependencies",
];

const TICK_MS = 1500;
const WORK_MS = 6000;
const FAILED_MS = 4000;
const FAIL_RATE = 0.15;

type Job = { task: number; since: number; failed: boolean };

export function startMockFeed(emit: (event: HQEvent) => void): () => void {
  const send = (type: string, data: Record<string, unknown>) =>
    emit({ type, data, timestamp: Date.now() });
  const createTasks = () =>
    send("tasks:created", {
      tasks: TASKS.map((title, i) => ({ id: `t${i}`, title, status: "todo" })),
    });

  const workers = AGENTS.filter((a) => a.name !== "orchestrator");
  const jobs = new Map<string, Job>();
  let taskStatus = TASKS.map(() => "todo");

  // Deferred so React Strict Mode (mount → unmount → mount in dev) doesn't emit the start twice
  const start = setTimeout(() => {
    send("connected", {});
    send("agents:spawned", {
      agents: AGENTS.map((a) => {
        const boss = a.name === "orchestrator";
        return { ...a, status: boss ? "working" : "idle", zone: boss ? "meeting_room" : "sleep_pod" };
      }),
    });
    createTasks();
    send("message:new", { sender: "system", content: "Demo mode: sample data, no backend connected." });
  }, 0);

  const timer = setInterval(() => {
    const now = Date.now();
    const agent = workers[Math.floor(Math.random() * workers.length)];
    const job = jobs.get(agent.id);

    if (!job) {
      let task = taskStatus.indexOf("todo");
      if (task === -1) {
        if (taskStatus.includes("doing")) return;
        taskStatus = TASKS.map(() => "todo");
        createTasks();
        task = 0;
      }
      taskStatus[task] = "doing";
      jobs.set(agent.id, { task, since: now, failed: false });
      send("message:new", { sender: "orchestrator", content: `${agent.name}, take "${TASKS[task]}"` });
      send("agent:update", { id: agent.id, status: "working", zone: "work_floor" });
      send("task:status", { id: `t${task}`, status: "doing" });
      return;
    }

    if (job.failed) {
      if (now - job.since < FAILED_MS) return;
      jobs.delete(agent.id);
      taskStatus[job.task] = "todo";
      send("agent:update", { id: agent.id, status: "idle", zone: "sleep_pod" });
      send("task:status", { id: `t${job.task}`, status: "todo" });
      return;
    }

    if (now - job.since < WORK_MS) return;

    if (Math.random() < FAIL_RATE) {
      jobs.set(agent.id, { ...job, since: now, failed: true });
      send("agent:update", { id: agent.id, status: "failed", zone: "work_floor" });
      send("task:status", { id: `t${job.task}`, status: "failed" });
      send("message:new", { sender: agent.name, content: `Hit an error on "${TASKS[job.task]}", needs a look` });
      return;
    }

    jobs.delete(agent.id);
    taskStatus[job.task] = "done";
    send("agent:update", { id: agent.id, status: "idle", zone: "sleep_pod" });
    send("task:status", { id: `t${job.task}`, status: "done" });
    send("message:new", { sender: agent.name, content: `Done: ${TASKS[job.task]}` });
  }, TICK_MS);

  return () => {
    clearTimeout(start);
    clearInterval(timer);
  };
}
