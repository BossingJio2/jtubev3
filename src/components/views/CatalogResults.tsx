import React,{useEffect,useState} from 'react';
import { Play, ListPlus, Disc3 } from 'lucide-react';
import { searchCatalog,getPublicPlaylist,type CatalogEntry } from '../../services/youtubeCatalog';
import { playerManager } from '../../services/playerManager';
import { useApp } from '../../state/AppContext';

export const CatalogResults:React.FC<{query:string;kind:CatalogEntry['kind']}> = ({query,kind})=>{
  const {settings,navigate,createPlaylist,showToast}=useApp();
  const [entries,setEntries]=useState<CatalogEntry[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState('');
  const [error,setError]=useState('');
  useEffect(()=>{let active=true;setLoading(true);setError('');setEntries([]);
    searchCatalog(query,kind,settings.youtubeApiKey).then(x=>{if(active)setEntries(x);}).catch(e=>{if(active)setError(e instanceof Error?e.message:'Search unavailable');}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[query,kind,settings.youtubeApiKey]);
  const open=async(entry:CatalogEntry,save:boolean)=>{
    setBusy(entry.id);
    try {const items=await getPublicPlaylist(entry.id,settings.youtubeApiKey);if(!items.length){showToast('No public tracks found.');return;}
      if(save){const pl=await createPlaylist(entry.title,'Imported public YouTube playlist',items);navigate('library',{tab:'playlists',id:pl.id});}
      else await playerManager.playItem(items[0],{queue:items,queueIndex:0,preferredMode:'audio'});
    }catch(e){showToast(e instanceof Error?e.message:'Playlist unavailable');}finally{setBusy('');}
  };
  if(loading)return <p className="jtube-muted py-8">Searching YouTube…</p>;
  if(error)return <div className="jtube-surface rounded-xl p-5 space-y-3"><p>{error}</p><button type="button" onClick={()=>navigate('settings')} className="jtube-chip">Open Settings</button></div>;
  if(!entries.length)return <p className="jtube-muted py-8">No public results found.</p>;
  return <div className="space-y-2 max-w-4xl">{entries.map(e=><div key={e.id} className="jtube-track rounded-lg flex items-center gap-3 p-2">
    {e.thumbnail?<img src={e.thumbnail} alt="" className={'w-16 h-16 object-cover shrink-0 '+(kind==='artists'?'rounded-full':'rounded-lg')}/>:<Disc3 className="w-12 h-12 shrink-0 jtube-muted"/>}
    <div className="min-w-0 flex-1"><div className="font-semibold truncate">{e.title}</div><div className="text-xs jtube-muted truncate">{kind==='artists'?'YouTube channel / artist':e.creator+' · Public playlist'}</div></div>
    {kind==='artists'?<button type="button" className="jtube-chip" onClick={()=>navigate('channel',{id:'youtube:'+e.id,name:e.title})}>Open</button>:<><button type="button" disabled={!!busy} aria-label={'Play '+e.title} className="p-3 jtube-play-button rounded-full" onClick={()=>void open(e,false)}><Play className="w-4 h-4"/></button><button type="button" disabled={!!busy} aria-label={'Save '+e.title} className="p-3 rounded-full jtube-surface-2" onClick={()=>void open(e,true)}><ListPlus className="w-4 h-4"/></button></>}
    {busy===e.id&&<span role="status" className="text-xs jtube-muted">Loading…</span>}
  </div>)}</div>;
};
