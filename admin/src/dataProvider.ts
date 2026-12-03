import type { BaseRecord, CrudFilters, DataProvider, GetListParams } from '@refinedev/core';
import { api, qs } from './api';

/**
 * Custom data provider for the existing `/api/v1/admin/*` endpoints (they do not follow one URL convention, so
 * `simple-rest` does not fit). Read-only here: every change goes through an explicit action in `resources.tsx`, which
 * calls the NestJS service layer (ledger, payouts, plan rules) and is audit-logged server-side.
 */
export interface ResourceApi {
  /** Path below /admin. */
  path: string;
  /** `envelope`: `{data:{<key>:[],meta:{total}}}`; `array`: plain array; `plans`: `{plans:[]}`; `report`: `{items,total}`. */
  shape: 'envelope' | 'array' | 'plans' | 'report';
  key?: string;
  /** Detail endpoint exists at `<path>/<id>`. */
  detail?: boolean;
  /** Filter field names the endpoint accepts as query parameters. */
  params?: string[];
  /** Fixed extra query parameters. */
  fixed?: Record<string, string>;
}

export const RESOURCE_API: Record<string, ResourceApi> = {
  users: { path: 'users', shape: 'envelope', key: 'users', detail: true, params: ['search', 'role', 'status'] },
  businesses: { path: 'businesses', shape: 'envelope', key: 'businesses', detail: true, params: ['search', 'status', 'plan'] },
  orders: { path: 'orders', shape: 'envelope', key: 'orders', detail: true, params: ['search', 'status'] },
  payments: { path: 'payments', shape: 'envelope', key: 'payments', detail: true, params: ['status', 'purpose'] },
  payouts: { path: 'payouts', shape: 'envelope', key: 'payouts', detail: true, params: ['status'] },
  subscriptions: { path: 'subscriptions', shape: 'envelope', key: 'subscriptions', detail: true, params: ['status'] },
  plans: { path: 'plans', shape: 'plans' },
  products: { path: 'products', shape: 'envelope', key: 'products', params: ['search', 'active'] },
  reviews: { path: 'reviews', shape: 'envelope', key: 'reviews', params: ['status'] },
  'shop-routes': { path: 'shop-routes', shape: 'envelope', key: 'routes', params: ['search'] },
  workshops: { path: 'workshops', shape: 'envelope', key: 'workshops', params: ['search'] },
  returns: { path: 'returns', shape: 'array', params: ['status'] },
  'chat-reports': { path: 'chat-reports', shape: 'array', params: ['status'] },
  'report-shops': { path: 'reports/businesses', shape: 'report', params: ['month', 'plan', 'status'] },
};

const unwrap = <T,>(body: any): T => (body && typeof body === 'object' && 'data' in body ? body.data : body);

export function filterParams(filters: CrudFilters | undefined, allowed: string[] = []) {
  const out: Record<string, string> = {};
  for (const f of filters ?? []) {
    if ('field' in f && allowed.includes(f.field) && f.value !== undefined && f.value !== null && f.value !== '') out[f.field] = String(f.value);
  }
  return out;
}

export function listUrl(def: ResourceApi, { pagination, filters }: Pick<GetListParams, 'pagination' | 'filters'>) {
  const pageSize = pagination?.pageSize ?? 20;
  const current = pagination?.currentPage ?? 1;
  const page = def.shape === 'report' ? { page: current } : def.shape === 'envelope' ? { limit: pageSize, offset: (current - 1) * pageSize } : {};
  return `/admin/${def.path}${qs({ ...def.fixed, ...filterParams(filters, def.params), ...page })}`;
}

export const dataProvider: DataProvider = {
  async getList<T extends BaseRecord = BaseRecord>(params: GetListParams) {
    const def = RESOURCE_API[params.resource];
    if (!def) throw new Error(`Unknown resource ${params.resource}`);
    const body = await api<any>(listUrl(def, params));
    let rows: any[];
    let total: number;
    if (def.shape === 'envelope') {
      const data = unwrap<any>(body);
      rows = data[def.key!] ?? [];
      total = data.meta?.total ?? rows.length;
    } else if (def.shape === 'plans') {
      rows = body.plans ?? [];
      total = rows.length;
    } else if (def.shape === 'report') {
      rows = (body.items ?? []).map((r: any) => ({ ...r, id: r.businessId }));
      total = body.total ?? rows.length;
    } else {
      rows = Array.isArray(body) ? body : [];
      total = rows.length;
    }
    return { data: rows as unknown as T[], total };
  },

  async getOne({ resource, id }) {
    const def = RESOURCE_API[resource];
    if (!def?.detail) throw new Error(`No detail view for ${resource}`);
    return { data: unwrap<any>(await api(`/admin/${def.path}/${encodeURIComponent(String(id))}`)) };
  },

  async custom({ url, method, payload }) {
    const m = String(method ?? 'get').toUpperCase();
    return { data: (await api<any>(url, { method: m, body: m === 'GET' ? undefined : payload })) as any };
  },

  getApiUrl: () => '/api/v1',

  create: () => Promise.reject(new Error('Not supported: use the explicit actions')),
  update: () => Promise.reject(new Error('Not supported: use the explicit actions')),
  deleteOne: () => Promise.reject(new Error('Not supported: use the explicit actions')),
};
