export const isSoundCloudId = id => /^sc![1-9]\d{0,19}$/.test(String(id));
export const soundCloudId = id => isSoundCloudId(id) ? String(id).slice(3) : null;
export const soundCloudApiUrl = id => `https://api.soundcloud.com/tracks/${soundCloudId(id)}`;
export function soundCloudUrl(value) {
    try {
        const url = new URL(value);
        if (url.protocol !== 'https:' || url.username || url.password || url.port || url.searchParams.has('secret_token')) return null;
        const host = url.hostname.toLowerCase();
        if (host === 'on.soundcloud.com' && /^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) return url.origin + url.pathname;
        if (!['soundcloud.com', 'www.soundcloud.com', 'm.soundcloud.com'].includes(host)) return null;
        if (!/^\/[A-Za-z0-9_-]+\/(?:sets\/)?[A-Za-z0-9_-]+\/?$/.test(url.pathname)) return null;
        return 'https://soundcloud.com' + url.pathname.replace(/\/$/, '');
    } catch { return null; }
}
export function safeSoundCloudArtwork(value) {
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password && !url.port && url.hostname.endsWith('.sndcdn.com') ? url.href : '';
    } catch { return ''; }
}
export function soundCloudArtwork(value) {
    return safeSoundCloudArtwork(value).replace(/-large\./, '-t500x500.');
}
const metadataCache = new Map();
export const cachedSoundCloudMetadata = id => {
    const cached = metadataCache.get(id);
    return cached?.until > Date.now() ? cached.metadata : null;
};
export function rememberSoundCloudTrack(sound) {
    const id = `sc!${sound.id}`;
    if (!isSoundCloudId(id)) throw new Error('SoundCloud 곡 정보를 읽지 못했습니다.');
    const metadata = { title: String(sound.title || id), author: String(sound.user?.username || ''), artwork: soundCloudArtwork(sound.artwork_url || sound.user?.avatar_url), url: soundCloudUrl(sound.permalink_url) || '' };
    if (metadataCache.size >= 500) metadataCache.delete(metadataCache.keys().next().value);
    metadataCache.set(id, { metadata, until: Date.now() + 3600000 });
    return { id, t: 0 };
}
export async function fetchSoundCloudMetadata(id, signal) {
    if (!isSoundCloudId(id)) throw new Error('Invalid SoundCloud track');
    const cached = cachedSoundCloudMetadata(id);
    if (cached) return cached;
    const response = await fetch(`https://soundcloud.com/oembed?format=json&url=${encodeURIComponent(soundCloudApiUrl(id))}`, { signal: signal || AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('SoundCloud 곡 정보를 읽지 못했습니다.');
    const data = await response.json();
    const author = String(data.author_name || '');
    let title = String(data.title || id);
    if (author && title.endsWith(` by ${author}`)) title = title.slice(0, -author.length - 4);
    const metadata = { title, author, artwork: safeSoundCloudArtwork(data.thumbnail_url), url: '' };
    if (metadataCache.size >= 500) metadataCache.delete(metadataCache.keys().next().value);
    metadataCache.set(id, { metadata, until: Date.now() + 3600000 });
    return metadata;
}

let widgetPromise;
export function loadSoundCloudApi() {
    if (typeof window === 'undefined') return Promise.reject(new Error('Browser required'));
    if (window.SC?.Widget) return Promise.resolve(window.SC);
    if (widgetPromise) return widgetPromise;
    widgetPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script'); script.src = 'https://w.soundcloud.com/player/api.js'; script.async = true;
        const timer = setTimeout(() => { script.remove(); reject(new Error('SoundCloud 플레이어에 연결하지 못했습니다.')); }, 12000);
        script.onload = () => { clearTimeout(timer); window.SC?.Widget ? resolve(window.SC) : reject(new Error('SoundCloud 플레이어에 연결하지 못했습니다.')); };
        script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error('SoundCloud 플레이어에 연결하지 못했습니다.')); };
        document.head.appendChild(script);
    }).catch(error => { widgetPromise = null; throw error; });
    return widgetPromise;
}

