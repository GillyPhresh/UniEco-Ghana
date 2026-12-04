'use client';
import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

function useSession() {
  const player = useRef<HTMLVideoElement | null>(null);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(false);
  return useMemo(() => ({ player, muted, setMuted, paused, setPaused }), [muted, paused]);
}
const Session = createContext<ReturnType<typeof useSession> | null>(null);

export function FeedPlaybackSession({ children }: { children: ReactNode }) {
  const session = useSession();
  return <Session.Provider value={session}>{children}</Session.Provider>;
}
export function useFeedPlayback() {
  const shared = useContext(Session);
  const standalone = useSession();
  return shared ?? standalone;
}
