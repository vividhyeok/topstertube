import { useI18n } from '../../lib/i18n';
import Home from '../index';
import { readShortLink, validCode } from '../../lib/shortLinks';
import InfoLayout from '../../components/InfoLayout';

export default function SharedTopster({ payload, unavailable, shareCode }) {
    const { t, localPath } = useI18n();
    if (unavailable) return <InfoLayout title={t('잠시 연결할 수 없어요')} description={t('저장소 연결을 확인하고 있습니다. 잠시 후 다시 열어주세요.')} noIndex><div className="info-actions"><a className="info-primary" href="">{t('다시 시도')}</a><a href={localPath('/')}>{t('홈으로')}</a></div></InfoLayout>;
    return <Home initialPayload={payload} shareCode={shareCode} />;
}

export async function getServerSideProps({ params, res }) {
    if (!validCode(params.code)) return { notFound: true };
    try {
        const payload = await readShortLink(params.code);
        if (!payload) return { notFound: true };
        res.setHeader('Cache-Control', 'public, s-maxage=86400, stale-while-revalidate=604800');
        return { props: { payload, shareCode: params.code } };
    } catch {
        res.statusCode = 503;
        res.setHeader('Cache-Control', 'no-store');
        return { props: { unavailable: true } };
    }
}
