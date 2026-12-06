import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'pharmacist1.depota@flowfarmaa.test' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'DemoPass123!' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}
