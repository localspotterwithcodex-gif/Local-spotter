import { applyDecorators } from '@nestjs/common';
import { IsString, Matches, MaxLength, MinLength } from 'class-validator';

export const PASSWORD_MIN_LENGTH = 6;
/** bcrypt only uses the first 72 bytes. */
export const PASSWORD_MAX_LENGTH = 72;

/** New passwords (sign-up, reset, guest claim): 6+ characters with a lowercase letter, an uppercase letter and a digit. */
export const PasswordPolicy = () =>
  applyDecorators(
    IsString(),
    MinLength(PASSWORD_MIN_LENGTH, { message: `Wachtwoord moet minimaal ${PASSWORD_MIN_LENGTH} tekens lang zijn` }),
    MaxLength(PASSWORD_MAX_LENGTH, { message: `Wachtwoord mag maximaal ${PASSWORD_MAX_LENGTH} tekens lang zijn` }),
    Matches(/[a-z]/, { message: 'Wachtwoord moet een kleine letter bevatten' }),
    Matches(/[A-Z]/, { message: 'Wachtwoord moet een hoofdletter bevatten' }),
    Matches(/\d/, { message: 'Wachtwoord moet een cijfer bevatten' }),
  );
