import { useEffect, useState } from 'react';
import { useStudyDate } from '../../lib/studyDate';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  BarChart3,
  Calendar,
  Eye,
  EyeOff,
  Lock,
  Plus,
  Shield,
  UserCheck,
} from 'lucide-react';
import {
  EXAMS,
  LANGUAGES,
  SUBJECTS,
  getExamBySlug,
  getLanguageByCode,
  getSubjectBySlug,
} from '../../config/taxonomy';
import { useAuth } from '../../context/AuthContext';
import { PreparationSharing, SharedPreparationExplorer } from './PreparationSharing';
import { CreatorBriefings, ImpactPanel, PublicBriefings } from '../briefings/CreatorBriefings';
import { CreatorLiveRooms } from '../live/LiveRoomsPage';
import { LearningImpact, LearningConnections } from '../learning/HourlyPages';
import {
  activateOrUpdateCreatorProfile,
  getCreatorProfile,
  getCreatorPublicView,
  listPreparationData,
  updateCreatorPreparationMode,
} from '../../lib/dataAdapter';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  LoadingState,
  Textarea,
} from '../../components/ui/Primitives';

export function CreatorOnboardingPage() {
  const { user, refreshSession, hasRole } = useAuth();
  const navigate = useNavigate();

  const [displayHandle, setDisplayHandle] = useState('');
  const [bio, setBio] = useState('');
  const [educationBackground, setEducationBackground] = useState('');
  const [expertiseSubjects, setExpertiseSubjects] = useState(user?.targetSubjectSlugs || []);
  const [examExperience, setExamExperience] = useState('');
  const [teachingLanguages, setTeachingLanguages] = useState(user?.preferredLanguages || ['en']);
  const [preparationInterests, setPreparationInterests] = useState(user?.targetExamSlugs || []);
  const [preparationMode, setPreparationMode] = useState('private');
  const [verificationNotes, setVerificationNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user?.id) return;
    getCreatorProfile(user.id).then((existing) => {
      if (!existing) return;
      setDisplayHandle(existing.displayHandle || '');
      setBio(existing.bio || '');
      setEducationBackground(existing.educationBackground || '');
      setExpertiseSubjects(existing.expertiseSubjects || []);
      setExamExperience(existing.examExperience || '');
      setTeachingLanguages(existing.teachingLanguages || ['en']);
      setPreparationInterests(existing.preparationInterests || []);
      setPreparationMode(existing.preparationMode || 'private');
      setVerificationNotes(existing.verificationNotes || '');
    }).catch(err => setError(err.message));
  }, [user?.id]);

  function toggleItem(setter, value) {
    setter((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await activateOrUpdateCreatorProfile(user.id, {
        fullName: user.fullName,
        displayHandle,
        bio,
        educationBackground,
        expertiseSubjects,
        examExperience,
        teachingLanguages,
        preparationInterests,
        preparationMode,
        verificationNotes,
      });
      await refreshSession();
      navigate('/creator');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Badge tone="accent">Same-Account Role Activation</Badge>
        <h1 className="mt-2 text-2xl font-bold text-[var(--crow-text-primary)]">
          {hasRole('individual_creator')
            ? 'Update Creator Profile'
            : 'Become an Individual Creator on CROW'}
        </h1>
        <p className="mt-1 text-sm text-[var(--crow-text-secondary)]">
          Keep your existing student preparation history while unlocking Creator Space. No separate account required.
        </p>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-[var(--crow-text-primary)]">
            Educator & Aspirant Identity
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="creator-handle"
              label="Public Handle"
              value={displayHandle}
              onChange={(e) => setDisplayHandle(e.target.value)}
              placeholder="e.g. aarav-ee-notes"
            />
            <Input
              id="creator-edu"
              label="Educational Background"
              value={educationBackground}
              onChange={(e) => setEducationBackground(e.target.value)}
              placeholder="e.g. B.Tech Electrical Engineering"
            />
          </div>
          <Textarea
            id="creator-bio"
            label="Biography & Teaching Philosophy"
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="Share your subjects, study style, and how you help peers..."
            required
          />
          <Textarea
            id="creator-exp"
            label="Examination Experience"
            rows={2}
            value={examExperience}
            onChange={(e) => setExamExperience(e.target.value)}
            placeholder="e.g. Cleared SSC JE Prelims 2025; GATE EE rank holder"
          />
        </Card>

        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-[var(--crow-text-primary)]">
            Subject Expertise, Exams & Teaching Languages
          </h2>
          <div>
            <p className="mb-1.5 text-xs text-[var(--crow-text-secondary)]">Subject Expertise</p>
            <div className="flex flex-wrap gap-2">
              {SUBJECTS.map((s) => {
                const active = expertiseSubjects.includes(s.slug);
                return (
                  <button
                    key={s.slug}
                    type="button"
                    onClick={() => toggleItem(setExpertiseSubjects, s.slug)}
                    className={`rounded-md border px-2.5 py-1 text-xs cursor-pointer ${
                      active
                        ? 'border-[var(--crow-accent)] bg-[var(--crow-accent-subtle)] text-[var(--crow-accent-lavender)] font-medium'
                        : 'border-[var(--crow-border)] bg-[var(--crow-bg-main)] text-[var(--crow-text-secondary)]'
                    }`}
                  >
                    {s.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs text-[var(--crow-text-secondary)]">Preparation Interests</p>
            <div className="flex flex-wrap gap-2">
              {EXAMS.map((ex) => {
                const active = preparationInterests.includes(ex.slug);
                return (
                  <button
                    key={ex.slug}
                    type="button"
                    onClick={() => toggleItem(setPreparationInterests, ex.slug)}
                    className={`rounded-md border px-2.5 py-1 text-xs cursor-pointer ${
                      active
                        ? 'border-[var(--crow-accent)] bg-[var(--crow-accent-subtle)] text-[var(--crow-accent-lavender)] font-medium'
                        : 'border-[var(--crow-border)] bg-[var(--crow-bg-main)] text-[var(--crow-text-secondary)]'
                    }`}
                  >
                    {ex.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-1.5 text-xs text-[var(--crow-text-secondary)]">Teaching Languages</p>
            <div className="flex flex-wrap gap-2">
              {LANGUAGES.map((l) => {
                const active = teachingLanguages.includes(l.code);
                return (
                  <button
                    key={l.code}
                    type="button"
                    onClick={() => toggleItem(setTeachingLanguages, l.code)}
                    className={`rounded-md border px-2.5 py-1 text-xs cursor-pointer ${
                      active
                        ? 'border-[var(--crow-accent)] bg-[var(--crow-accent-subtle)] text-[var(--crow-accent-lavender)] font-medium'
                        : 'border-[var(--crow-border)] bg-[var(--crow-bg-main)] text-[var(--crow-text-secondary)]'
                    }`}
                  >
                    {l.name}
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-[var(--crow-text-primary)]">
            Preparation Mode & Optional Verification
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setPreparationMode('private')}
              aria-pressed={preparationMode === 'private'}
              className={`rounded-md border p-3.5 text-left cursor-pointer ${
                preparationMode === 'private'
                  ? 'border-[var(--crow-accent)] bg-[var(--crow-accent-subtle)]'
                  : 'border-[var(--crow-border)] bg-[var(--crow-bg-main)]'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--crow-text-primary)]">
                <EyeOff className="h-4 w-4" />
                Private Mode (Default)
              </div>
              <p className="mt-1 text-[11px] text-[var(--crow-text-secondary)]">
                Teach and publish educational material without exposing your personal study logs or tasks.
              </p>
            </button>

            <button
              type="button"

              onClick={() => setPreparationMode('public')}
              aria-pressed={preparationMode === 'public'}
              className={`rounded-md border p-3.5 text-left cursor-pointer ${
                preparationMode === 'public'
                  ? 'border-[var(--crow-accent)] bg-[var(--crow-accent-subtle)]'
                  : 'border-[var(--crow-border)] bg-[var(--crow-bg-main)]'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-semibold text-[var(--crow-text-primary)]">
                <Eye className="h-4 w-4" />
                Public Mode
              </div>
              <p className="mt-1 text-[11px] text-[var(--crow-text-secondary)]">
                Only selected tasks appear on your profile. Notes remain private.
              </p>
            </button>
          </div>

          <Input
            id="creator-verify-notes"
            label="Optional Verification Reference (Scorecard / Degree / Link)"
            value={verificationNotes}
            onChange={(e) => setVerificationNotes(e.target.value)}
            placeholder="Optional — reviewed separately from financial onboarding"
          />
        </Card>

        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => navigate('/')}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save & Open Creator Space
          </Button>
        </div>
      </form>
    </div>
  );
}

export function CreatorSpacePage() {
  const { user, hasRole, backendStatus } = useAuth();
  const today = useStudyDate();
  const navigate = useNavigate();

  const [creator, setCreator] = useState(null);
  const [prepData, setPrepData] = useState({ tasks: [], targets: [] });
  const [loading, setLoading] = useState(true);
  const [modeSaving, setModeSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    async function load() {
      if (!user?.id) return;
      setLoading(true);
      try {
        const [cp, prep] = await Promise.all([
          getCreatorProfile(user.id),
          listPreparationData(user.id),
        ]);
        if (!active) return;
        setCreator(cp);
        setPrepData(prep);
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user?.id]);

  if (loading) return <LoadingState label="Loading Creator Space..." />;
  if (error && !creator) return <Alert tone="error">{error}</Alert>;

  if (!hasRole('individual_creator') || !creator) {
    return (
      <Card className="max-w-xl mx-auto space-y-4">
        <h1 className="text-lg font-bold text-[var(--crow-text-primary)]">
          Creator Space Not Activated Yet
        </h1>
        <p className="text-sm text-[var(--crow-text-secondary)]">
          Activate the Individual Creator role on your existing Student account to access your
          preparation-first Creator Space.
        </p>
        <Button onClick={() => navigate('/creator/onboarding')}>Activate Creator Role</Button>
      </Card>
    );
  }

  async function handleModeSwitch(nextMode) {
    setModeSaving(true);
    setError('');
    try {
      await updateCreatorPreparationMode(user.id, nextMode);
      setCreator((prev) => ({ ...prev, preparationMode: nextMode }));
    } catch (err) {
      setError(err.message);
    } finally {
      setModeSaving(false);
    }
  }

  const daily = prepData.tasks.filter(t => t.taskDate === today && t.scheduleState !== 'cancelled');
  const upcoming = prepData.targets.filter(t => t.targetDate >= today && t.status === 'active')
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate));
  const completedTasks = daily.filter((t) => t.status === 'completed');
  const pendingTasks = daily.filter((t) => t.status !== 'completed');
  const recordedMinutes = daily.reduce((sum, t) => sum + (t.recordedMinutes || 0), 0);

  return (
    <div className="space-y-6">
      {/* Creator Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-[var(--crow-border)] pb-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-[var(--crow-text-primary)]">Creator Space</h1>
            <Badge tone="accent">@{creator.displayHandle}</Badge>
            <Badge tone={creator.verificationStatus === 'verified' ? 'success' : 'neutral'}>
              {creator.verificationStatus}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[var(--crow-text-secondary)]">
            <Link to="/creator/onboarding" className="underline">Edit bio and expertise</Link>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Preparation visibility mode"
            className="inline-flex rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-secondary)] p-0.5"
          >
            <button
              type="button"
              disabled={modeSaving}
                aria-pressed={creator.preparationMode === 'private'}
              onClick={() => handleModeSwitch('private')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                creator.preparationMode === 'private'
                  ? 'bg-[var(--crow-accent)] text-white'
                  : 'text-[var(--crow-text-secondary)]'
              }`}
            >
              <EyeOff className="h-3.5 w-3.5" />
              Private Mode
            </button>
            <button
              type="button"
              disabled={modeSaving}
                aria-pressed={creator.preparationMode === 'public'}
              onClick={() => handleModeSwitch('public')}
              className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium cursor-pointer ${
                creator.preparationMode === 'public'
                  ? 'bg-[var(--crow-accent)] text-white'
                  : 'text-[var(--crow-text-secondary)]'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              Public Mode
            </button>
          </div>

          <Link to={`/creators/${creator.displayHandle}`}>
            <Button variant="secondary" size="sm">
              View Public Profile
            </Button>
          </Link>
          <Link to="/creator/analytics">
            <Button variant="ghost" size="sm">
              <BarChart3 className="h-3.5 w-3.5" />
              Analytics
            </Button>
          </Link>
        </div>
      </div>

      {error && <Alert tone="error">{error}</Alert>}
      <p className="text-sm text-[var(--crow-text-secondary)]">
        {creator.preparationMode === 'private'
          ? 'Private mode · Your selected tasks are hidden until you switch back to public.'
          : 'Public mode · Only selected tasks appear. Your notes stay private.'}
      </p>

      {/* Primary Creator Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Today's Preparation */}
        <Card className="min-w-0 lg:col-span-7 space-y-4">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
              Today’s Preparation
            </h2>
            <Link to="/preparation?new=1">
              <Button size="sm" variant="secondary">
                <Plus className="h-3.5 w-3.5" />
                Add Study Task
              </Button>
            </Link>
          </div>

            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-[var(--crow-text-secondary)]">
              <span>{completedTasks.length} completed</span>
              <span>{pendingTasks.length} pending</span>
              <strong className="text-[var(--crow-accent-lavender)]">{recordedMinutes} min recorded</strong>
              <span>{daily.reduce((sum, task) => sum + task.plannedMinutes, 0)} min planned</span>
            </div>

          <div className="space-y-2">
            {daily.length === 0 ? (
              <EmptyState
                title="No tasks logged today"
                description="Add today’s topics in My Preparation to organize your study session."
              />
            ) : (
              daily.map((task) => (
                <div
                  key={task.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--crow-text-primary)] break-words">
                      {task.title}
                    </p>
                    <p className="text-[11px] text-[var(--crow-text-muted)]">
                      {getSubjectBySlug(task.subjectSlug)?.name} · {task.recordedMinutes}/
                      {task.plannedMinutes} min
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Badge>{task.isPublic && creator.preparationMode === 'public'
                      ? (backendStatus.isLiveBackend ? 'Marked for sharing' : 'Public preview') : 'Private'}</Badge>
                    <Badge tone={task.status === 'completed' ? 'success' : 'neutral'}>
                      {task.status.replace('_', ' ')}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Right Column: Calendar Preview + Create & Share */}
        <div className="min-w-0 lg:col-span-5 space-y-5">
          <Card className="space-y-3">
            <div className="flex flex-wrap gap-2 items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[var(--crow-accent-lavender)]" />
                <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
                  Preparation Calendar Preview
                </h2>
              </div>
              <Link className="text-sm underline text-[var(--crow-accent-lavender)]" to="/preparation/calendar">Open calendar</Link>
            </div>
            <p className="text-xs text-[var(--crow-text-secondary)]">
              {today} IST · {upcoming.length} upcoming targets
            </p>
            <Link className="text-sm text-[var(--crow-accent-lavender)]" to="/preparation">Manage preparation targets</Link>
            {upcoming.slice(0, 3).map((tg) => (
              <div
                key={tg.id}
                className="rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] px-3 py-2 text-xs"
              >
                <p className="font-medium text-[var(--crow-text-primary)]">{tg.title}</p>
                <p className="text-[11px] text-[var(--crow-text-muted)]">Target: {tg.targetDate}</p>
              </div>
            ))}
          </Card>
        </div>
      </div>

      <PreparationSharing />
      <CreatorBriefings />
      <CreatorLiveRooms />
        <section className="learn-section"><h2>Hourly Learning</h2>
          <Link to="/hourly-learning/new">Create a learning session</Link> · <Link to="/hourly-learning">Manage sessions</Link> · <Link to="/assessments">Assessments</Link>
        </section>
      <details className="border-t border-[var(--crow-border)] pt-4">
        <summary className="cursor-pointer font-semibold">CROW Impact</summary>
        <ImpactPanel />
      </details>
      <section className="border-t border-[var(--crow-border)] pt-5">
        <h2 className="font-semibold">Create & Share</h2>
          <p className="my-2 text-sm"><Link className="underline" to="/market/sell">Manage resource listings</Link> ·
            {' '}<Link className="underline" to="/market/bookings">Manage learning bookings</Link> ·
            {' '}<Link className="underline" to="/market/earnings">Earnings</Link></p>
        <p className="text-xs text-[var(--crow-text-secondary)] mt-1">Publishing and hosting become available in the phases below.</p>
        <ul className="grid gap-x-8 sm:grid-cols-2 xl:grid-cols-3 my-4">
          {[
            ['Daily Briefing', 3], ['Hourly Learning', 5],
              ['Educational resource', 7], ['Roadmap or timetable', 2], ['Group discussion', 5],
          ].map(([name, phase]) => (
            <li key={name} className="flex justify-between items-center py-2 text-sm">
              {name}<Badge>Phase {phase}</Badge>
            </li>
          ))}
        </ul>
        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <details>
            <summary className="cursor-pointer font-semibold">My Content</summary>
            <p className="mt-2">Roadmaps arrive in Phase 2. Briefings, resources and drafts follow in Phase 3.</p>
          </details>
          <details>
            <summary className="cursor-pointer font-semibold">Upcoming teaching</summary>
            <p className="mt-2">Scheduled lessons and group discussions arrive in Phase 5.</p>
          </details>
        </div>
      </section>
    </div>
  );
}

export function CreatorAnalyticsPage() {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between border-b border-[var(--crow-border)] pb-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--crow-text-primary)]">
            Creator Analytics (Separate Destination)
          </h1>
          <p className="mt-1 text-sm text-[var(--crow-text-secondary)]">
            Isolated from Creator Space so follower counts, bookings, and earnings never dominate your preparation.
          </p>
        </div>
        <Link to="/creator">
          <Button variant="secondary" size="sm">
            Back to Creator Space
          </Button>
        </Link>
      </div>

      <ImpactPanel />
        <LearningImpact />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <p className="text-xs text-[var(--crow-text-muted)]">Followers & Saved Items</p>
          <p className="mt-1 text-sm font-semibold text-[var(--crow-text-primary)]">See CROW Impact above</p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--crow-text-muted)]">Hourly Learning & Attendance</p>
          <p className="mt-1 text-lg font-semibold text-[var(--crow-text-primary)]">Phase 5</p>
        </Card>
        <Card>
          <p className="text-xs text-[var(--crow-text-muted)]">Earnings & Settlements (INR)</p>
          <p className="mt-1 text-lg font-semibold text-[var(--crow-text-primary)]">Phase 6</p>
        </Card>
      </div>
    </div>
  );
}

export function CreatorPublicProfilePage() {
  const { handle } = useParams();
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setData(null);
    getCreatorPublicView(handle, user?.id)
      .then((res) => {
        if (active) setData(res);
      })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [handle, user?.id]);

  if (loading) return <LoadingState label="Loading creator profile..." />;
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) {
    return (
      <EmptyState
        title="Creator not found"
        description={`No creator profile matched "@${handle}".`}
      />
    );
  }

  const { creator, isOwner, preparationVisible, tasks } = data;

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-[var(--crow-text-primary)]">
                {creator.fullName}
              </h1>
              <Badge tone="accent">@{creator.displayHandle}</Badge>
              {creator.verificationStatus === 'verified' && (
                <Badge tone="success">
                  <UserCheck className="h-3 w-3" />
                  Verified
                </Badge>
              )}
            </div>
            <p className="mt-2 text-sm text-[var(--crow-text-secondary)]">{creator.bio}</p>
          </div>

          {isOwner && (
            <Link to="/creator">
              <Button size="sm" variant="secondary">
                Manage in Creator Space
              </Button>
            </Link>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-[var(--crow-border)] pt-4 text-xs">
          <div>
            <p className="font-semibold text-[var(--crow-text-secondary)]">Subject Expertise</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {creator.expertiseSubjects.map((s) => (
                <Badge key={s} tone="accent">
                  {getSubjectBySlug(s)?.name || s}
                </Badge>
              ))}
            </div>
          </div>
          <div>
            <p className="font-semibold text-[var(--crow-text-secondary)]">Examination Experience</p>
            <p className="mt-1 text-[var(--crow-text-primary)]">
              {creator.examExperience || 'Not listed'}
            </p>
          </div>
          <div>
            <p className="font-semibold text-[var(--crow-text-secondary)]">Teaching Languages</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {creator.teachingLanguages.map((code) => (
                <Badge key={code}>{getLanguageByCode(code).name}</Badge>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <PublicBriefings handle={handle}/>
      <LearningConnections handle={handle}/>
      {/* Preparation Privacy Enforcement Section */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
            Shared Preparation Log
          </h2>
          <Badge tone={preparationVisible ? 'success' : 'neutral'}>
            {creator.preparationMode === 'public' ? 'Public Mode' : 'Private Mode'}
          </Badge>
        </div>

        {creator.preparationMode === 'private' || !preparationVisible ? (
          <Alert tone="info" title="Private Preparation Mode">
            <Lock className="h-3.5 w-3.5" /> No preparation records are shown here.
          </Alert>
        ) : tasks.length === 0 ? (
          <EmptyState
            title="No public preparation tasks shared yet"
            description="Public preparation updates appear here when explicitly shared by the creator."
          />
        ) : (
          <div className="space-y-2">
            {tasks.filter(t => t.isPublic).map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] px-3.5 py-2.5 text-xs"
              >
                <div>
                  <p className="font-medium text-[var(--crow-text-primary)]">{t.title}</p>
                  <p className="text-[11px] text-[var(--crow-text-muted)]">
                    {getExamBySlug(t.examSlug)?.name} · {getSubjectBySlug(t.subjectSlug)?.name} ·{' '}
                    {t.taskDate}
                  </p>
                </div>
                <Badge tone={t.status === 'completed' ? 'success' : 'neutral'}>{t.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>

      <SharedPreparationExplorer handle={handle} />
      <div className="flex items-center gap-2 text-xs text-[var(--crow-text-muted)]">
        <Shield className="h-3.5 w-3.5" />
        <span>
          Follow, Daily Briefings, Roadmaps, Hourly Learning, and Public Q&A connections roll out in Phases 2–5.
        </span>
      </div>
    </div>
  );
}
