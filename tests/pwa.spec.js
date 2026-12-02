const { test, expect } = require('@playwright/test');

test('localized install manifests include full-size and maskable icons', async ({ page, request }) => {
    for (const locale of ['ko', 'en']) {
        await page.goto('/' + locale);
        await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', `/manifest-${locale}.webmanifest`);
        const response = await request.get(`/manifest-${locale}.webmanifest`);
        expect(response.status()).toBe(200);
        const manifest = await response.json();
        expect(manifest.id).toBe('/');
        expect(manifest.start_url).toBe('/' + locale);
        expect(manifest.display).toBe('standalone');
        expect(manifest.icons.some(icon => icon.purpose === 'maskable')).toBe(true);
        for (const icon of manifest.icons) {
            const image = await request.get(icon.src);
            expect(image.status()).toBe(200);
            const bytes = await image.body();
            expect(`${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`).toBe(icon.sizes);
        }
    }
    const worker = await request.get('/sw.js');
    expect(worker.headers()['cache-control']).toMatch(/no-store|no-cache|max-age=0/);
});

test('offline fallback preserves drafts and caches only the static notice and brand', async ({ page, context }) => {
    await page.goto('/en?new=1');
    await page.waitForFunction(() => navigator.serviceWorker?.controller !== null);
    await page.evaluate(() => navigator.serviceWorker.ready);
    const value = 'v1:m:dQw4w9WgXcQ';
    await page.evaluate(value => localStorage.setItem('topstertube:draft:v1', value), value);
    await context.setOffline(true);
    await page.goto('/en/help');
    await expect(page.getByRole('heading', { name: 'You’re offline.' })).toBeVisible();
    expect(await page.evaluate(() => localStorage.getItem('topstertube:draft:v1'))).toBe(value);
    const paths = await page.evaluate(async () => {
        const keys = (await caches.keys()).filter(key => key.startsWith('topstertube-shell-'));
        return (await Promise.all(keys.map(async key => (await (await caches.open(key)).keys()).map(request => new URL(request.url).pathname)))).flat();
    });
    expect(paths).toContain('/offline.html');
    expect(paths.every(path => path === '/offline.html' || path.startsWith('/brand/'))).toBe(true);
    await context.setOffline(false);
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Your playlist. Your topster.' })).toBeVisible();
    await page.goto('/ko');
    await expect(page.locator('.edit-tracks li')).toHaveCount(1);
});
