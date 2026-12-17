import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  BookOpen,
  Calendar,
  ClipboardCheck,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  RotateCw,
  X,
} from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import { upsertUserProfile } from './lib/studyStore';
import type {
  RevisionCheckpoint,
  StudyPlan,
  StudyQuiz,
  StudySession,
  StudyTopic,
} from './types/study';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingView } from './components/LandingView';
import { NewPlanModal } from './components/NewPlanModal';
import { OverviewView } from './components/OverviewView';
import { TimetableView } from './components/TimetableView';
import { SyllabusView } from './components/SyllabusView';
import { RevisionView } from './components/RevisionView';
import { QuizzesView } from './components/QuizzesView';

type ActiveTab = 'overview' | 'timetable' | 'syllabus' | 'revision' | 'quizzes';

function daysUntil(dateIso: string): number {
  const today = new Date();
  const start = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  const [y, m, d] = dateIso.split('-').map(Number);
  const end = Date.UTC(y, m - 1, d);
  return Math.ceil((end - start) / (1000 * 60 * 60 * 24));
}

function StudyPlannerWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [plans, setPlans] = useState<StudyPlan[]>([]);
  const [plansLoaded, setPlansLoaded] = useState(false);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);

  const [topics, setTopics] = useState<StudyTopic[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [revisions, setRevisions] = useState<RevisionCheckpoint[]>([]);
  const [quizzes, setQuizzes] = useState<StudyQuiz[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [newPlanOpen, setNewPlanOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [preselectedQuizTopicId, setPreselectedQuizTopicId] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && nextUser.emailVerified) {
        try {
          await upsertUserProfile(nextUser);
        } catch (err) {
          console.error('Failed to sync profile:', err);
        }
      }
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid;
  const isVerified = Boolean(user?.emailVerified);

  useEffect(() => {
    if (!authReady || !uid || !isVerified) {
      setPlans([]);
      setPlansLoaded(false);
      setActivePlanId(null);
      return;
    }

    const path = 'studyPlans';
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(25)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const list: StudyPlan[] = snapshot.docs.map((docSnap) => ({
          id: docSnap.id,
          ...(docSnap.data() as Omit<StudyPlan, 'id'>),
        }));
        setPlans(list);
        setPlansLoaded(true);
        setActivePlanId((prev) => {
          if (prev && list.some((p) => p.id === prev)) return prev;
          return list[0]?.id ?? null;
        });
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [authReady, uid, isVerified]);

  useEffect(() => {
    if (!authReady || !uid || !isVerified || !activePlanId) {
      setTopics([]);
      setSessions([]);
      setRevisions([]);
      setQuizzes([]);
      return;
    }

    const topicsPath = `studyPlans/${activePlanId}/topics`;
    const unsubTopics = onSnapshot(
      query(collection(db, topicsPath), where('ownerId', '==', uid), limit(50)),
      (snap) => {
        setTopics(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudyTopic, 'id'>) }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, topicsPath)
    );

    const sessionsPath = `studyPlans/${activePlanId}/sessions`;
    const unsubSessions = onSnapshot(
      query(collection(db, sessionsPath), where('ownerId', '==', uid), limit(60)),
      (snap) => {
        setSessions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudySession, 'id'>) }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, sessionsPath)
    );

    const revisionsPath = `studyPlans/${activePlanId}/revisions`;
    const unsubRevisions = onSnapshot(
      query(collection(db, revisionsPath), where('ownerId', '==', uid), limit(60)),
      (snap) => {
        setRevisions(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RevisionCheckpoint, 'id'>) }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, revisionsPath)
    );

    const quizzesPath = `studyPlans/${activePlanId}/quizzes`;
    const unsubQuizzes = onSnapshot(
      query(collection(db, quizzesPath), where('ownerId', '==', uid), limit(30)),
      (snap) => {
        setQuizzes(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudyQuiz, 'id'>) }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, quizzesPath)
    );

    return () => {
      unsubTopics();
      unsubSessions();
      unsubRevisions();
      unsubQuizzes();
    };
  }, [authReady, uid, isVerified, activePlanId]);

  const handleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Google.';
      if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        return;
      }
      if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
        setAuthError(
          `This domain (${window.location.hostname}) is not authorized in Firebase Authentication. Add it under Firebase Console > Authentication > Settings > Authorized domains.`
        );
      } else if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        setAuthError(
          'Your browser blocked the Google sign-in popup. Please allow popups for this site and click Sign in with Google again.'
        );
      } else if (code === 'auth/operation-not-allowed' || msg.includes('operation-not-allowed')) {
        setAuthError(
          'Google Sign-In is disabled in Firebase Console. Enable Google under Authentication > Sign-in method.'
        );
      } else {
        setAuthError(msg);
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="text-sm text-slate-500">Loading workspace...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingView
        onSignIn={handleSignIn}
        authLoading={authLoading}
        authError={authError}
      />
    );
  }

  if (!user.emailVerified) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center">
          <h2 className="font-display text-lg font-semibold text-slate-900 mb-2">
            Email verification required
          </h2>
          <p className="text-sm text-slate-600 mb-5">
            Please verify your Google account email address before accessing cloud study plans.
          </p>
          <button
            type="button"
            onClick={handleSignOut}
            className="px-4 py-2 text-sm font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const activePlan = plans.find((p) => p.id === activePlanId) || null;
  const navItems: Array<{ id: ActiveTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'timetable', label: 'Timetable', icon: Calendar },
    { id: 'syllabus', label: 'Syllabus & Plans', icon: BookOpen },
    { id: 'revision', label: 'Revision', icon: RotateCw },
    { id: 'quizzes', label: 'Quizzes', icon: ClipboardCheck },
  ];

  const handleQuizTopic = (topicId: string) => {
    setPreselectedQuizTopicId(topicId);
    setActiveTab('quizzes');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-5 border-b border-slate-200 flex items-center justify-between">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          Syllabist
        </span>
        <button
          type="button"
          onClick={() => setMobileNavOpen(false)}
          aria-label="Close navigation"
          className="lg:hidden p-1.5 text-slate-500 hover:text-slate-800"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-4 flex-1 overflow-y-auto space-y-6">
        <nav className="space-y-1" aria-label="Workspace sections">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileNavOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-blue-50 text-blue-800'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-700' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div>
          <div className="px-3 mb-2 flex items-center justify-between">
            <span className="text-xs font-medium text-slate-500">Course Plans</span>
            <button
              type="button"
              onClick={() => {
                setNewPlanOpen(true);
                setMobileNavOpen(false);
              }}
              aria-label="Add new course plan"
              className="p-1 text-slate-500 hover:text-blue-700 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {plans.length === 0 ? (
            <div className="px-3 py-2 text-xs text-slate-400">No active courses</div>
          ) : (
            <div className="space-y-1">
              {plans.map((p) => {
                const selected = p.id === activePlanId;
                const dLeft = daysUntil(p.examDate);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setActivePlanId(p.id);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                      selected
                        ? 'bg-slate-100 text-slate-900'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <div className="text-xs font-medium truncate">{p.courseTitle}</div>
                    <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                      {dLeft >= 0 ? `${dLeft}d to exam` : 'Exam passed'}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <div className="p-4 border-t border-slate-200">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-medium text-slate-900 truncate">
              {user.displayName || 'Student'}
            </div>
            <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            aria-label="Sign out"
            className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative w-64 bg-white h-full border-r border-slate-200 z-10">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 bg-white border-b border-slate-200 px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 text-slate-600 hover:text-slate-900 -ml-2"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-slate-500 truncate">
              <span>{activePlan ? activePlan.courseTitle : 'Workspace'}</span>
              <span className="mx-2 text-slate-300">/</span>
              <span className="font-medium text-slate-900">
                {navItems.find((n) => n.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setNewPlanOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            New Study Plan
          </button>
        </header>

        <main className="flex-1 max-w-[1280px] w-full mx-auto p-6">
          {!plansLoaded ? (
            <div className="space-y-4">
              <div className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse" />
              <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : !activePlan ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 lg:p-14 text-center max-w-2xl mx-auto mt-8">
              <BookOpen className="w-10 h-10 text-blue-700 mx-auto mb-4" />
              <h1 className="font-display text-2xl font-bold text-slate-900 mb-2 [text-wrap:balance]">
                Create your first syllabus-driven study plan
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                Paste any course syllabus or upload a PDF. Syllabist will build your topic roadmap, personalized weekly timetable, spaced-repetition revision queue, and practice quizzes.
              </p>
              <button
                type="button"
                onClick={() => setNewPlanOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Import Syllabus &amp; Generate Plan
              </button>
            </div>
          ) : (
            <>
              {activeTab === 'overview' && (
                <OverviewView
                  plan={activePlan}
                  topics={topics}
                  sessions={sessions}
                  revisions={revisions}
                  quizzes={quizzes}
                  onNavigate={setActiveTab}
                />
              )}
              {activeTab === 'timetable' && (
                <TimetableView
                  uid={user.uid}
                  plan={activePlan}
                  topics={topics}
                  sessions={sessions}
                />
              )}
              {activeTab === 'syllabus' && (
                <SyllabusView
                  uid={user.uid}
                  plan={activePlan}
                  topics={topics}
                  onQuizTopic={handleQuizTopic}
                  onPlanDeleted={() => setActivePlanId(null)}
                />
              )}
              {activeTab === 'revision' && (
                <RevisionView plan={activePlan} revisions={revisions} />
              )}
              {activeTab === 'quizzes' && (
                <QuizzesView
                  uid={user.uid}
                  plan={activePlan}
                  topics={topics}
                  quizzes={quizzes}
                  preselectedTopicId={preselectedQuizTopicId}
                  onClearPreselectedTopic={() => setPreselectedQuizTopicId(null)}
                />
              )}
            </>
          )}
        </main>
      </div>

      <NewPlanModal
        isOpen={newPlanOpen}
        uid={user.uid}
        onClose={() => setNewPlanOpen(false)}
        onCreated={(planId) => {
          setActivePlanId(planId);
          setActiveTab('overview');
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <StudyPlannerWorkspace />
    </ErrorBoundary>
  );
}
