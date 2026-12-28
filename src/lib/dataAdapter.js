import { supabase, isDevelopment, isSupabaseConfigured, isGoogleAuthConfigured } from './supabase';
import { query, rpc, creatorView } from './database';
import {
  DEV_SEED_USERS,
  DEV_SEED_CREATORS,
  DEV_SEED_INSTITUTES,
  DEV_SEED_INSTITUTE_MEMBERS,
  DEV_SEED_TARGETS,
  DEV_SEED_NOTIFICATIONS,
  buildSeedTasks,
} from '../data/devSeeds';
import { studyDate as getTodayIsoDate } from './studyDate';
import { DEV_BRIEFINGS } from '../data/devBriefings';
import { EXAMS, SUBJECTS, LANGUAGES } from '../config/taxonomy';
import { localWorkspace, localChange } from './preparation/localEngine';

export function listBriefingPreviews() {
  if (!import.meta.env.DEV || !isDevelopment) return [];
  return DEV_BRIEFINGS.map(item => ({
    ...item, creator: DEV_SEED_CREATORS.find(c => c.displayHandle === item.handle),
  }));
}

const DEV_DB_KEY = 'crow_dev_db_v1';
const DEV_SESSION_KEY = 'crow_dev_session_v1';

function hashPasswordDev(raw) {
  // Deterministic non-plaintext digest for local dev adapter only
  let hash = 5381;
  const salted = `crow_dev_salt:${raw}`;
  for (let i = 0; i < salted.length; i += 1) {
    hash = (hash * 33) ^ salted.charCodeAt(i);
  }
  return `devhash_${(hash >>> 0).toString(16)}`;
}

function createInitialDevDb() {
  if (!import.meta.env.DEV || !isDevelopment) throw new Error('Development data disabled.');
  const todayStr = getTodayIsoDate();
  const passwords = {};
  for (const u of DEV_SEED_USERS) {
    passwords[u.email.toLowerCase()] = hashPasswordDev('CrowDev123!');
  }

  return {
    version: 1,
    users: structuredClone(DEV_SEED_USERS),
    passwords,
    verificationTokens: {},
    resetTokens: {},
    creators: structuredClone(DEV_SEED_CREATORS),
    institutes: structuredClone(DEV_SEED_INSTITUTES),
    instituteMembers: structuredClone(DEV_SEED_INSTITUTE_MEMBERS),
    tasks: buildSeedTasks(todayStr),
    targets: structuredClone(DEV_SEED_TARGETS),
    notifications: structuredClone(DEV_SEED_NOTIFICATIONS),
  };
}

function loadDevDb() {
  if (!isDevelopment) throw new Error('Development data disabled.');
  try {
    const raw = localStorage.getItem(DEV_DB_KEY);
    if (!raw) {
      const init = createInitialDevDb();
      localStorage.setItem(DEV_DB_KEY, JSON.stringify(init));
      // Fictional sample consent is explicit and applies only to a fresh dev database.
      if (!localStorage.getItem('crow_study_v1')) localStorage.setItem('crow_study_v1', JSON.stringify({
        'dev-user-creator-1': { sessions: [], intervals: [], manual: [], diary: [], documents: [], reading: [], marks: [],
          share: { enabled: true }, shareDays: [], shareTasks: ['dev-task-3'], shareTopics: [] },
      }));
      return init;
    }
    return JSON.parse(raw);
  } catch {
    throw new Error('Cannot read development records. Existing data was left intact.');
  }
}

function saveDevDb(db) {
  localStorage.setItem(DEV_DB_KEY, JSON.stringify(db));
}

// The calendar, Creator Space and existing task lists share the same records.
export async function getPreparationWorkspace(userId, firstDay, lastDay) {
  if (!userId) throw new Error('Authentication required.');
  if (isSupabaseConfigured && supabase) {
    return rpc('crow_preparation_workspace', { first_day: firstDay, last_day: lastDay });
  }
  if (!isDevelopment) throw new Error('Preparation backend unavailable.');
  const db = loadDevDb();
  if (!db.users.some(u => u.id === userId && (!u.accountStatus || u.accountStatus === 'active'))) {
    throw new Error('Account access unavailable.');
  }
  return localWorkspace(db, userId, firstDay, lastDay);
}

export async function changePreparationWorkspace(userId, action, payload) {
  if (!userId) throw new Error('Authentication required.');
  if (isSupabaseConfigured && supabase) {
    return rpc('crow_preparation_change', { action, payload });
  }
  if (!isDevelopment) throw new Error('Preparation backend unavailable.');
  const db = loadDevDb();
  const result = localChange(db, userId, action, payload);
  saveDevDb(db);
  return result;
}

