import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import healthRoutes from './routes/health.js';
import { closePool } from './db/connection.js';

const app = express();
const port = Number(process.env.PORT || 3000);

app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json());
app.use('/api/health', healthRoutes);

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
