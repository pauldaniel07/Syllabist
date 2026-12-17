import { ArrowRight, BookOpen, Calendar, CheckCircle2, Layers, RotateCw } from 'lucide-react';

interface LandingViewProps {
  onSignIn: () => void;
  authLoading: boolean;
  authError: string | null;
}

export function LandingView({ onSignIn, authLoading, authError }: LandingViewProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-10 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Syllabist
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#workflow" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#workflow" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Timetables
            </a>
            <a href="#workflow" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Revision
            </a>
            <a href="#workflow" className="hover:text-slate-900 hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Quizzes
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onSignIn}
              disabled={authLoading}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {authLoading ? 'Signing in...' : 'Sign in with Google'}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Split */}
      <main id="top" className="flex-1">
        <section className="max-w-[1440px] mx-auto px-6 lg:px-10 py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-medium text-blue-700 mb-3">
                Academic Planning · Personalized Study Architecture
              </p>
              <h1 className="font-display text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 leading-[1.12] [text-wrap:balance] mb-5">
                Turn any syllabus into a structured study system.
              </h1>
              <p className="text-base lg:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
                Upload a PDF or paste your course syllabus. Syllabist breaks down every module, schedules balanced weekly study blocks, maps spaced-repetition checkpoints, and writes exam-level practice quizzes.
              </p>

              <div className="flex flex-wrap items-center gap-4 mb-6">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={authLoading}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {authLoading ? 'Connecting Account...' : 'Start Planning with Google'}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {authError && (
                <div className="mb-5 p-3.5 rounded-lg border border-red-200 bg-red-50 text-sm text-red-800">
                  {authError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span>PDF &amp; text syllabus parsing</span>
                <span aria-hidden="true">·</span>
                <span>Calendar (.ics) export</span>
                <span aria-hidden="true">·</span>
                <span>SM-2 spaced repetition</span>
                <span aria-hidden="true">·</span>
                <span>Cloud-synced progress</span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-72 sm:h-96 lg:h-full min-h-[360px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                <img
                  src="/src/assets/images/hero_study_desk_1797479260233.jpg"
                  alt="Sunlit university library desk with printed syllabus and open study notebook"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </section>

        {/* 4-Column Mechanism Strip */}
        <section id="workflow" className="border-t border-slate-200 bg-white">
          <div className="max-w-[1440px] mx-auto px-6 lg:px-10 py-14">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div className="p-6 rounded-xl border border-slate-200 bg-slate-50/50">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono text-xs text-slate-500 tabular-nums">01</span>
                  <Layers className="w-4 h-4 text-blue-700" />
                </div>
                <h2 className="font-display text-base font-semibold text-slate-900 mb-2">
                  Syllabus Decomposition
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Extracts modules, priority weights, and hour estimates from raw syllabus documents into a trackable topic roadmap.
                </p>
              </div>

              <div className="p-6 rounded-xl border border-slate-200 bg-slate-50/50">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono text-xs text-slate-500 tabular-nums">02</span>
                  <Calendar className="w-4 h-4 text-blue-700" />
                </div>
                <h2 className="font-display text-base font-semibold text-slate-900 mb-2">
                  Weekly Timetables
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Schedules deep study, practice, and review blocks across your preferred days, with one-click AI rebalancing and .ics export.
                </p>
              </div>

              <div className="p-6 rounded-xl border border-slate-200 bg-slate-50/50">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono text-xs text-slate-500 tabular-nums">03</span>
                  <RotateCw className="w-4 h-4 text-blue-700" />
                </div>
                <h2 className="font-display text-base font-semibold text-slate-900 mb-2">
                  Revision Schedules
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Generates active-recall checkpoints at 1, 3, 7, and 14-day intervals that adapt dynamically based on your confidence ratings.
                </p>
              </div>

              <div className="p-6 rounded-xl border border-slate-200 bg-slate-50/50">
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono text-xs text-slate-500 tabular-nums">04</span>
                  <CheckCircle2 className="w-4 h-4 text-blue-700" />
                </div>
                <h2 className="font-display text-base font-semibold text-slate-900 mb-2">
                  Syllabus-Grounded Quizzes
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Builds foundational to exam-level multiple-choice quizzes on selected topics with step-by-step explanations and score tracking.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50">
        <div className="max-w-[1440px] mx-auto px-6 lg:px-10 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <BookOpen className="w-3.5 h-3.5 text-slate-400" />
            <span>Syllabist Academic Study Planner</span>
          </div>
          <span>Personalized timetables, spaced repetition, and syllabus assessments</span>
        </div>
      </footer>
    </div>
  );
}