function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName || '',
    avatarUrl: user.avatarUrl || '',
    preferredLanguages: user.preferredLanguages || ['en'],
    targetExamSlugs: user.targetExamSlugs || [],
    targetSubjectSlugs: user.targetSubjectSlugs || [],
    preparationStage: user.preparationStage || 'foundation',
    targetExamDate: user.targetExamDate || '',
    privacyLevel: user.privacyLevel || 'private',
    onboardingCompleted: Boolean(user.onboardingCompleted),
    emailVerified: Boolean(user.emailVerified),
    roles: Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : ['student'],
    accountStatus: user.accountStatus || 'active',
  };
}

function slugify(input) {
  return String(input || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `item-${Date.now()}`;
}

export function getBackendStatus() {
  return {
    mode: isSupabaseConfigured ? 'supabase' : isDevelopment ? 'local_dev_adapter' : 'invalid',
    isLiveBackend: isSupabaseConfigured,
    isGoogleAuthEnabled: isGoogleAuthConfigured,
    label: isSupabaseConfigured
      ? 'Supabase configured'
      : isDevelopment ? 'Local Development Adapter (fictional accounts)' : 'Configuration error',
  };
}

export async function getCurrentSession() {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.getSession();
    if (error) throw new Error('Session restoration failed.');
    if (!data.session) return null;
    const { data: identity, error: identityError } = await supabase.auth.getUser();
    if (identityError || !identity.user || data.session.user.id !== identity.user.id ||
        data.session.expires_at * 1000 <= Date.now()) throw new Error('Session expired. Sign in again.');
    const id = identity.user.id;
    const [profile, roles, memberships] = await Promise.all([
      query(supabase.from('profiles').select('*').eq('id', id).single()),
      query(supabase.from('user_roles').select('role_code').eq('user_id', id)),
      rpc('crow_memberships'),
    ]);
    if (profile.id !== id || profile.accountStatus !== 'active') throw new Error('Account unavailable.');
    const codes = roles.map(row => row.roleCode)
      .filter(role => !['institute_admin','institute_faculty','coaching_institute'].includes(role));
    for (const membership of memberships) {
      codes.push(membership.memberRole);
      if (membership.memberRole === 'institute_admin') codes.push('coaching_institute');
    }
    return {
      user: {
        ...sanitizeUser({ ...profile, email: identity.user.email, emailVerified: Boolean(identity.user.email_confirmed_at),
          roles: [...new Set(codes)] }),
        membershipScope: JSON.stringify(memberships),
      },
      accessToken: data.session.access_token,
      mode: 'supabase',
    };
  }

  if (!isDevelopment) throw new Error('Configuration error.');
  const sessionRaw = localStorage.getItem(DEV_SESSION_KEY);
  if (!sessionRaw) return null;
  try {
    const parsed = JSON.parse(sessionRaw);
    const db = loadDevDb();
    const user = db.users.find((u) => u.id === parsed.userId && u.accountStatus === 'active');
    if (!user) {
      localStorage.removeItem(DEV_SESSION_KEY);
      return null;
    }
    return {
      user: sanitizeUser(user),
      accessToken: parsed.token,
      mode: 'local_dev_adapter',
    };
  } catch {
    return null;
  }
}

export async function registerWithEmail({ email, password, fullName }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Please enter a valid email address.');
  }
  if (!password || password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: {
        emailRedirectTo: new URL('/', window.location.origin).href,
        data: { full_name: fullName || '' },
      },
    });
    if (error) throw new Error('Registration failed. Check your details and try again.');
    return {
      requiresVerification: !data.session,
      user: data.user ? sanitizeUser({ id: data.user.id, email: data.user.email, fullName, roles: ['student'] }) : null,
      devVerificationCode: null,
    };
  }

  const db = loadDevDb();
  const exists = db.users.some((u) => u.email.toLowerCase() === cleanEmail && u.accountStatus !== 'deleted');
  if (exists) {
    throw new Error('An account with this email already exists.');
  }

  const newUserId = `dev-user-${Date.now()}`;
  const verificationCode = String(Math.floor(10000000 + Math.random() * 90000000));
  const newUser = {
    id: newUserId,
    email: cleanEmail,
    fullName: String(fullName || '').trim(),
    avatarUrl: '',
    preferredLanguages: ['en'],
    targetExamSlugs: [],
    targetSubjectSlugs: [],
    preparationStage: 'foundation',
    targetExamDate: '',
    privacyLevel: 'private',
    onboardingCompleted: false,
    emailVerified: false,
    roles: ['student'],
    accountStatus: 'active',
  };

  db.users.push(newUser);
  db.passwords[cleanEmail] = hashPasswordDev(password);
  db.verificationTokens[cleanEmail] = verificationCode;
  db.notifications.unshift({
    id: `dev-notif-${Date.now()}`,
    userId: newUserId,
    category: 'system',
    title: 'Complete your CROW Student Onboarding',
    body: 'Select your target examinations, subjects, and preferred teaching languages to personalize your workspace.',
    actionUrl: '/onboarding',
    isRead: false,
    createdAt: new Date().toISOString(),
  });
  saveDevDb(db);

  return {
    requiresVerification: true,
    user: sanitizeUser(newUser),
    devVerificationCode: verificationCode,
  };
}

