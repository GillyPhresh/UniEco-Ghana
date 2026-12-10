'use client';

/* eslint-disable @next/next/no-img-element -- the API may return 204 when no licensed story photo exists; native onError drives the branded fallback. */

import { useState } from 'react';
import type { FeedItem } from '@/lib/ai/newsroom';
import { updateCategory } from '@/lib/ai/update-copy';

export function CampusUpdatePhoto({ item, priority = false }: {
  item: Pick<FeedItem, 'id' | 'title' | 'source_id' | 'source_kind' | 'source_label' | 'category'>; priority?: boolean; sizes: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const fallback = failed === item.id;
  const src = fallback ? null
    : '/api/campus-feed/alert-card?id=' + encodeURIComponent(item.id) + '&format=photo';
  return <div className="relative aspect-[2/1] overflow-hidden bg-muted">
    {src ? <img src={src} alt={'Story visual for: ' + item.title} loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'} decoding="async" className="absolute inset-0 h-full w-full object-cover"
      onError={() => setFailed(item.id)} /> : <span className="newsroom-artwork-mark absolute inset-0 flex flex-col justify-center overflow-hidden p-5 sm:p-10">
      <span aria-hidden="true" className="pointer-events-none absolute -right-5 -top-16 select-none font-black leading-none text-white/[0.07]" style={{ fontSize: 'clamp(12rem, 35vw, 26rem)' }}>U</span>
      <span className="relative text-xs font-bold uppercase tracking-[0.2em] text-emerald-200">UniEco Ghana <span className="px-1 text-white/50">·</span> {updateCategory(item.category)}</span>
      <span className="newsroom-headline relative mt-3 max-w-[92%] text-2xl text-white sm:text-4xl">{item.title}</span>
      <span className="relative mt-3 text-sm font-semibold text-emerald-100/80 sm:text-base">{item.source_label}</span>
    </span>}
  </div>;
}
