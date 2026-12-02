/** @type {import('next').NextConfig} */
const nextConfig = {
    reactStrictMode: true,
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
