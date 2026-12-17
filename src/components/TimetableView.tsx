import { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, Download, Edit3, Loader2, RefreshCw, X } from 'lucide-react';
import type {
  DayOfWeek,
  SessionStatus,
  SessionType,
  StudyPlan,
  StudySession,
  StudyTopic,
} from '../types/study';
import {
  applyRebalancedSessions,
  rescheduleSession,
  updateSessionStatus,
} from '../lib/studyStore';
import { downloadSessionsIcs } from '../lib/icsExport';
import { parseApiResponse } from '../lib/api';

interface TimetableViewProps {
  uid: string;
  plan: StudyPlan;
  topics: StudyTopic[];
  sessions: StudySession[];
}

const WEEK_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function TimetableView({ uid, plan, topics, sessions }: TimetableViewProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [typeFilter, setTypeFilter] = useState<'all' | SessionType>('all');
  const [rebalancing, setRebalancing] = useState(false);
  const [rebalanceError, setRebalanceError] = useState<string | null>(null);
  const [editingSession, setEditingSession] = useState<StudySession | null>(null);

  const [editDate, setEditDate] = useState('');
  const [editDay, setEditDay] = useState<DayOfWeek>('Mon');
  const [editTime, setEditTime] = useState('09:00');
  const [editDuration, setEditDuration] = useState(60);
  const [editNote, setEditNote] = useState('');
  const [editStatus, setEditStatus] = useState<SessionStatus>('scheduled');

  const filteredSessions = useMemo(() => {
    const list = typeFilter === 'all' ? sessions : sessions.filter((s) => s.sessionType === typeFilter);
    return [...list].sort((a, b) => `${a.scheduledDate} ${a.startTime}`.localeCompare(`${b.scheduledDate} ${b.startTime}`));
  }, [sessions, typeFilter]);

  const openEditor = (session: StudySession) => {
    setEditingSession(session);
    setEditDate(session.scheduledDate);
    setEditDay(session.dayOfWeek);
    setEditTime(session.startTime);
    setEditDuration(session.durationMinutes);
    setEditNote(session.focusNote);
    setEditStatus(session.status);
  };

  const handleSaveEdit = async () => {
    if (!editingSession) return;
    await rescheduleSession(plan.id, editingSession.id, {
      dayOfWeek: editDay,
      scheduledDate: editDate,
      startTime: editTime,
      durationMinutes: editDuration,
      focusNote: editNote,
      status: editStatus,
    });
    setEditingSession(null);
  };

  const handleRebalance = async () => {
    setRebalancing(true);
    setRebalanceError(null);
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const response = await fetch('/api/study/rebalance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseTitle: plan.courseTitle,
          examDate: plan.examDate,
          weeklyHours: plan.weeklyHours,
          sessionLengthMinutes: plan.sessionLengthMinutes,
          preferredDays: plan.preferredDays,
          todayIso,
          topics: topics.map((t) => ({
            id: t.id,
            title: t.title,
            mastery: t.mastery,
            priority: t.priority,
            estimatedHours: t.estimatedHours,
          })),
        }),
      });
      const data = await parseApiResponse<{
        sessions: Parameters<typeof applyRebalancedSessions>[3];
      }>(response, 'Failed to rebalance timetable.');
      await applyRebalancedSessions(uid, plan.id, sessions, data.sessions);
    } catch (err) {
      setRebalanceError(err instanceof Error ? err.message : 'Unable to rebalance timetable.');
    } finally {
      setRebalancing(false);
    }
  };

  const handleToggleStatus = async (session: StudySession) => {
    const next: SessionStatus = session.status === 'completed' ? 'scheduled' : 'completed';
    await updateSessionStatus(plan.id, session.id, next);
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'grid' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Weekly Grid
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                viewMode === 'list' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Chronological List
            </button>
          </div>

          <div className="flex items-center p-1 bg-slate-100 rounded-lg">
            {(
              [
                ['all', 'All'],
                ['deep_study', 'Deep Study'],
                ['practice', 'Practice'],
                ['revision', 'Revision'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setTypeFilter(val)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === val ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleRebalance}
            disabled={rebalancing}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {rebalancing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
            {rebalancing ? 'Rebalancing...' : 'AI Rebalance'}
          </button>
          <button
            type="button"
            onClick={() => downloadSessionsIcs(plan, sessions)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Export .ics
          </button>
        </div>
      </div>

      {rebalanceError && (
        <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
          {rebalanceError}
        </div>
      )}

      {filteredSessions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <Calendar className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <h3 className="font-display text-base font-semibold text-slate-900 mb-1">
            No matching sessions found
          </h3>
          <p className="text-sm text-slate-600">
            Adjust your filter or use AI Rebalance to generate fresh study blocks from your remaining syllabus topics.
          </p>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-7 gap-3">
          {WEEK_DAYS.map((day) => {
            const daySessions = filteredSessions.filter((s) => s.dayOfWeek === day);
            return (
              <div key={day} className="bg-white border border-slate-200 rounded-xl flex flex-col min-h-[280px]">
                <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
                  <span className="font-display text-xs font-semibold text-slate-900">{day}</span>
                  <span className="font-mono text-xs text-slate-500 tabular-nums">{daySessions.length}</span>
                </div>
                <div className="p-2.5 space-y-2.5 flex-1">
                  {daySessions.length === 0 ? (
                    <div className="h-full flex items-center justify-center py-6 text-xs text-slate-400">
                      Rest day
                    </div>
                  ) : (
                    daySessions.map((session) => {
                      const isDone = session.status === 'completed';
                      return (
                        <div
                          key={session.id}
                          className={`p-3 rounded-lg border transition-colors ${
                            isDone
                              ? 'bg-emerald-50/40 border-emerald-200'
                              : session.status === 'skipped'
                              ? 'bg-slate-50 border-slate-200 opacity-60'
                              : 'bg-slate-50/70 border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-xs font-mono tabular-nums text-slate-500 mb-1">
                            <span>{session.startTime} · {session.durationMinutes}m</span>
                            <button
                              type="button"
                              onClick={() => openEditor(session)}
                              aria-label={`Edit ${session.topicTitle}`}
                              className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                          </div>
                          <div className={`text-xs font-medium leading-snug mb-1.5 ${isDone ? 'line-through text-slate-500' : 'text-slate-900'}`}>
                            {session.topicTitle}
                          </div>
                          <div className="text-[11px] text-slate-500 mb-2 capitalize">
                            {session.sessionType.replace('_', ' ')} · {session.scheduledDate.slice(5)}
                          </div>
                          <button
                            type="button"
                            onClick={() => handleToggleStatus(session)}
                            className={`inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                              isDone ? 'text-emerald-700' : 'text-blue-700 hover:underline'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {isDone ? 'Completed' : 'Mark Done'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-600">
                  <th className="py-3 px-4">Date &amp; Time</th>
                  <th className="py-3 px-4">Topic</th>
                  <th className="py-3 px-4">Mode</th>
                  <th className="py-3 px-4 text-right">Duration</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredSessions.map((session) => (
                  <tr key={session.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                      {session.dayOfWeek} {session.scheduledDate} · {session.startTime}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{session.topicTitle}</div>
                      {session.focusNote && (
                        <div className="text-xs text-slate-500 mt-0.5">{session.focusNote}</div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 capitalize whitespace-nowrap">
                      {session.sessionType.replace('_', ' ')}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                      {session.durationMinutes} min
                    </td>
                    <td className="py-3 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          session.status === 'completed'
                            ? 'text-emerald-700 font-medium'
                            : session.status === 'skipped'
                            ? 'text-slate-400'
                            : 'text-amber-700 font-medium'
                        }
                      >
                        {session.status === 'completed'
                          ? 'Completed'
                          : session.status === 'skipped'
                          ? 'Skipped'
                          : 'Scheduled'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-3">
                      <button
                        type="button"
                        onClick={() => handleToggleStatus(session)}
                        className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                      >
                        {session.status === 'completed' ? 'Reopen' : 'Complete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditor(session)}
                        className="text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit / Reschedule Session Modal */}
      {editingSession && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900">
                Reschedule Study Session
              </h3>
              <button
                type="button"
                onClick={() => setEditingSession(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="text-sm font-medium text-slate-900">{editingSession.topicTitle}</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Day</label>
                  <select
                    value={editDay}
                    onChange={(e) => setEditDay(e.target.value as DayOfWeek)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {WEEK_DAYS.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Start Time</label>
                  <input
                    type="time"
                    value={editTime}
                    onChange={(e) => setEditTime(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Duration (min)</label>
                  <input
                    type="number"
                    min={15}
                    max={240}
                    step={5}
                    value={editDuration}
                    onChange={(e) => setEditDuration(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as SessionStatus)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="scheduled">Scheduled</option>
                  <option value="completed">Completed</option>
                  <option value="skipped">Skipped</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Focus Note</label>
                <textarea
                  rows={2}
                  value={editNote}
                  maxLength={400}
                  onChange={(e) => setEditNote(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingSession(null)}
                  className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
