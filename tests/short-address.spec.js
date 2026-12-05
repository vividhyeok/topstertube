const { test, expect } = require('@playwright/test');
const ids = ['dQw4w9WgXcQ', 'jfKfPfyJRdk'];
const albumPayload = 'v3:' + Buffer.from(JSON.stringify(['v1:m:' + ids.join('.'), ids.map((id, i) => [i, [id], `앨범 ${i + 1}`, ''])])).toString('base64url');
const shortPath = '/s/abcdefghijklmnop';

test('preparing the short address preserves playback and the selected view', async ({ page }) => {
    let release;
    await page.route('**/api/shorten', async route => {
        await new Promise(resolve => { release = resolve; });
        await route.fulfill({ json: { path: shortPath } });
    });
    await page.addInitScript(() => {
        window.players = 0;
        window.YT = { Player: function(host, options) {
            window.players++;
            const frame = document.createElement('iframe'); host.replaceWith(frame);
            let state = 1;
            const player = { playVideo() { state = 1; options.events.onStateChange({ data: 1 }); }, pauseVideo() { state = 2; options.events.onStateChange({ data: 2 }); }, getPlayerState() { return state; }, getCurrentTime() { return 30; }, getDuration() { return 200; }, stopVideo() { state = 0; }, loadVideoById() {}, destroy() { frame.remove(); } };
            setTimeout(() => options.events.onReady({ target: player }), 5);
            return player;
        } };
    });
    await page.goto('/ko?d=' + albumPayload);
    await expect.poll(() => Boolean(release)).toBe(true);
    await page.getByRole('button', { name: '재생', exact: true }).click();
    await expect(page.getByRole('button', { name: '일시정지', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'List', exact: true }).click();
    release();
    await expect(page).toHaveURL(/\/ko\/s\/abcdefghijklmnop$/);
    await expect(page.getByRole('button', { name: '일시정지', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'List', exact: true })).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => window.players)).toBe(1);
});

test('album views automatically show a short address before sharing without losing the collection', async ({ page }) => {
    let requests = 0;
    await page.route('**/api/shorten', route => { requests++; return route.fulfill({ json: { path: shortPath } }); });
    await page.goto('/ko?d=' + albumPayload);
    await expect(page).toHaveURL(/\/ko\/s\/abcdefghijklmnop$/);
    await expect(page.locator('.grid-item')).toHaveCount(2);
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await expect(page.locator('.album-list-item')).toHaveCount(2);
    await page.getByRole('button', { name: '공유', exact: true }).click();
    await expect(page.getByLabel('단축 주소', { exact: true })).toHaveValue(/\/ko\/s\/abcdefghijklmnop$/);
    expect(requests).toBe(1);
    await page.getByRole('button', { name: '닫기', exact: true }).click();
    await page.getByRole('link', { name: '편집', exact: true }).click();
    await expect(page.locator('.editor-grid > button')).toHaveCount(2);
});

test('gallery and album list share wide space and respond to container width, not device identity', async ({ page }) => {
    await page.route('**/api/shorten', route => route.fulfill({ json: { path: shortPath } }));
    await page.goto('/ko?d=' + albumPayload);
    await page.setViewportSize({ width: 1440, height: 1000 });
    await expect(page.locator('.list-container')).toBeVisible();
    const gallery = await page.locator('.grid-container').boundingBox();
    const list = await page.locator('.list-container').boundingBox();
    expect(list.x).toBeGreaterThanOrEqual(gallery.x + gallery.width);
    await page.locator('.collection-shell').evaluate(el => { el.style.width = '850px'; });
    await expect(page.locator('.list-container')).toBeHidden();
    await page.locator('.collection-shell').evaluate(el => { el.style.width = ''; });
    for (const width of [320, 390, 430, 1000]) {
        await page.setViewportSize({ width, height: 844 });
        await expect(page.locator('.list-container')).toBeHidden();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.getByRole('button', { name: 'List', exact: true }).click();
        await expect(page.locator('.list-container')).toBeVisible();
        await page.getByRole('button', { name: 'Topster', exact: true }).click();
    }
});

test('short-address failure preserves albums and retry succeeds outside the share sheet', async ({ page }) => {
    await page.route('**/api/shorten', route => route.fulfill({ status: 503, json: { error: '저장소 연결 오류' } }));
    await page.goto('/ko?d=' + albumPayload);
    await expect(page.getByText('단축 주소를 준비하지 못했습니다. 현재 탑스터는 유지됩니다.', { exact: false })).toBeVisible();
    await expect(page.locator('.grid-item')).toHaveCount(2);
    await page.route('**/api/shorten', route => route.fulfill({ json: { path: shortPath } }));
    await page.getByRole('button', { name: '다시 시도', exact: true }).click();
    await expect(page).toHaveURL(/\/ko\/s\/abcdefghijklmnop$/);
    await expect(page.locator('.grid-item')).toHaveCount(2);
    await expect(page.locator('.short-address-error')).toHaveCount(0);
});

test('opening the completed editor snapshot saves a short address without opening sharing', async ({ page }) => {
    let requests = 0;
    await page.route('**/api/shorten', route => { requests++; return route.fulfill({ json: { path: shortPath } }); });
    await page.route(/\/_next\/data\/.*\/s\/abcdefghijklmnop\.json/, route => route.fulfill({ json: { pageProps: { payload: albumPayload, shareCode: 'abcdefghijklmnop' }, __N_SSP: true } }));
    await page.goto('/en?edit=1&d=' + albumPayload);
    await expect(page.locator('.editor-grid > button')).toHaveCount(2);
    expect(requests).toBe(0);
    await page.getByRole('link', { name: 'Open my topster', exact: true }).click();
    await expect(page).toHaveURL(/\/en\/s\/abcdefghijklmnop$/);
    await expect(page.locator('.grid-item')).toHaveCount(2);
    expect(requests).toBe(1);
});

test('large session previews retain every album while the address changes to a short URL', async ({ page }) => {
    const tracks = Array(400).fill(ids[0]);
    const large = 'v3:' + Buffer.from(JSON.stringify(['v1:m:' + ids[0] + '.' + ids[0], [[0, tracks, '첫 앨범', ''], [1, tracks, '두 번째 앨범', '']]])).toString('base64url');
    expect(large.length).toBeGreaterThan(5000);
    await page.addInitScript(payload => sessionStorage.setItem('topstertube:preview', payload), large);
    await page.route('**/api/shorten', route => route.fulfill({ json: { path: shortPath } }));
    await page.goto('/ko?preview=1');
    await expect(page).toHaveURL(/\/ko\/s\/abcdefghijklmnop$/);
    await expect(page.locator('.grid-item')).toHaveCount(2);
    await expect(page.locator('.collection-count')).toContainText('총 800곡');
    await page.getByRole('link', { name: '편집', exact: true }).click();
    await expect(page.locator('.editor-grid > button')).toHaveCount(2);
});
