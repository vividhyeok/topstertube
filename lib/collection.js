// Covers remain the editor's unit. Playback uses the same flat track queue as
// before, with each album expanded in its saved internal order.
export const MAX_ALBUM_TRACKS = 500;
export const MAX_COLLECTION_TRACKS = 5000;
export const MAX_PAYLOAD_LENGTH = 100000;

export function flattenCollection(covers) {
    return covers.flatMap((cover, coverIndex) => !cover ? [] :
        (cover.album?.tracks || [cover]).map(track => ({ id: track.id, t: track.t || 0, coverIndex })));
}

export function collectionTrackCount(covers) {
    return covers.reduce((total, cover) => total + (cover ? cover.album?.tracks.length || 1 : 0), 0);
}

export function coverMetadata(cover, metadata, fallback = '') {
    const first = metadata[cover?.id] || {};
    return cover?.album ? { ...first, title: cover.album.title || fallback } : first;
}

export function encodeAlbumJson(value) {
    const json = JSON.stringify(value);
    const encoded = typeof window === 'undefined' ? Buffer.from(json).toString('base64') :
        btoa(Array.from(new TextEncoder().encode(json), byte => String.fromCharCode(byte)).join(''));
    return encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeAlbumJson(value) {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('Invalid album data');
    const json = typeof window === 'undefined' ? Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8') :
        new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0)));
    return JSON.parse(json);
}
