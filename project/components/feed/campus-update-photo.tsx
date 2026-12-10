'use client';

/* eslint-disable @next/next/no-img-element -- the API may return 204 when no licensed story photo exists; native onError drives the branded fallback. */

import { useEffect, useRef, useState } from 'react';
import type { FeedItem } from '@/lib/ai/newsroom';
import { updateCategory } from '@/lib/ai/update-copy';

let activePhotoLoads = 0;
const photoLoadQueue: Array<() => void> = [];
function withPhotoSlot(task: () => Promise<void>) {
  return new Promise<void>((resolve, reject) => {
    const run = () => {
      activePhotoLoads += 1;
      task().then(resolve, reject).finally(() => {
        activePhotoLoads -= 1;
        photoLoadQueue.shift()?.();
      });
    };
    if (activePhotoLoads < 2) run();
    else photoLoadQueue.push(run);
  });
}

type PhotoResult = { id: string; url?: string; failed?: boolean };

export function CampusUpdatePhoto({ item, priority = false }: {
  item: Pick<FeedItem, 'id' | 'title' | 'source_id' | 'source_kind' | 'source_label' | 'category'>; priority?: boolean; sizes: string;
}) {
  const [started, setStarted] = useState(priority);
  const [result, setResult] = useState<PhotoResult | null>(null);
  const container = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (priority || !container.current) { setStarted(true); return; }
    if (!('IntersectionObserver' in window)) { setStarted(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setStarted(true);
        observer.disconnect();
      }
    }, { rootMargin: '500px 0px' });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, [item.id, priority]);

  useEffect(() => {
    if (!started) return;
    const controller = new AbortController();
    let objectUrl: string | null = null;
    let disposed = false;
    const markUnavailable = () => { if (!disposed) setResult({ id: item.id, failed: true }); };
    setResult({ id: item.id });

    void withPhotoSlot(async () => {
      const endpoint = '/api/campus-feed/alert-card?id=' + encodeURIComponent(item.id) + '&format=photo';
      for (let attempt = 0; attempt < 5 && !controller.signal.aborted; attempt += 1) {
        try {
          const response = await fetch(endpoint, { signal: controller.signal, cache: 'no-store' });
          if (response.status === 204 || response.status === 404 || response.status === 422) { markUnavailable(); return; }
          if (response.status === 429 || response.status >= 500) {
            if (attempt === 4) break;
            const retryAfter = Number(response.headers.get('Retry-After'));
            await new Promise(resolve => window.setTimeout(resolve,
              Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(retryAfter * 1000, 8000) : Math.min(600 * (2 ** attempt), 8000)));
            continue;
          }
          if (!response.ok || !response.headers.get('Content-Type')?.startsWith('image/')) { markUnavailable(); return; }
          const blob = await response.blob();
          if (!blob.size || controller.signal.aborted) { markUnavailable(); return; }
          objectUrl = URL.createObjectURL(blob);
          if (!disposed) setResult({ id: item.id, url: objectUrl });
          return;
        } catch {
          if (controller.signal.aborted) return;
          if (attempt < 4) await new Promise(resolve => window.setTimeout(resolve, Math.min(600 * (2 ** attempt), 8000)));
        }
      }
      markUnavailable();
    }).catch(markUnavailable);

    return () => {
      disposed = true;
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [item.id, started]);

  const current = result?.id === item.id ? result : null;
  return <div ref={container} className="relative aspect-[2/1] overflow-hidden bg-muted">
    {!current?.url && <span className="newsroom-artwork-mark absolute inset-0 flex flex-col justify-center overflow-hidden p-5 sm:p-10">
      <span aria-hidden="true" className="pointer-events-none absolute -right-5 -top-16 select-none font-black leading-none text-white/[0.07]" style={{ fontSize: 'clamp(12rem, 35vw, 26rem)' }}>U</span>
      <span className="relative text-xs font-bold uppercase tracking-[0.2em] text-emerald-200">UniEco Ghana <span className="px-1 text-white/50">·</span> {updateCategory(item.category)}</span>
      <span className="newsroom-headline relative mt-3 max-w-[92%] text-2xl text-white sm:text-4xl">{item.title}</span>
      <span className="relative mt-3 text-sm font-semibold text-emerald-100/80 sm:text-base">{item.source_label}</span>
    </span>}
    {current?.url && <img src={current.url} alt={'Story visual for: ' + item.title} loading="eager" fetchPriority={priority ? 'high' : 'auto'}
      decoding="async" className="absolute inset-0 h-full w-full object-cover" onError={() => setResult({ id: item.id, failed: true })} />}
  </div>;
}
