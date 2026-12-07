import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AppError, runInTransaction } from '../config/db.js';
import { env, parseDurationToMs } from '../config/env.js';
import { DoctorProfile, PatientProfile, RefreshToken, User, type IUser } from '../models/index.js';
import type {
  AuthenticatedActor,
  DoctorProfileDTO,
  PatientProfileDTO,
  SessionInfoDTO,
  UserDTO,
  UserRole,
  WorkingShift,
} from '../types/contracts.js';
import { recordAuditLog } from './audit.service.js';

export interface RequestContext {
  ipAddress?: string;
  userAgent?: string;
}

export interface AuthTokenPair {
  accessToken: string;
  refreshToken: string;
  accessMaxAgeMs: number;
  refreshMaxAgeMs: number;
}

export interface AuthSessionResult {
  user: UserDTO;
  doctorProfile?: DoctorProfileDTO | null;
  patientProfile?: PatientProfileDTO | null;
  tokens: AuthTokenPair;
}

interface AccessJwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  doctorProfileId?: string;
  patientProfileId?: string;
  type: 'access';
}

interface RefreshJwtPayload {
  sub: string;
  familyId: string;
  jti: string;
  type: 'refresh';
}

const BCRYPT_ROUNDS = 12;

const DEFAULT_DOCTOR_SHIFTS: WorkingShift[] = [1, 2, 3, 4, 5].map((dayOfWeek) => ({
  dayOfWeek,
  startTime: '09:00',
  endTime: '17:00',
  breakStart: '13:00',
  breakEnd: '14:00',
  isAvailable: true,
}));

export function sha256(value: string): string {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function verifyAccessToken(token: string): AuthenticatedActor {
  try {
    const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessJwtPayload;
    if (decoded.type !== 'access' || !decoded.sub) {
      throw new AppError('Invalid access token.', 401, 'INVALID_TOKEN');
    }
    return {
      userId: decoded.sub,
      email: decoded.email,
      role: decoded.role,
      doctorProfileId: decoded.doctorProfileId,
      patientProfileId: decoded.patientProfileId,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError('Authentication token expired or invalid.', 401, 'UNAUTHORIZED');
  }
}

async function resolveActorIds(user: IUser): Promise<{
  doctorProfileId?: string;
  patientProfileId?: string;
}> {
  if (user.role === 'doctor') {
    const doc = await DoctorProfile.findOne({ userId: user._id }).select('_id').lean();
    return { doctorProfileId: doc?._id.toString() };
  }
  if (user.role === 'patient') {
    const pat = await PatientProfile.findOne({ userId: user._id }).select('_id').lean();
    return { patientProfileId: pat?._id.toString() };
  }
  return {};
}

async function issueTokenPair(
  user: IUser,
  context: RequestContext,
  existingFamilyId?: string
): Promise<AuthTokenPair> {
  const actorIds = await resolveActorIds(user);
  const accessMaxAgeMs = parseDurationToMs(env.JWT_ACCESS_EXPIRES_IN, 15 * 60 * 1000);
  const refreshMaxAgeMs = parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN, 7 * 24 * 60 * 60 * 1000);
  const familyId = existingFamilyId ?? crypto.randomUUID();
  const jti = crypto.randomUUID();

  const accessToken = jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
      role: user.role,
      doctorProfileId: actorIds.doctorProfileId,
      patientProfileId: actorIds.patientProfileId,
      type: 'access',
    } satisfies AccessJwtPayload,
    env.JWT_ACCESS_SECRET,
    { expiresIn: Math.floor(accessMaxAgeMs / 1000) }
  );

  const refreshToken = jwt.sign(
    {
      sub: user._id.toString(),
      familyId,
      jti,
      type: 'refresh',
    } satisfies RefreshJwtPayload,
    env.JWT_REFRESH_SECRET,
    { expiresIn: Math.floor(refreshMaxAgeMs / 1000) }
  );

  await RefreshToken.create({
    userId: user._id,
    familyId,
    tokenHash: sha256(refreshToken),
    expiresAt: new Date(Date.now() + refreshMaxAgeMs),
    userAgent: context.userAgent?.slice(0, 280),
    ipAddress: context.ipAddress,
  });

  return {
    accessToken,
    refreshToken,
    accessMaxAgeMs,
    refreshMaxAgeMs,
  };
}

