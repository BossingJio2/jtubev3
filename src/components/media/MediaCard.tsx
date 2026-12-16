import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Bookmark, Heart, ListPlus, MoreVertical, Play, Radio, Share2, SkipForward } from 'lucide-react';
import { playerManager } from '../../services/playerManager';
import { contentRegistry } from '../../services/providers';
import { useApp } from '../../state/AppContext';
import type { MediaItem } from '../../types/media';
import { formatDuration } from '../../utils/format';

interface MediaCardProps { item: MediaItem; queueContext?: MediaItem[]; compact?: boolean; }
function useTrackPlay(item: MediaItem, queueContext: MediaItem[] | undefined, music: boolean) {
  const { navigate, player } = useApp();
  return () => {
    if (player.currentItem?.id === item.id) { playerManager.togglePlayPause(); return; }
    const queue = queueContext?.length ? queueContext : [item];
    playerManager.playItem(item, {queue, queueIndex: Math.max(0,queue.findIndex(q=>q.id===item.id)), preferredMode: music || item.kind !== 'video' ? 'audio':'video'});
    if (!music && item.kind === 'video') navigate('watch',{v:item.id});
  };
}
const TrackMenu: React.FC<{item:MediaItem}> = ({item}) => {
  const { liked, watchLater, toggleLike, toggleWatchLater, setPlaylistPickerItem, setShareItem, showToast, settings, setNowPlayingOpen } = useApp();
  const [open,setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    if(!open) return;
    const close=(e:PointerEvent)=>{if(!ref.current?.contains(e.target as Node)) setOpen(false);};
    const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};
    document.addEventListener('pointerdown',close); document.addEventListener('keydown',esc);
    return()=>{document.removeEventListener('pointerdown',close);document.removeEventListener('keydown',esc);};
  },[open]);
  const actions = [
    {label:'Play next',icon:SkipForward,run:()=>{playerManager.addToQueue(item,true);showToast('Added to play next');}},
    {label:'Add to queue',icon:ListPlus,run:()=>{playerManager.addToQueue(item);showToast('Added to queue');}},
    {label:'Start radio',icon:Radio,run:async()=>{try{const related=await contentRegistry.getRelated(item,settings);const queue=[item,...related.filter(x=>x.id!==item.id)];await playerManager.playItem(item,{queue,queueIndex:0,preferredMode:'audio'});}catch{showToast('Radio unavailable');}}},
    {label:'Save to playlist',icon:ListPlus,run:()=>{setNowPlayingOpen(false);setPlaylistPickerItem(item);}},
    {label:liked.some(x=>x.id===item.id)?'Remove from liked':'Like',icon:Heart,run:()=>toggleLike(item)},
    {label:watchLater.some(x=>x.id===item.id)?'Remove from saved':'Watch later',icon:Bookmark,run:()=>toggleWatchLater(item)},
    {label:'Share',icon:Share2,run:()=>{setNowPlayingOpen(false);setShareItem(item);}}
  ];
  return <div ref={ref} className="relative shrink-0">
    <button type="button" aria-label={'More options for '+item.title} aria-expanded={open} onClick={()=>setOpen(!open)} className="p-2 rounded-full hover:bg-white/10"><MoreVertical className="w-5 h-5"/></button>
    {open && <div className="fixed inset-0 z-[70] bg-black/35 flex items-end sm:items-center justify-center p-3" onClick={()=>setOpen(false)}>
      <div role="dialog" aria-label={'Options for '+item.title} onClick={e=>e.stopPropagation()} className="jtube-surface-2 rounded-xl p-2 w-full max-w-xs shadow-2xl border"><p className="font-semibold text-sm truncate px-3 py-2">{item.title}</p>{actions.map(({label,icon:Icon,run})=><button key={label} type="button" onClick={()=>{setOpen(false);void run();}} className="flex items-center gap-3 w-full text-left p-3 rounded-lg text-sm hover:bg-white/10"><Icon className="w-5 h-5"/>{label}</button>)}</div>
    </div>}
  </div>;
};
const Artwork: React.FC<{item:MediaItem;onPlay:()=>void;className:string}> = ({item,onPlay,className}) => <button type="button" onClick={onPlay} aria-label={'Play '+item.title} className={'group/art relative block overflow-hidden rounded-lg jtube-surface-2 '+className}>
  {item.thumbnail ? <img src={item.thumbnail} alt="" loading="lazy" className="w-full h-full object-cover"/> : <span className="w-full h-full grid place-items-center"><AudioLines className="w-8 h-8 jtube-muted"/></span>}
  <span className="absolute inset-0 grid place-items-center bg-black/40 opacity-0 group-hover/art:opacity-100 group-focus-visible/art:opacity-100 transition"><Play className="w-6 h-6 text-white" fill="currentColor"/></span>
</button>;
export const TrackRow: React.FC<MediaCardProps> = ({item,queueContext}) => {
  const play = useTrackPlay(item,queueContext,true);
  const {player,navigate}=useApp();
  return <div className="jtube-track flex items-center gap-3 rounded-md py-1.5 min-w-0">
    <Artwork item={item} onPlay={play} className="w-12 h-12 shrink-0"/>
    <div className="min-w-0 flex-1"><button type="button" onClick={play} className={'block w-full text-left truncate font-medium text-sm '+(player.currentItem?.id===item.id?'jtube-accent-text':'')}>{item.title}</button><div className="text-xs jtube-muted truncate">{item.channelId?<button type="button" onClick={()=>navigate('channel',{id:item.channelId,name:item.artistOrChannel})} className="hover:underline">{item.artistOrChannel}</button>:item.artistOrChannel} {item.duration>0?' · '+formatDuration(item.duration):''}</div></div>
    <TrackMenu item={item}/>
  </div>;
};
export const MediaCard: React.FC<MediaCardProps> = ({item,queueContext,compact=false}) => {
  const play = useTrackPlay(item,queueContext,compact);
  const {navigate}=useApp();
  return <article className="min-w-0 group">
    <Artwork item={item} onPlay={play} className={'w-full '+(compact?'aspect-square':'aspect-video')}/>
    <div className="flex items-start gap-1 pt-2.5">
      <div className="min-w-0 flex-1"><button type="button" onClick={play} className="text-sm font-semibold line-clamp-2 text-left leading-snug hover:underline">{item.title}</button><div className="jtube-muted text-xs mt-1 truncate">{item.channelId?<button type="button" onClick={()=>navigate('channel',{id:item.channelId,name:item.artistOrChannel})} className="hover:underline">{item.artistOrChannel}</button>:item.artistOrChannel}{item.duration>0?' · '+formatDuration(item.duration):''}</div></div>
      <TrackMenu item={item}/>
    </div>
  </article>;
};
