import { supabase, isSupabaseConfigured, isGoogleAuthConfigured } from './supabase';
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

export function listBriefingPreviews() {
  if (isSupabaseConfigured) return [];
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
  const todayStr = getTodayIsoDate();
  const passwords = {};
  for (const u of DEV_SEED_USERS) {
    passwords[u.email.toLowerCase()] = hashPasswordDev('CrowDev123!');
  }

  return {
    version: 1,
    users: DEV_SEED_USERS,
    passwords,
    verificationTokens: {},
    resetTokens: {},
    creators: DEV_SEED_CREATORS,
    institutes: DEV_SEED_INSTITUTES,
    instituteMembers: DEV_SEED_INSTITUTE_MEMBERS,
    tasks: buildSeedTasks(todayStr),
    targets: DEV_SEED_TARGETS,
    notifications: DEV_SEED_NOTIFICATIONS,
  };
}

function loadDevDb() {
  try {
    const raw = localStorage.getItem(DEV_DB_KEY);
    if (!raw) {
      const init = createInitialDevDb();
      localStorage.setItem(DEV_DB_KEY, JSON.stringify(init));
      return init;
    }
    return JSON.parse(raw);
  } catch {
    const init = createInitialDevDb();
    return init;
  }
}

function saveDevDb(db) {
  localStorage.setItem(DEV_DB_KEY, JSON.stringify(db));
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
    mode: isSupabaseConfigured ? 'supabase' : 'local_dev_adapter',
    isLiveBackend: isSupabaseConfigured,
    isGoogleAuthEnabled: isGoogleAuthConfigured,
    label: isSupabaseConfigured
      ? 'Supabase Auth & PostgreSQL Connected'
      : 'Local Development Adapter (Supabase credentials not configured)',
  };
}

export async function getCurrentSession() {
  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase.auth.getSession();
    if (error || !data?.session?.user) return null;
    const authUser = data.session.user;
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', authUser.id)
      .maybeSingle();
    const { data: roleRows } = await supabase
      .from('user_roles')
      .select('role_code')
      .eq('user_id', authUser.id);
    const roles = roleRows?.map((r) => r.role_code) || ['student'];

    return {
      user: sanitizeUser({
        id: authUser.id,
        email: authUser.email,
        fullName: profile?.full_name || authUser.user_metadata?.full_name || '',
        avatarUrl: profile?.avatar_url || '',
        preferredLanguages: profile?.preferred_languages || ['en'],
        targetExamSlugs: profile?.target_exam_slugs || [],
        targetSubjectSlugs: profile?.target_subject_slugs || [],
        preparationStage: profile?.preparation_stage || 'foundation',
        targetExamDate: profile?.target_exam_date || '',
        privacyLevel: profile?.privacy_level || 'private',
        onboardingCompleted: Boolean(profile?.onboarding_completed),
        emailVerified: Boolean(authUser.email_confirmed_at),
        roles,
        accountStatus: profile?.account_status || 'active',
      }),
      accessToken: data.session.access_token,
      mode: 'supabase',
    };
  }

  const sessionRaw = localStorage.getItem(DEV_SESSION_KEY);
  if (!sessionRaw) return null;
  try {
    const parsed = JSON.parse(sessionRaw);
    const db = loadDevDb();
    const user = db.users.find((u) => u.id === parsed.userId && u.accountStatus !== 'deleted');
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
      options: { data: { full_name: fullName || '' } },
    });
    if (error) throw new Error(error.message);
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
  const verificationCode = String(Math.floor(100000 + Math.random() * 900000));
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
    if (error) throw new Error(error.message);
    return { verified: Boolean(data?.user) };
  }

  const db = loadDevDb();
  const expected = db.verificationTokens[cleanEmail];
  if (!expected || expected !== String(code || '').trim()) {
    throw new Error('Invalid or expired verification code.');
  }
  const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail);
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
    if (error) throw new Error(error.message);
    return getCurrentSession();
  }

  const db = loadDevDb();
  const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail && u.accountStatus !== 'deleted');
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
  if (isSupabaseConfigured) {
    throw new Error('Sample quick-switch is disabled when connected to live Supabase.');
  }
  const db = loadDevDb();
  const user = db.users.find((u) => u.id === sampleUserId && u.accountStatus !== 'deleted');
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
  if (error) throw new Error(error.message);
}

