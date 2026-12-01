"use client";
import { useEffect, useRef } from 'react';
import { useLocalStorage } from '@/hooks/useLocalStorage';
import type { DirectSnapshot } from '@/lib/direct/types';

export const DIRECT_NOTIFY_KEY = 'jobSearchBuilder.directNotify.v1';

/** Notifies about new unviewed matches while a vacancy view is mounted. The first snapshot only sets the baseline. */
export function useDirectNotifier(data: DirectSnapshot | null | undefined): [boolean, (v: boolean) => void] {
 const notified=useRef<Set<string>|null>(null);
 const [enabled,setEnabled]=useLocalStorage<boolean>(DIRECT_NOTIFY_KEY,false);
 useEffect(()=>{
  if(!data)return;
  const fresh=data.jobs.filter(j=>j.isNew&&!j.viewed&&!j.closed&&j.match.kind==='match');
  if(notified.current===null){notified.current=new Set(fresh.map(j=>j.id));return;}
  const added=fresh.filter(j=>!notified.current!.has(j.id));
  for(const job of fresh)notified.current.add(job.id);
  if(enabled&&added.length&&typeof Notification!=='undefined'&&Notification.permission==='granted'){const n=new Notification(`Нові вакансії: ${added.length}`,{body:added.slice(0,3).map(j=>`${j.company}: ${j.title}`).join('\n'),tag:'direct-watch'});n.onclick=()=>{window.focus();n.close();};}
 },[data,enabled]);
 return [enabled,setEnabled];
}
