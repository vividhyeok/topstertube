import { useEffect } from 'react';

export default function PwaRegistration() {
    useEffect(() => {
        if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
        navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {
            // Installation is optional; a browser that blocks it still works online.
        });
    }, []);
    return null;
}
