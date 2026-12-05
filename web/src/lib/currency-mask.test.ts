import { describe, expect, it } from 'vitest';
import { insertDecimalSeparator, maskAmount } from './currency-mask';

/** `|` marks the caret, in the input and in the expected result. */
function type(withCaret: string) {
  const caret = withCaret.indexOf('|');
  const result = maskAmount(withCaret.replace('|', ''), caret);
  return result && `${result.text.slice(0, result.caret)}|${result.text.slice(result.caret)}`;
}

describe('maskAmount', () => {
  it.each([
    ['1234|', '1.234|'],
    ['1.2345|', '12.345|'],
    ['1234567|', '1.234.567|'],
    ['1.234,5|', '1.234,5|'],
    ['1234,567|', '1.234,56|'],
    ['12|34', '1.2|34'],
    ['1.25|34', '12.5|34'],
    [',|', '0,|'],
    [',5|', '0,5|'],
    ['007|', '7|'],
    ['0|', '0|'],
    ['|', '|'],
    ['R$ 12,3a|', '12,3|'],
  ])('%s → %s', (input, expected) => {
    expect(type(input)).toBe(expected);
  });

  it('keeps the caret after the same digit when a digit is deleted mid-amount', () => {
    // "12.345" with the "3" deleted.
    expect(type('12.|45')).toBe('1.2|45');
  });

  it('rejects an integer part longer than the limit', () => {
    expect(type('12345678|')).toBeNull();
  });
});

describe('insertDecimalSeparator', () => {
  it('turns the dot or comma key into the decimal comma at the caret', () => {
    expect(insertDecimalSeparator('1.234', 5, 5)).toEqual({ text: '1.234,', caret: 6 });
    expect(insertDecimalSeparator('1.234', 3, 3)).toEqual({ text: '12,34', caret: 3 });
  });

  it('ignores a second comma, so the cents already typed are not lost', () => {
    expect(insertDecimalSeparator('1.234,56', 2, 2)).toBeNull();
  });

  it('allows a comma that replaces the selected one', () => {
    expect(insertDecimalSeparator('12,5', 2, 3)).toEqual({ text: '12,5', caret: 3 });
  });
});
