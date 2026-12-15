import { useEffect, useState } from 'react';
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
    });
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
                Selectively share tasks marked public on your Creator Profile while keeping private notes hidden.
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
  const { user, hasRole } = useAuth();
  const navigate = useNavigate();

  const [creator, setCreator] = useState(null);
  const [prepData, setPrepData] = useState({ tasks: [], targets: [] });
  const [loading, setLoading] = useState(true);
  const [modeSaving, setModeSaving] = useState(false);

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
      } finally {
        setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [user?.id]);

  if (loading) return <LoadingState label="Loading Creator Space..." />;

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
    try {
      await updateCreatorPreparationMode(user.id, nextMode);
      setCreator((prev) => ({ ...prev, preparationMode: nextMode }));
    } finally {
      setModeSaving(false);
    }
  }

  const completedTasks = prepData.tasks.filter((t) => t.status === 'completed');
  const pendingTasks = prepData.tasks.filter((t) => t.status !== 'completed');
  const recordedMinutes = prepData.tasks.reduce((sum, t) => sum + (t.recordedMinutes || 0), 0);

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
            Preparation-first creator workspace. Your personal study sits at the center—not business analytics.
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
              Separate Analytics
            </Button>
          </Link>
        </div>
      </div>

      <Alert
        tone={creator.preparationMode === 'private' ? 'info' : 'success'}
        title={
          creator.preparationMode === 'private'
            ? 'Private Preparation Mode Active'
            : 'Public Preparation Mode Active'
        }
      >
        {creator.preparationMode === 'private'
          ? 'Your personal tasks, study durations, and notes are hidden from all external viewers by backend privacy policy.'
          : 'Only tasks you explicitly mark as shareable are visible on your public profile; private notes stay protected.'}
      </Alert>

      {/* Primary Creator Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Today's Preparation */}
        <Card className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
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

          <div className="grid grid-cols-3 gap-3 text-xs">
            <div className="rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] p-3">
              <p className="text-[var(--crow-text-muted)]">Completed</p>
              <p className="mt-1 text-base font-semibold text-[var(--crow-success)]">
                {completedTasks.length} tasks
              </p>
            </div>
            <div className="rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] p-3">
              <p className="text-[var(--crow-text-muted)]">Pending</p>
              <p className="mt-1 text-base font-semibold text-[var(--crow-text-primary)]">
                {pendingTasks.length} tasks
              </p>
            </div>
            <div className="rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] p-3">
              <p className="text-[var(--crow-text-muted)]">Recorded Duration</p>
              <p className="mt-1 text-base font-semibold text-[var(--crow-accent-lavender)]">
                {recordedMinutes} min
              </p>
            </div>
          </div>

          <div className="space-y-2">
            {prepData.tasks.length === 0 ? (
              <EmptyState
                title="No tasks logged today"
                description="Add today’s topics in My Preparation to organize your study session."
              />
            ) : (
              prepData.tasks.map((task) => (
                <div
                  key={task.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--crow-text-primary)] truncate">
                      {task.title}
                    </p>
                    <p className="text-[11px] text-[var(--crow-text-muted)]">
                      {getSubjectBySlug(task.subjectSlug)?.name} · {task.recordedMinutes}/
                      {task.plannedMinutes} min
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Badge tone={task.isPublic && creator.preparationMode === 'public' ? 'accent' : 'neutral'}>
                      {task.isPublic && creator.preparationMode === 'public' ? 'Public' : 'Private'}
                    </Badge>
                    <Badge tone={task.status === 'completed' ? 'success' : 'neutral'}>
                      {task.status}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        {/* Right Column: Calendar Preview + Create & Share */}
        <div className="lg:col-span-5 space-y-5">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[var(--crow-accent-lavender)]" />
                <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
                  Preparation Calendar Preview
                </h2>
              </div>
              <Badge>Full Calendar: Phase 2</Badge>
            </div>
            <p className="text-xs text-[var(--crow-text-secondary)]">
              Today ({new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}):{' '}
              {prepData.targets.length} active upcoming milestone(s).
            </p>
            {prepData.targets.slice(0, 3).map((tg) => (
              <div
                key={tg.id}
                className="rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] px-3 py-2 text-xs"
              >
                <p className="font-medium text-[var(--crow-text-primary)]">{tg.title}</p>
                <p className="text-[11px] text-[var(--crow-text-muted)]">Target: {tg.targetDate}</p>
              </div>
            ))}
          </Card>

          <Card className="space-y-3">
            <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
              Create & Share
            </h2>
            <div className="space-y-2 text-xs">
              <Link
                to="/creator/onboarding"
                className="flex items-center justify-between rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] px-3 py-2 hover:border-[var(--crow-accent)]"
              >
                <span>Edit Creator Bio & Expertise</span>
                <Badge tone="accent">Active</Badge>
              </Link>
              <div className="flex items-center justify-between rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)]/50 px-3 py-2 text-[var(--crow-text-muted)]">
                <span>Publish Roadmap / Timetable</span>
                <span>Phase 2</span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)]/50 px-3 py-2 text-[var(--crow-text-muted)]">
                <span>Publish Daily Briefing (~2m video)</span>
                <span>Phase 3</span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)]/50 px-3 py-2 text-[var(--crow-text-muted)]">
                <span>Start One-Way Study Room</span>
                <span>Phase 4</span>
              </div>
              <div className="flex items-center justify-between rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)]/50 px-3 py-2 text-[var(--crow-text-muted)]">
                <span>Create Hourly Learning Session</span>
                <span>Phase 5</span>
              </div>
            </div>
          </Card>
        </div>
      </div>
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

      <Alert tone="info" title="Phase 1 Baseline">
        Followers, briefing views, Hourly Learning bookings, resource sales, and Razorpay Route settlements activate across Phases 3–6. No synthetic engagement numbers are fabricated here.
      </Alert>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card>
          <p className="text-xs text-[var(--crow-text-muted)]">Followers & Saved Items</p>
          <p className="mt-1 text-lg font-semibold text-[var(--crow-text-primary)]">Phase 3</p>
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

  useEffect(() => {
    let active = true;
    setLoading(true);
    getCreatorPublicView(handle, user?.id)
      .then((res) => {
        if (active) setData(res);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [handle, user?.id]);

  if (loading) return <LoadingState label="Loading creator profile..." />;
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

        {!preparationVisible ? (
          <Alert tone="info" title="Private Preparation Mode">
            <span className="inline-flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5" />
              This creator teaches in Private Mode. Their personal preparation tasks, durations, and notes are protected and not publicly visible.
            </span>
          </Alert>
        ) : tasks.length === 0 ? (
          <EmptyState
            title="No public preparation tasks shared yet"
            description="Public preparation updates appear here when explicitly shared by the creator."
          />
        ) : (
          <div className="space-y-2">
            {tasks.map((t) => (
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

      <div className="flex items-center gap-2 text-xs text-[var(--crow-text-muted)]">
        <Shield className="h-3.5 w-3.5" />
        <span>
          Follow, Daily Briefings, Roadmaps, Hourly Learning, and Public Q&A connections roll out in Phases 2–5.
        </span>
      </div>
    </div>
  );
}
