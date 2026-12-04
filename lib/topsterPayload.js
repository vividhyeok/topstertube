import { createMosaic } from './mosaic';
import { encodeAlbumJson, decodeAlbumJson, MAX_ALBUM_TRACKS, MAX_COLLECTION_TRACKS, MAX_PAYLOAD_LENGTH, collectionTrackCount } from './collection';
const DEFAULT_GRID = { w: 3, h: 3 };
const CLASSIC_SIZE = 42;
const VIDEO_ID_PATTERN = /^[A-Za-z0-9_-]{11}$/;
const TRACK_ID_PATTERN = /^(?:[A-Za-z0-9_-]{11}|sc![1-9]\d{0,19})$/;

function clampInt(value, min, max, fallback) {
    const parsed = parseInt(value, 10);
    if (Number.isNaN(parsed)) return fallback;
    return Math.max(min, Math.min(max, parsed));
}

function parseLinkValue(value) {
    if (!value) return null;

    const [rawId, rawTime] = String(value).split('?t=');
    const id = rawId.trim();
    if (!VIDEO_ID_PATTERN.test(id)) return null;

    return {
        id,
        t: rawTime ? clampInt(rawTime, 0, 86400, 0) : 0,
    };
}

export function getLayoutSize({ theme = 'grid', w = DEFAULT_GRID.w, h = DEFAULT_GRID.h }) {
    if (theme === 'classic') return CLASSIC_SIZE;
    if (theme === 'mosaic') return 100;
    return clampInt(w, 1, 10, DEFAULT_GRID.w) * clampInt(h, 1, 10, DEFAULT_GRID.h);
}

export function encodeTopsterData({ links, composition, theme = 'grid', w = DEFAULT_GRID.w, h = DEFAULT_GRID.h }) {
    if (links?.some(link => link?.album)) {
        const source = theme === 'mosaic' ? links.filter(Boolean) : links;
        const covers = source.map(link => link?.album ? { id: link.id, t: link.t || 0 } : link);
        const base = encodeTopsterData({ links: covers, composition, theme, w, h });
        const albums = source.flatMap((link, index) => link?.album ? [[index, link.album.tracks.map(track => track.t ? `${track.id}~${track.t.toString(36)}` : track.id), link.album.title || '', link.album.playlist || '']] : []);
        return `v3:${encodeAlbumJson([base, albums])}`;
    }
    const normalizedTheme = ['classic', 'mosaic'].includes(theme) ? theme : 'grid';
    const safeW = clampInt(w, 1, 10, DEFAULT_GRID.w);
    const safeH = clampInt(h, 1, 10, DEFAULT_GRID.h);
    const total = getLayoutSize({ theme: normalizedTheme, w: safeW, h: safeH });
    const layout = normalizedTheme === 'classic' ? 'c' : normalizedTheme === 'mosaic' ? 'm' : `g${safeW}x${safeH}`;
    const source = Array.isArray(links) ? normalizedTheme === 'mosaic' ? links.filter(Boolean) : links : [];

    const tokens = source.slice(0, total).map((link) => {
        if (!link || !TRACK_ID_PATTERN.test(String(link.id || ''))) return '';
        const seconds = Math.min(86400, Math.max(0, parseInt(link.t, 10) || 0));
        return seconds ? `${link.id}~${seconds.toString(36)}` : String(link.id);
    });

    while (tokens.length && tokens[tokens.length - 1] === '') tokens.pop();
    if (normalizedTheme === 'mosaic' && composition?.pins?.length) {
        createMosaic(tokens.length, composition);
        const pins = composition.pins.map(pin => [pin.index, pin.x, pin.y, pin.size].map(value => value.toString(36)).join('_')).join('.');
        return `v2:m:${composition.side.toString(36)}~${pins}:${tokens.join('.')}`;
    }
    return `v1:${layout}:${tokens.join('.')}`;
}

