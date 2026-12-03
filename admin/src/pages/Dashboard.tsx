import { useEffect, useState } from 'react';
import { Alert, Card, Col, Row, Spin, Statistic } from 'antd';
import { api } from '../api';
import { formatEur } from '../money';

interface DashboardData {
  users: { total: number; consumers: number; businessOwners: number };
  businesses: { total: number; active: number; pending: number; suspended: number };
  subscriptions: { active: number };
  orders: { total: number };
  products: { total: number };
  reviews: { total: number; pending: number };
  revenue: number;
  pendingPayouts: number;
  reportedContent: number;
  failedWebhooks: number;
}

export function Dashboard() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api<{ data: DashboardData }>('/admin/dashboard').then((r) => setData(r.data)).catch((e) => setError(e.message));
  }, []);
  if (error) return <Alert type="error" message={error} showIcon />;
  if (!data) return <Spin />;
  const tile = (title: string, value: number | string, hint?: string) => (
    <Col xs={12} md={8} lg={6} key={title}>
      <Card><Statistic title={title} value={value} />{hint && <small>{hint}</small>}</Card>
    </Col>
  );
  return (
    <Row gutter={[16, 16]}>
      {tile('Users', data.users.total, `${data.users.consumers} customers, ${data.users.businessOwners} owners`)}
      {tile('Shops', data.businesses.total, `${data.businesses.active} active, ${data.businesses.pending} waiting for approval`)}
      {tile('Active subscriptions', data.subscriptions.active)}
      {tile('Orders', data.orders.total)}
      {tile('Products', data.products.total)}
      {tile('Reviews waiting', data.reviews.pending, `of ${data.reviews.total}`)}
      {tile('Revenue', formatEur(data.revenue))}
      {tile('Payouts to approve', data.pendingPayouts)}
      {tile('Reported content', data.reportedContent)}
      {tile('Failed webhooks', data.failedWebhooks)}
    </Row>
  );
}
