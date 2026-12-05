import InfoLayout from '../components/InfoLayout';
import Icon from '../components/Icon';
import { useI18n } from '../lib/i18n';
import { MAX_TRACKS } from '../lib/mosaic';

export default function Help() {
    const { t, localPath } = useI18n();
    const steps = [
        ['link', '좋아하는 곡을 모으세요.', 'YouTube Music의 공개·미등록 목록이나 SoundCloud의 공개 플레이리스트 링크를 복사하세요. 같은 입력칸에 붙여넣으면 서비스를 자동으로 구분합니다.'],
        ['mosaic', '링크를 붙여넣으세요.', '첫 화면에서 링크를 넣고 가져오기를 누르세요. 곡 수에 맞춰 자동 배치되며, 표지를 모두 같은 크기로 바꿀 수도 있습니다.'],
        ['share', '내 모양으로, 함께 듣기.', '표지 배치나 곡 순서를 편집하고 공유 아이콘을 누르세요. 링크는 재생 가능한 탑스터로, PNG는 이미지로 공유됩니다.'],
    ];
    const questions = [
        ['앨범 단위로도 만들 수 있나요?', '입력창 위에서 앨범을 선택하고 YouTube Music 앨범 또는 SoundCloud 플레이리스트 링크를 넣으세요. 링크 하나가 표지 한 장이 되며, 다음 링크는 기존 앨범 뒤에 추가됩니다. 표지를 옮기면 앨범 재생 순서가 바뀌고 수록곡 순서는 유지됩니다. 앨범 이름은 표지 편집에서 선택적으로 입력할 수 있습니다. 최대 49개 표지이며, 곡 모드에서는 기존처럼 개별 곡으로 가져옵니다.'],
        ['앱처럼 설치할 수 있나요?', '브라우저 메뉴의 앱 설치 또는 홈 화면에 추가를 이용하세요. iPhone에서는 Safari 공유 메뉴에서 홈 화면에 추가를 선택할 수 있습니다. 설치 후 독립된 창으로 열리며, 가져오기·재생은 인터넷 연결이 필요합니다.'],
        ['링크가 불러와지지 않아요.', '공개 또는 미등록 플레이리스트인지 확인하세요. 비공개 목록, 자동 믹스, 지역·접근 제한 목록은 가져오지 못할 수 있습니다. 실패하면 기존 작업은 유지됩니다.'],
        ['몇 곡까지 만들 수 있나요?', '{{0}}곡까지 새로 만들 수 있습니다. 초과하면 일부만 가져오지 않고 필요한 삭제 수를 알려드립니다. 재생목록에서 초과한 곡을 뺀 뒤 다시 가져오세요.'],
        ['왜 빈 공간이나 흐린 표지가 있나요?', '일부 곡 수에는 표지를 정사각형으로 유지하기 위한 여백이 있습니다. YouTube·SoundCloud에서 제공하는 표지를 사용하므로, 원본이 작으면 크게 보일 때 흐릴 수 있습니다.'],
        ['곡이 재생되지 않거나 영상 창이 보여요.', 'Topster와 List에서는 작은 공식 플레이어로, Player에서는 큰 화면으로 재생됩니다. 재생 버튼은 저장된 곡과 위치부터 이어주며, 하단 ×는 재생도 종료합니다. 비공개·삭제·외부 재생 제한 곡은 안내에 따라 다음 곡이나 원본 서비스 링크를 이용하세요. YouTube는 화면을 벗어나면 일시정지됩니다. 다른 서비스도 화면 잠금·앱 전환 시 재생이 멈출 수 있습니다.'],
        ['인스타그램에서 음악도 재생되나요?', '저장한 PNG와 스토리 이미지는 정지 이미지입니다. 스토리에 올린 뒤 Instagram의 링크 스티커에 복사한 공유 주소를 넣으면 탑스터로 연결할 수 있습니다.'],
    ];
    return <InfoLayout page="help" title={t('플레이리스트를, 나만의 탑스터로.')} description={t('링크를 붙이고, 표지를 배치하고, 함께 들으세요. 처음이라면 아래 세 단계면 충분합니다.')}>
        <div className="info-actions"><a className="info-primary" href={localPath('/')}><Icon name="plus" />{t('내 탑스터 만들기')}</a><a href="#editing">{t('편집 방법 보기')} ↓</a></div>
        <ol className="guide-steps">{steps.map(([icon, title, body], i) => <li key={title}><span className="guide-index">0{i + 1}</span><div><h2><Icon name={icon} size={18} />{t(title)}</h2><p>{t(body)}</p></div></li>)}</ol>
        <section id="editing" className="info-section"><h2>{t('모양과 순서, 원하는 쪽부터.')}</h2><dl className="info-rows">
            <div><dt>{t('표지 배치')}</dt><dd>{t('표지를 누르면 아래 편집창에서 한 곡의 크기를 1×1·2×2·3×3으로 고르거나 위치를 지정할 수 있습니다. 배치 편집에서는 드래그도 가능합니다. 남은 표지가 자동으로 맞춰지고, 재생 순서는 왼쪽 위에서 오른쪽 아래를 따릅니다.')}</dd></div>
            <div><dt>{t('곡 순서')}</dt><dd>{t('목록의 손잡이를 드래그해 순서를 바꾸세요. 손잡이에 초점을 두고 위·아래 방향키를 쓰거나, 곡 설정의 이동할 순서를 선택해도 됩니다. 이 탭에서는 각 곡의 표지 위치와 크기가 유지됩니다.')}</dd></div>
            <div><dt>{t('되돌리기')}</dt><dd>{t('실행 취소·다시 실행으로 실수를 복구하세요. 자동 배치로 되돌리기는 직접 만든 배치를 풀고, 기록된 편집 전 순서가 있으면 그 순서도 복원합니다.')}</dd></div>
        </dl></section>
        <section className="info-section"><h2>{t('목록을 바꿀 때')}</h2><p>{t('음악 가져오기에 새 링크를 넣으면 기본적으로 현재 목록을 교체합니다. 합치고 싶을 때만 기존 목록에 추가를 선택하세요. 한 번에 지우려면 편집 상단의 전체 비우기를 누르세요. 실수로 비웠다면 바로 실행 취소할 수 있습니다.')}</p></section>
        <section className="info-section"><h2>{t('저장과 공유')}</h2><p>{t('작업은 이 브라우저에 자동 저장됩니다. 완성본을 감상하면 단축 주소가 기본으로 표시되며, 기존 긴 링크도 자동으로 단축합니다. 저장소 연결에 실패해도 현재 탑스터는 유지되며 다시 시도할 수 있습니다.')}</p><p>{t('공유 링크는 그때의 곡과 배치를 담은 사본입니다. 나중에 편집해도 이전 링크는 바뀌지 않으니 수정한 탑스터는 다시 공유하세요.')}</p><a className="info-inline-link" href={localPath('/privacy')}>{t('저장되는 정보와 삭제 방법')} ↗</a></section>
        <section className="info-section" id="faq"><h2>{t('궁금한 점')}</h2><div className="info-faq">{questions.map(([question, answer]) => <details key={question}><summary>{t(question)}</summary><p>{t(answer, MAX_TRACKS)}</p></details>)}</div></section>
        <section className="info-section info-small-note"><h2>{t('확장 프로그램 개발 상태')}</h2><p>{t('확장 프로그램 개발은 잠정 중단되었습니다. YouTube Music에서 플레이리스트를 만들어 링크로 가져오는 방식을 권장합니다.')}</p><a className="info-inline-link" href="https://music.youtube.com/" target="_blank" rel="noopener noreferrer">{t('YouTube Music에서 플레이리스트 만들기')} ↗</a></section>
    </InfoLayout>;
}
