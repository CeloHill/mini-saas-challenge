import { Loader2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { createBrowserRouter, Navigate, useLocation } from 'react-router';
import { LoginPage } from '@/features/auth/login-page';
import { RegisterPage } from '@/features/auth/register-page';
import { AppShell } from '@/features/shell/app-shell';
import { useSession } from '@/stores/session';
import { NotFoundPage } from './not-found-page';

function SessionCheck() {
  return (
    <div className="grid min-h-dvh place-items-center">
      <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Verificando sessão" />
    </div>
  );
}

function RequireAuth({ children }: { children: ReactNode }) {
  const status = useSession((s) => s.status);
  const location = useLocation();
  if (status === 'checking') return <SessionCheck />;
  if (status === 'signed-out') return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  return children;
}

function PublicOnly({ children }: { children: ReactNode }) {
  const status = useSession((s) => s.status);
  if (status === 'checking') return <SessionCheck />;
  if (status === 'signed-in') return <Navigate to="/dashboard" replace />;
  return children;
}

export const router = createBrowserRouter([
  { path: '/', element: <Navigate to="/dashboard" replace /> },
  {
    path: '/login',
    element: (
      <PublicOnly>
        <LoginPage />
      </PublicOnly>
    ),
  },
  {
    path: '/register',
    element: (
      <PublicOnly>
        <RegisterPage />
      </PublicOnly>
    ),
  },
  {
    element: (
      <RequireAuth>
        <AppShell />
      </RequireAuth>
    ),
    children: [
      {
        path: '/dashboard',
        lazy: async () => ({ Component: (await import('@/features/catalog/dashboard-page')).DashboardPage }),
      },
      {
        path: '/chat/:conversationId?',
        lazy: async () => ({ Component: (await import('@/features/chat/chat-page')).ChatPage }),
      },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
