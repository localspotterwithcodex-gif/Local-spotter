import { useState } from 'react';
import { Alert, Button, Card, Form, Input, Space, Typography } from 'antd';
import { api } from '../api';

/** First sign-in of a new admin: enrol an authenticator app, then keep the one-time recovery codes. */
export function MfaSetup() {
  const [setup, setSetup] = useState<{ secret: string; otpauthUrl: string } | null>(null);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [error, setError] = useState('');
  const run = async (fn: () => Promise<void>) => { setError(''); try { await fn(); } catch (e) { setError((e as Error).message); } };

  return (
    <Card title="Set up two-step sign-in" style={{ maxWidth: 560 }}>
      {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />}
      {codes ? (
        <Space direction="vertical">
          <Typography.Paragraph>Store these recovery codes somewhere safe. Each works once, and they are not shown again.</Typography.Paragraph>
          <pre>{codes.join('\n')}</pre>
          <Button type="primary" onClick={() => window.location.assign('/')}>Continue</Button>
        </Space>
      ) : setup ? (
        <Form layout="vertical" onFinish={(v: { code: string }) => run(async () => setCodes((await api<{ recoveryCodes: string[] }>('/auth/mfa/enable', { method: 'POST', body: { code: v.code.trim() } })).recoveryCodes))}>
          <Typography.Paragraph>Add this secret to an authenticator app, then enter the 6-digit code.</Typography.Paragraph>
          <Typography.Text code copyable>{setup.secret}</Typography.Text>
          <Form.Item label="Code" name="code" rules={[{ required: true }]} style={{ marginTop: 16 }}><Input inputMode="numeric" autoComplete="one-time-code" /></Form.Item>
          <Button type="primary" htmlType="submit">Turn on</Button>
        </Form>
      ) : (
        <Button type="primary" onClick={() => run(async () => setSetup(await api('/auth/mfa/setup', { method: 'POST' })))}>Start</Button>
      )}
    </Card>
  );
}
