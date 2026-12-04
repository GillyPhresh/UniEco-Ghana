'use client';
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { isBrowsePath, pullDistance, releaseDistance } from '@/lib/mobile-pull';

export function PullToRefresh({ onRefresh }: { onRefresh?: () => Promise<void> }) {
  const path = usePathname();
  const action = useRef(onRefresh);
  useEffect(() => { action.current = onRefresh; }, [onRefresh]);
  const enabled = onRefresh ? path === '/' : isBrowsePath(path || '');
  const [label, setLabel] = useState('');
  useEffect(() => {
    setLabel('');
    if (!enabled || navigator.maxTouchPoints < 1) return;
    const root = document.documentElement;
    root.classList.add('unieco-pull-enabled');
    let origin: { x: number; y: number } | null = null;
    let ready = false, busy = false, active = true;
    const reset = () => { origin = null; ready = false; document.removeEventListener('touchmove', move); if (!busy) setLabel(''); };
    function move(e: TouchEvent) {
      if (!origin || e.touches.length !== 1 || window.scrollY > 1 || !e.cancelable) return reset();
      const t = e.touches[0], d = pullDistance(t.clientX-origin.x,t.clientY-origin.y);
      if (d === null) return reset();
      ready = d >= releaseDistance;
      if (d > 0) e.preventDefault();
      setLabel(ready ? 'Release to refresh' : d > 12 ? 'Pull to refresh' : '');
    }
    function start(e: TouchEvent) {
      reset();
      if (busy || e.touches.length !== 1 || window.scrollY > 1 || (window.visualViewport?.scale ?? 1) > 1 ||
        !(e.target instanceof Element) || document.querySelector('[role="dialog"], dialog[open], [role="menu"]') ||
        e.target.closest('input, select, textarea, [contenteditable="true"], video, [role="slider"]')) return;
      for (let el: Element | null = e.target; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return;
      }
      const t = e.touches[0]; origin = { x:t.clientX, y:t.clientY };
      document.addEventListener('touchmove', move, { passive:false });
    }
    async function end(e: TouchEvent) {
      const fire = ready && origin && !busy && !e.touches.length && window.scrollY <= 1;
      reset();
      if (!fire) return;
      busy = true; setLabel('Refreshing…');
      try { if (action.current) await action.current(); else window.location.reload(); }
      finally { busy = false; if (active) setLabel(''); }
    }
    document.addEventListener('touchstart', start, { passive:true });
    document.addEventListener('touchend', end);
    document.addEventListener('touchcancel', reset);
    return () => {
      root.classList.remove('unieco-pull-enabled');
      active = false; document.removeEventListener('touchstart', start); document.removeEventListener('touchmove', move);
      document.removeEventListener('touchend', end); document.removeEventListener('touchcancel', reset);
    };
  }, [enabled, path]);
  return label ? <div role="status" className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+3.75rem)] z-50 flex justify-center">
    <span className="flex items-center gap-2 rounded-full border bg-card px-4 py-2 text-sm font-medium text-foreground shadow-md"><RefreshCw aria-hidden="true" className={`size-4 text-primary ${label === 'Refreshing…' ? 'motion-safe:animate-spin' : ''}`} />{label}</span>
  </div> : null;
}
