-- LocalSpotter service fee, charged once per product checkout (included in total_amount).
ALTER TABLE "customer_orders" ADD COLUMN "service_fee" DECIMAL(10,2) NOT NULL DEFAULT 0;
