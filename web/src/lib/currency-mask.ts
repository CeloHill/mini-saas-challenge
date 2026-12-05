
const DECIMAL_SEPARATOR = ',';
const MAX_DECIMALS = 2;
export const MAX_INTEGER_DIGITS = 7;

export interface MaskedAmount {
  text: string;
  caret: number;
}

const isTyped = (char: string) => /\d/.test(char) || char === DECIMAL_SEPARATOR;

function caretAfterTyped(text: string, typedCount: number): number {
  if (typedCount <= 0) return 0;
  let seen = 0;
  for (const [index, char] of [...text].entries()) {
    if (isTyped(char) && ++seen === typedCount) return index + 1;
  }
  return text.length;
}

export function maskAmount(raw: string, caret: number): MaskedAmount | null {
  let typedBefore = [...raw.slice(0, caret)].filter(isTyped).length;
  const typed = [...raw].filter(isTyped).join('');
  const comma = typed.indexOf(DECIMAL_SEPARATOR);

  let integer = (comma === -1 ? typed : typed.slice(0, comma)).replace(/^0+(?=\d)/, '');
  const decimals =
    comma === -1
      ? null
      : typed
          .slice(comma + 1)
          .replaceAll(DECIMAL_SEPARATOR, '')
          .slice(0, MAX_DECIMALS);
  if (integer.length > MAX_INTEGER_DIGITS) return null;
  if (integer === '' && decimals !== null) {
    integer = '0';
    if (typedBefore > 0) typedBefore++;
  }

  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const text = decimals === null ? grouped : `${grouped}${DECIMAL_SEPARATOR}${decimals}`;
  return { text, caret: caretAfterTyped(text, typedBefore) };
}

export function insertDecimalSeparator(text: string, start: number, end: number): MaskedAmount | null {
  const kept = text.slice(0, start) + text.slice(end);
  if (kept.includes(DECIMAL_SEPARATOR)) return null;
  return maskAmount(text.slice(0, start) + DECIMAL_SEPARATOR + text.slice(end), start + 1);
}
