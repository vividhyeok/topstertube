<p align="center">
  <img src="public/brand/wordmark-v3.png" alt="TopsterTube" width="280" />
</p>

<p align="center">플레이리스트를, 나만의 탑스터로.<br />링크 하나로 표지를 모으고, 배치하고, 함께 듣는 음악 콜라주 도구입니다.</p>

<p align="center">
  <a href="https://topstertube.vercel.app/ko">사용해 보기</a> ·
  <a href="https://topstertube.vercel.app/ko/s/UgUNKNuYA4LC3Zyw">예시 탑스터</a> ·
  <a href="https://topstertube.vercel.app/ko/help">사용법</a> ·
  <a href="https://topstertube.vercel.app/en">English UI</a>
</p>

![20곡 예시 탑스터의 PC 화면](docs/screenshots/topster-desktop.png)

## 주요 기능

- **앨범 / 곡 단위 선택** — 앨범 모드에서는 YouTube Music 앨범 또는 SoundCloud 플레이리스트 링크 하나를 표지 한 장으로 추가합니다. 12곡 앨범과 20곡 앨범은 표지 2장·수록곡 32곡이 됩니다. 최대 49개 표지이며, 배치와 순서 편집은 기존 기능을 함께 사용합니다.

- **링크 자동 인식** — YouTube·YouTube Music·SoundCloud 링크를 같은 입력창에 붙여넣습니다. 음악 서비스 선택이나 별도 API 키가 필요하지 않습니다.
- **곡 수에 맞춘 탑스터** — 먼저 곡을 가져오면 크기를 섞은 자동 배치와 같은 크기 배열을 제안합니다. 곡 모드의 새 탑스터는 최대 49곡입니다.
- **한 장씩 크기와 위치 편집** — 표지를 눌러 1×1·2×2·3×3 크기를 선택하거나 드래그해 배치합니다. 주변 표지가 남은 공간에 맞춰집니다.
- **모양과 재생 순서** — 표지 이동은 시각적 순서대로 재생 목록을 정리합니다. 곡 순서 탭에서는 표지 위치·크기를 유지하며 목록을 정렬할 수 있습니다.
- **공유하고 함께 듣기** — 단축 링크, PNG, Instagram 스토리 이미지로 공유합니다. 공유 링크는 Topster로 열리며 Player·List는 같은 컬렉션의 선택적 보기입니다.
- **선택형 이미지 내보내기** — 표지만 또는 앨범·곡 목록 포함을 선택합니다. PC에서는 우측 목록, 모바일에서는 탑스터 1장과 7개씩 나눈 목록 PNG 묶음을 기본 제안하며, 같은 형식 선택에서 우측 목록·긴 세로 이미지·모바일용 여러 장을 바꿀 수 있습니다. 여러 장은 ZIP으로 저장하고, 정사각형·가로형·스토리형 한 장 출력은 2배 해상도를 지원합니다. 한글 전체 글리프가 포함된 Wanted Sans를 서버에 내장하며, 저장된 공유 링크는 짧은 주소와 QR로 표시합니다. 블로그용 이미지 복사는 이미지를 누르면 탑스터로 연결되는 링크를 포함합니다. PNG 파일 자체에는 클릭 링크가 없으므로 Instagram에서는 링크 스티커를 추가하세요. 긴 제목은 줄바꿈과 말줄임으로 처리합니다.
- **자동 저장과 복구** — 브라우저 초안, 실행 취소·다시 실행, 자동 배치 복원을 지원합니다. 재생 버튼은 같은 탭에 저장된 재생 위치부터 이어줍니다.
- **모바일과 PC** — 터치 편집창, 드래그 대체 위치 이동, 키보드 조작, 한국어·영어 화면을 제공합니다.
- **PWA 설치** — 홈 화면이나 PC에 설치해 독립 창으로 열 수 있습니다. 연결이 끊기면 오프라인 안내 화면을 제공합니다.

## 모바일 화면

<p align="center">
  <img src="docs/screenshots/topster-mobile.png" alt="공유받은 탑스터의 모바일 화면" width="280" />
  &nbsp;
  <img src="docs/screenshots/editor-mobile.png" alt="큰 크기 버튼과 접힌 세부 설정을 갖춘 모바일 표지 편집창" width="280" />
</p>

