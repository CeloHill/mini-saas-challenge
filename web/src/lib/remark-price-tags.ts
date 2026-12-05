// Turns BRL amounts in the assistant's text ("R$ 1.299,00") into the same price tags the catalog uses.

interface MdNode {
  type: string;
  value?: string;
  children?: MdNode[];
  data?: { hName?: string; hProperties?: Record<string, unknown> };
}

// Grouped thousands come before plain digits; otherwise "R$ 11999" would stop at "R$ 119".
export const BRL_PATTERN = /R\$[\s\u00a0]?(?:\d{1,3}(?:\.\d{3})+|\d+)(?:,\d{2})?/g;

export function splitPrices(text: string): Array<{ price: boolean; value: string }> {
  const parts: Array<{ price: boolean; value: string }> = [];
  let last = 0;
  for (const match of text.matchAll(BRL_PATTERN)) {
    const start = match.index ?? 0;
    if (start > last) parts.push({ price: false, value: text.slice(last, start) });
    parts.push({ price: true, value: match[0].replace(/^R\$[\s\u00a0]?/, 'R$\u00a0') });
    last = start + match[0].length;
  }
  if (last < text.length) parts.push({ price: false, value: text.slice(last) });
  return parts;
}

const SKIP = new Set(['code', 'inlineCode', 'link', 'linkReference']);

function transform(node: MdNode): void {
  if (!node.children || SKIP.has(node.type)) return;
  const next: MdNode[] = [];
  for (const child of node.children) {
    if (child.type === 'text' && child.value && child.value.includes('R$')) {
      for (const part of splitPrices(child.value)) {
        next.push(
          part.price
            ? {
                type: 'priceTag',
                data: { hName: 'span', hProperties: { className: ['price-tag'] } },
                children: [{ type: 'text', value: part.value }],
              }
            : { type: 'text', value: part.value },
        );
      }
    } else {
      transform(child);
      next.push(child);
    }
  }
  node.children = next;
}

export function remarkPriceTags() {
  return (tree: MdNode) => transform(tree);
}
