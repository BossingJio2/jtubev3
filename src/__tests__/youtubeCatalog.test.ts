import {describe,it,expect} from 'vitest';
import {extractPlaylistId} from '../services/youtubeCatalog';
describe('YouTube playlist URLs',()=>{
 it('accepts YouTube Music and standard playlist URLs',()=>{expect(extractPlaylistId('https://music.youtube.com/playlist?list=PL1234567890')).toBe('PL1234567890');expect(extractPlaylistId('https://www.youtube.com/watch?v=aaaaaaaaaaa&list=PL1234567890')).toBe('PL1234567890');});
 it('rejects lookalike domains and non-playlist links',()=>{expect(extractPlaylistId('https://youtube.com.example.com/playlist?list=PL1234567890')).toBeNull();expect(extractPlaylistId('https://www.youtube.com/watch?v=aaaaaaaaaaa')).toBeNull();});
});
