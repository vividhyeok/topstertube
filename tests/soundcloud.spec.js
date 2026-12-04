const { test, expect } = require('@playwright/test');
const art = 'https://i1.sndcdn.com/artworks-000067273298-mjh4vb-t500x500.jpg';
async function mockSoundCloud(page, count = 3) {
    await page.route('https://w.soundcloud.com/**', route => route.fulfill({ contentType: 'text/html', body: '<p>SoundCloud test widget</p>' }));
    await page.route('**/api/soundcloud?id=*', route => {
        const id = new URL(route.request().url()).searchParams.get('id');
        return route.fulfill({ json: { title: 'SC ' + id, author: 'Forss', artwork: art, url: 'https://soundcloud.com/forss/flickermood' } });
    });
    await page.route('https://noembed.com/**', route => route.fulfill({ json: { title: 'YouTube track', author_name: 'YouTube artist' } }));
    await page.addInitScript(({ count, art }) => {
        window.scCreated = 0; window.scPaused = 0;
        const sound = id => ({ id, title: 'SC ' + id, artwork_url: art, permalink_url: 'https://soundcloud.com/forss/flickermood', user: { username: 'Forss' } });
        function Widget(frame) {
            window.scCreated++;
            const source = new URL(frame.src).searchParams.get('url') || '';
            let current = Number(source.match(/tracks\/(\d+)/)?.[1] || 290);
            const listeners = {};
            return {
                bind(event, callback) { listeners[event] = callback; if (event === 'ready') setTimeout(() => listeners.ready?.(), 5); },
                unbind(event) { delete listeners[event]; },
                getSounds(callback) { callback(source.includes('/sets/') ? Array.from({ length: count }, (_, i) => sound(290 + i)) : [sound(current)]); },
                getCurrentSound(callback) { callback(sound(current)); }, getDuration(callback) { callback(180000); },
                play() { listeners.play?.(); }, pause() { window.scPaused++; listeners.pause?.(); },
                seekTo(ms) { window.scSeek = ms; listeners.seek?.({ currentPosition: ms }); },
                load(url) { current = Number(url.match(/tracks\/(\d+)/)?.[1]); setTimeout(() => listeners.ready?.(), 5); },
            };
        }
        Widget.Events = { READY: 'ready', ERROR: 'error', PLAY: 'play', PAUSE: 'pause', FINISH: 'finish', PLAY_PROGRESS: 'progress', SEEK: 'seek' };
        window.SC = { Widget };
        window.YT = { Player: function(host, options) {
            const frame = document.createElement('iframe'); frame.title = 'YouTube test player'; host.replaceWith(frame);
            let state = 1;
            const player = { playVideo() { state = 1; options.events.onStateChange({ data: 1 }); }, pauseVideo() { state = 2; options.events.onStateChange({ data: 2 }); }, stopVideo() {}, getPlayerState() { return state; }, getCurrentTime() { return 5; }, getDuration() { return 240; }, loadVideoById() {}, destroy() { frame.remove(); } };
            setTimeout(() => options.events.onReady({ target: player }), 5); return player;
        } };
    }, { count, art });
}

test('one input detects SoundCloud playlists and keeps covers after sharing', async ({ page }) => {
    await mockSoundCloud(page);
    await page.goto('/ko?new=1');
    const input = page.getByLabel('음악 링크', { exact: true });
    await expect(input).toHaveAttribute('placeholder', '유튜브 뮤직 / 사클 플레이리스트 링크 입력');
    await expect(page.locator('select')).toHaveCount(0);
    await input.fill('https://soundcloud.com/forss/sets/soulhack');
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await expect(page.locator('.edit-tracks li')).toHaveCount(3);
    await expect(page.locator('.editor-grid img').first()).toHaveAttribute('src', /sndcdn\.com/);
    expect(await page.evaluate(() => localStorage.getItem('topstertube:draft:v1'))).toContain('sc!290.sc!291.sc!292');
    await page.getByRole('link', { name: '내 탑스터 재생하기', exact: true }).click();
    await expect(page.locator('.grid-item')).toHaveCount(3);
    await page.getByRole('button', { name: '재생', exact: true }).click();
    await expect(page.getByRole('button', { name: '일시정지', exact: true })).toBeVisible();
    await expect(page.locator('.player-host iframe')).toHaveAttribute('title', 'SoundCloud');
    await page.getByRole('button', { name: '다음 곡', exact: true }).click();
    await expect(page.locator('.now-playing strong')).toHaveText('SC 291');
    expect(await page.evaluate(() => window.scCreated)).toBe(1);
    for (const label of ['List', 'Player', 'Topster']) {
        await page.getByRole('button', { name: label, exact: true }).click();
        await expect(page.locator('.player-overlay')).toBeVisible();
    }
    await page.getByRole('button', { name: '재생 종료', exact: true }).click();
    await expect(page.locator('.player-overlay')).toBeHidden();
    expect(await page.evaluate(() => window.scPaused)).toBeGreaterThan(0);
});

