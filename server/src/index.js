import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { initDatabase } from './db/index.js';
import { apiRouter } from './routes/api.js';

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '32kb' }));

app.use('/api', apiRouter);

initDatabase().then((status) => {
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Home Next API] Listening on http://127.0.0.1:${PORT} (DB mode: ${status.mode})`);
  });
});
