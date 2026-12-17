import type { Request, Response } from 'express';
import { formatGeminiError, generateQuizFromBody } from '../_studyService.ts';

export default async function handler(req: Request, res: Response) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const result = await generateQuizFromBody(body);
    res.status(200).json(result);
  } catch (error) {
    console.error('generate-quiz error:', error);
    const { status, message } = formatGeminiError(error);
    res.status(status).json({ error: message });
  }
}
