import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';
import { PasswordPolicy } from '../password-policy';

export class ResetPasswordDto {
  @ApiProperty({ example: 'token-uuid-1234', description: 'Password reset token' })
  @IsString()
  @IsNotEmpty({ message: 'Reset token is verplicht' })
  token: string;

  @ApiProperty({ example: 'NewPassword123!', description: 'New password (min 6 chars with lowercase, uppercase and a digit)' })
  @PasswordPolicy()
  newPassword: string;
}
