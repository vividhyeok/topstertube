const saved = new Map();
const pending = new Map();
export function rememberShortLink(payload, path) {
    if (!/^\/s\/[A-Za-z0-9_-]{16}$/.test(path)) throw new Error('단축 링크 생성에 실패했습니다.');
    if (saved.size >= 20) saved.delete(saved.keys().next().value);
    saved.set(payload, path);
    return path;
}
export function createShortLink(payload) {
    if (saved.has(payload)) return Promise.resolve(saved.get(payload));
    if (pending.has(payload)) return pending.get(payload);
    const request = (async () => {
        const response = await fetch('/api/shorten', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payload }), signal: AbortSignal.timeout(20000) });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || '단축 링크 생성에 실패했습니다.');
        return rememberShortLink(payload, data.path);
    })().finally(() => pending.delete(payload));
    pending.set(payload, request);
    return request;
}
