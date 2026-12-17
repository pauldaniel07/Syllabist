import { useState, type ChangeEvent, type FormEvent } from 'react';
import { FileText, Loader2, Upload, X } from 'lucide-react';
import type { DayOfWeek, GeneratedPlanPayload } from '../types/study';
import { SAMPLE_SYLLABI } from '../lib/sampleSyllabi';
import { addDaysIso, createFullStudyPlan } from '../lib/studyStore';
import { parseApiResponse } from '../lib/api';

interface NewPlanModalProps {
  isOpen: boolean;
  uid: string;
  onClose: () => void;
  onCreated: (planId: string) => void;
}

const ALL_DAYS: DayOfWeek[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function NewPlanModal({ isOpen, uid, onClose, onCreated }: NewPlanModalProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [courseTitle, setCourseTitle] = useState('');
  const [syllabusText, setSyllabusText] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [fileBase64, setFileBase64] = useState<string | null>(null);
  const [fileMimeType, setFileMimeType] = useState<string | null>(null);
  const [examDate, setExamDate] = useState(addDaysIso(todayIso, 35));
  const [weeklyHours, setWeeklyHours] = useState(8);
  const [sessionLengthMinutes, setSessionLengthMinutes] = useState(60);
  const [preferredDays, setPreferredDays] = useState<DayOfWeek[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Sat']);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const toggleDay = (day: DayOfWeek) => {
    setPreferredDays((prev) => {
      if (prev.includes(day)) {
        return prev.length > 1 ? prev.filter((d) => d !== day) : prev;
      }
      return [...prev, day];
    });
  };

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);

    if (file.size > 8 * 1024 * 1024) {
      setError('Please upload a syllabus file smaller than 8 MB.');
      return;
    }

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        const base64 = result.includes(',') ? result.split(',')[1] : result;
        setFileName(file.name);
        setFileBase64(base64);
        setFileMimeType('application/pdf');
      };
      reader.readAsDataURL(file);
    } else {
      const text = await file.text();
      setFileName(file.name);
      setFileBase64(null);
      setFileMimeType(null);
      setSyllabusText(text.slice(0, 28000));
    }
  };

  const applySample = (sampleId: string) => {
    const sample = SAMPLE_SYLLABI.find((s) => s.id === sampleId);
    if (!sample) return;
    setCourseTitle(sample.courseTitle);
    setSyllabusText(sample.syllabusText);
    setWeeklyHours(sample.weeklyHours);
    setSessionLengthMinutes(sample.sessionLengthMinutes);
    setFileName(null);
    setFileBase64(null);
    setFileMimeType(null);
    setError(null);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fileBase64 && syllabusText.trim().length < 20) {
      setError('Please paste at least 20 characters of your syllabus or upload a PDF/text syllabus.');
      return;
    }

    setLoading(true);
    try {
      const response = await fetch('/api/study/generate-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          courseTitle: courseTitle.trim() || undefined,
          syllabusText: syllabusText.trim(),
          fileBase64: fileBase64 || undefined,
          fileMimeType: fileMimeType || undefined,
          examDate,
          weeklyHours,
          sessionLengthMinutes,
          preferredDays,
          todayIso,
        }),
      });

      const generated = await parseApiResponse<GeneratedPlanPayload>(
        response,
        'Failed to generate study plan.'
      );
      const newPlanId = await createFullStudyPlan(
        uid,
        {
          examDate,
          weeklyHours,
          sessionLengthMinutes,
          preferredDays,
        },
        generated
      );
      onCreated(newPlanId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate study plan.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-plan-title"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl my-8 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h2 id="new-plan-title" className="font-display text-lg font-semibold text-slate-900">
              Create Personalized Study Plan
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Import your syllabus to generate a timetable, topic breakdown, and revision queue.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Close modal"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <span className="text-xs font-medium text-slate-700">Quick-fill sample syllabus</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {SAMPLE_SYLLABI.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    onClick={() => applySample(sample.id)}
                    className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {sample.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="course-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                Course Title (optional)
              </label>
              <input
                id="course-title"
                type="text"
                value={courseTitle}
                onChange={(e) => setCourseTitle(e.target.value)}
                maxLength={120}
                placeholder="e.g., CS 301: Algorithms"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-700"
              />
            </div>

            <div>
              <label htmlFor="exam-date" className="block text-xs font-medium text-slate-700 mb-1.5">
                Target Exam / Completion Date
              </label>
              <input
                id="exam-date"
                type="date"
                value={examDate}
                min={todayIso}
                onChange={(e) => setExamDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono tabular-nums border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-700"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label htmlFor="syllabus-text" className="block text-xs font-medium text-slate-700">
                Course Syllabus (Paste text or upload PDF / TXT)
              </label>
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md cursor-pointer transition-colors whitespace-nowrap shrink-0">
                <Upload className="w-3.5 h-3.5" />
                Upload PDF / TXT
                <input
                  type="file"
                  accept=".pdf,.txt,.md,application/pdf,text/plain"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>
            </div>

            {fileName && (
              <div className="mb-2 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-between gap-2 text-xs text-slate-700">
                <div className="flex items-center gap-2 truncate">
                  <FileText className="w-4 h-4 text-blue-700 shrink-0" />
                  <span className="truncate font-medium">{fileName}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFileName(null);
                    setFileBase64(null);
                    setFileMimeType(null);
                  }}
                  className="text-slate-500 hover:text-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Remove
                </button>
              </div>
            )}

            <textarea
              id="syllabus-text"
              rows={6}
              value={syllabusText}
              onChange={(e) => setSyllabusText(e.target.value)}
              placeholder="Paste modules, weekly lecture topics, readings, and exam weightings..."
              className="w-full px-3 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-700 leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="weekly-hours" className="block text-xs font-medium text-slate-700 mb-1.5">
                Weekly Study Hours: <span className="font-mono tabular-nums text-slate-900">{weeklyHours}h / week</span>
              </label>
              <input
                id="weekly-hours"
                type="range"
                min={2}
                max={35}
                value={weeklyHours}
                onChange={(e) => setWeeklyHours(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>

            <div>
              <label htmlFor="session-length" className="block text-xs font-medium text-slate-700 mb-1.5">
                Session Length
              </label>
              <select
                id="session-length"
                value={sessionLengthMinutes}
                onChange={(e) => setSessionLengthMinutes(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 focus:border-blue-700"
              >
                <option value={30}>30 minutes (Sprint)</option>
                <option value={45}>45 minutes (Focused)</option>
                <option value={60}>60 minutes (Standard)</option>
                <option value={90}>90 minutes (Deep Block)</option>
              </select>
            </div>
          </div>

          <div>
            <span className="block text-xs font-medium text-slate-700 mb-2">Preferred Study Days</span>
            <div className="flex flex-wrap gap-1.5">
              {ALL_DAYS.map((day) => {
                const active = preferredDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleDay(day)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-blue-700 text-white border-blue-700'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-800">
              {error}
            </div>
          )}

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              {loading ? 'Analyzing Syllabus & Building Schedule...' : 'Generate Study Plan'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
