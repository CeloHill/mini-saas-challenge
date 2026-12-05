import { AlertCircle, Check, FileText, LayoutGrid, Loader2, Search, Wrench } from 'lucide-react';
import { formatBRLShort } from '@/lib/format';
import { cn } from '@/lib/utils';

export type ToolState = 'running' | 'ok' | 'error';

export interface ToolActivity {
  id: string;
  name: string;
  input: unknown;
  state: ToolState;
  summary?: string;
}

type SearchInput = { query?: string; category?: string; min_price?: number; max_price?: number };

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
}

export function describeTool(name: string, input: unknown): { label: string; icon: typeof Search } {
  if (name === 'search_products') {
    const { query, category, min_price: min, max_price: max } = asRecord(input) as SearchInput;
    const parts: string[] = [];
    if (query) parts.push(`“${query}”`);
    if (category) parts.push(`em ${category}`);
    if (typeof min === 'number' && typeof max === 'number')
      parts.push(`de ${formatBRLShort(min)} a ${formatBRLShort(max)}`);
    else if (typeof max === 'number') parts.push(`até ${formatBRLShort(max)}`);
    else if (typeof min === 'number') parts.push(`a partir de ${formatBRLShort(min)}`);
    return { label: parts.length ? `Buscou ${parts.join(' ')}` : 'Buscou no catálogo', icon: Search };
  }
  if (name === 'get_product_details') return { label: 'Abriu a ficha de um produto', icon: FileText };
  if (name === 'get_catalog_overview') return { label: 'Consultou o resumo do catálogo', icon: LayoutGrid };
  return { label: name, icon: Wrench };
}

export function ToolChip({
  tool,
  className,
}: {
  tool: Pick<ToolActivity, 'name' | 'input' | 'state' | 'summary'>;
  className?: string;
}) {
  const { label, icon: Icon } = describeTool(tool.name, tool.input);
  return (
    <div
      className={cn(
        'inline-flex max-w-full items-center gap-2 rounded-full border bg-card py-1 pl-2.5 pr-3 text-xs text-card-foreground',
        tool.state === 'error' && 'border-destructive/40',
        className,
      )}
    >
      {tool.state === 'running' ? (
        <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" aria-hidden />
      ) : tool.state === 'error' ? (
        <AlertCircle className="size-3.5 shrink-0 text-destructive" aria-hidden />
      ) : (
        <Icon className="size-3.5 shrink-0 text-primary" aria-hidden />
      )}
      <span className="truncate font-medium">{label}</span>
      {tool.summary ? (
        <span className="flex shrink-0 items-center gap-1 border-l pl-2 text-muted-foreground">
          {tool.state === 'ok' && <Check className="size-3" aria-hidden />}
          {tool.summary}
        </span>
      ) : null}
      <span className="sr-only">
        {tool.state === 'running' ? 'em andamento' : tool.state === 'error' ? 'falhou' : 'concluída'}
      </span>
    </div>
  );
}
