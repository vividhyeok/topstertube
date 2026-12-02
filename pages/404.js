import InfoLayout from '../components/InfoLayout';
import { useI18n } from '../lib/i18n';

export default function NotFound() {
    const { t, localPath } = useI18n();
    return <InfoLayout title={t('이 탑스터를 찾을 수 없어요.')} description={t('주소가 잘못되었거나 공유 사본이 삭제되었을 수 있습니다. 링크 전체를 다시 확인하거나 새로운 탑스터를 만들어보세요.')} noIndex>
        <div className="info-actions"><a className="info-primary" href={localPath('/')}>{t('내 탑스터 만들기')}</a><a href={localPath('/help')}>{t('사용법 보기')}</a></div>
    </InfoLayout>;
}
