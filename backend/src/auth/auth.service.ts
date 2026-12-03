import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Prisma, UserRole, UserStatus, OtpPurpose } from '@prisma/client';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { Resolver } from 'dns/promises';
import { PrismaService } from '../prisma/prisma.service';
import { MAIL_PROVIDER, MailProvider } from '../mail/mail.provider';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { normalizeMobile } from '../common/phone';
import { SMS_VERIFIER, SmsVerifier } from './sms/sms-verifier';
import { OtpService } from './otp/otp.service';
import { decryptSecret, encryptSecret, parseEncryptionKey } from '../common/crypto/secret-box';
import { generateRecoveryCodes, generateTotpSecret, hashRecoveryCode, otpauthUrl, verifyTotp } from './mfa/totp';

/** Stored instead of a code hash when the SMS provider owns the code (Twilio Verify). */
const SMS_PROVIDER_CODE = 'sms-provider';

/** Verification codes sent by e-mail (and the legacy provider-SMS code) expire after 60 seconds. */
export const VERIFICATION_CODE_TTL_MS = 60 * 1000;
/** Minimum time between two verification codes (the sign-up screen shows the same countdown). */
export const RESEND_COOLDOWN_MS = 60 * 1000;
export const MAX_VERIFICATION_ATTEMPTS = 5;
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;
const BCRYPT_ROUNDS = 12;
/** Purpose of the short-lived token between password and TOTP step; never accepted as a session. */
export const MFA_LOGIN_PURPOSE = 'mfa-login';
/** Purpose of the short-lived token between password and SMS code; never accepted as a session. */
export const OTP_LOGIN_PURPOSE = 'otp-login';
/** Purpose of the signed 'trusted device' cookie (LOGIN_OTP_TRUST_DAYS > 0). */
export const TRUSTED_DEVICE_PURPOSE = 'trusted-device';
const RESET_CODE_TOKEN_TTL_MS = 10 * 60 * 1000;
/** Pre-computed hash so login timing does not reveal whether an account exists. */
const DUMMY_HASH = '$2b$12$C6UzMDM.H6dfI/f/IKcEeO5VnVTfKkfUlZqe1k3sFvD0jV6mQXZ3W';

/** Sign-up: a verified number must be used within this time. */
const SIGNUP_TOKEN_TTL_MS = 30 * 60 * 1000;
/** Sign-up: at most this many codes per number per window (on top of the 60 s cooldown). */

const PHONE_FORMAT_ERROR = () =>
  new BadRequestException({ code: 'PHONE_FORMAT', message: 'Voer je mobiele nummer in met landcode, bijv. +31 6 12345678 of +91 63741 74789' });
const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');
const isUniqueViolation = (err: unknown) => err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

/** Profiles plus their picture, so every auth response can carry the avatar URL. */
const WITH_PROFILES = {
  consumerProfile: { include: { profileImageAsset: { select: { url: true } } } },
  businessOwnerProfile: { include: { profileImageAsset: { select: { url: true } } } },
} satisfies Prisma.UserInclude;
type UserWithProfiles = Prisma.UserGetPayload<{ include: typeof WITH_PROFILES }>;

