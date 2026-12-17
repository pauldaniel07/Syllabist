import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, Pause, Play, RotateCcw } from 'lucide-react';
import type {
  RevisionCheckpoint,
  StudyPlan,
  StudyQuiz,
  StudySession,
  StudyTopic,
} from '../types/study';
import { updateSessionStatus } from '../lib/studyStore';

interface OverviewViewProps {
  plan: StudyPlan;
  topics: StudyTopic[];
  sessions: StudySession[];
  revisions: RevisionCheckpoint[];
  quizzes: StudyQuiz[];
  onNavigate: (tab: 'timetable' | 'syllabus' | 'revision' | 'quizzes') => void;
}

export function OverviewView({
  plan,
  topics,
  sessions,
  revisions,
  quizzes,
  onNavigate,
}: OverviewViewProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [activeTimerSession, setActiveTimerSession] = useState<StudySession | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(plan.sessionLengthMinutes * 60);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!activeTimerSession) {
      setSecondsLeft(plan.sessionLengthMinutes * 60);
      setTimerRunning(false);
    }
  }, [plan.id, plan.sessionLengthMinutes, activeTimerSession]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const totalScheduledMinutes = sessions
    .filter((s) => s.status !== 'skipped')
    .reduce((acc, s) => acc + s.durationMinutes, 0);
  const completedSessions = sessions.filter((s) => s.status === 'completed').length;
  const masteredTopics = topics.filter((t) => t.mastery === 'mastered' || t.mastery === 'confident').length;
  const dueRevisionsCount = revisions.filter((r) => r.status === 'due' && r.dueDate <= todayIso).length;
  const completedQuizzes = quizzes.filter((q) => q.status === 'completed' && q.score >= 0);
  const avgQuizScore =
    completedQuizzes.length > 0
      ? Math.round(completedQuizzes.reduce((sum, q) => sum + q.score, 0) / completedQuizzes.length)
      : null;

  const upcomingSessions = [...sessions]
    .filter((s) => s.status === 'scheduled')
    .sort((a, b) => `${a.scheduledDate} ${a.startTime}`.localeCompare(`${b.scheduledDate} ${b.startTime}`))
    .slice(0, 6);

  const dueRevisions = revisions
    .filter((r) => r.status === 'due')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .slice(0, 4);

  const handleToggleSession = async (session: StudySession) => {
    const nextStatus = session.status === 'completed' ? 'scheduled' : 'completed';
    await updateSessionStatus(plan.id, session.id, nextStatus);
    if (activeTimerSession?.id === session.id && nextStatus === 'completed') {
      setTimerRunning(false);
    }
  };

  const startSessionInTimer = (session: StudySession) => {
    setActiveTimerSession(session);
    setSecondsLeft(session.durationMinutes * 60);
    setTimerRunning(true);
  };

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const ss = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div className="space-y-6">
      {/* 4-Column KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 mb-1">Scheduled Study</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {(totalScheduledMinutes / 60).toFixed(1)}h
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {completedSessions} of {sessions.length} blocks done
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 mb-1">Topic Readiness</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {masteredTopics}/{topics.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">Confident or mastered</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 mb-1">Revisions Due</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {dueRevisionsCount}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {revisions.filter((r) => r.status === 'due').length} total scheduled
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs text-slate-500 mb-1">Quiz Average</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums">
            {avgQuizScore !== null ? `${avgQuizScore}%` : '—'}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {completedQuizzes.length} completed quizzes
          </div>
        </div>
      </div>

      {/* Course Overview Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500 mb-1">
              {plan.subject} · Exam {plan.examDate} · {plan.weeklyHours}h/week
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-900">
              {plan.courseTitle}
            </h2>
            <p className="text-sm text-slate-600 mt-1.5 max-w-3xl leading-relaxed">
              {plan.summary}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('quizzes')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Take Topic Quiz
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 8 cols: Upcoming Study Blocks */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <h3 className="font-display text-base font-semibold text-slate-900">
              Next Scheduled Study Blocks
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('timetable')}
              className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Full Timetable
            </button>
          </div>

          {upcomingSessions.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-sm text-slate-600 mb-3">
                All currently scheduled study blocks are completed.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('timetable')}
                className="px-4 py-2 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer"
              >
                Rebalance Timetable
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {upcomingSessions.map((session) => (
                <div
                  key={session.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleToggleSession(session)}
                      aria-label={`Mark ${session.topicTitle} as complete`}
                      className="mt-0.5 text-slate-400 hover:text-emerald-600 transition-colors shrink-0 cursor-pointer"
                    >
                      <CheckCircle2 className="w-5 h-5" />
                    </button>
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {session.topicTitle}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap items-center gap-2">
                        <span className="font-mono tabular-nums">
                          {session.dayOfWeek} {session.scheduledDate} · {session.startTime}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{session.durationMinutes} min</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{session.sessionType.replace('_', ' ')}</span>
                      </div>
                      {session.focusNote && (
                        <p className="text-xs text-slate-600 mt-1 line-clamp-1">{session.focusNote}</p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => startSessionInTimer(session)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-center"
                  >
                    <Clock className="w-3.5 h-3.5 text-blue-700" />
                    Focus Timer
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right 4 cols: Focus Timer & Revision Preview */}
        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="text-xs text-slate-500 mb-1">Active Study Timer</div>
            <div className="text-sm font-medium text-slate-900 truncate mb-4">
              {activeTimerSession ? activeTimerSession.topicTitle : `${plan.sessionLengthMinutes}-Minute Focus Block`}
            </div>

            <div className="font-mono text-4xl font-semibold text-slate-900 tabular-nums tracking-tight mb-5">
              {mm}:{ss}
            </div>

            <div className="flex items-center gap-2 mb-4">
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
              >
                {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                {timerRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setSecondsLeft((activeTimerSession?.durationMinutes || plan.sessionLengthMinutes) * 60);
                }}
                aria-label="Reset timer"
                className="p-2 text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              {[25, 45, 60].map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    setActiveTimerSession(null);
                    setTimerRunning(false);
                    setSecondsLeft(mins * 60);
                  }}
                  className="px-2.5 py-1 font-mono tabular-nums text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                >
                  {mins}m
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Upcoming Revisions
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('revision')}
                className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
              >
                Review All
              </button>
            </div>
            {dueRevisions.length === 0 ? (
              <div className="p-5 text-xs text-slate-500">No revisions pending.</div>
            ) : (
              <div className="divide-y divide-slate-200">
                {dueRevisions.map((rev) => (
                  <div key={rev.id} className="px-5 py-3">
                    <div className="text-sm font-medium text-slate-900 truncate">{rev.topicTitle}</div>
                    <div className="text-xs text-slate-500 mt-0.5 font-mono tabular-nums">
                      Due {rev.dueDate} · Interval {rev.intervalDays}d
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
