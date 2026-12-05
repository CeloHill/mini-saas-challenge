import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, ArrowUp, History, KeyRound, Loader2, Plus, RotateCw, Square } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { useNavigate, useParams } from 'react-router';
import { toast } from 'sonner';
import { LogoMark } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Dialog, DialogTrigger, SheetContent } from '@/components/ui/dialog';
import { useCatalogStats } from '@/features/catalog/use-catalog';
import type { CatalogStats } from '@/lib/api/types';
import { formatBRLShort } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useSession } from '@/stores/session';
import { ChatMessage } from './chat-message';
import { ConversationList, conversationsKey, useConversations } from './conversation-list';
import { useChat } from './use-chat';
import { useChatStatus } from './use-chat-status';

const MAX_MESSAGE = 2000;
const MAX_COMPOSER_HEIGHT = 208;

// Suggestions come from the company's real categories.
function buildSuggestions(stats: CatalogStats | undefined): string[] {
  const [first, second] = stats?.categories ?? [];
  const suggestions: string[] = [];
  if (first) suggestions.push(`Quais produtos vocês têm em ${first.category.toLowerCase()}?`);
  suggestions.push('Qual é o produto mais barato do catálogo?');
  if (second) {
    const budget = Math.max(10, Math.ceil(second.avgPrice / 50) * 50);
    suggestions.push(`Tem algo de ${second.category.toLowerCase()} por até ${formatBRLShort(budget)}?`);
  }
  suggestions.push('Me dá um resumo do catálogo por categoria.');
  return suggestions;
}

function NotConfigured() {
  return (
    <div className="mx-auto mt-6 flex w-full max-w-2xl gap-3 rounded-lg border border-tag/60 bg-tag/10 p-4 text-sm">
      <KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="grid gap-1">
        <p className="font-medium">O assistente precisa de uma chave da Anthropic</p>
        <p className="text-muted-foreground">
          Crie uma chave em{' '}
          <a
            href="https://platform.claude.com/settings/keys"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-foreground underline underline-offset-4"
          >
            platform.claude.com
          </a>
          , coloque em <code className="rounded bg-muted px-1">ANTHROPIC_API_KEY</code> no arquivo{' '}
          <code className="rounded bg-muted px-1">.env</code> e reinicie a API (o README mostra como). O catálogo
          funciona sem ela.
        </p>
      </div>
    </div>
  );
}

function LoadFailed({ message, onRetry }: { message: string; onRetry(): void }) {
  return (
    <div className="mx-auto mt-6 flex w-full max-w-2xl flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm">
      <AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden />
      <p className="min-w-0 flex-1">{message}</p>
      <Button variant="outline" size="sm" onClick={onRetry}>
        <RotateCw /> Tentar de novo
      </Button>
    </div>
  );
}

function EmptyState({
  companyName,
  suggestions,
  disabled,
  onPick,
}: {
  companyName: string;
  suggestions: string[];
  disabled: boolean;
  onPick(text: string): void;
}) {
  return (
    <div className="mx-auto grid w-full max-w-2xl content-center gap-8 py-10">
      <div className="grid gap-3">
        <LogoMark className="size-9" />
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Pergunte ao catálogo da {companyName}</h1>
        <p className="max-w-[56ch] text-muted-foreground">
          O assistente busca produtos, preços e categorias direto no banco de dados da empresa antes de responder. Ele
          não enxerga o catálogo de nenhuma outra empresa.
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {suggestions.map((suggestion) => (
          <button
            key={suggestion}
            type="button"
            disabled={disabled}
            onClick={() => onPick(suggestion)}
            className="rounded-lg border bg-card px-4 py-3 text-left text-sm transition-colors hover:border-primary/40 hover:bg-accent/40 disabled:pointer-events-none disabled:opacity-50"
          >
            {suggestion}
          </button>
        ))}
      </div>
    </div>
  );
}

