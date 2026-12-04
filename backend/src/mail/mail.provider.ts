import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { mkdir, writeFile } from 'fs/promises';
import { join } from 'path';

export const MAIL_PROVIDER = Symbol('MAIL_PROVIDER');

export interface OutboundMessage {
  to: string;
  channel: 'EMAIL' | 'SMS';
  subject: string;
  text: string;
}

/** Boundary to the email delivery service (Resend or Bird). SMS goes through `src/sms` instead. */
export interface MailProvider {
  isConfigured(): boolean;
  /** Whether this provider can deliver on the given channel (Resend: EMAIL only). */
  supports(channel: OutboundMessage['channel']): boolean;
  send(message: OutboundMessage): Promise<void>;
}

/** Production default until a provider is wired: refuses to pretend delivery. */
@Injectable()
export class UnconfiguredMailProvider implements MailProvider {
  private readonly logger = new Logger(UnconfiguredMailProvider.name);

  isConfigured(): boolean {
    return false;
  }

  supports(): boolean {
    return false;
  }

  async send(): Promise<void> {
    this.logger.error('Message not sent: no email provider configured (set MAIL_TRANSPORT=bird or resend)');
    throw new ServiceUnavailableException('Message delivery is not configured');
  }
}

/**
 * Local development only (MAIL_TRANSPORT=dev-file): writes each message to
 * `.dev-outbox/` (git-ignored) instead of sending it, so one-time codes and
 * reset links never appear in application logs. Rejected in production by
 * env validation.
 */
@Injectable()
export class DevFileMailProvider implements MailProvider {
  isConfigured(): boolean {
    return true;
  }

  supports(): boolean {
    return true;
  }

  async send(message: OutboundMessage): Promise<void> {
    const dir = join(process.cwd(), '.dev-outbox');
    await mkdir(dir, { recursive: true });
    const safeTo = message.to.replace(/[^a-zA-Z0-9@._+-]/g, '_').slice(0, 80);
    await writeFile(join(dir, `${Date.now()}-${safeTo}.json`), JSON.stringify(message, null, 2), 'utf8');
  }
}

/**
 * POSTs JSON with one retry on network errors / 5xx / 429, reusing one Idempotency-Key so a retry can never
 * deliver the same code twice. Returns null when delivered, otherwise the last status (for the log, never the body).
 */
async function postWithOneRetry(
  fetchFn: typeof fetch,
  url: string,
  apiKey: string,
  body: unknown,
  timeoutMs: number,
): Promise<number | 'network' | null> {
  const idempotencyKey = randomUUID();
  let lastStatus: number | 'network' = 'network';
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetchFn(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': idempotencyKey },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return null;
      lastStatus = res.status;
      if (!(res.status === 429 || res.status >= 500)) break;
    } catch {
      lastStatus = 'network';
    }
    if (attempt === 0) await new Promise((r) => setTimeout(r, 500));
  }
  return lastStatus;
}

export interface ResendOptions {
  apiKey: string;
  from: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

/**
 * Production email delivery through the Resend HTTP API (no SDK dependency).
 * - EMAIL only; SMS is not implemented and fails loudly (503) instead of pretending.
 * - One retry on network errors / 5xx / 429, reusing an Idempotency-Key so the
 *   recipient can never get the same code twice.
 * - Never logs the API key, recipient or message body (codes/links are secrets).
 */
@Injectable()
export class ResendMailProvider implements MailProvider {
  private readonly logger = new Logger(ResendMailProvider.name);
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly opts: ResendOptions) {
    this.timeoutMs = opts.timeoutMs ?? 8000;
    this.fetchFn = opts.fetchFn ?? fetch;
  }

  isConfigured(): boolean {
    return true;
  }

  supports(channel: OutboundMessage['channel']): boolean {
    return channel === 'EMAIL';
  }

  async send(message: OutboundMessage): Promise<void> {
    if (message.channel !== 'EMAIL') {
      this.logger.error('SMS delivery requested but no SMS provider is implemented');
      throw new ServiceUnavailableException('Message delivery is not configured');
    }
    const lastStatus = await postWithOneRetry(
      this.fetchFn,
      'https://api.resend.com/emails',
      this.opts.apiKey,
      { from: this.opts.from, to: [message.to], subject: message.subject, text: message.text },
      this.timeoutMs,
    );
    if (lastStatus === null) return;
    this.logger.error(`Resend delivery failed (status: ${lastStatus})`);
    throw new ServiceUnavailableException('Message delivery failed');
  }
}

/** `LocalSpotter <no-reply@localspotter.nl>` or a bare address -> Bird's `{ email, name }` sender. */
export function parseMailFrom(from: string): { email: string; name?: string } {
  const m = /^\s*(.*?)\s*<\s*([^<>\s]+@[^<>\s]+)\s*>\s*$/.exec(from);
  if (m) return m[1] ? { email: m[2], name: m[1].replace(/^"|"$/g, '') } : { email: m[2] };
  return { email: from.trim() };
}

export interface BirdMailOptions {
  apiKey: string;
  from: string;
  /** Regional host, e.g. https://eu1.platform.bird.com (same as BIRD_API_BASE_URL for SMS). */
  baseUrl: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
}

/**
 * Production email delivery through the Bird Email API: POST {base}/v1/email/messages (bearer key,
 * Idempotency-Key deduped by Bird; checked against @messagebird/sdk 0.158.0, no SDK dependency).
 * Same rules as Resend: EMAIL only, one retry, never logs the key, recipient or body.
 */
@Injectable()
export class BirdMailProvider implements MailProvider {
  private readonly logger = new Logger('BirdMail');
  private readonly timeoutMs: number;
  private readonly fetchFn: typeof fetch;

  constructor(private readonly opts: BirdMailOptions) {
    this.timeoutMs = opts.timeoutMs ?? 8000;
    this.fetchFn = opts.fetchFn ?? fetch;
  }

  isConfigured(): boolean {
    return true;
  }

  supports(channel: OutboundMessage['channel']): boolean {
    return channel === 'EMAIL';
  }

  async send(message: OutboundMessage): Promise<void> {
    if (message.channel !== 'EMAIL') {
      this.logger.error('SMS delivery requested from the mail provider; SMS goes through SMS_PROVIDER');
      throw new ServiceUnavailableException('Message delivery is not configured');
    }
    const lastStatus = await postWithOneRetry(
      this.fetchFn,
      `${this.opts.baseUrl.replace(/\/+$/, '')}/v1/email/messages`,
      this.opts.apiKey,
      { from: parseMailFrom(this.opts.from), to: [message.to], subject: message.subject, text: message.text },
      this.timeoutMs,
    );
    if (lastStatus === null) return;
    this.logger.error(`Bird email delivery failed (status: ${lastStatus})`);
    throw new ServiceUnavailableException('Message delivery failed');
  }
}
