import { useQuery } from '@tanstack/react-query';
import { MessageSquare, Plus } from 'lucide-react';
import { Link } from 'react-router';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { chatApi } from '@/lib/api/endpoints';
import { formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';

export const conversationsKey = ['chat', 'conversations'] as const;

export function useConversations() {
  return useQuery({ queryKey: conversationsKey, queryFn: chatApi.conversations, select: (data) => data.items });
}

interface ConversationListProps {
  activeId: string | null;
  onNavigate?(): void;
  onNewConversation?(): void;
}

export function ConversationList({ activeId, onNavigate, onNewConversation }: ConversationListProps) {
  const conversations = useConversations();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b px-4">
        <h2 className="text-sm font-semibold">Conversas</h2>
        {onNewConversation ? (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => {
              onNewConversation();
              onNavigate?.();
            }}
            aria-label="Nova conversa"
            title="Nova conversa"
          >
            <Plus />
          </Button>
        ) : null}
      </div>
      <nav aria-label="Conversas anteriores" className="min-h-0 flex-1 overflow-y-auto p-2 scrollbar-gutter-stable">
        {conversations.isLoading ? (
          <div className="grid gap-2 p-2">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : conversations.data && conversations.data.length > 0 ? (
          <ul className="grid gap-0.5">
            {conversations.data.map((conversation) => (
              <li key={conversation.id}>
                <Link
                  to={`/chat/${conversation.id}`}
                  onClick={onNavigate}
                  aria-current={conversation.id === activeId ? 'page' : undefined}
                  className={cn(
                    'grid gap-0.5 rounded-md px-3 py-2 text-sm transition-colors hover:bg-muted',
                    conversation.id === activeId && 'bg-accent text-accent-foreground hover:bg-accent',
                  )}
                >
                  <span className="truncate font-medium">{conversation.title}</span>
                  <span className="text-xs text-muted-foreground">{formatRelative(conversation.updatedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="grid justify-items-center gap-2 px-4 py-10 text-center text-sm text-muted-foreground">
            <MessageSquare className="size-5" aria-hidden />
            Suas conversas aparecem aqui.
          </div>
        )}
      </nav>
    </div>
  );
}
