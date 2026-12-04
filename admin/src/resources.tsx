import type { ReactNode } from 'react';
import { Tag } from 'antd';
import { api } from './api';
import { formatCents, formatDateTime, formatEur } from './money';

export interface Column {
  title: string;
  /** Dot path into the API row, e.g. `business.name`. */
  path: string;
  render?: (value: any, row: any) => ReactNode;
}
export interface Filter {
  field: string;
  label: string;
  /** Present = a select with these options; absent = free-text search. */
  options?: string[];
}
export interface RowAction {
  label: string;
  danger?: boolean;
  show?: (row: any) => boolean;
  /** Confirmation text (destructive and financial actions always confirm). */
  confirm: string;
  /** Ask for a value first (reason, reference, ...). */
  prompt?: { label: string; required?: boolean; type?: 'text' | 'number' };
  run: (row: any, input?: string) => Promise<unknown>;
}
export interface ToolbarAction {
  label: string;
  confirm: string;
  run: () => Promise<unknown>;
}
export interface ResourceDef {
  name: string;
  label: string;
  columns: Column[];
  filters?: Filter[];
  actions?: RowAction[];
  toolbar?: ToolbarAction[];
  /** Show the ledger of the row's business (read-only). */
  ledger?: boolean;
}

export const get = (row: any, path: string) => path.split('.').reduce((v, k) => (v == null ? v : v[k]), row);

const status = (v: string) => <Tag>{v ?? '-'}</Tag>;
const eur = (v: unknown) => formatEur(v);
const date = (v: unknown) => formatDateTime(v);
const patch = (path: string, body: unknown) => api(`/admin/${path}`, { method: 'PATCH', body });

const USER_STATUS = ['ACTIVE', 'PENDING_VERIFICATION', 'SUSPENDED', 'DELETED'];
const BUSINESS_STATUS = ['DRAFT', 'PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED', 'DISABLED'];
const ORDER_STATUS = ['PENDING', 'PAID', 'CONFIRMED', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'REFUNDED'];
const PAYOUT_STATUS = ['PENDING', 'APPROVED', 'REJECTED', 'PAID', 'FAILED'];
const REVIEW_STATUS = ['PENDING', 'PUBLISHED', 'HIDDEN', 'REJECTED'];