export function decodeTopsterData(value) {
    const payload = String(value || '');
    if (payload.length > MAX_PAYLOAD_LENGTH) throw new Error('Topster data is too large');
    if (payload.startsWith('v3:')) {
        const record = decodeAlbumJson(payload.slice(3));
        if (!Array.isArray(record) || record.length !== 2 || typeof record[0] !== 'string' || !/^v[12]:/.test(record[0]) || !Array.isArray(record[1]) || !record[1].length || record[1].length > 49) throw new Error('Invalid album collection');
        const data = decodeTopsterData(record[0]);
        if (data.links.filter(Boolean).length > 49) throw new Error('Too many covers');
        const seen = new Set();
        for (const entry of record[1]) {
            if (!Array.isArray(entry) || entry.length !== 4) throw new Error('Invalid album');
            const [index, tokens, title, playlist] = entry;
            if (!Number.isInteger(index) || !data.links[index] || seen.has(index) || !Array.isArray(tokens) || !tokens.length || tokens.length > MAX_ALBUM_TRACKS || typeof title !== 'string' || title.length > 120 || typeof playlist !== 'string' || (playlist && !/^[A-Za-z0-9_-]{10,200}$/.test(playlist))) throw new Error('Invalid album');
            seen.add(index);
            const tracks = tokens.map(token => {
                if (typeof token !== 'string') throw new Error('Invalid album track');
                const [id, time, extra] = token.split('~');
                const t = time ? parseInt(time, 36) : 0;
                if (!TRACK_ID_PATTERN.test(id) || extra !== undefined || (time && !/^[0-9a-z]+$/.test(time)) || !Number.isFinite(t) || t < 0 || t > 86400) throw new Error('Invalid album track');
                return { id, t };
            });
            if (data.links[index].id !== tracks[0].id) throw new Error('Invalid album cover');
            data.links[index].album = { tracks, title, playlist };
        }
        if (collectionTrackCount(data.links) > MAX_COLLECTION_TRACKS) throw new Error('Too many album tracks');
        return data;
    }
    const [version, layout, part = '', customBody = ''] = payload.split(':');
    const body = version === 'v2' ? customBody : part;
    let composition;

    if (version !== 'v1' && !(version === 'v2' && layout === 'm')) {
        throw new Error('Unsupported topster payload version');
    }

    let theme = 'grid';
    let w = DEFAULT_GRID.w;
    let h = DEFAULT_GRID.h;

    if (layout === 'm') {
        theme = 'mosaic';
    } else if (layout === 'c') {
        theme = 'classic';
    } else {
        const gridMatch = /^g(\d+)x(\d+)$/.exec(layout || '');
        if (!gridMatch) throw new Error('Invalid topster layout');
        w = clampInt(gridMatch[1], 1, 10, DEFAULT_GRID.w);
        h = clampInt(gridMatch[2], 1, 10, DEFAULT_GRID.h);
    }

    const total = getLayoutSize({ theme, w, h });
    const links = new Array(total).fill(null);
    const tokens = body ? body.split('.') : [];

    tokens.slice(0, total).forEach((token, index) => {
        if (!token) return;
        const [id, timeToken] = token.split('~');
        if (!TRACK_ID_PATTERN.test(id)) return;

        const t = timeToken ? parseInt(timeToken, 36) : 0;
        links[index] = {
            id,
            t: Number.isFinite(t) ? Math.min(86400, Math.max(0, t)) : 0,
            order: index + 1,
        };
    });

    if (version === 'v2') {
        if (!/^[0-9a-z]+~[0-9a-z_.]+$/.test(part)) throw new Error('Invalid cover composition');
        const [side, pins] = part.split('~');
        composition = { side: parseInt(side, 36), pins: pins.split('.').map(value => {
            const parts = value.split('_').map(token => parseInt(token, 36));
            if (parts.length !== 4) throw new Error('Invalid cover pin');
            const [index, x, y, size] = parts;
            return { index, x, y, size };
        }) };
        createMosaic(tokens.length, composition);
    }
    return { links: theme === 'mosaic' ? links.slice(0, Math.min(tokens.length, total)) : links, w, h, theme, ...(composition ? { composition } : {}) };
}

export function decodeLegacySearchParams(searchParams) {
    const theme = searchParams.get('theme') === 'classic' ? 'classic' : 'grid';
    const w = clampInt(searchParams.get('w'), 1, 10, DEFAULT_GRID.w);
    const h = clampInt(searchParams.get('h'), 1, 10, DEFAULT_GRID.h);
    const total = getLayoutSize({ theme, w, h });
    const links = [];

    for (let i = 1; i <= total; i++) {
        const link = parseLinkValue(searchParams.get(`link${i}`));
        links.push(link ? { ...link, order: i } : null);
    }

    return { links, w, h, theme };
}

export function decodeTopsterSearchParams(searchParams) {
    const compact = searchParams.get('d');

    if (compact) {
        try {
            return decodeTopsterData(compact);
        } catch (error) {
            // Fall through to the legacy parser so old URLs still work.
        }
    }

    return decodeLegacySearchParams(searchParams);
}

export function decodeTopsterQueryObject(query) {
    const searchParams = new URLSearchParams();

    Object.entries(query || {}).forEach(([key, value]) => {
        const normalizedValue = Array.isArray(value) ? value[0] : value;
        if (normalizedValue !== undefined) searchParams.set(key, normalizedValue);
    });

    return decodeTopsterSearchParams(searchParams);
}
