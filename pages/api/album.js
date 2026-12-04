// YouTube's public oEmbed endpoint provides the playlist/album title without
// an API key. The input is an ID, never a user-supplied fetch destination.
export default async function handler(req, res) {
    if (req.method !== 'GET') return res.status(405).end();
    const playlist = req.query.list;
    if (typeof playlist !== 'string' || !/^[A-Za-z0-9_-]{10,200}$/.test(playlist)) return res.status(400).json({ title: '' });
    try {
        const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/playlist?list=${playlist}`)}`;
        const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
        if (!response.ok) throw new Error('Album metadata unavailable');
        const data = await response.json();
        const title = typeof data.title === 'string' ? data.title.replace(/^(?:Album|앨범)\s*[-–:]\s*/i, '').trim().slice(0, 120) : '';
        res.setHeader('Cache-Control', 'public, s-maxage=3600, stale-while-revalidate=86400');
        return res.status(200).json({ title });
    } catch {
        res.setHeader('Cache-Control', 'public, s-maxage=60');
        return res.status(200).json({ title: '' });
    }
}
