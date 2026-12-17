import { useEffect, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Loader2, XCircle } from 'lucide-react';
import type {
  QuizDifficulty,
  QuizQuestion,
  StudyPlan,
  StudyQuiz,
  StudyTopic,
} from '../types/study';
import { createStudyQuiz, submitQuizAttempt } from '../lib/studyStore';
import { parseApiResponse } from '../lib/api';

interface QuizzesViewProps {
  uid: string;
  plan: StudyPlan;
  topics: StudyTopic[];
  quizzes: StudyQuiz[];
  preselectedTopicId: string | null;
  onClearPreselectedTopic: () => void;
}

export function QuizzesView({
  uid,
  plan,
  topics,
  quizzes,
  preselectedTopicId,
  onClearPreselectedTopic,
}: QuizzesViewProps) {
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>([]);
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('intermediate');
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const [activeQuizId, setActiveQuizId] = useState<string | null>(null);
  const [draftAnswers, setDraftAnswers] = useState<number[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (preselectedTopicId) {
      setSelectedTopicIds([preselectedTopicId]);
      onClearPreselectedTopic();
    } else if (selectedTopicIds.length === 0 && topics.length > 0) {
      setSelectedTopicIds(topics.slice(0, Math.min(3, topics.length)).map((t) => t.id));
    }
  }, [preselectedTopicId, topics]);

  const activeQuiz = quizzes.find((q) => q.id === activeQuizId) || quizzes[0] || null;

  useEffect(() => {
    if (activeQuiz) {
      setDraftAnswers(
        activeQuiz.status === 'completed'
          ? activeQuiz.selectedAnswers
          : activeQuiz.questions.map((_, i) =>
              typeof activeQuiz.selectedAnswers[i] === 'number' ? activeQuiz.selectedAnswers[i] : -1
            )
      );
    }
  }, [activeQuiz?.id, activeQuiz?.status]);

  const toggleTopic = (id: string) => {
    setSelectedTopicIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const selectWeakTopics = () => {
    const weak = topics
      .filter((t) => t.mastery === 'not_started' || t.mastery === 'learning')
      .slice(0, 6)
      .map((t) => t.id);
    if (weak.length > 0) {
      setSelectedTopicIds(weak);
    }
  };

  const handleGenerateQuiz = async () => {
    const chosen = topics.filter((t) => selectedTopicIds.includes(t.id)).slice(0, 10);
    if (chosen.length === 0) {
      setGenError('Select at least one syllabus topic to generate a quiz.');
      return;
    }

    setGenerating(true);
    setGenError(null);
    try {
      const response = await fetch('/api/study/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseTitle: plan.courseTitle,
          syllabusExcerpt: plan.syllabusExcerpt,
          topics: chosen.map((t) => ({ title: t.title, description: t.description })),
          difficulty,
          questionCount,
        }),
      });
      const data = await parseApiResponse<{
        title: string;
        questions: QuizQuestion[];
      }>(response, 'Failed to generate quiz.');

      const newQuizId = await createStudyQuiz(uid, plan.id, {
        title: data.title,
        difficulty,
        topicTitles: chosen.map((t) => t.title),
        questions: data.questions as QuizQuestion[],
      });
      setActiveQuizId(newQuizId);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Unable to generate quiz.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitQuiz = async () => {
    if (!activeQuiz || activeQuiz.status === 'completed') return;
    setSubmitting(true);
    try {
      await submitQuizAttempt(plan.id, activeQuiz, draftAnswers);
    } finally {
      setSubmitting(false);
    }
  };

  const answeredCount = draftAnswers.filter((a) => a >= 0).length;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left 4 cols: Quiz Generator + History */}
      <div className="lg:col-span-4 space-y-5">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              Generate Syllabus Quiz
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Select topics to test conceptual mastery.
            </p>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-xs font-medium text-slate-700">
                Topics ({selectedTopicIds.length} selected)
              </span>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={selectWeakTopics}
                  className="text-blue-700 hover:underline cursor-pointer"
                >
                  Weak Topics
                </button>
                <span aria-hidden="true" className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => setSelectedTopicIds(topics.slice(0, 10).map((t) => t.id))}
                  className="text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  All
                </button>
              </div>
            </div>

            <div className="max-h-52 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100">
              {topics.map((topic) => {
                const checked = selectedTopicIds.includes(topic.id);
                return (
                  <label
                    key={topic.id}
                    className="flex items-start gap-2.5 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleTopic(topic.id)}
                      className="mt-0.5 accent-blue-700 rounded"
                    />
                    <span className="text-slate-800 leading-snug">{topic.title}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Difficulty</label>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as QuizDifficulty)}
                className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="foundational">Foundational</option>
                <option value="intermediate">Intermediate</option>
                <option value="exam_level">Exam-Level</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Questions</label>
              <select
                value={questionCount}
                onChange={(e) => setQuestionCount(Number(e.target.value))}
                className="w-full px-2.5 py-2 text-xs font-mono tabular-nums border border-slate-200 rounded-lg bg-white"
              >
                <option value={5}>5 questions</option>
                <option value={8}>8 questions</option>
                <option value={10}>10 questions</option>
              </select>
            </div>
          </div>

          {genError && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
              {genError}
            </div>
          )}

          <button
            type="button"
            onClick={handleGenerateQuiz}
            disabled={generating || topics.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors cursor-pointer"
          >
            {generating && <Loader2 className="w-4 h-4 animate-spin" />}
            {generating ? 'Writing Questions...' : 'Generate Quiz'}
          </button>
        </div>

        {/* Saved Quizzes List */}
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Quiz History ({quizzes.length})
            </h3>
          </div>
          {quizzes.length === 0 ? (
            <div className="p-5 text-xs text-slate-500">No quizzes generated for this course yet.</div>
          ) : (
            <div className="divide-y divide-slate-200 max-h-80 overflow-y-auto">
              {quizzes.map((q) => {
                const isSelected = activeQuiz?.id === q.id;
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setActiveQuizId(q.id)}
                    className={`w-full text-left px-5 py-3.5 transition-colors cursor-pointer ${
                      isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="text-sm font-medium text-slate-900 truncate">{q.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5 flex items-center justify-between gap-2">
                      <span className="capitalize">{q.difficulty.replace('_', ' ')}</span>
                      <span className="font-mono tabular-nums font-medium text-slate-700">
                        {q.status === 'completed' ? `${q.score}% (${q.correctCount}/${q.totalCount})` : 'In Progress'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right 8 cols: Active Quiz Runner */}
      <div className="lg:col-span-8">
        {!activeQuiz ? (
          <div className="bg-white border border-slate-200 rounded-xl p-12 text-center">
            <ClipboardCheck className="w-9 h-9 text-slate-400 mx-auto mb-3" />
            <h3 className="font-display text-base font-semibold text-slate-900 mb-1.5">
              Ready to test your syllabus retention
            </h3>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Select topics on the left and click Generate Quiz to create a custom multiple-choice assessment with detailed explanations.
            </p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs text-slate-500 capitalize">
                  {activeQuiz.difficulty.replace('_', ' ')} · {activeQuiz.totalCount} questions
                </div>
                <h3 className="font-display text-lg font-semibold text-slate-900">
                  {activeQuiz.title}
                </h3>
              </div>

              {activeQuiz.status === 'completed' ? (
                <div className="text-right">
                  <div className="font-mono text-xl font-semibold text-slate-900 tabular-nums">
                    {activeQuiz.score}%
                  </div>
                  <div className="text-xs text-slate-500 font-mono tabular-nums">
                    {activeQuiz.correctCount}/{activeQuiz.totalCount} correct
                  </div>
                </div>
              ) : (
                <div className="text-xs font-mono tabular-nums text-slate-600">
                  {answeredCount}/{activeQuiz.totalCount} answered
                </div>
              )}
            </div>

            <div className="divide-y divide-slate-200">
              {activeQuiz.questions.map((q, qIdx) => {
                const selected = draftAnswers[qIdx] ?? -1;
                const isCompleted = activeQuiz.status === 'completed';

                return (
                  <div key={qIdx} className="p-6">
                    <div className="flex items-start justify-between gap-4 mb-3">
                      <div className="text-xs font-mono tabular-nums text-slate-500">
                        Question {qIdx + 1} · {q.topicReference}
                      </div>
                      {isCompleted && (
                        <div className="inline-flex items-center gap-1 text-xs font-medium shrink-0">
                          {selected === q.correctIndex ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Correct
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-red-700">
                              <XCircle className="w-3.5 h-3.5" />
                              Incorrect
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <p className="text-sm font-medium text-slate-900 leading-relaxed mb-4">
                      {q.question}
                    </p>

                    <div className="space-y-2">
                      {q.options.map((opt, optIdx) => {
                        const isPicked = selected === optIdx;
                        const isRightOption = q.correctIndex === optIdx;

                        let styleClass =
                          'border-slate-200 bg-white text-slate-800 hover:bg-slate-50';
                        if (isCompleted) {
                          if (isRightOption) {
                            styleClass = 'border-emerald-300 bg-emerald-50 text-emerald-950 font-medium';
                          } else if (isPicked && !isRightOption) {
                            styleClass = 'border-red-300 bg-red-50 text-red-900';
                          } else {
                            styleClass = 'border-slate-200 bg-white text-slate-500';
                          }
                        } else if (isPicked) {
                          styleClass = 'border-blue-700 bg-blue-50 text-blue-950 font-medium';
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={isCompleted}
                            onClick={() =>
                              setDraftAnswers((prev) => {
                                const next = [...prev];
                                next[qIdx] = optIdx;
                                return next;
                              })
                            }
                            className={`w-full text-left px-4 py-3 rounded-lg border text-sm transition-colors flex items-start gap-3 ${styleClass} ${
                              isCompleted ? 'cursor-default' : 'cursor-pointer'
                            }`}
                          >
                            <span className="font-mono text-xs mt-0.5 shrink-0">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>

                    {isCompleted && (
                      <div className="mt-4 p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 leading-relaxed">
                        <span className="font-semibold text-slate-900">Explanation: </span>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {activeQuiz.status !== 'completed' && (
              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-4">
                <span className="text-xs text-slate-500">
                  Answer all questions or submit anytime to grade and unlock explanations.
                </span>
                <button
                  type="button"
                  onClick={handleSubmitQuiz}
                  disabled={submitting || answeredCount === 0}
                  className="px-5 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {submitting ? 'Grading...' : 'Submit Quiz'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
