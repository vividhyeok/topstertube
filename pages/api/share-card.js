import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { renderTopsterImage } from './topster.png';
import { decodeTopsterQueryObject, encodeTopsterData } from '../../lib/topsterPayload';
import featuredAlbums from '../../lib/featuredAlbums.json';

const demo = ['sBzrzS1Ag_g', 'fJ9rUzIMcZQ', '4NRXx6U8ABQ', 'hTWKbfoikeg', 'kJQP7kiw5Fk', '09R8_2nJtjg', 'bo_efYhYU2A', 'rYEDA3JcQqw', 'dQw4w9WgXcQ'];
const markPath = path.join(process.cwd(), 'public/brand/wordmark-v3.png');
const orange = '#ff6330';
let featuredImage;
async function renderFeatured() {
    if (!featuredImage) featuredImage = Promise.all(featuredAlbums.map(async (album, index) => ({
        input: await sharp(await fs.readFile(path.join(process.cwd(), 'public', album.src))).resize(200, 200).png().toBuffer(),
        left: index % 3 * 203, top: Math.floor(index / 3) * 203,
    }))).then(tiles => sharp({ create: { width: 606, height: 606, channels: 3, background: '#171717' } }).composite(tiles).png().toBuffer()).catch(error => { featuredImage = null; throw error; });
    return featuredImage;
}

export default async function handler(req, res) {
    if (req.method !== 'GET' && req.method !== 'HEAD') return res.status(405).end();
    try {
        if (String(req.query.d || '').length > 3000) return res.status(400).send('Invalid topster data');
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
        const typography = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
            <style>text{font-family:Arial,Helvetica,sans-serif;fill:#eeede9}.mono{font-family:monospace;font-size:20px;letter-spacing:2px}</style>
            
            <text class="mono" x="${format === 'wide' ? 64 : width - 64}" y="${format === 'wide' ? 423 : top + 29}" text-anchor="${format === 'wide' ? 'start' : 'end'}" style="fill:${orange}">${String(count).padStart(2, '0')} TRACKS</text>
            ${format !== 'square' ? `<text x="64" y="${format === 'wide' ? 258 : 342}" font-size="${format === 'wide' ? 76 : 84}" font-weight="600" letter-spacing="-4">your music.</text><text x="64" y="${format === 'wide' ? 340 : 432}" font-size="${format === 'wide' ? 76 : 84}" font-weight="600" letter-spacing="-4">your order.</text>` : ''}
            <text class="mono" x="64" y="${format === 'wide' ? 522 : height - 85}" style="fill:#aaa">${format === 'story' ? 'MAKE IT YOURS. PRESS PLAY.' : 'COLLECT. ARRANGE. PLAY.'}</text>
            <text class="mono" x="64" y="${format === 'wide' ? 563 : height - 48}" style="fill:${orange}">topstertube.vercel.app</text>
            <path d="M64 ${format === 'wide' ? 136 : top + 76}H${format === 'wide' ? 564 : width - 64}" stroke="#555"/>
        </svg>`;
        // Typography and logo remain outside the collection, preserving every cover.
        const output = await sharp({ create: { width, height, channels: 3, background: '#171717' } }).composite([
            { input: grid, left: gridLeft, top: gridTop },
            { input: Buffer.from(typography), left: 0, top: 0 },
            { input: mark, left: 64, top },
        ]).png().toBuffer();
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
        return res.status(200).send(output);
    } catch (error) {
        return res.status(error.statusCode === 400 ? 400 : 500).send('Could not create the share image');
    }
}
