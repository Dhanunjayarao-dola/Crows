import { describe, expect, it } from 'vitest';
import {
  completePasswordReset,
  deleteOwnAccount,
  getCurrentSession,
  loginWithEmail,
  logout,
  registerWithEmail,
  requestPasswordReset,
  updateStudentProfile,
  verifyEmail,
} from '../lib/dataAdapter';

describe('Authentication, Onboarding & Account Deletion', () => {
  it('supports registration, email verification gate, login, onboarding, password reset, and account deletion', async () => {
    const email = 'new.aspirant@crow.local';

    // 1. Register
    const reg = await registerWithEmail({
      email,
      password: 'StrongPassword123!',
      fullName: 'Priya Menon',
    });
    expect(reg.requiresVerification).toBe(true);
    expect(reg.devVerificationCode).toBeTruthy();
    expect(reg.devVerificationCode).toMatch(/^\d{8}$/);

    // 2. Unverified user cannot log in
    await expect(
      loginWithEmail({ email, password: 'StrongPassword123!' })
    ).rejects.toThrow(/verify your email/i);

    // 3. Verify email and auto-sign in
    const verified = await verifyEmail({ email, code: reg.devVerificationCode });
    expect(verified.verified).toBe(true);

    const session = await getCurrentSession();
    expect(session.user.email).toBe(email);
    expect(session.user.roles).toContain('student');

    // 4. Complete Student Onboarding
    const updated = await updateStudentProfile(session.user.id, {
      fullName: 'Priya Menon',
      targetExamSlugs: ['rrb-je', 'gate'],
      targetSubjectSlugs: ['network-theory', 'control-systems'],
      preferredLanguages: ['en', 'hi'],
      preparationStage: 'revision',
      privacyLevel: 'private',
      onboardingCompleted: true,
    });
    expect(updated.onboardingCompleted).toBe(true);
    expect(updated.targetExamSlugs).toEqual(['rrb-je', 'gate']);

    // 5. Logout & password reset
    await logout();
    expect(await getCurrentSession()).toBeNull();

    const resetReq = await requestPasswordReset(email);
    expect(resetReq.devResetToken).toBeTruthy();

    await completePasswordReset({
      email,
      token: resetReq.devResetToken,
      newPassword: 'UpdatedPassword999!',
    });

    const relogin = await loginWithEmail({ email, password: 'UpdatedPassword999!' });
    expect(relogin.user.email).toBe(email);

    // 6. Account deletion requires matching email and removes session
    await expect(deleteOwnAccount(relogin.user.id, 'wrong@crow.local')).rejects.toThrow(
      /does not match/i
    );
    const del = await deleteOwnAccount(relogin.user.id, email);
    expect(del.deleted).toBe(true);
    expect(await getCurrentSession()).toBeNull();
  });
});
