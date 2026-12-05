const { test, expect } = require('@playwright/test');
const fs = require('node:fs');
const path = require('node:path');
const payload = 'v1:m:dQw4w9WgXcQ.jfKfPfyJRdk';

test('export geometry preserves covers, captions and footer across counts and formats', async () => {
    const source = fs.readFileSync(path.join(__dirname, '../lib/exportLayout.js'), 'utf8');
    const { exportLayout } = await import('data:text/javascript,' + encodeURIComponent(source));
    for (const format of ['square', 'wide', 'story']) for (const captions of [false, true]) for (const count of [1, 2, 9, 25, 49, 100]) for (const scale of [1, 2]) {
        const l = exportLayout(format, captions, count, scale);
        expect(l.gridLeft).toBeGreaterThanOrEqual(l.margin);
        expect(l.gridLeft + l.gridSize).toBeLessThanOrEqual(l.width - l.margin);
        expect(l.gridTop + l.gridSize).toBeLessThan(l.height);
        expect(l.footerTop + 84).toBeLessThanOrEqual(l.height);
        if (captions) {
            expect(l.columns * l.rows).toBeGreaterThanOrEqual(count);
            expect(l.listLeft).toBeGreaterThan(l.gridLeft + l.gridSize);
            expect(l.listWidth).toBeGreaterThan(0);
            expect(l.listTop + l.rows * l.rowHeight).toBeLessThanOrEqual(l.gridTop + l.gridSize + .01);
        }
    }
});

test('49-cover exports keep two content choices, conditional readability hint and matching HTML', async ({ page, request }, testInfo) => {
    const ids = Array(49).fill('dQw4w9WgXcQ');
    const album = 'v3:' + Buffer.from(JSON.stringify(['v1:m:' + ids.join('.'), ids.map((id, i) => [i, [id], `한글 앨범 ${i + 1}`, ''])])).toString('base64url');
    await page.route('**/api/shorten', route => route.fulfill({ json: { path: '/s/abcdefghijklmnop' } }));
    await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.copiedImage = text; } } }));
    await page.goto('/ko?edit=1&d=' + album);
    await page.getByRole('button', { name: '공유 / 저장', exact: true }).click();
    await expect(page.locator('.share-panel select')).toHaveCount(0);
    await expect(page.getByRole('group', { name: '이미지 · HTML 구성', exact: true }).getByRole('button')).toHaveCount(2);
    await expect(page.locator('.export-note')).toHaveCount(0);
    await page.getByRole('button', { name: '표지 + 정보', exact: true }).click();
    await expect(page.locator('.export-note')).toContainText('16개 이상');
    await page.getByRole('button', { name: 'HTML 복사', exact: true }).click();
    expect(await page.evaluate(() => window.copiedImage)).toContain('labels=1');
    await page.getByRole('button', { name: '표지만', exact: true }).click();
    await expect(page.locator('.export-note')).toHaveCount(0);
    await page.getByRole('button', { name: 'HTML 복사', exact: true }).click();
    expect(await page.evaluate(() => window.copiedImage)).toContain('labels=0');
    if (testInfo.project.name === 'desktop') for (const labels of [0, 1]) {
        const response = await request.post(`/api/share-card?format=square&labels=${labels}&scale=2&lang=ko`, { data: { payload: album } });
        expect(response.status()).toBe(200);
        const bytes = await response.body();
        expect(bytes.readUInt32BE(16)).toBe(2160);
        expect(bytes.readUInt32BE(20)).toBe(2160);
    }
});

