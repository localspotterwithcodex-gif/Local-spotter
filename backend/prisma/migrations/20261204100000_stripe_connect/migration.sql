-- Stripe Connect (Express) state of a shop's payout account.
ALTER TABLE "payout_accounts"
  ADD COLUMN "stripe_charges_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "stripe_payouts_enabled" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "stripe_requirements_due" JSONB;
