"use client";

import React from "react";
import { AdminLayout } from "@/layouts/AdminLayout";
import { useLocale } from "@/i18n/LocaleContext";
import { useFormat } from "@/i18n/useFormat";
import { EmptyState } from "@/components/feedback/EmptyState";
import { ErrorState } from "@/components/feedback/ErrorState";
import { LoadingState } from "@/components/feedback/LoadingState";
import { useApiResource } from "@/lib/hooks/useApiResource";
import { adminApi } from "@/lib/api/admin";
import { ReturnStatusBadge } from "@/features/returns/ReturnStatusBadge";

export default function AdminReturnsPage() {
  const { t } = useLocale();
  const f = useFormat();
  const { data, error, loading, reload } = useApiResource("admin-returns", () => adminApi.getReturns());

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-6xl mx-auto">
        <div className="pb-2 border-b border-[#EAEAEA]">
          <h1 className="text-xl font-bold font-rubik text-ls-navy">{t("admin.returnsOverview")}</h1>
          <p className="text-xs text-ls-muted">{t("adminx.returns.subtitle")}</p>
        </div>
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : loading ? (
          <LoadingState />
        ) : !data || data.length === 0 ? (
          <EmptyState title={t("returns.shop.emptyTitle")} description={t("adminx.returns.empty")} />
        ) : (
          <div className="bg-white rounded-3xl border border-[#EAEAEA] shadow-2xs overflow-x-auto no-scrollbar">
            <table className="w-full text-left text-xs">
              <thead className="bg-ls-bg border-b border-[#EAEAEA] font-bold text-ls-navy">
                <tr>
                  <th className="p-3">{t("adminx.returns.colReturn")}</th>
                  <th className="p-3">{t("adminx.payouts.colShop")}</th>
                  <th className="p-3">{t("adminx.returns.colCustomer")}</th>
                  <th className="p-3">{t("common.status")}</th>
                  <th className="p-3">{t("adminx.returns.colRefund")}</th>
                  <th className="p-3">{t("common.date")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ls-line">
                {data.map((r) => (
                  <tr key={r.id}>
                    <td className="p-3 font-bold text-ls-navy">
                      {r.returnNumber}
                      <span className="block text-[11px] font-normal text-ls-muted">{r.orderNumber}</span>
                    </td>
                    <td className="p-3">{r.businessName}</td>
                    <td className="p-3">{r.customerName}</td>
                    <td className="p-3"><ReturnStatusBadge status={r.status} /></td>
                    <td className="p-3">
                      {r.refundAmountCents !== null ? f.currency(r.refundAmountCents / 100) : "-"}
                      {r.refundStatus === "FAILED" && <span className="block text-[11px] text-[#A3243F] font-bold">{t("adminx.returns.refundFailed")}</span>}
                    </td>
                    <td className="p-3 text-ls-muted">{f.date(r.requestedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
