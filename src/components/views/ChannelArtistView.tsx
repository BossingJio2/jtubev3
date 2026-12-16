import React, { useEffect, useState } from 'react';
import { CheckCircle2, Play, UserCheck, UserPlus } from 'lucide-react';
import { contentRegistry } from '../../services/providers';
import { fetchArtistBio } from '../../services/providers/itunes';
import { playerManager } from '../../services/playerManager';
import { useApp } from '../../state/AppContext';
import type { ChannelOrArtistProfile } from '../../types/media';
import { formatCompactNumber } from '../../utils/format';
import { MediaCard } from '../media/MediaCard';

export const ChannelArtistView: React.FC = () => {
  const { route, settings, subscriptions, toggleSubscription } = useApp();
  const id = route.params.get('id') || '';
  const fallbackName = route.params.get('name') || 'Creator';

  const [profile, setProfile] = useState<ChannelOrArtistProfile | null>(null);
  const [bio, setBio] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      contentRegistry.getProfile(id, settings),
      fetchArtistBio(fallbackName),
    ])
      .then(async ([prof, wiki]) => {
        if (!active) return;
        if (prof) {
          setProfile(prof);
        } else {
          // Fallback search by creator name so channel/artist pages always show real catalog items
          const searchRes = await contentRegistry.search(fallbackName, 'all', settings);
          if (!active) return;
          setProfile({
            id,
            provider: id.startsWith('audius:') ? 'audius' : 'youtube',
            providerId: id,
            name: fallbackName,
            avatar: searchRes.items[0]?.thumbnail || '',
            items: searchRes.items,
          });
        }
        setBio(wiki?.summary || null);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, fallbackName, settings]);

  const isFollowing = subscriptions.some((s) => s.id === id);

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-44 rounded-3xl bg-white/10" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="h-52 rounded-2xl bg-white/10" />
          ))}
        </div>
      </div>
    );
  }

  if (!profile) return null;

  return (
    <div className="space-y-6 pb-8">
      <section className="rounded-3xl jtube-surface border overflow-hidden">
        {profile.banner && (
          <div className="h-36 sm:h-48 w-full overflow-hidden">
            <img src={profile.banner} alt="" className="w-full h-full object-cover" />
          </div>
        )}
        <div className="p-5 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {profile.avatar ? (
              <img src={profile.avatar} alt={profile.name} className="w-16 h-16 sm:w-20 sm:h-20 rounded-full object-cover border-2 border-white/20" />
            ) : (
              <div className="w-16 h-16 rounded-full jtube-accent-bg" />
            )}
            <div>
              <h1 className="text-2xl font-extrabold flex items-center gap-2">
                {profile.name}
                {profile.verified && <CheckCircle2 className="w-5 h-5 text-sky-400" />}
              </h1>
              <div className="text-xs jtube-muted mt-0.5 flex gap-3">
                <span className="capitalize">{profile.provider}</span>
                {profile.subscribersOrFollowers ? (
                  <span>{formatCompactNumber(profile.subscribersOrFollowers)} followers</span>
                ) : null}
                <span>{profile.items.length} items loaded</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {profile.items.length > 0 && (
              <button
                type="button"
                onClick={() => playerManager.playItem(profile.items[0], { queue: profile.items, queueIndex: 0 })}
                className="px-4 py-2 rounded-full jtube-surface-2 border text-xs font-semibold flex items-center gap-1.5 hover:bg-white/10"
              >
                <Play className="w-3.5 h-3.5" fill="currentColor" /> Play All
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                toggleSubscription({
                  id: profile.id,
                  provider: profile.provider,
                  providerId: profile.providerId,
                  name: profile.name,
                  avatar: profile.avatar,
                  verified: profile.verified,
                })
              }
              className={`px-4 py-2 rounded-full text-xs font-semibold flex items-center gap-1.5 ${
                isFollowing ? 'jtube-surface-2 border' : 'jtube-accent-bg text-white'
              }`}
            >
              {isFollowing ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
              {isFollowing ? 'Following' : 'Follow'}
            </button>
          </div>
        </div>

        {(profile.description || bio) && (
          <div className="px-5 sm:px-7 pb-5 text-xs jtube-muted leading-relaxed border-t border-white/10 pt-3">
            {profile.description || bio}
          </div>
        )}
      </section>

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {profile.items.map((item) => (
          <MediaCard key={item.id} item={item} queueContext={profile.items} />
        ))}
      </section>
    </div>
  );
};
