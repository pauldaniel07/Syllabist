import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import type {
  DayOfWeek,
  GeneratedPlanPayload,
  QuizDifficulty,
  QuizQuestion,
  SessionType,
  TopicPriority,
} from './src/types/study.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const VALID_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const VALID_PRIORITIES: TopicPriority[] = ['high', 'medium', 'low'];
const VALID_SESSION_TYPES: SessionType[] = ['deep_study', 'practice', 'revision'];

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function isTransientError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message : String(error);
  return (
    msg.includes('503') ||
    msg.includes('500') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('429') ||
    msg.includes('ECONNRESET')
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`504 ${label} timed out after ${ms}ms`));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      if (!isTransientError(error) || attempt === maxRetries) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

async function runJsonInteraction(
  ai: GoogleGenAI,
  params: {
    input: Parameters<GoogleGenAI['interactions']['create']>[0]['input'];
    system_instruction: string;
    schema: Record<string, unknown>;
  }
) {
  try {
    return await withTimeout(
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: params.input,
        system_instruction: params.system_instruction,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.schema,
        },
      }),
      14000,
      'gemini-4-hydrogen'
    );
  } catch (primaryError) {
    const msg = primaryError instanceof Error ? primaryError.message : String(primaryError);
    if (!isTransientError(primaryError) && !msg.includes('504')) {
      throw primaryError;
    }
    console.warn('gemini-4-hydrogen unavailable or slow, falling back to gemini-3.5-flash-lite:', msg);
    return await withRetry(
      () =>
        withTimeout(
          ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: params.input,
            system_instruction: params.system_instruction,
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: params.schema,
            },
          }),
          25000,
          'gemini-3.5-flash-lite'
        ),
      1
    );
  }
}

function clampStr(value: unknown, maxLen: number, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLen);
}

function normalizeDate(value: unknown, fallback: string): string {
  if (typeof value === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(value.trim())) {
    return value.trim();
  }
  return fallback;
}

function normalizeTime(value: unknown, fallback = '18:00'): string {
  if (typeof value === 'string') {
    const match = value.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (match) {
      const h = Math.min(23, Math.max(0, Number(match[1])));
      const m = Math.min(59, Math.max(0, Number(match[2])));
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
  }
  return fallback;
}

function addDaysIso(baseIso: string, offsetDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

function dayOfWeekFromIso(isoDate: string): DayOfWeek {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const map: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return map[dt.getUTCDay()];
}

function formatGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'The Gemini API key appears invalid or lacks permission. Please verify it in Settings > Secrets.',
    };
  }
  if (raw.includes('503') || raw.includes('UNAVAILABLE') || raw.includes('high demand')) {
    return {
      status: 503,
      message: 'The AI service is temporarily busy due to high demand. Please wait a few seconds and try again.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Gemini API rate limit or quota reached. Please wait a moment and try again.',
    };
  }
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return {
      status: 500,
      message: 'Server Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to generate study content with Gemini.',
  };
}

