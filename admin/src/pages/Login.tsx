import { useState } from 'react';
import { useLogin } from '@refinedev/core';
import { Alert, Button, Card, Form, Input, Typography } from 'antd';
import { MFA_REQUIRED, getPendingMfaToken } from '../authProvider';

/** Step 1: username + password. Step 2: the authenticator (or recovery) code. Only super admins stay signed in. */
export function Login() {
  const { mutateAsync: login, isPending } = useLogin<{ identifier?: string; password?: string; code?: string }>();
  const [step, setStep] = useState<'password' | 'code'>(getPendingMfaToken() ? 'code' : 'password');
  const [error, setError] = useState('');

  const submit = async (values: { identifier?: string; password?: string; code?: string }) => {
    setError('');
    const res = await login(values);
    if (res?.success) return;
    if (res?.error?.name === MFA_REQUIRED) { setStep('code'); return; }
    setStep('password');
    setError(res?.error?.message ?? 'Sign-in failed.');
  };

  return (
    <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 16 }}>
      <Card style={{ width: 380, maxWidth: '100%' }}>
        <Typography.Title level={3} style={{ marginTop: 0 }}>LocalSpotter Admin</Typography.Title>
        {error && <Alert type="error" message={error} showIcon style={{ marginBottom: 16 }} />}
        {step === 'password' ? (
          <Form layout="vertical" onFinish={submit}>
            <Form.Item label="Username" name="identifier" rules={[{ required: true }]}><Input autoComplete="username" autoFocus /></Form.Item>
            <Form.Item label="Password" name="password" rules={[{ required: true }]}><Input.Password autoComplete="current-password" /></Form.Item>
            <Button type="primary" htmlType="submit" block loading={isPending}>Continue</Button>
          </Form>
        ) : (
          <Form layout="vertical" onFinish={submit}>
            <Typography.Paragraph>Enter the code from your authenticator app (or a recovery code).</Typography.Paragraph>
            <Form.Item label="Code" name="code" rules={[{ required: true }]}><Input autoComplete="one-time-code" inputMode="numeric" autoFocus /></Form.Item>
            <Button type="primary" htmlType="submit" block loading={isPending}>Sign in</Button>
            <Button type="link" block onClick={() => setStep('password')}>Back</Button>
          </Form>
        )}
      </Card>
    </div>
  );
}
