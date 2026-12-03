import { useState } from 'react';
import { useTable } from '@refinedev/antd';
import type { CrudFilters } from '@refinedev/core';
import { App as AntApp, Button, Card, Drawer, Input, Select, Space, Table } from 'antd';
import { api } from '../api';
import { formatCents, formatDateTime } from '../money';
import { get, type ResourceDef, type RowAction } from '../resources';

/** Asks for confirmation (and a value when the action needs one), runs the action, shows the result. */
function useActionRunner(after: () => void) {
  const { message, modal } = AntApp.useApp();
  return (action: RowAction, row: any) => {
    const execute = async (input?: string) => {
      try {
        await action.run(row, input);
        message.success(`${action.label}: done`);
        after();
      } catch (err) {
        message.error((err as Error).message || 'The action failed');
        throw err;
      }
    };
    if (!action.prompt) {
      modal.confirm({ title: action.label, content: action.confirm, okText: action.label, okButtonProps: { danger: action.danger }, onOk: () => execute() });
      return;
    }
    let value = '';
    modal.confirm({
      title: action.label,
      content: (
        <Space direction="vertical" style={{ width: '100%' }}>
          <span>{action.confirm}</span>
          <Input autoFocus type={action.prompt.type ?? 'text'} placeholder={action.prompt.label} onChange={(e) => (value = e.target.value)} />
        </Space>
      ),
      okText: action.label,
      okButtonProps: { danger: action.danger },
      onOk: async () => {
        if (action.prompt!.required && !value.trim()) {
          message.warning(`${action.prompt!.label} is required`);
          throw new Error('missing input');
        }
        await execute(value);
      },
    });
  };
}

function Ledger({ businessId, onClose }: { businessId: string | null; onClose: () => void }) {
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  if (businessId && loadedFor !== businessId) {
    setLoadedFor(businessId);
    setRows(null);
    setError('');
    api<{ data: { ledgerEntries: any[] } }>(`/admin/businesses/${businessId}/ledger`)
      .then((r) => setRows(r.data.ledgerEntries))
      .catch((e) => setError(e.message));
  }
  const money = (k: string) => (v: unknown) => (/cents/i.test(k) ? formatCents(v) : String(v ?? '-'));
  const keys = rows?.[0] ? Object.keys(rows[0]).filter((k) => !/(^id$|Id$)/.test(k)).slice(0, 8) : [];
  return (
    <Drawer title="Ledger (read-only)" open={!!businessId} onClose={onClose} width={720}>
      {error && <p role="alert">{error}</p>}
      <Table
        size="small"
        rowKey={(r) => r.id ?? JSON.stringify(r)}
        loading={!rows && !error}
        dataSource={rows ?? []}
        columns={keys.map((k) => ({ title: k, dataIndex: k, render: /At$/.test(k) ? formatDateTime : money(k) }))}
        pagination={{ pageSize: 20 }}
      />
    </Drawer>
  );
}

export function ResourceList({ def }: { def: ResourceDef }) {
  const { tableProps, setFilters, tableQuery } = useTable({ resource: def.name, syncWithLocation: false, pagination: { pageSize: 20 } });
  const run = useActionRunner(() => tableQuery.refetch());
  const { message, modal } = AntApp.useApp();
  const [ledgerFor, setLedgerFor] = useState<string | null>(null);
  const [filterValues, setFilterValues] = useState<Record<string, string>>({});

  const apply = (field: string, value: string | undefined) => {
    const next = { ...filterValues, [field]: value ?? '' };
    setFilterValues(next);
    const filters: CrudFilters = Object.entries(next).filter(([, v]) => v).map(([f, v]) => ({ field: f, operator: 'eq', value: v }));
    setFilters(filters, 'replace');
  };

  const columns: any[] = def.columns.map((c) => ({ title: c.title, key: c.path, render: (_: unknown, row: any) => (c.render ? c.render(get(row, c.path), row) : (get(row, c.path) ?? '-')) }));
  if (def.actions || def.ledger) {
    columns.push({
      title: 'Actions',
      key: 'actions',
      render: (_: unknown, row: any) => (
        <Space wrap>
          {def.actions?.filter((a) => !a.show || a.show(row)).map((a) => (
            <Button key={a.label} size="small" danger={a.danger} onClick={() => run(a, row)}>{a.label}</Button>
          ))}
          {def.ledger && <Button size="small" onClick={() => setLedgerFor(row.businessId ?? row.business?.id ?? row.id)}>Ledger</Button>}
        </Space>
      ),
    });
  }

  return (
    <Card title={def.label} extra={def.toolbar && (
      <Space>
        {def.toolbar.map((t) => (
          <Button key={t.label} onClick={() => modal.confirm({ title: t.label, content: t.confirm, onOk: async () => { try { const r = await t.run(); message.success(`${t.label}: ${JSON.stringify(r)}`); tableQuery.refetch(); } catch (e) { message.error((e as Error).message); throw e; } } })}>{t.label}</Button>
        ))}
      </Space>
    )}>
      {def.filters && (
        <Space wrap style={{ marginBottom: 16 }}>
          {def.filters.map((f) =>
            f.options ? (
              <Select key={f.field} allowClear placeholder={f.label} style={{ minWidth: 180 }} options={f.options.map((o) => ({ value: o, label: o }))} onChange={(v) => apply(f.field, v)} />
            ) : (
              <Input.Search key={f.field} allowClear placeholder={f.label} style={{ width: 260 }} onSearch={(v) => apply(f.field, v.trim())} />
            ),
          )}
        </Space>
      )}
      <Table {...tableProps} rowKey="id" columns={columns} scroll={{ x: true }} />
      <Ledger businessId={ledgerFor} onClose={() => setLedgerFor(null)} />
    </Card>
  );
}
