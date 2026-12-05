import { fetchTrackMetadata } from './youtube';
import { fetchSoundCloudMetadata, isSoundCloudId } from './soundcloud';

const cache = new Map();
const clean = (value, limit) => String(value || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, limit);

export async function exportEntries(covers, locale = 'ko') {
    const signal = AbortSignal.timeout(10000);
    let next = 0;
    const results = new Array(covers.length);
    async function worker() {
        while (next < covers.length) {
            const index = next++;
            const cover = covers[index];
            let metadata = cache.get(cover.id);
            if (!metadata || metadata.until < Date.now()) {
                try {
                    const data = isSoundCloudId(cover.id) ? await fetchSoundCloudMetadata(cover.id, signal) : await fetchTrackMetadata(cover.id, signal);
                    metadata = { ...data, until: Date.now() + 3600000 };
                    if (data.title && data.title !== cover.id) {
                        if (cache.size >= 1000) cache.delete(cache.keys().next().value);
                        cache.set(cover.id, metadata);
                    }
                } catch { metadata = {}; }
            }
            const fallback = `${locale === 'ko' ? cover.album ? '앨범' : '곡' : cover.album ? 'Album' : 'Track'} ${index + 1}`;
            let title = clean(cover.album?.title || (metadata.title !== cover.id ? metadata.title : ''), 300) || fallback;
            const artist = clean(metadata.author, 120);
            if (!cover.album && artist && title.toLowerCase().startsWith(artist.toLowerCase() + ' - ')) title = title.slice(artist.length + 3);
            results[index] = { title, artist };
        }
    }
    await Promise.all(Array.from({ length: Math.min(6, covers.length) }, worker));
    return results;
}
