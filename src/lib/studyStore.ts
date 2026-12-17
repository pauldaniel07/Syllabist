import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  DayOfWeek,
  GeneratedPlanPayload,
  QuizDifficulty,
  QuizQuestion,
  RevisionCheckpoint,
  RevisionRating,
  SessionStatus,
  StudyPlan,
  StudyQuiz,
  StudySession,
  StudyTopic,
  TopicMastery,
} from '../types/study';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

function clamp(str: string, maxLen: number, fallback: string): string {
  const s = (str || '').trim();
  return s ? s.slice(0, maxLen) : fallback;
}

export function addDaysIso(baseIso: string, offsetDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

export async function upsertUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = clamp(user.displayName || user.email?.split('@')[0] || 'Student', 100, 'Student');
  const email = clamp(user.email || 'student@example.com', 160, 'student@example.com');
  const photoURL = (user.photoURL || '').slice(0, 500);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        photoURL,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function createFullStudyPlan(
  uid: string,
  config: {
    examDate: string;
    weeklyHours: number;
    sessionLengthMinutes: number;
    preferredDays: DayOfWeek[];
  },
  generated: GeneratedPlanPayload
): Promise<string> {
  const planId = makeId('plan');
  const planPath = `studyPlans/${planId}`;
  const planRef = doc(db, 'studyPlans', planId);

  try {
    await setDoc(planRef, {
      ownerId: uid,
      courseTitle: clamp(generated.courseTitle, 120, 'Course Plan'),
      subject: clamp(generated.subject, 80, 'Academic Course'),
      examDate: config.examDate,
      weeklyHours: Math.min(80, Math.max(1, Number(config.weeklyHours) || 8)),
      sessionLengthMinutes: Math.min(180, Math.max(15, Math.round(Number(config.sessionLengthMinutes) || 60))),
      preferredDays: config.preferredDays.slice(0, 7),
      summary: clamp(generated.summary, 1200, 'Personalized syllabus study plan.'),
      syllabusExcerpt: clamp(generated.syllabusExcerpt, 4000, 'Syllabus notes.'),
      topicsCount: generated.topics.length,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, planPath);
  }

  const tempIdToRealId = new Map<string, string>();
  const batch = writeBatch(db);

  generated.topics.forEach((topic, index) => {
    const topicId = makeId('topic');
    tempIdToRealId.set(topic.tempId, topicId);
    const topicRef = doc(db, 'studyPlans', planId, 'topics', topicId);
    batch.set(topicRef, {
      ownerId: uid,
      planId,
      moduleName: clamp(topic.moduleName, 120, 'Module'),
      title: clamp(topic.title, 160, 'Topic'),
      description: clamp(topic.description, 800, ''),
      estimatedHours: Math.min(100, Math.max(0.5, Number(topic.estimatedHours) || 2)),
      priority: topic.priority,
      mastery: 'not_started',
      orderIndex: index,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  const fallbackTopicId = tempIdToRealId.values().next().value || makeId('topic');

  generated.sessions.forEach((session) => {
    const sessionId = makeId('sess');
    const topicId = tempIdToRealId.get(session.topicTempId) || fallbackTopicId;
    const sessionRef = doc(db, 'studyPlans', planId, 'sessions', sessionId);
    batch.set(sessionRef, {
      ownerId: uid,
      planId,
      topicId,
      topicTitle: clamp(session.topicTitle, 160, 'Study Session'),
      dayOfWeek: session.dayOfWeek,
      scheduledDate: session.scheduledDate,
      startTime: session.startTime,
      durationMinutes: Math.min(240, Math.max(15, Math.round(Number(session.durationMinutes) || 60))),
      sessionType: session.sessionType,
      focusNote: clamp(session.focusNote, 400, ''),
      status: 'scheduled',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  generated.revisions.forEach((rev) => {
    const revId = makeId('rev');
    const topicId = tempIdToRealId.get(rev.topicTempId) || fallbackTopicId;
    const revRef = doc(db, 'studyPlans', planId, 'revisions', revId);
    batch.set(revRef, {
      ownerId: uid,
      planId,
      topicId,
      topicTitle: clamp(rev.topicTitle, 160, 'Topic Review'),
      dueDate: rev.dueDate,
      intervalDays: Math.min(365, Math.max(1, Math.round(Number(rev.intervalDays) || 1))),
      repetitionNumber: Math.min(50, Math.max(1, Math.round(Number(rev.repetitionNumber) || 1))),
      promptQuestion: clamp(rev.promptQuestion, 500, 'Explain the core concept and work through an example.'),
      status: 'due',
      lastRating: 'none',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `studyPlans/${planId}/subcollections`);
  }

  return planId;
}

export async function deleteStudyPlanCascade(uid: string, planId: string): Promise<void> {
  const subcollections = ['topics', 'sessions', 'revisions', 'quizzes'] as const;
  try {
    for (const sub of subcollections) {
      const q = query(
        collection(db, 'studyPlans', planId, sub),
        where('ownerId', '==', uid),
        limit(100)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }
    await deleteDoc(doc(db, 'studyPlans', planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `studyPlans/${planId}`);
  }
}

export async function updateTopicMastery(
  planId: string,
  topicId: string,
  mastery: TopicMastery
): Promise<void> {
  const path = `studyPlans/${planId}/topics/${topicId}`;
  try {
    await updateDoc(doc(db, 'studyPlans', planId, 'topics', topicId), {
      mastery,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateSessionStatus(
  planId: string,
  sessionId: string,
  status: SessionStatus
): Promise<void> {
  const path = `studyPlans/${planId}/sessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'studyPlans', planId, 'sessions', sessionId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function rescheduleSession(
  planId: string,
  sessionId: string,
  updates: {
    dayOfWeek: DayOfWeek;
    scheduledDate: string;
    startTime: string;
    durationMinutes: number;
    focusNote: string;
    status: SessionStatus;
  }
): Promise<void> {
  const path = `studyPlans/${planId}/sessions/${sessionId}`;
  try {
    await updateDoc(doc(db, 'studyPlans', planId, 'sessions', sessionId), {
      dayOfWeek: updates.dayOfWeek,
      scheduledDate: updates.scheduledDate,
      startTime: updates.startTime,
      durationMinutes: Math.min(240, Math.max(15, Math.round(updates.durationMinutes))),
      focusNote: clamp(updates.focusNote, 400, ''),
      status: updates.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function applyRebalancedSessions(
  uid: string,
  planId: string,
  existingScheduledSessions: StudySession[],
  newSessions: Array<{
    topicId: string;
    topicTitle: string;
    dayOfWeek: DayOfWeek;
    scheduledDate: string;
    startTime: string;
    durationMinutes: number;
    sessionType: 'deep_study' | 'practice' | 'revision';
    focusNote: string;
  }>
): Promise<void> {
  const path = `studyPlans/${planId}/sessions`;
  try {
    const batch = writeBatch(db);
    existingScheduledSessions
      .filter((s) => s.status === 'scheduled')
      .forEach((s) => {
        batch.delete(doc(db, 'studyPlans', planId, 'sessions', s.id));
      });

    newSessions.forEach((s) => {
      const id = makeId('sess');
      batch.set(doc(db, 'studyPlans', planId, 'sessions', id), {
        ownerId: uid,
        planId,
        topicId: s.topicId,
        topicTitle: clamp(s.topicTitle, 160, 'Study Session'),
        dayOfWeek: s.dayOfWeek,
        scheduledDate: s.scheduledDate,
        startTime: s.startTime,
        durationMinutes: Math.min(240, Math.max(15, Math.round(s.durationMinutes))),
        sessionType: s.sessionType,
        focusNote: clamp(s.focusNote, 400, ''),
        status: 'scheduled',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function rateRevisionCheckpoint(
  planId: string,
  revision: RevisionCheckpoint,
  rating: Exclude<RevisionRating, 'none'>,
  examDate: string,
  todayIso: string
): Promise<void> {
  const path = `studyPlans/${planId}/revisions/${revision.id}`;
  const multiplier = rating === 'hard' ? 1.2 : rating === 'good' ? 2.1 : 2.8;
  const nextInterval = Math.min(
    365,
    Math.max(1, rating === 'hard' ? 1 : Math.round(revision.intervalDays * multiplier))
  );
  const nextDueDate = addDaysIso(todayIso, nextInterval);
  const nextRep = Math.min(50, revision.repetitionNumber + 1);
  const isDoneBeforeExam = nextDueDate > examDate || (rating === 'easy' && nextRep >= 4);

  try {
    await updateDoc(doc(db, 'studyPlans', planId, 'revisions', revision.id), {
      dueDate: nextDueDate,
      intervalDays: nextInterval,
      repetitionNumber: nextRep,
      status: isDoneBeforeExam ? 'completed' : 'due',
      lastRating: rating,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function markRevisionCompleted(planId: string, revisionId: string): Promise<void> {
  const path = `studyPlans/${planId}/revisions/${revisionId}`;
  try {
    await updateDoc(doc(db, 'studyPlans', planId, 'revisions', revisionId), {
      status: 'completed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createStudyQuiz(
  uid: string,
  planId: string,
  data: {
    title: string;
    difficulty: QuizDifficulty;
    topicTitles: string[];
    questions: QuizQuestion[];
  }
): Promise<string> {
  const quizId = makeId('quiz');
  const path = `studyPlans/${planId}/quizzes/${quizId}`;
  const cleanQuestions = data.questions.slice(0, 15);
  try {
    await setDoc(doc(db, 'studyPlans', planId, 'quizzes', quizId), {
      ownerId: uid,
      planId,
      title: clamp(data.title, 160, 'Syllabus Quiz'),
      difficulty: data.difficulty,
      topicTitles: data.topicTitles.slice(0, 10),
      questions: cleanQuestions,
      score: -1,
      correctCount: 0,
      totalCount: cleanQuestions.length,
      selectedAnswers: cleanQuestions.map(() => -1),
      status: 'in_progress',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return quizId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function submitQuizAttempt(
  planId: string,
  quiz: StudyQuiz,
  selectedAnswers: number[]
): Promise<void> {
  const path = `studyPlans/${planId}/quizzes/${quiz.id}`;
  const normalizedAnswers = quiz.questions.map((_, i) =>
    typeof selectedAnswers[i] === 'number' ? selectedAnswers[i] : -1
  );
  const correctCount = quiz.questions.reduce(
    (acc, q, idx) => (normalizedAnswers[idx] === q.correctIndex ? acc + 1 : acc),
    0
  );
  const score = Math.round((correctCount / Math.max(1, quiz.questions.length)) * 100);

  try {
    await updateDoc(doc(db, 'studyPlans', planId, 'quizzes', quiz.id), {
      selectedAnswers: normalizedAnswers,
      correctCount,
      score,
      status: 'completed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateStudyPlanSettings(
  planId: string,
  updates: Partial<Pick<StudyPlan, 'courseTitle' | 'examDate' | 'weeklyHours' | 'sessionLengthMinutes' | 'preferredDays'>>
): Promise<void> {
  const path = `studyPlans/${planId}`;
  try {
    await updateDoc(doc(db, 'studyPlans', planId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type { StudyTopic };
