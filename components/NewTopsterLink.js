import Icon from './Icon';
import { useI18n } from '../lib/i18n';

export default function NewTopsterLink() {
    const { t, localPath } = useI18n();
    return <a className="new-topster-link" href={localPath('/?new=1')}><Icon name="plus" size={16} /><span>{t('새 탑스터 만들기')}</span></a>;
}