function Composer({
  streaming,
  disabled,
  companyName,
  onSend,
  onStop,
}: {
  streaming: boolean;
  disabled: boolean;
  companyName: string;
  onSend(text: string): void;
  onStop(): void;
}) {
  const [text, setText] = useState('');
  const textarea = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = textarea.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, MAX_COMPOSER_HEIGHT)}px`;
    // A scrollbar only once the field stops growing, never for a sub-pixel rounding.
    el.style.overflowY = el.scrollHeight > MAX_COMPOSER_HEIGHT ? 'auto' : 'hidden';
  }, [text]);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const value = text.trim();
    if (!value || streaming || disabled || value.length > MAX_MESSAGE) return;
    onSend(value);
    setText('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) submit(event);
  };

  const tooLong = text.length > MAX_MESSAGE;
  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-3xl px-4 pb-4 sm:px-6">
      <div
        className={cn(
          'flex items-end gap-2 rounded-xl border bg-card p-2 shadow-sm transition-colors focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/15',
          tooLong && 'border-destructive focus-within:border-destructive',
        )}
      >
        <textarea
          ref={textarea}
          rows={1}
          value={text}
          disabled={disabled}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Pergunte sobre o catálogo"
          aria-label="Mensagem para o assistente"
          className="max-h-52 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-base/6 outline-none placeholder:text-muted-foreground/80 disabled:cursor-not-allowed sm:py-2 sm:text-sm/5"
        />
        {streaming ? (
          <Button variant="secondary" size="icon" onClick={onStop} aria-label="Parar resposta" title="Parar resposta">
            <Square className="fill-current" />
          </Button>
        ) : (
          <Button
            type="submit"
            size="icon"
            disabled={disabled || !text.trim() || tooLong}
            aria-label="Enviar"
            title="Enviar"
          >
            <ArrowUp />
          </Button>
        )}
      </div>
      <p className="mt-2 text-center text-xs text-muted-foreground">
        {tooLong ? (
          `A mensagem passou do limite de ${MAX_MESSAGE} caracteres (${text.length}).`
        ) : (
          <>
            Respostas com base no catálogo da {companyName}.
            <span className="hidden sm:inline"> Enter envia, Shift+Enter quebra a linha.</span>
          </>
        )}
      </p>
    </form>
  );
}

export function ChatPage() {
  const { conversationId: routeId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const companyName = useSession((s) => s.company?.name) ?? 'sua empresa';
  const [historyOpen, setHistoryOpen] = useState(false);

  const status = useChatStatus();
  const stats = useCatalogStats();
  const conversations = useConversations();
  const notConfigured = status.data?.configured === false;

  const chat = useChat({
    onConversation: (id) => {
      if (routeId !== id) navigate(`/chat/${id}`, { replace: true });
      void queryClient.invalidateQueries({ queryKey: conversationsKey });
    },
    onSettled: () => void queryClient.invalidateQueries({ queryKey: conversationsKey }),
  });
  const { load, reset } = chat;

  const openConversation = useCallback(
    (id: string) =>
      void load(id).then((found) => {
        if (!found) {
          toast.error('Conversa não encontrada.');
          navigate('/chat', { replace: true });
        }
      }),
    [load, navigate],
  );

  // The URL is the source of truth: /chat is a new conversation and /chat/:id opens a saved one.
  useEffect(() => {
    const target = routeId ?? null;
    if (target === chat.conversationRef.current) return;
    if (!target) return reset();
    openConversation(target);
  }, [routeId, openConversation, reset, chat.conversationRef]);

  // Follows the reply while the user stays at the bottom of the list.
  const scroller = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const onScroll = () => {
    const el = scroller.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
  };
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [chat.items]);

  const send = (text: string) => {
    stickToBottom.current = true;
    void chat.send(text);
  };

  const startNew = () => {
    if (routeId) navigate('/chat');
    else reset();
  };

  const suggestions = useMemo(() => buildSuggestions(stats.data), [stats.data]);
  const title = routeId ? (conversations.data?.find((c) => c.id === routeId)?.title ?? 'Conversa') : 'Nova conversa';
  const lastUserMessage = [...chat.items].reverse().find((item) => item.role === 'user')?.content;

  return (
    <div className="flex h-[calc(100dvh-var(--shell-header-height)-var(--shell-footer-height))] lg:h-[calc(100dvh-var(--shell-footer-height))]">
      <aside className="hidden w-72 shrink-0 border-r xl:block">
        <ConversationList activeId={routeId ?? null} onNewConversation={startNew} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex h-14 shrink-0 items-center gap-2 border-b px-4 sm:px-6">
          <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                className="xl:hidden"
                aria-label="Ver conversas"
                title="Ver conversas"
              >
                <History />
              </Button>
            </DialogTrigger>
            <SheetContent aria-describedby={undefined}>
              <DialogPrimitive.Title className="sr-only">Conversas</DialogPrimitive.Title>
              <ConversationList
                activeId={routeId ?? null}
                onNavigate={() => setHistoryOpen(false)}
                onNewConversation={startNew}
              />
            </SheetContent>
          </Dialog>
          <h1 className="min-w-0 flex-1 truncate text-sm font-medium">{title}</h1>
          {/* Below xl the list lives in the sheet, so the header keeps a one-tap way to start over. */}
          <Button
            variant="ghost"
            size="icon-sm"
            className="xl:hidden"
            onClick={startNew}
            aria-label="Nova conversa"
            title="Nova conversa"
          >
            <Plus />
          </Button>
        </div>

        <div
          ref={scroller}
          onScroll={onScroll}
          className="flex min-h-0 flex-1 flex-col overflow-y-auto scrollbar-gutter-stable"
        >
          {notConfigured ? (
            <div className="px-4 sm:px-6">
              <NotConfigured />
            </div>
          ) : null}
          {chat.loadingHistory ? (
            <div className="grid flex-1 place-items-center">
              <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Carregando conversa" />
            </div>
          ) : chat.loadError && routeId ? (
            <div className="px-4 sm:px-6">
              <LoadFailed message={chat.loadError} onRetry={() => openConversation(routeId)} />
            </div>
          ) : chat.items.length === 0 ? (
            <div className="flex flex-1 px-4 sm:px-6">
              <EmptyState companyName={companyName} suggestions={suggestions} disabled={notConfigured} onPick={send} />
            </div>
          ) : (
            <div className="mx-auto grid w-full max-w-3xl gap-8 px-4 py-8 sm:px-6">
              {chat.items.map((item, index) => (
                <ChatMessage
                  key={item.id}
                  item={item}
                  onRetry={
                    index === chat.items.length - 1 && item.status === 'error' && lastUserMessage && !chat.streaming
                      ? () => send(lastUserMessage)
                      : undefined
                  }
                />
              ))}
            </div>
          )}
        </div>

        <div className="shrink-0 pt-2">
          <Composer
            streaming={chat.streaming}
            disabled={notConfigured || chat.loadError !== null}
            companyName={companyName}
            onSend={send}
            onStop={chat.stop}
          />
        </div>
      </div>
    </div>
  );
}