export async function importSoundCloudTracks(value, container, signal) {
    let url = soundCloudUrl(value);
    if (!url) throw new Error('공개 SoundCloud 곡 또는 플레이리스트 링크를 확인해주세요.');
    if (new URL(url).hostname === 'on.soundcloud.com') {
        const response = await fetch(`/api/soundcloud?url=${encodeURIComponent(url)}`, { signal });
        if (!response.ok) throw new Error('SoundCloud 단축 링크를 열지 못했습니다. 원본 공유 주소를 넣어주세요.');
        url = (await response.json()).url;
    }
    const SC = await loadSoundCloudApi();
    if (signal?.aborted) throw new Error('가져오기를 취소했습니다.');
    return new Promise((resolve, reject) => {
        const frame = document.createElement('iframe'); frame.title = 'SoundCloud'; frame.width = '240'; frame.height = '240'; frame.allow = 'autoplay';
        frame.src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(url)}&auto_play=false`;
        container.replaceChildren(frame);
        const widget = SC.Widget(frame);
        let finished = false;
        const finish = (sounds, error) => {
            if (finished) return; finished = true; clearTimeout(timer);
            signal?.removeEventListener('abort', abort);
            widget.unbind(SC.Widget.Events.READY); widget.unbind(SC.Widget.Events.ERROR); frame.remove();
            if (error) { reject(error); return; }
            try {
                if (!Array.isArray(sounds) || !sounds.length) throw new Error('공개 SoundCloud 목록에 접근할 수 없습니다. 기존 작업은 유지됩니다.');
                resolve(sounds.map(rememberSoundCloudTrack));
            } catch (error) { reject(error); }
        };
        const abort = () => finish(null, new Error('가져오기를 취소했습니다.'));
        const timer = setTimeout(() => finish(null, new Error('공개 SoundCloud 목록에 접근할 수 없습니다. 기존 작업은 유지됩니다.')), 20000);
        signal?.addEventListener('abort', abort, { once: true });
        widget.bind(SC.Widget.Events.READY, () => widget.getSounds(sounds => finish(sounds)));
        widget.bind(SC.Widget.Events.ERROR, () => finish(null, new Error('공개 SoundCloud 목록에 접근할 수 없습니다. 기존 작업은 유지됩니다.')));
    });
}

// Expose the existing playback controls through the official widget, without
// extracting audio or retaining an invisible player after a provider switch.
export async function loadSoundCloudPlayerApi() {
    const SC = await loadSoundCloudApi();
    return { Player: function SoundCloudPlayer(host, options) {
        const frame = document.createElement('iframe'); frame.title = 'SoundCloud'; frame.width = '100%'; frame.height = '100%'; frame.allow = 'autoplay';
        frame.src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(soundCloudApiUrl(options.videoId))}&auto_play=false&visual=false&show_teaser=false&show_comments=false&hide_related=true&color=ff6330`;
        host.replaceWith(frame);
        const widget = SC.Widget(frame);
        let alive = true, state = -1, time = options.playerVars?.start || 0, duration = 0, start = time, ready = false;
        const event = data => { if (alive) { state = data; options.events.onStateChange?.({ data }); } };
        const player = {
            playVideo() { widget.play(); }, pauseVideo() { widget.pause(); },
            stopVideo() { state = 2; widget.pause(); },
            getPlayerState() { return state; }, getCurrentTime() { return time; }, getDuration() { return duration; },
            seekTo(seconds) { time = seconds; widget.seekTo(seconds * 1000); },
            loadVideoById({ videoId, startSeconds = 0 }) { start = startSeconds; time = start; duration = 0; event(3); widget.load(soundCloudApiUrl(videoId), { auto_play: true, visual: false, show_teaser: false, show_comments: false, hide_related: true, color: 'ff6330' }); },
            destroy() { alive = false; widget.pause(); Object.values(SC.Widget.Events).forEach(type => widget.unbind(type)); frame.remove(); },
        };
        widget.bind(SC.Widget.Events.READY, () => {
            if (!alive) return;
            widget.getDuration(value => { if (alive) duration = value / 1000; });
            widget.getCurrentSound(sound => { if (alive && sound?.id) { rememberSoundCloudTrack(sound); options.events.onMetadata?.(sound); } });
            if (start) widget.seekTo(start * 1000);
            if (!ready) { ready = true; options.events.onReady?.({ target: player }); }
            else widget.play();
        });
        widget.bind(SC.Widget.Events.PLAY, () => event(1));
        widget.bind(SC.Widget.Events.PAUSE, () => event(2));
        widget.bind(SC.Widget.Events.FINISH, () => event(0));
        widget.bind(SC.Widget.Events.PLAY_PROGRESS, value => { if (alive) time = value.currentPosition / 1000; });
        widget.bind(SC.Widget.Events.SEEK, value => { if (alive) time = value.currentPosition / 1000; });
        widget.bind(SC.Widget.Events.ERROR, () => { if (alive) options.events.onError?.({ data: 'soundcloud' }); });
        return player;
    } };
}
