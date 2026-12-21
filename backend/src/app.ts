import express from 'express';
import { register } from "./monitoring/prometheus";
import { prometheusMiddleware } from "./middleware/prometheus.middleware";
import cors from 'cors';
import prisma from './lib/prisma';
import authRoutes from './routes/auth.routes';
import residentRoutes from './routes/resident.routes';
import roomRoutes from './routes/room.routes';
import attendanceRoutes from './routes/attendance.routes';
import summaryRoutes from './routes/summary.routes';
import visitorRoutes from './routes/visitor.routes';
import feeRoutes from './routes/fee.routes';
import analyticsRoutes from './routes/analytics.routes';
import assetRoutes from './routes/asset.routes';
import maintenanceRoutes from './routes/maintenance.routes';
import messRoutes from './routes/mess.routes';
import studentRoutes from './routes/student.routes';
import knowledgeRoutes from './routes/knowledge.routes';
import copilotRoutes from './routes/copilot.routes';
import intelligenceRoutes from './routes/intelligence.routes';
import digitaltwinRoutes from './routes/digitaltwin.routes';
import dashboardRoutes from './routes/dashboard.routes';
import admissionRoutes from './routes/admission.routes';
import { verifyToken } from './middleware/auth.middleware';
import { initializeDatabase } from './startup/database';
import { bootstrapApplication } from './startup/bootstrap';
import { stopScheduler } from './startup/bootstrap';
import helmet from 'helmet';
import pinoHttp from 'pino-http';
import { env } from './config/env';
import { logger } from './lib/logger';
import { errorHandler } from './middleware/errorHandler';
import { generalLimiter, authLimiter } from './middleware/rateLimiter';
import healthRoutes from './routes/health.routes';
import crypto from 'crypto';

const app = express();
app.use(prometheusMiddleware);
const PORT = env.PORT;
app.use(helmet());
app.use(pinoHttp({ 
    logger,
    genReqId: function (req, res) {
        const id = crypto.randomUUID();
        res.setHeader('X-Request-Id', id);
        return id;
    }
}));
app.use(generalLimiter);
app.use(cors());
app.use(express.json());
// Health and Metrics endpoints
app.use("/", healthRoutes);

app.get("/metrics", async (_req, res) => {
    res.set("Content-Type", register.contentType);
    res.end(await register.metrics());
});

app.get("/", (_req, res) => {
    res.send("Smart Hostel API is running");
});// Specific rate limiter for login
app.use('/api/auth/login', authLimiter);
// Public routes (no authentication required)
app.use('/api/auth', authRoutes);
// Protected routes (require authentication + role-based access)
app.use('/api/admissions', verifyToken, admissionRoutes);
app.use('/api/residents', verifyToken, residentRoutes);
app.use('/api/rooms', verifyToken, roomRoutes);
app.use('/api/attendance', verifyToken, attendanceRoutes);
app.use('/api/summary', verifyToken, summaryRoutes);
app.use('/api/visitors', verifyToken, visitorRoutes);
app.use('/api/fees', verifyToken, feeRoutes);
app.use('/api/analytics', verifyToken, analyticsRoutes);
app.use('/api/assets', verifyToken, assetRoutes);
app.use('/api/maintenance', verifyToken, maintenanceRoutes);
app.use('/api/mess/subscriptions', verifyToken, messRoutes);
app.use('/api/student', verifyToken, studentRoutes);
app.use('/api/knowledge', verifyToken, knowledgeRoutes);
app.use('/api/copilot', verifyToken, copilotRoutes);
app.use('/api', verifyToken, intelligenceRoutes);
app.use('/api/twin', verifyToken, digitaltwinRoutes);
app.use('/api/dashboard', verifyToken, dashboardRoutes);
// Global Error Handler (must be the last middleware)
app.use(errorHandler);
let server: import('http').Server | undefined;
let closing = false;
const startServer = async () => {
    try {
        await initializeDatabase();
        await bootstrapApplication();

        if (closing) return;
        server = app.listen(PORT, () => {
            logger.info(`Server is running on port ${PORT}`);
        });
    } catch (err) {
        logger.fatal({ err }, 'Fatal error during startup');
        process.exit(1);
    }
};

async function shutdown() {
    if (closing) return;
    closing = true;
    const deadline = setTimeout(() => process.exit(1), 10000);
    deadline.unref();
    try {
        stopScheduler();
        const listener = server;
        if (listener) {
            await new Promise<void>((resolve, reject) => {
                listener.close(err => err ? reject(err) : resolve());
            });
        }
        await prisma.$disconnect();
        process.exit(0);
    } catch (err) {
        logger.error({ err }, 'Shutdown failed');
        process.exit(1);
    }
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
startServer();
