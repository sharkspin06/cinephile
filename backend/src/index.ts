import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createServer } from 'http';
import { Server } from 'socket.io';
import authRoutes from './routes/auth.routes';
import profileRoutes from './routes/profile.routes';
import userRoutes from './routes/user.routes';
import matchRoutes from './routes/match.routes';
import messageRoutes from './routes/message.routes';
import safetyRoutes from './routes/safety.routes';
import accountRoutes from './routes/account.routes';
import passRoutes from './routes/pass.routes';
import betaRoutes from './routes/beta.routes';
import pushRoutes from './routes/push.routes';
import { verificationRoutes, adminVerificationRoutes } from './routes/verification.routes';
import { initializeSocket } from './socket/socket';

dotenv.config();

const app = express();
const httpServer = createServer(app);

// CORS configuration for multiple origins
const allowedOrigins = [
  'http://localhost:3000',
  'http://localhost',
  'https://localhost',
  'capacitor://localhost',
  // Website (the bare domain redirects to www). The old matchflix-frontend.vercel.app address is retired.
  'https://cinephileph.com',
  'https://www.cinephileph.com',
  process.env.FRONTEND_URL,
].filter(Boolean);

const corsOptions = {
  origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
    // Allow requests with no origin (like mobile apps or curl requests)
    // Outside production, any localhost port is fine (the dev server moves to 3001+ when 3000 is taken)
    const localDev = process.env.NODE_ENV !== 'production' && !!origin && /^http:\/\/localhost:\d+$/.test(origin);
    if (!origin || allowedOrigins.includes(origin) || localDev) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
};

const io = new Server(httpServer, {
  cors: corsOptions,
});
// Lets HTTP handlers (e.g. sending a photo) broadcast over the socket: req.app.get('io')
app.set('io', io);

// Middleware
// Render (and most hosts) sit behind one proxy: use the visitor's real address for rate limits
app.set('trust proxy', 1);
app.use(cors(corsOptions));
app.use(express.json());
app.use('/uploads', express.static('uploads'));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/users', userRoutes);
app.use('/api/matches', matchRoutes);
app.use('/api/likes', matchRoutes); // Also mount match routes at /api/likes for convenience
app.use('/api/passes', passRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/safety', safetyRoutes);
app.use('/api/account', accountRoutes);
app.use('/api/beta', betaRoutes);
app.use('/api/push', pushRoutes);
app.use('/api/verification', verificationRoutes);
app.use('/api/admin/verifications', adminVerificationRoutes);

// Root endpoint and health check (hosting uptime checks call these)
app.get('/', (_req, res) => {
  res.json({ name: 'Cinephile API', status: 'running' });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Initialize Socket.io
initializeSocket(io);

const PORT = process.env.PORT || 5000;

httpServer.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 Socket.io server ready`);
});

export { io };
