import { useChatStatus } from '@/features/chat/use-chat-status';
import { cn } from '@/lib/utils';

type AssistantState = 'ready' | 'missing-key' | 'offline';

const ASSISTANT_STATES: Record<AssistantState, { label: string; dot: string }> = {
  ready: { label: 'Assistente disponível', dot: 'bg-primary' },
  'missing-key': { label: 'Assistente sem chave da Anthropic', dot: 'border border-muted-foreground' },
  offline: { label: 'Sem conexão com a API', dot: 'bg-destructive' },
};

function AssistantStatus() {
  const status = useChatStatus();
  if (status.isPending) return null;
  const state: AssistantState = status.isError ? 'offline' : status.data.configured ? 'ready' : 'missing-key';
  const { label, dot } = ASSISTANT_STATES[state];
  return (
    <p className="flex min-w-0 items-center gap-2">
      <span aria-hidden className={cn('size-2 shrink-0 rounded-full', dot)} />
      <span className="truncate">{label}</span>
    </p>
  );
}

export function AppFooter() {
  return (
    <footer className="flex h-(--shell-footer-height) shrink-0 items-center justify-between gap-4 border-t px-4 text-xs text-muted-foreground sm:px-6">
      <p className="shrink-0">© {new Date().getFullYear()} Balcão</p>
      <AssistantStatus />
    </footer>
  );
}