test('all six image variants and Korean exports render without browser fonts', async ({ request }, testInfo) => {
    test.skip(testInfo.project.name !== 'desktop', 'Server-side PNG rendering is independent of viewport.');
    for (const [format, width, height] of [['square', 1080, 1080], ['wide', 1200, 630], ['story', 1080, 1920]]) for (const labels of ['0', '1']) {
        const response = await request.get(`/api/share-card?format=${format}&labels=${labels}&lang=ko&v=4`);
        expect(response.status()).toBe(200);
        const bytes = await response.body();
        expect(bytes.readUInt32BE(16)).toBe(width);
        expect(bytes.readUInt32BE(20)).toBe(height);
    }
    const album = 'v3:' + Buffer.from(JSON.stringify(['v1:m:dQw4w9WgXcQ', [[0, ['dQw4w9WgXcQ'], '경리단 Blockas · 한글 앨범', '']]])).toString('base64url');
    const response = await request.post('/api/share-card?format=square&labels=1&scale=2&lang=ko', { data: { payload: album } });
    expect(response.status()).toBe(200);
    const bytes = await response.body();
    expect(bytes.readUInt32BE(16)).toBe(2160);
    expect(bytes.readUInt32BE(20)).toBe(2160);
    expect((await request.get('/api/share-card?labels=unexpected')).status()).toBe(400);
    expect((await request.post('/api/share-card', { data: { payload: { invalid: true } } })).status()).toBe(400);
});

test('share controls select image composition and ratio, and copy a playable image link', async ({ page }) => {
    let releaseShortLink;
    await page.route('https://noembed.com/**', route => route.fulfill({ json: { title: '가을에서 겨울로', author_name: 'Test artist' } }));
    await page.route('**/api/shorten', async route => {
        await new Promise(resolve => { releaseShortLink = resolve; });
        await route.fulfill({ json: { path: '/s/abcdefghijklmnop' } });
    });
    await page.addInitScript(() => {
        window.copiedImage = '';
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
            writeText: async value => { window.copiedImage = value; },
            write: async items => { window.copiedImage = await (await items[0].getType('text/html')).text(); },
        } });
    });
    await page.goto('/ko?d=' + payload);
    await page.getByRole('button', { name: '공유', exact: true }).click();
    await expect(page.getByRole('button', { name: 'PNG 저장', exact: true })).toBeDisabled();
    await expect.poll(() => Boolean(releaseShortLink)).toBe(true);
    releaseShortLink();
    await expect(page.getByLabel('단축 주소', { exact: true })).toHaveValue(/abcdefghijklmnop$/);
    await page.getByRole('button', { name: '표지 + 정보', exact: true }).click();
    await page.getByRole('button', { name: 'HTML 복사', exact: true }).click();
    const html = await page.evaluate(() => window.copiedImage);
    expect(html).toContain('<a href=');
    expect(html).toContain('/ko/s/abcdefghijklmnop');
    expect(html).toContain('format=square&amp;labels=1&amp;scale=2');
    expect(html).toContain('이미지를 눌러 전곡 듣기');
    await page.evaluate(() => Object.defineProperty(window, 'ClipboardItem', { configurable: true, value: undefined }));
    await page.getByRole('button', { name: 'HTML 복사', exact: true }).click();
    await expect(page.getByText('정보 포함 HTML을 복사했습니다. 글쓰기의 HTML 모드에 붙여넣으세요.', { exact: true })).toBeVisible();
    const requests = [];
    await page.route('**/api/share-card?**', route => {
        requests.push(route.request().url());
        return route.fulfill({ contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jbp0AAAAASUVORK5CYII=', 'base64') });
    });
    const download = page.waitForEvent('download');
    await page.getByRole('button', { name: 'PNG 저장', exact: true }).click();
    expect((await download).suggestedFilename()).toBe('topstertube-square-list.png');
    expect(requests[0]).toContain('format=square&labels=1&scale=2');
    await page.getByRole('button', { name: '표지만', exact: true }).click();
    await page.getByRole('button', { name: 'HTML 복사', exact: true }).click();
    expect(await page.evaluate(() => window.copiedImage)).toContain('labels=0');
    for (const width of [320, 390, 430, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        const button = await page.getByRole('button', { name: '표지 + 정보', exact: true }).boundingBox();
        expect(button.height).toBeGreaterThanOrEqual(44);
    }
    await page.goto('/en?d=' + payload);
    await page.unroute('**/api/shorten');
    await page.route('**/api/shorten', route => route.fulfill({ json: { path: '/s/abcdefghijklmnop' } }));
    await page.getByRole('button', { name: 'Share', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Covers + details', exact: true })).toBeVisible();
    await expect(page.locator('.share-panel select')).toHaveCount(0);
});
