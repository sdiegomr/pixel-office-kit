# Pixel Office: una oficina pixel art para ver trabajar a tus agentes de IA

![Pixel Office con datos de ejemplo](docs/screenshot.png)

Es solo la interfaz (React + Next.js), sin backend. Cada agente es un personaje de la oficina:

- Cuando **trabaja**, va a su mesa y teclea.
- Cuando está **libre**, se va a descansar a los sofás.
- Si **falla**, le sale un bocadillo de aviso.

Alrededor tienes la lista de agentes, las tareas, el chat y una barra de estado.

## Verlo en 1 minuto

```bash
npm install
npm run dev
```

Abre http://localhost:3000. Arranca con datos de ejemplo (`src/demo/mockFeed.ts`), así que no hace falta conectar nada.

## Conectarlo a tu backend

1. Crea `.env.local` con la URL de tu stream de eventos (Server-Sent Events):

   ```
   NEXT_PUBLIC_EVENTS_URL=https://tu-backend/events
   ```

2. Haz que tu backend mande cada evento como JSON `{ "type": ..., "data": {...}, "timestamp": 1734000000000 }`:

| `type` | `data` |
|---|---|
| `agents:spawned` | `{ agents: [{ id, name, color, status, zone }] }` |
| `agent:update` | `{ id, status, name?, color? }` |
| `tasks:created` | `{ tasks: [{ id, title, status }] }` |
| `task:status` | `{ id, status }` |
| `message:new` | `{ sender, content }` |

**Estados del agente:**
- `working` o `flow` → va a su mesa.
- `idle` o `sleeping` → se va a los sofás.
- `failed` → le sale un bocadillo de aviso.

Si un agente se llama `orchestrator` (o `pm-agent`), se sienta en la cabecera de la sala de reuniones.

**Estados de la tarea:** `todo`, `doing`, `done` y `failed`.

¿Usas WebSocket u otra cosa? Solo tienes que cambiar `src/hooks/useSSE.ts`, llamando a `onEvent(evento)` con cada mensaje que llegue.

El chat solo pinta tus mensajes en local. Para mandarlos a tu backend, conéctalo en `handleSend`, dentro de `src/app/page.tsx`.

## Qué hay dentro

| Ruta | Qué es |
|---|---|
| `public/office-assets/` | **El arte:** personajes, suelos, paredes, muebles y el plano de la oficina (`default-layout.json`: 28×16 casillas, con zona de trabajo, sala de reuniones y zona de descanso) |
| `src/office/` | El motor de la oficina: canvas, animaciones y caminos |
| `src/components/PixelOffice.tsx` | La oficina como componente React |
| `src/hooks/usePixelOffice.ts` | Convierte el estado de tus agentes en movimientos de los personajes |
| `src/components/` (resto) | Los paneles: `AgentRoster`, `Sidebar` (`TaskList` + `ChatPanel`), `StatusBar`, `NavBar` y `AgentStatusDashboard` (vista de tarjetas) |
| `src/demo/mockFeed.ts` | Los datos de ejemplo |

Para meterlo en tu propia app, copia `public/office-assets/`, `src/office/`, `src/hooks/` y los componentes que quieras. Los paneles usan Tailwind; la oficina en sí solo usa un canvas.

## Créditos y licencia

El motor y el arte de la oficina vienen de [Pixel Agents](https://github.com/pixel-agents-hq/pixel-agents), con licencia MIT, © 2026 Pablo De Lucca (ver `LICENSE`). Los personajes se basan en [Metro City de JIK-A-4](https://jik-a-4.itch.io/metrocity-free-topdown-character-pack).

Si lo publicas, mantén el fichero `LICENSE` y estos créditos.
