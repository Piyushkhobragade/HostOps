import { Router, Request, Response } from 'express';
import prisma from '../lib/prisma';
import { register } from '../monitoring/prometheus';
import { env } from '../config/env';
import { isHealthy as aiHealth } from '../services/ai/gemini';
import { getSchedulerStatus } from '../services/scheduler';

const router = Router();

// Liveness probe (Kubernetes /healthz)
router.get('/healthz', (req: Request, res: Response) => {
  res.status(200).json({ status: 'ok' });
});

// Readiness probe (Kubernetes /readyz)
router.get('/readyz', async (req: Request, res: Response) => {
  try {
    // Check DB connection
    await prisma.$queryRaw`SELECT 1`;
    res.status(200).json({ status: 'ok', db: 'connected' });
  } catch (error) {
    res.status(503).json({ status: 'error', db: 'disconnected' });
  }
});

// Prometheus metrics endpoint
router.get('/metrics', async (req: Request, res: Response) => {
  // Guard with token if configured
  if (env.METRICS_TOKEN) {
    const authHeader = req.headers.authorization;
    if (!authHeader || authHeader !== `Bearer ${env.METRICS_TOKEN}`) {
      return res.status(401).send('Unauthorized');
    }
  }

  res.set('Content-Type', register.contentType);
  res.end(await register.metrics());
});

/**
 * GET /health/ai
 *
 * Composite AI subsystem health check.
 * Returns live status for: PostgreSQL, Gemini, Intelligence Scheduler.
 * Never throws — all checks are isolated. Always returns 200 with a status object.
 */
router.get('/health/ai', async (_req: Request, res: Response) => {
  const [dbResult, aiResult] = await Promise.allSettled([
    prisma.$queryRaw`SELECT 1`.then(() => ({ ok: true })).catch((e: unknown) => ({
      ok: false,
      error: 'Database unavailable',
    })),
    aiHealth(),
  ]);

  const db = dbResult.status === 'fulfilled' ? dbResult.value : { ok: false, error: 'DB check failed' };
  const aiState = aiResult.status === 'fulfilled' ? aiResult.value : { ok: false, reachable: false, error: 'AI check failed' };
  const scheduler = getSchedulerStatus();

  const allHealthy = (db as { ok: boolean }).ok && (aiState as { ok: boolean }).ok && scheduler.running;

  res.status(200).json({
    status: allHealthy ? 'healthy' : 'degraded',
    timestamp: new Date().toISOString(),
    components: {
      database: db,
      ai: aiState,
      scheduler: { running: scheduler.running },
    },
  });
});

export default router;