export async function requestPasswordReset(email) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) throw new Error('Please enter your registered email address.');

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) throw new Error(error.message);
    return { sent: true, devResetToken: null };
  }

  const db = loadDevDb();
  const user = db.users.find((u) => u.email.toLowerCase() === cleanEmail && u.accountStatus !== 'deleted');
  if (!user) {
    // Avoid user enumeration in production; in dev adapter clarify token only for registered accounts
    return { sent: true, devResetToken: null };
  }
  const token = `rst-${Math.floor(100000 + Math.random() * 900000)}`;
  db.resetTokens[cleanEmail] = token;
  saveDevDb(db);
  return { sent: true, devResetToken: token };
}

export async function completePasswordReset({ email, token, newPassword }) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!newPassword || newPassword.length < 8) {
    throw new Error('New password must be at least 8 characters long.');
  }

  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    if (error) throw new Error(error.message);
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
    await supabase.auth.signOut();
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
      target_exam_date: updates.targetExamDate || null,
      privacy_level: updates.privacyLevel,
      onboarding_completed: updates.onboardingCompleted ?? true,
    };
    const { error } = await supabase.from('profiles').update(payload).eq('id', userId);
    if (error) throw new Error(error.message);
    return (await getCurrentSession())?.user;
  }

  const db = loadDevDb();
  const user = db.users.find((u) => u.id === userId && u.accountStatus !== 'deleted');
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
    // Soft-delete marker on profile; full auth.users purge requires server-side Edge Function with service role
    const { error } = await supabase
      .from('profiles')
      .update({ account_status: 'pending_deletion', privacy_level: 'private' })
      .eq('id', userId);
    if (error) throw new Error(error.message);
    await supabase.auth.signOut();
    return { deleted: true, note: 'Account marked for deletion and signed out.' };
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
    const { data } = await supabase
      .from('creator_profiles')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();
    if (!data) return null;
    return {
      userId: data.user_id,
      displayHandle: data.display_handle,
      bio: data.bio,
      educationBackground: data.education_background,
      expertiseSubjects: data.expertise_subjects,
      examExperience: data.exam_experience,
      teachingLanguages: data.teaching_languages,
      preparationInterests: data.preparation_interests,
      preparationMode: data.preparation_mode,
      verificationStatus: data.verification_status,
      verificationNotes: data.verification_notes || '',
    };
  }

  const db = loadDevDb();
  return db.creators.find((c) => c.userId === userId) || null;
}

