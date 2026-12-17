import { useMemo, useState } from 'react';
import { BookOpen, Search, Trash2 } from 'lucide-react';
import type { StudyPlan, StudyTopic, TopicMastery } from '../types/study';
import { deleteStudyPlanCascade, updateTopicMastery } from '../lib/studyStore';

interface SyllabusViewProps {
  uid: string;
  plan: StudyPlan;
  topics: StudyTopic[];
  onQuizTopic: (topicId: string) => void;
  onPlanDeleted: () => void;
}

const MASTERY_LABELS: Record<TopicMastery, string> = {
  not_started: 'Not Started',
  learning: 'Learning',
  confident: 'Confident',
  mastered: 'Mastered',
};

export function SyllabusView({
  uid,
  plan,
  topics,
  onQuizTopic,
  onPlanDeleted,
}: SyllabusViewProps) {
  const [search, setSearch] = useState('');
  const [masteryFilter, setMasteryFilter] = useState<'all' | TopicMastery>('all');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const filteredTopics = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...topics]
      .sort((a, b) => a.orderIndex - b.orderIndex)
      .filter((t) => {
        if (masteryFilter !== 'all' && t.mastery !== masteryFilter) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.moduleName.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q)
        );
      });
  }, [topics, search, masteryFilter]);

  const groupedByModule = useMemo(() => {
    const groups = new Map<string, StudyTopic[]>();
    filteredTopics.forEach((topic) => {
      const list = groups.get(topic.moduleName) || [];
      list.push(topic);
      groups.set(topic.moduleName, list);
    });
    return Array.from(groups.entries());
  }, [filteredTopics]);

  const totalHours = topics.reduce((sum, t) => sum + t.estimatedHours, 0);
  const masteredCount = topics.filter((t) => t.mastery === 'mastered').length;

  const handleMasteryChange = async (topicId: string, mastery: TopicMastery) => {
    await updateTopicMastery(plan.id, topicId, mastery);
  };

  const handleDeletePlan = async () => {
    setDeleting(true);
    try {
      await deleteStudyPlanCascade(uid, plan.id);
      setConfirmDelete(false);
      onPlanDeleted();
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Course Plan Header */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500 mb-1">
              {plan.subject} · Target Exam {plan.examDate} ·{' '}
              <span className="font-mono tabular-nums">{totalHours.toFixed(1)}h</span> total workload ·{' '}
              <span className="font-mono tabular-nums">{masteredCount}/{topics.length}</span> mastered
            </div>
            <h2 className="font-display text-lg font-semibold text-slate-900">{plan.courseTitle}</h2>
            <p className="text-sm text-slate-600 mt-1.5 max-w-3xl leading-relaxed">{plan.summary}</p>
          </div>

          <button
            type="button"
            onClick={() => setConfirmDelete(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 rounded-lg hover:bg-red-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Delete Plan
          </button>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter syllabus modules or topics..."
            className="w-full pl-9 pr-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-700"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              ['all', 'All'],
              ['not_started', 'Not Started'],
              ['learning', 'Learning'],
              ['confident', 'Confident'],
              ['mastered', 'Mastered'],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              onClick={() => setMasteryFilter(value)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                masteryFilter === value
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Module Groups */}
      {groupedByModule.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-3" />
          <p className="text-sm text-slate-600">No syllabus topics match your current filter.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedByModule.map(([moduleName, moduleTopics]) => (
            <div key={moduleName} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
                <h3 className="font-display text-sm font-semibold text-slate-900">{moduleName}</h3>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {moduleTopics.length} topics ·{' '}
                  {moduleTopics.reduce((s, t) => s + t.estimatedHours, 0).toFixed(1)}h
                </span>
              </div>

              <div className="divide-y divide-slate-200">
                {moduleTopics.map((topic) => (
                  <div
                    key={topic.id}
                    className="px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/50"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-medium text-slate-900">{topic.title}</span>
                        <span className="text-xs text-slate-500 font-mono tabular-nums">
                          · {topic.estimatedHours}h · Priority: {topic.priority}
                        </span>
                      </div>
                      {topic.description && (
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed max-w-3xl">
                          {topic.description}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <select
                        aria-label={`Mastery for ${topic.title}`}
                        value={topic.mastery}
                        onChange={(e) => handleMasteryChange(topic.id, e.target.value as TopicMastery)}
                        className="px-3 py-1.5 text-xs font-medium border border-slate-200 rounded-lg bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-700 cursor-pointer"
                      >
                        {(Object.keys(MASTERY_LABELS) as TopicMastery[]).map((key) => (
                          <option key={key} value={key}>
                            {MASTERY_LABELS[key]}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => onQuizTopic(topic.id)}
                        className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Quiz Topic
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <h3 className="font-display text-base font-semibold text-slate-900 mb-2">
              Delete "{plan.courseTitle}"?
            </h3>
            <p className="text-sm text-slate-600 mb-5 leading-relaxed">
              This removes the syllabus roadmap, scheduled timetable blocks, revision checkpoints, and saved quiz history for this course.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
                className="px-4 py-2 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeletePlan}
                disabled={deleting}
                className="px-4 py-2 text-xs font-medium text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-60 cursor-pointer"
              >
                {deleting ? 'Deleting...' : 'Delete Course Plan'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
