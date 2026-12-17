import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  formatGeminiError,
  generateQuizFromBody,
  generateStudyPlanFromBody,
  rebalanceFromBody,
} from './api/_studyService.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

const app = express();
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/study/generate-plan', async (req, res) => {
  try {
    const result = await generateStudyPlanFromBody(req.body || {});
    res.json(result);
  } catch (error) {
    console.error('generate-plan error:', error);
    const { status, message } = formatGeminiError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/study/generate-quiz', async (req, res) => {
  try {
    const result = await generateQuizFromBody(req.body || {});
    res.json(result);
  } catch (error) {
    console.error('generate-quiz error:', error);
    const { status, message } = formatGeminiError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/study/rebalance', async (req, res) => {
  try {
    const result = await rebalanceFromBody(req.body || {});
    res.json(result);
  } catch (error) {
    console.error('rebalance error:', error);
    const { status, message } = formatGeminiError(error);
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Syllabist server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