export interface SignupInput {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  role: 'patient' | 'doctor';
  phone?: string;
  timezone?: string;
  doctorDetails?: {
    specialty: string;
    licenseNumber: string;
    qualifications?: string[];
    yearsOfExperience: number;
    consultationFee: number;
    clinicAddress: string;
    bio?: string;
    languages?: string[];
  };
  patientDetails?: {
    dateOfBirth?: string;
    gender?: 'male' | 'female' | 'non-binary' | 'prefer-not-to-say';
    bloodGroup?: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'Unknown';
    allergies?: string[];
  };
}

export async function signupUser(
  input: SignupInput,
  context: RequestContext
): Promise<AuthSessionResult> {
  const email = input.email.toLowerCase().trim();
  const existing = await User.findOne({ email }).lean();
  if (existing) {
    throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
  }

  if (input.role === 'doctor') {
    if (!input.doctorDetails) {
      throw new AppError('Doctor profile details are required for clinician registration.', 400, 'DOCTOR_DETAILS_REQUIRED');
    }
    const existingLicense = await DoctorProfile.findOne({
      licenseNumber: input.doctorDetails.licenseNumber.trim(),
    }).lean();
    if (existingLicense) {
      throw new AppError('Medical license number is already registered.', 409, 'LICENSE_EXISTS');
    }
  }

  const passwordHash = await hashPassword(input.password);

  const created = await runInTransaction(async (session) => {
    const [user] = await User.create(
      [
        {
          email,
          passwordHash,
          firstName: input.firstName.trim(),
          lastName: input.lastName.trim(),
          role: input.role,
          phone: input.phone?.trim(),
          timezone: input.timezone || 'UTC',
          lastLoginAt: new Date(),
        },
      ],
      session ? { session } : undefined
    );

    if (input.role === 'doctor' && input.doctorDetails) {
      await DoctorProfile.create(
        [
          {
            userId: user._id,
            specialty: input.doctorDetails.specialty.trim(),
            licenseNumber: input.doctorDetails.licenseNumber.trim(),
            qualifications: input.doctorDetails.qualifications ?? ['MD'],
            yearsOfExperience: input.doctorDetails.yearsOfExperience,
            consultationFee: input.doctorDetails.consultationFee,
            currency: 'INR',
            clinicAddress: input.doctorDetails.clinicAddress.trim(),
            bio: input.doctorDetails.bio ?? '',
            languages: input.doctorDetails.languages ?? ['English'],
            timezone: input.timezone || 'America/New_York',
            verificationStatus: 'pending',
            workingShifts: DEFAULT_DOCTOR_SHIFTS,
          },
        ],
        session ? { session } : undefined
      );
    } else {
      await PatientProfile.create(
        [
          {
            userId: user._id,
            dateOfBirth: input.patientDetails?.dateOfBirth || '1992-01-01',
            gender: input.patientDetails?.gender || 'prefer-not-to-say',
            bloodGroup: input.patientDetails?.bloodGroup || 'Unknown',
            allergies: input.patientDetails?.allergies ?? [],
          },
        ],
        session ? { session } : undefined
      );
    }

    await recordAuditLog({
      actorId: user._id.toString(),
      actorRole: user.role,
      actorEmail: user.email,
      action: 'auth.signup',
      resourceType: 'User',
      resourceId: user._id.toString(),
      ipAddress: context.ipAddress,
      session,
    });

    return user;
  });

  const tokens = await issueTokenPair(created, context);
  const profileState = await getProfileBundleForUser(created);

  return {
    user: created.toDTO(),
    ...profileState,
    tokens,
  };
}

