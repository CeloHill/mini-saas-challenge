import { useQuery } from '@tanstack/react-query';
import { chatApi } from '@/lib/api/endpoints';

export const chatStatusKey = ['chat', 'status'] as const;

export function useChatStatus() {
  return useQuery({ queryKey: chatStatusKey, queryFn: chatApi.status, staleTime: 60_000 });
}
