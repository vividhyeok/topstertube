/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
    outputFileTracingIncludes: { '/api/share-card': ['./public/brand/wordmark-v3.png', './public/featured/**/*', './public/fonts/WantedSansExport.ttf', './public/fonts/OFL-WantedSans.txt'] },
    i18n: { locales: ['ko', 'en'], defaultLocale: 'ko', localeDetection: false },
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
