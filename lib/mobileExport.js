import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import QRCode from 'qrcode';
import { zipSync } from 'fflate';
import { decodeTopsterData, encodeTopsterData } from './topsterPayload';
import { createMosaic } from './mosaic';
import { exportEntries } from './exportMetadata';
import { textImage, fitText } from './exportText';
import { renderTopsterImage } from '../pages/api/topster.png';
import { MOBILE_ITEMS_PER_PAGE } from './exportLayout';

export const ITEMS_PER_PAGE = MOBILE_ITEMS_PER_PAGE;
const width = 1080, pageHeight = 1920, rowHeight = 180, rowTop = 340;
const background = '#171717';
const badRequest = message => Object.assign(new Error(message), { statusCode: 400 });

// Mobile typography is fixed at 54/48px: ~16/14px on a 320px screen.
// Gallery geometry and playback data stay untouched; only the export changes.
export async function createMobileExport({ payload, locale = 'ko', code }) {
    const data = decodeTopsterData(payload);
    const covers = data.links.filter(Boolean);
    if (!covers.length) throw badRequest('An image needs a cover');
    const pageCount = 1 + Math.ceil(covers.length / ITEMS_PER_PAGE);
    const mark = await sharp(await fs.readFile(path.join(process.cwd(), 'public/brand/wordmark-v3.png'))).resize(190).png().toBuffer();
    let entriesPromise, gridPromise;
    const thumbs = new Map();
    const entries = () => entriesPromise ||= exportEntries(covers, locale);
    const grid = () => gridPromise ||= (async () => {
        const cells = data.theme === 'mosaic' ? createMosaic(covers.length, data.composition).side : data.theme === 'classic' ? 10 : Math.max(data.w, data.h);
        const raw = await renderTopsterImage({ d: payload, cell: Math.min(1200, Math.ceil(984 / cells)), gap: 3 }, { maxCell: 1200 });
        return sharp(raw).resize(984, 984, { fit: 'contain', background }).png().toBuffer();
    })();
    const thumb = id => {
        if (!thumbs.has(id)) thumbs.set(id, renderTopsterImage({ d: encodeTopsterData({ theme: 'mosaic', links: [{ id, t: 0 }] }), cell: 144, gap: 0 }).then(raw => sharp(raw).resize(144, 144).png().toBuffer()));
        return thumbs.get(id);
    };

    async function header(page) {
        const parts = [{ input: mark, left: 48, top: 150 }];
        if (page !== undefined) {
            const count = await textImage(`${page + 1} / ${pageCount}`, { size: 36, color: '#aaa' });
            parts.push({ input: count.data, left: width - 48 - count.info.width, top: 150 });
        }
        return parts;
    }
    async function heading(value, y = 250) {
        const text = await fitText(value, { size: 48, width: 984 }, 64);
        return { input: text.data, left: 48, top: y };
    }
    async function footer(y) {
        const short = code ? `topstertube.vercel.app/${locale}/s/${code}` : 'topstertube.vercel.app';
        const label = await fitText(locale === 'ko' ? 'TopsterTube에서 전곡 듣기' : 'Play every track on TopsterTube.', { size: 44, width: 812 }, 112);
        const address = await fitText(short, { size: 26, width: 812, color: '#aaa' }, 42);
        const parts = [{ input: label.data, left: 48, top: y }, { input: address.data, left: 48, top: y + label.info.height + 16 }];
        if (code) parts.push({ input: await QRCode.toBuffer('https://' + short, { width: 120, margin: 4, errorCorrectionLevel: 'M' }), left: 912, top: y });
        return parts;
    }
    async function rows(start, end, top) {
        const metadata = await entries();
        return (await Promise.all(covers.slice(start, end).map(async (cover, offset) => {
            const index = start + offset, y = top + offset * rowHeight;
            const entry = metadata[index];
            const [image, number, title] = await Promise.all([
                thumb(cover.id), textImage(String(index + 1).padStart(2, '0'), { size: 32, color: '#999' }),
                fitText(entry.title, { size: 54, width: 752 }, 112),
            ]);
            const parts = [{ input: image, left: 48, top: y + 10 }, { input: number.data, left: 218, top: y + 4 }, { input: title.data, left: 280, top: y }];
            if (entry.artist) {
                const artist = await fitText(entry.artist, { size: 48, width: 752, color: '#aaa' }, 52);
                parts.push({ input: artist.data, left: 280, top: y + title.info.height + 8 });
            }
            return parts;
        }))).flat();
    }
    async function render(page = 0) {
        if (!Number.isInteger(page) || page < 0 || page >= pageCount) throw badRequest('Invalid image page');
        const parts = await header(page);
        if (page === 0) {
            parts.push(await heading(locale === 'ko' ? `${covers.length}개 표지` : `${covers.length} covers`));
            parts.push({ input: await grid(), left: 48, top: 360 });
        } else {
            const start = (page - 1) * ITEMS_PER_PAGE, end = Math.min(covers.length, start + ITEMS_PER_PAGE);
            const label = locale === 'ko' ? '음악 목록' : 'Music collection';
            parts.push(await heading(`${label} · ${String(start + 1).padStart(2, '0')}–${String(end).padStart(2, '0')}`));
            parts.push(...await rows(start, end, rowTop));
        }
        parts.push(...await footer(1640));
        return sharp({ create: { width, height: pageHeight, channels: 3, background } }).composite(parts).png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer();
    }
    async function longImage() {
        const top = 1460, height = top + covers.length * rowHeight + 220;
        const parts = await header();
        parts.push({ input: await grid(), left: 48, top: 300 });
        parts.push(await heading(locale === 'ko' ? '음악 목록' : 'Music collection', 1350));
        parts.push(...await rows(0, covers.length, top));
        parts.push(...await footer(height - 180));
        return sharp({ create: { width, height, channels: 3, background } }).composite(parts).png({ compressionLevel: 9, adaptiveFiltering: true }).toBuffer();
    }
    async function bundle() {
        const files = {};
        for (let page = 0; page < pageCount; page++) files[`${String(page + 1).padStart(2, '0')}-${page ? 'list' : 'topster'}.png`] = await render(page);
        return Buffer.from(zipSync(files, { level: 0 }));
    }
    return { render, longImage, bundle, pageCount };
}
