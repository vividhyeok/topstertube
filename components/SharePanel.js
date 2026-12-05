import Icon from './Icon';
import { useI18n } from '../lib/i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { decodeTopsterData } from '../lib/topsterPayload';
import { MOBILE_ITEMS_PER_PAGE } from '../lib/exportLayout';

export default function SharePanel({ payload }) {
    const { t, locale, localPath } = useI18n();
    const [origin, setOrigin] = useState('');
    const [short, setShort] = useState(null);
    const [busy, setBusy] = useState(true);
    const [exporting, setExporting] = useState(false);
    const attempted = useRef(null);
    const [message, setMessage] = useState('');
    const [withList, setWithList] = useState(false);
    const [format, setFormat] = useState('square');
    const [listFormat, setListFormat] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width:850px), (pointer:coarse) and (hover:none)').matches ? 'pages' : 'square');
    const count = useMemo(() => decodeTopsterData(payload).links.filter(Boolean).length, [payload]);
    const pageCount = 1 + Math.ceil(count / MOBILE_ITEMS_PER_PAGE);
    const preset = withList ? listFormat : format;
    const layout = withList && ['below', 'pages'].includes(preset) ? preset : 'side';
    const bundled = withList && layout === 'pages';
    const current = useRef(payload);
    current.current = payload;
    useEffect(() => { setOrigin(window.location.origin); }, []);
    useEffect(() => { setMessage(''); }, [payload]);
    const longUrl = `${origin}${localPath('/')}?d=${encodeURIComponent(payload)}`;
    const shortUrl = short?.payload === payload ? `${origin}${localPath(short.path)}` : '';
    const needsShortLink = payload.length > 5000 && !shortUrl;
    const url = shortUrl || (needsShortLink ? '' : longUrl);
    const imageUrl = `${origin}/api/share-card?format=${layout === 'side' ? preset : 'story'}&labels=${withList ? '1' : '0'}&scale=${layout === 'side' ? 2 : 1}&lang=${locale}&layout=${layout}&v=5&${shortUrl ? `code=${short.path.split('/').pop()}` : `d=${encodeURIComponent(payload)}`}`;
    async function copy(text) {
        try { await navigator.clipboard.writeText(text); setMessage(t("복사했습니다.")); return true; }
        catch { setMessage(t("복사 권한이 없습니다. 주소를 길게 눌러 직접 복사해주세요.")); return false; }
    }
    const shorten = useCallback(async () => {
        setBusy(true); setMessage(t("단축 링크를 저장하고 있습니다…"));
        const requested = payload;
        try {
            const response = await fetch('/api/shorten', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payload }), signal: AbortSignal.timeout(20000) });
            const data = await response.json();
            if (!response.ok) throw new Error(t(data.error || "단축 링크 생성에 실패했습니다."));
            if (current.current !== requested) return;
            setShort({ payload: requested, path: data.path });
            setMessage(t("단축 링크를 준비했습니다."));
        } catch (error) { if (current.current === requested) setMessage(error.message); }
        finally { if (current.current === requested) setBusy(false); }
    }, [payload, t]);
    useEffect(() => {
        if (!origin || attempted.current === payload) return;
        attempted.current = payload;
        shorten();
    }, [origin, payload, shorten]);
    async function copyImageLink() {
        const escape = value => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
        const images = Array.from({ length: bundled ? pageCount : 1 }, (_, index) => {
            const source = new URL(imageUrl);
            if (bundled) source.searchParams.set('page', index);
            return `<a href="${escape(url)}" title="${t('TopsterTube에서 전곡 듣기')}"><img src="${escape(source.toString())}" alt="${t('이미지를 눌러 전곡 듣기')}" style="max-width:100%;height:auto" /></a>`;
        });
        const html = images.join('<br>');
        try {
            if (typeof ClipboardItem === 'undefined' || !navigator.clipboard.write) { if (await copy(html)) setMessage(t('HTML 코드를 복사했습니다. 블로그의 HTML 모드에 붙여넣으세요.')); return; }
            await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([html], { type: 'text/plain' }) })]);
            setMessage(t('눌러서 들을 수 있는 이미지를 복사했습니다. 블로그 편집기에 붙여넣으세요.'));
        } catch { if (await copy(html)) setMessage(t('HTML 코드를 복사했습니다. 블로그의 HTML 모드에 붙여넣으세요.')); }
    }
    async function download() {
        if (exporting) return;
        setExporting(true);
        setMessage(t("이미지를 만들고 있습니다…"));
        try {
            const target = new URL(imageUrl);
            if (bundled) target.searchParams.set('bundle', '1');
            const useBody = payload.length > 5000 && !shortUrl;
            if (useBody) target.searchParams.delete('d');
            const res = await fetch(target.toString(), { ...(useBody ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payload }) } : {}), signal: AbortSignal.timeout(120000) });
            if (!res.ok) throw new Error();
            const objectUrl = URL.createObjectURL(await res.blob());
            const a = document.createElement('a'); a.href = objectUrl; a.download = bundled ? 'topstertube-mobile.zip' : layout === 'below' ? 'topstertube-long.png' : `topstertube-${preset}${withList ? '-list' : ''}.png`; a.click();
            setTimeout(() => URL.revokeObjectURL(objectUrl), 10000); setMessage(bundled ? t('PNG {{0}}장을 ZIP으로 저장했습니다.', pageCount) : preset === 'story' ? t('스토리 이미지를 저장했습니다. 인스타그램에서 공유 링크 스티커를 추가하세요.') : t('이미지를 저장했습니다.'));
        } catch { setMessage(t("이미지를 저장하지 못했습니다. 잠시 후 다시 시도해주세요.")); }
        finally { setExporting(false); }
    }
    return <section className="share-panel" aria-label={t("공유 및 저장")}>
        <div className="section-heading"><h2>{t("링크로 함께 듣기")}</h2></div>
        <label htmlFor="share-url">{busy ? t("주소 준비 중") : shortUrl ? t("단축 주소") : needsShortLink ? t('단축 링크 필요') : t("원본 공유 주소")}</label>
        <input id="share-url" readOnly value={origin && !busy ? url : ''} onFocus={e => e.target.select()} />
        {!busy && <div className="share-meta"><span>{shortUrl ? t("저장된 링크") : needsShortLink ? t('이 앨범 탑스터는 단축 링크가 필요합니다. 다시 시도하거나 이미지를 저장해주세요.') : t("공유 링크를 만들 수 없습니다. 원본 링크를 대신 사용할 수 있습니다.")}</span></div>}
        <div className="button-row">
            <button className="primary" disabled={busy || !origin || needsShortLink} onClick={() => copy(url)}><Icon name="link" /><span>{t("링크 복사")}</span></button>
            <button className="icon-button" aria-label={t("공유")} title={t("공유")} disabled={busy || !origin || needsShortLink} onClick={async () => { if (!navigator.share) return copy(url); try { await navigator.share({ title: t("나의 TopsterTube"), url }); } catch (e) { if (e.name !== 'AbortError') setMessage(t("공유 창을 열지 못했습니다. 링크 복사를 이용해주세요.")); } }}><Icon name="share" /></button>
            {!busy && !shortUrl && <button onClick={shorten}>{t("다시 시도")}</button>}
        </div>
        <fieldset className="export-options"><legend>{t('이미지 구성')}</legend><div className="export-style" role="group" aria-label={t('이미지 구성')}><button type="button" aria-pressed={!withList} onClick={() => setWithList(false)}><Icon name="grid" />{t('표지만')}</button><button type="button" aria-pressed={withList} onClick={() => setWithList(true)}><Icon name="list" />{t('표지 + 목록')}</button></div></fieldset>
        <label className="export-format">{t('이미지 형식')}<select aria-label={t('이미지 형식')} value={preset} onChange={event => (withList ? setListFormat : setFormat)(event.target.value)}>
            {withList && <option value="pages">{t('모바일용 · 여러 장')}</option>}
            <option value="square">{t(withList ? '정사각형 · 우측 목록' : '정사각형 · 1:1')}</option><option value="wide">{t(withList ? '가로 · 우측 목록' : '가로 · 1.91:1')}</option><option value="story">{t(withList ? '스토리 · 우측 목록' : '스토리 · 9:16')}</option>
            {withList && <option value="below">{t('긴 세로 · 목록 아래')}</option>}
        </select></label>
        {bundled && <p className="export-note">{t('탑스터 1장 + 목록 {{0}}장 · ZIP', pageCount - 1)}</p>}
        <div className="button-row secondary-actions">
            <button aria-label={t("PNG 저장")} aria-busy={exporting} disabled={busy || exporting} onClick={download}><Icon name="download" /><span>{t('이미지 저장')}</span></button>
            <button className="icon-button" aria-label={t("이미지 링크")} title={t("이미지 링크")} disabled={busy || needsShortLink} onClick={() => copy(imageUrl)}><Icon name="image" /></button>
            <button className="blog-image-copy" aria-label={t("HTML 복사")} title={t('이미지를 눌러 전곡 듣기')} disabled={busy || needsShortLink} onClick={copyImageLink}><Icon name="link" /><span>{t('블로그용 이미지 복사')}</span></button>
        </div>
        <p className="status-message" role="status">{message}</p>
    </section>;
}
