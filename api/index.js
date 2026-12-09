import express from 'express';
import cors from 'cors';
import { initDatabase } from '../server/src/db/index.js';
import { apiRouter } from '../server/src/routes/api.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '32kb' }));

let dbInitPromise = null;
app.use(async (_req, _res, next) => {
  if (!dbInitPromise) {
    dbInitPromise = initDatabase().catch(() => null);
  }
  await dbInitPromise;
  next();
});

app.use('/api', apiRouter);

export default app;
