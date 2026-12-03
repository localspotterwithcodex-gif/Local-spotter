import { Authenticated, Refine } from '@refinedev/core';
import { ErrorComponent, ThemedLayout, ThemedTitle, useNotificationProvider } from '@refinedev/antd';
import routerProvider, { CatchAllNavigate, DocumentTitleHandler, NavigateToResource, UnsavedChangesNotifier } from '@refinedev/react-router';
import { App as AntApp, ConfigProvider } from 'antd';
import { BrowserRouter, Outlet, Route, Routes } from 'react-router';
import { accessControlProvider } from './accessControlProvider';
import { authProvider } from './authProvider';
import { dataProvider } from './dataProvider';
import { Dashboard } from './pages/Dashboard';
import { Login } from './pages/Login';
import { MfaSetup } from './pages/MfaSetup';
import { Reports } from './pages/Reports';
import { ResourceList } from './pages/ResourceList';
import { RESOURCES } from './resources';

// LocalSpotter primary colour; everything else is Ant Design's default look.
const PRIMARY = '#2E7D5B';

export default function App() {
  return (
    <BrowserRouter>
      <ConfigProvider theme={{ token: { colorPrimary: PRIMARY } }}>
        <AntApp>
          <Refine
            dataProvider={dataProvider}
            authProvider={authProvider}
            accessControlProvider={accessControlProvider}
            routerProvider={routerProvider}
            notificationProvider={useNotificationProvider}
            resources={[
              { name: 'dashboard', list: '/', meta: { label: 'Dashboard' } },
              ...RESOURCES.map((r) => ({ name: r.name, list: `/${r.name}`, meta: { label: r.label } })),
              { name: 'reports', list: '/reports', meta: { label: 'Reports' } },
            ]}
            options={{ syncWithLocation: true, warnWhenUnsavedChanges: false, disableTelemetry: true }}
          >
            <Routes>
              <Route
                element={
                  <Authenticated key="private" fallback={<CatchAllNavigate to="/login" />}>
                    <ThemedLayout Title={(p) => <ThemedTitle {...p} text="LocalSpotter Admin" />}>
                      <Outlet />
                    </ThemedLayout>
                  </Authenticated>
                }
              >
                <Route index element={<Dashboard />} />
                {RESOURCES.map((r) => <Route key={r.name} path={`/${r.name}`} element={<ResourceList def={r} />} />)}
                <Route path="/reports" element={<Reports />} />
                <Route path="/mfa-setup" element={<MfaSetup />} />
                <Route path="*" element={<ErrorComponent />} />
              </Route>
              <Route element={<Authenticated key="public" fallback={<Outlet />}><NavigateToResource resource="dashboard" /></Authenticated>}>
                <Route path="/login" element={<Login />} />
              </Route>
            </Routes>
            <UnsavedChangesNotifier />
            <DocumentTitleHandler handler={() => 'LocalSpotter Admin'} />
          </Refine>
        </AntApp>
      </ConfigProvider>
    </BrowserRouter>
  );
}