export async function verifyEmail({ email, code }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.verifyOtp({
      email: cleanEmail,
      token: String(code || '').trim(),
      type: 'signup',
    });
    if (error) throw new Error('Invalid or expired email verification code.');
    return { verified: Boolean(data?.user) };
  }

  const db = loadDevDb();
  const expected = db.verificationTokens[cleanEmail];
  if (!expected || expected !== String(code || '').trim()) {
    throw new Error('Invalid or expired verification code.');
  }
  const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail && u.accountStatus === 'active');
  if (!user) throw new Error('Account not found.');
  user.emailVerified = true;
  delete db.verificationTokens[cleanEmail];
  saveDevDb(db);

  localStorage.setItem(
    DEV_SESSION_KEY,
    JSON.stringify({ userId: user.id, token: `dev-tok-${Date.now()}` })
  );
  return { verified: true, user: sanitizeUser(user) };
}

export async function loginWithEmail({ email, password }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new Error('Email and password are required.');
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: cleanEmail,
      password,
    });
    if (error?.code === 'email_not_confirmed') {
      throw Object.assign(new Error('Please verify your email.'), { code: 'EMAIL_NOT_VERIFIED' });
    }
    if (error) throw new Error('Sign in failed. Check your credentials and account status.');
    return getCurrentSession();
  }

  const db = loadDevDb();
  const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail && u.accountStatus === 'active');
  if (!user) {
    throw new Error('Invalid email or password.');
  }
  if (db.passwords[cleanEmail] !== hashPasswordDev(password)) {
    throw new Error('Invalid email or password.');
  }
  if (!user.emailVerified) {
    const err = new Error('Please verify your email address before signing in.');
    err.code = 'EMAIL_NOT_VERIFIED';
    err.devVerificationCode = db.verificationTokens[cleanEmail] || null;
    throw err;
  }

  const token = `dev-tok-${Date.now()}`;
  localStorage.setItem(DEV_SESSION_KEY, JSON.stringify({ userId: user.id, token }));
  return { user: sanitizeUser(user), accessToken: token, mode: 'local_dev_adapter' };
}

export async function loginAsDevSample(sampleUserId) {
  if (!import.meta.env.DEV || !isDevelopment) {
    throw new Error('Sample quick-switch is disabled when connected to live Supabase.');
  }
  const db = loadDevDb();
  const user = db.users.find((u) => u.id === sampleUserId && u.accountStatus === 'active');
  if (!user) throw new Error('Sample account not found.');
  const token = `dev-tok-${Date.now()}`;
  localStorage.setItem(DEV_SESSION_KEY, JSON.stringify({ userId: user.id, token }));
  return { user: sanitizeUser(user), accessToken: token, mode: 'local_dev_adapter' };
}

