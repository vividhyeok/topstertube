const YT_API_TIMEOUT_MS = 12000;
let ytApiPromise = null;
export function loadYouTubeApi() {
    if (typeof window === 'undefined') return Promise.reject(new Error('YouTube API is only available in the browser'));
    if (window.YT?.Player) return Promise.resolve(window.YT);
    if (ytApiPromise) return ytApiPromise;

    ytApiPromise = new Promise((resolve, reject) => {
        let settled = false;
        let pollTimer = null;
        let timeoutTimer = null;
        const previousReady = window.onYouTubeIframeAPIReady;
        let script = null;

        const cleanup = () => {
            if (pollTimer) clearInterval(pollTimer);
            if (timeoutTimer) clearTimeout(timeoutTimer);
        };

        const succeed = () => {
            if (settled || !window.YT?.Player) return;
            settled = true;
            cleanup();
            resolve(window.YT);
        };

        const fail = (error) => {
            if (settled) return;
            settled = true;
            cleanup();
            if (!window.YT?.Player && script?.parentNode) script.parentNode.removeChild(script);
            reject(error instanceof Error ? error : new Error('YouTube API load failed'));
        };

        window.onYouTubeIframeAPIReady = () => {
            try {
                if (typeof previousReady === 'function') previousReady();
            } finally {
                succeed();
            }
        };

        script = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
        if (!script) {
            script = document.createElement('script');
            script.src = 'https://www.youtube.com/iframe_api';
            script.async = true;
            document.head.appendChild(script);
        }
        script.addEventListener('error', () => fail(new Error('YouTube API network error')), { once: true });

        pollTimer = setInterval(succeed, 100);
        timeoutTimer = setTimeout(() => fail(new Error('YouTube API load timeout')), YT_API_TIMEOUT_MS);
    }).catch((error) => {
        ytApiPromise = null;
        throw error;
    });

    return ytApiPromise;
}


const METADATA_TIMEOUT_MS = 5000;
function cleanTopicSuffix(value) {
    return String(value || '').replace(' - Topic', '');
}

export async function fetchTrackMetadata(videoId, externalSignal) {
    if (externalSignal?.aborted) return { title: videoId, author: '' };
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), METADATA_TIMEOUT_MS);
    const abortFromParent = () => controller.abort();
    if (externalSignal) externalSignal.addEventListener('abort', abortFromParent, { once: true });

    try {
        const response = await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${videoId}`, {
            signal: controller.signal,
        });
        if (!response.ok) throw new Error(`Metadata HTTP ${response.status}`);
        const data = await response.json();

        return {
            title: data?.title ? cleanTopicSuffix(data.title) : videoId,
            author: data?.author_name ? cleanTopicSuffix(data.author_name) : '',
        };
    } catch (error) {
        return { title: videoId, author: '' };
    } finally {
        clearTimeout(timeout);
        if (externalSignal) externalSignal.removeEventListener('abort', abortFromParent);
    }
}

export async function importYouTubePlaylist(playlist, container, signal) {
    const YT = await loadYouTubeApi();
    if (signal?.aborted) throw new Error('가져오기를 취소했습니다.');
    let player, poll, timeout, abort;
    try {
        return await new Promise((resolve, reject) => {
            let finished = false;
            const finish = (ids, error) => {
                if (finished) return;
                finished = true;
                clearInterval(poll); clearTimeout(timeout);
                error ? reject(error) : resolve(ids);
            };
            abort = () => finish(null, new Error('가져오기를 취소했습니다.'));
            signal?.addEventListener('abort', abort, { once: true });
            const host = document.createElement('div'); container.replaceChildren(host);
            player = new YT.Player(host, { width: 240, height: 240, playerVars: { playsinline: 1 }, events: {
                onReady: event => event.target.cuePlaylist({ listType: 'playlist', list: playlist }),
                onError: () => finish(null, new Error('비공개·삭제 또는 재생 제한된 목록은 가져올 수 없습니다. 공개/미등록 상태를 확인하거나 개별 영상 링크를 넣어주세요.')),
            } });
            poll = setInterval(() => {
                const list = player?.getPlaylist?.();
                if (list?.length) {
                    const ids = list.filter(id => /^[A-Za-z0-9_-]{11}$/.test(id));
                    if (ids.length) finish(ids.map(id => ({ id, t: 0 })));
                }
            }, 250);
            timeout = setTimeout(() => finish(null, new Error('목록에 접근할 수 없습니다. 비공개·YouTube 자동 믹스·지역 제한 목록일 수 있습니다. 공개/미등록 목록 또는 개별 영상 링크를 넣어주세요.')), 15000);
        });
    } finally {
        clearInterval(poll); clearTimeout(timeout);
        signal?.removeEventListener('abort', abort);
        player?.destroy?.();
    }
}

export async function fetchAlbumTitle(playlist, signal) {
    try {
        const response = await fetch(`/api/album?list=${encodeURIComponent(playlist)}`, { signal });
        const data = response.ok ? await response.json() : null;
        return typeof data?.title === 'string' ? data.title.slice(0, 120) : '';
    } catch { return ''; }
}

