// Logical pixels; PNG downloads render this layout at 2x resolution.
export const MOBILE_ITEMS_PER_PAGE = 7;
export function exportLayout(format = 'square', withList = false, count = 0, scale = 1) {
    const width = format === 'wide' ? 1200 : 1080;
    const height = format === 'wide' ? 630 : format === 'story' ? 1920 : 1080;
    const margin = 48;
    const top = format === 'story' ? 320 : 112;
    const bottom = format === 'story' ? 1560 : height - 144;
    const available = bottom - top;
    const wideArt = format === 'wide' && !withList;
    const gridSize = wideArt ? 500 : Math.round(withList && format !== 'wide' ? (width - margin * 2) * (count > 24 ? .60 : .68) : Math.min(width - margin * 2, available));
    const gridTop = wideArt ? 65 : Math.round(top + (available - gridSize) / 2);
    const gridLeft = wideArt ? width - margin - gridSize : withList ? margin : Math.round((width - gridSize) / 2);
    const listLeft = gridLeft + gridSize + 28;
    const columns = withList ? Math.max(1, Math.ceil(count / (format === 'wide' ? 20 : 26))) : 0;
    const rows = withList ? Math.ceil(count / columns) : 0;
    const rowHeight = rows ? Math.min(80, gridSize / rows) : 0;
    return {
        width, height, scale, margin, gridSize, gridTop, gridLeft, columns, rows, rowHeight,
        listLeft, listTop: gridTop, listWidth: width - margin - listLeft,
        logoTop: format === 'story' ? 150 : wideArt ? 65 : 40,
        footerTop: format === 'story' ? 1630 : wideArt ? 290 : height - 106,
    };
}
