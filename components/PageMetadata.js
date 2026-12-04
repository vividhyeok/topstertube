import Head from 'next/head';
import { useRouter } from 'next/router';
import { useI18n } from '../lib/i18n';

const SITE = 'https://topstertube.vercel.app';
export default function PageMetadata({ payload, shareCode }) {
    const { locale, t } = useI18n();
    const router = useRouter();
    const image = `${SITE}/api/share-card?lang=${locale}&v=3${shareCode ? `&code=${shareCode}` : payload ? `&d=${encodeURIComponent(payload)}` : ''}`;
    const title = t('TopsterTube — 플레이리스트를 탑스터로.');
    const description = t('좋아하는 음악을 모으고, 순서를 정하고, 하나의 탑스터로 공유하세요.');
    const canonical = `${SITE}/${locale}${router.asPath === '/' ? '' : router.asPath}`;
    return <Head>
        <link key="brand-icon" rel="icon" type="image/png" sizes="32x32" href="/brand/tt-32.png" />
        <link key="apple-icon" rel="apple-touch-icon" sizes="180x180" href="/brand/app-180.png" />
        <link key="pwa-manifest" rel="manifest" href={`/manifest-${locale}.webmanifest`} />
        <meta name="application-name" content="TopsterTube" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="TopsterTube" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta key="og:title" property="og:title" content={title} />
        <meta key="og:description" property="og:description" content={description} />
        <meta key="og:site_name" property="og:site_name" content="TopsterTube" />
        <meta key="og:type" property="og:type" content="website" />
        <meta key="og:url" property="og:url" content={canonical} />
        <meta key="og:image" property="og:image" content={image} />
        <meta key="og:image:width" property="og:image:width" content="1200" />
        <meta key="og:image:height" property="og:image:height" content="630" />
        <meta key="og:image:alt" property="og:image:alt" content={title} />
        <meta key="twitter:card" name="twitter:card" content="summary_large_image" />
        <meta key="twitter:image" name="twitter:image" content={image} />
    </Head>;
}
