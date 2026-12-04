import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { renderTopsterImage } from './topster.png';
import { decodeTopsterQueryObject, encodeTopsterData } from '../../lib/topsterPayload';
import featuredAlbums from '../../lib/featuredAlbums.json';
import { normalizePayload, readShortLink, validCode } from '../../lib/shortLinks';
import { MAX_PAYLOAD_LENGTH } from '../../lib/collection';

export const config = { api: { bodyParser: { sizeLimit: '104kb' } } };

const demo = ['sBzrzS1Ag_g', 'fJ9rUzIMcZQ', '4NRXx6U8ABQ', 'hTWKbfoikeg', 'kJQP7kiw5Fk', '09R8_2nJtjg', 'bo_efYhYU2A', 'rYEDA3JcQqw', 'dQw4w9WgXcQ'];
const markPath = path.join(process.cwd(), 'public/brand/wordmark-v3.png');
const fontPath = path.join(process.cwd(), 'public/fonts/WantedSansExport.ttf');
const orange = '#ff6330';
async function renderLabel(text, { x, y, size = 20, color = '#eeede9', spacing = 0, align = 'start' }) {
    // SVG system-font fallback is unavailable on the deployment image. Render
    // text with an explicitly bundled font instead of relying on host fonts.
    const escaped = text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const { data, info } = await sharp({ text: {
        text: `<span foreground="${color}" letter_spacing="${Math.round(spacing * 1024)}">${escaped}</span>`,
        font: `Wanted Sans Variable ${size}`, fontfile: fontPath, rgba: true, dpi: 72,
    } }).png().toBuffer({ resolveWithObject: true });
    return { input: data, left: Math.round(align === 'end' ? x - info.width : x), top: y - size };
}
let featuredImage;
async function renderFeatured() {
    if (!featuredImage) featuredImage = Promise.all(featuredAlbums.map(async (album, index) => ({
        input: await sharp(await fs.readFile(path.join(process.cwd(), 'public', album.src))).resize(200, 200).png().toBuffer(),
        left: index % 3 * 203, top: Math.floor(index / 3) * 203,
    }))).then(tiles => sharp({ create: { width: 606, height: 606, channels: 3, background: '#171717' } }).composite(tiles).png().toBuffer()).catch(error => { featuredImage = null; throw error; });
    return featuredImage;
}

export default async function handler(req, res) {
    if (!['GET', 'HEAD', 'POST'].includes(req.method)) return res.status(405).end();
    try {
        if (req.method === 'POST') req.query.d = req.body?.payload;
        if (req.query.code) {
            if (!validCode(req.query.code)) return res.status(400).send('Invalid share code');
            req.query.d = await readShortLink(req.query.code);
            if (!req.query.d) return res.status(404).send('Topster not found');
        }
        if (String(req.query.d || '').length > MAX_PAYLOAD_LENGTH) return res.status(400).send('Invalid topster data');
        if (String(req.query.d || '').startsWith('v3:')) normalizePayload(req.query.d);
        const format = req.query.format === 'story' ? 'story' : req.query.format === 'square' ? 'square' : 'wide';
        const width = format === 'wide' ? 1200 : 1080;
        const height = format === 'story' ? 1920 : format === 'square' ? 1080 : 630;
        const source = req.query.d || encodeTopsterData({ theme: 'mosaic', links: demo.map(id => ({ id, t: 0 })) });
        const data = decodeTopsterQueryObject({ d: source });
        const count = data.links.filter(Boolean).length;
        if (!count) return res.status(400).send('An image needs at least one track');
        const raw = req.query.d ? await renderTopsterImage({ d: source, cell: 100, gap: 3 }) : await renderFeatured();
        const gridSize = format === 'wide' ? 500 : format === 'story' ? 952 : 800;
        const gridLeft = format === 'wide' ? 644 : Math.round((width - gridSize) / 2);
        const gridTop = format === 'wide' ? 64 : format === 'story' ? 510 : 156;
        const grid = await sharp(raw).resize(gridSize, gridSize, { fit: 'contain', background: '#171717' }).png().toBuffer();
        const mark = await sharp(await fs.readFile(markPath)).resize({ width: 250 }).png().toBuffer();
        const top = format === 'story' ? 150 : 58;
        const labels = await Promise.all([
            renderLabel(`${String(count).padStart(2, '0')} ${data.links.some(link => link?.album) ? 'COVERS' : 'TRACKS'}`, { x: format === 'wide' ? 64 : width - 64, y: format === 'wide' ? 423 : top + 29, color: orange, spacing: 2, align: format === 'wide' ? 'start' : 'end' }),
            ...(format === 'square' ? [] : [
                renderLabel('your music.', { x: 64, y: format === 'wide' ? 258 : 342, size: format === 'wide' ? 76 : 84, spacing: -4 }),
                renderLabel('your order.', { x: 64, y: format === 'wide' ? 340 : 432, size: format === 'wide' ? 76 : 84, spacing: -4 }),
            ]),
            renderLabel(format === 'story' ? 'MAKE IT YOURS. PRESS PLAY.' : 'COLLECT. ARRANGE. PLAY.', { x: 64, y: format === 'wide' ? 522 : height - 85, color: '#aaa', spacing: 2 }),
            renderLabel('topstertube.vercel.app', { x: 64, y: format === 'wide' ? 563 : height - 48, color: orange, spacing: 2 }),
        ]);
        const rule = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><path d="M64 ${format === 'wide' ? 136 : top + 76}H${format === 'wide' ? 564 : width - 64}" stroke="#555"/></svg>`;
        // Typography and logo remain outside the collection, preserving every cover.
        const output = await sharp({ create: { width, height, channels: 3, background: '#171717' } }).composite([
            { input: grid, left: gridLeft, top: gridTop },
            { input: Buffer.from(rule), left: 0, top: 0 },
            ...labels,
            { input: mark, left: 64, top },
        ]).png().toBuffer();
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
        return res.status(200).send(output);
    } catch (error) {
        return res.status(error.statusCode === 400 ? 400 : 500).send('Could not create the share image');
    }
}