export async function loginUser(
  email: string,
  password: string,
  context: RequestContext
): Promise<AuthSessionResult> {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash');

  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    await recordAuditLog({
      actorRole: 'anonymous',
      actorEmail: normalizedEmail,
      action: 'auth.login_failed',
      resourceType: 'User',
      outcome: 'failure',
      ipAddress: context.ipAddress,
      metadata: { reason: 'invalid_credentials' },
    });
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  if (!user.isActive) {
    await recordAuditLog({
      actorId: user._id.toString(),
      actorRole: user.role,
      actorEmail: user.email,
      action: 'auth.login_blocked',
      resourceType: 'User',
      resourceId: user._id.toString(),
      outcome: 'blocked',
      ipAddress: context.ipAddress,
    });
    throw new AppError('This account has been suspended by administration.', 403, 'ACCOUNT_INACTIVE');
  }

  user.lastLoginAt = new Date();
  await user.save();

  const tokens = await issueTokenPair(user, context);
  const profileState = await getProfileBundleForUser(user);

  await recordAuditLog({
    actorId: user._id.toString(),
    actorRole: user.role,
    actorEmail: user.email,
    action: 'auth.login',
    resourceType: 'User',
    resourceId: user._id.toString(),
    ipAddress: context.ipAddress,
  });

  return {
    user: user.toDTO(),
    ...profileState,
    tokens,
  };
}

export async function rotateRefreshToken(
  refreshTokenRaw: string,
  context: RequestContext
): Promise<AuthSessionResult> {
  let decoded: RefreshJwtPayload;
  try {
    decoded = jwt.verify(refreshTokenRaw, env.JWT_REFRESH_SECRET) as RefreshJwtPayload;
    if (decoded.type !== 'refresh' || !decoded.sub || !decoded.familyId) {
      throw new Error('Malformed refresh token');
    }
  } catch {
    throw new AppError('Refresh token invalid or expired.', 401, 'INVALID_REFRESH_TOKEN');
  }

  const tokenHash = sha256(refreshTokenRaw);
  const existingRecord = await RefreshToken.findOne({ tokenHash });

  if (!existingRecord) {
    // Possible reuse of a token outside DB or already rotated & purged -> revoke family proactively
    await RefreshToken.updateMany(
      { userId: decoded.sub, familyId: decoded.familyId, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } }
    );
    await recordAuditLog({
      actorId: decoded.sub,
      actorRole: 'anonymous',
      action: 'auth.refresh_unknown_token',
      resourceType: 'RefreshToken',
      outcome: 'blocked',
      ipAddress: context.ipAddress,
      metadata: { familyId: decoded.familyId },
    });
    throw new AppError('Session invalidated. Please sign in again.', 401, 'REFRESH_TOKEN_INVALID');
  }

  if (existingRecord.revokedAt || existingRecord.replacedByTokenHash) {
    // Refresh token reuse attack detected — revoke entire family immediately!
    await RefreshToken.updateMany(
      { familyId: existingRecord.familyId, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } }
    );
    await recordAuditLog({
      actorId: existingRecord.userId.toString(),
      actorRole: 'anonymous',
      action: 'auth.refresh_reuse_detected',
      resourceType: 'RefreshToken',
      resourceId: existingRecord._id.toString(),
      outcome: 'blocked',
      ipAddress: context.ipAddress,
      metadata: { familyId: existingRecord.familyId },
    });
    throw new AppError(
      'Refresh token reuse detected. All sessions in this family were revoked.',
      401,
      'TOKEN_REUSE_DETECTED'
    );
  }

  if (existingRecord.expiresAt.getTime() <= Date.now()) {
    throw new AppError('Refresh token has expired.', 401, 'REFRESH_TOKEN_EXPIRED');
  }

  const user = await User.findById(existingRecord.userId);
  if (!user || !user.isActive) {
    throw new AppError('User account unavailable.', 401, 'ACCOUNT_UNAVAILABLE');
  }

  const nextTokens = await issueTokenPair(user, context, existingRecord.familyId);
  existingRecord.revokedAt = new Date();
  existingRecord.replacedByTokenHash = sha256(nextTokens.refreshToken);
  await existingRecord.save();

  const profileState = await getProfileBundleForUser(user);

  return {
    user: user.toDTO(),
    ...profileState,
    tokens: nextTokens,
  };
}

