/**
 * Admin · live job log stream (SSE).
 *
 * GET /api/v1/admin/collect/jobs/[id]/logs/stream
 *
 * Spec: docs/05-collector-integration.md §6.3 + docs/03-spec.md §4.2.
 *
 * Subscribes to Redis channel `collect:logs:<jobId>` and forwards each event
 * to the connected admin browser. The browser's EventSource auto-reconnects;
 * if the worker process crashes the channel just goes silent until restart.
 *
 * RBAC: requires `collect:read`.
 * Read-only stream — no AuditLog row.
 */
import { auth, hasPermission } from '@nebula/auth';
import { prisma } from '@nebula/db';

import { getSubscriber, logChannel } from '@/server/queue';

export const dynamic = 'force-dynamic';

export async function GET(
  _req: Request,
  { params }: { params: { id: string } },
): Promise<Response> {
  // SSE responses are streams — `handleApi` is unsuitable. Inline the gate.
  const session = await auth();
  if (!session?.user) {
    return new Response(JSON.stringify({ error: { code: 'AUTH.REQUIRED' } }), {
      status: 401,
      headers: { 'content-type': 'application/json' },
    });
  }
  if (!hasPermission(session, 'collect:read')) {
    return new Response(JSON.stringify({ error: { code: 'PERMISSION.DENIED' } }), {
      status: 403,
      headers: { 'content-type': 'application/json' },
    });
  }

  const jobId = params.id;

  // Validate that the job exists before opening the long-lived stream.
  const exists = await prisma.collectJob.findUnique({ where: { id: jobId }, select: { id: true } });
  if (!exists) {
    return new Response(JSON.stringify({ error: { code: 'JOB.NOT_FOUND' } }), {
      status: 404,
      headers: { 'content-type': 'application/json' },
    });
  }

  const channel = logChannel(jobId);
  const subscriber = getSubscriber();
  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start: async (controller) => {
      const onMessage = (chan: string, message: string) => {
        if (chan !== channel) return;
        controller.enqueue(encoder.encode(`data: ${message}\n\n`));
      };
      subscriber.on('message', onMessage);
      await subscriber.subscribe(channel);

      // Initial ping so the browser EventSource resolves quickly.
      controller.enqueue(encoder.encode(`event: open\ndata: {"jobId":"${jobId}"}\n\n`));

      // Keep-alive comment every 30s; without traffic some proxies time out
      // server-sent-event responses.
      const keepAlive = setInterval(() => {
        controller.enqueue(encoder.encode(': keep-alive\n\n'));
      }, 30_000);

      const teardown = async () => {
        clearInterval(keepAlive);
        subscriber.off('message', onMessage);
        try {
          await subscriber.unsubscribe(channel);
        } catch {
          /* ignore */
        }
      };

      const onClose = () => {
        void teardown();
        try {
          controller.close();
        } catch {
          /* already closed */
        }
      };

      // ReadableStream `cancel` runs on client disconnect.
      (controller as { _onClose?: () => void })._onClose = onClose;
    },
    cancel(): void {
      const ctrl = this as unknown as { _onClose?: () => void };
      ctrl._onClose?.();
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    },
  });
}
