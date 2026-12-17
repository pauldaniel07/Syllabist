import { GoogleGenAI } from '@google/genai';
import type {
  DayOfWeek,
  GeneratedPlanPayload,
  QuizDifficulty,
  QuizQuestion,
  SessionType,
  TopicPriority,
} from '../src/types/study.ts';

const VALID_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const VALID_PRIORITIES: TopicPriority[] = ['high', 'medium', 'low'];
const VALID_SESSION_TYPES: SessionType[] = ['deep_study', 'practice', 'revision'];

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new ApiError(
      500,
      'Server Gemini API key is not configured. Please add GEMINI_API_KEY in your environment settings.'
    );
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
    msg.includes('504') ||
    msg.includes('500') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('429') ||
    msg.includes('ECONNRESET') ||
    msg.includes('timed out')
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
      18000,
      'gemini-4-hydrogen'
    );
  } catch (primaryError) {
    if (!isTransientError(primaryError)) {
      throw primaryError;
    }
    const msg = primaryError instanceof Error ? primaryError.message : String(primaryError);
    console.warn('gemini-4-hydrogen unavailable or slow, falling back to gemini-3.5-flash-lite:', msg);
    return await withTimeout(
      ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        input: params.input,
        system_instruction: params.system_instruction,
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: params.schema,
        },
      }),
      22000,
      'gemini-3.5-flash-lite'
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

export function formatGeminiError(error: unknown): { status: number; message: string } {
  if (error instanceof ApiError) {
    return { status: error.status, message: error.message };
  }
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'The Gemini API key appears invalid or lacks permission. Please verify GEMINI_API_KEY in environment settings.',
    };
  }
  if (raw.includes('504') || raw.includes('timed out')) {
    return {
      status: 504,
      message: 'The AI service took too long to respond. Please try again in a moment.',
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
      message: 'Server Gemini API key is not configured. Please add GEMINI_API_KEY in environment settings.',
    };
  }
  return {
    status: 500,
    message: raw || 'Failed to generate study content with Gemini.',
  };
}

interface ExtractedTopicRaw {
  moduleName?: string;
  title?: string;
  description?: string;
  estimatedHours?: number;
  priority?: TopicPriority;
  focusNote?: string;
  recallQuestion?: string;
}