export async function activateOrUpdateCreatorProfile(userId, payload) {
  if (!userId) throw new Error('Authentication required.');
  if (!payload.bio?.trim()) throw new Error('Creator biography is required.');

  const handle = slugify(payload.displayHandle || payload.fullName || userId.slice(-6));

  if (isSupabaseConfigured && supabase) {
    const { error: roleErr } = await supabase
      .from('user_roles')
      .upsert({ user_id: userId, role_code: 'individual_creator' }, { onConflict: 'user_id,role_code' });
    if (roleErr) throw new Error(roleErr.message);

    const { error: cpErr } = await supabase.from('creator_profiles').upsert({
      user_id: userId,
      display_handle: handle,
      bio: payload.bio,
      education_background: payload.educationBackground || '',
      expertise_subjects: payload.expertiseSubjects || [],
      exam_experience: payload.examExperience || '',
      teaching_languages: payload.teachingLanguages || ['en'],
      preparation_interests: payload.preparationInterests || [],
      preparation_mode: payload.preparationMode === 'public' ? 'public' : 'private',
      verification_notes: payload.verificationNotes || '',
      verification_status: payload.verificationNotes ? 'pending' : 'unverified',
    });
    if (cpErr) throw new Error(cpErr.message);
    return getCreatorProfile(userId);
  }

  const db = loadDevDb();
  const user = db.users.find((u) => u.id === userId && u.accountStatus !== 'deleted');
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
    const { error } = await supabase
      .from('creator_profiles')
      .update({ preparation_mode: mode })
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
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
 * Enforces backend/RLS-equivalent preparation privacy when viewing a Creator profile.
 */
export async function getCreatorPublicView(handleOrUserId, viewerUserId) {
  if (isSupabaseConfigured && supabase) {
    const { data: creator } = await supabase
      .from('creator_profiles')
      .select('*, profiles(full_name)')
      .eq(/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(handleOrUserId)
        ? 'user_id' : 'display_handle', handleOrUserId)
      .maybeSingle();
    if (!creator) return null;
    const isOwner = viewerUserId === creator.user_id;
    // Phase 1B must restrict public columns in the database before sharing resumes.
    return {
      creator: {
        userId: creator.user_id,
        fullName: creator.profiles?.full_name || creator.display_handle,
        displayHandle: creator.display_handle,
        bio: creator.bio,
        educationBackground: creator.education_background,
        expertiseSubjects: creator.expertise_subjects,
        examExperience: creator.exam_experience,
        teachingLanguages: creator.teaching_languages,
        preparationInterests: creator.preparation_interests,
        preparationMode: creator.preparation_mode,
        verificationStatus: creator.verification_status,
      },
      isOwner,
      preparationVisible: false,
      tasks: [],
    };
  }

  const db = loadDevDb();
  const creator = db.creators.find(
    (c) => c.displayHandle === handleOrUserId || c.userId === handleOrUserId
  );
  if (!creator) return null;

  const isOwner = viewerUserId === creator.userId;
  const preparationVisible = isOwner || creator.preparationMode === 'public';

  // Strict privacy enforcement: private mode hides ALL preparation tasks from external viewers
  const tasks = preparationVisible
    ? db.tasks.filter(
        (t) => t.userId === creator.userId && (isOwner || t.isPublic === true)
      )
    : [];

  return {
    creator,
    isOwner,
    preparationVisible,
    tasks: isOwner ? tasks : tasks.map(({ id, title, examSlug, subjectSlug, taskDate, status, isPublic }) =>
      ({ id, title, examSlug, subjectSlug, taskDate, status, isPublic })),
  };
}

export async function listDiscoverableCreators() {
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase.from('creator_profiles').select('*, profiles(full_name)');
    return (data || []).map((c) => ({
      userId: c.user_id,
      fullName: c.profiles?.full_name || c.display_handle,
      displayHandle: c.display_handle,
      bio: c.bio,
      expertiseSubjects: c.expertise_subjects,
      examExperience: c.exam_experience,
      teachingLanguages: c.teaching_languages,
      preparationInterests: c.preparation_interests,
      preparationMode: c.preparation_mode,
      verificationStatus: c.verification_status,
    }));
  }
  const db = loadDevDb();
  return db.creators;
}

// ---------------------------------------------------------------------------
// Preparation Tasks & Targets (Student Home + Creator Today's Preparation)
// ---------------------------------------------------------------------------

export async function listPreparationData(userId) {
  if (!userId) return { tasks: [], targets: [] };

  if (isSupabaseConfigured && supabase) {
    const [{ data: tasks }, { data: targets }] = await Promise.all([
      supabase
        .from('preparation_tasks')
        .select('*')
        .eq('user_id', userId)
        .order('created_at', { ascending: false }),
      supabase
        .from('preparation_targets')
        .select('*')
        .eq('user_id', userId)
        .order('target_date', { ascending: true }),
    ]);
    return {
      tasks: (tasks || []).map((t) => ({
        id: t.id,
        userId: t.user_id,
        examSlug: t.exam_slug,
        subjectSlug: t.subject_slug,
        title: t.title,
        notes: t.notes,
        plannedMinutes: t.planned_minutes,
        recordedMinutes: t.recorded_minutes,
        status: t.status,
        taskDate: t.task_date,
        isPublic: t.is_public,
      })),
      targets: (targets || []).map((tg) => ({
        id: tg.id,
        userId: tg.user_id,
        title: tg.title,
        examSlug: tg.exam_slug,
        subjectSlug: tg.subject_slug,
        targetDate: tg.target_date,
        targetType: tg.target_type,
        status: tg.status,
      })),
    };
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
    const { data, error } = await supabase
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
        is_public: false,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);
    return { ...task, id: data.id, userId, taskDate: data.task_date, status: data.status,
      recordedMinutes: data.recorded_minutes, plannedMinutes: data.planned_minutes, isPublic: false };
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
    const { error } = await supabase
      .from('preparation_tasks')
      .update(updatePayload)
      .eq('id', taskId)
      .eq('user_id', userId);
    if (error) throw new Error(error.message);
    return true;
  }

  const db = loadDevDb();
  const task = db.tasks.find((t) => t.id === taskId);
  if (!task || task.userId !== userId) {
    throw new Error('Authorization denied: cannot modify another user’s task.');
  }
  Object.assign(task, patch);
  saveDevDb(db);
  return task;
}

