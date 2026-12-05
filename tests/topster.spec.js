const { test, expect } = require('@playwright/test');
const payload = 'v1:g2x1:dQw4w9WgXcQ~1q.jfKfPfyJRdk';
// Navigation fixtures must not be intercepted by the installed offline worker.
// PWA behavior is exercised separately in pwa.spec.js.
test.use({ serviceWorkers: 'block' });

async function openTrackSettings(page) {
    const details = page.locator('.track-details');
    if (await details.count() && await details.getAttribute('open') === null) await details.locator('summary').click();
}

async function openImport(page) {
    if (!await page.getByLabel('음악 링크', { exact: true }).isVisible()) await page.getByRole('button', { name: '음악 가져오기', exact: true }).click();
}
async function fillMusic(page, value) {
    await openImport(page);
    await page.getByLabel('음악 링크', { exact: true }).fill(value);
}

test.beforeEach(async ({ page }) => {
    await page.route('**/api/shorten', route => route.fulfill({ status: 503, json: { error: '저장소 연결 오류' } }));
    await page.route('https://noembed.com/**', route => {
        const id = new URL(new URL(route.request().url()).searchParams.get('url')).searchParams.get('v');
        return route.fulfill({ json: { title: id, author_name: 'Test artist' } });
    });
});

test('edit, reorder, undo, restore draft and retain start time in player', async ({ page }) => {
    await page.goto('/');
    await fillMusic(page, 'https://youtu.be/dQw4w9WgXcQ?t=1m2s\nhttps://music.youtube.com/watch?v=jfKfPfyJRdk');
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await page.getByRole('button', { name: '1번 곡 편집', exact: true }).click();
    await openTrackSettings(page);
    await expect(page.getByLabel('1번 곡 시작 시간 (초)')).toHaveValue('62');
    await page.getByRole('button', { name: '닫기', exact: true }).click();
    await page.getByRole('tab', { name: '곡 순서', exact: true }).click();
    await page.getByRole('button', { name: '2번 곡 순서 변경', exact: true }).focus();
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('.edit-tracks li').first()).toContainText('jfKfPfyJRdk');
    await page.getByRole('button', { name: '실행 취소', exact: true }).click();
    await page.reload();
    await expect(page.locator('.edit-tracks li')).toHaveCount(2);
    await page.getByRole('button', { name: '1번 곡 편집', exact: true }).click();
    await openTrackSettings(page);
    await expect(page.getByLabel('1번 곡 시작 시간 (초)')).toHaveValue('62');
    await page.getByRole('button', { name: '닫기', exact: true }).click();
    await page.getByRole('link', { name: '내 탑스터 재생하기' }).click();
    await expect(page.locator('#track-list li a')).toHaveCount(2);
    expect(new URL(page.url()).searchParams.get('d')).toBe('v1:m:dQw4w9WgXcQ~1q.jfKfPfyJRdk');
    await page.getByRole('link', { name: '편집', exact: true }).click();
    await page.getByRole('button', { name: '1번 곡 편집', exact: true }).click();
    await openTrackSettings(page);
    await expect(page.getByLabel('1번 곡 시작 시간 (초)')).toHaveValue('62');
});

test('sharing automatically creates a short link, with original link fallback', async ({ page }) => {
    let requests = 0;
    await page.route('**/api/shorten', route => { requests++; return route.fulfill({ status: 200, json: { path: '/s/abcdefghijklmnop' } }); });
    await page.goto('/?edit=1&d=' + encodeURIComponent(payload));
    await page.getByRole('button', { name: '공유 / 저장', exact: true }).click();
    await expect(page.getByLabel('단축 주소', { exact: true })).toHaveValue(/\/ko\/s\/abcdefghijklmnop$/);
    expect(requests).toBe(1);
    await page.getByRole('button', { name: '닫기', exact: true }).click();
    await page.getByRole('button', { name: '1번 곡 편집', exact: true }).click();
    await openTrackSettings(page);
    await page.getByLabel('1번 곡 시작 시간 (초)').fill('12');
    await page.getByRole('button', { name: '닫기', exact: true }).click();
    await page.route('**/api/shorten', route => route.fulfill({ status: 503, json: { error: '저장소 연결 오류' } }));
    await page.getByRole('button', { name: '공유 / 저장', exact: true }).click();
    await expect(page.getByText('저장소 연결 오류', { exact: true })).toBeVisible();
    await expect(page.getByLabel('원본 공유 주소')).toHaveValue(/d=.*~c/);
    await expect(page.getByRole('button', { name: '다시 시도', exact: true })).toBeEnabled();
});