const app = express();
app.use(express.json({ limit: '12mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.post('/api/study/generate-plan', async (req, res) => {
  try {
    const {
      courseTitle,
      syllabusText,
      fileBase64,
      fileMimeType,
      examDate,
      weeklyHours,
      sessionLengthMinutes,
      preferredDays,
      todayIso,
    } = req.body as {
      courseTitle?: string;
      syllabusText?: string;
      fileBase64?: string;
      fileMimeType?: string;
      examDate?: string;
      weeklyHours?: number;
      sessionLengthMinutes?: number;
      preferredDays?: DayOfWeek[];
      todayIso?: string;
    };

    const hasText = typeof syllabusText === 'string' && syllabusText.trim().length >= 20;
    const hasFile = typeof fileBase64 === 'string' && fileBase64.length > 0 && typeof fileMimeType === 'string';

    if (!hasText && !hasFile) {
      res.status(400).json({ error: 'Please paste your syllabus text (at least 20 characters) or upload a syllabus file.' });
      return;
    }

    const baseDate = normalizeDate(todayIso, new Date().toISOString().slice(0, 10));
    const targetExamDate = normalizeDate(examDate, addDaysIso(baseDate, 42));
    const safeWeeklyHours = Math.min(80, Math.max(1, Number(weeklyHours) || 8));
    const safeSessionLen = Math.min(180, Math.max(25, Math.round(Number(sessionLengthMinutes) || 60)));
    const safeDays: DayOfWeek[] = Array.isArray(preferredDays) && preferredDays.length > 0
      ? preferredDays.filter((d): d is DayOfWeek => VALID_DAYS.includes(d))
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Sat'];
    const finalDays: DayOfWeek[] = safeDays.length > 0 ? safeDays : ['Mon', 'Wed', 'Fri'];

    const promptText = `
You are an expert academic strategist and curriculum designer.
Analyze the provided course syllabus and generate a realistic, deeply structured personalized study plan.

Student constraints:
- Today's date: ${baseDate}
- Target exam / completion date: ${targetExamDate}
- Course title hint: ${courseTitle ? courseTitle.trim() : 'Infer from syllabus'}
- Weekly study budget: ${safeWeeklyHours} hours/week
- Preferred session length: ${safeSessionLen} minutes per block
- Preferred study days: ${finalDays.join(', ')}

Instructions:
1. Extract 6 to 14 distinct, concrete syllabus topics organized by moduleName (in logical learning order). Assign realistic estimatedHours (between 1 and 12) and priority ("high", "medium", or "low"). Give each topic a short unique tempId like "t1", "t2", etc.
2. Generate 10 to 16 concrete upcoming timetable study sessions spanning the next 2 weeks starting from ${baseDate} (and before ${targetExamDate}). Only schedule sessions on the student's preferred days (${finalDays.join(', ')}) or closest valid days, with realistic 24-hour startTime ("HH:MM", e.g., "09:00", "14:00", "18:30") and durationMinutes near ${safeSessionLen}. Mix "deep_study", "practice", and "revision" blocks. Each session must reference a valid topicTempId and topicTitle.
3. Generate 6 to 12 spaced-repetition revision checkpoints across the high/medium priority topics with intervals (1, 3, 7, 14 days from ${baseDate}), each containing a specific active-recall promptQuestion grounded in the syllabus content.
4. Provide a concise 2-3 sentence course summary and a clean excerpt of key syllabus themes (under 1500 chars).
`;

    const inputPayload = hasFile && fileMimeType === 'application/pdf'
      ? [
          {
            type: 'document' as const,
            mime_type: 'application/pdf',
            data: fileBase64!,
          },
          {
            type: 'text' as const,
            text: `${promptText}\n\nAdditional notes from student:\n${syllabusText || ''}`,
          },
        ]
      : `${promptText}\n\nSYLLABUS CONTENT:\n${(syllabusText || '').slice(0, 28000)}`;

    const ai = getAiClient();
    const interaction = await runJsonInteraction(ai, {
      input: inputPayload,
      system_instruction:
        'You produce accurate, syllabus-grounded academic study plans in strict JSON matching the schema. Never invent unrelated topics.',
      schema: {
        type: 'object',
        properties: {
          courseTitle: { type: 'string' },
          subject: { type: 'string' },
          summary: { type: 'string' },
          syllabusExcerpt: { type: 'string' },
          topics: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                tempId: { type: 'string' },
                moduleName: { type: 'string' },
                title: { type: 'string' },
                description: { type: 'string' },
                estimatedHours: { type: 'number' },
                priority: { type: 'string', enum: ['high', 'medium', 'low'] },
              },
              required: ['tempId', 'moduleName', 'title', 'description', 'estimatedHours', 'priority'],
            },
          },
          sessions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                topicTempId: { type: 'string' },
                topicTitle: { type: 'string' },
                dayOfWeek: { type: 'string', enum: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] },
                scheduledDate: { type: 'string' },
                startTime: { type: 'string' },
                durationMinutes: { type: 'number' },
                sessionType: { type: 'string', enum: ['deep_study', 'practice', 'revision'] },
                focusNote: { type: 'string' },
              },
              required: [
                'topicTempId',
                'topicTitle',
                'dayOfWeek',
                'scheduledDate',
                'startTime',
                'durationMinutes',
                'sessionType',
                'focusNote',
              ],
            },
          },
          revisions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                topicTempId: { type: 'string' },
                topicTitle: { type: 'string' },
                dueDate: { type: 'string' },
                intervalDays: { type: 'integer' },
                repetitionNumber: { type: 'integer' },
                promptQuestion: { type: 'string' },
              },
              required: ['topicTempId', 'topicTitle', 'dueDate', 'intervalDays', 'repetitionNumber', 'promptQuestion'],
            },
          },
        },
        required: ['courseTitle', 'subject', 'summary', 'syllabusExcerpt', 'topics', 'sessions', 'revisions'],
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty response while analyzing the syllabus.' });
      return;
    }

    const parsed = JSON.parse(rawText) as Partial<GeneratedPlanPayload>;
    const rawTopics = Array.isArray(parsed.topics) ? parsed.topics.slice(0, 20) : [];
    if (rawTopics.length === 0) {
      res.status(502).json({ error: 'Could not extract structured topics from the provided syllabus.' });
      return;
    }

    const normalizedTopics = rawTopics.map((t, idx) => ({
      tempId: clampStr(t.tempId, 24, `t${idx + 1}`),
      moduleName: clampStr(t.moduleName, 120, `Module ${idx + 1}`),
      title: clampStr(t.title, 160, `Topic ${idx + 1}`),
      description: clampStr(t.description, 800, 'Core syllabus concept and problem sets.'),
      estimatedHours: Math.min(100, Math.max(0.5, Math.round((Number(t.estimatedHours) || 2) * 2) / 2)),
      priority: VALID_PRIORITIES.includes(t.priority as TopicPriority) ? (t.priority as TopicPriority) : 'medium',
    }));

    const topicIds = new Set(normalizedTopics.map((t) => t.tempId));
    const firstTopic = normalizedTopics[0];

    const rawSessions = Array.isArray(parsed.sessions) ? parsed.sessions.slice(0, 24) : [];
    const normalizedSessions = rawSessions.map((s, idx) => {
      const matchedTopic = topicIds.has(s.topicTempId)
        ? normalizedTopics.find((t) => t.tempId === s.topicTempId)!
        : normalizedTopics[idx % normalizedTopics.length] || firstTopic;
      const fallbackDate = addDaysIso(baseDate, idx % 14);
      const scheduledDate = normalizeDate(s.scheduledDate, fallbackDate);
      const derivedDay = dayOfWeekFromIso(scheduledDate);
      const dayOfWeek = VALID_DAYS.includes(s.dayOfWeek as DayOfWeek) ? (s.dayOfWeek as DayOfWeek) : derivedDay;
      return {
        topicTempId: matchedTopic.tempId,
        topicTitle: clampStr(s.topicTitle || matchedTopic.title, 160, matchedTopic.title),
        dayOfWeek,
        scheduledDate,
        startTime: normalizeTime(s.startTime, idx % 2 === 0 ? '09:00' : '18:30'),
        durationMinutes: Math.min(240, Math.max(15, Math.round(Number(s.durationMinutes) || safeSessionLen))),
        sessionType: VALID_SESSION_TYPES.includes(s.sessionType as SessionType)
          ? (s.sessionType as SessionType)
          : 'deep_study',
        focusNote: clampStr(s.focusNote, 400, `Review key principles and work through practice problems for ${matchedTopic.title}.`),
      };
    });

    const rawRevisions = Array.isArray(parsed.revisions) ? parsed.revisions.slice(0, 16) : [];
    const normalizedRevisions = rawRevisions.map((r, idx) => {
      const matchedTopic = topicIds.has(r.topicTempId)
        ? normalizedTopics.find((t) => t.tempId === r.topicTempId)!
        : normalizedTopics[idx % normalizedTopics.length] || firstTopic;
      const intervalDays = Math.min(365, Math.max(1, Math.round(Number(r.intervalDays) || [1, 3, 7, 14][idx % 4])));
      return {
        topicTempId: matchedTopic.tempId,
        topicTitle: clampStr(r.topicTitle || matchedTopic.title, 160, matchedTopic.title),
        dueDate: normalizeDate(r.dueDate, addDaysIso(baseDate, intervalDays)),
        intervalDays,
        repetitionNumber: Math.min(50, Math.max(1, Math.round(Number(r.repetitionNumber) || 1))),
        promptQuestion: clampStr(
          r.promptQuestion,
          500,
          `Summarize the core mechanism, assumptions, and one worked example from ${matchedTopic.title}.`
        ),
      };
    });

    const result: GeneratedPlanPayload = {
      courseTitle: clampStr(courseTitle || parsed.courseTitle, 120, 'Untitled Course Plan'),
      subject: clampStr(parsed.subject, 80, 'Academic Course'),
      summary: clampStr(parsed.summary, 1200, 'Structured study schedule organized by syllabus priority and spaced repetition.'),
      syllabusExcerpt: clampStr(parsed.syllabusExcerpt || syllabusText || '', 4000, 'Syllabus uploaded by student.'),
      topics: normalizedTopics,
      sessions: normalizedSessions,
      revisions: normalizedRevisions,
    };

    res.json(result);
  } catch (error) {
    console.error('generate-plan error:', error);
    const { status, message } = formatGeminiError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/study/generate-quiz', async (req, res) => {
  try {
    const {
      courseTitle,
      syllabusExcerpt,
      topics,
      difficulty,
      questionCount,
    } = req.body as {
      courseTitle?: string;
      syllabusExcerpt?: string;
      topics?: Array<{ title: string; description: string }>;
      difficulty?: QuizDifficulty;
      questionCount?: number;
    };

    if (!Array.isArray(topics) || topics.length === 0) {
      res.status(400).json({ error: 'Select at least one syllabus topic to generate a quiz.' });
      return;
    }

    const safeCount = Math.min(12, Math.max(3, Math.round(Number(questionCount) || 5)));
    const safeDifficulty: QuizDifficulty =
      difficulty === 'foundational' || difficulty === 'intermediate' || difficulty === 'exam_level'
        ? difficulty
        : 'intermediate';

    const topicSummary = topics
      .slice(0, 10)
      .map((t, i) => `${i + 1}. ${t.title}: ${t.description}`)
      .join('\n');

    const prompt = `
Generate a ${safeCount}-question multiple-choice quiz for the course "${courseTitle || 'Course'}" at "${safeDifficulty}" difficulty.

Syllabus context:
${(syllabusExcerpt || '').slice(0, 2500)}

Selected syllabus topics to test:
${topicSummary}

Requirements:
- Each question must have exactly 4 plausible, distinct answer choices (options).
- correctIndex must be 0, 1, 2, or 3.
- explanation must clearly explain why the correct option is right and why key distractors are wrong.
- topicReference must match one of the selected topic titles.
- Test conceptual understanding and applied problem-solving, not trivial trivia.
`;

    const ai = getAiClient();
    const interaction = await runJsonInteraction(ai, {
      input: prompt,
      system_instruction:
        'You are an academic exam writer creating rigorous, unambiguous multiple-choice questions strictly grounded in the student syllabus.',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          questions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                question: { type: 'string' },
                options: {
                  type: 'array',
                  items: { type: 'string' },
                },
                correctIndex: { type: 'integer' },
                explanation: { type: 'string' },
                topicReference: { type: 'string' },
              },
              required: ['question', 'options', 'correctIndex', 'explanation', 'topicReference'],
            },
          },
        },
        required: ['title', 'questions'],
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty response while generating the quiz.' });
      return;
    }

    const parsed = JSON.parse(rawText) as { title?: string; questions?: QuizQuestion[] };
    const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions.slice(0, 15) : [];
    if (rawQuestions.length === 0) {
      res.status(502).json({ error: 'No quiz questions were generated. Please try again.' });
      return;
    }

    const normalizedQuestions: QuizQuestion[] = rawQuestions.map((q) => {
      const opts = Array.isArray(q.options) ? q.options.slice(0, 4).map((o) => clampStr(o, 280, 'Option')) : [];
      while (opts.length < 4) {
        opts.push(`Option ${opts.length + 1}`);
      }
      const idx = Math.min(3, Math.max(0, Math.round(Number(q.correctIndex) || 0)));
      return {
        question: clampStr(q.question, 600, 'Concept check question'),
        options: opts,
        correctIndex: idx,
        explanation: clampStr(q.explanation, 800, 'Review the underlying syllabus concept for this topic.'),
        topicReference: clampStr(q.topicReference, 160, topics[0].title),
      };
    });

    res.json({
      title: clampStr(parsed.title, 160, `${courseTitle || 'Course'} — ${safeDifficulty.replace('_', ' ')} Quiz`),
      questions: normalizedQuestions,
    });
  } catch (error) {
    console.error('generate-quiz error:', error);
    const { status, message } = formatGeminiError(error);
    res.status(status).json({ error: message });
  }
});

