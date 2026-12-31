import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

interface IndicatorState {
  x: number;
  w: number;
  ready: boolean;
  animate: boolean;
}

const BASE_WIDTH = 100;

export function useSlidingIndicator<T extends string>(activeKey: T, deps: unknown[] = []) {
  const itemRefs = useRef<Map<string, HTMLElement>>(new Map());
  const mountedRef = useRef(false);
  const [state, setState] = useState<IndicatorState>({
    x: 0,
    w: 0,
    ready: false,
    animate: false,
  });

  const setItemRef = useCallback((key: T) => {
    return (el: HTMLElement | null) => {
      if (el) {
        itemRefs.current.set(key, el);
      } else {
        itemRefs.current.delete(key);
      }
    };
  }, []);

  const measure = useCallback(
    (animate: boolean) => {
      const el = itemRefs.current.get(activeKey);
      if (!el) return;
      const x = el.offsetLeft;
      const w = el.offsetWidth;
      setState((prev) => {
        if (prev.ready && prev.x === x && prev.w === w && prev.animate === animate) {
          return prev;
        }
        return { x, w, ready: true, animate };
      });
    },
    [activeKey]
  );

  useLayoutEffect(() => {
    measure(mountedRef.current);
    mountedRef.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeKey, measure, ...deps]);

  useEffect(() => {
    const onResize = () => measure(false);
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, [measure]);

  const indicatorStyle: React.CSSProperties = {
    width: `${BASE_WIDTH}px`,
    transformOrigin: '0 0',
    transform: `translate3d(${state.x}px, 0, 0) scaleX(${state.w / BASE_WIDTH})`,
    opacity: state.ready ? 1 : 0,
    transition: state.animate ? 'transform 200ms cubic-bezier(0.2, 0, 0, 1)' : 'none',
    willChange: 'transform',
  };

  return { setItemRef, indicatorStyle };
}
