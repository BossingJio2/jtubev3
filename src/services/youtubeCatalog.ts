import type { MediaItem } from '../types/media';
import { apiCache } from './cache';
import { sanitizeMediaText, sanitizeExternalUrl } from './privacyFilter';
import { fetchJsonWithTimeout } from './providers/types';

export interface CatalogEntry { id: string; title: string; creator: string; thumbnail: string; kind: 'playlists' | 'artists'; }
interface Snippet { title?: string; channelTitle?: string; videoOwnerChannelTitle?: string; videoOwnerChannelId?: string; resourceId?: {videoId?:string}; thumbnails?: {high?:{url:string};medium?:{url:string};default?:{url:string}}; }
interface SearchEntry { id: {playlistId?:string;channelId?:string}; snippet:Snippet; }
export function extractPlaylistId(input:string):string|null {
  try {const u=new URL(input.trim()); if(!['http:','https:'].includes(u.protocol)||!(u.hostname==='youtube.com'||u.hostname.endsWith('.youtube.com')||u.hostname==='youtu.be'))return null;
    const id=u.searchParams.get('list');return id&&/^[A-Za-z0-9_-]{10,100}$/.test(id)?id:null;
  } catch {return null;}
}
function art(s:Snippet):string { return sanitizeExternalUrl(s.thumbnails?.high?.url||s.thumbnails?.medium?.url||s.thumbnails?.default?.url); }
function call<T>(method:string, key:string, params:Record<string,string>):Promise<T> {
  if(!key.trim()) return Promise.reject(new Error('Add a YouTube Data API key in Settings.'));
  return fetchJsonWithTimeout<T>('https://www.googleapis.com/youtube/v3/'+method+'?'+new URLSearchParams({...params,key}),8000);
}
export async function searchCatalog(query:string, kind:CatalogEntry['kind'], key:string):Promise<CatalogEntry[]> {
  if(!query.trim())return [];
  if(kind==='playlists'&&extractPlaylistId(query)){
    const id=extractPlaylistId(query)!;
    const result=await call<{items?:Array<{id:string;snippet:Snippet}>}>('playlists',key,{part:'snippet',id});
    return (result.items||[]).map(x=>({id:x.id,title:sanitizeMediaText(x.snippet.title,180),creator:sanitizeMediaText(x.snippet.channelTitle,120),thumbnail:art(x.snippet),kind}));
  }
  return apiCache.dedupe('catalog:'+kind+':'+query+':'+key, 180000,async()=>{
    const result=await call<{items?:SearchEntry[]}>('search',key,{part:'snippet',type:kind==='artists'?'channel':'playlist',q:query,maxResults:'20'});
    return (result.items||[]).flatMap(x=>{
      const id=kind==='artists'?x.id.channelId:x.id.playlistId;
      return id?[{id,title:sanitizeMediaText(x.snippet.title,180),creator:sanitizeMediaText(x.snippet.channelTitle,120),thumbnail:art(x.snippet),kind}]:[];
    });
  });
}
export async function getPublicPlaylist(id:string,key:string):Promise<MediaItem[]> {
  if(!/^[A-Za-z0-9_-]{10,100}$/.test(id))return [];
  const tracks:MediaItem[]=[];let token='';const seen=new Set<string>();
  for(let page=0;page<4;page++){
    const result=await call<{items?:Array<{snippet:Snippet;contentDetails?:{videoId?:string}}>;nextPageToken?:string}>('playlistItems',key,{part:'snippet,contentDetails',playlistId:id,maxResults:'50',...(token?{pageToken:token}:{})});
    for(const entry of result.items||[]){
      const s=entry.snippet;const vid=entry.contentDetails?.videoId||s.resourceId?.videoId||'';
      if(!/^[A-Za-z0-9_-]{11}$/.test(vid)||seen.has(vid)||!s.title||/^(private video|deleted video)$/i.test(s.title))continue;
      seen.add(vid);tracks.push({id:'youtube:'+vid,provider:'youtube',providerId:vid,youtubeId:vid,kind:'music',title:sanitizeMediaText(s.title,180),artistOrChannel:sanitizeMediaText(s.videoOwnerChannelTitle||s.channelTitle,120),channelId:s.videoOwnerChannelId?'youtube:'+s.videoOwnerChannelId:undefined,duration:0,thumbnail:art(s)||'https://i.ytimg.com/vi/'+vid+'/hqdefault.jpg',externalUrl:'https://www.youtube.com/watch?v='+vid,supportsWebAudioDsp:false,supportsTrueAudioOnly:false});
    }
    token=result.nextPageToken||'';if(!token)break;
  }
  return tracks;
}
