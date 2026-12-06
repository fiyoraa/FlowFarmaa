import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class RegisterPatientDto {
  @ApiProperty({ example: 'citra.anggraini@flowfarmaa.test' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'StrongPass123!', minLength: 8, maxLength: 128 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @ApiProperty({ example: 'MRN-2026-0003' })
  @IsString()
  @IsNotEmpty()
  medicalRecordNumber!: string;

  @ApiProperty({ example: '1991-01-15', description: 'Date of birth in YYYY-MM-DD format' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, {
    message: 'dateOfBirth must be in YYYY-MM-DD format',
  })
  dateOfBirth!: string;
}