export async function logoutSession(
  refreshTokenRaw: string | undefined,
  actor?: AuthenticatedActor,
  context?: RequestContext
): Promise<void> {
  if (refreshTokenRaw) {
    const hash = sha256(refreshTokenRaw);
    const existing = await RefreshToken.findOne({ tokenHash: hash });
    if (existing) {
      await RefreshToken.updateMany(
        { familyId: existing.familyId, revokedAt: { $exists: false } },
        { $set: { revokedAt: new Date() } }
      );
    }
  }

  if (actor) {
    await recordAuditLog({
      actorId: actor.userId,
      actorRole: actor.role,
      actorEmail: actor.email,
      action: 'auth.logout',
      resourceType: 'User',
      resourceId: actor.userId,
      ipAddress: context?.ipAddress,
    });
  }
}

export async function requestPasswordReset(
  email: string,
  context: RequestContext
): Promise<{ resetTokenPreview?: string }> {
  const normalizedEmail = email.toLowerCase().trim();
  const user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    // Always avoid user enumeration externally
    return {};
  }

  const rawToken = crypto.randomBytes(24).toString('hex');
  user.passwordResetTokenHash = sha256(rawToken);
  user.passwordResetExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await user.save();

  await recordAuditLog({
    actorId: user._id.toString(),
    actorRole: user.role,
    actorEmail: user.email,
    action: 'auth.password_reset_requested',
    resourceType: 'User',
    resourceId: user._id.toString(),
    ipAddress: context.ipAddress,
  });

  if (env.NODE_ENV !== 'production') {
    return { resetTokenPreview: rawToken };
  }
  return {};
}

export async function confirmPasswordReset(
  rawToken: string,
  newPassword: string,
  context: RequestContext
): Promise<void> {
  const tokenHash = sha256(rawToken.trim());
  const user = await User.findOne({
    passwordResetTokenHash: tokenHash,
    passwordResetExpiresAt: { $gt: new Date() },
  }).select('+passwordResetTokenHash +passwordResetExpiresAt +passwordHash');

  if (!user) {
    throw new AppError('Password reset token is invalid or has expired.', 400, 'INVALID_RESET_TOKEN');
  }

  user.passwordHash = await hashPassword(newPassword);
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  await user.save();

  await RefreshToken.updateMany(
    { userId: user._id, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date() } }
  );

  await recordAuditLog({
    actorId: user._id.toString(),
    actorRole: user.role,
    actorEmail: user.email,
    action: 'auth.password_reset_completed',
    resourceType: 'User',
    resourceId: user._id.toString(),
    ipAddress: context.ipAddress,
  });
}