/** Order = the build order of DEPLOYEMENT_PROMPT.md A4 step 4. */
export const RESOURCES: ResourceDef[] = [
  {
    name: 'users',
    label: 'Users',
    columns: [
      { title: 'Name', path: 'displayName' },
      { title: 'E-mail', path: 'email' },
      { title: 'Role', path: 'role', render: status },
      { title: 'Status', path: 'status', render: status },
      { title: 'Orders', path: 'orderCount' },
      { title: 'Created', path: 'createdAt', render: date },
    ],
    filters: [
      { field: 'search', label: 'Search name or e-mail' },
      { field: 'role', label: 'Role', options: ['CONSUMER', 'BUSINESS_OWNER', 'SUPER_ADMIN'] },
      { field: 'status', label: 'Status', options: USER_STATUS },
    ],
    actions: [
      { label: 'Suspend', danger: true, show: (r) => r.status === 'ACTIVE' && r.role !== 'SUPER_ADMIN', confirm: 'Suspend this account? The user is signed out and cannot sign in.', run: (r) => patch(`users/${r.id}/status`, { status: 'SUSPENDED' }) },
      { label: 'Reactivate', show: (r) => r.status === 'SUSPENDED', confirm: 'Reactivate this account?', run: (r) => patch(`users/${r.id}/status`, { status: 'ACTIVE' }) },
    ],
  },
  {
    name: 'businesses',
    label: 'Shops',
    columns: [
      { title: 'Shop', path: 'name' },
      { title: 'Owner', path: 'ownerProfile.displayName' },
      { title: 'City', path: 'city' },
      { title: 'Plan', path: 'subscription.plan.name' },
      { title: 'Subscription', path: 'subscription.status', render: status },
      { title: 'Status', path: 'status', render: status },
      { title: 'Created', path: 'createdAt', render: date },
    ],
    filters: [
      { field: 'search', label: 'Search shop' },
      { field: 'status', label: 'Status', options: BUSINESS_STATUS },
      { field: 'plan', label: 'Plan', options: ['WEBSHOP', 'SHOPROUTES', 'WORKSHOP'] },
    ],
    ledger: true,
    actions: [
      { label: 'Approve', show: (r) => r.status === 'PENDING_APPROVAL', confirm: 'Approve this shop? It becomes visible to customers.', run: (r) => patch(`businesses/${r.id}/status`, { status: 'ACTIVE' }) },
      { label: 'Suspend', danger: true, show: (r) => r.status === 'ACTIVE', confirm: 'Suspend this shop? It disappears from the marketplace.', run: (r) => patch(`businesses/${r.id}/status`, { status: 'SUSPENDED' }) },
      { label: 'Reactivate', show: (r) => r.status === 'SUSPENDED', confirm: 'Reactivate this shop?', run: (r) => patch(`businesses/${r.id}/status`, { status: 'ACTIVE' }) },
    ],
  },
  {
    name: 'orders',
    label: 'Orders',
    columns: [
      { title: 'Order', path: 'orderNumber' },
      { title: 'Shop', path: 'business.name' },
      { title: 'Customer', path: 'consumerProfile.displayName' },
      { title: 'Total', path: 'totalAmount', render: eur },
      { title: 'Status', path: 'status', render: status },
      { title: 'Created', path: 'createdAt', render: date },
    ],
    filters: [
      { field: 'search', label: 'Search order number' },
      { field: 'status', label: 'Status', options: ORDER_STATUS },
    ],
  },
  {
    name: 'payments',
    label: 'Payments',
    columns: [
      { title: 'Shop', path: 'business.name' },
      { title: 'Purpose', path: 'purpose' },
      { title: 'Method', path: 'method' },
      { title: 'Amount', path: 'amount', render: eur },
      { title: 'Status', path: 'status', render: status },
      { title: 'Created', path: 'createdAt', render: date },
    ],
    filters: [{ field: 'status', label: 'Status', options: ['PENDING', 'PAID', 'FAILED', 'EXPIRED', 'REFUNDED'] }],
  },
  {
    name: 'payouts',
    label: 'Payouts',
    columns: [
      { title: 'Shop', path: 'business.name' },
      { title: 'Period', path: 'periodKey' },
      { title: 'Account holder', path: 'accountHolder' },
      { title: 'Amount', path: 'amount', render: eur },
      { title: 'Status', path: 'status', render: status },
      { title: 'Stripe', path: 'stripeReady', render: (v) => (v ? 'Ready' : '-') },
      { title: 'Reference', path: 'providerReference' },
      { title: 'Created', path: 'createdAt', render: date },
    ],
    filters: [{ field: 'status', label: 'Status', options: PAYOUT_STATUS }],
    ledger: true,
    toolbar: [{ label: 'Run weekly payouts now', confirm: 'Create the pending payouts for last week now? Running it twice creates nothing new.', run: () => api('/admin/payouts/run', { method: 'POST' }) }],
    actions: [
      { label: 'Approve', show: (r) => r.status === 'PENDING', confirm: 'Approve this payout for the bank transfer?', run: (r) => patch(`payouts/${r.id}/approve`, {}) },
      { label: 'Pay via Stripe', show: (r) => r.status === 'APPROVED' && r.stripeReady, confirm: 'Send this amount to the Stripe account of the shop now? This moves real money and cannot be undone here.', run: (r) => patch(`payouts/${r.id}/pay-stripe`, {}) },
      { label: 'Mark paid', show: (r) => r.status === 'APPROVED', confirm: 'Mark as paid? Only after the bank transfer was made.', prompt: { label: 'Bank reference', required: true }, run: (r, v) => patch(`payouts/${r.id}/paid`, { providerReference: v }) },
      { label: 'Reject', danger: true, show: (r) => r.status === 'PENDING' || r.status === 'APPROVED', confirm: 'Reject this payout? The shop is told.', prompt: { label: 'Reason', required: true }, run: (r, v) => patch(`payouts/${r.id}/reject`, { status: 'REJECTED', reason: v }) },
    ],
  },
  {
    name: 'plans',
    label: 'Plans & commission',
    columns: [
      { title: 'Plan', path: 'name' },
      { title: 'Slug', path: 'slug' },
      { title: 'Monthly price', path: 'monthlyPrice', render: eur },
      { title: 'Commission', path: 'commissionBps', render: (v) => (v == null ? 'platform default' : `${(Number(v) / 100).toFixed(2)} %`) },
    ],
    actions: [
      {
        label: 'Set commission',
        confirm: 'Change the commission for this plan? It applies to new sales only.',
        prompt: { label: 'Commission in % (0 to 50, empty = platform default)', type: 'number' },
        run: (r, v) => {
          const bps = v === undefined || v.trim() === '' ? null : Math.round(Number(v) * 100);
          if (bps !== null && (!Number.isFinite(bps) || bps < 0 || bps > 5000)) throw new Error('Enter a percentage between 0 and 50');
          return patch(`plans/${r.id}/commission`, { commissionBps: bps });
        },
      },
    ],
  },
  {
    name: 'subscriptions',
    label: 'Subscriptions',
    columns: [
      { title: 'Shop', path: 'business.name' },
      { title: 'Plan', path: 'plan.name' },
      { title: 'Price / month', path: 'plan.monthlyPrice', render: eur },
      { title: 'Status', path: 'status', render: status },
    ],
    filters: [{ field: 'status', label: 'Status', options: ['PENDING', 'ACTIVE', 'EXPIRED', 'CANCELLED'] }],
  },
  {
    name: 'products',
    label: 'Products',
    columns: [
      { title: 'Product', path: 'name' },
      { title: 'Shop', path: 'business.name' },
      { title: 'Price', path: 'price', render: eur },
      { title: 'Stock', path: 'stock' },
      { title: 'Active', path: 'active', render: (v) => (v ? 'yes' : 'no') },
    ],
    filters: [{ field: 'search', label: 'Search product' }, { field: 'active', label: 'Active', options: ['true', 'false'] }],
    actions: [
      { label: 'Hide', danger: true, show: (r) => r.active, confirm: 'Hide this product from customers?', run: (r) => patch(`products/${r.id}/moderation`, { active: false }) },
      { label: 'Show', show: (r) => !r.active, confirm: 'Show this product again?', run: (r) => patch(`products/${r.id}/moderation`, { active: true }) },
    ],
  },
  {
    name: 'reviews',
    label: 'Reviews',
    columns: [
      { title: 'Shop', path: 'business.name' },
      { title: 'Customer', path: 'consumerProfile.displayName' },
      { title: 'Rating', path: 'rating' },
      { title: 'Comment', path: 'comment' },
      { title: 'Status', path: 'status', render: status },
      { title: 'Created', path: 'createdAt', render: date },
    ],
    filters: [{ field: 'status', label: 'Status', options: REVIEW_STATUS }],
    actions: [
      { label: 'Publish', show: (r) => r.status !== 'PUBLISHED', confirm: 'Publish this review?', run: (r) => patch(`reviews/${r.id}/moderation`, { status: 'PUBLISHED' }) },
      { label: 'Hide', danger: true, show: (r) => r.status === 'PUBLISHED', confirm: 'Hide this review?', run: (r) => patch(`reviews/${r.id}/moderation`, { status: 'HIDDEN' }) },
      { label: 'Reject', danger: true, show: (r) => r.status === 'PENDING', confirm: 'Reject this review?', run: (r) => patch(`reviews/${r.id}/moderation`, { status: 'REJECTED' }) },
    ],
  },
  {
    name: 'shop-routes',
    label: 'Shop routes',
    columns: [
      { title: 'Route', path: 'title' },
      { title: 'Owner shop', path: 'business.name' },
      { title: 'Status', path: 'status', render: status },
      { title: 'Featured', path: 'featured', render: (v) => (v ? 'yes' : 'no') },
    ],
    filters: [{ field: 'search', label: 'Search route' }],
    actions: [
      { label: 'Archive', danger: true, show: (r) => r.status === 'PUBLISHED', confirm: 'Archive this route?', run: (r) => patch(`shop-routes/${r.id}/moderation`, { status: 'ARCHIVED' }) },
      { label: 'Publish', show: (r) => r.status !== 'PUBLISHED', confirm: 'Publish this route?', run: (r) => patch(`shop-routes/${r.id}/moderation`, { status: 'PUBLISHED' }) },
    ],
  },
  {
    name: 'workshops',
    label: 'Workshops',
    columns: [
      { title: 'Workshop', path: 'title' },
      { title: 'Shop', path: 'business.name' },
      { title: 'Status', path: 'status', render: status },
    ],
    filters: [{ field: 'search', label: 'Search workshop' }],
  },
  {
    name: 'returns',
    label: 'Returns',
    columns: [
      { title: 'Order', path: 'order.orderNumber' },
      { title: 'Reason', path: 'reason' },
      { title: 'Status', path: 'status', render: status },
      { title: 'Created', path: 'createdAt', render: date },
    ],
    filters: [{ field: 'status', label: 'Status', options: ['REQUESTED', 'APPROVED', 'REJECTED', 'RECEIVED', 'REFUNDED'] }],
  },
  {
    name: 'chat-reports',
    label: 'Reported chats',
    columns: [
      { title: 'Reason', path: 'reason' },
      { title: 'Message', path: 'messageSnapshot' },
      { title: 'Shop', path: 'businessName' },
      { title: 'Customer', path: 'consumerName' },
      { title: 'Status', path: 'status', render: status },
      { title: 'Created', path: 'createdAt', render: date },
    ],
    filters: [{ field: 'status', label: 'Status', options: ['OPEN', 'RESOLVED', 'DISMISSED'] }],
    actions: [
      { label: 'Resolve', show: (r) => r.status === 'OPEN', confirm: 'Mark this report as resolved?', prompt: { label: 'Note (optional)' }, run: (r, v) => api(`/admin/chat-reports/${r.id}/resolve`, { method: 'POST', body: { status: 'RESOLVED', note: v?.trim() || undefined } }) },
      { label: 'Dismiss', danger: true, show: (r) => r.status === 'OPEN', confirm: 'Dismiss this report?', prompt: { label: 'Note (optional)' }, run: (r, v) => api(`/admin/chat-reports/${r.id}/resolve`, { method: 'POST', body: { status: 'DISMISSED', note: v?.trim() || undefined } }) },
    ],
  },
];

export const reportMoney = formatCents;
