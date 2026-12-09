'use client';
import {useQuery} from '@tanstack/react-query';
import {useAuth} from '@/lib/auth/auth-context';
import {registrationReminderRole} from '@/lib/auth/registration-access';
import {getHeaderUnreadCounts} from '@/lib/data/header-unread';
import {navigationSection} from '@/lib/notifications/sections';

export function SectionBadge({href}:{href:string}){
  const {user,registrationAccess}=useAuth();
  const reminders=Boolean(registrationReminderRole(registrationAccess));
  const section=navigationSection(href);
  const {data}=useQuery({queryKey:['communication-unread',user?.id,reminders],
    queryFn:()=>getHeaderUnreadCounts(user!.id,reminders),enabled:Boolean(user&&section),staleTime:5000});
  const count=user && section ? data?.[section]??0 : 0;
  return count>0?<span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{count>99?'99+':count}<span className="sr-only"> unread alerts</span></span>:null;
}