export async function signInWithGoogle() {
  if (!isGoogleAuthConfigured || !supabase) {
    throw new Error(
      'Google OAuth is unavailable: configure Supabase and VITE_ENABLE_GOOGLE_AUTH=true to enable.'
    );
  }
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/` },
  });
  if (error) throw new Error('Google sign-in could not start.');
}

export async function requestPasswordReset(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) throw new Error('Please enter your registered email address.');

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: new URL('/reset-password', window.location.origin).href,
    });
    if (error) throw new Error('Recovery email request failed. Please retry.');
    return { sent: true, devResetToken: null };
  }

  const db = loadDevDb();
  const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail && u.accountStatus === 'active');
  if (!user) {
    // Avoid user enumeration in production; in dev adapter clarify token only for registered accounts
    return { sent: true, devResetToken: null };
  }
  const token = `rst-${Math.floor(100000 + Math.random() * 900000)}`;
  db.resetTokens[cleanEmail] = token;
  saveDevDb(db);
  return { sent: true, devResetToken: token };
}

export async function completePasswordReset({ email, token, newPassword, recoveryUserId }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!newPassword || newPassword.length < 8) {
    throw new Error('New password must be at least 8 characters long.');
  }

  if (isSupabaseConfigured && supabase) {
    const current = await getCurrentSession();
    if (!recoveryUserId || current?.user.id !== recoveryUserId) throw new Error('Open a valid recovery link first.');
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error('Password update failed. Request a fresh recovery link.');
    await logout();
    return { updated: true };
  }

  const db = loadDevDb();
  const expected = db.resetTokens[cleanEmail];
  if (!expected || expected !== String(token || '').trim()) {
    throw new Error('Invalid or expired password reset token.');
  }
  db.passwords[cleanEmail] = hashPasswordDev(newPassword);
  delete db.resetTokens[cleanEmail];
  saveDevDb(db);
  return { updated: true };
}

export async function logout() {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.auth.signOut({ scope: 'local' });
    if (error) throw new Error('Sign out failed. Please retry.');
    return;
  }
  localStorage.removeItem(DEV_SESSION_KEY);
}

export async function updateStudentProfile(userId, updates) {
  if (!userId) throw new Error('Authentication required.');

  if (isSupabaseConfigured && supabase) {
    const payload = {
      full_name: updates.fullName,
      avatar_url: updates.avatarUrl,
      preferred_languages: updates.preferredLanguages,
      target_exam_slugs: updates.targetExamSlugs,
      target_subject_slugs: updates.targetSubjectSlugs,
      preparation_stage: updates.preparationStage,
      target_exam_date: updates.targetExamDate === undefined ? undefined : updates.targetExamDate || null,
      privacy_level: updates.privacyLevel,
      onboarding_completed: updates.onboardingCompleted,
    };
    await query(supabase.from('profiles').update(payload).eq('id', userId).select('id').single());
    return (await getCurrentSession())?.user;
  }

  const db = loadDevDb();
  const user = db.users.find((u) => u.id === userId && u.accountStatus === 'active');
  if (!user) throw new Error('Profile not found.');

  Object.assign(user, {
    fullName: updates.fullName ?? user.fullName,
    avatarUrl: updates.avatarUrl ?? user.avatarUrl,
    preferredLanguages: updates.preferredLanguages ?? user.preferredLanguages,
    targetExamSlugs: updates.targetExamSlugs ?? user.targetExamSlugs,
    targetSubjectSlugs: updates.targetSubjectSlugs ?? user.targetSubjectSlugs,
    preparationStage: updates.preparationStage ?? user.preparationStage,
    targetExamDate: updates.targetExamDate ?? user.targetExamDate,
    privacyLevel: updates.privacyLevel ?? user.privacyLevel,
    onboardingCompleted:
      updates.onboardingCompleted !== undefined ? updates.onboardingCompleted : user.onboardingCompleted,
  });
  saveDevDb(db);
  return sanitizeUser(user);
}

export async function deleteOwnAccount(userId, confirmationEmail) {
  if (!userId) throw new Error('Authentication required.');

  if (isSupabaseConfigured && supabase) {
    const current = await getCurrentSession();
    if (current?.user.id !== userId || confirmationEmail?.trim().toLowerCase() !== current.user.email.toLowerCase()) {
      throw new Error('Confirmation email does not match your account email.');
    }
    await rpc('crow_request_deletion', { confirmation: confirmationEmail });
    try {
      await logout();
    } catch {
      throw new Error('Deletion requested. Sign out failed. Close this session and clear site data.');
    }
    return { deleted: false, pending: true };
  }

  const db = loadDevDb();
  const user = db.users.find((u) => u.id === userId);
  if (!user) throw new Error('Account not found.');
  if (user.email.toLowerCase() !== String(confirmationEmail || '').trim().toLowerCase()) {
    throw new Error('Confirmation email does not match your account email.');
  }

  user.accountStatus = 'deleted';
  delete db.passwords[user.email.toLowerCase()];
  db.tasks = db.tasks.filter((t) => t.userId !== userId);
  db.targets = db.targets.filter((t) => t.userId !== userId);
  db.creators = db.creators.filter((c) => c.userId !== userId);
  db.notifications = db.notifications.filter((n) => n.userId !== userId);
  saveDevDb(db);
  localStorage.removeItem(DEV_SESSION_KEY);
  return { deleted: true };
}

// ---------------------------------------------------------------------------
// Creator Space & Same-Account Role Evolution
// ---------------------------------------------------------------------------

export async function getCreatorProfile(userId) {
  if (!userId) return null;
  if (isSupabaseConfigured && supabase) {
    return query(supabase.from('creator_profiles').select('*').eq('user_id', userId).maybeSingle());
  }

  const db = loadDevDb();
  return db.creators.find((c) => c.userId === userId) || null;
}

export async function activateOrUpdateCreatorProfile(userId, payload) {
  if (!userId) throw new Error('Authentication required.');
  if (!payload.bio?.trim()) throw new Error('Creator biography is required.');

  const handle = slugify(payload.displayHandle || payload.fullName || userId.slice(-6));

  if (isSupabaseConfigured && supabase) {
    await rpc('crow_activate_creator', { payload: { ...payload, displayHandle: handle } });
    return getCreatorProfile(userId);
  }

  const db = loadDevDb();
  const user = db.users.find((u) => u.id === userId && u.accountStatus === 'active');
  if (!user) throw new Error('User not found.');
  if (!user.roles.includes('individual_creator')) {
    user.roles.push('individual_creator');
  }

  const duplicateHandle = db.creators.find(
    (c) => c.displayHandle === handle && c.userId !== userId
  );
  const finalHandle = duplicateHandle ? `${handle}-${userId.slice(-4)}` : handle;

  let creator = db.creators.find((c) => c.userId === userId);
  const nextRecord = {
    userId,
    fullName: user.fullName || user.email,
    displayHandle: finalHandle,
    bio: payload.bio.trim(),
    educationBackground: (payload.educationBackground || '').trim(),
    expertiseSubjects: payload.expertiseSubjects || [],
    examExperience: (payload.examExperience || '').trim(),
    teachingLanguages: payload.teachingLanguages?.length ? payload.teachingLanguages : ['en'],
    preparationInterests: payload.preparationInterests || [],
    preparationMode: payload.preparationMode === 'public' ? 'public' : 'private',
    verificationStatus: payload.verificationNotes?.trim() ? 'pending' : creator?.verificationStatus || 'unverified',
    verificationNotes: (payload.verificationNotes || '').trim(),
    isDevSeed: false,
  };

  if (creator) {
    Object.assign(creator, nextRecord);
  } else {
    db.creators.push(nextRecord);
  }
  saveDevDb(db);
  return nextRecord;
}

export async function updateCreatorPreparationMode(userId, mode) {
  if (mode !== 'public' && mode !== 'private') {
    throw new Error('Invalid preparation mode.');
  }
  if (isSupabaseConfigured && supabase) {
    await query(supabase.from('creator_profiles').update({ preparation_mode: mode })
      .eq('user_id', userId).select('user_id').single());
    return mode;
  }

  const db = loadDevDb();
  const creator = db.creators.find((c) => c.userId === userId);
  if (!creator) throw new Error('Creator profile not found.');
  creator.preparationMode = mode;
  saveDevDb(db);
  return mode;
}

/**
 * The live path only reads authenticated projections. Local data is a simulation.
 */
export async function getCreatorPublicView(handleOrUserId, viewerUserId) {
  if (isSupabaseConfigured && supabase) {
    return creatorView(handleOrUserId);
  }

  const db = loadDevDb();
  const creator = db.creators.find(
    (c) => c.displayHandle === handleOrUserId || c.userId === handleOrUserId
  );
  if (!creator || !db.users.some(u => u.id === creator.userId && u.accountStatus === 'active')) return null;

  const isOwner = viewerUserId === creator.userId;
  const preparationVisible = isOwner || creator.preparationMode === 'public';
  const consent = JSON.parse(localStorage.getItem('crow_study_v1') || '{}')[creator.userId];

  // Strict privacy enforcement: private mode hides ALL preparation tasks from external viewers
  const tasks = preparationVisible
    ? db.tasks.filter(
        (t) => t.userId === creator.userId && (isOwner || (consent?.share?.enabled
          && consent.shareTasks?.includes(t.id) && t.taskDate <= getTodayIsoDate()))
      )
    : [];

  return {
    creator: isOwner ? creator : { ...creator, verificationNotes: undefined, preparationInterests: [] },
    isOwner,
    preparationVisible,
    tasks: isOwner ? tasks : tasks.map(({ id, title, examSlug, subjectSlug, taskDate, status }) =>
      ({ id, title, examSlug, subjectSlug, taskDate, status, isPublic: true })),
  };
}

export async function listDiscoverableCreators() {
  if (isSupabaseConfigured && supabase) {
    return rpc('crow_creators');
  }
  const db = loadDevDb();
  return db.creators.filter(c => db.users.some(u => u.id === c.userId && u.accountStatus === 'active'))
    .map(c => ({ ...c, verificationNotes: undefined, preparationInterests: [] }));
}

// ---------------------------------------------------------------------------
// Preparation Tasks & Targets (Student Home + Creator Today's Preparation)
// ---------------------------------------------------------------------------

export async function listPreparationData(userId) {
  if (!userId) return { tasks: [], targets: [] };

  if (isSupabaseConfigured && supabase) {
    const [tasks, targets] = await Promise.all([
      query(supabase.from('preparation_tasks').select('*').eq('user_id', userId).order('created_at', { ascending: false })),
      query(supabase.from('preparation_targets').select('*').eq('user_id', userId).order('target_date')),
    ]);
    return { tasks, targets };
  }

  const db = loadDevDb();
  return {
    tasks: db.tasks.filter((t) => t.userId === userId),
    targets: db.targets.filter((tg) => tg.userId === userId),
  };
}

export async function createPreparationTask(userId, task) {
  if (!userId) throw new Error('Authentication required.');
  if (!task.title?.trim()) throw new Error('Task title is required.');

  if (isSupabaseConfigured && supabase) {
    return query(supabase
      .from('preparation_tasks')
      .insert({
        user_id: userId,
        exam_slug: task.examSlug || 'rrb-je',
        subject_slug: task.subjectSlug || 'network-theory',
        title: task.title.trim(),
        notes: task.notes || '',
        planned_minutes: Number(task.plannedMinutes) || 60,
        recorded_minutes: 0,
        status: 'pending',
        task_date: task.taskDate || getTodayIsoDate(),
        is_public: task.isPublic === true,
      })
      .select()
      .single());
  }

  const db = loadDevDb();
  const created = {
    id: `dev-task-${Date.now()}`,
    userId,
    examSlug: task.examSlug || 'rrb-je',
    subjectSlug: task.subjectSlug || 'network-theory',
    title: task.title.trim(),
    notes: (task.notes || '').trim(),
    plannedMinutes: Math.max(15, Number(task.plannedMinutes) || 60),
    recordedMinutes: 0,
    status: 'pending',
    taskDate: task.taskDate || getTodayIsoDate(),
    isPublic: Boolean(task.isPublic),
  };
  db.tasks.unshift(created);
  saveDevDb(db);
  return created;
}

export async function updatePreparationTask(userId, taskId, patch) {
  if (!userId) throw new Error('Authentication required.');

  if (isSupabaseConfigured && supabase) {
    const updatePayload = {};
    if (patch.status !== undefined) updatePayload.status = patch.status;
    if (patch.recordedMinutes !== undefined) updatePayload.recorded_minutes = patch.recordedMinutes;
    if (patch.notes !== undefined) updatePayload.notes = patch.notes;
    if (patch.isPublic !== undefined) updatePayload.is_public = patch.isPublic;
    await query(supabase.from('preparation_tasks').update(updatePayload)
      .eq('id', taskId).eq('user_id', userId).select('id').single());
    return true;
  }

  const db = loadDevDb();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task || task.userId !== userId) {
    throw new Error('Authorization denied: cannot modify another user’s task.');
  }
  if (task.scheduleState === 'cancelled' || (patch.isPublic && (task.requestKey || task.timetableRuleId))) {
    throw new Error('This preparation occurrence cannot be changed or shared.');
  }
  for (const key of ['status', 'recordedMinutes', 'notes', 'isPublic']) {
    if (patch[key] !== undefined) task[key] = patch[key];
  }
  saveDevDb(db);
  return task;
}

export async function createPreparationTarget(userId, target) {
  if (!userId) throw new Error('Authentication required.');
  if (!target.title?.trim() || !target.targetDate) {
    throw new Error('Target title and target date are required.');
  }

  if (isSupabaseConfigured && supabase) {
    return query(supabase
      .from('preparation_targets')
      .insert({
        user_id: userId,
        title: target.title.trim(),
        exam_slug: target.examSlug || 'rrb-je',
        subject_slug: target.subjectSlug || null,
        target_date: target.targetDate,
        target_type: target.targetType || 'syllabus',
      })
      .select()
      .single());
  }

  const db = loadDevDb();
  const created = {
    id: `dev-target-${Date.now()}`,
    userId,
    title: target.title.trim(),
    examSlug: target.examSlug || 'rrb-je',
    subjectSlug: target.subjectSlug || '',
    targetDate: target.targetDate,
    targetType: target.targetType || 'syllabus',
    status: 'active',
  };
  db.targets.push(created);
  saveDevDb(db);
  return created;
}

// ---------------------------------------------------------------------------
// CROW Academies & Academy Account Foundation
// ---------------------------------------------------------------------------

export async function listInstitutes() {
  if (isSupabaseConfigured && supabase) {
    return rpc('crow_academies');
  }

  const db = loadDevDb();
  const viewer = (await getCurrentSession())?.user.id;
  return db.institutes.filter(inst => inst.verificationStatus === 'verified' ||
    inst.isDevSeed || db.instituteMembers.some(m => m.instituteId === inst.id &&
      m.userId === viewer && m.status === 'active'));
}

export async function getInstituteBySlug(slug) {
  const db = !isSupabaseConfigured ? loadDevDb() : null;
  if (isSupabaseConfigured && supabase) {
    const [row] = await rpc('crow_academies', { lookup: slug });
    if (!row) return null;
    const { faculty, ...institute } = row;
    return { institute, faculty };
  }

  const inst = (await listInstitutes()).find((i) => i.slug === slug || i.id === slug);
  if (!inst) return null;
  const faculty = db.instituteMembers.filter(
    (m) => m.instituteId === inst.id && m.status === 'active'
  );
  return { institute: inst, faculty };
}

export async function createInstituteOnboarding(userId, payload) {
  if (!userId) throw new Error('Authentication required.');
  if (!payload.name?.trim() || !payload.officialEmail?.trim()) {
    throw new Error('Institute name and official contact email are required.');
  }

  const slug = slugify(payload.name);

  if (isSupabaseConfigured && supabase) {
    return rpc('crow_create_institute', { payload: { ...payload, slug } });
  }

  const db = loadDevDb();
  const user = db.users.find((u) => u.id === userId && u.accountStatus === 'active');
  if (!user) throw new Error('User not found.');

  const uniqueSlug = db.institutes.some((i) => i.slug === slug)
    ? `${slug}-${Date.now().toString().slice(-4)}`
    : slug;

  const newInst = {
    id: `dev-inst-${Date.now()}`,
    slug: uniqueSlug,
    name: payload.name.trim(),
    officialEmail: payload.officialEmail.trim(),
    officialPhone: (payload.officialPhone || '').trim(),
    description: (payload.description || '').trim(),
    examCategories: payload.examCategories || [],
    teachingLanguages: payload.teachingLanguages?.length ? payload.teachingLanguages : ['en'],
    policiesSummary: (payload.policiesSummary || '').trim(),
    verificationStatus: 'pending',
    verificationDocsMeta: payload.verificationDocName
      ? [{ label: 'Submitted Verification Metadata', fileName: payload.verificationDocName, status: 'pending' }]
      : [],
    createdBy: userId,
    isDevSeed: false,
  };

  db.institutes.unshift(newInst);
  if (!user.roles.includes('coaching_institute')) user.roles.push('coaching_institute');
  if (!user.roles.includes('institute_admin')) user.roles.push('institute_admin');

  db.instituteMembers.push({
    id: `dev-mem-${Date.now()}`,
    instituteId: newInst.id,
    userId,
    fullName: payload.adminName?.trim() || user.fullName || user.email,
    email: user.email,
    memberRole: 'institute_admin',
    assignedSubjects: [],
    assignedBatches: [],
    status: 'active',
    qualifications: payload.adminDesignation?.trim() || 'Authorized Institute Administrator',
    experienceYears: 0,
  });

  if (payload.initialFacultyEmail?.trim()) {
    db.instituteMembers.push({
      invitedBy: userId,
      expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      id: `dev-mem-fac-${Date.now()}`,
      instituteId: newInst.id,
      userId: `invited-${Date.now()}`,
      fullName: payload.initialFacultyName?.trim() || 'Invited Faculty',
      email: payload.initialFacultyEmail.trim(),
      memberRole: 'institute_faculty',
      assignedSubjects: payload.initialFacultySubjects || [],
      assignedBatches: ['Batch-1'],
      status: 'invited',
      qualifications: payload.initialFacultyQualifications?.trim() || 'Pending verification',
      experienceYears: 0,
    });
  }

  saveDevDb(db);
  return newInst;
}

export async function getUserAcademyMemberships(userId) {
  if (!userId) return [];

  if (isSupabaseConfigured && supabase) {
    return rpc('crow_memberships');
  }

  const db = loadDevDb();
  return db.instituteMembers
    .filter((m) => m.userId === userId && m.status === 'active')
    .map((m) => ({
      membershipId: m.id,
      memberRole: m.memberRole,
      assignedSubjects: m.assignedSubjects,
      assignedBatches: m.assignedBatches,
      status: m.status,
      institute: db.institutes.find((i) => i.id === m.instituteId) || null,
    }))
    .filter((m) => m.institute !== null);
}

export async function getAcademyDashboardForUser(userId, instituteId) {
  if (!userId || !instituteId) throw new Error('Authorization required.');

  if (!isSupabaseConfigured) {
    const db = loadDevDb();
    const membership = db.instituteMembers.find(
      (m) => m.instituteId === instituteId && m.userId === userId && m.status === 'active'
    );
    const user = db.users.find((u) => u.id === userId);
    const isPlatformAdmin = user?.roles?.includes('platform_admin');
    if (user?.accountStatus !== 'active' || (!membership && !isPlatformAdmin)) {
      throw new Error('403 Forbidden: You are not an active member of this institute.');
    }
    const institute = db.institutes.find((i) => i.id === instituteId);
    if (!institute) throw new Error('Institute not found.');

    const isAdmin = isPlatformAdmin || membership.memberRole === 'institute_admin';
    const allMembers = db.instituteMembers.filter(m => m.instituteId === instituteId &&
      (m.status === 'active' || (m.status === 'invited' && Date.parse(m.expiresAt) > Date.now())));

    // Least-privilege scoping: faculty only see their own assignment record, never full admin roster controls
    return {
      institute,
      viewerRole: isAdmin ? 'institute_admin' : 'institute_faculty',
      canManageInstitute: isAdmin,
      members: isAdmin ? allMembers : allMembers.filter((m) => m.userId === userId),
    };
  }

  return rpc('crow_dashboard', { academy: instituteId });
}

export async function inviteInstituteFaculty(actorUserId, instituteId, invite) {
  if (!actorUserId || !instituteId) throw new Error('Authorization required.');
  if (!invite.email?.trim() || !invite.fullName?.trim()) {
    throw new Error('Faculty name and email are required.');
  }

  if (invite.memberRole && !['institute_faculty','institute_admin'].includes(invite.memberRole)) {
    throw new Error('Invalid membership role.');
  }
  if (isSupabaseConfigured) return rpc('crow_invite', { academy: instituteId, payload: invite });
  {
    const db = loadDevDb();
    const actorMembership = db.instituteMembers.find(
      (m) =>
        m.instituteId === instituteId &&
        m.userId === actorUserId &&
        m.memberRole === 'institute_admin' &&
        m.status === 'active'
    );
    const actorUser = db.users.find((u) => u.id === actorUserId);
    if (!actorMembership || actorUser?.accountStatus !== 'active') {
      throw new Error('403 Forbidden: Only an active Institute Administrator can invite faculty.');
    }

    const memberRole =
      invite.memberRole === 'institute_admin' ? 'institute_admin' : 'institute_faculty';
    const targetUser = db.users.find(
      (u) => u.email.toLowerCase() === invite.email.trim().toLowerCase()
    );

    if (targetUser && db.instituteMembers.some(m => m.instituteId === instituteId &&
        m.userId === targetUser.id && m.status === 'active')) throw new Error('Already an active member.');
    for (const previous of db.instituteMembers) {
      if (previous.instituteId === instituteId && previous.status === 'invited' &&
          previous.email.toLowerCase() === invite.email.trim().toLowerCase()) previous.status = 'revoked';
    }
    const newMember = {
      id: crypto.randomUUID(),
      instituteId,
      invitedBy: actorUserId,
      expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
      userId: null,
      fullName: invite.fullName.trim(),
      email: invite.email.trim().toLowerCase(),
      memberRole,
      assignedSubjects: invite.assignedSubjects || [],
      assignedBatches: invite.assignedBatches || ['Default-Batch'],
      status: 'invited',
      qualifications: (invite.qualifications || '').trim(),
      experienceYears: Number(invite.experienceYears) || 0,
    };

    db.instituteMembers.push(newMember);
    saveDevDb(db);
    return newMember;
  }

}

function eligibleInvites(db, user) {
  if (!user?.emailVerified || user.accountStatus !== 'active') return [];
  return db.instituteMembers.filter(m => m.status === 'invited' && Date.parse(m.expiresAt) > Date.now()
    && m.email.toLowerCase() === user.email.toLowerCase()
    && db.users.some(u => u.id === m.invitedBy && u.accountStatus === 'active')
    && db.instituteMembers.some(a => a.instituteId === m.instituteId && a.userId === m.invitedBy
      && a.memberRole === 'institute_admin' && a.status === 'active'));
}

export async function listAcademyInvitations() {
  if (isSupabaseConfigured) return rpc('crow_invitations');
  const { user } = (await getCurrentSession()) || {};
  const db = loadDevDb();
  return eligibleInvites(db, user).map(m => ({
    ...m, name: db.institutes.find(i => i.id === m.instituteId)?.name,
  }));
}

export async function acceptAcademyInvitation(invitation) {
  if (isSupabaseConfigured) return rpc('crow_accept', { invitation });
  const session = await getCurrentSession();
  const db = loadDevDb();
  const user = db.users.find(u => u.id === session?.user.id);
  const member = eligibleInvites(db, user).find(m => m.id === invitation);
  if (!member) throw new Error('Invitation unavailable.');
  member.userId = user.id;
  member.status = 'active';
  if (!user.roles.includes(member.memberRole)) user.roles.push(member.memberRole);
  saveDevDb(db);
}

// ---------------------------------------------------------------------------
// Notifications & Global Phase 1 Search
// ---------------------------------------------------------------------------

export async function listNotifications(userId) {
  if (!userId) return [];
  if (isSupabaseConfigured && supabase) {
    return query(supabase.from('notifications').select('*').eq('user_id', userId)
      .order('created_at', { ascending: false }));
  }
  const db = loadDevDb();
  return db.notifications.filter((n) => n.userId === userId);
}

export async function markNotificationRead(userId, notificationId) {
  if (!userId) return;
  if (isSupabaseConfigured && supabase) {
    await query(supabase.from('notifications').update({ is_read: true })
      .eq('id', notificationId).eq('user_id', userId).select('id').single());
    return;
  }
  const db = loadDevDb();
  const item = db.notifications.find((n) => n.id === notificationId && n.userId === userId);
  if (item) {
    item.isRead = true;
    saveDevDb(db);
  }
}

export async function searchPhase1Catalog(queryText) {
  const q = String(queryText || '').trim().toLowerCase();
  if (!q) return { exams: [], subjects: [], creators: [], institutes: [] };

  const matchedExams = EXAMS.filter(
    (e) => e.name.toLowerCase().includes(q) || e.description.toLowerCase().includes(q)
  );
  const matchedSubjects = SUBJECTS.filter(
    (s) => s.name.toLowerCase().includes(q) || s.domain.toLowerCase().includes(q)
  );
  const creators = await listDiscoverableCreators();
  const matchedCreators = creators.filter(
    (c) =>
      c.fullName.toLowerCase().includes(q) ||
      c.bio.toLowerCase().includes(q) ||
      c.expertiseSubjects.some((s) => s.toLowerCase().includes(q))
  );
  const institutes = await listInstitutes();
  const matchedInstitutes = institutes.filter(
    (i) =>
      i.name.toLowerCase().includes(q) ||
      i.description.toLowerCase().includes(q) ||
      i.examCategories.some((e) => e.toLowerCase().includes(q))
  );

  return {
    exams: matchedExams,
    subjects: matchedSubjects,
    creators: matchedCreators,
    institutes: matchedInstitutes,
    languagesCount: LANGUAGES.length,
  };
}
