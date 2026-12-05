import Icon from './Icon';
import { useI18n } from '../lib/i18n';
import { useCallback, useEffect, useRef, useState } from 'react';

export default function SharePanel({ payload }) {
    const { t, locale, localPath } = useI18n();
    const [origin, setOrigin] = useState('');
    const [short, setShort] = useState(null);
    const [busy, setBusy] = useState(true);
    const attempted = useRef(null);
    const [message, setMessage] = useState('');
    const [withList, setWithList] = useState(false);
    const [format, setFormat] = useState('square');
    const current = useRef(payload);
    current.current = payload;
    useEffect(() => { setOrigin(window.location.origin); }, []);
    useEffect(() => { setMessage(''); }, [payload]);
    const longUrl = `${origin}${localPath('/')}?d=${encodeURIComponent(payload)}`;
    const shortUrl = short?.payload === payload ? `${origin}${localPath(short.path)}` : '';
    const needsShortLink = payload.length > 5000 && !shortUrl;
    const url = shortUrl || (needsShortLink ? '' : longUrl);
    const imageUrl = `${origin}/api/share-card?format=${format}&labels=${withList ? '1' : '0'}&scale=2&lang=${locale}&v=4&${shortUrl ? `code=${short.path.split('/').pop()}` : `d=${encodeURIComponent(payload)}`}`;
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
        const html = `<a href="${escape(url)}" title="${t('TopsterTube에서 전곡 듣기')}"><img src="${escape(imageUrl)}" alt="${t('이미지를 눌러 전곡 듣기')}" style="max-width:100%;height:auto" /></a>`;
        try {
            if (typeof ClipboardItem === 'undefined' || !navigator.clipboard.write) { if (await copy(html)) setMessage(t('HTML 코드를 복사했습니다. 블로그의 HTML 모드에 붙여넣으세요.')); return; }
            await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([html], { type: 'text/html' }), 'text/plain': new Blob([html], { type: 'text/plain' }) })]);
            setMessage(t('눌러서 들을 수 있는 이미지를 복사했습니다. 블로그 편집기에 붙여넣으세요.'));
        } catch { if (await copy(html)) setMessage(t('HTML 코드를 복사했습니다. 블로그의 HTML 모드에 붙여넣으세요.')); }
    }
    async function download() {
        setMessage(t("이미지를 만들고 있습니다…"));
        try {
            const target = imageUrl;
            const res = await fetch(payload.length > 5000 && !shortUrl ? target.split('&d=')[0] : target, { ...(payload.length > 5000 && !shortUrl ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payload }) } : {}), signal: AbortSignal.timeout(60000) });
            if (!res.ok) throw new Error();
            const objectUrl = URL.createObjectURL(await res.blob());
            const a = document.createElement('a'); a.href = objectUrl; a.download = `topstertube-${format}${withList ? '-list' : ''}.png`; a.click();
            setTimeout(() => URL.revokeObjectURL(objectUrl), 10000); setMessage(format === 'story' ? t('스토리 이미지를 저장했습니다. 인스타그램에서 공유 링크 스티커를 추가하세요.') : t('이미지를 저장했습니다.'));
        } catch { setMessage(t("이미지를 저장하지 못했습니다. 잠시 후 다시 시도해주세요.")); }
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
        <label className="export-format">{t('이미지 비율')}<select aria-label={t('이미지 비율')} value={format} onChange={event => setFormat(event.target.value)}><option value="square">{t('정사각형 · 1:1')}</option><option value="wide">{t('가로 · 1.91:1')}</option><option value="story">{t('스토리 · 9:16')}</option></select></label>
        <div className="button-row secondary-actions">
            <button aria-label={t("PNG 저장")} disabled={busy} onClick={download}><Icon name="download" /><span>{t('이미지 저장')}</span></button>
            <button className="icon-button" aria-label={t("이미지 링크")} title={t("이미지 링크")} disabled={busy || needsShortLink} onClick={() => copy(imageUrl)}><Icon name="image" /></button>
            <button className="blog-image-copy" aria-label={t("HTML 복사")} title={t('이미지를 눌러 전곡 듣기')} disabled={busy || needsShortLink} onClick={copyImageLink}><Icon name="link" /><span>{t('블로그용 이미지 복사')}</span></button>
        </div>
        <p className="status-message" role="status">{message}</p>
    </section>;
}
