"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { Clock, MapPin, CalendarDays } from "lucide-react";
import { Workshop } from "@/types/workshop";
import { useLocale } from "@/i18n/LocaleContext";
import { useFormat } from "@/i18n/useFormat";

interface WorkshopCardProps {
  workshop: Workshop;
}

/** Workshop tile: photo with a date block, title, time, host and place, price and availability. */
export const WorkshopCard: React.FC<WorkshopCardProps> = ({ workshop }) => {
  const { t } = useLocale();
  const f = useFormat();
  const month = f.monthShort(workshop.date);
  const day = new Date(workshop.date).getDate().toString();
  const spotsLeft = Math.max(0, workshop.capacity - workshop.bookedCount);
  const isSoldOut = spotsLeft === 0;

  return (
    <Link
      href={`/workshops/${workshop.id}`}
      className="group flex flex-col bg-white rounded-[20px] border border-ls-line overflow-hidden hover:border-ls-pink transition-colors min-w-0"
    >
      <div className="relative h-36 w-full bg-ls-yellow-light">
        {workshop.imageUrl ? (
          <Image src={workshop.imageUrl} alt={workshop.title} fill className="object-cover" sizes="(max-width: 768px) 100vw, 320px" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center text-[#B98321]" aria-hidden="true">
            <CalendarDays className="w-9 h-9" />
          </div>
        )}
        <div className="absolute left-3 top-3 w-13 py-1.5 rounded-xl bg-white text-center">
          <span className="block text-[11px] font-extrabold uppercase text-ls-pink-text leading-none">{month}</span>
          <span className="block font-rubik text-[22px] font-medium text-ls-navy leading-none mt-1">{day}</span>
        </div>
      </div>

      <div className="p-4 flex flex-col gap-2.5 flex-1">
        <h3 className="text-base font-extrabold text-ls-navy leading-snug line-clamp-2">{workshop.title}</h3>
        <div className="flex flex-col gap-1 text-[13px] text-ls-muted">
          <span className="flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            {workshop.startTime} – {workshop.finishTime} · {workshop.businessName}
          </span>
          <span className="flex items-center gap-1.5 truncate">
            <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{workshop.location}</span>
          </span>
        </div>
        <div className="mt-auto flex items-center justify-between gap-2 pt-1">
          <span className="text-base font-extrabold text-ls-navy">
            {workshop.price > 0 ? f.currency(workshop.price) : t("cards.free")}
            {workshop.price > 0 && <span className="text-xs font-semibold text-ls-muted"> {t("cards.perPerson")}</span>}
          </span>
          <span
            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
              isSoldOut ? "bg-[#EEF0F4] text-ls-ink-2" : spotsLeft <= 5 ? "bg-ls-yellow-light text-[#7F5210]" : "bg-ls-pink-light text-ls-navy"
            }`}
          >
            {isSoldOut ? t("cards.soldOut") : spotsLeft <= 5 ? t("cards.spotsLeft", { n: spotsLeft }) : t("cards.buyTicket")}
          </span>
        </div>
      </div>
    </Link>
  );
};
