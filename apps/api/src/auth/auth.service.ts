import {
  BadRequestException,
  ConflictException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import bcrypt from 'bcryptjs';
import { AuditService } from '../audit/audit.service';
import { PrismaService } from '../database/prisma.service';
import type { AuthenticatedUser } from './auth.types';
import {
  type AuthTokensResponseDto,
  type LogoutResponseDto,
  type UserProfileDto,
  toUserProfileDto,
} from './dto/auth-response.dto';
import type { LoginDto } from './dto/login.dto';
import type { RefreshTokenDto } from './dto/refresh-token.dto';
import type { RegisterPatientDto } from './dto/register-patient.dto';
import { JwtTokenService } from './jwt-token.service';

// Used to keep login response timing uniform when the submitted email does not exist.
const DUMMY_BCRYPT_HASH = bcrypt.hashSync('flowfarmaa-dummy-timing-guard', 10);

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtTokenService: JwtTokenService,
    private readonly auditService: AuditService,
  ) {}

  async registerPatient(dto: RegisterPatientDto): Promise<AuthTokensResponseDto> {
    const normalizedEmail = dto.email.trim().toLowerCase();
    const normalizedMrn = dto.medicalRecordNumber.trim().toUpperCase();

    const patient = await this.prisma.patient.findUnique({
      where: { medicalRecordNumber: normalizedMrn },
    });

    if (!patient || patient.dateOfBirth.toISOString().slice(0, 10) !== dto.dateOfBirth) {
      await this.auditService.log({
        action: 'AUTH_REGISTER_FAILED',
        entityType: 'Patient',
        entityId: normalizedMrn,
        metadata: { reason: 'MRN_DOB_MISMATCH', email: normalizedEmail },
      });
      throw new BadRequestException({
        code: 'PATIENT_MATCH_FAILED',
        message: 'Medical record number and date of birth do not match an existing patient record',
      });
    }

    if (patient.userId) {
      throw new ConflictException({
        code: 'PATIENT_ALREADY_REGISTERED',
        message: 'This patient record already has a registered account',
      });
    }

    const existingEmail = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existingEmail) {
      throw new ConflictException({
        code: 'EMAIL_ALREADY_IN_USE',
        message: 'An account with this email already exists',
      });
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);
    const refresh = this.jwtTokenService.generateOpaqueRefreshToken();

    const createdUser = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          fullName: patient.fullName,
          role: 'PATIENT',
          pharmacyId: null,
          licenseNumber: null,
        },
      });

      await tx.patient.update({
        where: { id: patient.id },
        data: { userId: user.id },
      });

      await tx.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: refresh.tokenHash,
          expiresAt: refresh.expiresAt,
        },
      });

      return user;
    });

    const userProfile = toUserProfileDto({
      ...createdUser,
      patientProfile: { id: patient.id, medicalRecordNumber: patient.medicalRecordNumber },
    });

    const { accessToken, expiresIn } = this.jwtTokenService.signAccessToken({
      sub: userProfile.id,
      email: userProfile.email,
      role: userProfile.role,
      pharmacyId: userProfile.pharmacyId,
      patientId: userProfile.patientId,
    });

    await this.auditService.log({
      actorUserId: userProfile.id,
      actorRole: userProfile.role,
      action: 'AUTH_PATIENT_REGISTERED',
      entityType: 'User',
      entityId: userProfile.id,
      after: {
        email: userProfile.email,
        role: userProfile.role,
        patientId: patient.id,
        medicalRecordNumber: patient.medicalRecordNumber,
      },
    });

    return {
      user: userProfile,
      accessToken,
      refreshToken: refresh.rawToken,
      expiresIn,
    };
  }

  async login(dto: LoginDto): Promise<AuthTokensResponseDto> {
    const normalizedEmail = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: {
        patientProfile: {
          select: { id: true, medicalRecordNumber: true },
        },
      },
    });

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user ? user.passwordHash : DUMMY_BCRYPT_HASH,
    );

    if (!user || !user.isActive || !passwordMatches) {
      await this.auditService.log({
        actorUserId: user?.id ?? null,
        actorRole: user?.role ?? null,
        pharmacyId: user?.pharmacyId ?? null,
        action: 'AUTH_LOGIN_FAILURE',
        entityType: 'User',
        entityId: user?.id ?? normalizedEmail,
        metadata: {
          email: normalizedEmail,
          reason: !user
            ? 'USER_NOT_FOUND'
            : !user.isActive
              ? 'ACCOUNT_DISABLED'
              : 'INVALID_PASSWORD',
        },
      });

      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password',
      });
    }

    const refresh = this.jwtTokenService.generateOpaqueRefreshToken();
    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: refresh.tokenHash,
        expiresAt: refresh.expiresAt,
      },
    });

    const userProfile = toUserProfileDto(user);
    const { accessToken, expiresIn } = this.jwtTokenService.signAccessToken({
      sub: userProfile.id,
      email: userProfile.email,
      role: userProfile.role,
      pharmacyId: userProfile.pharmacyId,
      patientId: userProfile.patientId,
    });

    await this.auditService.log({
      actorUserId: userProfile.id,
      actorRole: userProfile.role,
      pharmacyId: userProfile.pharmacyId,
      action: 'AUTH_LOGIN_SUCCESS',
      entityType: 'User',
      entityId: userProfile.id,
      metadata: { email: userProfile.email },
    });

    return {
      user: userProfile,
      accessToken,
      refreshToken: refresh.rawToken,
      expiresIn,
    };
  }

  async refresh(dto: RefreshTokenDto): Promise<AuthTokensResponseDto> {
    const tokenHash = this.jwtTokenService.hashRefreshToken(dto.refreshToken);
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: {
        user: {
          include: {
            patientProfile: {
              select: { id: true, medicalRecordNumber: true },
            },
          },
        },
      },
    });

    if (!existing) {
      await this.auditService.log({
        action: 'AUTH_REFRESH_FAILED',
        entityType: 'RefreshToken',
        entityId: 'unknown',
        metadata: { reason: 'TOKEN_NOT_FOUND' },
      });
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token is invalid or expired',
      });
    }

    if (existing.revokedAt) {
      // Reuse of an already-rotated token indicates possible token theft: revoke all active sessions.
      if (existing.replacedByTokenHash) {
        await this.prisma.refreshToken.updateMany({
          where: { userId: existing.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await this.auditService.log({
          actorUserId: existing.userId,
          actorRole: existing.user.role,
          pharmacyId: existing.user.pharmacyId,
          action: 'AUTH_REFRESH_TOKEN_REUSE_DETECTED',
          entityType: 'RefreshToken',
          entityId: existing.id,
          metadata: { actionTaken: 'REVOKED_ALL_USER_SESSIONS' },
        });
        throw new UnauthorizedException({
          code: 'REFRESH_TOKEN_REUSED',
          message: 'Refresh token reuse detected; all active sessions have been revoked',
        });
      }

      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token has been revoked',
      });
    }

    if (existing.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException({
        code: 'INVALID_REFRESH_TOKEN',
        message: 'Refresh token is invalid or expired',
      });
    }

    if (!existing.user.isActive) {
      throw new UnauthorizedException({
        code: 'ACCOUNT_DISABLED',
        message: 'User account is disabled',
      });
    }

    const nextRefresh = this.jwtTokenService.generateOpaqueRefreshToken();
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.update({
        where: { id: existing.id },
        data: {
          revokedAt: now,
          replacedByTokenHash: nextRefresh.tokenHash,
        },
      });

      await tx.refreshToken.create({
        data: {
          userId: existing.userId,
          tokenHash: nextRefresh.tokenHash,
          expiresAt: nextRefresh.expiresAt,
        },
      });
    });

    const userProfile = toUserProfileDto(existing.user);
    const { accessToken, expiresIn } = this.jwtTokenService.signAccessToken({
      sub: userProfile.id,
      email: userProfile.email,
      role: userProfile.role,
      pharmacyId: userProfile.pharmacyId,
      patientId: userProfile.patientId,
    });

    await this.auditService.log({
      actorUserId: userProfile.id,
      actorRole: userProfile.role,
      pharmacyId: userProfile.pharmacyId,
      action: 'AUTH_TOKEN_REFRESHED',
      entityType: 'RefreshToken',
      entityId: existing.id,
    });

    return {
      user: userProfile,
      accessToken,
      refreshToken: nextRefresh.rawToken,
      expiresIn,
    };
  }

  async logout(actor: AuthenticatedUser, refreshToken?: string): Promise<LogoutResponseDto> {
    const now = new Date();
    if (refreshToken) {
      const tokenHash = this.jwtTokenService.hashRefreshToken(refreshToken);
      await this.prisma.refreshToken.updateMany({
        where: {
          userId: actor.sub,
          tokenHash,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });
    } else {
      await this.prisma.refreshToken.updateMany({
        where: {
          userId: actor.sub,
          revokedAt: null,
        },
        data: { revokedAt: now },
      });
    }

    await this.auditService.log({
      actorUserId: actor.sub,
      actorRole: actor.role,
      pharmacyId: actor.pharmacyId,
      action: 'AUTH_LOGOUT',
      entityType: 'User',
      entityId: actor.sub,
      metadata: { scope: refreshToken ? 'SINGLE_TOKEN' : 'ALL_SESSIONS' },
    });

    return { success: true };
  }

  async getMe(actor: AuthenticatedUser): Promise<UserProfileDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: actor.sub },
      include: {
        patientProfile: {
          select: { id: true, medicalRecordNumber: true },
        },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException({
        code: 'UNAUTHORIZED',
        message: 'User account is unavailable',
      });
    }

    return toUserProfileDto(user);
  }
}
