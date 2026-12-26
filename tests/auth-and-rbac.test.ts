import { describe, expect, test } from 'bun:test';
import { NextRequest } from 'next/server';
import {
  validatePasswordStrength,
  hashPasswordScrypt,
  hashPasswordLegacySha256,
  verifyPasswordCompat,
  issuePlatformToken,
  verifyPlatformToken,
  requirePlatformAdmin,
  requirePlatformStudent,
  createPasswordResetToken,
  verifyPasswordResetToken,
  markResetTokenUsed,
} from '@/lib/security/student-admin-auth';

describe('CampusX Password Management & RBAC Security', () => {
  test('validatePasswordStrength enforces minimum length, upper, lower, and digit', () => {
    expect(validatePasswordStrength('short1A').valid).toBe(false);
    expect(validatePasswordStrength('alllowercase1').valid).toBe(false);
    expect(validatePasswordStrength('ALLUPPERCASE1').valid).toBe(false);
    expect(validatePasswordStrength('NoNumbersHere').valid).toBe(false);
    expect(validatePasswordStrength('CampusX2026').valid).toBe(true);
  });

  test('scrypt password hashing verifies accurately and rejects wrong passwords', () => {
    const hash = hashPasswordScrypt('SecurePass99');
    expect(hash.startsWith('scrypt$')).toBe(true);

    const ok = verifyPasswordCompat('SecurePass99', hash);
    expect(ok.valid).toBe(true);
    expect(ok.needsUpgrade).toBe(false);

    const bad = verifyPasswordCompat('WrongPass99', hash);
    expect(bad.valid).toBe(false);
  });

  test('legacy SHA-256 password hash verifies and flags transparent upgrade', () => {
    const legacy = hashPasswordLegacySha256('LegacyPass42');
    const res = verifyPasswordCompat('LegacyPass42', legacy);
    expect(res.valid).toBe(true);
    expect(res.needsUpgrade).toBe(true);

    const bad = verifyPasswordCompat('WrongLegacy42', legacy);
    expect(bad.valid).toBe(false);
  });

  test('password reset token lifecycle handles valid, single-use, expired, and invalid tokens', async () => {
    const { rawToken } = await createPasswordResetToken({
      studentId: 'std_test_reset',
      email: 'reset.student@asu.edu.jo',
      ttlMs: 60_000,
    });

    const firstCheck = await verifyPasswordResetToken(rawToken);
    expect(firstCheck.valid).toBe(true);
    expect(firstCheck.record?.studentId).toBe('std_test_reset');

    // Mark as used and confirm replay is rejected
    await markResetTokenUsed(firstCheck.record!.tokenHash, firstCheck.record!.source);
    const replayCheck = await verifyPasswordResetToken(rawToken);
    expect(replayCheck.valid).toBe(false);
    expect(replayCheck.reason).toBe('used');

    // Expired token is rejected
    const expired = await createPasswordResetToken({
      studentId: 'std_expired',
      email: 'expired@asu.edu.jo',
      ttlMs: -5_000,
    });
    const expiredCheck = await verifyPasswordResetToken(expired.rawToken);
    expect(expiredCheck.valid).toBe(false);
    expect(expiredCheck.reason).toBe('expired');

    // Invalid / tampered token is rejected
    const bogusCheck = await verifyPasswordResetToken('invalid-short-token');
    expect(bogusCheck.valid).toBe(false);
    expect(bogusCheck.reason).toBe('invalid');
  });

  test('platform RBAC strictly isolates student tokens from admin endpoints and vice versa', () => {
    const studentToken = issuePlatformToken({
      role: 'student',
      studentId: 'std_101',
      universityId: '202310101',
      email: 'student101@asu.edu.jo',
      fullName: 'Test Student',
    }).token;

    const adminToken = issuePlatformToken({
      role: 'admin',
      adminId: 'adm_101',
      username: 'asuadmin',
      fullName: 'ASU Admin',
      department: 'IT Directorate',
    }).token;

    const reqAsStudent = new NextRequest('http://localhost:3000/api/admin/manage', {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    const reqAsAdmin = new NextRequest('http://localhost:3000/api/admin/manage', {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const reqTampered = new NextRequest('http://localhost:3000/api/admin/manage', {
      headers: { Authorization: `Bearer ${adminToken}tampered` },
    });
    const reqAnon = new NextRequest('http://localhost:3000/api/admin/manage');

    // Student cannot pass admin check
    expect(requirePlatformAdmin(reqAsStudent)).toBeNull();
    expect(requirePlatformStudent(reqAsStudent)?.studentId).toBe('std_101');

    // Admin cannot impersonate student on student-only endpoints
    expect(requirePlatformAdmin(reqAsAdmin)?.adminId).toBe('adm_101');
    expect(requirePlatformStudent(reqAsAdmin)).toBeNull();

    // Tampered & unauthenticated requests fail closed
    expect(verifyPlatformToken(`${adminToken}tampered`)).toBeNull();
    expect(requirePlatformAdmin(reqTampered)).toBeNull();
    expect(requirePlatformAdmin(reqAnon)).toBeNull();
  });
});
