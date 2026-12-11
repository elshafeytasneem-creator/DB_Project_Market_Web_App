import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import session from 'express-session';
import { randomBytes } from 'node:crypto';
import healthRoutes from './routes/health.js';
import authRoutes from './routes/auth.js';
import dashboardRoutes from './routes/dashboard.js';
import customerRoutes from './routes/customer.js';
import partnerRoutes from './routes/partner.js';
import riderRoutes from './routes/rider.js';
import adminRoutes from './routes/admin.js';
import { closePool } from './db/connection.js';

const app = express();
const port = Number(process.env.PORT || 3000);
if (process.env.NODE_ENV === 'production' && !process.env.SESSION_SECRET) {
  throw new Error('SESSION_SECRET must be set in production.');
}
if (process.env.NODE_ENV === 'production') app.set('trust proxy', 1);

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173', credentials: true }));
app.use(express.json());
app.use(session({
  name: 'marketplace.sid',
  secret: process.env.SESSION_SECRET || randomBytes(32).toString('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 1000 * 60 * 60 * 8,
  },
}));
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/customer', customerRoutes);
app.use('/api/partner', partnerRoutes);
app.use('/api/rider', riderRoutes);
app.use('/api/admin', adminRoutes);

app.use((error, _request, response, _next) => {
  console.error('Unhandled API error:', error.message);
  response.status(500).json({ message: 'An unexpected server error occurred.' });
});

const server = app.listen(port, () => {
  console.log(`Marketplace API listening at http://localhost:${port}`);
});

async function shutdown() {
  server.close(async () => {
    await closePool().catch((error) => console.error('Error closing SQL Server pool:', error.message));
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
