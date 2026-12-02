/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    outputFileTracingIncludes: { '/api/share-card': ['./public/brand/wordmark-v3.png', './public/featured/**/*', './public/fonts/WantedSansExport.ttf', './public/fonts/OFL-WantedSans.txt'] },
    i18n: { locales: ['ko', 'en'], defaultLocale: 'ko', localeDetection: false },
    async headers() {
        return [{ source: '/sw.js', locale: false, headers: [{ key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' }, { key: 'Service-Worker-Allowed', value: '/' }] }];
    },
    async rewrites() {
        return [
            {
                source: '/index.html',
                destination: '/',
            },
        ];
    },
};

module.exports = nextConfig;
