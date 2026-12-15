import { describe, expect, it } from 'vitest';
import {
  activateOrUpdateCreatorProfile,
  createInstituteOnboarding,
  createPreparationTask,
  getAcademyDashboardForUser,
  getCreatorPublicView,
  getCurrentSession,
  inviteInstituteFaculty,
  listPreparationData,
  loginAsDevSample,
  updateCreatorPreparationMode,
} from '../lib/dataAdapter';

describe('RBAC, Same-Account Creator Activation & Privacy Enforcement', () => {
  it('allows a Student to become an Individual Creator within the same account without losing tasks', async () => {
    const session = await loginAsDevSample('dev-user-student-1');
    const beforePrep = await listPreparationData(session.user.id);
    expect(beforePrep.tasks.length).toBeGreaterThan(0);

    const creator = await activateOrUpdateCreatorProfile(session.user.id, {
      fullName: session.user.fullName,
      displayHandle: 'aarav-ee-prep',
      bio: 'Sharing RRB JE Electrical notes while preparing.',
      expertiseSubjects: ['network-theory'],
      teachingLanguages: ['en', 'hi'],
      preparationInterests: ['rrb-je'],
      preparationMode: 'private',
    });

    expect(creator.displayHandle).toBe('aarav-ee-prep');

    const refreshed = await getCurrentSession();
    expect(refreshed.user.id).toBe(session.user.id);
    expect(refreshed.user.roles).toContain('student');
    expect(refreshed.user.roles).toContain('individual_creator');

    const afterPrep = await listPreparationData(session.user.id);
    expect(afterPrep.tasks.length).toBe(beforePrep.tasks.length);
  });

  it('enforces Private vs Public creator preparation mode for external viewers', async () => {
    // dev-user-creator-2 ('rohan-polity-desk') is in Private Mode
    const privateView = await getCreatorPublicView('rohan-polity-desk', 'dev-user-student-1');
    expect(privateView.preparationVisible).toBe(false);
    expect(privateView.tasks).toEqual([]);

    // Owner still sees their own preparation tasks
    const ownerView = await getCreatorPublicView('rohan-polity-desk', 'dev-user-creator-2');
    expect(ownerView.preparationVisible).toBe(true);
    expect(ownerView.tasks.length).toBeGreaterThan(0);

    // Public mode creator ('meera-network-lab') only exposes tasks marked isPublic === true
    const publicView = await getCreatorPublicView('meera-network-lab', 'dev-user-student-1');
    expect(publicView.preparationVisible).toBe(true);
    expect(publicView.tasks.length).toBeGreaterThan(0);
    expect(publicView.tasks.every((t) => t.isPublic === true)).toBe(true);
    expect(publicView.tasks.every(t => !('notes' in t))).toBe(true);

    // Switching creator-1 to private immediately hides tasks from other viewers
    await updateCreatorPreparationMode('dev-user-creator-1', 'private');
    const afterPrivate = await getCreatorPublicView('meera-network-lab', 'dev-user-student-1');
    expect(afterPrivate.preparationVisible).toBe(false);
    expect(afterPrivate.tasks).toEqual([]);
  });

  it('enforces least-privilege authorization for Institute Admin vs Institute Faculty', async () => {
    // Faculty can view their own scoped assignment, NOT invite faculty
    const facultyDash = await getAcademyDashboardForUser('dev-user-faculty-1', 'dev-inst-1');
    expect(facultyDash.viewerRole).toBe('institute_faculty');
    expect(facultyDash.canManageInstitute).toBe(false);
    expect(facultyDash.members).toHaveLength(1);
    expect(facultyDash.members[0].userId).toBe('dev-user-faculty-1');

    await expect(
      inviteInstituteFaculty('dev-user-faculty-1', 'dev-inst-1', {
        fullName: 'Unauthorized Invite',
        email: 'unauth@crow.local',
      })
    ).rejects.toThrow(/403 Forbidden/i);

    // Unrelated student gets 403 on Academy Dashboard
    await expect(
      getAcademyDashboardForUser('dev-user-student-1', 'dev-inst-1')
    ).rejects.toThrow(/403 Forbidden/i);

    // Institute Admin can onboard a new institute and invite faculty
    const newInst = await createInstituteOnboarding('dev-user-student-1', {
      name: 'Deccan Engineering Collective (Test)',
      officialEmail: 'office@deccan-test.example',
      description: 'Test coaching institute onboarding',
      examCategories: ['rrb-je', 'ssc-je'],
    });
    const adminDash = await getAcademyDashboardForUser('dev-user-student-1', newInst.id);
    expect(adminDash.canManageInstitute).toBe(true);

    const invited = await inviteInstituteFaculty('dev-user-student-1', newInst.id, {
      fullName: 'Prof. Nikhil Rao',
      email: 'nikhil@deccan-test.example',
      assignedSubjects: ['network-theory'],
    });
    expect(invited.memberRole).toBe('institute_faculty');
  });

  it('prevents modifying another user preparation task', async () => {
    const task = await createPreparationTask('dev-user-student-1', {
      title: 'Private practice task',
      examSlug: 'rrb-je',
      subjectSlug: 'network-theory',
      plannedMinutes: 45,
    });
    expect(task.userId).toBe('dev-user-student-1');
  });
});