export async function generateStudyPlanFromBody(body: Record<string, unknown>): Promise<GeneratedPlanPayload> {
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
  } = body as {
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
    throw new ApiError(400, 'Please paste your syllabus text (at least 20 characters) or upload a syllabus file.');
  }

  const baseDate = normalizeDate(todayIso, new Date().toISOString().slice(0, 10));
  const targetExamDate = normalizeDate(examDate, addDaysIso(baseDate, 42));
  const safeWeeklyHours = Math.min(80, Math.max(1, Number(weeklyHours) || 8));
  const safeSessionLen = Math.min(180, Math.max(25, Math.round(Number(sessionLengthMinutes) || 60)));
  const safeDays: DayOfWeek[] =
    Array.isArray(preferredDays) && preferredDays.length > 0
      ? preferredDays.filter((d): d is DayOfWeek => VALID_DAYS.includes(d))
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Sat'];
  const finalDays: DayOfWeek[] = safeDays.length > 0 ? safeDays : ['Mon', 'Wed', 'Fri'];

  const promptText = `
Analyze the course syllabus below and extract a concise, structured academic study breakdown.
Course title hint: ${courseTitle ? courseTitle.trim() : 'Infer from syllabus'}

Return:
- courseTitle, subject, concise 2-sentence summary, and a clean syllabusExcerpt (under 1000 chars).
- 6 to 10 concrete topics in logical study order. For each topic provide:
  - moduleName, title, concise description (1 sentence), estimatedHours (1 to 10), priority ("high", "medium", or "low")
  - focusNote: 1 actionable study tip for a study session on this topic
  - recallQuestion: 1 specific active-recall exam question testing this topic
`;

  const inputPayload =
    hasFile && fileMimeType === 'application/pdf'
      ? [
          {
            type: 'document' as const,
            mime_type: 'application/pdf',
            data: fileBase64!,
          },
          {
            type: 'text' as const,
            text: `${promptText}\n\nAdditional notes:\n${syllabusText || ''}`,
          },
        ]
      : `${promptText}\n\nSYLLABUS CONTENT:\n${(syllabusText || '').slice(0, 24000)}`;

  const ai = getAiClient();
  const interaction = await runJsonInteraction(ai, {
    input: inputPayload,
    system_instruction:
      'You produce accurate, syllabus-grounded academic topic breakdowns in strict JSON matching the schema.',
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
              moduleName: { type: 'string' },
              title: { type: 'string' },
              description: { type: 'string' },
              estimatedHours: { type: 'number' },
              priority: { type: 'string', enum: ['high', 'medium', 'low'] },
              focusNote: { type: 'string' },
              recallQuestion: { type: 'string' },
            },
            required: ['moduleName', 'title', 'description', 'estimatedHours', 'priority', 'focusNote', 'recallQuestion'],
          },
        },
      },
      required: ['courseTitle', 'subject', 'summary', 'syllabusExcerpt', 'topics'],
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new ApiError(502, 'Gemini returned an empty response while analyzing the syllabus.');
  }

  const parsed = JSON.parse(rawText) as {
    courseTitle?: string;
    subject?: string;
    summary?: string;
    syllabusExcerpt?: string;
    topics?: ExtractedTopicRaw[];
  };
  const rawTopics = Array.isArray(parsed.topics) ? parsed.topics.slice(0, 14) : [];
  if (rawTopics.length === 0) {
    throw new ApiError(502, 'Could not extract structured topics from the provided syllabus.');
  }

  const normalizedTopics = rawTopics.map((t, idx) => ({
    tempId: `t${idx + 1}`,
    moduleName: clampStr(t.moduleName, 120, `Module ${idx + 1}`),
    title: clampStr(t.title, 160, `Topic ${idx + 1}`),
    description: clampStr(t.description, 800, 'Core syllabus concept and problem sets.'),
    estimatedHours: Math.min(100, Math.max(0.5, Math.round((Number(t.estimatedHours) || 2) * 2) / 2)),
    priority: VALID_PRIORITIES.includes(t.priority as TopicPriority) ? (t.priority as TopicPriority) : 'medium',
    focusNote: clampStr(t.focusNote, 400, `Work through examples and core definitions for ${t.title || 'this topic'}.`),
    recallQuestion: clampStr(
      t.recallQuestion,
      500,
      `Explain the core principles and solve one representative problem from ${t.title || 'this topic'}.`
    ),
  }));

  // Build personalized 2-week timetable deterministically on student's exact preferred days and weekly budget
  const preferredSet = new Set(finalDays);
  const candidateDates: string[] = [];
  for (let offset = 0; offset < 14; offset++) {
    const dIso = addDaysIso(baseDate, offset);
    if (dIso > targetExamDate) break;
    if (preferredSet.has(dayOfWeekFromIso(dIso))) {
      candidateDates.push(dIso);
    }
  }
  if (candidateDates.length === 0) {
    candidateDates.push(baseDate);
  }

  const sessionsPerWeekTarget = Math.max(
    finalDays.length,
    Math.min(10, Math.round((safeWeeklyHours * 60) / safeSessionLen))
  );
  const totalSessionsTarget = Math.min(16, Math.max(6, sessionsPerWeekTarget * 2));
  const sessionTypes: SessionType[] = ['deep_study', 'practice', 'revision'];
  const startSlots = ['09:00', '14:30', '18:30'];

  const sessions: GeneratedPlanPayload['sessions'] = [];
  for (let i = 0; i < totalSessionsTarget; i++) {
    const topic = normalizedTopics[i % normalizedTopics.length];
    const dateIdx = i % candidateDates.length;
    const round = Math.floor(i / candidateDates.length);
    const scheduledDate = candidateDates[dateIdx];
    sessions.push({
      topicTempId: topic.tempId,
      topicTitle: topic.title,
      dayOfWeek: dayOfWeekFromIso(scheduledDate),
      scheduledDate,
      startTime: startSlots[round % startSlots.length],
      durationMinutes: safeSessionLen,
      sessionType: sessionTypes[i % sessionTypes.length],
      focusNote: topic.focusNote,
    });
  }

  // Build spaced-repetition checkpoints (1, 3, 7, 14-day intervals) across priority topics
  const intervals = [1, 3, 7, 14];
  const prioritized = [
    ...normalizedTopics.filter((t) => t.priority === 'high'),
    ...normalizedTopics.filter((t) => t.priority === 'medium'),
    ...normalizedTopics.filter((t) => t.priority === 'low'),
  ];
  const revisions: GeneratedPlanPayload['revisions'] = prioritized
    .slice(0, Math.min(10, prioritized.length))
    .map((topic, idx) => {
      const intervalDays = intervals[idx % intervals.length];
      const dueRaw = addDaysIso(baseDate, intervalDays);
      const dueDate = dueRaw > targetExamDate ? targetExamDate : dueRaw;
      return {
        topicTempId: topic.tempId,
        topicTitle: topic.title,
        dueDate,
        intervalDays,
        repetitionNumber: 1,
        promptQuestion: topic.recallQuestion,
      };
    });

  return {
    courseTitle: clampStr(courseTitle || parsed.courseTitle, 120, 'Untitled Course Plan'),
    subject: clampStr(parsed.subject, 80, 'Academic Course'),
    summary: clampStr(parsed.summary, 1200, 'Structured study schedule organized by syllabus priority and spaced repetition.'),
    syllabusExcerpt: clampStr(parsed.syllabusExcerpt || syllabusText || '', 4000, 'Syllabus uploaded by student.'),
    topics: normalizedTopics.map(({ tempId, moduleName, title, description, estimatedHours, priority }) => ({
      tempId,
      moduleName,
      title,
      description,
      estimatedHours,
      priority,
    })),
    sessions,
    revisions,
  };
}