스크린샷은 [20곡 예시 탑스터](https://topstertube.vercel.app/ko/s/UgUNKNuYA4LC3Zyw)를 기준으로 촬영했습니다. PC 편집 화면은 [여기](docs/screenshots/editor-desktop.png)에서 볼 수 있습니다.

## 사용하기

1. YouTube Music의 공개·미등록 재생목록 또는 SoundCloud의 공개 플레이리스트 링크를 복사합니다.
2. **앨범 / 곡**을 선택하고 링크를 붙여넣습니다. 앨범은 **앨범 추가**를 누를 때마다 기존 앨범 뒤에 쌓이며, 곡은 **가져오기**를 누릅니다. 곡 모드의 새 링크는 기본적으로 현재 목록을 교체하며, 합치려면 **기존 목록에 추가**를 선택합니다.
3. 원하는 모양과 순서를 만든 뒤 공유 아이콘으로 링크나 이미지를 저장합니다.

새 작업은 상단의 **새 탑스터 만들기**로 시작합니다. 버튼만 눌러서는 기존 초안을 지우지 않으며, 새 곡을 가져오면 새 작업을 자동 저장합니다. 공유 링크는 생성 당시의 사본이므로 편집 후에는 다시 공유해주세요.

## 앱으로 설치하기

Android·PC는 지원 브라우저 메뉴의 **앱 설치**, iPhone은 Safari 공유 메뉴의 **홈 화면에 추가**를 이용합니다. 가져오기·재생은 인터넷 연결이 필요합니다. 오프라인 캐시는 안내 화면과 브랜드 아이콘으로 한정됩니다.

## 로컬 실행

Node.js **20.9 이상**과 npm이 필요합니다.

```bash
npm ci
npm run dev
```

[http://localhost:3000](http://localhost:3000)에서 확인할 수 있습니다. 한국어는 `/ko`, 영어는 `/en`으로 접근합니다.

### 단축 링크 저장소 (선택)

단축 링크를 사용하려면 Vercel 프로젝트에 **private Vercel Blob** 저장소를 연결하고 `.env.local`에 서버 전용 토큰을 설정합니다.

```dotenv
BLOB_READ_WRITE_TOKEN=your_vercel_blob_token
```

토큰을 Git에 커밋하지 마세요. 저장소가 없어도 편집·원본 공유 링크·이미지 저장은 사용할 수 있습니다. 단축 링크는 공유창을 열 때 자동 생성되며, 실패하면 원본 주소로 대체됩니다.

## 테스트와 빌드

```bash
npm run lint
npm run build
npx playwright install chromium
npm start
# 다른 터미널에서
npm test
```

Playwright로 PC·모바일의 가져오기, 편집, 저장·복원, 공유, 언어 전환, 공식 플레이어 전환을 검증합니다. 자동 테스트는 외부 플레이어와 저장소의 일부 응답을 모의하며, 실제 SoundCloud 가져오기·재생·PNG 생성 등 외부 연동은 별도로 확인합니다.

## 기술 구성

| 영역 | 구성 |
| --- | --- |
| 웹 | Next.js Pages Router · React |
| 배치 | 정사각형 격자 기반 모자이크와 개별 표지 고정 |
| 재생·가져오기 | YouTube IFrame API · SoundCloud Widget / oEmbed |
| 이미지 생성 | Sharp · 자체 제공 Wanted Sans 폰트 |
| 공유 저장 | Vercel Blob · 변경되지 않는 단축 링크 사본 |
| 배포·검증 | Vercel · Playwright · ESLint |

## 지원 범위

- YouTube·SoundCloud의 공식 플레이어를 사용합니다. 비공개·삭제·지역 제한·외부 재생 제한 콘텐츠는 가져오거나 재생하지 못할 수 있습니다.
- SoundCloud는 공개 링크를 지원합니다. 일부 단축 링크는 원본 공유 주소가 필요할 수 있습니다.
- 새 생성은 최대 49개 표지입니다. 곡 모드는 49곡, 앨범 모드는 49개 앨범이며 수록곡은 별도로 유지됩니다. 큰 데이터의 안전한 처리를 위해 앨범당 500곡·전체 수록곡 5,000곡을 상한으로 둡니다. 기존 Classic 42·직사각형·최대 100곡 링크는 계속 열 수 있습니다.
- YouTube는 화면을 벗어나면 일시정지됩니다. 다른 서비스의 화면 잠금·앱 전환·자동 재생도 브라우저와 원본 서비스 설정에 따라 중단될 수 있습니다.
- 브라우저 초안은 기기 간 자동 동기화되지 않습니다. 공유 링크를 아는 누구나 해당 탑스터를 열 수 있습니다.
- PNG·스토리 내보내기는 정지 이미지입니다. Instagram에서 재생 화면으로 연결하려면 공유 링크 스티커를 추가하세요.
- 확장 프로그램 개발은 잠정 중단되었습니다. 웹에서 재생목록 링크를 가져오는 흐름을 권장합니다.

자세한 데이터 저장·삭제 방식은 [개인정보 안내](https://topstertube.vercel.app/ko/privacy)를 참고하세요.

## 크레딧

- **Wanted Sans** — SIL Open Font License 1.1. [라이선스](public/fonts/OFL-WantedSans.txt)
- 배너 앨범 이미지의 출처는 [featuredAlbums.json](lib/featuredAlbums.json)에 기록되어 있습니다.
- 탑스터 표지는 각 음악 서비스가 제공하는 이미지이며, 음악·앨범 이미지의 권리는 각 권리자에게 있습니다.