app.post('/api/study/rebalance', async (req, res) => {
  try {
    const {
      courseTitle,
      examDate,
      weeklyHours,
      sessionLengthMinutes,
      preferredDays,
      todayIso,
      topics,
    } = req.body as {
      courseTitle?: string;
      examDate?: string;
      weeklyHours?: number;
      sessionLengthMinutes?: number;
      preferredDays?: DayOfWeek[];
      todayIso?: string;
      topics?: Array<{ id: string; title: string; mastery: string; priority: string; estimatedHours: number }>;
    };

    if (!Array.isArray(topics) || topics.length === 0) {
      res.status(400).json({ error: 'No topics found to rebalance.' });
      return;
    }

    const baseDate = normalizeDate(todayIso, new Date().toISOString().slice(0, 10));
    const targetExamDate = normalizeDate(examDate, addDaysIso(baseDate, 28));
    const safeSessionLen = Math.min(180, Math.max(25, Math.round(Number(sessionLengthMinutes) || 60)));
    const safeDays: DayOfWeek[] = Array.isArray(preferredDays) && preferredDays.length > 0
      ? preferredDays.filter((d): d is DayOfWeek => VALID_DAYS.includes(d))
      : ['Mon', 'Wed', 'Fri', 'Sat'];

    const prompt = `
Rebalance the next 2 weeks of study sessions for "${courseTitle || 'Course'}" starting from ${baseDate} before exam on ${targetExamDate}.
Weekly hours: ${weeklyHours || 8}, Session length: ${safeSessionLen} minutes, Preferred days: ${safeDays.join(', ')}.

Prioritize topics that are "not_started" or "learning" with "high" priority, while scheduling shorter revision blocks for "confident" or "mastered" topics:
${topics.map((t) => `- [${t.id}] ${t.title} (mastery: ${t.mastery}, priority: ${t.priority}, est: ${t.estimatedHours}h)`).join('\n')}

Generate 8 to 14 balanced study sessions. Use exact topicId from the brackets above.
`;

    const ai = getAiClient();
    const interaction = await runJsonInteraction(ai, {
      input: prompt,
      system_instruction: 'Return a balanced study timetable in strict JSON matching the schema.',
      schema: {
        type: 'object',
        properties: {
          sessions: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                topicId: { type: 'string' },
                topicTitle: { type: 'string' },
                dayOfWeek: { type: 'string', enum: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] },
                scheduledDate: { type: 'string' },
                startTime: { type: 'string' },
                durationMinutes: { type: 'number' },
                sessionType: { type: 'string', enum: ['deep_study', 'practice', 'revision'] },
                focusNote: { type: 'string' },
              },
              required: [
                'topicId',
                'topicTitle',
                'dayOfWeek',
                'scheduledDate',
                'startTime',
                'durationMinutes',
                'sessionType',
                'focusNote',
              ],
            },
          },
        },
        required: ['sessions'],
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'Gemini returned an empty response during rebalancing.' });
      return;
    }

    const parsed = JSON.parse(rawText) as {
      sessions?: Array<{
        topicId: string;
        topicTitle: string;
        dayOfWeek: DayOfWeek;
        scheduledDate: string;
        startTime: string;
        durationMinutes: number;
        sessionType: SessionType;
        focusNote: string;
      }>;
    };

    const topicMap = new Map(topics.map((t) => [t.id, t]));
    const normalized = (parsed.sessions || []).slice(0, 16).map((s, idx) => {
      const matched = topicMap.get(s.topicId) || topics[idx % topics.length];
      const scheduledDate = normalizeDate(s.scheduledDate, addDaysIso(baseDate, idx % 14));
      return {
        topicId: matched.id,
        topicTitle: clampStr(s.topicTitle || matched.title, 160, matched.title),
        dayOfWeek: VALID_DAYS.includes(s.dayOfWeek) ? s.dayOfWeek : dayOfWeekFromIso(scheduledDate),
        scheduledDate,
        startTime: normalizeTime(s.startTime, idx % 2 === 0 ? '09:00' : '18:00'),
        durationMinutes: Math.min(240, Math.max(15, Math.round(Number(s.durationMinutes) || safeSessionLen))),
        sessionType: VALID_SESSION_TYPES.includes(s.sessionType) ? s.sessionType : 'deep_study',
        focusNote: clampStr(s.focusNote, 400, `Focused study block for ${matched.title}.`),
      };
    });

    res.json({ sessions: normalized });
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
