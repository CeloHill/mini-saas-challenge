import { Label as LabelPrimitive } from 'radix-ui';
import { useId, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

const fieldBase =
  'w-full rounded-md border border-input bg-card px-3 text-base text-foreground shadow-none transition-colors placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/20 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-destructive/20 sm:text-sm';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return (
    <input
      className={cn(fieldBase, 'h-10 py-2 file:mr-3 file:border-0 file:bg-transparent file:font-medium', className)}
      {...props}
    />
  );
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(fieldBase, 'min-h-24 py-2 leading-relaxed', className)} {...props} />;
}

const labelClass = 'text-sm font-medium leading-none';

export function Label({ className, ...props }: ComponentProps<typeof LabelPrimitive.Root>) {
  return <LabelPrimitive.Root className={cn(labelClass, className)} {...props} />;
}

export interface FieldControlProps {
  id: string;
  'aria-required'?: true;
  'aria-invalid'?: true;
  'aria-describedby'?: string;
}

interface FieldProps {
  id: string;
  label: string;
  error?: string;
  hint?: ReactNode;
  required?: boolean;
  children(control: FieldControlProps): ReactNode;
  className?: string;
}

export function RequiredMark() {
  return (
    <span aria-hidden className="ml-0.5 text-destructive">
      *
    </span>
  );
}

export function RequiredNote({ className }: { className?: string }) {
  return (
    <p aria-hidden className={cn('text-xs text-muted-foreground', className)}>
      <span className="text-destructive">*</span> Obrigatório
    </p>
  );
}

export function Field({ id, label, error, hint, required, children, className }: FieldProps) {
  const control: FieldControlProps = {
    id,
    'aria-required': required ? true : undefined,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  };
  // content-start: next to a taller field in the same row, the extra height goes below the message
  // instead of being spread between label, control and message.
  return (
    <div className={cn('grid content-start gap-1.5', className)}>
      <Label htmlFor={id}>
        {label}
        {required ? <RequiredMark /> : null}
      </Label>
      {children(control)}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function FieldGroup({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  const labelId = useId();
  return (
    <div role="group" aria-labelledby={labelId} className={cn('grid content-start gap-1.5', className)}>
      <p id={labelId} className={labelClass}>
        {label}
      </p>
      {children}
    </div>
  );
}