export async function createPreparationTarget(userId, target) {
  if (!userId) throw new Error('Authentication required.');
  if (!target.title?.trim() || !target.targetDate) {
    throw new Error('Target title and target date are required.');
  }

  if (isSupabaseConfigured && supabase) {
    const { data, error } = await supabase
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
      .single();
    if (error) throw new Error(error.message);
    return { ...target, id: data.id, userId, targetDate: data.target_date, status: data.status };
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

export async function listInstitutes({ includeUnverifiedForUserId = null } = {}) {
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase.from('institutes').select('*').order('created_at', { ascending: false });
    return (data || []).map((i) => ({
      id: i.id,
      slug: i.slug,
      name: i.name,
      officialEmail: i.official_email,
      officialPhone: i.official_phone,
      description: i.description,
      examCategories: i.exam_categories,
      teachingLanguages: i.teaching_languages,
      policiesSummary: i.policies_summary,
      verificationStatus: i.verification_status,
      verificationDocsMeta: i.verification_docs_meta || [],
      createdBy: i.created_by,
    }));
  }

  const db = loadDevDb();
  return db.institutes.filter((inst) => {
    if (inst.verificationStatus === 'verified') return true;
    if (!includeUnverifiedForUserId) return true; // In Phase 1 discovery, pending dev seeds are visibly labeled 'pending'
    return true;
  });
}

export async function getInstituteBySlug(slug) {
  const db = !isSupabaseConfigured ? loadDevDb() : null;
  if (isSupabaseConfigured && supabase) {
    const { data: inst } = await supabase.from('institutes').select('*').eq('slug', slug).maybeSingle();
    if (!inst) return null;
    const { data: members } = await supabase
      .from('institute_members')
      .select('*, profiles(full_name, email)')
      .eq('institute_id', inst.id)
      .eq('status', 'active');
    return {
      institute: {
        id: inst.id,
        slug: inst.slug,
        name: inst.name,
        officialEmail: inst.official_email,
        officialPhone: inst.official_phone,
        description: inst.description,
        examCategories: inst.exam_categories,
        teachingLanguages: inst.teaching_languages,
        policiesSummary: inst.policies_summary,
        verificationStatus: inst.verification_status,
        createdBy: inst.created_by,
      },
      faculty: (members || []).map((m) => ({
        id: m.id,
        userId: m.user_id,
        fullName: m.profiles?.full_name || 'Faculty Member',
        memberRole: m.member_role,
        assignedSubjects: m.assigned_subjects,
        assignedBatches: m.assigned_batches,
        status: m.status,
      })),
    };
  }

  const inst = db.institutes.find((i) => i.slug === slug || i.id === slug);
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
    const { data: inst, error } = await supabase
      .from('institutes')
      .insert({
        slug,
        name: payload.name.trim(),
        official_email: payload.officialEmail.trim(),
        official_phone: payload.officialPhone || '',
        description: payload.description || '',
        exam_categories: payload.examCategories || [],
        teaching_languages: payload.teachingLanguages || ['en'],
        policies_summary: payload.policiesSummary || '',
        verification_status: 'pending',
        verification_docs_meta: payload.verificationDocName
          ? [{ label: 'Verification Document', fileName: payload.verificationDocName, status: 'pending' }]
          : [],
        created_by: userId,
      })
      .select()
      .single();
    if (error) throw new Error(error.message);

    await supabase.from('institute_members').insert({
      institute_id: inst.id,
      user_id: userId,
      member_role: 'institute_admin',
      assigned_subjects: [],
      assigned_batches: [],
      status: 'active',
      invited_by: userId,
    });
    return inst;
  }

  const db = loadDevDb();
  const user = db.users.find((u) => u.id === userId && u.accountStatus !== 'deleted');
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
    const { data } = await supabase
      .from('institute_members')
      .select('*, institutes(*)')
      .eq('user_id', userId)
      .neq('status', 'revoked');
    return (data || []).map((m) => ({
      membershipId: m.id,
      memberRole: m.member_role,
      assignedSubjects: m.assigned_subjects,
      assignedBatches: m.assigned_batches,
      status: m.status,
      institute: m.institutes,
    }));
  }

  const db = loadDevDb();
  return db.instituteMembers
    .filter((m) => m.userId === userId && m.status !== 'revoked')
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
    if (!membership && !isPlatformAdmin) {
      throw new Error('403 Forbidden: You are not an active member of this institute.');
    }
    const institute = db.institutes.find((i) => i.id === instituteId);
    if (!institute) throw new Error('Institute not found.');

    const isAdmin = isPlatformAdmin || membership.memberRole === 'institute_admin';
    const allMembers = db.instituteMembers.filter((m) => m.instituteId === instituteId);

    // Least-privilege scoping: faculty only see their own assignment record, never full admin roster controls
    return {
      institute,
      viewerRole: isAdmin ? 'institute_admin' : 'institute_faculty',
      canManageInstitute: isAdmin,
      members: isAdmin ? allMembers : allMembers.filter((m) => m.userId === userId),
    };
  }

  const { data: inst } = await supabase.from('institutes').select('*').eq('id', instituteId).single();
  const { data: members } = await supabase
    .from('institute_members')
    .select('*')
    .eq('institute_id', instituteId);
  const viewerMember = (members || []).find((m) => m.user_id === userId && m.status === 'active');
  if (!viewerMember) throw new Error('403 Forbidden: Not an active member of this institute.');
  const isAdmin = viewerMember.member_role === 'institute_admin';
  return {
    institute: inst,
    viewerRole: viewerMember.member_role,
    canManageInstitute: isAdmin,
    members: isAdmin ? members : [viewerMember],
  };
}

