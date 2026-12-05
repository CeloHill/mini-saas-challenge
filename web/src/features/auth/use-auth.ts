import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { authApi, type RegisterInput } from '@/lib/api/endpoints';
import type { SessionView } from '@/lib/api/types';
import { useSession } from '@/stores/session';
import { announceSession, meQueryKey } from './session-sync';

function useStartSession() {
  const start = useSession((s) => s.start);
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return (session: SessionView) => {
    start(session);
    queryClient.setQueryData(meQueryKey, session);
    announceSession({ type: 'signed-in' });
    navigate('/dashboard', { replace: true });
  };
}

export function useLogin() {
  const onSuccess = useStartSession();
  return useMutation({ mutationFn: authApi.login, onSuccess });
}

export function useRegister() {
  const onSuccess = useStartSession();
  return useMutation({ mutationFn: (input: RegisterInput) => authApi.register(input), onSuccess });
}

export function useLogout() {
  const end = useSession((s) => s.end);
  return async () => {
    // Only the API can clear an HttpOnly cookie; if the call fails, the session is still valid.
    try {
      await authApi.logout();
    } catch {
      toast.error('Não foi possível sair agora. Confira a conexão e tente de novo.');
      return;
    }
    end('logout');
    announceSession({ type: 'signed-out' });
  };
}
