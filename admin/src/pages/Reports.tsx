import { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Input, Row, Space, Statistic, Table } from 'antd';
import { api, qs } from '../api';
import { currentAmsterdamMonth, formatCents } from '../money';

interface Totals { grossSalesCents: number; refundsCents: number; commissionCents: number; netOwedCents: number }
interface Monthly extends Totals { month: string; orders: number; workshopBookings: number; subscriptionPayments: number; subscriptionRevenueCents: number; serviceFeeRevenueCents: number; netPlatformRevenueCents: number; payoutsCreated: { count: number; cents: number }; payoutsPaid: { count: number; cents: number } }
interface ShopRow extends Totals { businessId: string; name: string; plan: string | null; commissionRateBps: number; orders: number; payoutStatus: string | null; payoutCents: number }

/** Monthly platform totals and per-shop figures (integer cents, EUR, Amsterdam month boundaries). CSV has no IBAN or card data. */
export function Reports() {
  const [month, setMonth] = useState(currentAmsterdamMonth());
  const [page, setPage] = useState(1);
  const [monthly, setMonthly] = useState<Monthly | null>(null);
  const [shops, setShops] = useState<{ items: ShopRow[]; total: number; pageSize: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!/^\d{4}-\d{2}$/.test(month)) return;
    let live = true;
    setError('');
    Promise.all([api<Monthly>(`/admin/reports/monthly${qs({ month })}`), api<any>(`/admin/reports/businesses${qs({ month, page })}`)])
      .then(([m, s]) => { if (live) { setMonthly(m); setShops(s); } })
      .catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [month, page]);

  const csv = (path: 'monthly' | 'businesses') => `/api/v1/admin/reports/${path}${qs({ month, format: 'csv' })}`;
  const tile = (title: string, cents: number | undefined) => (
    <Col xs={12} md={8} lg={6} key={title}><Card><Statistic title={title} value={formatCents(cents)} /></Card></Col>
  );

  return (
    <Space direction="vertical" size="large" style={{ width: '100%' }}>
      <Card>
        <Space wrap>
          <Input type="month" value={month} onChange={(e) => { setMonth(e.target.value); setPage(1); }} aria-label="Month" />
          <Button href={csv('monthly')}>Download platform CSV</Button>
          <Button href={csv('businesses')}>Download shops CSV</Button>
        </Space>
      </Card>
      {error && <Alert type="error" message={error} showIcon />}
      {monthly && (
        <Row gutter={[16, 16]}>
          {tile('Gross sales', monthly.grossSalesCents)}
          {tile('Refunds', monthly.refundsCents)}
          {tile('Commission', monthly.commissionCents)}
          {tile('Net owed to shops', monthly.netOwedCents)}
          {tile('Subscription revenue', monthly.subscriptionRevenueCents)}
          {tile('Service fees', monthly.serviceFeeRevenueCents)}
          {tile('Net platform revenue', monthly.netPlatformRevenueCents)}
          {tile('Payouts created', monthly.payoutsCreated.cents)}
          {tile('Payouts paid', monthly.payoutsPaid.cents)}
        </Row>
      )}
      <Card title="Per shop">
        <Table
          rowKey="businessId"
          dataSource={shops?.items ?? []}
          loading={!shops && !error}
          scroll={{ x: true }}
          pagination={{ current: page, pageSize: shops?.pageSize ?? 50, total: shops?.total ?? 0, onChange: setPage, showSizeChanger: false }}
          columns={[
            { title: 'Shop', dataIndex: 'name' },
            { title: 'Plan', dataIndex: 'plan' },
            { title: 'Orders', dataIndex: 'orders' },
            { title: 'Gross sales', dataIndex: 'grossSalesCents', render: formatCents },
            { title: 'Refunds', dataIndex: 'refundsCents', render: formatCents },
            { title: 'Commission', dataIndex: 'commissionCents', render: formatCents },
            { title: 'Net owed', dataIndex: 'netOwedCents', render: formatCents },
            { title: 'Payout', dataIndex: 'payoutStatus', render: (v: string | null) => v ?? '-' },
          ]}
        />
      </Card>
    </Space>
  );
}
