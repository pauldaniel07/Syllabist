import { useMemo, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, RotateCw } from 'lucide-react';
import type { RevisionCheckpoint, RevisionRating, StudyPlan } from '../types/study';
import { markRevisionCompleted, rateRevisionCheckpoint } from '../lib/studyStore';

interface RevisionViewProps {
  plan: StudyPlan;
  revisions: RevisionCheckpoint[];
}

export function RevisionView({ plan, revisions }: RevisionViewProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [tab, setTab] = useState<'due_now' | 'upcoming' | 'completed'>('due_now');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const dueNow = useMemo(
    () =>
      revisions
        .filter((r) => r.status === 'due' && r.dueDate <= todayIso)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [revisions, todayIso]
  );

  const upcoming = useMemo(
    () =>
      revisions
        .filter((r) => r.status === 'due' && r.dueDate > todayIso)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [revisions, todayIso]
  );

  const completed = useMemo(
    () =>
      revisions
        .filter((r) => r.status === 'completed')
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [revisions]
  );

  const visibleList = tab === 'due_now' ? dueNow : tab === 'upcoming' ? upcoming : completed;

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleRate = async (rev: RevisionCheckpoint, rating: Exclude<RevisionRating, 'none'>) => {
    setBusyId(rev.id);
    try {
      await rateRevisionCheckpoint(plan.id, rev, rating, plan.examDate, todayIso);
    } finally {
      setBusyId(null);
    }
  };

  const handleComplete = async (revId: string) => {
    setBusyId(revId);
    try {
      await markRevisionCompleted(plan.id, revId);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-base font-semibold text-slate-900">
            Spaced-Repetition Revision Queue
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Active-recall checkpoints scheduled before your {plan.examDate} exam. Rate recall difficulty to adapt future intervals.
          </p>
        </div>

        <div className="flex items-center p-1 bg-slate-100 rounded-lg self-start sm:self-center">
          <button
            type="button"
            onClick={() => setTab('due_now')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'due_now' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Due Now ({dueNow.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('upcoming')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'upcoming' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Upcoming ({upcoming.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('completed')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'completed' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Completed ({completed.length})
          </button>
        </div>
      </div>

      {visibleList.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <RotateCw className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
            {tab === 'due_now'
              ? 'No reviews due today'
              : tab === 'upcoming'
              ? 'No upcoming reviews queued'
              : 'No completed review cycles yet'}
          </h3>
          <p className="text-sm text-slate-600">
            {tab === 'due_now'
              ? 'Switch to Upcoming to review ahead of schedule, or take a topic quiz.'
              : 'Checkpoints move here as you complete spaced-repetition sessions.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visibleList.map((rev) => {
            const isRevealed = !!revealedIds[rev.id];
            const isBusy = busyId === rev.id;
            return (
              <div key={rev.id} className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 font-mono tabular-nums mb-1.5">
                      <span>Due {rev.dueDate}</span>
                      <span aria-hidden="true">·</span>
                      <span>Interval {rev.intervalDays}d</span>
                      <span aria-hidden="true">·</span>
                      <span>Pass #{rev.repetitionNumber}</span>
                      {rev.lastRating !== 'none' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize font-sans">Last: {rev.lastRating}</span>
                        </>
                      )}
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-900">
                      {rev.topicTitle}
                    </h3>
                  </div>

                  <button
                    type="button"
                    onClick={() => toggleReveal(rev.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start"
                  >
                    {isRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {isRevealed ? 'Hide Recall Prompt' : 'Show Recall Prompt'}
                  </button>
                </div>

                {isRevealed && (
                  <div className="mt-4 p-4 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="text-xs font-medium text-slate-500 mb-1">Active Recall Prompt</div>
                    <p className="text-sm text-slate-800 leading-relaxed">{rev.promptQuestion}</p>
                  </div>
                )}

                {rev.status === 'due' ? (
                  <div className="mt-4 pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-slate-500 mr-1">Recall confidence:</span>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRate(rev, 'hard')}
                        className="px-3 py-1.5 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        Hard (1d)
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRate(rev, 'good')}
                        className="px-3 py-1.5 text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        Good ({Math.max(3, Math.round(rev.intervalDays * 2.1))}d)
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleRate(rev, 'easy')}
                        className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        Easy ({Math.max(5, Math.round(rev.intervalDays * 2.8))}d)
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleComplete(rev.id)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Mark Mastered
                    </button>
                  </div>
                ) : (
                  <div className="mt-3 text-xs font-medium text-emerald-700 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Revision cycle completed
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
