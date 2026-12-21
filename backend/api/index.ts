import { buildContainer } from '../src/presentation/container';
import { createApp } from '../src/presentation/http/app';
import { DelegatingRealtimeGateway } from '../src/infrastructure/realtime/delegating-realtime.gateway';

/**
 * Entrypoint serverless da Vercel.
 *
 * A Vercel não mantém um processo Node com `httpServer.listen` nem suporta
 * WebSockets persistentes (Socket.IO). Aqui exportamos apenas o app Express:
 * a API REST funciona por invocação; o gateway de tempo real fica sem delegate
 * (no-op). Para tempo real real, use um host persistente (Render/Railway/VPS).
 */
const realtime = new DelegatingRealtimeGateway();
const app = createApp(buildContainer(realtime));

export default app;
