import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Disc3, Play, Radio } from 'lucide-react';
import { contentRegistry } from '../../services/providers';
import { playerManager } from '../../services/playerManager';
import { useApp } from '../../state/AppContext';
import type { MediaItem } from '../../types/media';
import { MediaCard, TrackRow } from '../media/MediaCard';

const GENRES = ['All', 'Relax', 'Focus', 'Workout', 'Party', 'Feel good', 'Sleep', 'OPM', 'Pop', 'Rock', 'Hip-Hop', 'Jazz', 'R&B', 'Electronic', 'Classical'];
const unique = (items: MediaItem[]) => [...new Map(items.map(i => [i.id, i])).values()];

const Shelf: React.FC<{ title: string; subtitle?: string; items: MediaItem[] }> = ({ title, subtitle, items }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  if (!items.length) return null;
  return <section className="space-y-3">
    <div className="flex items-end justify-between gap-2">
      <div>{subtitle && <p className="text-xs uppercase tracking-wide jtube-muted mb-1">{subtitle}</p>}<h2 className="text-2xl sm:text-[30px] leading-tight font-bold tracking-tight">{title}</h2></div>
      <div className="flex gap-2"><button type="button" aria-label={'Previous ' + title} onClick={() => ref.current?.scrollBy({left: -ref.current.clientWidth * .8, behavior: 'smooth'})} className="rounded-full border jtube-surface p-2"><ChevronLeft className="w-4 h-4"/></button><button type="button" aria-label={'Next ' + title} onClick={() => ref.current?.scrollBy({left: ref.current.clientWidth * .8, behavior: 'smooth'})} className="rounded-full border jtube-surface p-2"><ChevronRight className="w-4 h-4"/></button></div>
    </div>
    <div ref={ref} className="jtube-music-shelf">{items.map(item => <MediaCard key={item.id} item={item} queueContext={items} compact />)}</div>
  </section>;
};

export const MusicHomeView: React.FC = () => {
  const { route, navigate, settings, liked, history, playlists, showToast } = useApp();
  const [genre, setGenre] = useState('All');
  const [tracks, setTracks] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const explore = route.name === 'explore';
  useEffect(() => {
    let active = true;
    setLoading(true);
    const request = genre === 'All' ? contentRegistry.getMusicHome('All', settings) :
      contentRegistry.search(genre + ' music', 'music', settings).then(r => r.items);
    request.then(items => { if (active) setTracks(unique(items)); }).catch(() => { if(active) setTracks([]); }).finally(() => { if(active) setLoading(false); });
    return () => { active = false; };
  }, [genre, settings, retry]);
  const recent = unique(history.map(h => h.item)).slice(0, 12);
  const favorites = unique(liked).slice(0, 12);
  const quick = unique([...recent, ...tracks, ...favorites]).slice(0, 12);
  const radio = async (query: string) => {
    showToast('Finding your radio mix…');
    try {
      const { items } = await contentRegistry.search(query, 'music', settings);
      const queue = unique(items);
      if (!queue.length) { showToast('No radio tracks available. Try another mood.'); return; }
      await playerManager.playItem(queue[0], { queue, queueIndex: 0, preferredMode: 'audio' });
    } catch { showToast('Could not start radio. Try again.'); }
  };
  return <div className="space-y-9 sm:space-y-12 pb-8">
    <div className="flex gap-2 overflow-x-auto pb-2" aria-label="Music moods">
      {GENRES.map(g => <button key={g} type="button" aria-pressed={genre === g} className="jtube-chip" onClick={() => setGenre(g)}>{g}</button>)}
    </div>
    {explore && <section className="space-y-4"><div className="flex items-center justify-between"><h1 className="text-3xl font-bold">Explore</h1><button type="button" className="jtube-chip" onClick={()=>navigate('videos')}>Browse videos</button></div><div className="grid grid-cols-1 sm:grid-cols-3 gap-3">{[{label:'Recent music',query:'new music releases'},{label:'Popular music',query:'top music hits'},{label:'Moods & genres',query:'chill music'}].map(x => <button key={x.label} type="button" onClick={() => navigate('search',{q:x.query,kind:'music'})} className="jtube-surface-2 rounded-xl flex items-center gap-3 px-5 py-5 text-lg font-semibold"><Disc3 className="w-6 h-6"/>{x.label}</button>)}</div></section>}
    {!explore && <section className="space-y-4">
      <div className="flex items-end justify-between gap-3"><div><p className="jtube-muted uppercase text-xs tracking-wide mb-1">Start listening</p><h1 className="text-3xl sm:text-4xl font-bold tracking-tight">Quick picks</h1></div>{quick.length > 0 && <button type="button" onClick={() => playerManager.playItem(quick[0], {queue:quick,queueIndex:0,preferredMode:'audio'})} className="jtube-play-button rounded-full px-4 py-2 text-sm font-semibold flex gap-2 items-center"><Play className="w-4 h-4" fill="currentColor"/> Play all</button>}</div>
      {quick.length ? <div className="jtube-quick-grid">{quick.map(item => <TrackRow key={item.id} item={item} queueContext={quick}/>)}</div> : loading ? <div className="jtube-quick-grid">{Array.from({length:8},(_,i)=><div key={i} className="h-14 rounded-lg jtube-surface animate-pulse"/>)}</div> : <div className="jtube-surface rounded-xl p-5 text-sm jtube-muted">No tracks available right now. Search for a song or try again. <button type="button" onClick={()=>setRetry(x=>x+1)} className="underline ml-2">Retry</button></div>}
    </section>}
    <Shelf title="Listen again" items={recent}/>
    {playlists.length > 0 && <section className="space-y-3"><h2 className="text-2xl sm:text-[30px] font-bold">Your playlists</h2><div className="jtube-music-shelf">{playlists.map(p=><button key={p.id} type="button" onClick={()=>navigate('library',{tab:'playlists',id:p.id})} className="text-left"><div className="aspect-square rounded-lg jtube-surface-2 overflow-hidden flex items-center justify-center">{p.items[0]?.thumbnail?<img src={p.items[0].thumbnail} alt="" className="w-full h-full object-cover"/>:<Disc3 className="w-12 h-12 jtube-muted"/>}</div><div className="font-semibold mt-2 truncate">{p.name}</div><div className="jtube-muted text-sm">{p.items.length} tracks</div></button>)}</div></section>}
    <Shelf title={genre === 'All' ? 'Trending music' : genre + ' music'} subtitle={explore?'Discover new music':'Discover something new'} items={tracks}/>
    {!tracks.length && !loading && explore && <button type="button" className="jtube-chip" onClick={()=>setRetry(x=>x+1)}>Retry discovery</button>}
    {loading && !tracks.length && <div className="jtube-music-shelf">{Array.from({length:6},(_,i)=><div key={i} className="aspect-square rounded-lg jtube-surface animate-pulse"/>)}</div>}
    <Shelf title="Your favorites" items={favorites}/>
    <section className="space-y-4"><h2 className="text-2xl sm:text-[30px] font-bold">Moods & moments</h2><div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{['Relax','Focus','Workout','Party','Feel good','Sleep','OPM','Throwback'].map((g,i)=><button key={g} type="button" onClick={()=>radio(g+' music')} className="jtube-surface-2 rounded-lg px-4 py-5 flex gap-3 items-center text-left font-semibold border-l-4" style={{borderLeftColor:['#5ca6a3','#c68af0','#f0a14e','#e45c72'][i%4]}}><Radio className="w-5 h-5 jtube-muted"/>{g}</button>)}</div></section>
  </div>;
};
