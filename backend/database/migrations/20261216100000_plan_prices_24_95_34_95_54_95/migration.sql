-- Owner-requested plan prices: Webshop 24.95, Shoproutes 34.95, Workshop 54.95 (EUR per month).
-- Supersedes 12/27/57. Idempotent (sets absolute values by slug).
UPDATE "subscription_plans" SET "monthly_price" = 24.95 WHERE "slug" = 'WEBSHOP';
UPDATE "subscription_plans" SET "monthly_price" = 34.95 WHERE "slug" = 'SHOPROUTES';
UPDATE "subscription_plans" SET "monthly_price" = 54.95 WHERE "slug" = 'WORKSHOP';
