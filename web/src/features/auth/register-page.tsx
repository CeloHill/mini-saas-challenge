import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, KeyRound, Loader2 } from 'lucide-react';
import { RadioGroup } from 'radix-ui';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Link } from 'react-router';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { Field, Input, RequiredNote } from '@/components/ui/input';
import { applyServerErrors } from '@/lib/form-errors';
import { cn } from '@/lib/utils';
import { AuthLayout } from './auth-layout';
import { useRegister } from './use-auth';

type Mode = 'create' | 'join';

const schema = z
  .object({
    mode: z.enum(['create', 'join']),
    name: z.string().trim().min(2, 'Informe seu nome.').max(80, 'Nome muito longo.'),
    email: z.string().trim().min(1, 'Informe o e-mail.').pipe(z.email('E-mail inválido.')),
    password: z
      .string()
      .min(8, 'A senha precisa ter pelo menos 8 caracteres.')
      .refine((v) => new TextEncoder().encode(v).length <= 72, 'A senha pode ter no máximo 72 bytes.'),
    companyName: z.string().trim(),
    inviteCode: z.string().trim(),
  })
  .superRefine((value, ctx) => {
    if (value.mode === 'create' && value.companyName.length < 2) {
      ctx.addIssue({ code: 'custom', path: ['companyName'], message: 'Informe o nome da empresa.' });
    }
    if (value.mode === 'join' && value.inviteCode.length === 0) {
      ctx.addIssue({ code: 'custom', path: ['inviteCode'], message: 'Informe o código de convite.' });
    }
  });
type RegisterForm = z.infer<typeof schema>;

const MODES: Array<{ value: Mode; title: string; description: string; icon: typeof Building2 }> = [
  {
    value: 'create',
    title: 'Criar uma empresa',
    description: 'Você entra como administrador e cadastra os produtos.',
    icon: Building2,
  },
  {
    value: 'join',
    title: 'Tenho um convite',
    description: 'Você vê o catálogo e conversa com o assistente.',
    icon: KeyRound,
  },
];

export function RegisterPage() {
  const register = useRegister();
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<RegisterForm>({
    resolver: zodResolver(schema),
    defaultValues: { mode: 'create', name: '', email: '', password: '', companyName: '', inviteCode: '' },
  });
  const { errors } = form.formState;
  const mode = useWatch({ control: form.control, name: 'mode' });

  const submit = ({ mode: selected, companyName, inviteCode, ...rest }: RegisterForm) => {
    setFormError(null);
    register.mutate(selected === 'create' ? { ...rest, companyName } : { ...rest, inviteCode }, {
      onError: (error) =>
        setFormError(
          applyServerErrors(error, form.setError, ['name', 'email', 'password', 'companyName', 'inviteCode']),
        ),
    });
  };

  return (
    <AuthLayout>
      <div className="grid gap-8">
        <div className="grid gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">Criar conta</h1>
          <p className="text-sm text-muted-foreground">
            Comece uma empresa nova ou entre na sua com o código de convite.
          </p>
        </div>

        <form onSubmit={form.handleSubmit(submit)} noValidate className="grid gap-4">
          <RadioGroup.Root
            value={mode}
            onValueChange={(value) => {
              form.setValue('mode', value as Mode);
              form.clearErrors(['companyName', 'inviteCode']);
            }}
            aria-label="Como você vai usar o Balcão"
            className="grid grid-cols-2 gap-2"
          >
            {MODES.map((option) => (
              <RadioGroup.Item
                key={option.value}
                value={option.value}
                className={cn(
                  'grid content-start gap-1 rounded-lg border bg-card p-3 text-left transition-colors hover:border-primary/40',
                  'data-[state=checked]:border-primary data-[state=checked]:bg-accent/50 data-[state=checked]:ring-1 data-[state=checked]:ring-primary',
                )}
              >
                <option.icon className="mb-1 size-4 text-primary" aria-hidden />
                <span className="text-sm font-medium">{option.title}</span>
                <span className="text-xs leading-snug text-muted-foreground">{option.description}</span>
              </RadioGroup.Item>
            ))}
          </RadioGroup.Root>

          {mode === 'create' ? (
            <Field id="companyName" label="Nome da empresa" required error={errors.companyName?.message}>
              {(control) => <Input autoComplete="organization" {...control} {...form.register('companyName')} />}
            </Field>
          ) : (
            <Field
              id="inviteCode"
              label="Código de convite"
              required
              error={errors.inviteCode?.message}
              hint="O administrador encontra o código no menu lateral."
            >
              {(control) => (
                <Input
                  autoComplete="off"
                  spellCheck={false}
                  className="font-mono"
                  {...control}
                  {...form.register('inviteCode')}
                />
              )}
            </Field>
          )}

          <Field id="name" label="Seu nome" required error={errors.name?.message}>
            {(control) => <Input autoComplete="name" {...control} {...form.register('name')} />}
          </Field>
          <Field id="email" label="E-mail" required error={errors.email?.message}>
            {(control) => <Input type="email" autoComplete="email" {...control} {...form.register('email')} />}
          </Field>
          <Field id="password" label="Senha" required error={errors.password?.message} hint="Pelo menos 8 caracteres.">
            {(control) => (
              <Input type="password" autoComplete="new-password" {...control} {...form.register('password')} />
            )}
          </Field>

          {formError ? (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          ) : null}

          <RequiredNote />
          <Button type="submit" size="lg" disabled={register.isPending}>
            {register.isPending ? <Loader2 className="animate-spin" /> : null}
            {mode === 'create' ? 'Criar empresa e entrar' : 'Entrar na empresa'}
          </Button>
        </form>

        <p className="text-sm text-muted-foreground">
          Já tem conta?{' '}
          <Link
            to="/login"
            className="font-medium text-primary underline decoration-transparent underline-offset-4 transition-colors hover:decoration-current"
          >
            Entrar
          </Link>
        </p>
      </div>
    </AuthLayout>
  );
}
