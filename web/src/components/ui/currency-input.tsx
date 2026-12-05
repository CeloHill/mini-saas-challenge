import type { ChangeEvent, ClipboardEvent, ComponentProps, FocusEvent, InputEvent, KeyboardEvent } from 'react';
import { insertDecimalSeparator, maskAmount, type MaskedAmount } from '@/lib/currency-mask';
import { parseBRLInput, toBRLInput } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Input } from './input';

interface CurrencyInputProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type' | 'inputMode'> {
  value: string;
  onValueChange(value: string): void;
}

function withCents(text: string): string {
  const amount = parseBRLInput(text.replace(/,$/, ''));
  return amount === null ? text : toBRLInput(amount);
}

export function CurrencyInput({ value, onValueChange, onBlur, className, ...props }: CurrencyInputProps) {
  const show = (field: HTMLInputElement, next: MaskedAmount) => {
    field.value = next.text;
    field.setSelectionRange(next.caret, next.caret);
    if (next.text !== value) onValueChange(next.text);
  };

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const field = event.currentTarget;
    const caret = field.selectionStart ?? field.value.length;
    const rejected = { text: value, caret: Math.max(0, caret - (field.value.length - value.length)) };
    show(field, maskAmount(field.value, caret) ?? rejected);
  };

  const onBeforeInput = (event: InputEvent<HTMLInputElement>) => {
    if (event.data !== '.' && event.data !== ',') return;
    event.preventDefault();
    const field = event.currentTarget;
    const end = field.value.length;
    const next = insertDecimalSeparator(field.value, field.selectionStart ?? end, field.selectionEnd ?? end);
    if (next) show(field, next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    const field = event.currentTarget;
    const at = field.selectionStart;
    if (at === null || at !== field.selectionEnd) return;
    if (event.key === 'Backspace' && field.value[at - 1] === '.') field.setSelectionRange(at - 1, at - 1);
    if (event.key === 'Delete' && field.value[at] === '.') field.setSelectionRange(at + 1, at + 1);
  };

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const amount = parseBRLInput(event.clipboardData.getData('text'));
    if (amount === null) return;
    event.preventDefault();
    const text = toBRLInput(amount);
    const next = maskAmount(text, text.length);
    if (next) show(event.currentTarget, next);
  };

  const handleBlur = (event: FocusEvent<HTMLInputElement>) => {
    const completed = withCents(value);
    if (completed !== value) onValueChange(completed);
    onBlur?.(event);
  };

  return (
    <div className="relative">
      <span
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground"
      >
        R$
      </span>
      <Input
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,00"
        {...props}
        className={cn('pl-9', className)}
        value={value}
        onChange={onChange}
        onBeforeInput={onBeforeInput}
        onKeyDown={onKeyDown}
        onPaste={onPaste}
        onBlur={handleBlur}
      />
    </div>
  );
}
