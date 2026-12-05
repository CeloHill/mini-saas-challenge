import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type FocusEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';

const FADE_PX = 64;
const DRAG_THRESHOLD_PX = 5;

interface Drag {
  pointerId: number;
  startX: number;
  startScroll: number;
  moved: boolean;
}

interface ScrollRowProps extends ComponentProps<'div'> {
  contentClassName?: string;
  activeKey?: string | null;
}

export function ScrollRow({ children, className, contentClassName, activeKey, ...props }: ScrollRowProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const [edges, setEdges] = useState({ start: false, end: false });
  const [dragging, setDragging] = useState(false);

  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    const start = el.scrollLeft > 1;
    const end = el.scrollLeft + el.clientWidth < el.scrollWidth - 1;
    setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }));
  }, []);

  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(measure);
    if (scroller.current) observer.observe(scroller.current);
    if (content.current) observer.observe(content.current);
    return () => observer.disconnect();
  }, [measure]);

  const reveal = useCallback((item: HTMLElement, behavior: ScrollBehavior) => {
    const el = scroller.current;
    if (!el) return;
    const left = item.offsetLeft - FADE_PX;
    const right = item.offsetLeft + item.offsetWidth + FADE_PX - el.clientWidth;
    const target = Math.min(Math.max(el.scrollLeft, right), left);
    if (Math.abs(target - el.scrollLeft) > 1) el.scrollTo({ left: Math.max(0, target), behavior });
  }, []);

  const firstReveal = useRef(true);
  useEffect(() => {
    const item = scroller.current?.querySelector<HTMLElement>('[data-active]');
    if (item) reveal(item, firstReveal.current ? 'auto' : 'smooth');
    firstReveal.current = false;
  }, [activeKey, reveal]);

  const onFocus = (event: FocusEvent<HTMLDivElement>) => {
    const target = event.target;
    if (target !== scroller.current && target.matches(':focus-visible')) reveal(target, 'smooth');
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    suppressClick.current = false;
    const el = scroller.current;
    if (event.pointerType !== 'mouse' || event.button !== 0 || !el || el.scrollWidth <= el.clientWidth) return;
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startScroll: el.scrollLeft, moved: false };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    const el = scroller.current;
    if (!current || !el || event.pointerId !== current.pointerId) return;
    const dx = event.clientX - current.startX;
    if (!current.moved) {
      if (Math.abs(dx) < DRAG_THRESHOLD_PX) return;
      current.moved = true;
      el.setPointerCapture(event.pointerId);
      setDragging(true);
    }
    el.scrollLeft = current.startScroll - dx;
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!current || event.pointerId !== current.pointerId) return;
    drag.current = null;
    if (current.moved) {
      suppressClick.current = true;
      setDragging(false);
    }
  };

  const onClickCapture = (event: MouseEvent<HTMLDivElement>) => {
    if (!suppressClick.current) return;
    suppressClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const page = (direction: -1 | 1) => {
    const el = scroller.current;
    if (el) el.scrollBy({ left: direction * (el.clientWidth - 2 * FADE_PX), behavior: 'smooth' });
  };

  const scrollable = edges.start || edges.end;

  return (
    <div className={cn('relative min-w-0', className)} {...props}>
      <div
        ref={scroller}
        onScroll={measure}
        onFocus={onFocus}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
        className={cn(
          'relative overflow-x-auto overscroll-x-contain scrollbar-none select-none',
          scrollable && 'cursor-grab',
          dragging && 'cursor-grabbing [&_*]:cursor-grabbing',
        )}
      >
        <div ref={content} className={cn('flex w-max gap-2', contentClassName)}>
          {children}
        </div>
      </div>
      <Edge side="start" visible={edges.start} onPage={() => page(-1)} />
      <Edge side="end" visible={edges.end} onPage={() => page(1)} />
    </div>
  );
}

interface EdgeProps {
  side: 'start' | 'end';
  visible: boolean;
  onPage(): void;
}

function Edge({ side, visible, onPage }: EdgeProps) {
  const start = side === 'start';
  const Icon = start ? ChevronLeft : ChevronRight;
  return (
    <div
      aria-hidden
      className={cn(
        'pointer-events-none absolute inset-y-0 flex w-16 items-center from-background to-transparent px-1 transition-[opacity,visibility] duration-200',
        start ? 'left-0 justify-start bg-linear-to-r' : 'right-0 justify-end bg-linear-to-l',
        visible ? 'visible opacity-100' : 'invisible opacity-0',
      )}
    >
      <button
        type="button"
        tabIndex={-1}
        onClick={onPage}
        className="pointer-events-auto grid size-8 place-items-center rounded-full border bg-card text-muted-foreground shadow-sm transition-colors hover:border-primary/40 hover:text-foreground pointer-coarse:hidden"
      >
        <Icon className="size-4" />
      </button>
    </div>
  );
}
