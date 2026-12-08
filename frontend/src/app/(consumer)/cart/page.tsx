"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ShoppingBag, Trash2, ArrowRight, Store } from "lucide-react";
import { ConsumerLayout } from "@/layouts/ConsumerLayout";
import { Button } from "@/components/ui/Button";
import { useLocale } from "@/i18n/LocaleContext";
import { useFormat } from "@/i18n/useFormat";
import { LoadingState } from "@/components/feedback/LoadingState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { useCart } from "@/features/cart/CartContext";
import { useErrorMessage } from "@/lib/hooks/useErrorMessage";
import { pastelFor } from "@/lib/utils";


export default function CartPage() {
  const { items, subtotal, serviceFee, isLoading, isUpdating, error, reload, updateQuantity: setQuantity, removeItem } = useCart();
  const { t } = useLocale();
  const f = useFormat();
  const errMsg = useErrorMessage();
  const [actionError, setActionError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    setActionError(null);
    try {
      await action();
    } catch (err) {
      setActionError(errMsg(err));
    }
  };

  const updateQuantity = (id: string, delta: number) => {
    const current = items.find((i) => i.id === id);
    if (!current) return;
    void run(() => setQuantity(id, current.quantity + delta));
  };

    return (
    <ConsumerLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl md:text-[34px] md:leading-tight font-medium font-rubik text-ls-navy flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-ls-accent-text" /> {t("cart.title")}
          </h1>
          <p className="text-sm text-ls-muted mt-1">{t("cart.subtitle")}</p>
        </div>

        {actionError && (
          <div role="alert" className="bg-[#F2D9DE]/50 border border-[#ED4C5C]/30 text-[#555555] text-xs rounded-2xl p-3">
            {actionError}
          </div>
        )}

        {isLoading ? (
          <LoadingState label={t("cart.loading")} />
        ) : error ? (
          <ErrorState title={t("cart.unavailable")} message={error} onRetry={reload} />
        ) : items.length === 0 ? (
          <div className="bg-white p-8 rounded-3xl border border-[#EAEAEA] text-center space-y-4">
            <ShoppingBag className="w-12 h-12 text-ls-muted mx-auto" />
            <h3 className="text-base font-bold font-rubik text-ls-navy">{t("cart.emptyTitle")}</h3>
            <p className="text-xs text-ls-muted">{t("cart.emptyDesc")}</p>
            <Link href="/products" className="inline-block">
              <Button variant="primary" size="md">
                {t("cart.browseProducts")}
              </Button>
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_360px] gap-6 items-start">
            {/* Cart Items List */}
            <div className="bg-white rounded-[20px] p-4 md:p-6 border border-ls-line space-y-4">
              {items.map((item) => (
                <div key={item.id} className="flex gap-3.5 pb-4 border-b border-ls-line last:border-b-0 last:pb-0">
                  <div className={`relative w-20 h-20 md:w-24 md:h-24 rounded-xl overflow-hidden shrink-0 ${pastelFor(item.id)}`}>
                    {item.image ? (
                      <Image src={item.image} alt={item.name} fill className="object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-ls-muted">
                        <ShoppingBag className="w-7 h-7 text-ls-navy/30" strokeWidth={1.5} />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      <span className="text-[11px] font-bold text-ls-accent-text flex items-center gap-1">
                        <Store className="w-3 h-3" /> {item.businessName}
                      </span>
                      <h3 className="text-sm font-bold text-ls-navy truncate">{item.name}</h3>
                      {item.variantLabel && <span className="text-[11px] text-ls-muted">{item.variantLabel}</span>}
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-sm font-extrabold text-ls-navy">
                        {f.currency(item.price * item.quantity)}
                      </span>

                      <div className="flex items-center gap-3">
                        <div className="flex items-center border border-[#EAEAEA] rounded-lg bg-ls-bg">
                          <button
                            onClick={() => updateQuantity(item.id, -1)}
                            aria-label={t("cart.decrease")}
                            disabled={isUpdating}
                            className="w-9 h-9 flex items-center justify-center font-bold text-sm"
                          >
                            -
                          </button>
                          <span className="w-7 text-center text-xs font-bold">{item.quantity}</span>
                          <button
                            onClick={() => updateQuantity(item.id, 1)}
                            aria-label={t("cart.increase")}
                            disabled={isUpdating}
                            className="w-9 h-9 flex items-center justify-center font-bold text-sm"
                          >
                            +
                          </button>
                        </div>

                        <button
                          onClick={() => void run(() => removeItem(item.id))}
                          disabled={isUpdating}
                          aria-label={t("cart.removeItem")}
                          className="p-2.5 -m-1 text-[#ED4C5C] hover:bg-[#F2D9DE] rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Summary Box */}
            <div className="md:sticky md:top-32 bg-white p-5 md:p-6 rounded-[20px] border border-ls-line space-y-3">
              <h2 className="font-rubik font-medium text-xl text-ls-navy pb-1">{t("site.cart.summary")}</h2>
              <div className="flex justify-between text-xs text-[#555555]">
                <span>{t("cart.subtotal")}</span>
                <span className="font-bold text-ls-navy">{f.currency(subtotal)}</span>
              </div>
              <div className="flex justify-between text-xs text-[#555555]">
                <span>{t("cart.delivery")}</span>
                <span className="font-bold text-ls-navy">{t("cart.deliveryAtCheckout")}</span>
              </div>
              <div className="flex justify-between text-xs text-[#555555]">
                <span title={t("cart.serviceFeeNote")}>{t("cart.serviceFee")}</span>
                <span className="font-bold text-ls-navy">{f.currency(serviceFee)}</span>
              </div>
              <div className="flex justify-between text-base font-extrabold text-ls-navy pt-2 border-t border-ls-line">
                <span>{t("cart.totalInclVat")}</span>
                <span>{f.currency(subtotal + serviceFee)}</span>
              </div>
              <p className="text-[11px] text-ls-muted">{t("cart.serviceFeeNote")}</p>

              <Link href="/checkout" className="block pt-2">
                <Button variant="primary" size="lg" fullWidth className="gap-2">
                  {t("cart.toCheckout")} <ArrowRight className="w-5 h-5" />
                </Button>
              </Link>
            </div>
          </div>
        )}
      </div>
    </ConsumerLayout>
  );
}
