export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

export type TopicPriority = 'high' | 'medium' | 'low';
export type TopicMastery = 'not_started' | 'learning' | 'confident' | 'mastered';
export type SessionType = 'deep_study' | 'practice' | 'revision';
export type SessionStatus = 'scheduled' | 'completed' | 'skipped';
export type RevisionStatus = 'due' | 'completed';
export type RevisionRating = 'none' | 'hard' | 'good' | 'easy';
export type QuizDifficulty = 'foundational' | 'intermediate' | 'exam_level';

export interface StudyPlan {
  id: string;
  ownerId: string;
  courseTitle: string;
  subject: string;
  examDate: string;
  weeklyHours: number;
  sessionLengthMinutes: number;
  preferredDays: DayOfWeek[];
  summary: string;
  syllabusExcerpt: string;
  topicsCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudyTopic {
  id: string;
  ownerId: string;
  planId: string;
  moduleName: string;
  title: string;
  description: string;
  estimatedHours: number;
  priority: TopicPriority;
  mastery: TopicMastery;
  orderIndex: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StudySession {
  id: string;
  ownerId: string;
  planId: string;
  topicId: string;
  topicTitle: string;
  dayOfWeek: DayOfWeek;
  scheduledDate: string;
  startTime: string;
  durationMinutes: number;
  sessionType: SessionType;
  focusNote: string;
  status: SessionStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface RevisionCheckpoint {
  id: string;
  ownerId: string;
  planId: string;
  topicId: string;
  topicTitle: string;
  dueDate: string;
  intervalDays: number;
  repetitionNumber: number;
  promptQuestion: string;
  status: RevisionStatus;
  lastRating: RevisionRating;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface QuizQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  topicReference: string;
}

export interface StudyQuiz {
  id: string;
  ownerId: string;
  planId: string;
  title: string;
  difficulty: QuizDifficulty;
  topicTitles: string[];
  questions: QuizQuestion[];
  score: number;
  correctCount: number;
  totalCount: number;
  selectedAnswers: number[];
  status: 'in_progress' | 'completed';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GeneratedPlanPayload {
  courseTitle: string;
  subject: string;
  summary: string;
  syllabusExcerpt: string;
  topics: Array<{
    tempId: string;
    moduleName: string;
    title: string;
    description: string;
    estimatedHours: number;
    priority: TopicPriority;
  }>;
  sessions: Array<{
    topicTempId: string;
    topicTitle: string;
    dayOfWeek: DayOfWeek;
    scheduledDate: string;
    startTime: string;
    durationMinutes: number;
    sessionType: SessionType;
    focusNote: string;
  }>;
  revisions: Array<{
    topicTempId: string;
    topicTitle: string;
    dueDate: string;
    intervalDays: number;
    repetitionNumber: number;
    promptQuestion: string;
  }>;
}
