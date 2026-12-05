import { Link } from 'react-router';
import { LogoMark } from '@/components/brand';
import { Button } from '@/components/ui/button';

export function NotFoundPage() {
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="grid max-w-sm justify-items-center gap-4 text-center">
        <LogoMark className="size-10" />
        <h1 className="text-2xl font-semibold tracking-tight">Página não encontrada</h1>
        <p className="text-muted-foreground">O endereço pode ter mudado ou nunca ter existido.</p>
        <Button asChild>
          <Link to="/dashboard">Ir para o catálogo</Link>
        </Button>
      </div>
    </main>
  );
}
