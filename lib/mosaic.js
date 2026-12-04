export const MAX_TRACKS = 49;
const cache = new Map();
const overlaps = (a, b) => a.x < b.x + b.size && b.x < a.x + a.size && a.y < b.y + b.size && b.y < a.y + a.size;

// Merge 2x2 and 3x3 unit blocks, reducing the number of covers by 3 and 8.
// Pinned covers occupy their requested squares; all remaining covers repack.
function packSquare(n, side, pins = []) {
    if (!Number.isInteger(side) || side < 1 || side > 13 || pins.length > n) return null;
    const initial = Array(side * side).fill(false);
    const indices = new Set();
    for (const pin of pins) {
        if (![pin.index, pin.x, pin.y, pin.size].every(Number.isInteger) || pin.index < 0 || pin.index >= n || indices.has(pin.index) || pin.size < 1 || pin.size > 3 || pin.x < 0 || pin.y < 0 || pin.x + pin.size > side || pin.y + pin.size > side) return null;
        indices.add(pin.index);
        for (let y = pin.y; y < pin.y + pin.size; y++) for (let x = pin.x; x < pin.x + pin.size; x++) {
            if (initial[y * side + x]) return null;
            initial[y * side + x] = true;
        }
    }
    if ([2, 3, 5].includes(n)) {
        const tiles = Array(n);
        pins.forEach(({ index, x, y, size }) => { tiles[index] = { x, y, size }; });
        const free = initial.flatMap((filled, cell) => filled ? [] : [{ x: cell % side, y: Math.floor(cell / side), size: 1 }]);
        let cursor = 0;
        for (let i = 0; i < n; i++) if (!tiles[i]) tiles[i] = free[cursor++];
        return tiles.some(tile => !tile) ? null : { side, tiles };
    }
    const difference = side * side - n - pins.reduce((sum, pin) => sum + pin.size ** 2 - 1, 0);
    if (difference < 0) return null;
    let budget = 4000;
    for (let large = Math.floor(difference / 8); large >= 0; large--) {
        const rest = difference - large * 8;
        if (rest % 3) continue;
        const medium = rest / 3;
        if (large + medium > n - pins.length) continue;
        const sizes = [...Array(large).fill(3), ...Array(medium).fill(2)];
        const occupied = [...initial], free = [];
        function place(index, start) {
            if (index === sizes.length) return true;
            if (--budget < 0) return false;
            const size = sizes[index];
            for (let cell = start; cell < side * side; cell++) {
                const x = cell % side, y = Math.floor(cell / side);
                if (x + size > side || y + size > side) continue;
                const cells = [];
                for (let row = y; row < y + size; row++) for (let col = x; col < x + size; col++) cells.push(row * side + col);
                if (cells.some(value => occupied[value])) continue;
                cells.forEach(value => { occupied[value] = true; }); free.push({ x, y, size });
                if (place(index + 1, sizes[index + 1] === size ? cell + 1 : 0)) return true;
                free.pop(); cells.forEach(value => { occupied[value] = false; });
            }
            return false;
        }
        if (!place(0, 0)) continue;
        occupied.forEach((value, cell) => { if (!value) free.push({ x: cell % side, y: Math.floor(cell / side), size: 1 }); });
        free.sort((a, b) => a.y - b.y || a.x - b.x);
        const tiles = Array(n);
        pins.forEach(({ index, x, y, size }) => { tiles[index] = { x, y, size }; });
        let cursor = 0;
        for (let i = 0; i < n; i++) if (!tiles[i]) tiles[i] = free[cursor++];
        if (cursor !== free.length || tiles.some(tile => !tile)) return null;
        return { side, tiles };
    }
    return null;
}

export function createMosaic(count, composition) {
    // Preserve existing links containing up to 100 tracks.
    const n = Math.max(1, Math.min(100, Math.trunc(count) || 1));
    if (composition?.pins?.length) {
        const packed = packSquare(n, composition.side, composition.pins);
        if (packed) return packed;
        throw new Error('Invalid cover composition');
    }
    if (cache.has(n)) return cache.get(n);
    const minimum = Math.ceil(Math.sqrt(n));
    if (![2, 3, 5].includes(n)) for (let side = minimum; side <= minimum + 3; side++) {
        const result = packSquare(n, side);
        if (result) { cache.set(n, result); return result; }
    }
    const result = { side: minimum, tiles: Array.from({ length: n }, (_, i) => ({ x: i % minimum, y: Math.floor(i / minimum), size: 1 })) };
    cache.set(n, result);
    return result;
}

export function placeCover(count, composition, index, x, y, size, exactSize = false) {
    const layout = createMosaic(count, composition);
    // A finer canvas gives surrounding covers room to resize. If necessary,
    // reduce the requested tile; a failed placement never loses edits.
    for (const candidate of exactSize ? [size] : [...new Set([size, 2, 1])].filter(value => value <= size)) {
        for (let side = layout.side; side <= Math.min(13, layout.side + 3); side++) {
            const pin = { index, x: Math.max(0, Math.min(side - candidate, Math.floor(x / layout.side * side))), y: Math.max(0, Math.min(side - candidate, Math.floor(y / layout.side * side))), size: candidate };
            // Explicit size changes constrain only the selected cover; the
            // other covers are free to grow or shrink to fill the canvas.
            const pins = exactSize ? [] : (composition?.pins || []).filter(other => other.index !== index && !overlaps(pin, other));
            const next = { side, pins: [...pins, pin].sort((a, b) => a.index - b.index) };
            if (packSquare(count, next.side, next.pins)) return next;
        }
    }
    return null;
}

export function orderByPlacement(tracks, composition) {
    const layout = createMosaic(tracks.length, composition);
    const order = tracks.map((_, index) => index).sort((a, b) => layout.tiles[a].y - layout.tiles[b].y || layout.tiles[a].x - layout.tiles[b].x);
    const indices = new Map(order.map((oldIndex, newIndex) => [oldIndex, newIndex]));
    return {
        tracks: order.map(index => tracks[index]),
        composition: { ...composition, pins: composition.pins.map(pin => ({ ...pin, index: indices.get(pin.index) })).sort((a, b) => a.index - b.index) },
        indices,
    };
}

export function restoreTrackOrder(tracks, original) {
    const remaining = tracks.filter(Boolean);
    const ordered = [];
    for (const previous of original) {
        // Keep current timestamps and removals while restoring the source order.
        let index = remaining.indexOf(previous);
        const sameAlbum = track => Boolean(track.album) === Boolean(previous.album) && (!track.album ||
            (track.album.playlist === previous.album.playlist && track.album.tracks.map(item => item.id).join(',') === previous.album.tracks.map(item => item.id).join(',')));
        if (index < 0) index = remaining.findIndex(track => track.id === previous.id && track.t === previous.t && sameAlbum(track));
        if (index < 0) index = remaining.findIndex(track => track.id === previous.id && sameAlbum(track));
        if (index >= 0) ordered.push(...remaining.splice(index, 1));
    }
    return [...ordered, ...remaining];
}
