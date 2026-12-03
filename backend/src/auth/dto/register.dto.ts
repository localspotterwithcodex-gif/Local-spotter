import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Equals, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { UserRole } from '@prisma/client';
import { PasswordPolicy } from '../password-policy';

export class RegisterDto {
  @ApiProperty({ example: 'consument@example.nl', description: 'E-mail address (its domain must accept mail)' })
  @IsEmail({ require_tld: true, allow_ip_domain: false }, { message: 'Geldig e-mailadres is verplicht' })
  @MaxLength(254)
  email: string;

  @ApiProperty({ example: 'Choose-A-Str0ng-Password', description: 'Minimum 6 characters with a lowercase letter, an uppercase letter and a digit' })
  @PasswordPolicy()
  password: string;

  @ApiProperty({ description: 'One-time token from POST /auth/signup/phone/verify' })
  @IsString()
  @IsNotEmpty({ message: 'Bevestig eerst je mobiele nummer' })
  @MaxLength(100)
  phoneVerificationToken: string;

  @ApiProperty({ enum: UserRole, example: UserRole.CONSUMER, description: 'CONSUMER or BUSINESS_OWNER' })
  @IsIn([UserRole.CONSUMER, UserRole.BUSINESS_OWNER], { message: 'Rol moet CONSUMER of BUSINESS_OWNER zijn' })
  role: UserRole;

  @ApiProperty({ example: 'Sophie Vis', description: 'Public display name' })
  @IsString()
  @IsNotEmpty({ message: 'Naam is verplicht' })
  displayName: string;

  @ApiPropertyOptional({ example: 'Sophie' })
  @IsOptional()
  @IsString()
  firstName?: string;

  @ApiPropertyOptional({ example: 'Vis' })
  @IsOptional()
  @IsString()
  lastName?: string;

  @ApiProperty({ example: '+31 6 12345678', description: 'Mobile number with country code (Dutch 06... is accepted); verified by SMS code' })
  @IsString()
  @IsNotEmpty({ message: 'Mobiel nummer is verplicht' })
  @MaxLength(32)
  phone: string;

  @ApiProperty({ description: 'Must be true: acceptance of the terms and the privacy policy' })
  @Equals(true, { message: 'Je moet de voorwaarden en het privacybeleid accepteren' })
  acceptTerms: boolean;
}
