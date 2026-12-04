/**
 * Fail-fast validation of required environment variables. Runs once at
 * bootstrap (ConfigModule `validate`). Secrets are never echoed in messages.
 */
const MIN_SECRET_LENGTH = 32;
const KNOWN_PLACEHOLDERS = ['changeme', 'change_me', 'change-me', 'secret', 'localspotter_super_secret_jwt_key_2026_change_in_production'];

export function validateEnv(config: Record<string, unknown>): Record<string, unknown> {
  const errors: string[] = [];
  const env = String(config.NODE_ENV ?? 'development');
  const isProd = env === 'production';

  const jwt = typeof config.JWT_SECRET === 'string' ? config.JWT_SECRET : '';
  if (jwt.length < MIN_SECRET_LENGTH) {
    errors.push(`JWT_SECRET is required and must be at least ${MIN_SECRET_LENGTH} characters (generate with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")`);
  } else if (KNOWN_PLACEHOLDERS.some((p) => jwt.toLowerCase().includes(p))) {
    errors.push('JWT_SECRET looks like a placeholder; set a unique random value');
  }

  if (!config.DATABASE_URL) {
    errors.push('DATABASE_URL is required');
  }

  if (isProd) {
    if (!config.CORS_ORIGIN) errors.push('CORS_ORIGIN is required in production');
    if (config.MAIL_TRANSPORT === 'dev-file') errors.push('MAIL_TRANSPORT=dev-file is not allowed in production');
  }

  if (config.MAIL_TRANSPORT === 'resend') {
    if (!config.RESEND_API_KEY) errors.push('RESEND_API_KEY is required when MAIL_TRANSPORT=resend');
    if (!config.MAIL_FROM) errors.push('MAIL_FROM is required when MAIL_TRANSPORT=resend (e.g. "LocalSpotter <no-reply@your-domain>")');
  }
  if (config.MAIL_TRANSPORT === 'bird') {
    if (!config.BIRD_API_KEY) errors.push('BIRD_API_KEY is required when MAIL_TRANSPORT=bird');
    if (!config.MAIL_FROM) errors.push('MAIL_FROM is required when MAIL_TRANSPORT=bird (an address on a domain verified in Bird)');
  }
  if (isProd && config.MAIL_TRANSPORT !== 'resend' && config.MAIL_TRANSPORT !== 'bird') {
    errors.push('MAIL_TRANSPORT=bird or resend is required in production (otherwise signup and password reset return 503)');
  }

  const stripeKey = typeof config.STRIPE_SECRET_KEY === 'string' ? config.STRIPE_SECRET_KEY.trim() : '';
  if (stripeKey) {
    if (!/^(sk|rk)_(live|test)_[A-Za-z0-9]{10,}$/.test(stripeKey)) {
      errors.push('STRIPE_SECRET_KEY must be a Stripe secret key (sk_test_... or sk_live_...)');
    }
    const webhookSecret = typeof config.STRIPE_WEBHOOK_SECRET === 'string' ? config.STRIPE_WEBHOOK_SECRET.trim() : '';
    if (webhookSecret && !/^whsec_[A-Za-z0-9]{10,}$/.test(webhookSecret)) {
      errors.push('STRIPE_WEBHOOK_SECRET must be a Stripe webhook signing secret (whsec_...)');
    }
    const connectSecret = typeof config.STRIPE_CONNECT_WEBHOOK_SECRET === 'string' ? config.STRIPE_CONNECT_WEBHOOK_SECRET.trim() : '';
    if (connectSecret && !/^whsec_[A-Za-z0-9]{10,}$/.test(connectSecret)) {
      errors.push('STRIPE_CONNECT_WEBHOOK_SECRET must be a Stripe webhook signing secret (whsec_...)');
    }
    if (isProd && !webhookSecret) {
      errors.push('STRIPE_WEBHOOK_SECRET is required when STRIPE_SECRET_KEY is set in production (payments are confirmed by Stripe webhooks)');
    }
    if (isProd && !config.FRONTEND_URL) {
      errors.push('FRONTEND_URL is required when STRIPE_SECRET_KEY is set in production (customers return there after paying)');
    }
  }

  // SMS codes (Twilio Verify): all three or none, so a typo doesn't silently disable mobile sign-up.
  const twilio = ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_VERIFY_SERVICE_SID'].map((k) => (typeof config[k] === 'string' ? (config[k] as string).trim() : ''));
  if (twilio.some(Boolean)) {
    if (!twilio.every(Boolean)) errors.push('TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_VERIFY_SERVICE_SID must be set together');
    if (twilio[0] && !/^AC[0-9a-f]{32}$/i.test(twilio[0])) errors.push('TWILIO_ACCOUNT_SID must look like AC followed by 32 hex characters');
    if (twilio[2] && !/^VA[0-9a-f]{32}$/i.test(twilio[2])) errors.push('TWILIO_VERIFY_SERVICE_SID must look like VA followed by 32 hex characters');
  }

  // SMS codes and order messages (Phase 8): Bird, or the local outbox outside production.
  const smsProvider = typeof config.SMS_PROVIDER === 'string' ? config.SMS_PROVIDER.trim() : '';
  if (smsProvider && smsProvider !== 'bird' && smsProvider !== 'dev-file') errors.push('SMS_PROVIDER must be "bird" or "dev-file"');
  if (smsProvider === 'bird') {
    if (!config.BIRD_API_KEY) errors.push('BIRD_API_KEY is required when SMS_PROVIDER=bird');
    if (!config.BIRD_SMS_FROM) errors.push('BIRD_SMS_FROM is required when SMS_PROVIDER=bird (alphanumeric sender, e.g. LocalSpotter)');
    const base = String(config.BIRD_API_BASE_URL ?? 'https://eu1.platform.bird.com');
    if (!/^https:\/\//.test(base)) errors.push('BIRD_API_BASE_URL must be an https URL (e.g. https://eu1.platform.bird.com)');
  }
  if (isProd) {
    if (smsProvider === 'dev-file') errors.push('SMS_PROVIDER=dev-file is not allowed in production');
    if (smsProvider !== 'bird' && !twilio.every(Boolean)) {
      errors.push('An SMS provider is required in production (SMS_PROVIDER=bird with BIRD_API_KEY and BIRD_SMS_FROM): sign-up, login and password reset send SMS codes');
    }
    const otpSecret = typeof config.OTP_HMAC_SECRET === 'string' ? config.OTP_HMAC_SECRET : '';
    if (otpSecret.length < MIN_SECRET_LENGTH) errors.push(`OTP_HMAC_SECRET is required in production (at least ${MIN_SECRET_LENGTH} random characters)`);
  }

  // File storage (Phase 4): Supabase Storage, or Cloudinary until staging is verified.
  const storageProvider = typeof config.STORAGE_PROVIDER === 'string' ? config.STORAGE_PROVIDER.trim() : '';
  if (storageProvider && storageProvider !== 'supabase' && storageProvider !== 'cloudinary') errors.push('STORAGE_PROVIDER must be "supabase" or "cloudinary"');
  if (storageProvider === 'supabase') {
    if (!/^https:\/\/[^/]+$/.test(String(config.SUPABASE_URL ?? '').replace(/\/+$/, ''))) errors.push('SUPABASE_URL is required when STORAGE_PROVIDER=supabase (https://<project-ref>.supabase.co)');
    if (!config.SUPABASE_SERVICE_ROLE_KEY) errors.push('SUPABASE_SERVICE_ROLE_KEY is required when STORAGE_PROVIDER=supabase (API only, never in a frontend)');
  }

  const encryptionKey = typeof config.ENCRYPTION_KEY === 'string' ? config.ENCRYPTION_KEY.trim() : '';
  if (encryptionKey && Buffer.from(encryptionKey, 'base64').length !== 32) {
    errors.push('ENCRYPTION_KEY must be base64 of exactly 32 bytes (node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'base64\'))")');
  }
  const intVar = (name: string, min: number, max: number) => {
    const raw = config[name];
    if (raw === undefined || raw === '') return;
    const n = Number(raw);
    if (!Number.isInteger(n) || n < min || n > max) errors.push(`${name} must be an integer between ${min} and ${max}`);
  };
  intVar('COMMISSION_DEFAULT_BPS', 0, 5000);
  intVar('PAYOUT_HOLD_DAYS', 0, 90);
  intVar('PAYOUT_MIN_CENTS', 0, 10000000);
  intVar('RETURN_WINDOW_DAYS', 1, 90);

  if (errors.length > 0) {
    throw new Error(`Invalid environment configuration:\n - ${errors.join('\n - ')}`);
  }
  return config;
}
