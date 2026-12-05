import { describe, expect, it } from 'vitest';
import { formatCount, formatRelative, parseBRLInput } from './format';
import { splitPrices } from './remark-price-tags';

describe('parseBRLInput', () => {
  it.each([
    ['1.299,90', 1299.9],
    ['1299,90', 1299.9],
    ['1299.90', 1299.9],
    ['R$ 1.299,90', 1299.9],
    ['1.299', 1299],
    ['49,9', 49.9],
    ['0', 0],
    ['1,299.90', 1299.9],
  ])('"%s" → %d', (raw, expected) => {
    expect(parseBRLInput(raw)).toBe(expected);
  });

  it.each(['', 'abc', '12,3,4', '-5'])('rejects "%s"', (raw) => {
    expect(parseBRLInput(raw)).toBeNull();
  });
});

describe('formatCount', () => {
  it('uses the singular only for one', () => {
    expect(formatCount(1, 'produto', 'produtos')).toBe('1 produto');
    expect(formatCount(12, 'produto', 'produtos')).toBe('12 produtos');
  });
});

describe('formatRelative', () => {
  const now = Date.parse('2026-12-05T12:00:00Z');
  const ago = (seconds: number) => new Date(now - seconds * 1000).toISOString();

  it('says "agora" under a minute, then minutes, hours and days', () => {
    expect(formatRelative(ago(30), now)).toBe('agora');
    expect(formatRelative(ago(20 * 60), now)).toBe('há 20 minutos');
    expect(formatRelative(ago(3 * 3600), now)).toBe('há 3 horas');
    expect(formatRelative(ago(86400), now)).toBe('ontem');
  });

  it('falls back to a short date after a week', () => {
    expect(formatRelative(ago(10 * 86400), now)).toMatch(/^\d{2} de nov/);
  });
});

describe('splitPrices', () => {
  it('splits BRL amounts out of the text', () => {
    expect(splitPrices('Sai por R$ 1.299,00 à vista ou R$11999 no total.')).toEqual([
      { price: false, value: 'Sai por ' },
      { price: true, value: 'R$\u00a01.299,00' },
      { price: false, value: ' à vista ou ' },
      { price: true, value: 'R$\u00a011999' },
      { price: false, value: ' no total.' },
    ]);
  });

  it('leaves text without prices unchanged', () => {
    expect(splitPrices('Sem preço aqui')).toEqual([{ price: false, value: 'Sem preço aqui' }]);
  });
});
