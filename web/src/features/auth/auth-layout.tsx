import type { ReactNode } from 'react';
import { Logo, LogoMark, PriceTag, ThemeToggle } from '@/components/brand';
import { ToolChip } from '@/features/chat/tool-chip';

function DemoConversation() {
  return (
    <div
      aria-hidden
      className="w-full max-w-lg rounded-xl border border-white/10 bg-background p-5 text-foreground shadow-2xl shadow-black/30"
    >
      <div className="flex justify-end">
        <p className="max-w-[85%] rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-sm text-accent-foreground">
          Vocês têm fone com cancelamento de ruído até R$ 1.500?
        </p>
      </div>
      <div className="mt-5 flex gap-3">
        <LogoMark className="mt-0.5 size-6 shrink-0" />
        <div className="flex min-w-0 flex-col items-start gap-3">
          <ToolChip
            tool={{
              name: 'search_products',
              input: { query: 'fone ANC', max_price: 1500 },
              state: 'ok',
              summary: '1 produto encontrado',
            }}
          />
          <p className="text-sm leading-relaxed">
            Temos o <strong className="font-semibold">Fone Over-ear Bluetooth com ANC</strong> por{' '}
            <PriceTag value={1299} className="mx-0.5 text-[0.85rem]" />, com cancelamento de ruído ativo híbrido e 40
            horas de bateria. Quer que eu compare com o Fone TWS Pro?
          </p>
        </div>
      </div>
    </div>
  );
}

export function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#0b3a33] p-10 text-[#e6f2ee] lg:flex xl:p-14 dark:bg-[#0a2421]">
        <Logo className="text-[#f4faf8]" />
        <div className="grid max-w-xl gap-10">
          <div className="grid gap-4">
            <h1 className="text-3xl font-semibold tracking-tight text-balance xl:text-4xl">
              Cada resposta sai do catálogo da sua empresa.
            </h1>
            <p className="max-w-[46ch] text-base text-[#b9d3cc]">
              Cadastre os produtos, convide a equipe e deixe o assistente atender clientes consultando os dados reais,
              sempre só os da sua empresa.
            </p>
          </div>
          <DemoConversation />
        </div>
        <p className="text-sm text-[#8fb3a9]">Desafio técnico fullstack: Node, MongoDB, React e Claude.</p>
      </aside>

      <main className="flex flex-col">
        <header className="flex items-center justify-between p-4 sm:p-6">
          <Logo className="lg:invisible" />
          <ThemeToggle />
        </header>
        <div className="flex flex-1 items-start justify-center px-4 pb-12 pt-4 sm:items-center sm:px-6">
          <div className="w-full max-w-sm">{children}</div>
        </div>
      </main>
    </div>
  );
}
