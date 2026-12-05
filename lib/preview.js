import { createShortLink } from './shortLinkClient';

export async function previewCollection(payload, localPath, router, edit = false) {
    if (payload.length <= 5000) return router.push(localPath(`/?${edit ? 'edit=1&' : ''}d=${encodeURIComponent(payload)}`));
    // Open immediately; the collection view prepares its short address without
    // making the user wait for storage before seeing or playing their topster.
    try {
        sessionStorage.setItem('topstertube:preview', payload);
        return router.push(localPath(`/?preview=1${edit ? '&edit=1' : ''}`));
    } catch { /* Fall back to a saved link if session storage is unavailable. */ }
    // Large album snapshots travel through the existing immutable short-link
    // store; never put a many-album queue in an oversized navigation URL.
    try {
        const path = await createShortLink(payload);
        return router.push(`${localPath(path)}${edit ? '?edit=1' : ''}`);
    } catch {
        // Preview and editing still work locally if share storage is unavailable.
        if (payload.length <= 5000) return router.push(localPath(`/?${edit ? 'edit=1&' : ''}d=${encodeURIComponent(payload)}`));
        try { sessionStorage.setItem('topstertube:preview', payload); }
        catch { return router.push(localPath(`/?${edit ? 'edit=1&' : ''}d=${encodeURIComponent(payload)}`)); }
        return router.push(localPath(`/?preview=1${edit ? '&edit=1' : ''}`));
    }
}
