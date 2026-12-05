import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import QRCode from 'qrcode';
import featuredAlbums from './featuredAlbums.json';
import { exportLayout } from './exportLayout';
import { exportEntries } from './exportMetadata';
import { textImage, fitText } from './exportText';
import { decodeTopsterData } from './topsterPayload';
import { createMosaic } from './mosaic';
import { renderTopsterImage } from '../pages/api/topster.png';

const background = '#171717';
const orange = '#ff6330';
let featuredImage;
async function renderFeatured() {
    if (!featuredImage) featuredImage = Promise.all(featuredAlbums.map(async (album, index) => ({
        input: await sharp(await fs.readFile(path.join(process.cwd(), 'public', album.src))).resize(400, 400).png().toBuffer(),
        left: index % 3 * 406, top: Math.floor(index / 3) * 406,
    }))).then(tiles => sharp({ create: { width: 1212, height: 1212, channels: 3, background } }).composite(tiles).png().toBuffer()).catch(error => { featuredImage = null; throw error; });
    return featuredImage;
}

export async function renderShareCard({ payload, format = 'wide', withList = false, locale = 'ko', scale = 1, code, featured = false }) {
    const data = decodeTopsterData(payload);
    const covers = data.links.filter(Boolean);
    if (!covers.length) throw Object.assign(new Error('An image needs at least one cover'), { statusCode: 400 });
    const layout = exportLayout(format, withList, covers.length, scale);
    const px = value => Math.round(value * scale);
    const parts = [];
    const entriesPromise = withList ? featured ? Promise.resolve(featuredAlbums.map(album => ({ title: album.title, artist: album.artist }))) : exportEntries(covers, locale) : Promise.resolve([]);
    const cells = data.theme === 'mosaic' ? createMosaic(covers.length, data.composition).side : data.theme === 'classic' ? 10 : Math.max(data.w, data.h);
    const cell = Math.min(1200, Math.ceil(px(layout.gridSize) / cells));
    const raw = featured ? await renderFeatured() : await renderTopsterImage({ d: payload, cell, gap: 3 }, { maxCell: 1200 });
    const grid = await sharp(raw).resize(px(layout.gridSize), px(layout.gridSize), { fit: 'contain', background }).png().toBuffer();
    parts.push({ input: grid, left: px(layout.gridLeft), top: px(layout.gridTop) });
    const mark = await sharp(await fs.readFile(path.join(process.cwd(), 'public/brand/wordmark-v3.png'))).resize({ width: px(190) }).png().toBuffer();
    parts.push({ input: mark, left: px(layout.margin), top: px(layout.logoTop) });

    const entries = await entriesPromise;
    if (withList) {
        const gutter = layout.columns > 1 ? 18 : 24;
        const columnWidth = (layout.listWidth - (layout.columns - 1) * 18) / layout.columns;
        for (let index = 0; index < entries.length; index++) {
            const entry = entries[index];
            const column = Math.floor(index / layout.rows);
            const row = index % layout.rows;
            const x = layout.listLeft + column * (columnWidth + 18);
            const y = layout.listTop + row * layout.rowHeight;
            const number = await textImage(String(index + 1).padStart(2, '0'), { size: px(Math.max(8, Math.min(12, layout.rowHeight / 3))), color: '#999' });
            parts.push({ input: number.data, left: px(x), top: px(y + 2) });
            const textWidth = px(Math.max(12, columnWidth - gutter));
            if (layout.rowHeight >= 54) {
                const titleSize = Math.min(22, Math.floor((layout.rowHeight - 25) / 2.4));
                const title = await fitText(entry.title, { size: px(titleSize), width: textWidth }, px(layout.rowHeight - 27));
                parts.push({ input: title.data, left: px(x + gutter), top: px(y) });
                if (entry.artist) {
                    const artist = await fitText(entry.artist, { size: px(15), width: textWidth, color: '#aaa' }, px(20));
                    parts.push({ input: artist.data, left: px(x + gutter), top: px(y + title.info.height / scale + 6) });
                }
            } else {
                const size = Math.max(8, Math.min(17, Math.floor((layout.rowHeight - 4) / 2.4)));
                const label = entry.artist ? `${entry.artist} — ${entry.title}` : entry.title;
                const text = await fitText(label, { size: px(size), width: textWidth }, px(layout.rowHeight - 3));
                parts.push({ input: text.data, left: px(x + gutter), top: px(y) });
            }
        }
    }

    const tagline = locale === 'ko' ? featured ? '나만의 탑스터 만들기' : 'TopsterTube에서 전곡 듣기' : featured ? 'Make your topster.' : 'Play every track on TopsterTube.';
    const shortUrl = code ? `https://topstertube.vercel.app/${locale}/s/${code}` : null;
    const displayUrl = shortUrl ? shortUrl.replace('https://', '') : 'topstertube.vercel.app';
    const wideArt = format === 'wide' && !withList;
    const footerWidth = px(wideArt ? 492 : layout.width - layout.margin * 2 - (shortUrl ? 112 : 0) - 28);
    const headline = await fitText(tagline, { size: px(wideArt ? 28 : 22), width: footerWidth }, px(wideArt ? 72 : 30));
    const address = await fitText(displayUrl, { size: px(15), width: footerWidth, color: '#aaa' }, px(21));
    parts.push({ input: headline.data, left: px(layout.margin + 28), top: px(layout.footerTop + 3) });
    parts.push({ input: address.data, left: px(layout.margin + 28), top: px(layout.footerTop + (wideArt ? headline.info.height / scale + 18 : 42)) });
    const play = `<svg width="${px(18)}" height="${px(24)}" xmlns="http://www.w3.org/2000/svg"><path d="M0 0L${px(18)} ${px(12)}L0 ${px(24)}Z" fill="${orange}"/></svg>`;
    parts.push({ input: Buffer.from(play), left: px(layout.margin), top: px(layout.footerTop + 4) });
    if (shortUrl) {
        const qr = await QRCode.toBuffer(shortUrl, { width: px(84), margin: 4, errorCorrectionLevel: 'M', color: { dark: '#171717', light: '#ffffff' } });
        parts.push({ input: qr, left: px(wideArt ? layout.margin + 28 : layout.width - layout.margin - 84), top: px(wideArt ? layout.footerTop + 112 : layout.footerTop - 2) });
    }
    return sharp({ create: { width: px(layout.width), height: px(layout.height), channels: 3, background } }).composite(parts).png().toBuffer();
}
