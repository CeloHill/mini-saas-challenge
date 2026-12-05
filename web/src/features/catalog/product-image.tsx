import { ImageIcon, ImageOff } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';

export function ProductImage({ src, alt, className }: { src: string | null; alt: string; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const failed = src !== null && failedSrc === src;

  return (
    <div className={cn('relative overflow-hidden bg-muted', className)}>
      {src && !failed ? (
        <img
          src={src}
          alt={alt}
          loading="lazy"
          decoding="async"
          onError={() => setFailedSrc(src)}
          className="size-full object-cover"
        />
      ) : (
        <div className="grid size-full place-items-center text-muted-foreground/70">
          {failed ? <ImageOff className="size-6" aria-hidden /> : <ImageIcon className="size-6" aria-hidden />}
          <span className="sr-only">{failed ? 'Não foi possível carregar a imagem' : 'Sem imagem'}</span>
        </div>
      )}
    </div>
  );
}