export async function getProfileBundleForUser(user: IUser): Promise<{
  doctorProfile?: DoctorProfileDTO | null;
  patientProfile?: PatientProfileDTO | null;
}> {
  if (user.role === 'doctor') {
    const doc = await DoctorProfile.findOne({ userId: user._id }).lean();
    if (!doc) return { doctorProfile: null };
    return {
      doctorProfile: {
        id: doc._id.toString(),
        userId: doc.userId.toString(),
        user: {
          id: user._id.toString(),
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          fullName: `${user.firstName} ${user.lastName}`.trim(),
          avatarUrl: user.avatarUrl,
          phone: user.phone,
        },
        specialty: doc.specialty,
        subSpecialties: doc.subSpecialties,
        licenseNumber: doc.licenseNumber,
        qualifications: doc.qualifications,
        yearsOfExperience: doc.yearsOfExperience,
        consultationFee: doc.consultationFee,
        currency: doc.currency,
        bio: doc.bio,
        languages: doc.languages,
        clinicAddress: doc.clinicAddress,
        timezone: doc.timezone,
        slotDurationMinutes: doc.slotDurationMinutes,
        bufferMinutes: doc.bufferMinutes,
        rating: doc.rating,
        reviewCount: doc.reviewCount,
        verificationStatus: doc.verificationStatus,
        verifiedAt: doc.verifiedAt?.toISOString(),
        verificationNotes: doc.verificationNotes,
        workingShifts: doc.workingShifts,
        blockedDates: doc.blockedDates,
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
      },
    };
  }

  if (user.role === 'patient') {
    const pat = await PatientProfile.findOne({ userId: user._id }).lean();
    if (!pat) return { patientProfile: null };
    return {
      patientProfile: {
        id: pat._id.toString(),
        userId: pat.userId.toString(),
        user: {
          id: user._id.toString(),
          email: user.email,
          firstName: user.firstName,
          lastName: user.lastName,
          fullName: `${user.firstName} ${user.lastName}`.trim(),
          avatarUrl: user.avatarUrl,
          phone: user.phone,
          timezone: user.timezone,
        },
        dateOfBirth: pat.dateOfBirth,
        gender: pat.gender,
        bloodGroup: pat.bloodGroup,
        allergies: pat.allergies,
        chronicConditions: pat.chronicConditions,
        currentMedications: pat.currentMedications,
        insuranceProvider: pat.insuranceProvider,
        insurancePolicyNumber: pat.insurancePolicyNumber,
        emergencyContact: pat.emergencyContact,
        latestVitals: pat.latestVitals,
        createdAt: pat.createdAt.toISOString(),
        updatedAt: pat.updatedAt.toISOString(),
      },
    };
  }

  return {};
}

export async function getCurrentUserSession(userId: string): Promise<{
  user: UserDTO;
  doctorProfile?: DoctorProfileDTO | null;
  patientProfile?: PatientProfileDTO | null;
}> {
  const user = await User.findById(userId);
  if (!user || !user.isActive) {
    throw new AppError('User session not found.', 401, 'UNAUTHORIZED');
  }
  const bundle = await getProfileBundleForUser(user);
  return {
    user: user.toDTO(),
    ...bundle,
  };
}

export interface UpdateAccountProfileInput {
  firstName?: string;
  lastName?: string;
  phone?: string;
  timezone?: string;
  avatarUrl?: string;
}

export async function updateUserAccountProfile(
  userId: string,
  input: UpdateAccountProfileInput,
  context: RequestContext
): Promise<{
  user: UserDTO;
  doctorProfile?: DoctorProfileDTO | null;
  patientProfile?: PatientProfileDTO | null;
}> {
  const user = await User.findById(userId);
  if (!user || !user.isActive) {
    throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
  }

  if (input.firstName !== undefined) user.firstName = input.firstName.trim();
  if (input.lastName !== undefined) user.lastName = input.lastName.trim();
  if (input.phone !== undefined) user.phone = input.phone.trim() || undefined;
  if (input.timezone !== undefined) user.timezone = input.timezone.trim();
  if (input.avatarUrl !== undefined) user.avatarUrl = input.avatarUrl.trim() || undefined;

  await user.save();

  await recordAuditLog({
    actorId: user._id.toString(),
    actorRole: user.role,
    actorEmail: user.email,
    action: 'auth.profile_updated',
    resourceType: 'User',
    resourceId: user._id.toString(),
    ipAddress: context.ipAddress,
    metadata: {
      updatedFields: Object.keys(input).filter(
        (k) => input[k as keyof UpdateAccountProfileInput] !== undefined
      ),
    },
  });

  const bundle = await getProfileBundleForUser(user);
  return {
    user: user.toDTO(),
    ...bundle,
  };
}

