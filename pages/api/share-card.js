import { encodeTopsterData } from '../../lib/topsterPayload';
import { normalizePayload, readShortLink, validCode } from '../../lib/shortLinks';
import { MAX_PAYLOAD_LENGTH } from '../../lib/collection';
import { renderShareCard } from '../../lib/renderShareCard';

export const config = { api: { bodyParser: { sizeLimit: '104kb' } } };
const demo = ['sBzrzS1Ag_g', 'fJ9rUzIMcZQ', '4NRXx6U8ABQ', 'hTWKbfoikeg', 'kJQP7kiw5Fk', '09R8_2nJtjg', 'bo_efYhYU2A', 'rYEDA3JcQqw', 'dQw4w9WgXcQ'];

export default async function handler(req, res) {
    if (!['GET', 'HEAD', 'POST'].includes(req.method)) return res.status(405).end();
    try {
        let payload = req.method === 'POST' ? req.body?.payload : req.query.d;
        let code;
        if (req.query.code) {
            if (!validCode(req.query.code)) return res.status(400).send('Invalid share code');
            code = req.query.code;
            payload = await readShortLink(code);
            if (!payload) return res.status(404).send('Topster not found');
        }
        if (payload !== undefined && (typeof payload !== 'string' || payload.length > MAX_PAYLOAD_LENGTH)) return res.status(400).send('Invalid topster data');
        if (payload) normalizePayload(payload);
        if (req.query.labels !== undefined && !['0', '1'].includes(req.query.labels)) return res.status(400).send('Invalid image composition');
        const featured = !payload;
        const format = ['square', 'story', 'wide'].includes(req.query.format) ? req.query.format : 'wide';
        const output = await renderShareCard({
            payload: payload || encodeTopsterData({ theme: 'mosaic', links: demo.map(id => ({ id, t: 0 })) }),
            format, featured, code, withList: req.query.labels === '1',
            locale: req.query.lang === 'en' ? 'en' : 'ko', scale: req.query.scale === '2' ? 2 : 1,
        });
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
        return res.status(200).send(output);
    } catch (error) {
        return res.status(error.statusCode === 400 || /Invalid|올바른|Unsupported/.test(error.message) ? 400 : 500).send('Could not create the share image');
    }
}
