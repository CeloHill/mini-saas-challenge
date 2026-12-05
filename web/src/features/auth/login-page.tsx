import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { demoApi } from '@/lib/api/endpoints';
import type { Role } from '@/lib/api/types';
import { applyServerErrors } from '@/lib/form-errors';
import { cn } from '@/lib/utils';
import { useSession } from '@/stores/session';
import { AuthLayout } from './auth-layout';
import { useLogin } from './use-auth';

const schema = z.object({
  email: z.string().trim().min(1, 'Informe o e-mail.').pipe(z.email('E-mail inválido.')),
  password: z.string().min(1, 'Informe a senha.'),
});
type LoginForm = z.infer<typeof schema>;

const ROLE_LABELS: Record<Role, string> = { admin: 'admin', user: 'usuário' };

export function LoginPage() {
  const login = useLogin();
  // Read once on arrival, so the expired-session notice shows on this visit only.
  const [endedBy] = useState(() => useSession.getState().endedBy);
  const acknowledgeEnd = useSession((s) => s.acknowledgeEnd);
  const [formError, setFormError] = useState<string | null>(null);
  const [pendingDemo, setPendingDemo] = useState<string | null>(null);
  const demo = useQuery({ queryKey: ['demo-accounts'], queryFn: demoApi.accounts, retry: false, staleTime: Infinity });
  const demoCompanies = demo.data?.companies ?? [];

  const form = useForm<LoginForm>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } });
  const { errors } = form.formState;

  useEffect(() => {
    acknowledgeEnd();
  }, [acknowledgeEnd]);

  const submit = (values: LoginForm) => {
    setFormError(null);
    login.mutate(values, {
      onError: (error) => setFormError(applyServerErrors(error, form.setError, ['email', 'password'])),
      onSettled: () => setPendingDemo(null),
    });
  };

  const enterAsDemo = (email: string, password: string) => {
    form.reset({ email, password });
    setPendingDemo(email);
    submit({ email, password });
  };

  return (
    <AuthLayout>
      <div className="grid gap-8">
        <div className="grid gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Entrar</h1>
          <p className="text-sm text-muted-foreground">Acesse o catálogo e o assistente da sua empresa.</p>
        </div>

        {endedBy === 'expired' && !formError ? (
          <p role="status" className="rounded-md border bg-card px-3 py-2.5 text-sm">
            Sua sessão terminou. Entre de novo para continuar.
          </p>
        ) : null}

        <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4">
          <Field id="email" label="E-mail" error={errors.email?.message}>
            {(control) => <Input type="email" autoComplete="email" {...control} {...form.register('email')} />}
          </Field>
          <Field id="password" label="Senha" error={errors.password?.message}>
            {(control) => (
              <Input type="password" autoComplete="current-password" {...control} {...form.register('password')} />
            )}
          </Field>
          {formError ? (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          ) : null}
          <Button type="submit" size="lg" disabled={login.isPending} className="mt-1">
            {login.isPending && !pendingDemo ? <Loader2 className="animate-spin" /> : null}
            Entrar
          </Button>
        </form>

        <p className="text-sm text-muted-foreground">
          Ainda não tem conta?{' '}
          <Link
            to="/register"
            className="font-medium text-primary underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current"
          >
            Criar conta
          </Link>
        </p>

        {demo.data && demoCompanies.length > 0 ? (
          <section aria-labelledby="demo-title" className="grid gap-3 border-t pt-6">
            <div className="grid gap-1">
              <h2 id="demo-title" className="text-sm font-semibold">
                Contas de demonstração
              </h2>
              <p className="text-sm text-muted-foreground">
                Criadas pelo seed, todas com a senha{' '}
                <code className="rounded bg-muted px-1 py-0.5 text-[0.8rem]">{demo.data.password}</code>. Entre com
                empresas diferentes para ver o isolamento.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {demoCompanies.map((group) => (
                <div key={group.name} className="grid content-start gap-1.5">
                  <p className="text-xs font-medium text-muted-foreground">{group.name}</p>
                  {group.accounts.map((account) => (
                    <button
                      key={account.email}
                      type="button"
                      disabled={login.isPending}
                      onClick={() => enterAsDemo(account.email, demo.data.password)}
                      className={cn(
                        'flex items-center justify-between gap-2 rounded-md border bg-card px-3 py-2 text-left text-sm transition-colors hover:border-primary/50 hover:bg-accent/60 disabled:opacity-60',
                        pendingDemo === account.email && 'border-primary/60',
                      )}
                    >
                      <span className="truncate">{account.name}</span>
                      {pendingDemo === account.email ? (
                        <Loader2 className="size-3.5 shrink-0 animate-spin text-primary" aria-label="Entrando" />
                      ) : (
                        <span className="shrink-0 text-xs text-muted-foreground">{ROLE_LABELS[account.role]}</span>
                      )}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </section>
        ) : null}
      </div>
    </AuthLayout>
  );
}
