import Head from 'next/head';
import { LanguageSwitch, useI18n } from '../lib/i18n';
import { MAX_TRACKS } from '../lib/mosaic';

export default function Help() {
    const { t, localPath } = useI18n();
    const steps = [
        ['재생목록 만들기', '공개 또는 미등록 YouTube Music 플레이리스트에 좋아하는 곡을 모으세요.'],
        ['링크로 가져오기', '링크를 붙여넣으면 곡 수에 맞춰 표지 크기를 섞어 자동 배치합니다. 같은 크기의 정사각형 배열도 선택할 수 있습니다.'],
        ['편집하고 공유하기', '표지를 눌러 순서와 시작 시간을 바꾸세요. 공유창에서 단축 링크가 자동 생성됩니다.'],
    ];
    return <main className="info-page">
        <Head><title>{t('Topstertube 도움말')}</title><meta name="viewport" content="width=device-width, initial-scale=1.0" /></Head>
        <header className="site-header"><a className="wordmark" href={localPath('/')}>topster<span>tube</span></a><LanguageSwitch /></header>
        <h1>{t('음악 Topster를 만들고, 커버를 눌러 바로 들어보세요.')}</h1>
        {steps.map(([title, body]) => <section key={title}><h2>{t(title)}</h2><p>{t(body)}</p></section>)}
        <section><h2>{t('자동 배치와 곡 수 제한')}</h2><p>{t('곡 수와 관계없이 모든 표지를 정사각형 캔버스에 배치합니다. 2·3·5곡은 빈 공간을 남겨 표지를 정사각형으로 유지합니다.')}</p><p>{t('{{0}}곡을 넘으면 일부만 가져오지 않고 중단합니다. 초과 곡을 삭제한 후 다시 가져와주세요.', MAX_TRACKS)}</p></section>
        <section><h2>{t('재생 안내')}</h2><p>{t('공유받은 탑스터는 Topster로 열립니다. Player와 List에서도 같은 곡을 즐길 수 있습니다.')}</p><p>{t('표지나 곡 제목을 누르면 재생됩니다. 비공개·외부 재생 제한 영상은 건너뜁니다. 화면 잠금이나 앱 전환 시 재생이 중단될 수 있습니다.')}</p></section>
        <section><h2>{t('확장 프로그램 개발 상태')}</h2><p>{t('확장 프로그램 개발은 잠정 중단되었습니다. YouTube Music에서 플레이리스트를 만들어 링크로 가져오는 방식을 권장합니다.')}</p><a href="https://music.youtube.com/" target="_blank" rel="noopener noreferrer">{t('YouTube Music에서 플레이리스트 만들기')}</a></section>
        <footer className="studio-footer"><a href={localPath('/')}>{t('내 탑스터 만들기')}</a><a href={localPath('/privacy')}>{t('개인정보')}</a></footer>
    </main>;
}
