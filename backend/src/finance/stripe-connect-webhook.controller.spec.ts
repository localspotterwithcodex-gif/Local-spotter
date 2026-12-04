import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { createHmac } from 'crypto';
import { StripeConnectWebhookController } from './stripe-connect-webhook.controller';

const SECRET = 'whsec_connecttest123456';
const signed = (body: string) => {
  const t = Math.floor(Date.now() / 1000);
  return `t=${t},v1=${createHmac('sha256', SECRET).update(`${t}.${body}`).digest('hex')}`;
};

function make(secret: string | undefined = SECRET) {
  const accounts: any = { syncStripe: jest.fn().mockResolvedValue(null) };
  const ctl = new StripeConnectWebhookController(accounts, { get: () => secret } as any);
  return { ctl, accounts };
}
const req = (body: string) => ({ rawBody: Buffer.from(body) }) as any;

describe('StripeConnectWebhookController', () => {
  it('syncs the account on account.updated, using only the id from the event', async () => {
    const { ctl, accounts } = make();
    const body = JSON.stringify({ type: 'account.updated', data: { object: { id: 'acct_1', payouts_enabled: true } } });
    await expect(ctl.stripeConnect(req(body), signed(body))).resolves.toEqual({ ok: true });
    expect(accounts.syncStripe).toHaveBeenCalledWith('acct_1');
  });

  it('rejects a bad signature and does nothing', async () => {
    const { ctl, accounts } = make();
    const body = JSON.stringify({ type: 'account.updated', data: { object: { id: 'acct_1' } } });
    await expect(ctl.stripeConnect(req(body), 't=1,v1=00')).rejects.toBeInstanceOf(BadRequestException);
    expect(accounts.syncStripe).not.toHaveBeenCalled();
  });

  it('is unavailable without the Connect signing secret and ignores other events', async () => {
    await expect(make('').ctl.stripeConnect(req('{}'), 'x')).rejects.toBeInstanceOf(ServiceUnavailableException);
    const { ctl, accounts } = make();
    const body = JSON.stringify({ type: 'charge.succeeded', data: { object: { id: 'ch_1' } } });
    await ctl.stripeConnect(req(body), signed(body));
    expect(accounts.syncStripe).not.toHaveBeenCalled();
  });
});
