import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import compression from 'compression';
import { registerRoutes } from './routes';
import { errorHandler } from './errors';

const app = express();
const PORT = process.env.PORT ?? 4000;
const FRONTEND_URL = process.env.FRONTEND_URL || "https://finance-frontend-weld.vercel.app";


// ─── Security & Performance Optimizations ────────────
app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Response timing header for debugging and profiling
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    if (duration > 300) {
      console.warn(`[SLOW API] ${req.method} ${req.originalUrl} - ${duration}ms`);
    }
  });
  next();
});

// Gzip/Brotli compression: compresses JSON responses by 70-90%
app.use(
  compression({
    level: 6,
    threshold: 1024, // only compress responses above 1KB
  })
);

// ─── Middleware ──────────────────────────────────────
app.use(cors({
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (
      origin.includes('localhost') ||
      origin.includes('127.0.0.1') ||
      origin === FRONTEND_URL ||
      origin.endsWith('.vercel.app')
    ) {
      return callback(null, true);
    }
    if (process.env.NODE_ENV === 'production') {
      return callback(new Error('Not allowed by CORS'));
    }
    return callback(null, true);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-user-id', 'x-requested-with'],
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// ─── Routes ─────────────────────────────────────────
registerRoutes(app);

// ─── Global Error Handler ───────────────────────────
app.use(errorHandler);

// ─── Start Server ───────────────────────────────────
if (!process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`🚀 API server running on http://localhost:${PORT}`);
  });
}

export default app;
