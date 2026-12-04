export async function previewCollection(payload, localPath, router, edit = false) {
    if (payload.length <= 5000) return router.push(localPath(`/?${edit ? 'edit=1&' : ''}d=${encodeURIComponent(payload)}`));
    // Large album snapshots travel through the existing immutable short-link
    // store; never put a many-album queue in an oversized navigation URL.
    try {
        const response = await fetch('/api/shorten', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payload }), signal: AbortSignal.timeout(20000) });
        const result = await response.json();
        if (!response.ok) throw new Error();
        return router.push(`${localPath(result.path)}${edit ? '?edit=1' : ''}`);
    } catch {
        // Preview and editing still work locally if share storage is unavailable.
        try { sessionStorage.setItem('topstertube:preview', payload); }
        catch { return router.push(localPath(`/?${edit ? 'edit=1&' : ''}d=${encodeURIComponent(payload)}`)); }
        return router.push(localPath(`/?preview=1${edit ? '&edit=1' : ''}`));
    }
}
