import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldCheck, KeyRound, MailCheck, ArrowRight } from 'lucide-react';
import {
  EXAMS,
  LANGUAGES,
  PREPARATION_STAGES,
  SUBJECTS,
} from '../../config/taxonomy';
import { DEV_SEED_USERS } from '../../data/devSeeds';
import { useAuth } from '../../context/AuthContext';
import { CrowLogo } from '../../components/brand/CrowLogo';
import { Alert, Badge, Button, Card, Input, Select } from '../../components/ui/Primitives';

export function LoginPage() {
  const { login, loginAsDevSample, signInWithGoogle, verifyEmail, backendStatus, authError } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  // Verification inline recovery when user tries to log in before verifying
  const [pendingVerifyEmail, setPendingVerifyEmail] = useState('');
  const [verifyCode, setVerifyCode] = useState('');
  const [devCodeHint, setDevCodeHint] = useState('');

  const next = searchParams.get('next');
  const redirectTo = /^\/[a-z0-9/-]*$/i.test(next) && !next.startsWith('//') ? next : '/';

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const session = await login({ email, password });
      if (session?.user && !session.user.onboardingCompleted) {
        navigate('/onboarding');
      } else {
        navigate(redirectTo);
      }
    } catch (err) {
      if (err.code === 'EMAIL_NOT_VERIFIED') {
        if (backendStatus.isLiveBackend) {
          setError('Open the confirmation link in your email, then sign in again.');
          return;
        }
        setPendingVerifyEmail(email);
        setDevCodeHint(err.devVerificationCode || '');
      }
      setError(err.message || 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await verifyEmail({ email: pendingVerifyEmail, code: verifyCode });
      navigate('/onboarding');
    } catch (err) {
      setError(err.message || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDevSample(sampleId) {
    setError('');
    setLoading(true);
    try {
      await loginAsDevSample(sampleId);
      navigate(redirectTo);
    } catch (err) {
      setError(err.message || 'Failed to load sample session.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--crow-bg-main)] px-4 py-10 flex items-center justify-center">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 space-y-4">
          <CrowLogo size="lg" showWordmark showTagline />
          <div className="flex flex-wrap gap-4 text-sm"><Link to="/information/privacy">Privacy</Link><Link to="/information/terms">Terms</Link><Link to="/information/support">Support</Link></div>
          <p className="text-sm text-[var(--crow-text-secondary)]">
            A calm, preparation-first ecosystem connecting Indian competitive examination aspirants,
            peer educators, and verified coaching institutes.
          </p>

          <Alert tone={backendStatus.isLiveBackend ? 'success' : 'info'} title="Environment Mode">
            {backendStatus.label}
          </Alert>

          {authError && <Alert tone="error">{authError}</Alert>}
          {import.meta.env.DEV && !backendStatus.isLiveBackend && (
            <Card padding="p-4" className="space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[var(--crow-text-primary)]">
                  Local Dev Sample Accounts
                </p>
                <Badge tone="warning">Fictional Seeds</Badge>
              </div>
              <p className="text-[11px] text-[var(--crow-text-secondary)]">
                Switch directly into any Phase 1 role to inspect RBAC, privacy modes, and dashboards:
              </p>
              <div className="space-y-1.5">
                {DEV_SEED_USERS.map((sample) => (
                  <button
                    key={sample.id}
                    type="button"
                    disabled={loading}
                    onClick={() => handleDevSample(sample.id)}
                    className="flex w-full items-center justify-between rounded-md border border-[var(--crow-border)] bg-[var(--crow-bg-main)] px-3 py-2 text-left text-xs hover:border-[var(--crow-accent)] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[var(--crow-text-primary)] truncate">
                        {sample.fullName}
                      </p>
                      <p className="text-[11px] text-[var(--crow-text-muted)]">
                        {sample.roles.join(' · ')}
                      </p>
                    </div>
                    <ArrowRight className="h-3.5 w-3.5 text-[var(--crow-accent-lavender)] shrink-0" />
                  </button>
                ))}
              </div>
            </Card>
          )}
        </div>

        <Card className="lg:col-span-7 space-y-5">
          <div>
            <h1 className="text-xl font-bold text-[var(--crow-text-primary)]">
              {pendingVerifyEmail ? 'Verify your email' : 'Sign in to CROW'}
            </h1>
            <p className="mt-1 text-xs text-[var(--crow-text-secondary)]">
              {pendingVerifyEmail
                ? `Enter the verification code for ${pendingVerifyEmail}.`
                : 'Access your personal preparation workspace, Creator Space, or Academy Dashboard.'}
            </p>
          </div>

          {error && <Alert tone="error">{error}</Alert>}

          {pendingVerifyEmail ? (
            <form onSubmit={handleVerify} className="space-y-4">
              {devCodeHint && (
                <Alert tone="info" title="Local Development Verification Code">
                  Use code <strong className="text-[var(--crow-text-primary)]">{devCodeHint}</strong>{' '}
                  to complete verification in Dev Adapter mode.
                </Alert>
              )}
              <Input
                id="verify-code"
                label="Verification Code"
                value={verifyCode}
                onChange={(e) => setVerifyCode(e.target.value)}
                placeholder={devCodeHint?.length === 6 ? '6-digit code' : '8-digit code'}
                required
              />
              <div className="flex items-center gap-2">
                <Button type="submit" loading={loading}>
                  Verify & Continue
                </Button>
                <Button
                  variant="ghost"
                  onClick={() => {
                    setPendingVerifyEmail('');
                    setError('');
                  }}
                >
                  Back to Login
                </Button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <Input
                id="login-email"
                label="Email Address"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
              <Input
                id="login-password"
                label="Password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                required
              />

              <div className="flex items-center justify-between text-xs">
                <Link
                  to="/reset-password"
                  className="text-[var(--crow-accent-lavender)] hover:underline"
                >
                  Forgot password?
                </Link>
                <Link
                  to="/register"
                  className="text-[var(--crow-accent-lavender)] hover:underline"
                >
                  Create an account
                </Link>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <Button type="submit" loading={loading} className="flex-1">
                  Sign in
                </Button>
                <Button
                  variant="secondary"
                  disabled={!backendStatus.isGoogleAuthEnabled}
                  onClick={() => signInWithGoogle().catch((e) => setError(e.message))}
                  title={
                    backendStatus.isGoogleAuthEnabled
                      ? 'Continue with Google'
                      : 'Google OAuth requires Supabase Google provider configuration'
                  }
                >
                  {backendStatus.isGoogleAuthEnabled
                    ? 'Continue with Google'
                    : 'Google Sign-In (Unconfigured)'}
                </Button>
              </div>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { register, verifyEmail, backendStatus } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState('form'); // 'form' | 'verify'
  const [code, setCode] = useState('');
  const [devCodeHint, setDevCodeHint] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleRegister(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await register({ email, password, fullName });
      if (res.requiresVerification) {
        setPassword('');
        setDevCodeHint(res.devVerificationCode || '');
        setStep('verify');
      } else {
        navigate('/onboarding');
      }
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await verifyEmail({ email, code });
      navigate('/onboarding');
    } catch (err) {
      setError(err.message || 'Verification failed.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--crow-bg-main)] px-4 py-10 flex items-center justify-center">
      <Card className="w-full max-w-md space-y-5">
        <CrowLogo size="md" showWordmark showTagline />
        <div>
          <h1 className="text-xl font-bold text-[var(--crow-text-primary)]">
            {step === 'form' ? 'Create your CROW account' : 'Verify your email address'}
          </h1>
          <p className="mt-1 text-xs text-[var(--crow-text-secondary)]">
            {step === 'form'
              ? 'One account lets you prepare as a student and optionally teach as an Individual Creator.'
              : backendStatus.isLiveBackend
                ? `Check the inbox for ${email}.`
                : 'Enter the development verification code below.'}
          </p>
        </div>

        {error && <Alert tone="error">{error}</Alert>}

        {step === 'form' ? (
          <form onSubmit={handleRegister} className="space-y-4">
            <Input
              id="reg-name"
              label="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Ananya Sharma"
              required
            />
            <Input
              id="reg-email"
              label="Email Address"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
            />
            <Input
              id="reg-password"
              minLength={8}
              label="Password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              required
            />
            <Button type="submit" loading={loading} className="w-full">
              Register & Verify Email
            </Button>
            <p className="text-center text-xs text-[var(--crow-text-secondary)]">
              Already have an account?{' '}
              <Link to="/login" className="text-[var(--crow-accent-lavender)] hover:underline">
                Sign in
              </Link>
            </p>
          </form>
        ) : backendStatus.isLiveBackend ? (
          <div className="space-y-4" role="status">
            <Alert tone="info" title="Confirm your email address">
              Open the confirmation link in your email on this device to continue to CROW.
              If you don’t see it, check your spam folder.
            </Alert>
            <Link to="/login" className="text-sm text-[var(--crow-accent)] hover:underline">
              Already confirmed? Sign in
            </Link>
          </div>
        ) : (
          <form onSubmit={handleVerify} className="space-y-4">
            {devCodeHint && (
              <Alert tone="info" title="Development Email Verification">
                Verification code: <strong className="text-[var(--crow-text-primary)]">{devCodeHint}</strong>
              </Alert>
            )}
            <Input
              id="reg-verify-code"
              label="Verification Code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="8-digit code"
              required
            />
            <Button type="submit" loading={loading} className="w-full">
              <MailCheck className="h-4 w-4" />
              Verify Email & Start Onboarding
            </Button>
          </form>
        )}
      </Card>
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const invalidLink = params.has('error') || new URLSearchParams(window.location.hash.slice(1)).has('error');
  const { requestPasswordReset, completePasswordReset, backendStatus, recoveryUserId, authError, user } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState('request'); // 'request' | 'confirm'
  const [devTokenHint, setDevTokenHint] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleRequest(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await requestPasswordReset(email);
      setDevTokenHint(res.devResetToken || '');
      setMessage('If this email is registered, a password reset instruction has been issued.');
      if (!backendStatus.isLiveBackend) setStep('confirm');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await completePasswordReset({ email, token, newPassword });
      navigate('/login');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--crow-bg-main)] px-4 py-10 flex items-center justify-center">
      <Card className="w-full max-w-md space-y-5">
        <CrowLogo size="md" showWordmark />
        <div>
          <h1 className="text-xl font-bold text-[var(--crow-text-primary)]">Reset Password</h1>
          <p className="mt-1 text-xs text-[var(--crow-text-secondary)]">
            Recover access to your CROW preparation account.
          </p>
        </div>

        {(error || authError || invalidLink) && <Alert tone="error">{error || authError || 'Recovery link unavailable. Request a new link.'}</Alert>}
        {message && <Alert tone="info">{message}</Alert>}

        {(backendStatus.isLiveBackend ? !recoveryUserId || user?.id !== recoveryUserId : step === 'request') ? (
          <form onSubmit={handleRequest} className="space-y-4">
            <Input
              id="reset-email"
              label="Registered Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
            <Button type="submit" loading={loading} className="w-full">
              <KeyRound className="h-4 w-4" />
              Request Password Reset
            </Button>
          </form>
        ) : (
          <form onSubmit={handleConfirm} className="space-y-4">
            {!backendStatus.isLiveBackend && devTokenHint && (
              <Alert tone="info" title="Local Development Reset Token">
                Token: <strong className="text-[var(--crow-text-primary)]">{devTokenHint}</strong>
              </Alert>
            )}
            {!backendStatus.isLiveBackend && (
              <Input
                id="reset-token"
                label="Reset Token"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                required
              />
            )}
            <Input
              id="reset-new-password"
              label="New Password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              required
            />
            <Button type="submit" loading={loading} className="w-full">
              Update Password
            </Button>
          </form>
        )}

        <p className="text-center text-xs">
          <Link to="/login" className="text-[var(--crow-accent-lavender)] hover:underline">
            Back to Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}

export function StudentOnboardingPage() {
  const { user, updateProfile } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [avatarUrl, setAvatarUrl] = useState(user?.avatarUrl || '');
  const [targetExamSlugs, setTargetExamSlugs] = useState(user?.targetExamSlugs || ['rrb-je']);
  const [targetSubjectSlugs, setTargetSubjectSlugs] = useState(
    user?.targetSubjectSlugs || ['network-theory']
  );
  const [preferredLanguages, setPreferredLanguages] = useState(
    user?.preferredLanguages || ['en']
  );
  const [preparationStage, setPreparationStage] = useState(
    user?.preparationStage || 'foundation'
  );
  const [targetExamDate, setTargetExamDate] = useState(user?.targetExamDate || '');
  const [privacyLevel, setPrivacyLevel] = useState(user?.privacyLevel || 'private');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function toggleArrayItem(list, setList, value) {
    setList((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!fullName.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (targetExamSlugs.length === 0) {
      setError('Select at least one target examination (you can explore others anytime).');
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        fullName: fullName.trim(),
        avatarUrl: avatarUrl.trim(),
        targetExamSlugs,
        targetSubjectSlugs,
        preferredLanguages: preferredLanguages.length ? preferredLanguages : ['en'],
        preparationStage,
        targetExamDate,
        privacyLevel,
        onboardingCompleted: true,
      });
      navigate('/');
    } catch (err) {
      setError(err.message || 'Failed to save onboarding preferences.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[var(--crow-text-primary)]">
            Student Onboarding & Preparation Profile
          </h1>
          <p className="mt-1 text-sm text-[var(--crow-text-secondary)]">
            Personalize your CROW workspace. Financial onboarding is kept completely separate.
          </p>
        </div>
        <Badge tone="accent">
          <ShieldCheck className="h-3.5 w-3.5" />
          Privacy First
        </Badge>
      </div>

      {error && <Alert tone="error">{error}</Alert>}

      <form onSubmit={handleSubmit} className="space-y-5">
        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-[var(--crow-text-primary)]">Identity</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              id="onboard-name"
              label="Full Name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              required
            />
            <Input
              id="onboard-avatar"
              label="Profile Picture URL (Optional)"
              value={avatarUrl}
              onChange={(e) => setAvatarUrl(e.target.value)}
              placeholder="https://..."
            />
          </div>
        </Card>

        <Card className="space-y-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--crow-text-primary)]">
              Target Examinations
            </h2>
            <p className="text-xs text-[var(--crow-text-muted)]">
              Select the examinations you are preparing for. You can always browse other categories on Home.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {EXAMS.map((exam) => {
              const selected = targetExamSlugs.includes(exam.slug);
              return (
                <button
                  key={exam.slug}
                  type="button"
                  onClick={() => toggleArrayItem(targetExamSlugs, setTargetExamSlugs, exam.slug)}
                  aria-pressed={selected}
                  className={`rounded-md border px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--crow-accent)] bg-[var(--crow-accent-subtle)] text-[var(--crow-text-primary)] font-semibold'
                      : 'border-[var(--crow-border)] bg-[var(--crow-bg-main)] text-[var(--crow-text-secondary)] hover:border-[var(--crow-border-strong)]'
                  }`}
                >
                  <div>{exam.name}</div>
                  <div className="text-[11px] text-[var(--crow-text-muted)] font-normal">
                    {exam.isTechnical ? 'Technical' : 'Non-Technical'}
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-[var(--crow-text-primary)]">
            Priority Subjects & Teaching Languages
          </h2>
          <div className="flex flex-wrap gap-2">
            {SUBJECTS.map((subj) => {
              const selected = targetSubjectSlugs.includes(subj.slug);
              return (
                <button
                  key={subj.slug}
                  type="button"
                  onClick={() =>
                    toggleArrayItem(targetSubjectSlugs, setTargetSubjectSlugs, subj.slug)
                  }
                  aria-pressed={selected}
                  className={`rounded-md border px-2.5 py-1.5 text-xs transition-colors cursor-pointer ${
                    selected
                      ? 'border-[var(--crow-accent)] bg-[var(--crow-accent-subtle)] text-[var(--crow-accent-lavender)] font-medium'
                      : 'border-[var(--crow-border)] bg-[var(--crow-bg-main)] text-[var(--crow-text-secondary)]'
                  }`}
                >
                  {subj.name}
                </button>
              );
            })}
          </div>

          <div className="pt-2">
            <p className="mb-2 text-xs font-medium text-[var(--crow-text-secondary)]">
              Preferred Teaching Languages
            </p>
            <div className="flex flex-wrap gap-2">
              {LANGUAGES.map((lang) => {
                const selected = preferredLanguages.includes(lang.code);
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() =>
                      toggleArrayItem(preferredLanguages, setPreferredLanguages, lang.code)
                    }
                    aria-pressed={selected}
                    className={`rounded-md border px-2.5 py-1 text-xs cursor-pointer ${
                      selected
                        ? 'border-[var(--crow-accent)] bg-[var(--crow-accent-subtle)] text-[var(--crow-accent-lavender)] font-medium'
                        : 'border-[var(--crow-border)] bg-[var(--crow-bg-main)] text-[var(--crow-text-secondary)]'
                    }`}
                  >
                    {lang.name} ({lang.nativeName})
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-sm font-semibold text-[var(--crow-text-primary)]">
            Stage, Target Date & Privacy
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Select
              id="onboard-stage"
              label="Preparation Stage"
              value={preparationStage}
              onChange={(e) => setPreparationStage(e.target.value)}
              options={PREPARATION_STAGES.map((s) => ({ value: s.id, label: s.label }))}
            />
            <Input
              id="onboard-date"
              label="Optional Target Exam Date"
              type="date"
              value={targetExamDate}
              onChange={(e) => setTargetExamDate(e.target.value)}
            />
            <Select
              id="onboard-privacy"
              label="Preparation Privacy"
              value={privacyLevel}
              onChange={(e) => setPrivacyLevel(e.target.value)}
              options={[
                { value: 'private', label: 'Private (Recommended)' },
                { value: 'selective', label: 'Selective (Shared milestones)' },
                { value: 'public', label: 'Public profile visible' },
              ]}
            />
          </div>
        </Card>

        <div className="flex justify-end gap-3">
          <Button variant="secondary" onClick={() => navigate('/')}>
            Cancel
          </Button>
          <Button type="submit" loading={saving}>
            Save Preparation Profile
          </Button>
        </div>
      </form>
    </div>
  );
}