/** Bump when the terms or privacy policy change materially. */
export const CONSENT_VERSION = '2026-10';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private prisma: PrismaService,
    private jwtService: JwtService,
    private config: ConfigService,
    @Inject(MAIL_PROVIDER) private mail: MailProvider,
    @Inject(SMS_VERIFIER) private sms: SmsVerifier,
    private smsCodes: OtpService,
  ) {}

  /**
   * Sign-up step 1: sends a code to a number before any account exists. The server enforces the
   * 60 s cooldown and an hourly cap per number; the route adds a per-IP limit.
   */
  /** Twilio Verify only when no SMS provider is set (temporary: removed once Bird is verified on staging). */
  private externalVerifier() {
    return !this.smsCodes.canSend() && this.sms.isConfigured() ? this.sms : undefined;
  }

  /**
   * Sign-up step 1: sends a code to a number before any account exists. OtpService enforces the cooldown and the
   * hourly/daily caps per number; the route adds a per-IP limit.
   */
  async sendSignupCode(phone: string, ctx: { ip?: string; locale?: 'nl' | 'en' } = {}) {
    const mobile = normalizeMobile(phone);
    if (!mobile) throw PHONE_FORMAT_ERROR();
    const external = this.externalVerifier();
    if (!this.smsCodes.canSend(external)) throw new HttpException('Registratie is tijdelijk niet beschikbaar', HttpStatus.SERVICE_UNAVAILABLE);
    return this.smsCodes.send(OtpPurpose.SIGNUP, mobile, { ...ctx, external });
  }

  /**
   * Sign-up step 2: checks the code and returns a one-time token bound to this number. Each attempt is
   * counted before the check; a used or expired code is refused (no replay).
   */
  async verifySignupCode(phone: string, code: string) {
    const mobile = normalizeMobile(phone);
    if (!mobile) throw new BadRequestException({ code: 'OTP_INVALID', message: 'Ongeldige of verlopen code' });
    const token = crypto.randomBytes(32).toString('base64url');
    await this.smsCodes.verify(
      OtpPurpose.SIGNUP,
      mobile,
      code,
      { verifiedAt: new Date(), tokenHash: sha256(token), expiresAt: new Date(Date.now() + SIGNUP_TOKEN_TTL_MS) },
      this.externalVerifier(),
    );
    return { phone: mobile, verificationToken: token };
  }

  /**
   * Sign-up step 3. Needs the token from a verified phone; the token is consumed in the same
   * transaction that creates the account, and the database's unique email/mobile constraints
   * decide any race between parallel sign-ups.
   */
  async register(dto: RegisterDto) {
    const email = dto.email.toLowerCase().trim();
    const mobile = normalizeMobile(dto.phone);
    if (!mobile) throw PHONE_FORMAT_ERROR();
    if (dto.role !== UserRole.CONSUMER && dto.role !== UserRole.BUSINESS_OWNER) {
      // Defence in depth: the DTO already restricts this; privileged roles are
      // never created through public registration.
      throw new BadRequestException('Rol moet CONSUMER of BUSINESS_OWNER zijn');
    }
    const verification = { mobile, purpose: OtpPurpose.SIGNUP, tokenHash: sha256(dto.phoneVerificationToken), verifiedAt: { not: null }, expiresAt: { gt: new Date() } };
    const notVerified = () => new BadRequestException({ code: 'PHONE_NOT_VERIFIED', message: 'Bevestig eerst je mobiele nummer met de sms-code.' });
    // Checked before the duplicate check, so only the owner of the number learns which details are taken.
    if (!(await this.prisma.phoneVerification.findFirst({ where: verification, select: { id: true } }))) throw notVerified();
    if (!(await this.emailDomainAcceptsMail(email))) {
      throw new BadRequestException({ code: 'EMAIL_INVALID', message: 'Dit e-mailadres kan geen e-mail ontvangen. Controleer het adres.' });
    }
    await this.assertContactsAreNew(email, mobile);

    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_ROUNDS);
    let user: UserWithProfiles;
    try {
      user = await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.phoneVerification.deleteMany({ where: verification });
        if (count !== 1) throw notVerified();
        const now = new Date();
        const newUser = await tx.user.create({
          data: {
            email,
            mobile,
            passwordHash,
            role: dto.role,
            status: UserStatus.ACTIVE,
            mobileVerifiedAt: now,
            consentAcceptedAt: now,
            consentVersion: CONSENT_VERSION,
          },
        });
        if (dto.role === UserRole.CONSUMER) {
          await tx.consumerProfile.create({
            data: { userId: newUser.id, displayName: dto.displayName, firstName: dto.firstName || null, lastName: dto.lastName || null, phone: mobile },
          });
        } else {
          await tx.businessOwnerProfile.create({ data: { userId: newUser.id, displayName: dto.displayName, phone: mobile } });
        }
        return tx.user.findUniqueOrThrow({ where: { id: newUser.id }, include: WITH_PROFILES });
      });
    } catch (err) {
      if (isUniqueViolation(err)) {
        await this.assertContactsAreNew(email, mobile); // says which detail a parallel sign-up took
        throw new ConflictException({ code: 'ACCOUNT_EXISTS', message: 'Er bestaat al een account met deze gegevens. Log in.' });
      }
      throw err;
    }
    return { accessToken: this.generateJwt(user), user: this.sanitizeUser(user) };
  }

  /** Sign-up refuses an e-mail address or number that already has an account, and says which. */
  private async assertContactsAreNew(email: string, mobile: string) {
    const taken = await this.prisma.user.findMany({
      where: { OR: [{ email: { equals: email, mode: 'insensitive' } }, { mobile }] },
      select: { email: true, mobile: true },
    });
    const emailTaken = taken.some((u) => u.email?.toLowerCase() === email);
    const mobileTaken = taken.some((u) => u.mobile === mobile);
    if (emailTaken && mobileTaken) throw new ConflictException({ code: 'ACCOUNT_EXISTS', message: 'Er bestaat al een account met deze gegevens. Log in.' });
    if (emailTaken) throw new ConflictException({ code: 'EMAIL_EXISTS', message: 'Er bestaat al een account met dit e-mailadres. Log in.' });
    if (mobileTaken) throw new ConflictException({ code: 'MOBILE_EXISTS', message: 'Dit mobiele nummer is al geregistreerd. Log in.' });
  }

  /**
   * True when the domain has mail servers (MX, or an A record as the RFC 5321 fallback). DNS errors
   * other than "does not exist" let the address through, so a resolver hiccup never blocks sign-ups.
   */
  protected async emailDomainAcceptsMail(email: string): Promise<boolean> {
    const domain = email.split('@')[1];
    if (!domain) return false;
    const resolver = new Resolver({ timeout: 3000, tries: 1 });
    const missing = (err: unknown) => ['ENOTFOUND', 'ENODATA', 'ENONAME'].includes((err as { code?: string }).code ?? '');
    try {
      const mx = await resolver.resolveMx(domain);
      return mx.some((r) => r.exchange && r.exchange !== '.'); // "." = null MX: domain refuses mail
    } catch (err) {
      if (!missing(err)) return true;
    }
    try {
      return (await resolver.resolve4(domain)).length > 0;
    } catch (err) {
      return !missing(err);
    }
  }

  /** A new code (email or paid SMS) at most once per RESEND_COOLDOWN_MS per account. */
  private codeRecentlySent(user: { verificationCodeExpiresAt: Date | null }): boolean {
    // The current code was issued at (expiry - TTL).
    const issuedAt = user.verificationCodeExpiresAt ? user.verificationCodeExpiresAt.getTime() - VERIFICATION_CODE_TTL_MS : 0;
    return Date.now() - issuedAt < RESEND_COOLDOWN_MS;
  }

  /** HMAC so a database leak alone does not reveal valid one-time codes. */
  private hashCode(userId: string, code: string): string {
    return crypto.createHmac('sha256', this.config.getOrThrow<string>('JWT_SECRET')).update(`otp:${userId}:${code}`).digest('hex');
  }

  private codeMatches(storedHash: string, id: string, code: string): boolean {
    const expected = Buffer.from(storedHash, 'hex');
    const actual = Buffer.from(this.hashCode(id, code), 'hex');
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  }

  /**
   * Generates a cryptographically random 6-digit code, stores only its HMAC
   * (60 second expiry, attempt counter reset) and sends it through the
   * configured provider. The code is never logged or returned.
   */
  private async issueVerificationCode(userId: string, channel: 'EMAIL' | 'MOBILE', to: string) {
    if (channel === 'MOBILE' && this.sms.isConfigured()) {
      // The SMS provider generates, sends and checks the code; we keep expiry, attempts and cooldown.
      await this.prisma.user.update({
        where: { id: userId },
        data: { verificationCode: SMS_PROVIDER_CODE, verificationCodeExpiresAt: new Date(Date.now() + VERIFICATION_CODE_TTL_MS), verificationAttempts: 0 },
      });
      await this.sms.start(to);
      return;
    }
    const code = crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        verificationCode: this.hashCode(userId, code),
        verificationCodeExpiresAt: new Date(Date.now() + VERIFICATION_CODE_TTL_MS),
        verificationAttempts: 0,
      },
    });

    await this.mail.send({
      to,
      channel: channel === 'EMAIL' ? 'EMAIL' : 'SMS',
      subject: 'Je LocalSpotter verificatiecode',
      text: `Je verificatiecode is ${code}. Deze is 1 minuut geldig. Deel deze code met niemand.`,
    });
  }

  async resendVerificationCode(identifier: string) {
    const response = { message: 'Als het account bestaat en nog niet geverifieerd is, is er een nieuwe code verzonden.' };
    const user = await this.findByIdentifier(identifier);
    if (!user || user.status !== UserStatus.PENDING_VERIFICATION) return response;
    // Within the cooldown keep the current code and send nothing.
    if (this.codeRecentlySent(user)) return response;
    // Accounts with a mobile number verify it; older e-mail-only accounts keep the e-mail code.
    const channel: 'EMAIL' | 'MOBILE' = user.mobile ? 'MOBILE' : 'EMAIL';
    const to = (user.mobile ?? user.email) as string;
    try {
      await this.issueVerificationCode(user.id, channel, to);
    } catch (err) {
      this.logger.warn(`Verification code could not be delivered (${err instanceof Error ? err.name : 'error'})`);
    }
    return response;
  }

  async verifyCode(identifier: string, code: string) {
    const invalid = () => new BadRequestException('Ongeldige of verlopen verificatiecode');
    const user = await this.findByIdentifier(identifier);

    if (!user || user.status !== UserStatus.PENDING_VERIFICATION || !user.verificationCode || !user.verificationCodeExpiresAt) {
      throw invalid();
    }

    if (user.verificationCodeExpiresAt < new Date()) {
      throw invalid();
    }

    // Count the attempt before comparing, atomically, so parallel guesses can't exceed the limit.
    const counted = await this.prisma.user.updateMany({
      where: { id: user.id, verificationAttempts: { lt: MAX_VERIFICATION_ATTEMPTS } },
      data: { verificationAttempts: { increment: 1 } },
    });
    if (counted.count === 0) {
      // Code burned: the user must request a new one.
      await this.prisma.user.update({ where: { id: user.id }, data: { verificationCode: null, verificationCodeExpiresAt: null } });
      throw new HttpException('Te veel pogingen. Vraag een nieuwe code aan.', HttpStatus.TOO_MANY_REQUESTS);
    }

    let matches: boolean;
    if (user.verificationCode === SMS_PROVIDER_CODE) {
      matches = !!user.mobile && (await this.sms.check(user.mobile, code));
    } else {
      matches = this.codeMatches(user.verificationCode, user.id, code);
    }

    if (!matches) throw invalid();

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        status: UserStatus.ACTIVE,
        verificationCode: null,
        verificationCodeExpiresAt: null,
        verificationAttempts: 0,
        // Only the channel the code went to counts as verified.
        emailVerifiedAt: user.mobile ? user.emailVerifiedAt : new Date(),
        mobileVerifiedAt: user.mobile ? new Date() : user.mobileVerifiedAt,
      },
      include: WITH_PROFILES,
    });

    return { accessToken: this.generateJwt(updated), user: this.sanitizeUser(updated) };
  }

  /**
   * Looks a user up by whatever identifier they typed in — email, mobile
   * number, or username (admin/owner demo accounts use username).
   */
  private async findByIdentifier(identifier: string): Promise<UserWithProfiles | null> {
    const value = identifier.trim();
    // "06 1234 5678" and "+31612345678" are the same stored number.
    const mobile = normalizeMobile(value) ?? value;
    return this.prisma.user.findFirst({
      where: {
        OR: [{ email: { equals: value, mode: 'insensitive' } }, { mobile }, { username: { equals: value, mode: 'insensitive' } }],
      },
      include: WITH_PROFILES,
    });
  }

  async login(dto: LoginDto, ctx: { ip?: string; locale?: 'nl' | 'en'; trustedDevice?: string } = {}) {
    const user = await this.findByIdentifier(dto.identifier);

    // Always run one bcrypt comparison so response time does not reveal
    // whether the account exists.
    const isMatch = await bcrypt.compare(dto.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !user.passwordHash || !isMatch) {
      throw new UnauthorizedException('Ongeldige inloggegevens');
    }

    if (user.status === UserStatus.SUSPENDED || user.status === UserStatus.DELETED) {
      throw new UnauthorizedException('Account is geschorst of gedeactiveerd');
    }

    if (user.status === UserStatus.PENDING_VERIFICATION) {
      throw new UnauthorizedException('Account is nog niet geverifieerd. Controleer je e-mail of telefoon voor de verificatiecode.');
    }

    if (user.role === UserRole.SUPER_ADMIN && user.mfaEnabledAt) {
      // Password was right; the session is only issued after the second factor (verifyMfaLogin).
      return { mfaRequired: true as const, mfaToken: this.jwtService.sign({ sub: user.id, purpose: MFA_LOGIN_PURPOSE, sv: user.sessionVersion }, { expiresIn: '5m' }) };
    }

    // Customers and shop owners with a verified mobile confirm each login with an SMS code (8.3; D1: every login
    // unless LOGIN_OTP_TRUST_DAYS trusts this device). Admins use the authenticator app instead (D9).
    // D-013: accounts without a verified mobile (older or social-login accounts) cannot get a code and log in as before.
    const external = this.externalVerifier();
    if (user.role !== UserRole.SUPER_ADMIN && user.mobile && user.mobileVerifiedAt && this.smsCodes.canSend(external) && !this.isTrustedDevice(ctx.trustedDevice, user)) {
      await this.sendLoginCode(user.id, user.mobile, ctx);
      return {
        otpRequired: true as const,
        otpToken: this.jwtService.sign({ sub: user.id, purpose: OTP_LOGIN_PURPOSE, sv: user.sessionVersion }, { expiresIn: '10m' }),
        phoneHint: `•••• ${user.mobile.slice(-4)}`,
      };
    }

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

    return { accessToken: this.generateJwt(user), user: this.sanitizeUser(user) };
  }

  /** Sends a login code; a second login within the cooldown re-uses the code that was just sent. */
  private async sendLoginCode(userId: string, mobile: string, ctx: { ip?: string; locale?: 'nl' | 'en' }) {
    try {
      return await this.smsCodes.send(OtpPurpose.LOGIN, mobile, { userId, ip: ctx.ip, locale: ctx.locale, external: this.externalVerifier() });
    } catch (err) {
      if (err instanceof HttpException && (err.getResponse() as { code?: string })?.code === 'OTP_COOLDOWN') return null;
      throw err;
    }
  }

  private async loginOtpUser(otpToken: string) {
    const invalid = () => new UnauthorizedException('Ongeldige of verlopen code');
    let payload: { sub?: string; purpose?: string; sv?: number };
    try {
      payload = this.jwtService.verify(otpToken);
    } catch {
      throw invalid();
    }
    if (payload.purpose !== OTP_LOGIN_PURPOSE || !payload.sub) throw invalid();
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, include: WITH_PROFILES });
    if (!user || user.status !== UserStatus.ACTIVE || !user.mobile || !user.mobileVerifiedAt || (payload.sv ?? 0) !== user.sessionVersion) throw invalid();
    return user as UserWithProfiles & { mobile: string };
  }

  /** Login step 2: the SMS code. Issues the session (and, if enabled, a trusted-device token). */
  async verifyLoginOtp(otpToken: string, code: string) {
    const user = await this.loginOtpUser(otpToken);
    await this.smsCodes.verify(OtpPurpose.LOGIN, user.mobile, code, { consumedAt: new Date() }, this.externalVerifier());
    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const days = this.trustDays();
    return {
      accessToken: this.generateJwt(user),
      user: this.sanitizeUser(user),
      trustedDevice: days > 0 ? this.jwtService.sign({ sub: user.id, purpose: TRUSTED_DEVICE_PURPOSE, sv: user.sessionVersion }, { expiresIn: `${days}d` }) : null,
      trustedDeviceMaxAgeMs: days * 24 * 60 * 60 * 1000,
    };
  }

  async resendLoginOtp(otpToken: string, ctx: { ip?: string; locale?: 'nl' | 'en' } = {}) {
    const user = await this.loginOtpUser(otpToken);
    return this.smsCodes.send(OtpPurpose.LOGIN, user.mobile, { userId: user.id, ...ctx, external: this.externalVerifier() });
  }

  private trustDays(): number {
    const n = Number(this.config.get<string>('LOGIN_OTP_TRUST_DAYS') ?? 0);
    return Number.isInteger(n) && n > 0 ? Math.min(n, 90) : 0;
  }

  /** A device stays trusted until it expires or the account's sessions are revoked (password reset, ...). */
  private isTrustedDevice(token: string | undefined, user: { id: string; sessionVersion: number }): boolean {
    if (!token || this.trustDays() === 0) return false;
    try {
      const p = this.jwtService.verify(token) as { sub?: string; purpose?: string; sv?: number };
      return p.purpose === TRUSTED_DEVICE_PURPOSE && p.sub === user.id && (p.sv ?? 0) === user.sessionVersion;
    } catch {
      return false;
    }
  }

  // ==========================================
  // ADMIN MFA (TOTP + one-time recovery codes)
  // ==========================================

  private mfaKey(): Buffer {
    const key = parseEncryptionKey(this.config.get<string>('ENCRYPTION_KEY'));
    if (!key) throw new ServiceUnavailableException('MFA is unavailable: ENCRYPTION_KEY is not configured');
    return key;
  }

  /** Step 1 of enrolment: stores a new (not yet active) secret and returns it for the authenticator app. */
  async startMfaEnrollment(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.role !== UserRole.SUPER_ADMIN) throw new NotFoundException('Gebruiker niet gevonden');
    if (user.mfaEnabledAt) throw new ConflictException('Tweestapsverificatie is al ingeschakeld');
    const secret = generateTotpSecret();
    await this.prisma.user.update({ where: { id: userId }, data: { mfaSecret: encryptSecret(secret, this.mfaKey()) } });
    return { secret, otpauthUrl: otpauthUrl(secret, user.username ?? user.email ?? 'admin') };
  }

  /** Step 2: a valid code activates MFA, revokes older sessions and returns the recovery codes (shown once). */
  async enableMfa(userId: string, code: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.role !== UserRole.SUPER_ADMIN || !user.mfaSecret) throw new BadRequestException('Start eerst het instellen van tweestapsverificatie');
    if (user.mfaEnabledAt) throw new ConflictException('Tweestapsverificatie is al ingeschakeld');
    if (!verifyTotp(decryptSecret(user.mfaSecret, this.mfaKey()), code)) throw new BadRequestException('Ongeldige code');
    const { codes, hashes } = generateRecoveryCodes();
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { mfaEnabledAt: new Date(), mfaRecoveryCodes: hashes, sessionVersion: { increment: 1 } },
      include: WITH_PROFILES,
    });
    await this.prisma.auditLog.create({ data: { actorUserId: userId, action: 'MFA_ENABLED', targetType: 'USER', targetId: userId } });
    return { accessToken: this.generateJwt(updated, true), user: this.sanitizeUser(updated), recoveryCodes: codes };
  }

  /** Second login step: TOTP code or one recovery code (consumed atomically). */
  async verifyMfaLogin(mfaToken: string, code: string) {
    const invalid = () => new UnauthorizedException('Ongeldige of verlopen code');
    let payload: { sub?: string; purpose?: string; sv?: number };
    try {
      payload = this.jwtService.verify(mfaToken);
    } catch {
      throw invalid();
    }
    if (payload.purpose !== MFA_LOGIN_PURPOSE || !payload.sub) throw invalid();
    const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, include: WITH_PROFILES });
    if (!user || user.status !== UserStatus.ACTIVE || !user.mfaEnabledAt || !user.mfaSecret || (payload.sv ?? 0) !== user.sessionVersion) throw invalid();

    const ok = /^\d{6}$/.test(code)
      ? verifyTotp(decryptSecret(user.mfaSecret, this.mfaKey()), code)
      : await this.useRecoveryCode(user.id, code);
    if (!ok) throw invalid();

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return { accessToken: this.generateJwt(user, true), user: this.sanitizeUser(user) };
  }

  private async useRecoveryCode(userId: string, code: string): Promise<boolean> {
    const hash = hashRecoveryCode(code);
    const removed = await this.prisma.$executeRaw`
      UPDATE "users" SET "mfa_recovery_codes" = array_remove("mfa_recovery_codes", ${hash})
      WHERE "id" = ${userId}::uuid AND ${hash} = ANY("mfa_recovery_codes")`;
    if (removed !== 1) return false;
    await this.prisma.auditLog.create({ data: { actorUserId: userId, action: 'MFA_RECOVERY_CODE_USED', targetType: 'USER', targetId: userId } });
    return true;
  }

  /** Removes the provider link (idempotent). The user's own account is kept until they ask for full deletion. */
  async unlinkOAuthAccount(provider: string, providerAccountId: string): Promise<void> {
    await this.prisma.oAuthAccount.deleteMany({ where: { provider, providerAccountId } });
  }

  /**
   * Completes a login that a provider (Google) already verified.
   * - known provider account  -> log in
   * - known verified email    -> link provider to that account, log in
   * - otherwise               -> create account (role required, else 409 ROLE_REQUIRED)
   * Linking a still-unverified password account clears its password, so someone
   * who pre-registered another person's email cannot keep access to it.
   */
  async completeSocialLogin(
    profile: { provider: string; providerAccountId: string; email: string | null; emailVerified: boolean; name: string | null },
    role?: UserRole,
  ) {
    const include = WITH_PROFILES;
    const linked = await this.prisma.oAuthAccount.findUnique({
      where: { provider_providerAccountId: { provider: profile.provider, providerAccountId: profile.providerAccountId } },
      include: { user: { include } },
    });

    let user: UserWithProfiles | null = linked?.user ?? null;

    if (!user) {
      if (!profile.email || !profile.emailVerified) {
        throw new BadRequestException('Dit account heeft geen bevestigd e-mailadres');
      }
      const existing = await this.prisma.user.findFirst({ where: { email: { equals: profile.email, mode: 'insensitive' } }, include });
      if (existing) {
        const wasPending = existing.status === UserStatus.PENDING_VERIFICATION;
        if (existing.status === UserStatus.SUSPENDED || existing.status === UserStatus.DELETED) {
          throw new UnauthorizedException('Account is geschorst of gedeactiveerd');
        }
        await this.prisma.$transaction([
          this.prisma.oAuthAccount.create({ data: { userId: existing.id, provider: profile.provider, providerAccountId: profile.providerAccountId } }),
          ...(wasPending
            ? [
                this.prisma.user.update({
                  where: { id: existing.id },
                  data: { status: UserStatus.ACTIVE, emailVerifiedAt: new Date(), passwordHash: null, verificationCode: null, verificationCodeExpiresAt: null },
                }),
              ]
            : []),
        ]);
        user = wasPending ? { ...existing, status: UserStatus.ACTIVE } : existing;
      } else {
        if (role !== UserRole.CONSUMER && role !== UserRole.BUSINESS_OWNER) {
          throw new ConflictException({ code: 'ROLE_REQUIRED', message: 'Kies eerst of je klant of ondernemer bent' });
        }
        const displayName = (profile.name || profile.email.split('@')[0]).slice(0, 80);
        user = await this.prisma.$transaction(async (tx) => {
          const created = await tx.user.create({
            data: { email: profile.email, role, status: UserStatus.ACTIVE, emailVerifiedAt: new Date() },
          });
          await tx.oAuthAccount.create({ data: { userId: created.id, provider: profile.provider, providerAccountId: profile.providerAccountId } });
          if (role === UserRole.CONSUMER) {
            await tx.consumerProfile.create({ data: { userId: created.id, displayName } });
          } else {
            await tx.businessOwnerProfile.create({ data: { userId: created.id, displayName } });
          }
          return tx.user.findUniqueOrThrow({ where: { id: created.id }, include });
        });
      }
    }

    if (user.status === UserStatus.SUSPENDED || user.status === UserStatus.DELETED) {
      throw new UnauthorizedException('Account is geschorst of gedeactiveerd');
    }
    if (user.status === UserStatus.PENDING_VERIFICATION) {
      // Existing pending account found through an already linked provider (defensive).
      throw new UnauthorizedException('Account is nog niet geverifieerd');
    }
    // Only SUPER_ADMIN-free flows: admins sign in with their password only.
    if (user.role === UserRole.SUPER_ADMIN) throw new UnauthorizedException('Ongeldige inlogpoging');

    await this.prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    return { accessToken: this.generateJwt(user), user: this.sanitizeUser(user) };
  }

  /**
   * A customer turns their account into a shop-owner account (the shop details follow in onboarding).
   * The customer profile and its order history stay in the database. Staff of another shop can't
   * switch, because their staff access belongs to the customer role.
   */
  async becomeOwner(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { consumerProfile: true, employeeships: { where: { status: 'ACTIVE' }, select: { id: true } } },
    });
    if (!user || user.role !== UserRole.CONSUMER || user.isGuest) {
      throw new ForbiddenException('Alleen klantaccounts kunnen winkeleigenaar worden');
    }
    if (user.employeeships.length > 0) {
      throw new ConflictException({ code: 'ACTIVE_EMPLOYEE', message: 'Je werkt voor een winkel. Stop daar eerst als medewerker of gebruik een ander account.' });
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.businessOwnerProfile.upsert({
        where: { userId },
        create: { userId, displayName: user.consumerProfile?.displayName ?? 'Winkeleigenaar', phone: user.consumerProfile?.phone ?? user.mobile },
        update: {},
      });
      return tx.user.update({ where: { id: userId }, data: { role: UserRole.BUSINESS_OWNER }, include: WITH_PROFILES });
    });
    // New role = new session (the role is in the token the frontend routes on).
    return { accessToken: this.generateJwt(updated), user: this.sanitizeUser(updated) };
  }

  async getMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: WITH_PROFILES,
    });
    if (!user) throw new NotFoundException('Gebruiker niet gevonden');
    return this.sanitizeUser(user);
  }

  /**
   * Step 1 of a password reset, by e-mail address or phone number. With a verified mobile the code goes by SMS
   * (8.3); otherwise the e-mail link is sent. The answer is the same in every case, so it never reveals an account.
   */
  async forgotPassword(dto: ForgotPasswordDto, ctx: { ip?: string; locale?: 'nl' | 'en' } = {}) {
    const response = { message: 'Als het account bij ons bekend is, hebben we een sms-code of een herstellink gestuurd.' };
    const external = this.externalVerifier();
    if (!this.mail.isConfigured() && !this.smsCodes.canSend(external)) {
      throw new HttpException('Wachtwoordherstel is tijdelijk niet beschikbaar', HttpStatus.SERVICE_UNAVAILABLE);
    }
    const identifier = (dto.identifier ?? dto.email ?? '').trim();
    const user = identifier ? await this.findByIdentifier(identifier) : null;
    if (!user || user.status === UserStatus.DELETED || user.isGuest) return response;

    if (user.mobile && user.mobileVerifiedAt && this.smsCodes.canSend(external)) {
      try {
        await this.smsCodes.send(OtpPurpose.PASSWORD_RESET, user.mobile, { userId: user.id, ...ctx, external });
      } catch (err) {
        // Cooldown, limits or a failed SMS must not reveal that the account exists.
        this.logger.warn(`Password reset code not sent (${err instanceof HttpException ? err.getStatus() : 'error'})`);
      }
      return response;
    }
    if (!user.email || !this.mail.isConfigured()) return response;
    const email = user.email;

    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');

    await this.prisma.$transaction([
      // Only the newest reset link stays valid.
      this.prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash, expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS) },
      }),
    ]);

    const frontendUrl = this.config.get<string>('FRONTEND_URL') || (this.config.get<string>('CORS_ORIGIN') || 'http://localhost:3000').split(',')[0].trim();
    try {
      await this.mail.send({
        to: email,
        channel: 'EMAIL',
        subject: 'Wachtwoord herstellen',
        text: `Gebruik deze link om je wachtwoord te herstellen (1 uur geldig): ${frontendUrl.replace(/\/$/, '')}/reset-password?token=${token}`,
      });
    } catch (err) {
      this.logger.warn(`Password reset message could not be delivered (${err instanceof Error ? err.name : 'error'})`);
    }

    // The token is deliberately NOT part of the response.
    return response;
  }

  /** Step 2 with an SMS code: returns a one-time reset token (10 min) for /auth/reset-password. */
  async verifyResetCode(identifier: string, code: string) {
    const invalid = () => new BadRequestException({ code: 'OTP_INVALID', message: 'Ongeldige of verlopen code' });
    const user = await this.findByIdentifier(identifier);
    if (!user || !user.mobile || !user.mobileVerifiedAt || user.status === UserStatus.DELETED) throw invalid();
    await this.smsCodes.verify(OtpPurpose.PASSWORD_RESET, user.mobile, code, { consumedAt: new Date() }, this.externalVerifier());

    const token = crypto.randomBytes(32).toString('hex');
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.updateMany({ where: { userId: user.id, usedAt: null }, data: { usedAt: new Date() } }),
      this.prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: crypto.createHash('sha256').update(token).digest('hex'), expiresAt: new Date(Date.now() + RESET_CODE_TOKEN_TTL_MS) },
      }),
    ]);
    return { resetToken: token };
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = crypto.createHash('sha256').update(dto.token).digest('hex');

    const resetToken = await this.prisma.passwordResetToken.findFirst({
      where: { tokenHash, usedAt: null, expiresAt: { gt: new Date() } },
    });
    if (!resetToken) throw new BadRequestException('Ongeldige of verlopen reset token');

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_ROUNDS);

    await this.prisma.$transaction(async (tx) => {
      // Claim the token atomically: a concurrent request with the same token gets count 0.
      const claimed = await tx.passwordResetToken.updateMany({
        where: { id: resetToken.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (claimed.count !== 1) throw new BadRequestException('Ongeldige of verlopen reset token');
      // New password ends every existing session.
      await tx.user.update({ where: { id: resetToken.userId }, data: { passwordHash, sessionVersion: { increment: 1 } } });
    });

    return { message: 'Wachtwoord succesvol bijgewerkt. Je kunt nu inloggen.' };
  }

  /** Lifetime of the session in ms (read from the signed token). */
  sessionMaxAgeMs(token: string): number {
    const decoded = this.jwtService.decode(token) as { exp?: number; iat?: number } | null;
    if (decoded?.exp) return Math.max(0, decoded.exp * 1000 - Date.now());
    return 24 * 60 * 60 * 1000;
  }

  private generateJwt(user: { id: string; role: UserRole; sessionVersion: number }, mfa = false): string {
    // No PII in the token: it is also readable by the Next.js edge middleware.
    return this.jwtService.sign({ sub: user.id, role: user.role, sv: user.sessionVersion, ...(mfa ? { mfa: true } : {}) });
  }

  private sanitizeUser(user: UserWithProfiles) {
    const profileId =
      user.role === UserRole.CONSUMER ? user.consumerProfile?.id : user.role === UserRole.BUSINESS_OWNER ? user.businessOwnerProfile?.id : undefined;
    const displayName =
      user.role === UserRole.CONSUMER
        ? user.consumerProfile?.displayName
        : user.role === UserRole.BUSINESS_OWNER
        ? user.businessOwnerProfile?.displayName
        : 'Super Admin';

    return {
      id: user.id,
      email: user.email,
      mobile: user.mobile,
      username: user.username,
      role: user.role,
      status: user.status,
      displayName,
      avatarUrl: (user.role === UserRole.CONSUMER ? user.consumerProfile : user.role === UserRole.BUSINESS_OWNER ? user.businessOwnerProfile : null)?.profileImageAsset?.url ?? null,
      profileId,
      isGuest: user.isGuest,
      createdAt: user.createdAt,
    };
  }
}
