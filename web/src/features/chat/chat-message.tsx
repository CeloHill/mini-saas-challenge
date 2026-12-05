import { AlertCircle, RotateCw } from 'lucide-react';
import { LogoMark } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Markdown } from './markdown';
import { ToolChip } from './tool-chip';
import type { ChatItem } from './use-chat';

function Thinking({ phase }: { phase: ChatItem['phase'] }) {
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
      <span className="flex gap-1" aria-hidden>
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="size-1.5 animate-pulse rounded-full bg-primary"
            style={{ animationDelay: `${i * 160}ms` }}
          />
        ))}
      </span>
      {phase === 'calling_tools' ? 'Consultando o catálogo' : 'Pensando'}
    </p>
  );
}

interface ChatMessageProps {
  item: ChatItem;
  onRetry?(): void;
}

export function ChatMessage({ item, onRetry }: ChatMessageProps) {
  if (item.role === 'user') {
    return (
      <div className="flex justify-end">
        <p className="max-w-[85%] whitespace-pre-wrap wrap-break-word rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-accent-foreground">
          {item.content}
        </p>
      </div>
    );
  }

  const waiting = item.status === 'streaming' && item.content === '';
  return (
    <div className="flex gap-3">
      <LogoMark className="mt-0.5 size-6 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {item.tools.length > 0 ? (
          <div className="flex flex-wrap gap-2" aria-label="Consultas ao catálogo">
            {item.tools.map((tool) => (
              <ToolChip key={tool.id} tool={tool} />
            ))}
          </div>
        ) : null}

        {item.content ? <Markdown content={item.content} /> : null}
        {waiting ? <Thinking phase={item.phase} /> : null}

        {item.status === 'aborted' ? <p className="text-sm text-muted-foreground">Resposta interrompida.</p> : null}
        {item.status === 'error' ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2.5 text-sm">
            <AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden />
            <p className="min-w-0 flex-1">{item.error}</p>
            {onRetry ? (
              <Button variant="outline" size="sm" onClick={onRetry}>
                <RotateCw /> Tentar de novo
              </Button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