export async function generateQuizFromBody(body: Record<string, unknown>): Promise<{
  title: string;
  questions: QuizQuestion[];
}> {
  const {
    courseTitle,
    syllabusExcerpt,
    topics,
    difficulty,
    questionCount,
  } = body as {
    courseTitle?: string;
    syllabusExcerpt?: string;
    topics?: Array<{ title: string; description: string }>;
    difficulty?: QuizDifficulty;
    questionCount?: number;
  };

  if (!Array.isArray(topics) || topics.length === 0) {
    throw new ApiError(400, 'Select at least one syllabus topic to generate a quiz.');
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
${(syllabusExcerpt || '').slice(0, 2000)}

Selected syllabus topics to test:
${topicSummary}

Requirements:
- Each question must have exactly 4 plausible, distinct answer choices (options).
- correctIndex must be 0, 1, 2, or 3.
- explanation must concisely explain why the correct option is right.
- topicReference must match one of the selected topic titles.
`;

  const ai = getAiClient();
  const interaction = await runJsonInteraction(ai, {
    input: prompt,
    system_instruction:
      'You are an academic exam writer creating unambiguous multiple-choice questions strictly grounded in the student syllabus.',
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
    throw new ApiError(502, 'Gemini returned an empty response while generating the quiz.');
  }

  const parsed = JSON.parse(rawText) as { title?: string; questions?: QuizQuestion[] };
  const rawQuestions = Array.isArray(parsed.questions) ? parsed.questions.slice(0, 15) : [];
  if (rawQuestions.length === 0) {
    throw new ApiError(502, 'No quiz questions were generated. Please try again.');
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

  return {
    title: clampStr(parsed.title, 160, `${courseTitle || 'Course'} — ${safeDifficulty.replace('_', ' ')} Quiz`),
    questions: normalizedQuestions,
  };
}

export async function rebalanceFromBody(body: Record<string, unknown>) {
  const {
    courseTitle,
    examDate,
    weeklyHours,
    sessionLengthMinutes,
    preferredDays,
    todayIso,
    topics,
  } = body as {
    courseTitle?: string;
    examDate?: string;
    weeklyHours?: number;
    sessionLengthMinutes?: number;
    preferredDays?: DayOfWeek[];
    todayIso?: string;
    topics?: Array<{ id: string; title: string; mastery: string; priority: string; estimatedHours: number }>;
  };

  if (!Array.isArray(topics) || topics.length === 0) {
    throw new ApiError(400, 'No topics found to rebalance.');
  }

  const baseDate = normalizeDate(todayIso, new Date().toISOString().slice(0, 10));
  const targetExamDate = normalizeDate(examDate, addDaysIso(baseDate, 28));
  const safeSessionLen = Math.min(180, Math.max(25, Math.round(Number(sessionLengthMinutes) || 60)));
  const safeDays: DayOfWeek[] =
    Array.isArray(preferredDays) && preferredDays.length > 0
      ? preferredDays.filter((d): d is DayOfWeek => VALID_DAYS.includes(d))
      : ['Mon', 'Wed', 'Fri', 'Sat'];

  const prompt = `
Rebalance the next 2 weeks of study sessions for "${courseTitle || 'Course'}" starting from ${baseDate} before exam on ${targetExamDate}.
Weekly hours: ${weeklyHours || 8}, Session length: ${safeSessionLen} minutes, Preferred days: ${safeDays.join(', ')}.

Prioritize topics that are "not_started" or "learning" with "high" priority:
${topics.map((t) => `- [${t.id}] ${t.title} (mastery: ${t.mastery}, priority: ${t.priority})`).join('\n')}

Generate 8 to 12 balanced study sessions. Use exact topicId from the brackets above.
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
    throw new ApiError(502, 'Gemini returned an empty response during rebalancing.');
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

  return { sessions: normalized };
}
