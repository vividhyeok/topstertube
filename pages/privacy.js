import InfoLayout from '../components/InfoLayout';
import { useI18n } from '../lib/i18n';

export default function Privacy() {
    const { t } = useI18n();
    return <InfoLayout page="privacy" title={t('내 목록은 어디에 남나요?')} description={t('TopsterTube는 별도 계정 없이 사용합니다. 기기에 남는 초안, 링크로 공유하는 사본, 외부 서비스 연결을 나누어 안내합니다.')}>
        <p className="info-updated">{t('최종 업데이트')} <time dateTime="2026-12-05">2026.12.05</time></p>
        <section className="info-section"><h2>{t('저장되는 정보')}</h2><dl className="info-rows">
            <div><dt>{t('이 브라우저')}<small>LOCAL</small></dt><dd>{t('영상 ID, 시작 시간, 곡 순서, 표지 배치와 복원용 원래 순서를 로컬 저장소에 자동 저장합니다. 마지막 재생 위치는 같은 탭의 세션 저장소에 남습니다. 브라우저가 보관하는 동안 유지되며, 사이트 데이터를 지우면 삭제됩니다. 다른 기기로 자동 동기화되지 않습니다.')}</dd></div>
            <div><dt>{t('공유 링크')}<small>SHARED</small></dt><dd>{t('완성본을 감상하거나 기존 긴 주소를 열거나 공유창을 열면 곡 ID·시작 시간·순서·배치와 앨범별 수록곡·앨범 이름을 Vercel Blob에 저장해 단축 주소를 만듭니다. 편집할 때마다 사본을 저장하지는 않습니다. 큰 앨범 탑스터는 편집 화면으로 이동할 때도 같은 저장소를 사용합니다. 자동 만료는 없습니다. 주소를 아는 누구나 탑스터를 열 수 있으며 수정본은 새 사본이 되고 이전 주소는 유지됩니다.')}</dd></div>
            <div><dt>{t('주소와 이미지')}<small>URL / PNG</small></dt><dd>{t('원본 공유 주소와 이미지 주소에도 같은 곡·배치 정보가 포함됩니다. 주소를 받은 사람이나 링크 미리보기 서비스가 이를 읽을 수 있습니다. 다운로드한 이미지는 사용자가 저장한 기기에 남습니다.')}</dd></div>
        </dl><p className="info-cache-note">{t('오프라인 안내 화면·로고·설치 아이콘을 브라우저 캐시에 보관합니다. 가져오기와 재생은 네트워크를 사용합니다. 캐시도 브라우저의 사이트 데이터 삭제로 지울 수 있습니다.')}</p></section>
        <p className="info-cache-note">{t('앨범별 수록곡·원본 목록 ID·앨범 이름도 초안에 포함됩니다. 큰 탑스터의 서버 연결이 실패하면 현재 탭의 임시 미리보기에 같은 데이터를 보관합니다. 음악 파일은 저장하지 않습니다.')}</p><section className="info-section"><h2>{t('외부 서비스 연결')}</h2><p>{t('YouTube 곡은 공식 플레이어·이미지 서버와 noembed를, SoundCloud 곡은 공식 위젯·oEmbed와 SoundCloud 이미지 서버를 사용합니다. 제목·가수 또는 채널명과 표지를 조회하며, 공유 링크 저장·이미지 생성·웹사이트 제공은 Vercel 서버에서 처리합니다. 폰트는 자체 제공됩니다.')}</p><p>{t('이 과정에서 브라우저 또는 서버가 YouTube 영상 ID·SoundCloud 곡 ID, 요청 URL 등 필요한 정보를 전송합니다. 서비스 제공자는 IP 주소·브라우저 정보·쿠키 등을 각자의 정책에 따라 처리할 수 있습니다. 연결된 계정과 원본 서비스 설정에 따라 처리 방식이 달라질 수 있습니다.')}</p><div className="info-policy-links">
            <a href="https://www.youtube.com/t/terms" target="_blank" rel="noopener noreferrer">{t('YouTube 이용약관')} ↗</a><a href="https://policies.google.com/privacy" target="_blank" rel="noopener noreferrer">{t('Google 개인정보처리방침')} ↗</a><a href="https://vercel.com/legal/privacy-notice" target="_blank" rel="noopener noreferrer">{t('Vercel 개인정보 안내')} ↗</a><a href="https://soundcloud.com/pages/privacy" target="_blank" rel="noopener noreferrer">{t('SoundCloud 개인정보처리방침')} ↗</a><a href="https://soundcloud.com/terms-of-use" target="_blank" rel="noopener noreferrer">{t('SoundCloud 이용약관')} ↗</a><a href="https://noembed.com/" target="_blank" rel="noopener noreferrer">{t('noembed 서비스 안내')} ↗</a>
        </div><p>{t('요청 과다 방지를 위해 서버 메모리에서 IP별 1분 단위 요청 횟수를 관리합니다. 호스팅·외부 서비스의 접속 로그 보관은 해당 제공자의 설정과 정책을 따릅니다.')}</p></section>
        <section className="info-section"><h2>{t('직접 관리하고 지우기')}</h2><ol className="info-list">
            <li><strong>{t('현재 목록 비우기')}</strong><p>{t('편집 화면의 전체 비우기로 현재 작업을 비울 수 있습니다. 실행 취소 기록과 이미 공유한 서버 사본까지 삭제하는 기능은 아닙니다.')}</p></li>
            <li><strong>{t('기기에 남은 정보 삭제')}</strong><p>{t('브라우저 설정에서 topstertube.vercel.app의 사이트 데이터를 삭제하세요. 초안과 복원 정보가 지워집니다. 같은 기기를 함께 쓴다면 작업 후 이 방법을 이용하세요.')}</p></li>
            <li><strong>{t('공유 사본 삭제 문의')}</strong><p>{t('공유 주소의 서버 사본 삭제는 GitHub 이슈로 문의할 수 있습니다. 공개 게시판이므로 이름·이메일 등 개인정보를 적지 마세요. 공유 주소도 공개하고 싶지 않다면 링크를 올리기 전에 비공개 전달 방법을 문의해주세요. 운영자가 확인 후 처리하며, 이미 복사된 이미지나 외부 서비스의 캐시는 별도로 남을 수 있습니다.')}</p><a className="info-inline-link" href="https://github.com/vividhyeok/topstertube/issues/new" target="_blank" rel="noopener noreferrer">{t('삭제 문의·문제 제보')} ↗</a></li>
        </ol></section>
        <section className="info-section info-small-note"><h2>{t('확장 프로그램과 예전 링크')}</h2><p>{t('확장 프로그램 개발은 잠정 중단된 상태입니다. 이 안내는 현재 웹사이트를 기준으로 하며, 예전 확장 프로그램의 로컬 데이터는 해당 브라우저의 확장 프로그램 관리에서 별도로 확인해야 합니다.')}</p><p>{t('기존 공유 링크도 같은 공개 공유 원칙을 따릅니다. 페이지를 닫거나 로컬 초안을 지워도 이미 공유한 링크는 사라지지 않습니다.')}</p></section>
    </InfoLayout>;
}
