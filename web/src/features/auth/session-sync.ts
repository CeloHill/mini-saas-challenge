import type { QueryClient } from '@tanstack/react-query';
import { authApi } from '@/lib/api/endpoints';
import { useSession } from '@/stores/session';

export const meQueryKey = ['me'] as const;

type SessionMessage = { type: 'signed-in' } | { type: 'signed-out' };

const CHANNEL_NAME = 'balcao-session';
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL_NAME);

export function announceSession(message: SessionMessage): void {
  channel?.postMessage(message);
}

async function restoreSession(queryClient: QueryClient): Promise<void> {
  const { start, end } = useSession.getState();
  try {
    const session = await authApi.me();
    start(session);
    queryClient.setQueryData(meQueryKey, session);
  } catch {
    end(null);
  }
}

// Restores the session, clears cached data when the user changes and follows logins and logouts from other tabs.
export function startSessionSync(queryClient: QueryClient): void {
  useSession.subscribe((state, previous) => {
    if (state.user?.id !== previous.user?.id) queryClient.clear();
  });

  channel?.addEventListener('message', (event: MessageEvent<SessionMessage>) => {
    if (event.data.type === 'signed-in') {
      void restoreSession(queryClient);
      return;
    }
    if (useSession.getState().status === 'signed-in') useSession.getState().end('logout');
  });

  void restoreSession(queryClient);
}
