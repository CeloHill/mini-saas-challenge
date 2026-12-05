import { useQuery } from '@tanstack/react-query';
import { Check, Copy, LogOut, Menu, MessageSquareText, Store } from 'lucide-react';
import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { toast } from 'sonner';
import { Logo, ThemeToggle } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Dialog, DialogTrigger, SheetContent } from '@/components/ui/dialog';
import { meQueryKey } from '@/features/auth/session-sync';
import { useLogout } from '@/features/auth/use-auth';
import { authApi } from '@/lib/api/endpoints';
import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useSession } from '@/stores/session';
import { AppFooter } from './app-footer';

const NAV = [
  { to: '/dashboard', label: 'Catálogo', icon: Store },
  { to: '/chat', label: 'Assistente', icon: MessageSquareText },
];

function InviteCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      toast.success('Código copiado');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Não foi possível copiar. Selecione o código e copie manualmente.');
    }
  };
  return (
    <div className="grid gap-2 rounded-lg border border-dashed p-3">
      <p className="text-sm font-medium">Convide sua equipe</p>
      <p className="text-xs leading-snug text-muted-foreground">
        Quem criar conta com este código entra na empresa como usuário: vê o catálogo e usa o assistente.
      </p>
      <div className="flex items-center gap-1 rounded-md bg-muted py-1 pl-2.5 pr-1">
        <code className="min-w-0 flex-1 truncate font-mono text-xs" title={code}>
          {code}
        </code>
        <Button variant="ghost" size="icon-sm" onClick={copy} aria-label="Copiar código de convite">
          {copied ? <Check className="text-primary" /> : <Copy />}
        </Button>
      </div>
    </div>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const user = useSession((s) => s.user);
  const company = useSession((s) => s.company);
  const logout = useLogout();
  if (!user || !company) return null;
  const isAdmin = user.role === 'admin';

  return (
    <div className="flex h-full flex-col gap-6 px-4 pt-4">
      <div className="flex items-center justify-between px-1 pt-1">
        <Logo />
      </div>

      <div className="grid gap-0.5 px-1">
        <p className="truncate font-semibold" title={company.name}>
          {company.name}
        </p>
        <p className="text-sm text-muted-foreground">
          {isAdmin ? 'Você administra esta empresa' : 'Acesso de usuário'}
        </p>
      </div>

      <nav aria-label="Principal" className="grid gap-1">
        {NAV.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-accent text-accent-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )
            }
          >
            <item.icon className="size-4" aria-hidden />
            {item.label}
          </NavLink>
        ))}
      </nav>

      {isAdmin && company.inviteCode ? <InviteCode code={company.inviteCode} /> : null}

      <div className="mt-auto flex h-(--shell-account-height) shrink-0 items-center gap-3 border-t px-1">
        <span
          aria-hidden
          className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground"
        >
          {initials(user.name)}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
        <ThemeToggle />
        <Button variant="ghost" size="icon" onClick={logout} aria-label="Sair" title="Sair">
          <LogOut />
        </Button>
      </div>
    </div>
  );
}

export function AppShell() {
  const refresh = useSession((s) => s.refresh);
  const company = useSession((s) => s.company);
  const [menuOpen, setMenuOpen] = useState(false);

  // Role and company may have changed since login; the API is the source of truth.
  const me = useQuery({ queryKey: meQueryKey, queryFn: authApi.me, staleTime: 60_000 });
  useEffect(() => {
    if (me.data) refresh(me.data);
  }, [me.data, refresh]);

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[17rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh border-r bg-sidebar lg:block">
        <SidebarContent />
      </aside>

      <Dialog open={menuOpen} onOpenChange={setMenuOpen}>
        <header className="sticky top-0 z-30 flex h-(--shell-header-height) items-center gap-2 border-b bg-sidebar/95 px-3 backdrop-blur lg:hidden">
          <DialogTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Abrir menu">
              <Menu />
            </Button>
          </DialogTrigger>
          <Logo className="text-base" />
          <span className="ml-auto max-w-[40vw] truncate text-sm text-muted-foreground">{company?.name}</span>
        </header>
        <SheetContent aria-describedby={undefined}>
          <DialogPrimitive.Title className="sr-only">Menu</DialogPrimitive.Title>
          <SidebarContent onNavigate={() => setMenuOpen(false)} />
        </SheetContent>
      </Dialog>

      <div className="flex min-h-[calc(100dvh-var(--shell-header-height))] min-w-0 flex-col lg:min-h-dvh">
        <main className="min-w-0 flex-1">
          <Outlet />
        </main>
        <AppFooter />
      </div>
    </div>
  );
}
