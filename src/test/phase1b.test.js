import { describe, it, expect, vi } from 'vitest';
import { runtimeConfig } from '../lib/runtimeConfig';
import { normalize, query } from '../lib/database';
import {
  loginAsDevSample, getCurrentSession, getAcademyDashboardForUser, createInstituteOnboarding,
  inviteInstituteFaculty, listAcademyInvitations, acceptAcademyInvitation, updateStudentProfile,
  activateOrUpdateCreatorProfile, getCreatorPublicView, updateCreatorPreparationMode,
} from '../lib/dataAdapter';

const student = 'dev-user-student-1';
const admin = 'dev-user-inst-admin-1';
const institute = 'dev-inst-1';
const invitation = {
  fullName: 'Example', email: 'aspirant.dev@crow.local', assignedSubjects: ['network-theory'],
  assignedBatches: ['A'],
};

describe('Client configuration and response handling', () => {
  it('requires a complete backend for production and rejects partial configuration', () => {
    expect(runtimeConfig({}, true).mode).toBe('development');
    expect(runtimeConfig({}, false).mode).toBe('invalid');
    expect(runtimeConfig({ VITE_APP_ENV: 'production' }, true).mode).toBe('invalid');
    expect(runtimeConfig({ VITE_SUPABASE_URL: 'https://test.invalid' }, true).mode).toBe('invalid');
  });

  it('rejects privileged key formats and passes only explicitly public settings', () => {
    const env = { VITE_SUPABASE_URL: 'https://test.invalid', VITE_SERVICE_ROLE_KEY: 'canary' };
    for (const key of ['sb_secret_synthetic', 'x.' + btoa('{"role":"service_role"}') + '.x']) {
      expect(runtimeConfig({ ...env, VITE_SUPABASE_ANON_KEY: key }, false)).toEqual({ mode: 'invalid' });
    }
    const valid = runtimeConfig({ ...env, VITE_SUPABASE_ANON_KEY: 'sb_publishable_synthetic' }, false);
    expect(valid.mode).toBe('supabase');
    expect(JSON.stringify(valid)).not.toContain('canary');
  });

  it('normalizes nested roster, task and profile data', () => {
    expect(normalize({ can_manage_institute: false, members: [
      { assigned_subjects: ['test'], member_role: 'institute_faculty', full_name: 'Sample' },
    ], task_date: '2026-12-15', verification_status: null })).toEqual({
      canManageInstitute: false, members: [{ assignedSubjects: ['test'], memberRole: 'institute_faculty',
        fullName: 'Sample' }], taskDate: '2026-12-15', verificationStatus: null,
    });
  });

  it('reports failed database operations without leaking server detail', async () => {
    await expect(query({ error: { code: '42501', message: 'internal' } })).rejects.toThrow(/^Access denied/);
    await expect(query({ error: { message: 'internal' } })).rejects.toThrow(/^Database operation failed/);
    await expect(query({ data: [] })).resolves.toEqual([]);
  });
});

describe('Development adapter regressions, not RLS proof', () => {
  it('ignores protected profile fields and activates the same creator once', async () => {
    await loginAsDevSample(student);
    await updateStudentProfile(student, { roles: ['platform_admin'], accountStatus: 'suspended' });
    const payload = { bio: 'Sample', displayHandle: 'case-study', verificationStatus: 'verified' };
    await activateOrUpdateCreatorProfile(student, payload);
    const creator = await activateOrUpdateCreatorProfile(student, payload);
    expect(creator.verificationStatus).toBe('unverified');
    expect((await getCurrentSession()).user.roles).toEqual(['student', 'individual_creator']);
  });

  it.each(['suspended','pending_deletion'])('does not restore or quick-login a %s account', async state => {
    await loginAsDevSample(student);
    const db = JSON.parse(localStorage.getItem('crow_dev_db_v1'));
    db.users.find(u => u.id === student).accountStatus = state;
    localStorage.setItem('crow_dev_db_v1', JSON.stringify(db));
    expect(await getCurrentSession()).toBeNull();
    await expect(loginAsDevSample(student)).rejects.toThrow();
  });

  it('prevents role injection, cross-institute invites and access to other rosters', async () => {
    const created = await createInstituteOnboarding(student, { name: 'Fixture', officialEmail: 'office@example.invalid' });
    const dashboard = await getAcademyDashboardForUser(student, created.id);
    expect(dashboard.canManageInstitute).toBe(true);
    expect(dashboard.members).toHaveLength(1);
    await expect(getAcademyDashboardForUser(admin, created.id)).rejects.toThrow(/403/);
    await expect(inviteInstituteFaculty(admin, created.id, invitation)).rejects.toThrow(/403/);
    await expect(inviteInstituteFaculty(student, created.id, { ...invitation, memberRole: 'platform_admin' }))
      .rejects.toThrow(/Invalid/);
  });

  it('requires recipient acceptance once and preserves faculty scope', async () => {
    await loginAsDevSample(admin);
    const entry = await inviteInstituteFaculty(admin, institute, invitation);
    await expect(acceptAcademyInvitation(entry.id)).rejects.toThrow();
    await expect(getAcademyDashboardForUser(student, institute)).rejects.toThrow(/403/);
    await loginAsDevSample(student);
    expect(await listAcademyInvitations()).toHaveLength(1);
    await acceptAcademyInvitation(entry.id);
    await expect(acceptAcademyInvitation(entry.id)).rejects.toThrow();
    const dashboard = await getAcademyDashboardForUser(student, institute);
    expect(dashboard.canManageInstitute).toBe(false);
    expect(dashboard.members).toHaveLength(1);
    expect(dashboard.members[0].assignedBatches).toEqual(['A']);
    await expect(inviteInstituteFaculty(student, institute, invitation)).rejects.toThrow(/403/);
  });

  it('rejects expired invitations', async () => {
    vi.useFakeTimers();
    try {
      const entry = await inviteInstituteFaculty(admin, institute, invitation);
      await loginAsDevSample(student);
      vi.advanceTimersByTime(7 * 86400000);
      expect(await listAcademyInvitations()).toEqual([]);
      await expect(acceptAcademyInvitation(entry.id)).rejects.toThrow();
    } finally { vi.useRealTimers(); }
  });

  it('keeps the teaching profile but removes selected tasks in private mode', async () => {
    const view = () => getCreatorPublicView('meera-network-lab', student);
    const selected = (await view()).tasks;
    expect(selected).toHaveLength(1);
    expect(selected[0]).not.toHaveProperty('notes');
    await updateCreatorPreparationMode('dev-user-creator-1', 'private');
    expect((await view()).creator.bio).toBeTruthy();
    expect((await view()).tasks).toEqual([]);
  });
});
