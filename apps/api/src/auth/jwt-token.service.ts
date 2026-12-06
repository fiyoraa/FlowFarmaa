import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { UserRole } from '@prisma/client';
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { EnvConfig } from '../config/env.validation';
import type { AuthenticatedUser } from './auth.types';

interface JwtHeader {
  alg: string;
  typ: string;
}

interface AccessTokenPayload extends AuthenticatedUser {
  typ: 'access';
  iat: number;
  exp: number;
  jti: string;
}

const VALID_ROLES = new Set<string>(['PATIENT', 'DOCTOR', 'PHARMACIST', 'PHARMACY_ADMIN']);

@Injectable()
export class JwtTokenService {
  private readonly secret: string;
  private readonly accessTtlSeconds: number;
  private readonly refreshTtlDays: number;

  constructor(private readonly configService: ConfigService<EnvConfig, true>) {
    this.secret = this.configService.get('JWT_ACCESS_SECRET', { infer: true });
    this.accessTtlSeconds = this.configService.get('JWT_ACCESS_TTL_SECONDS', { infer: true });
    this.refreshTtlDays = this.configService.get('REFRESH_TOKEN_TTL_DAYS', { infer: true });
  }

  /**
   * Signs an RFC 7519 HS256 JWT using Node's native crypto HMAC-SHA256.
   * Avoids legacy `jsonwebtoken` transitive SlowBuffer incompatibility on Node 25+.
   */
  signAccessToken(
    user: AuthenticatedUser,
    ttlOverrideSeconds?: number,
  ): { accessToken: string; expiresIn: number } {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const expiresIn = ttlOverrideSeconds ?? this.accessTtlSeconds;

    const header: JwtHeader = { alg: 'HS256', typ: 'JWT' };
    const payload: AccessTokenPayload = {
      sub: user.sub,
      email: user.email,
      role: user.role,
      pharmacyId: user.pharmacyId,
      patientId: user.patientId,
      typ: 'access',
      iat: nowSeconds,
      exp: nowSeconds + expiresIn,
      jti: randomUUID(),
    };

    const encodedHeader = Buffer.from(JSON.stringify(header), 'utf8').toString('base64url');
    const encodedPayload = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
    const signingInput = `${encodedHeader}.${encodedPayload}`;
    const signature = createHmac('sha256', this.secret).update(signingInput).digest('base64url');

    return {
      accessToken: `${signingInput}.${signature}`,
      expiresIn,
    };
  }

  verifyAccessToken(token: string): AuthenticatedUser {
    const parts = token.split('.');
    if (parts.length !== 3) {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: 'Invalid access token',
      });
    }

    const [encodedHeader, encodedPayload, encodedSignature] = parts;
    const signingInput = `${encodedHeader}.${encodedPayload}`;
    const expectedSignature = createHmac('sha256', this.secret)
      .update(signingInput)
      .digest('base64url');

    const providedBuf = Buffer.from(encodedSignature, 'utf8');
    const expectedBuf = Buffer.from(expectedSignature, 'utf8');
    if (providedBuf.length !== expectedBuf.length || !timingSafeEqual(providedBuf, expectedBuf)) {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: 'Invalid access token',
      });
    }

    let header: JwtHeader;
    let payload: AccessTokenPayload;
    try {
      header = JSON.parse(Buffer.from(encodedHeader, 'base64url').toString('utf8')) as JwtHeader;
      payload = JSON.parse(
        Buffer.from(encodedPayload, 'base64url').toString('utf8'),
      ) as AccessTokenPayload;
    } catch {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: 'Invalid access token',
      });
    }

    if (
      header.alg !== 'HS256' ||
      header.typ !== 'JWT' ||
      payload.typ !== 'access' ||
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.exp !== 'number' ||
      !VALID_ROLES.has(payload.role)
    ) {
      throw new UnauthorizedException({
        code: 'INVALID_TOKEN',
        message: 'Invalid access token',
      });
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (payload.exp <= nowSeconds) {
      throw new UnauthorizedException({
        code: 'TOKEN_EXPIRED',
        message: 'Access token has expired',
      });
    }

    return {
      sub: payload.sub,
      email: payload.email,
      role: payload.role as UserRole,
      pharmacyId: payload.pharmacyId ?? null,
      patientId: payload.patientId ?? null,
    };
  }

  generateOpaqueRefreshToken(): { rawToken: string; tokenHash: string; expiresAt: Date } {
    const rawToken = randomBytes(48).toString('base64url');
    const tokenHash = this.hashRefreshToken(rawToken);
    const expiresAt = new Date(Date.now() + this.refreshTtlDays * 24 * 60 * 60 * 1000);
    return { rawToken, tokenHash, expiresAt };
  }

  hashRefreshToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }
}
