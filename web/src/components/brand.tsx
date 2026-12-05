import { Moon, Sun } from 'lucide-react';
import { formatBRL } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useTheme } from '@/stores/theme';
import { Button } from './ui/button';

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn('size-7', className)}>
      <path d="M10 4h16a2 2 0 0 1 2 2v20a2 2 0 0 1-2 2H10L3 16z" fill="var(--tag)" />
      <circle cx="11" cy="16" r="2.6" fill="var(--tag-foreground)" />
      <path d="M17 11h7M17 16h7M17 21h5" stroke="var(--tag-foreground)" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2 text-lg font-semibold tracking-tight', className)}>
      <LogoMark />
      Balcão
    </span>
  );
}

export function PriceTag({ value, className }: { value: number; className?: string }) {
  return <span className={cn('price-tag', className)}>{formatBRL(value)}</span>;
}

export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const label = theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro';
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label={label} title={label} className={className}>
      {theme === 'dark' ? <Sun /> : <Moon />}
    </Button>
  );
}
