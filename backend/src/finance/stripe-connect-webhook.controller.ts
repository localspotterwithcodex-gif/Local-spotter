import { BadRequestException, Controller, Headers, HttpCode, HttpStatus, Logger, Post, Req, ServiceUnavailableException, UseGuards } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { RateLimit, RateLimitGuard } from '../common/guards/rate-limit.guard';
import { verifyStripeSignature } from '../payments/stripe.gateway';
import { PayoutAccountService } from './payout-account.service';

/**
 * Stripe Connect events (own endpoint, own signing secret). Like the payments webhook, the signature is checked first and the
 * handler only takes the account id from the event, then re-reads the account from Stripe: a forged event changes nothing.
 */
@ApiTags('Payments')
@Controller('payments/webhooks')
@UseGuards(RateLimitGuard)
export class StripeConnectWebhookController {
  private readonly logger = new Logger(StripeConnectWebhookController.name);

  constructor(
    private readonly accounts: PayoutAccountService,
    private readonly config: ConfigService,
  ) {}

  @Post('stripe-connect')
  @HttpCode(HttpStatus.OK)
  @RateLimit({ limit: 300, windowMs: 60 * 1000 })
  @ApiOperation({ summary: 'Stripe Connect webhook (signed; account.updated, transfer.reversed)' })
  async stripeConnect(@Req() req: RawBodyRequest<Request>, @Headers('stripe-signature') signature?: string) {
    const secret = this.config.get<string>('STRIPE_CONNECT_WEBHOOK_SECRET')?.trim();
    if (!secret) throw new ServiceUnavailableException('Stripe Connect webhooks are not configured');
    const raw = req.rawBody;
    if (!raw || !verifyStripeSignature(raw, signature, secret)) throw new BadRequestException('Invalid signature');

    let event: { type?: unknown; data?: { object?: { id?: unknown; metadata?: { payoutId?: unknown } } } };
    try {
      event = JSON.parse(raw.toString('utf8'));
    } catch {
      throw new BadRequestException('Invalid payload');
    }
    const obj = event.data?.object;
    if (event.type === 'account.updated' && typeof obj?.id === 'string') {
      await this.accounts.syncStripe(obj.id);
    } else if (event.type === 'transfer.reversed') {
      // The payout is already PAID; a reversal needs a human decision (credit the shop back or not), so it is only reported.
      this.logger.error(`Stripe transfer reversed for payout ${String(obj?.metadata?.payoutId ?? 'unknown')}: review it in the admin panel`);
    }
    return { ok: true };
  }
}
