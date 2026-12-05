const { test, expect } = require('@playwright/test');
const ids = (prefix, count) => Array.from({ length: count }, (_, i) => `${prefix}${String(i).padStart(10, '0')}`);
const first = ids('A', 12), second = ids('B', 20);
const albumPayload = (albums, titles = []) => 'v3:' + Buffer.from(JSON.stringify([
    'v1:m:' + albums.map(tracks => tracks[0]).join('.'),
    albums.map((tracks, i) => [i, tracks, titles[i] || '', '']),
])).toString('base64url');

async function installPlayer(page) {
    await page.route('**/api/album?**', route => route.fulfill({ json: { title: '' } }));
    await page.addInitScript(({ first, second }) => {
        window.playedIds = [];
        window.YT = { Player: function(host, options) {
            const frame = document.createElement('iframe'); host.replaceWith(frame);
            let playlist = [], state = 2, current = options.videoId;
            const player = {
                cuePlaylist({ list }) { playlist = list.endsWith('12') ? first : second; },
                getPlaylist() { return playlist; },
                playVideo() { state = 1; window.playedIds.push(current); options.events.onStateChange?.({ data: 1 }); },
                pauseVideo() { state = 2; options.events.onStateChange?.({ data: 2 }); },
                stopVideo() { state = 0; }, getPlayerState() { return state; },
                getCurrentTime() { return 0; }, getDuration() { return 200; }, seekTo() {},
                loadVideoById(value) { current = value.videoId; player.playVideo(); },
                destroy() { frame.remove(); },
            };
            window.endAlbumTrack = () => options.events.onStateChange?.({ data: 0 });
            setTimeout(() => options.events.onReady({ target: player }), 5);
            return player;
        } };
    }, { first, second });
    await page.route('https://noembed.com/**', route => {
        const id = new URL(new URL(route.request().url()).searchParams.get('url')).searchParams.get('v');
        return route.fulfill({ json: { title: id, author_name: 'Album artist' } });
    });
}

async function addAlbum(page, count) {
    if (!await page.getByLabel('음악 링크', { exact: true }).isVisible()) await page.getByRole('button', { name: '음악 가져오기', exact: true }).click();
    await page.getByRole('button', { name: '앨범', exact: true }).click();
    await page.getByLabel('음악 링크', { exact: true }).fill(`https://music.youtube.com/playlist?list=PL_album_${count}`);
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
}

