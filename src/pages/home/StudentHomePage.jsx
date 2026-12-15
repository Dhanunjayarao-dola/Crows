import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Calendar,
  CheckCircle2,
  Circle,
  Compass,
  Filter,
  Layers,
  Target,
} from 'lucide-react';
import { NAVIGATION_ITEMS } from '../../config/navigation';
import {
  EXAMS,
  getExamBySlug,
  getLanguageByCode,
  getSubjectBySlug,
} from '../../config/taxonomy';
import { useAuth } from '../../context/AuthContext';
import {
  listDiscoverableCreators,
  listInstitutes,
  listPreparationData,
  updatePreparationTask,
} from '../../lib/dataAdapter';
import { Alert, Badge, Button, Card, EmptyState } from '../../components/ui/Primitives';

export function StudentHomePage() {
  const { user, hasRole } = useAuth();
  const [searchParams] = useSearchParams();

  const [prepData, setPrepData] = useState({ tasks: [], targets: [] });
  const [creators, setCreators] = useState([]);
  const [institutes, setInstitutes] = useState([]);
  const [exploreAllExams, setExploreAllExams] = useState(false);
  const [selectedExamFilter, setSelectedExamFilter] = useState(
    searchParams.get('exam') || ''
  );

  useEffect(() => {
    let active = true;
    async function load() {
      const [prep, cr, inst] = await Promise.all([
        listPreparationData(user?.id),
        listDiscoverableCreators(),
        listInstitutes(),
      ]);
      if (!active) return;
      setPrepData(prep);
      setCreators(cr);
      setInstitutes(inst);
    }
    load();
    return () => {
      active = false;
    };
  }, [user?.id]);

  const userExams = user?.targetExamSlugs || [];
  const activeFilterExams = selectedExamFilter
    ? [selectedExamFilter]
    : exploreAllExams || userExams.length === 0
    ? EXAMS.map((e) => e.slug)
    : userExams;

  const visibleExams = EXAMS.filter((e) => activeFilterExams.includes(e.slug));
  const visibleCreators = creators.filter((c) =>
    exploreAllExams || userExams.length === 0 || selectedExamFilter
      ? activeFilterExams.some((slug) => c.preparationInterests.includes(slug)) || exploreAllExams
      : c.preparationInterests.some((slug) => userExams.includes(slug))
  );
  const visibleInstitutes = institutes.filter((inst) =>
    exploreAllExams || userExams.length === 0 || selectedExamFilter
      ? activeFilterExams.some((slug) => inst.examCategories.includes(slug)) || exploreAllExams
      : inst.examCategories.some((slug) => userExams.includes(slug))
  );

  const completedCount = prepData.tasks.filter((t) => t.status === 'completed').length;
  const upcomingModules = NAVIGATION_ITEMS.filter((item) => !item.available);

  async function handleToggleTask(task) {
    if (!user?.id) return;
    const nextStatus = task.status === 'completed' ? 'pending' : 'completed';
    await updatePreparationTask(user.id, task.id, { status: nextStatus });
    setPrepData((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t)),
    }));
  }

  return (
    <div className="space-y-6">
      {/* Header & Personal Context */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--crow-border)] pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[var(--crow-text-primary)]">
            {user?.fullName ? `${user.fullName}’s Preparation Workspace` : 'CROW Preparation Workspace'}
          </h1>
          <p className="mt-1 text-sm text-[var(--crow-text-secondary)]">
            Calm, disciplined study planning and educational discovery. Prioritize preparation over popularity.
          </p>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {userExams.length > 0 ? (
              userExams.map((slug) => (
                <Badge key={slug} tone="accent">
                  {getExamBySlug(slug)?.name || slug}
                </Badge>
              ))
            ) : (
              <Badge tone="warning">No target exams chosen yet</Badge>
            )}
            {(user?.preferredLanguages || []).map((code) => (
              <Badge key={code}>{getLanguageByCode(code).name}</Badge>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link to="/preparation">
            <Button variant="primary" size="sm">
              Open My Preparation
            </Button>
          </Link>
          <Link to={hasRole('individual_creator') ? '/creator' : '/creator/onboarding'}>
            <Button variant="secondary" size="sm">
              <Compass className="h-3.5 w-3.5" />
              {hasRole('individual_creator') ? 'Creator Space' : 'Become a Creator'}
            </Button>
          </Link>
        </div>
      </div>

      {!user?.onboardingCompleted && (
        <Alert tone="warning" title="Complete Student Onboarding">
          Personalize your target examinations, priority subjects, and language preferences.{' '}
          <Link to="/onboarding" className="font-semibold text-[var(--crow-accent-lavender)] underline">
            Complete onboarding now
          </Link>
          .
        </Alert>
      )}

      {/* Primary Desktop Grid: Today's Preparation + Targets */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
                Today’s Preparation Overview
              </h2>
              <p className="text-xs text-[var(--crow-text-secondary)]">
                {completedCount} of {prepData.tasks.length} planned tasks completed today
              </p>
            </div>
            <Link to="/preparation" className="text-xs font-medium text-[var(--crow-accent-lavender)] hover:underline">
              Manage tasks
            </Link>
          </div>

          {prepData.tasks.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="No tasks planned for today"
              description="Add a subject and topic in My Preparation to begin tracking your daily study plan."
              action={
                <Link to="/preparation?new=1">
                  <Button size="sm">Add First Task</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-2">
              {prepData.tasks.slice(0, 4).map((task) => (
                <div
                  key={task.id}
                  className="flex items-start justify-between gap-3 rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] px-3.5 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => handleToggleTask(task)}
                    aria-label={`Mark "${task.title}" as ${
                      task.status === 'completed' ? 'pending' : 'completed'
                    }`}
                    className="mt-0.5 text-[var(--crow-accent-lavender)] cursor-pointer"
                  >
                    {task.status === 'completed' ? (
                      <CheckCircle2 className="h-4 w-4 text-[var(--crow-success)]" />
                    ) : (
                      <Circle className="h-4 w-4" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-medium ${
                        task.status === 'completed'
                          ? 'line-through text-[var(--crow-text-muted)]'
                          : 'text-[var(--crow-text-primary)]'
                      }`}
                    >
                      {task.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--crow-text-muted)]">
                      <span>{getExamBySlug(task.examSlug)?.name || task.examSlug}</span>
                      <span>·</span>
                      <span>{getSubjectBySlug(task.subjectSlug)?.name || task.subjectSlug}</span>
                      <span>·</span>
                      <span>
                        {task.recordedMinutes}/{task.plannedMinutes} min
                      </span>
                    </div>
                  </div>
                  <Badge tone={task.status === 'completed' ? 'success' : 'neutral'}>
                    {task.status.replace('_', ' ')}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Target className="h-4 w-4 text-[var(--crow-accent-lavender)]" />
              <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
                Upcoming Targets
              </h2>
            </div>
            {user?.targetExamDate && (
              <Badge tone="accent">Exam: {user.targetExamDate}</Badge>
            )}
          </div>

          {prepData.targets.length === 0 ? (
            <EmptyState
              icon={Target}
              title="No upcoming milestones yet"
              description="Set syllabus, revision, or PYQ targets in My Preparation."
            />
          ) : (
            <div className="space-y-2.5">
              {prepData.targets.slice(0, 4).map((tg) => (
                <div
                  key={tg.id}
                  className="rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] px-3.5 py-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[var(--crow-text-primary)]">
                      {tg.title}
                    </span>
                    <Badge>{tg.targetType}</Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-[var(--crow-text-muted)]">
                    {getExamBySlug(tg.examSlug)?.name || tg.examSlug} · Target Date: {tg.targetDate}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Personalized Discovery + Cross-Category Exploration */}
      <Card className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
              Examination & Subject Discovery
            </h2>
            <p className="text-xs text-[var(--crow-text-secondary)]">
              Personalized to your selected examinations, with full exploration across all categories.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={exploreAllExams ? 'primary' : 'secondary'}
              onClick={() => {
                setSelectedExamFilter('');
                setExploreAllExams((v) => !v);
              }}
            >
              <Filter className="h-3.5 w-3.5" />
              {exploreAllExams ? 'Showing All Examinations' : 'Explore Outside My Exams'}
            </Button>
            {selectedExamFilter && (
              <Button size="sm" variant="ghost" onClick={() => setSelectedExamFilter('')}>
                Clear Filter
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {visibleExams.map((exam) => (
            <div
              key={exam.slug}
              className="rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] p-3.5 flex flex-col justify-between gap-2"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[var(--crow-text-primary)]">
                    {exam.name}
                  </h3>
                  <Badge>{exam.isTechnical ? 'Technical' : 'Non-Technical'}</Badge>
                </div>
                <p className="mt-1 text-xs text-[var(--crow-text-secondary)]">{exam.description}</p>
              </div>
              <div className="flex flex-wrap gap-1 pt-1">
                {exam.subjectSlugs.slice(0, 3).map((subSlug) => (
                  <span
                    key={subSlug}
                    className="rounded bg-[var(--crow-bg-surface)] px-2 py-0.5 text-[11px] text-[var(--crow-text-secondary)]"
                  >
                    {getSubjectBySlug(subSlug)?.name || subSlug}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* Seeded Creators & CROW Academies Discovery */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
                Subject Educators & Creators
              </h2>
              <p className="text-xs text-[var(--crow-text-muted)]">
                Ordered by examination & subject relevance, never popularity metrics.
              </p>
            </div>
            <Badge tone="warning">Fictional Dev Seeds</Badge>
          </div>

          <div className="space-y-2.5">
            {visibleCreators.map((creator) => (
              <Link
                key={creator.userId}
                to={`/creators/${creator.displayHandle}`}
                className="block rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] p-3.5 hover:border-[var(--crow-accent)] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[var(--crow-text-primary)]">
                    {creator.fullName}
                  </span>
                  <Badge tone={creator.preparationMode === 'public' ? 'success' : 'neutral'}>
                    {creator.preparationMode === 'public' ? 'Public Prep' : 'Private Prep'}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-[var(--crow-text-secondary)]">{creator.bio}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {creator.expertiseSubjects.map((s) => (
                    <Badge key={s} tone="accent">
                      {getSubjectBySlug(s)?.name || s}
                    </Badge>
                  ))}
                </div>
              </Link>
            ))}
          </div>
        </Card>

        <Card className="space-y-3.5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
                CROW Academies
              </h2>
              <p className="text-xs text-[var(--crow-text-muted)]">
                Coaching institutions and faculty foundation.
              </p>
            </div>
            <Link
              to="/academies"
              className="text-xs font-medium text-[var(--crow-accent-lavender)] hover:underline"
            >
              Browse all
            </Link>
          </div>

          <div className="space-y-2.5">
            {visibleInstitutes.map((inst) => (
              <Link
                key={inst.id}
                to={`/academies/${inst.slug}`}
                className="block rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] p-3.5 hover:border-[var(--crow-accent)] transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-sm font-semibold text-[var(--crow-text-primary)]">
                    <Building2 className="h-4 w-4 text-[var(--crow-accent-lavender)]" />
                    {inst.name}
                  </span>
                  <Badge tone={inst.verificationStatus === 'verified' ? 'success' : 'warning'}>
                    {inst.verificationStatus}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-[var(--crow-text-secondary)]">{inst.description}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {inst.examCategories.map((slug) => (
                    <Badge key={slug}>{getExamBySlug(slug)?.name || slug}</Badge>
                  ))}
                </div>
              </Link>
            ))}
          </div>
        </Card>
      </div>

      {/* Honest Ecosystem Roadmap Preview (Phase 2-5 Modules) */}
      <Card className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-[var(--crow-accent-lavender)]" />
            <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
              Upcoming CROW Ecosystem Modules
            </h2>
          </div>
          <Badge>Phase 1 Active · Phases 2–5 Scheduled</Badge>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {upcomingModules.map((mod) => (
            <Link
              key={mod.id}
              to={mod.path}
              className="rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)]/70 p-3 hover:border-[var(--crow-border-strong)] transition-colors"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--crow-text-primary)]">
                  {mod.label}
                </span>
                <Badge>Phase {mod.phase}</Badge>
              </div>
              <p className="mt-1.5 text-[11px] text-[var(--crow-text-muted)]">{mod.description}</p>
              <span className="mt-2 inline-flex items-center gap-1 text-[11px] text-[var(--crow-accent-lavender)]">
                View spec scope <ArrowRight className="h-3 w-3" />
              </span>
            </Link>
          ))}
        </div>
      </Card>
    </div>
  );
}