test('mixed collections switch official players without simultaneous frames', async ({ page }) => {
    await mockSoundCloud(page);
    await page.goto('/ko?d=' + encodeURIComponent('v1:m:sc!290~1q.dQw4w9WgXcQ.sc!291'));
    await page.getByRole('button', { name: '재생', exact: true }).click();
    await expect(page.locator('.player-host iframe')).toHaveAttribute('title', 'SoundCloud');
    await expect.poll(() => page.evaluate(() => window.scSeek)).toBe(62000);
    await page.getByRole('button', { name: '다음 곡', exact: true }).click();
    await expect(page.locator('.player-host iframe')).toHaveAttribute('title', 'YouTube test player');
    await expect(page.locator('.player-host iframe')).toHaveCount(1);
    expect(await page.evaluate(() => window.scPaused)).toBeGreaterThan(0);
    await page.getByRole('button', { name: '다음 곡', exact: true }).click();
    await expect(page.locator('.player-host iframe')).toHaveAttribute('title', 'SoundCloud');
    await expect(page.locator('.player-host iframe')).toHaveCount(1);
});

test('over-limit SoundCloud imports preserve the existing collection', async ({ page }) => {
    await mockSoundCloud(page, 50);
    await page.goto('/ko?edit=1&d=v1:m:dQw4w9WgXcQ');
    await page.getByRole('button', { name: '음악 가져오기', exact: true }).click();
    await page.getByLabel('음악 링크', { exact: true }).fill('https://soundcloud.com/forss/sets/soulhack');
    await page.getByRole('button', { name: '+ 음악 추가', exact: true }).click();
    await expect(page.getByRole('dialog')).toContainText('최대 49곡');
    await expect(page.locator('.edit-tracks li')).toHaveCount(1);
    expect(await page.evaluate(() => localStorage.getItem('topstertube:draft:v1'))).toBe('v1:m:dQw4w9WgXcQ');
});

test('SoundCloud URL boundaries and mixed payloads round-trip safely', async ({ request }) => {
    const fs = require('node:fs'), path = require('node:path');
    const soundcloud = await import('data:text/javascript,' + encodeURIComponent(fs.readFileSync(path.join(__dirname, '../lib/soundcloud.js'), 'utf8')));
    expect(soundcloud.soundCloudUrl('https://soundcloud.com/forss/sets/soulhack?si=tracking')).toBe('https://soundcloud.com/forss/sets/soulhack');
    for (const url of ['https://soundcloud.com.evil.example/forss/flickermood', 'https://soundcloud.com/forss/flickermood/s-secret', 'https://soundcloud.com/forss/flickermood?secret_token=s-secret', 'https://example.com/not-soundcloud']) expect(soundcloud.soundCloudUrl(url)).toBeNull();
    const mosaicURI = 'data:text/javascript,' + encodeURIComponent(fs.readFileSync(path.join(__dirname, '../lib/mosaic.js'), 'utf8'));
    const collectionURI = 'data:text/javascript,' + encodeURIComponent(fs.readFileSync(path.join(__dirname, '../lib/collection.js'), 'utf8'));
    const source = fs.readFileSync(path.join(__dirname, '../lib/topsterPayload.js'), 'utf8').replace("from './mosaic'", 'from ' + JSON.stringify(mosaicURI)).replace("from './collection'", 'from ' + JSON.stringify(collectionURI));
    const codec = await import('data:text/javascript,' + encodeURIComponent(source));
    const value = 'v1:m:sc!290~1q.dQw4w9WgXcQ.sc!291';
    expect(codec.encodeTopsterData(codec.decodeTopsterData(value))).toBe(value);
    const grouped = { theme: 'mosaic', links: [{ id: 'dQw4w9WgXcQ', t: 0, album: { title: '앨범 · Album', playlist: 'PL_album_12', tracks: [{ id: 'dQw4w9WgXcQ', t: 0 }, { id: 'jfKfPfyJRdk', t: 62 }] } }, { id: 'sc!290', t: 0 }] };
    const encoded = codec.encodeTopsterData(grouped);
    expect(codec.encodeTopsterData(codec.decodeTopsterData(encoded))).toBe(encoded);
    expect(codec.decodeTopsterData(encoded).links[0].album).toEqual(grouped.links[0].album);
    const invalid = await request.get('/api/soundcloud?url=' + encodeURIComponent('https://example.com/not-soundcloud'));
    expect(invalid.status()).toBe(400);
    expect((await request.post('/api/soundcloud')).status()).toBe(405);
});

test('mobile size sheet prioritizes large size controls and folds advanced settings', async ({ page }) => {
    await page.goto('/ko?new=1');
    await page.getByRole('button', { name: '샘플로 시작하기', exact: true }).click();
    await page.getByRole('button', { name: '1번 곡 편집', exact: true }).click();
    const mobile = await page.evaluate(() => matchMedia('(max-width:850px), (pointer:coarse) and (hover:none)').matches);
    const details = page.locator('.track-details');
    if (mobile) {
        await expect(details).not.toHaveAttribute('open');
        const size = page.getByRole('button', { name: '2 × 2', exact: true });
        expect((await size.boundingBox()).height).toBeGreaterThanOrEqual(64);
        expect(await size.evaluate(e => parseFloat(getComputedStyle(e).fontSize))).toBeGreaterThanOrEqual(20);
        await details.locator('summary').click();
    } else await expect(details).toHaveAttribute('open', '');
    await expect(page.getByLabel('1번 곡 시작 시간 (초)', { exact: true })).toBeVisible();
    await page.getByLabel('1번 곡 시작 시간 (초)', { exact: true }).fill('12');
    await page.getByRole('button', { name: '닫기', exact: true }).click();
    expect(await page.evaluate(() => localStorage.getItem('topstertube:draft:v1'))).toContain('~c');
});