test('legacy links, classic layout, mobile overflow and keyboard cover navigation', async ({ page }) => {
    await page.goto('/?theme=classic&link1=dQw4w9WgXcQ%3Ft%3D62&link42=jfKfPfyJRdk');
    await expect(page.locator('.grid-item')).toHaveCount(42);
    await expect(page.locator('#track-list li a')).toHaveCount(2);
    await expect(page.getByRole('button', { name: '다음 곡', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.locator('.grid-item[role=button]').first().focus();
    await expect(page.locator('.grid-item[role=button]').first()).toBeFocused();
});

test('invalid input and shape suggestions do not discard tracks', async ({ page }) => {
    await page.goto('/');
    await fillMusic(page, 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ');
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await expect(page.locator('.edit-tracks li')).toHaveCount(0);
    await fillMusic(page, Array(5).fill('dQw4w9WgXcQ').join('\n'));
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await page.getByRole('button', { name: /같은 크기/ }).click();
    await expect(page.getByRole('button', { name: /같은 크기/ })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.edit-tracks li')).toHaveCount(5);
});

test('API rejects invalid payload, foreign origin, oversized body, unsupported method and unknown code', async ({ request }) => {
    expect((await request.get('/api/shorten')).status()).toBe(405);
    for (const value of ['https://evil.example', 'v1:g3x3:', 'v1:g3x3:invalid', 'v1:g3x3:dQw4w9WgXcQ~zzzzzzzz']) {
        expect((await request.post('/api/shorten', { data: { payload: value } })).status()).toBe(400);
    }
    expect((await request.post('/api/shorten', { data: { payload }, headers: { origin: 'https://evil.example' } })).status()).toBe(403);
    expect((await request.post('/api/shorten', { data: { payload: 'x'.repeat(5000) } })).status()).toBe(413);
    expect((await request.get('/s/bad')).status()).toBe(404);
});

test('player controls reuse one iframe, pause, advance and restore position', async ({ page }) => {
    await page.addInitScript(() => {
        window.YT = { Player: function(host, options) {
            const frame = document.createElement('iframe'); frame.title = 'YouTube test player'; host.replaceWith(frame);
            let state = 1, time = options.playerVars.start || 0;
            window.lastPlayerStart = time;
            const player = { playVideo() { state = 1; options.events.onStateChange({ data: 1 }); }, pauseVideo() { state = 2; options.events.onStateChange({ data: 2 }); }, stopVideo() { state = 0; }, getPlayerState() { return state; }, getCurrentTime() { return window.playbackTime ?? time; }, getDuration() { return 240; }, seekTo(t) { time = t; }, loadVideoById(v) { time = v.startSeconds; player.playVideo(); }, destroy() { frame.remove(); } };
            window.endCurrentTrack = () => { state = 0; options.events.onStateChange({ data: 0 }); };
            setTimeout(() => options.events.onReady({ target: player }), 10); return player;
        } };
    });
    await page.goto('/?d=' + encodeURIComponent(payload));
    await page.getByRole('button', { name: '재생', exact: true }).click();
    await expect(page.getByRole('button', { name: '일시정지', exact: true })).toBeVisible();
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await expect(page.getByRole('button', { name: '일시정지', exact: true })).toBeVisible();
    await page.evaluate(() => window.endCurrentTrack());
    await expect(page.locator('#track-list li').nth(1)).toContainText('▶');
    await expect(page.getByRole('button', { name: '일시정지', exact: true })).toBeVisible();
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await page.getByRole('button', { name: '이전 곡', exact: true }).click();
    await expect(page.locator('#track-list li').first()).toContainText('▶');
    await page.getByRole('button', { name: '일시정지', exact: true }).click();
    await expect(page.getByRole('button', { name: '재생', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '다음 곡', exact: true }).click();
    await expect(page.locator('.player-host iframe')).toHaveCount(1);
    await expect(page.locator('#track-list li').nth(1)).toContainText('▶');
    await page.evaluate(() => { window.playbackTime = 73; });
    await expect.poll(async () => page.evaluate(() => JSON.parse(sessionStorage.getItem('topstertube:playback') || '{}').index)).toBe(1);
    await page.reload();
    await expect(page.getByRole('button', { name: '이어듣기', exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: '재생', exact: true }).click();
    await expect(page.locator('#track-list li').nth(1)).toContainText('▶');
    await expect.poll(() => page.evaluate(() => window.lastPlayerStart)).toBe(73);
    const size = await page.locator('.player-overlay').boundingBox();
    expect(size.width).toBeGreaterThanOrEqual(200);
    expect(size.height).toBeGreaterThanOrEqual(200);
});

test('playlist import runs once and respects chosen capacity', async ({ page }) => {
    await page.addInitScript(() => {
        window.createdPlayers = 0;
        window.YT = { Player: function(host, options) {
            window.createdPlayers++;
            const player = { cuePlaylist() {}, getPlaylist() { return Array(8).fill('dQw4w9WgXcQ'); }, destroy() { host.remove(); } };
            setTimeout(() => options.events.onReady({ target: player }), 10); return player;
        } };
    });
    await page.goto('/');
    await fillMusic(page, 'https://music.youtube.com/playlist?list=PL1234567890');
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await expect(page.locator('.edit-tracks li')).toHaveCount(8);
    await expect(page.getByText(/8곡으로 교체했습니다/)).toBeVisible();
    expect(await page.evaluate(() => window.createdPlayers)).toBe(1);
});

test('collection views keep one player and reset shared landing to Topster', async ({ page }, testInfo) => {
    await page.addInitScript(() => {
        window.createdPlayers = 0;
        window.YT = { Player: function(host, options) {
            window.createdPlayers++;
            const frame = document.createElement('iframe'); frame.title = 'YouTube test player'; host.replaceWith(frame);
            let state = 1;
            const player = { playVideo() { state = 1; options.events.onStateChange({ data: 1 }); }, pauseVideo() { state = 2; options.events.onStateChange({ data: 2 }); }, stopVideo() { window.playbackStopped = true; options.events.onStateChange({ data: 0 }); }, getPlayerState() { return state; }, getCurrentTime() { return 62; }, getDuration() { return 240; }, loadVideoById() {}, destroy() { frame.remove(); } };
            setTimeout(() => options.events.onReady({ target: player }), 10); return player;
        } };
    });
    await page.goto('/?d=' + encodeURIComponent(payload));
    await expect(page.getByRole('button', { name: 'Topster', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.grid-container')).toBeVisible();
    if (testInfo.project.name === 'desktop') await expect(page.locator('#track-list')).toBeVisible();
    else await expect(page.locator('#track-list')).toBeHidden();
    await page.getByRole('button', { name: '재생', exact: true }).click();
    await expect(page.locator('.player-host iframe')).toHaveCount(1);
    for (const mode of ['List', 'Player', 'Topster']) {
        await page.getByRole('button', { name: mode, exact: true }).click();
        await expect(page.locator('.player-overlay')).toBeVisible();
        const rect = await page.locator('.player-overlay').boundingBox();
        expect(rect.width).toBeGreaterThanOrEqual(200);
        expect(rect.height).toBeGreaterThanOrEqual(200);
    }
    expect(await page.evaluate(() => window.createdPlayers)).toBe(1);
    await expect(page.locator('.now-playing-artist')).toHaveText('Test artist');
    await expect(page.locator('.grid-item.active-cover')).toHaveCount(0);
    for (const width of [320, 390, 430, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        await expect.poll(async () => (await page.locator('.transport').boundingBox()).height).toBeLessThanOrEqual(64);
        const dock = await page.locator('.player-overlay').boundingBox();
        expect(dock.width).toBe(200);
        expect(dock.height).toBe(200);
        expect(dock.x).toBeGreaterThanOrEqual(0);
        expect(dock.y).toBeGreaterThanOrEqual(0);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await expect(page.locator('.player-header .wordmark')).toBeVisible();
    }
    await page.getByRole('button', { name: '재생 종료', exact: true }).click();
    await expect(page.locator('.player-overlay')).toBeHidden();
    expect(await page.evaluate(() => window.playbackStopped)).toBe(true);
    await expect(page.locator('.stop-playback')).toHaveCount(0);
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await expect(page.locator('#track-list')).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'Topster', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('touch sheet moves to any position, undo restores, Escape restores focus', async ({ page }) => {
    await page.goto('/?edit=1&d=' + encodeURIComponent(payload));
    const cover = page.getByRole('button', { name: '1번 곡 편집', exact: true });
    await cover.click();
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    await openTrackSettings(page);
    await page.getByLabel('이동할 순서').selectOption('1');
    await expect(sheet).toHaveAttribute('aria-label', '2번 곡 편집');
    await page.getByRole('button', { name: '닫기', exact: true }).click();
    await expect(cover).toBeFocused();
    await expect(page.locator('.edit-tracks li').nth(1)).toContainText('dQw4w9WgXcQ');
    await page.getByRole('button', { name: '실행 취소', exact: true }).click();
    await expect(page.locator('.edit-tracks li').first()).toContainText('dQw4w9WgXcQ');
    await cover.click();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
    await expect(cover).toBeFocused();
});

test('42 tracks automatically form a mosaic and keep all tracks when changing shape', async ({ page }) => {
    await page.addInitScript(() => {
        window.YT = { Player: function(host, options) {
            const player = { cuePlaylist() {}, getPlaylist() { return Array(42).fill('dQw4w9WgXcQ'); }, destroy() { host.remove(); } };
            setTimeout(() => options.events.onReady({ target: player }), 10); return player;
        } };
    });
    await page.goto('/');
    await expect(page.getByRole('group', { name: '탑스터 모양 제안' })).toHaveCount(0);
    await fillMusic(page, 'https://music.youtube.com/playlist?list=PL1234567890');
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await expect(page.locator('.edit-tracks li')).toHaveCount(42);
    await expect(page.locator('.editor-grid')).toHaveClass(/editor-mosaic/);
    await expect(page.locator('.editor-grid > button')).toHaveCount(42);
    await page.getByRole('button', { name: /같은 크기/ }).click();
    await expect(page.locator('.editor-grid > button')).toHaveCount(49);
    await expect(page.locator('.edit-tracks li')).toHaveCount(42);
    await page.getByRole('button', { name: '실행 취소', exact: true }).click();
    await expect(page.locator('.editor-grid')).toHaveClass(/editor-mosaic/);
    await page.reload();
    await expect(page.locator('.editor-grid')).toHaveClass(/editor-mosaic/);
    await expect(page.locator('.edit-tracks li')).toHaveCount(42);
});

test('over-limit playlists are rejected intact with an exact removal count', async ({ page }) => {
    await page.addInitScript(() => {
        window.YT = { Player: function(host, options) {
            const player = { cuePlaylist() {}, getPlaylist() { return Array(49).fill('dQw4w9WgXcQ'); }, destroy() { host.remove(); } };
            setTimeout(() => options.events.onReady({ target: player }), 10); return player;
        } };
    });
    await page.goto('/?edit=1&d=' + encodeURIComponent(payload));
    await openImport(page);
    await page.getByLabel('기존 목록에 추가', { exact: true }).check();
    await fillMusic(page, 'https://www.youtube.com/playlist?list=PL1234567890');
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await expect(page.getByText(/최대 49곡까지/)).toContainText('2곡을 재생목록에서 삭제');
    await expect(page.locator('.edit-tracks li')).toHaveCount(2);
    await fillMusic(page, Array(48).fill('dQw4w9WgXcQ').join('\n'));
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await expect(page.getByText(/최대 49곡까지/)).toContainText('1곡을 삭제');
    await expect(page.locator('.edit-tracks li')).toHaveCount(2);
});

test('restricted playlist reports a useful error and preserves existing music', async ({ page }) => {
    await page.addInitScript(() => {
        window.YT = { Player: function(host, options) {
            const player = { cuePlaylist() { options.events.onError({ data: 100 }); }, destroy() { host.remove(); } };
            setTimeout(() => options.events.onReady({ target: player }), 10); return player;
        } };
    });
    await page.goto('/?edit=1&d=' + encodeURIComponent(payload));
    await fillMusic(page, 'https://www.youtube.com/playlist?list=PL1234567890');
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await expect(page.getByText(/비공개·삭제 또는 재생 제한된 목록/)).toBeVisible();
    await expect(page.locator('.edit-tracks li')).toHaveCount(2);
    await expect(page.getByRole('button', { name: '+ 음악 추가', exact: true })).toBeEnabled();
});

for (const width of [320, 360, 390, 430]) {
    test(`layout and controls stay within ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.goto('/');
        await expect(page.getByLabel('음악 링크')).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.getByRole('button', { name: '샘플로 시작하기', exact: true }).click();
        await page.getByRole('button', { name: '1번 곡 편집', exact: true }).click();
        const dialog = await page.getByRole('dialog').boundingBox();
        expect(dialog.x).toBeGreaterThanOrEqual(0); expect(dialog.width).toBeLessThanOrEqual(width);
        await page.getByRole('button', { name: '닫기', exact: true }).click();
        await page.getByRole('link', { name: '내 탑스터 재생하기' }).click();
        await expect(page.getByRole('button', { name: 'Topster', exact: true })).toBeVisible();
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        for (const label of ['이전 곡', '재생', '다음 곡']) {
            const box = await page.getByRole('button', { name: label, exact: true }).boundingBox();
            expect(box.width).toBeGreaterThanOrEqual(44); expect(box.height).toBeGreaterThanOrEqual(44);
        }
        await page.getByRole('button', { name: 'Player', exact: true }).click();
        const repeat = await page.getByRole('button', { name: '전체 반복', exact: true }).boundingBox();
        expect(repeat.width).toBeGreaterThanOrEqual(44); expect(repeat.height).toBeGreaterThanOrEqual(44);
    });
}

test('square packing preserves every track for all counts 1–100', async () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const source = fs.readFileSync(path.join(__dirname, '../lib/mosaic.js'), 'utf8');
    const { createMosaic, MAX_TRACKS } = await import('data:text/javascript,' + encodeURIComponent(source));
    expect(MAX_TRACKS).toBe(49);
    for (let count = 1; count <= 100; count++) {
        const layout = createMosaic(count);
        expect(layout.tiles).toHaveLength(count);
        const cells = new Set();
        for (const tile of layout.tiles) {
            expect(tile.size).toBeGreaterThan(0);
            for (let y = tile.y; y < tile.y + tile.size; y++) for (let x = tile.x; x < tile.x + tile.size; x++) {
                expect(x).toBeLessThan(layout.side); expect(y).toBeLessThan(layout.side);
                const key = `${x},${y}`;
                expect(cells.has(key)).toBe(false); cells.add(key);
            }
        }
        if (![2, 3, 5].includes(count)) expect(cells.size).toBe(layout.side ** 2);
    }
});

test('English routes cover creation, touch editing, sharing and help', async ({ page }) => {
    await page.route('**/api/shorten', route => route.fulfill({ json: { path: '/s/abcdefghijklmnop' } }));
    const sample = 'v1:m:' + ['sBzrzS1Ag_g', 'fJ9rUzIMcZQ', '4NRXx6U8ABQ', 'hTWKbfoikeg', 'kJQP7kiw5Fk', '09R8_2nJtjg', 'bo_efYhYU2A', 'rYEDA3JcQqw', 'dQw4w9WgXcQ'].join('.');
    await page.route('**/ko/s/abcdefghijklmnop', route => route.fulfill({ status: 302, headers: { location: '/ko?d=' + sample } }));
    await page.goto('/en');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await page.getByRole('button', { name: 'Try a sample', exact: true }).click();
    await expect(page.getByRole('button', { name: /Automatic mosaic/ })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Track 1 · Edit', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Edit track 1', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('button', { name: 'Share / save', exact: true }).click();
    await expect(page.getByLabel('Short link', { exact: true })).toHaveValue(/\/en\/s\/abcdefghijklmnop$/);
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await page.getByRole('link', { name: 'Open my topster', exact: true }).click();
    await expect(page).toHaveURL(/\/en\/s\/abcdefghijklmnop$/);
    await expect(page.getByRole('button', { name: 'Topster', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('link', { name: '한국어로 전환', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
    await expect(page.locator('.grid-item')).toHaveCount(9);
    await page.goto('/en/help');
    await expect(page.getByRole('heading', { name: 'Extension development', exact: true })).toBeVisible();
    await expect(page.getByText(/Extension development is paused/)).toBeVisible();
    expect((await page.locator('body').innerText()).replace('한', '')).not.toMatch(/[가-힣]/);
    await page.goto('/en/privacy');
    expect((await page.locator('body').innerText()).replace('한', '')).not.toMatch(/[가-힣]/);
});

test('English limit errors and 320px controls remain readable', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await page.goto('/en');
    await page.getByLabel('Music link', { exact: true }).fill(Array(50).fill('dQw4w9WgXcQ').join('\n'));
    await page.getByRole('button', { name: '+ Add music', exact: true }).click();
    await expect(page.getByText(/up to 49 tracks/)).toContainText('Remove 1 track');
    await expect(page.locator('.edit-tracks li')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.getByLabel('Music link', { exact: true }).evaluate(x => parseFloat(getComputedStyle(x).fontSize))).toBeGreaterThanOrEqual(16);
});

test('new mosaic payloads are accepted and legacy rectangular PNGs still export', async ({ request }) => {
    const response = await request.post('/api/shorten', { headers: { 'x-forwarded-for': '198.51.100.123' }, data: { payload: 'v1:m:dQw4w9WgXcQ.jfKfPfyJRdk' } });
    expect([200, 503]).toContain(response.status());
    const png = await request.get('/api/topster.png?d=' + encodeURIComponent('v1:g2x1:'));
    expect(png.status()).toBe(200);
    const bytes = await png.body();
    expect(bytes.readUInt32BE(16)).toBe(730);
    expect(bytes.readUInt32BE(20)).toBe(360);
});

test('custom cover size repacks neighbors, persists in links and can reset or undo', async ({ page }) => {
    await page.route('**/api/shorten', route => route.fulfill({ json: { path: '/s/abcdefghijklmnop' } }));
    await page.goto('/ko');
    await page.getByRole('button', { name: '샘플로 시작하기', exact: true }).click();
    await page.getByRole('button', { name: '1번 곡 편집', exact: true }).click();
    await page.getByRole('button', { name: '3 × 3', exact: true }).click();
    await expect(page.getByRole('button', { name: '3 × 3', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: '닫기', exact: true }).click();
    const styles = await page.locator('.editor-grid > button').evaluateAll(items => items.map(x => [x.style.gridColumn, x.style.gridRow]));
    expect(new Set(styles.map(x => x[0].split('span ')[1])).size).toBeGreaterThan(1);
    const shared = await page.getByRole('link', { name: '내 탑스터 재생하기', exact: true }).getAttribute('href');
    expect(new URL(shared, 'http://localhost').searchParams.get('d')).toMatch(/^v2:m:/);
    await page.goto('/ko');
    await expect(page.locator('.editor-grid > button')).toHaveCount(9);
    expect(await page.locator('.editor-grid > button').evaluateAll(items => items.map(x => [x.style.gridColumn, x.style.gridRow]))).toEqual(styles);
    await page.getByRole('button', { name: '자동 배치로 되돌리기', exact: true }).click();
    expect(await page.getByRole('link', { name: '내 탑스터 재생하기', exact: true }).getAttribute('href')).toContain('v1%3Am');
    await page.getByRole('button', { name: '실행 취소', exact: true }).click();
    expect(await page.getByRole('link', { name: '내 탑스터 재생하기', exact: true }).getAttribute('href')).toContain('v2%3Am');
    await page.getByRole('button', { name: '공유 / 저장', exact: true }).click();
    await expect(page.getByLabel('단축 주소', { exact: true })).toHaveValue(/\/s\/abcdefghijklmnop$/);
    await page.getByRole('button', { name: '닫기', exact: true }).click();
    await page.goto(shared);
    expect(await page.locator('.grid-item[role=button]').evaluateAll(items => items.map(x => [x.style.gridColumn, x.style.gridRow]))).toEqual(styles);
});

test('preview supports pointer drag on desktop and actual touch drag on mobile', async ({ page }, testInfo) => {
    await page.route('https://noembed.com/**', route => {
        const id = new URL(new URL(route.request().url()).searchParams.get('url')).searchParams.get('v');
        return route.fulfill({ json: { title: 'Track ' + id, author_name: 'Test artist' } });
    });
    await page.goto('/ko');
    await page.getByRole('button', { name: '샘플로 시작하기', exact: true }).click();
    await page.getByRole('button', { name: '배치 편집', exact: true }).click();
    await page.locator('.editor-grid').scrollIntoViewIfNeeded();
    const source = await page.getByRole('button', { name: '1번 곡 편집', exact: true }).boundingBox();
    const target = await page.getByRole('button', { name: '9번 곡 편집', exact: true }).boundingBox();
    const from = { x: source.x + source.width / 2, y: source.y + source.height / 2 };
    const to = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
    if (testInfo.project.name === 'mobile') {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...from, id: 1 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...to, id: 1 }] });
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await cdp.detach();
    } else {
        await page.mouse.move(from.x, from.y); await page.mouse.down();
        await page.mouse.move(to.x, to.y, { steps: 8 }); await page.mouse.up();
    }
    await expect(page.getByRole('link', { name: '내 탑스터 재생하기', exact: true })).toHaveAttribute('href', /v2%3Am/);
    const moved = await page.locator('.editor-grid img[src*="sBzrzS1Ag_g"]').boundingBox();
    expect(moved.x).toBeGreaterThan(source.x);
    expect(moved.y).toBeGreaterThan(source.y);
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.edit-tracks li').last()).toContainText('sBzrzS1Ag_g');
    const shared = await page.getByRole('link', { name: '내 탑스터 재생하기', exact: true }).getAttribute('href');
    await page.goto(shared);
    await expect(page.locator('#track-list li').last()).toContainText('sBzrzS1Ag_g');
    await expect(page.getByText('재생 안내', { exact: true })).toHaveCount(0);
    await page.goto('/ko');
    await page.getByRole('button', { name: '자동 배치로 되돌리기', exact: true }).click();
    await expect(page.locator('.edit-tracks li').first()).toContainText('sBzrzS1Ag_g');
    expect(await page.getByRole('link', { name: '내 탑스터 재생하기', exact: true }).getAttribute('href')).toContain('v1%3Am');
});

test('playlist replacement avoids accumulation and clear all can be undone', async ({ page }) => {
    await page.addInitScript(() => {
        window.YT = { Player: function(host, options) {
            const player = { cuePlaylist() {}, getPlaylist() { return Array(20).fill('dQw4w9WgXcQ'); }, destroy() { host.remove(); } };
            setTimeout(() => options.events.onReady({ target: player }), 10); return player;
        } };
    });
    await page.goto('/ko');
    for (let i = 0; i < 2; i++) {
        await fillMusic(page, 'https://music.youtube.com/playlist?list=PL1234567890');
        await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
        await expect(page.getByRole('dialog')).toHaveCount(0);
        await expect(page.locator('.edit-tracks li')).toHaveCount(20);
        await openImport(page);
        await expect(page.getByLabel('기존 목록에 추가', { exact: true })).not.toBeChecked();
        await page.getByRole('button', { name: '닫기', exact: true }).click();
    }
    await openImport(page);
    await page.getByLabel('기존 목록에 추가', { exact: true }).check();
    await fillMusic(page, 'jfKfPfyJRdk');
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await expect(page.locator('.edit-tracks li')).toHaveCount(21);
    await page.getByRole('button', { name: '전체 삭제', exact: true }).click();
    await expect(page.locator('.edit-tracks li')).toHaveCount(0);
    await page.getByRole('button', { name: '실행 취소', exact: true }).click();
    await expect(page.locator('.edit-tracks li')).toHaveCount(21);
    await fillMusic(page, 'jfKfPfyJRdk');
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await expect(page.locator('.edit-tracks li')).toHaveCount(1);
});

test('sequence tab supports keyboard order and redo while preserving cover geometry', async ({ page }) => {
    await page.goto('/ko');
    await page.getByRole('button', { name: '샘플로 시작하기', exact: true }).click();
    await page.getByRole('button', { name: '1번 곡 편집', exact: true }).click();
    await page.getByRole('button', { name: '2 × 2', exact: true }).click();
    await expect(page.getByRole('button', { name: '2 × 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: '닫기', exact: true }).click();
    const covers = () => page.locator('.editor-grid > button').evaluateAll(items => items.map(x => ({ id: x.querySelector('img')?.src.split('/vi/')[1]?.split('/')[0], column: x.style.gridColumn, row: x.style.gridRow })).sort((a, b) => a.id.localeCompare(b.id)));
    const before = await covers();
    await page.getByRole('tab', { name: '곡 순서', exact: true }).click();
    await page.getByRole('button', { name: '1번 곡 순서 변경', exact: true }).focus();
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('.sequence-tracks li').nth(1)).toContainText('sBzrzS1Ag_g');
    expect(await covers()).toEqual(before);
    await page.getByRole('button', { name: '실행 취소', exact: true }).click();
    await expect(page.locator('.sequence-tracks li').first()).toContainText('sBzrzS1Ag_g');
    await page.getByRole('button', { name: '다시 실행', exact: true }).click();
    await expect(page.locator('.sequence-tracks li').nth(1)).toContainText('sBzrzS1Ag_g');
    await page.getByRole('tab', { name: '표지 배치', exact: true }).click();
    expect(await covers()).toEqual(before);
});

test('branded metadata and all share formats are available without client rendering', async ({ request }) => {
    const page = await request.get('/en?d=' + encodeURIComponent(payload));
    const html = await page.text();
    expect(html).toContain('/brand/tt-32.png');
    expect(html).toContain('property="og:image"');
    expect(html).toContain('/api/share-card?lang=en');
    expect(html).toContain('Your playlist, in a topster.');
    for (const [format, width, height] of [['wide', 1200, 630], ['square', 1080, 1080], ['story', 1080, 1920]]) {
        const card = await request.get('/api/share-card?format=' + format);
        expect(card.status()).toBe(200);
        const bytes = await card.body();
        expect(bytes.readUInt32BE(16)).toBe(width); expect(bytes.readUInt32BE(20)).toBe(height);
    }
});

test('guide, privacy and missing links keep locale and explain sharing clearly', async ({ page }) => {
    await page.goto('/en/help');
    await expect(page.locator('.info-nav a[aria-current="page"]')).toHaveText('Help');
    await page.locator('summary').filter({ hasText: 'How many tracks can I use?' }).click();
    await expect(page.locator('details[open]')).toContainText('up to 49 tracks');
    await page.locator('.info-nav').getByRole('link', { name: 'Privacy', exact: true }).click();
    await expect(page).toHaveURL(/\/en\/privacy$/);
    await expect(page.getByRole('heading', { name: 'Where does my music list go?' })).toBeVisible();
    await expect(page.locator('.info-rows')).toContainText('Opening a completed topster');
    await expect(page.locator('.info-rows')).toContainText('do not expire automatically');
    await expect(page.getByRole('link', { name: 'Google Privacy Policy' })).toHaveAttribute('href', 'https://policies.google.com/privacy');
    expect((await page.locator('body').innerText()).replace('한', '')).not.toMatch(/[가-힣]/);
    const missing = await page.goto('/en/s/invalid-code');
    expect(missing.status()).toBe(404);
    await expect(page.getByRole('heading', { name: 'We couldn’t find this topster.' })).toBeVisible();
    await expect(page.locator('.info-actions a').first()).toHaveAttribute('href', '/en');
    await page.goto('/ko/help');
    await expect(page.locator('.info-actions a').first()).toHaveAttribute('href', '/ko');
    await page.goto('/ko');
    await page.route('**/api/shorten', route => route.fulfill({ json: { path: '/s/abcdefghijklmnop' } }));
    await page.getByRole('button', { name: '샘플로 시작하기', exact: true }).click();
    await page.getByRole('button', { name: '공유 / 저장', exact: true }).click();
    await expect(page.getByLabel('단축 주소', { exact: true })).toHaveValue(/\/ko\/s\//);
    await expect(page.locator('.share-panel')).not.toContainText(/NFC|NDEF|bytes/);
});

test('new topster starts empty without erasing a draft and saves after import', async ({ page }) => {
    await page.goto('/ko?d=' + encodeURIComponent(payload));
    await page.evaluate(value => localStorage.setItem('topstertube:draft:v1', value), payload);
    await page.getByRole('link', { name: '새 탑스터 만들기', exact: true }).click();
    await expect(page).toHaveURL(/new=1/);
    await expect(page.getByLabel('음악 링크', { exact: true })).toBeVisible();
    await expect(page.locator('.edit-tracks li')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('topstertube:draft:v1'))).toBe(payload);
    await fillMusic(page, 'https://youtu.be/dQw4w9WgXcQ');
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await expect(page.locator('.edit-tracks li')).toHaveCount(1);
    await expect(page).not.toHaveURL(/new=1/);
    await page.reload();
    await expect(page.locator('.edit-tracks li')).toHaveCount(1);
    await page.getByRole('link', { name: 'Switch to English', exact: true }).click();
    await expect(page.locator('.edit-tracks li')).toHaveCount(1);
    await expect(page.getByRole('link', { name: 'New topster', exact: true })).toBeVisible();
});