export async function inviteInstituteFaculty(actorUserId, instituteId, invite) {
  if (!actorUserId || !instituteId) throw new Error('Authorization required.');
  if (!invite.email?.trim() || !invite.fullName?.trim()) {
    throw new Error('Faculty name and email are required.');
  }

  if (!isSupabaseConfigured) {
    const db = loadDevDb();
    const actorMembership = db.instituteMembers.find(
      (m) =>
        m.instituteId === instituteId &&
        m.userId === actorUserId &&
        m.memberRole === 'institute_admin' &&
        m.status === 'active'
    );
    const actorUser = db.users.find((u) => u.id === actorUserId);
    if (!actorMembership && !actorUser?.roles?.includes('platform_admin')) {
      throw new Error('403 Forbidden: Only an active Institute Administrator can invite faculty.');
    }

    const memberRole =
      invite.memberRole === 'institute_admin' ? 'institute_admin' : 'institute_faculty';
    const targetUser = db.users.find(
      (u) => u.email.toLowerCase() === invite.email.trim().toLowerCase()
    );

    const newMember = {
      id: `dev-mem-${Date.now()}`,
      instituteId,
      userId: targetUser ? targetUser.id : `invited-${Date.now()}`,
      fullName: invite.fullName.trim(),
      email: invite.email.trim().toLowerCase(),
      memberRole,
      assignedSubjects: invite.assignedSubjects || [],
      assignedBatches: invite.assignedBatches || ['Default-Batch'],
      status: targetUser ? 'active' : 'invited',
      qualifications: (invite.qualifications || '').trim(),
      experienceYears: Number(invite.experienceYears) || 0,
    };
    if (targetUser && !targetUser.roles.includes(memberRole)) {
      targetUser.roles.push(memberRole);
    }
    db.instituteMembers.push(newMember);
    saveDevDb(db);
    return newMember;
  }

  throw new Error('Supabase faculty invite requires Edge Function email dispatch.');
}

// ---------------------------------------------------------------------------
// Notifications & Global Phase 1 Search
// ---------------------------------------------------------------------------

export async function listNotifications(userId) {
  if (!userId) return [];
  if (isSupabaseConfigured && supabase) {
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    return (data || []).map((n) => ({
      id: n.id,
      userId: n.user_id,
      category: n.category,
      title: n.title,
      body: n.body,
      actionUrl: n.action_url,
      isRead: n.is_read,
      createdAt: n.created_at,
    }));
  }
  const db = loadDevDb();
  return db.notifications.filter((n) => n.userId === userId);
}

export async function markNotificationRead(userId, notificationId) {
  if (!userId) return;
  if (isSupabaseConfigured && supabase) {
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notificationId)
      .eq('user_id', userId);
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