test('12 + 20 tracks become two album covers; reorder, undo, recover, edit and play across albums', async ({ page }) => {
    await installPlayer(page);
    await page.goto('/ko?new=1');
    await addAlbum(page, 12);
    await expect(page.locator('.editor-grid > button')).toHaveCount(1);
    await expect(page.getByLabel('음악 링크', { exact: true })).toBeVisible();
    await expect(page.getByLabel('음악 링크', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('음악 링크', { exact: true })).toBeFocused();
    await addAlbum(page, 20);
    await expect(page.locator('.editor-grid > button')).toHaveCount(2);
    await expect(page.getByLabel('음악 링크', { exact: true })).toBeVisible();
    await expect(page.getByLabel('음악 링크', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('음악 링크', { exact: true })).toBeFocused();
    await page.getByRole('button', { name: '추가 완료', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.locator('.workspace-count')).toContainText('총 32곡');
    await page.getByRole('button', { name: '1번 앨범 편집', exact: true }).click();
    await page.getByLabel('앨범 이름', { exact: true }).fill('첫 번째 앨범');
    await page.getByRole('button', { name: '2 × 2', exact: true }).click();
    await expect(page.getByRole('button', { name: '2 × 2', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: '닫기', exact: true }).click();
    await page.getByRole('tab', { name: '앨범·곡 순서', exact: true }).click();
    await page.getByRole('button', { name: '2번 앨범 순서 변경', exact: true }).focus();
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('.sequence-tracks li').first()).toContainText('20곡');
    await page.getByRole('button', { name: '실행 취소', exact: true }).click();
    await page.reload();
    await expect(page.locator('.editor-grid > button')).toHaveCount(2);
    const draft = await page.evaluate(() => localStorage.getItem('topstertube:draft:v1'));
    expect(JSON.parse(Buffer.from(draft.slice(3), 'base64url').toString())[0]).toMatch(/^v2:m:/);
    await page.getByRole('link', { name: '내 탑스터 재생하기' }).click();
    await expect(page.locator('.grid-item')).toHaveCount(2);
    await expect(page.locator('.album-summary')).toHaveCount(2);
    await expect(page.locator('#track-list li a')).toHaveCount(0);
    await page.locator('.grid-item').first().click();
    await expect.poll(() => page.evaluate(() => window.playedIds.at(-1))).toBe(first[0]);
    for (let i = 1; i < 12; i++) {
        await page.getByRole('button', { name: '다음 곡', exact: true }).click();
        await expect.poll(() => page.evaluate(() => window.playedIds.at(-1))).toBe(first[i]);
    }
    await page.evaluate(() => window.endAlbumTrack());
    await expect.poll(() => page.evaluate(() => window.playedIds.at(-1))).toBe(second[0]);
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await expect(page.locator('.album-list-heading').first()).toHaveText('첫 번째 앨범');
    await page.getByRole('link', { name: '편집', exact: true }).click();
    await expect(page.getByRole('button', { name: '1번 앨범 편집', exact: true })).toBeVisible();
    await page.getByRole('button', { name: '전체 삭제', exact: true }).click();
    await page.getByRole('button', { name: '실행 취소', exact: true }).click();
    await expect(page.locator('.workspace-count')).toContainText('총 32곡');
});

test('album List expands on demand, supports keyboard and plays the selected album track', async ({ page }) => {
    await installPlayer(page);
    const requested = [];
    page.on('request', request => {
        if (request.url().startsWith('https://noembed.com/')) requested.push(new URL(new URL(request.url()).searchParams.get('url')).searchParams.get('v'));
    });
    await page.goto('/ko?d=' + albumPayload([first, second], ['첫 앨범', '두 번째 앨범']));
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await expect(page.locator('.album-summary')).toHaveCount(2);
    await expect(page.locator('.album-summary').first()).toContainText('12곡');
    await expect(page.locator('.album-summary').nth(1)).toContainText('20곡');
    await expect(page.locator('#track-list li a')).toHaveCount(0);
    expect(requested).not.toContain(first[1]);
    await page.locator('.album-summary').first().click();
    await expect(page.locator('#album-tracks-0 > li')).toHaveCount(12);
    await expect.poll(() => requested.includes(first[1])).toBe(true);
    expect(await page.evaluate(() => window.playedIds)).toEqual([]);
    await page.locator('.album-summary').first().click();
    await expect(page.locator('#album-tracks-0 > li')).toHaveCount(0);
    await page.locator('.album-summary').nth(1).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#album-tracks-1 > li')).toHaveCount(20);
    await expect(page.locator('.album-summary').nth(1)).toHaveAttribute('aria-expanded', 'true');
    await page.locator('#album-tracks-1 li a').nth(1).click();
    await expect.poll(() => page.evaluate(() => window.playedIds.at(-1))).toBe(second[1]);
    await page.getByRole('button', { name: '다음 곡', exact: true }).click();
    await expect.poll(() => page.evaluate(() => window.playedIds.at(-1))).toBe(second[2]);
    await page.locator('.album-summary').nth(1).click();
    await expect(page.locator('#track-list li a')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '일시정지', exact: true })).toBeVisible();
    for (const width of [320, 390, 430, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await page.getByRole('button', { name: '재생 종료', exact: true }).click();
    await page.getByRole('link', { name: 'Switch to English', exact: true }).click();
    await page.getByRole('button', { name: 'List', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Albums', exact: true })).toBeVisible();
    await expect(page.locator('.album-summary').first()).toContainText('12 tracks');
    await expect(page.locator('#track-list li a')).toHaveCount(0);
});

test('expanded album titles load in wide Topster without visiting List and survive width changes', async ({ page }) => {
    await installPlayer(page);
    await page.route('**/api/shorten', route => route.fulfill({ status: 503, json: { error: 'Test storage unavailable' } }));
    const requested = [];
    await page.route('https://noembed.com/**', route => {
        const id = new URL(new URL(route.request().url()).searchParams.get('url')).searchParams.get('v');
        requested.push(id);
        return route.fulfill({ json: { title: 'Track ' + id, author_name: 'Album artist' } });
    });
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/ko?d=' + albumPayload([first, second], ['첫 앨범', '두 번째 앨범']));
    await expect(page.getByRole('button', { name: 'Topster', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.list-container')).toBeVisible();
    expect(requested).not.toContain(first[1]);
    expect(requested).not.toContain(second[1]);
    await page.locator('.album-summary').first().click();
    await expect(page.locator('#album-tracks-0 li').last()).toContainText('Track ' + first.at(-1));
    expect(requested).not.toContain(second[1]);
    await page.locator('.album-summary').nth(1).click();
    await expect(page.locator('#album-tracks-1 li').last()).toContainText('Track ' + second.at(-1));
    await expect(page.locator('.list-container')).not.toContainText('제목 불러오는 중');
    expect(await page.evaluate(() => window.playedIds)).toEqual([]);
    for (const width of [390, 1000]) {
        await page.setViewportSize({ width, height: 844 });
        await page.getByRole('button', { name: 'List', exact: true }).click();
        await expect(page.locator('#album-tracks-0 li').last()).toContainText('Track ' + first.at(-1));
        await page.getByRole('button', { name: 'Topster', exact: true }).click();
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await expect(page.locator('#album-tracks-1 li').last()).toContainText('Track ' + second.at(-1));
});

test('album imports are atomic, multiple links group separately and track mode still replaces', async ({ page }) => {
    await installPlayer(page);
    await page.goto('/');
    await addAlbum(page, 12);
    await expect(page.getByLabel('음악 링크', { exact: true })).toBeEnabled();
    await page.getByLabel('음악 링크', { exact: true }).fill('https://music.youtube.com/playlist?list=PL_album_20\ninvalid');
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await expect(page.locator('#import-status')).toContainText('앨범 또는 플레이리스트');
    await expect(page.locator('.editor-grid > button')).toHaveCount(1);
    await page.getByLabel('음악 링크', { exact: true }).fill('https://music.youtube.com/playlist?list=PL_album_12\nhttps://music.youtube.com/playlist?list=PL_album_20');
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await expect(page.locator('.editor-grid > button')).toHaveCount(3);
    await expect(page.locator('.workspace-count')).toContainText('총 44곡');
    await expect(page.getByLabel('음악 링크', { exact: true })).toBeEnabled();
    await page.getByRole('button', { name: '곡', exact: true }).click();
    await page.getByLabel('음악 링크', { exact: true }).fill('dQw4w9WgXcQ');
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await expect(page.locator('.editor-grid > button')).toHaveCount(1);
    await expect(page.getByRole('button', { name: '1번 곡 편집', exact: true })).toBeVisible();
});

test('49 album covers fit without applying the old 49-song cap; overflow preserves draft', async ({ page }) => {
    await installPlayer(page);
    const data = albumPayload(Array.from({ length: 49 }, () => first));
    await page.addInitScript(data => localStorage.setItem('topstertube:draft:v1', data), data);
    await page.goto('/');
    await expect(page.locator('.editor-grid > button')).toHaveCount(49);
    await expect(page.locator('.workspace-count')).toContainText('총 588곡');
    await addAlbum(page, 20);
    await expect(page.locator('#import-status')).toContainText('표지는 최대 49개');
    await expect(page.locator('.editor-grid > button')).toHaveCount(49);
});

test('album input and settings remain readable in Korean and English at 320–430px', async ({ page }) => {
    await installPlayer(page);
    for (const locale of ['ko', 'en']) {
        await page.goto(`/${locale}?edit=1&d=${albumPayload([first], ['앨범 · Album'])}`);
        await page.getByRole('button', { name: locale === 'ko' ? '1번 앨범 편집' : 'Edit album 1', exact: true }).click();
        for (const width of [320, 390, 430, 1440]) {
            await page.setViewportSize({ width, height: 844 });
            expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
            await expect(page.getByLabel(locale === 'ko' ? '앨범 이름' : 'Album name', { exact: true })).toHaveValue('앨범 · Album');
        }
    }
});

test('album snapshots validate strictly and large snapshots export through POST', async ({ request }) => {
    for (const record of [
        ['v1:m:' + first[0], [[0, [], '', '']]],
        ['v1:m:' + first[0], [[0, second, '', '']]],
        ['v1:m:' + first[0], [[0, first, '', 'https://evil.example']]],
        ['v1:m:' + first[0], [[0, first, '', ''], [0, first, '', '']]],
    ]) {
        const payload = 'v3:' + Buffer.from(JSON.stringify(record)).toString('base64url');
        expect((await request.post('/api/shorten', { data: { payload } })).status()).toBe(400);
    }
    const tracks = Array(400).fill('dQw4w9WgXcQ');
    const payload = albumPayload([tracks, tracks], ['한글 앨범', 'Second album']);
    expect(payload.length).toBeGreaterThan(5000);
    const card = await request.post('/api/share-card?format=square', { data: { payload } });
    expect(card.status()).toBe(200);
    expect(card.headers()['content-type']).toContain('image/png');
    const size = require('sharp')(await card.body());
    expect((await size.metadata()).width).toBe(1080);
});

test('large album previews and editing survive unavailable share storage without oversized URLs', async ({ page }) => {
    await installPlayer(page);
    await page.route('**/api/shorten', route => route.fulfill({ status: 503, json: { error: '저장소 연결 오류' } }));
    const payload = albumPayload(Array.from({ length: 49 }, () => first));
    await page.addInitScript(payload => localStorage.setItem('topstertube:draft:v1', payload), payload);
    await page.goto('/ko');
    await expect(page.locator('.editor-grid > button')).toHaveCount(49);
    await page.getByRole('link', { name: '내 탑스터 재생하기' }).click();
    await expect(page.locator('.grid-item')).toHaveCount(49);
    expect(page.url()).toContain('preview=1');
    expect(page.url().length).toBeLessThan(100);
    await page.getByRole('link', { name: '편집', exact: true }).click();
    await expect(page.locator('.editor-grid > button')).toHaveCount(49);
    await page.getByRole('button', { name: '공유 / 저장', exact: true }).click();
    await expect(page.getByRole('button', { name: '링크 복사', exact: true })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'PNG 저장', exact: true })).toBeEnabled();
    await expect(page.getByRole('button', { name: '다시 시도', exact: true })).toBeEnabled();
});
