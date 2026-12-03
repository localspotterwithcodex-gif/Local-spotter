const eur = new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' });
/** Decimal euros (orders, payments, payouts). */
export const formatEur = (value: unknown) => eur.format(Number(value ?? 0));
/** Integer cents (reports, ledger): never goes through floating-point euros before formatting. */
export const formatCents = (cents: unknown) => eur.format(Math.round(Number(cents ?? 0)) / 100);

/** Amsterdam calendar date + time, whatever the browser's own time zone is. */
export const formatDateTime = (iso: unknown) =>
  iso ? new Intl.DateTimeFormat('nl-NL', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Amsterdam' }).format(new Date(String(iso))) : '-';

/** Current month as YYYY-MM in Europe/Amsterdam (the reports use Amsterdam month boundaries). */
export const currentAmsterdamMonth = () => {
  const parts = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', timeZone: 'Europe/Amsterdam' }).format(new Date());
  return parts.slice(0, 7);
};
