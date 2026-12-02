import { fetchSoundCloudMetadata, soundCloudUrl } from '../../lib/soundcloud';

export default async function handler(req, res) {
    if (req.method !== 'GET') { res.setHeader('Allow', 'GET'); return res.status(405).end(); }
    try {
        const id = typeof req.query.id === 'string' ? req.query.id : '';
        if (/^[1-9]\d{0,19}$/.test(id)) {
            const metadata = await fetchSoundCloudMetadata(`sc!${id}`);
            res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
            return res.status(200).json(metadata);
        }
        let url = typeof req.query.url === 'string' && req.query.url.length <= 512 ? soundCloudUrl(req.query.url) : null;
        if (!url) return res.status(400).json({ error: 'Invalid SoundCloud URL' });
        const signal = AbortSignal.timeout(8000);
        for (let i = 0; i < 5 && new URL(url).hostname === 'on.soundcloud.com'; i++) {
            const response = await fetch(url, { redirect: 'manual', signal });
            const location = response.headers.get('location');
            if (!location) break;
            url = soundCloudUrl(new URL(location, url).href);
            if (!url) return res.status(400).json({ error: 'Unsupported redirect' });
        }
        if (new URL(url).hostname === 'on.soundcloud.com') return res.status(400).json({ error: 'Use the original SoundCloud URL' });
        return res.status(200).json({ url });
    } catch { return res.status(502).json({ error: 'SoundCloud is unavailable' }); }
}
