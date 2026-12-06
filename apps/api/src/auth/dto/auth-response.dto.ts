import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';

export class UserProfileDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  email!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ enum: UserRole })
  role!: UserRole;

  @ApiPropertyOptional({ nullable: true })
  pharmacyId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  patientId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  medicalRecordNumber!: string | null;

  @ApiPropertyOptional({ nullable: true })
  licenseNumber!: string | null;
}

export class AuthTokensResponseDto {
  @ApiProperty({ type: UserProfileDto })
  user!: UserProfileDto;

  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ example: 900 })
  expiresIn!: number;
}

export class LogoutResponseDto {
  @ApiProperty({ example: true })
  success!: boolean;
}

export function toUserProfileDto(user: {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  pharmacyId: string | null;
  licenseNumber: string | null;
  patientProfile?: { id: string; medicalRecordNumber: string } | null;
}): UserProfileDto {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    pharmacyId: user.pharmacyId,
    patientId: user.patientProfile?.id ?? null,
    medicalRecordNumber: user.patientProfile?.medicalRecordNumber ?? null,
    licenseNumber: user.licenseNumber,
  };
}