export async function changeUserPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  currentRefreshTokenRaw: string | undefined,
  context: RequestContext
): Promise<AuthTokenPair> {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user || !user.isActive) {
    throw new AppError('User account not found.', 404, 'USER_NOT_FOUND');
  }

  const valid = await verifyPassword(currentPassword, user.passwordHash);
  if (!valid) {
    await recordAuditLog({
      actorId: user._id.toString(),
      actorRole: user.role,
      actorEmail: user.email,
      action: 'auth.password_change_failed',
      resourceType: 'User',
      resourceId: user._id.toString(),
      outcome: 'failure',
      ipAddress: context.ipAddress,
    });
    throw new AppError('Current password is incorrect.', 400, 'INVALID_CURRENT_PASSWORD');
  }

  if (currentPassword === newPassword) {
    throw new AppError(
      'New password must be different from your current password.',
      400,
      'PASSWORD_UNCHANGED'
    );
  }

  user.passwordHash = await hashPassword(newPassword);
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpiresAt = undefined;
  await user.save();

  // Revoke all existing refresh tokens so compromised devices cannot refresh,
  // then issue a fresh active session pair for the current browser.
  const currentHash = currentRefreshTokenRaw ? sha256(currentRefreshTokenRaw) : undefined;
  await RefreshToken.updateMany(
    {
      userId: user._id,
      revokedAt: { $exists: false },
      ...(currentHash ? { tokenHash: { $ne: currentHash } } : {}),
    },
    { $set: { revokedAt: new Date() } }
  );

  let familyId: string | undefined;
  if (currentHash) {
    const existing = await RefreshToken.findOne({ tokenHash: currentHash });
    if (existing && !existing.revokedAt) {
      familyId = existing.familyId;
      const nextTokens = await issueTokenPair(user, context, familyId);
      existing.revokedAt = new Date();
      existing.replacedByTokenHash = sha256(nextTokens.refreshToken);
      await existing.save();

      await recordAuditLog({
        actorId: user._id.toString(),
        actorRole: user.role,
        actorEmail: user.email,
        action: 'auth.password_changed',
        resourceType: 'User',
        resourceId: user._id.toString(),
        ipAddress: context.ipAddress,
      });
      return nextTokens;
    }
  }

  const freshTokens = await issueTokenPair(user, context);
  await recordAuditLog({
    actorId: user._id.toString(),
    actorRole: user.role,
    actorEmail: user.email,
    action: 'auth.password_changed',
    resourceType: 'User',
    resourceId: user._id.toString(),
    ipAddress: context.ipAddress,
  });
  return freshTokens;
}

export async function listActiveSessions(
  userId: string,
  currentRefreshTokenRaw?: string
): Promise<SessionInfoDTO[]> {
  const currentHash = currentRefreshTokenRaw ? sha256(currentRefreshTokenRaw) : undefined;
  const docs = await RefreshToken.find({
    userId,
    revokedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();

  return docs.map((doc) => ({
    id: doc._id.toString(),
    userAgent: doc.userAgent || 'Browser Session',
    ipAddress: doc.ipAddress || '127.0.0.1',
    createdAt: doc.createdAt.toISOString(),
    expiresAt: doc.expiresAt.toISOString(),
    isCurrent: Boolean(currentHash && doc.tokenHash === currentHash),
  }));
}

export async function revokeOtherSessions(
  userId: string,
  currentRefreshTokenRaw: string | undefined,
  actor: AuthenticatedActor,
  context: RequestContext
): Promise<number> {
  const currentHash = currentRefreshTokenRaw ? sha256(currentRefreshTokenRaw) : undefined;
  const result = await RefreshToken.updateMany(
    {
      userId,
      revokedAt: { $exists: false },
      ...(currentHash ? { tokenHash: { $ne: currentHash } } : {}),
    },
    { $set: { revokedAt: new Date() } }
  );

  await recordAuditLog({
    actorId: actor.userId,
    actorRole: actor.role,
    actorEmail: actor.email,
    action: 'auth.other_sessions_revoked',
    resourceType: 'RefreshToken',
    resourceId: actor.userId,
    ipAddress: context.ipAddress,
    metadata: { revokedCount: result.modifiedCount },
  });

  return result.modifiedCount;
}
