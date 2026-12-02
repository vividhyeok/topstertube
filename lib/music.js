import { fetchTrackMetadata } from './youtube';
import { isSoundCloudId, soundCloudApiUrl, cachedSoundCloudMetadata } from './soundcloud';

export async function fetchMusicMetadata(id, signal) {
    if (!isSoundCloudId(id)) return fetchTrackMetadata(id, signal);
    const cached = cachedSoundCloudMetadata(id);
    if (cached) return cached;
    try {
        const response = await fetch(`/api/soundcloud?id=${id.slice(3)}`, { signal: signal || AbortSignal.timeout(8000) });
        if (!response.ok) throw new Error('Metadata unavailable');
        return await response.json();
    } catch { return { title: id, author: '', artwork: '' }; }
}
export function musicUrl(id, metadata, time = 0) {
    return isSoundCloudId(id) ? metadata?.url || `https://w.soundcloud.com/player/?url=${encodeURIComponent(soundCloudApiUrl(id))}` : `https://www.youtube.com/watch?v=${id}&t=${Math.floor(time)}`;
}
