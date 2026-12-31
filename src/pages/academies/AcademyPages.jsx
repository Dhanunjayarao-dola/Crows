import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Building2, CheckCircle2, Plus, ShieldAlert, UserPlus, Users } from 'lucide-react';
import {
  EXAMS,
  LANGUAGES,
  SUBJECTS,
  getExamBySlug,
  getLanguageByCode,
  getSubjectBySlug,
} from '../../config/taxonomy';
import { useAuth } from '../../context/AuthContext';
import { Storefront, CourseDiscovery } from './AcademyEcosystem';
import {
  createInstituteOnboarding,
  getAcademyDashboardForUser,
  getInstituteBySlug,
  getUserAcademyMemberships,
  inviteInstituteFaculty,
  listAcademyInvitations,
  acceptAcademyInvitation,
  listInstitutes,
} from '../../lib/dataAdapter';
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  LoadingState,
  Select,
  Textarea,
} from '../../components/ui/Primitives';

export function AcademiesDiscoveryPage() {
  const { hasRole, refreshSession } = useAuth();
  const [invitations, setInvitations] = useState([]);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  async function accept(id) {
    setError('');
    try {
      await acceptAcademyInvitation(id);
      setInvitations(prev => prev.filter(item => item.id !== id));
      await refreshSession();
      navigate('/academies/dashboard');
    } catch (err) {
      setError(err.message);
    }
  }
  const [institutes, setInstitutes] = useState([]);
  const [examFilter, setExamFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([listInstitutes(), listAcademyInvitations()])
      .then(([items, pending]) => {
        if (active) { setInstitutes(items); setInvitations(pending); }
      })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filtered = examFilter
    ? institutes.filter((i) => i.examCategories.includes(examFilter))
    : institutes;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[var(--crow-border)] pb-5">
        <div>
          <h1 className="text-2xl font-bold text-[var(--crow-text-primary)]">CROW Academies</h1>
          <p className="mt-1 text-sm text-[var(--crow-text-secondary)]">
            Verified coaching institutions, faculty rosters, and examination coverage. Live courses use the shared Unified Live Classroom (Phase 4/5).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/my-courses" className="underline">My Courses</Link>
          {hasRole('platform_admin')&&<Link to="/academy-reviews" className="underline">Verification review</Link>}
          {(hasRole('institute_admin') || hasRole('institute_faculty')) && (
            <Link to="/academies/dashboard">
              <Button variant="secondary" size="sm">
                Academy Dashboard
              </Button>
            </Link>
          )}
          <Link to="/academies/onboarding">
            <Button size="sm">
              <Plus className="h-3.5 w-3.5" />
              Register Institute
            </Button>
          </Link>
        </div>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {invitations.map(item => (
        <Card key={item.id} className="flex flex-wrap gap-3 items-center justify-between text-sm">
          <span>{item.name} · {item.memberRole.replace('institute_', '')} · {item.assignedSubjects.join(', ')}
            {' '}· Expires {new Date(item.expiresAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</span>
          <Button size="sm" onClick={() => accept(item.id)}>Accept invitation</Button>
        </Card>
      ))}
      <div className="flex flex-wrap items-center gap-3">
        <Select
          id="acad-exam-filter"
          value={examFilter}
          onChange={(e) => setExamFilter(e.target.value)}
          options={[
            { value: '', label: 'All Examination Categories' },
            ...EXAMS.map((ex) => ({ value: ex.slug, label: ex.name })),
          ]}
          className="w-64"
        />
      </div>

      {loading ? (
        <LoadingState label="Loading CROW Academies..." />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="No academies match this filter"
          description="Try clearing the exam filter or register an institute."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((inst) => (
            <Card key={inst.id} className="space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
                    {inst.name}
                  </h2>
                  <Badge tone={inst.verificationStatus === 'verified' ? 'success' : 'warning'}>
                    {inst.verificationStatus}
                  </Badge>
                </div>
                <p className="text-xs text-[var(--crow-text-secondary)]">{inst.description}</p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {inst.examCategories.map((slug) => (
                    <Badge key={slug} tone="accent">
                      {getExamBySlug(slug)?.name || slug}
                    </Badge>
                  ))}
                  {inst.teachingLanguages.map((code) => (
                    <Badge key={code}>{getLanguageByCode(code).name}</Badge>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-[var(--crow-border)] flex items-center justify-between text-xs">
                <span className="text-[var(--crow-text-muted)]">Academy storefront</span>
                <Link
                  to={`/academies/${inst.slug}`}
                  className="font-medium text-[var(--crow-accent-lavender)] hover:underline"
                >
                  View Academy Profile
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
      <CourseDiscovery />
    </div>
  );
}

export function AcademyPublicProfilePage() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setError('');
    setLoading(true);
    getInstituteBySlug(slug)
      .then(row => { if (active) setData(row); })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [slug]);

  if (loading) return <LoadingState label="Loading academy profile..." />;
  if (error) return <Alert tone="error">{error}</Alert>;
  if (!data) {
    return (
      <EmptyState
        icon={Building2}
        title="Academy not found"
        description={`No CROW Academy matched "${slug}".`}
      />
    );
  }

  const { institute, faculty } = data;

  return (
    <div className="space-y-6">
      <Storefront institute={institute}/>
      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-2xl font-bold text-[var(--crow-text-primary)]">
                {institute.name}
              </h1>
              <Badge tone={institute.verificationStatus === 'verified' ? 'success' : 'warning'}>
                {institute.verificationStatus}
              </Badge>
            </div>
            <p className="mt-2 text-sm text-[var(--crow-text-secondary)]">
              {institute.description}
            </p>
          </div>
          <Link to="/academies">
            <Button variant="secondary" size="sm">
              All Academies
            </Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-[var(--crow-border)] pt-4 text-xs">
          <div>
            <p className="font-semibold text-[var(--crow-text-secondary)]">Examination Coverage</p>
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {institute.examCategories.map((c) => (
                <Badge key={c} tone="accent">
                  {getExamBySlug(c)?.name || c}
                </Badge>
              ))}
            </div>
          </div>
            {institute.officialEmail && (
          <div>
            <p className="font-semibold text-[var(--crow-text-secondary)]">Official Contact</p>
            <p className="mt-1 text-[var(--crow-text-primary)]">{institute.officialEmail}</p>
            {institute.officialPhone && (
              <p className="text-[var(--crow-text-muted)]">{institute.officialPhone}</p>
            )}
          </div>
            )}
          <div>
            <p className="font-semibold text-[var(--crow-text-secondary)]">Policies</p>
            <p className="mt-1 text-[var(--crow-text-secondary)]">
              {institute.policiesSummary || 'Standard CROW verification & refund terms apply.'}
            </p>
          </div>
        </div>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
          Authorized Faculty & Leadership
        </h2>
        {faculty.length === 0 ? (
          <EmptyState title="No active faculty listed yet" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {faculty.map((f) => (
              <div
                key={f.id}
                className="rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] p-3 text-xs space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-[var(--crow-text-primary)]">
                    {f.fullName}
                  </span>
                  <Badge>{f.memberRole.replace('institute_', '')}</Badge>
                </div>
                {f.qualifications && (
                  <p className="text-[var(--crow-text-secondary)]">{f.qualifications}</p>
                )}
                <div className="flex flex-wrap gap-1">
                  {f.assignedSubjects.map((s) => (
                    <Badge key={s} tone="accent">
                      {getSubjectBySlug(s)?.name || s}
                    </Badge>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Alert tone="info" title="Courses, Batches & Live Classes (Phases 4–5)">
        Full course publishing, student enrolments, assessments, and live classes (using the Unified Live Classroom) launch in Phases 4 and 5.
      </Alert>
    </div>
  );
}

export function AcademyOnboardingPage() {
  const { user, refreshSession } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [officialEmail, setOfficialEmail] = useState(user?.email || '');
  const [officialPhone, setOfficialPhone] = useState('');
  const [description, setDescription] = useState('');
  const [examCategories, setExamCategories] = useState(['rrb-je']);
  const [teachingLanguages, setTeachingLanguages] = useState(['en']);
  const [policiesSummary, setPoliciesSummary] = useState('');
  const [verificationDocName, setVerificationDocName] = useState('');
  const [adminName, setAdminName] = useState(user?.fullName || '');
  const [adminDesignation, setAdminDesignation] = useState('Director / Authorized Administrator');
  const [initialFacultyName, setInitialFacultyName] = useState('');
  const [initialFacultyEmail, setInitialFacultyEmail] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function toggleItem(setter, val) {
    setter((prev) => (prev.includes(val) ? prev.filter((x) => x !== val) : [...prev, val]));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      await createInstituteOnboarding(user.id, {
        name,
        officialEmail,
        officialPhone,
        description,
        examCategories,
        teachingLanguages,
        policiesSummary,
        verificationDocName,
        adminName,
        adminDesignation,
        initialFacultyName,
        initialFacultyEmail,
      });
      await refreshSession();
      navigate('/academies/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <Badge tone="accent">Academy Account Foundation</Badge>
        <h1 className="mt-2 text-2xl font-bold text-[var(--crow-text-primary)]">
          Coaching Institute Onboarding
        </h1>
        <p className="mt-1 text-sm text-[var(--crow-text-secondary)]">
          Register an institution on CROW Academies with authorized administrators and faculty. Financial settlement onboarding stays separate.
        </p>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-[var(--crow-text-primary)]">
            Institute Identity & Contact
          </h2>
          <Input
            id="inst-name"
            label="Institute Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="inst-email"
              label="Official Contact Email"
              type="email"
              value={officialEmail}
              onChange={(e) => setOfficialEmail(e.target.value)}
              required
            />
            <Input
              id="inst-phone"
              label="Official Contact Phone"
              value={officialPhone}
              onChange={(e) => setOfficialPhone(e.target.value)}
            />
          </div>
          <Textarea
            id="inst-desc"
            label="Institute Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
          <Textarea
            id="inst-policies"
            label="Academic & Cancellation Policies Summary"
            rows={2}
            value={policiesSummary}
            onChange={(e) => setPoliciesSummary(e.target.value)}
          />
        </Card>

        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-[var(--crow-text-primary)]">
            Examination Categories & Languages
          </h2>
          <div className="flex flex-wrap gap-2">
            {EXAMS.map((ex) => {
              const active = examCategories.includes(ex.slug);
              return (
                <button
                  key={ex.slug}
                  type="button"
                  onClick={() => toggleItem(setExamCategories, ex.slug)}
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
        </Card>

        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-[var(--crow-text-primary)]">
            Authorized Administrator, Verification & Initial Faculty (Optional)
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="inst-admin-name"
              label="Authorized Administrator Name"
              value={adminName}
              onChange={(e) => setAdminName(e.target.value)}
              required
            />
            <Input
              id="inst-admin-role"
              label="Administrator Designation"
              value={adminDesignation}
              onChange={(e) => setAdminDesignation(e.target.value)}
            />
          </div>
          <Input
            id="inst-doc-name"
            label="Verification Document Reference (Registration / GST / Trust Deed)"
            value={verificationDocName}
            onChange={(e) => setVerificationDocName(e.target.value)}
            placeholder="e.g. institute_registration_2026.pdf (stored as metadata in Phase 1)"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[var(--crow-border)] pt-3">
            <Input
              id="inst-fac-name"
              label="Initial Faculty Name (Optional)"
              value={initialFacultyName}
              onChange={(e) => setInitialFacultyName(e.target.value)}
            />
            <Input
              id="inst-fac-email"
              label="Initial Faculty Email (Optional)"
              type="email"
              value={initialFacultyEmail}
              onChange={(e) => setInitialFacultyEmail(e.target.value)}
            />
          </div>
        </Card>

        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => navigate('/academies')}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Submit Institute Foundation
          </Button>
        </div>
      </form>
    </div>
  );
}

export function AcademyDashboardPage() {
  const { user } = useAuth();
  const [memberships, setMemberships] = useState([]);
  const [selectedInstId, setSelectedInstId] = useState('');
  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Invite form
  const [facName, setFacName] = useState('');
  const [facEmail, setFacEmail] = useState('');
  const [facRole, setFacRole] = useState('institute_faculty');
  const [facSubject, setFacSubject] = useState('network-theory');
  const [facQual, setFacQual] = useState('');

  useEffect(() => {
    if (!user?.id) return;
    setLoading(true);
    getUserAcademyMemberships(user.id)
      .then((list) => {
        setMemberships(list);
        if (list.length > 0) {
          setSelectedInstId(list[0].institute.id);
        }
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id || !selectedInstId) {
      setDashboard(null);
      return;
    }
    let active = true;
    setDashboard(null);
    setError('');
    getAcademyDashboardForUser(user.id, selectedInstId)
      .then(result => { if (active) setDashboard(result); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [user?.id, selectedInstId]);

  async function handleInvite(e) {
    e.preventDefault();
    setError('');
    try {
      const created = await inviteInstituteFaculty(user.id, selectedInstId, {
        fullName: facName,
        email: facEmail,
        memberRole: facRole,
        assignedSubjects: [facSubject],
        qualifications: facQual,
      });
      setDashboard(prev => prev?.institute.id === selectedInstId ? {
        ...prev,
        members: [...prev.members.filter(member => member.status !== 'invited' ||
          member.email !== created.email), created],
      } : prev);
      setFacName('');
      setFacEmail('');
      setFacQual('');
    } catch (err) {
      setError(err.message);
    }
  }

  if (loading) return <LoadingState label="Loading Academy Dashboard..." />;
  if (error && !memberships.length) return <Alert tone="error">{error}</Alert>;

  if (memberships.length === 0) {
    return (
      <EmptyState
        icon={Building2}
        title="No Coaching Institute Membership"
        description="Register a coaching institute or accept a faculty invitation to access Academy Dashboard."
        action={
          <Link to="/academies/onboarding">
            <Button size="sm">Register Coaching Institute</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[var(--crow-border)] pb-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--crow-text-primary)]">Academy Dashboard</h1>
          <p className="mt-1 text-sm text-[var(--crow-text-secondary)]">
            Least-privilege institute administration and faculty assignment foundation.
          </p>
          <Link className="text-sm underline" to="/market/sell">Marketplace listings</Link> ·
          {' '}<Link className="text-sm underline" to="/market/earnings">Academy earnings</Link>
        </div>

        {memberships.length > 1 && (
          <Select
            id="acad-select"
            value={selectedInstId}
            onChange={(e) => setSelectedInstId(e.target.value)}
            options={memberships.map((m) => ({
              value: m.institute.id,
              label: `${m.institute.name} (${m.memberRole})`,
            }))}
          />
        )}
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      {dashboard?.institute.id === selectedInstId && (
        <Link className="underline" to={'/academy-workspace/'+selectedInstId}>Open academy workspace</Link>
      )}
      {dashboard?.institute.id === selectedInstId && (
        <>
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-[var(--crow-text-primary)]">
                  {dashboard.institute.name}
                </h2>
                <p className="text-xs text-[var(--crow-text-secondary)]">
                  {dashboard.institute.officialEmail}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Badge tone="accent">
                  Your Role: {dashboard.viewerRole.replace('institute_', 'Institute ')}
                </Badge>
                <Badge
                  tone={dashboard.institute.verificationStatus === 'verified' ? 'success' : 'warning'}
                >
                  Verification: {dashboard.institute.verificationStatus}
                </Badge>
              </div>
            </div>

            {!dashboard.canManageInstitute && (
              <Alert tone="info" title="Faculty Least-Privilege Scope">
                As Institute Faculty, you see only your assigned subjects and batches. Institute settings and member invitations require Institute Administrator authorization.
              </Alert>
            )}
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7 space-y-3">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[var(--crow-accent-lavender)]" />
                <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
                  {dashboard.canManageInstitute
                    ? 'Authorized Faculty & Administrators'
                    : 'Your Assigned Faculty Scope'}
                </h2>
              </div>

              <div className="space-y-2.5">
                {dashboard.members.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] p-3 text-xs space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[var(--crow-text-primary)]">
                        {m.fullName}
                      </span>
                      <div className="flex gap-1.5">
                        <Badge tone="accent">{m.memberRole}</Badge>
                        <Badge tone={m.status === 'active' ? 'success' : 'warning'}>
                          {m.status}
                        </Badge>
                      </div>
                    </div>
                    <p className="text-[var(--crow-text-muted)]">
                      {m.email} {m.qualifications ? `· ${m.qualifications}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {m.assignedSubjects.map((s) => (
                        <Badge key={s}>{getSubjectBySlug(s)?.name || s}</Badge>
                      ))}
                      {m.assignedBatches.map((b) => (
                        <Badge key={b}>Batch: {b}</Badge>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="lg:col-span-5 space-y-4">
              {dashboard.canManageInstitute ? (
                <>
                  <div className="flex items-center gap-2">
                    <UserPlus className="h-4 w-4 text-[var(--crow-accent-lavender)]" />
                    <h2 className="text-base font-semibold text-[var(--crow-text-primary)]">
                      Invite Faculty or Admin
                    </h2>
                  </div>
                  <form onSubmit={handleInvite} className="space-y-3">
                    <Input
                      id="invite-fac-name"
                      label="Full Name"
                      value={facName}
                      onChange={(e) => setFacName(e.target.value)}
                      required
                    />
                    <Input
                      id="invite-fac-email"
                      label="Email Address"
                      type="email"
                      value={facEmail}
                      onChange={(e) => setFacEmail(e.target.value)}
                      required
                    />
                    <Select
                      id="invite-fac-role"
                      label="Least-Privilege Role"
                      value={facRole}
                      onChange={(e) => setFacRole(e.target.value)}
                      options={[
                        { value: 'institute_faculty', label: 'Institute Faculty (Scoped)' },
                        { value: 'institute_admin', label: 'Institute Administrator' },
                      ]}
                    />
                    <Select
                      id="invite-fac-subject"
                      label="Assigned Subject"
                      value={facSubject}
                      onChange={(e) => setFacSubject(e.target.value)}
                      options={SUBJECTS.map((s) => ({ value: s.slug, label: s.name }))}
                    />
                    <Input
                      id="invite-fac-qual"
                      label="Qualifications"
                      value={facQual}
                      onChange={(e) => setFacQual(e.target.value)}
                      placeholder="e.g. M.Tech, 5 yrs experience"
                    />
                    <Button type="submit" size="sm" className="w-full">
                      Create in-app invitation
                    </Button>
                  </form>
                    <p className="text-xs">The recipient can accept in CROW Academies with their verified email within seven days.</p>
                </>
              ) : (
                <div className="space-y-2 text-xs text-[var(--crow-text-secondary)]">
                  <div className="flex items-center gap-2 font-semibold text-[var(--crow-text-primary)]">
                    <ShieldAlert className="h-4 w-4 text-[var(--crow-warning)]" />
                    Restricted Admin Controls
                  </div>
                  <p>
                    Inviting faculty, updating institute verification documents, and managing billing belong strictly to Institute Administrators.
                  </p>
                  <p className="flex items-center gap-1.5 text-[var(--crow-success)] pt-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Unified Live Classroom access for assigned batches arrives in Phase 4/5.
                  </p>
                </div>
              )}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
