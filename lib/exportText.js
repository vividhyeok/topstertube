import path from 'node:path';
import sharp from 'sharp';

const fontfile = path.join(process.cwd(), 'public/fonts/WantedSansExport.ttf');
export const escapeText = value => String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Explicitly embed the complete Korean font. No platform/system-font fallback.
export async function textImage(text, { size = 20, color = '#eeede9', width, spacing = 0 } = {}) {
    return sharp({ text: {
        text: `<span foreground="${color}" letter_spacing="${Math.round(spacing * 1024)}">${escapeText(text)}</span>`,
        font: `Wanted Sans Variable ${size}`, fontfile, rgba: true, dpi: 72,
        ...(width ? { width: Math.max(1, Math.floor(width)), wrap: 'word-char' } : {}),
    } }).png().toBuffer({ resolveWithObject: true });
}

export async function fitText(text, options, maxHeight) {
    let rendered = await textImage(text || ' ', options);
    if (rendered.info.height <= maxHeight) return rendered;
    const letters = Array.from(text);
    let low = 0, high = letters.length;
    let best = await textImage('…', options);
    while (low <= high) {
        const middle = Math.floor((low + high) / 2);
        rendered = await textImage(letters.slice(0, middle).join('').trimEnd() + '…', options);
        if (rendered.info.height <= maxHeight) { best = rendered; low = middle + 1; }
        else high = middle - 1;
    }
    return best;
}
