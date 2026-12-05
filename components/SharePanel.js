import Icon from './Icon';
import { useI18n } from '../lib/i18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { decodeTopsterData } from '../lib/topsterPayload';
import { createShortLink } from '../lib/shortLinkClient';

export default function SharePanel({ payload }) {
    const { t, locale, localPath } = useI18n();
    const [origin, setOrigin] = useState('');
    const [short, setShort] = useState(null);
    const [busy, setBusy] = useState(true);
    const [exporting, setExporting] = useState(false);
    const attempted = useRef(null);
    const [message, setMessage] = useState('');
    const [withList, setWithList] = useState(false);
    const count = useMemo(() => decodeTopsterData(payload).links.filter(Boolean).length, [payload]);
    const current = useRef(payload);
    current.current = payload;
    useEffect(() => { setOrigin(window.location.origin); }, []);
    useEffect(() => { setMessage(''); }, [payload]);
    const longUrl = `${origin}${localPath('/')}?d=${encodeURIComponent(payload)}`;
    const shortUrl = short?.payload === payload ? `${origin}${localPath(short.path)}` : '';
    const needsShortLink = payload.length > 5000 && !shortUrl;
    const url = shortUrl || (needsShortLink ? '' : longUrl);
    const imageUrl = `${origin}/api/share-card?format=square&labels=${withList ? '1' : '0'}&scale=2&lang=${locale}&v=6&${shortUrl ? `code=${short.path.split('/').pop()}` : `d=${encodeURIComponent(payload)}`}`;
    async function copy(text) {
        try { await navigator.clipboard.writeText(text); setMessage(t("복사했습니다.")); return true; }
        catch { setMessage(t("복사 권한이 없습니다. 주소를 길게 눌러 직접 복사해주세요.")); return false; }
    }
    const shorten = useCallback(async () => {
        setBusy(true); setMessage(t("단축 링크를 저장하고 있습니다…"));
        const requested = payload;
        try {
            const path = await createShortLink(payload);
            if (current.current !== requested) return;
            setShort({ payload: requested, path });
            setMessage(t("단축 링크를 준비했습니다."));
        } catch (error) { if (current.current === requested) setMessage(t(error.message)); }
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
        if (await copy(html)) setMessage(t(withList ? '정보 포함 HTML을 복사했습니다. 글쓰기의 HTML 모드에 붙여넣으세요.' : '표지만 있는 HTML을 복사했습니다. 글쓰기의 HTML 모드에 붙여넣으세요.'));
    }
    async function download() {
        if (exporting) return;
        setExporting(true);
        setMessage(t("이미지를 만들고 있습니다…"));
        try {
            const target = new URL(imageUrl);
            const useBody = payload.length > 5000 && !shortUrl;
            if (useBody) target.searchParams.delete('d');
            const res = await fetch(target.toString(), { ...(useBody ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ payload }) } : {}), signal: AbortSignal.timeout(120000) });
            if (!res.ok) throw new Error();
            const objectUrl = URL.createObjectURL(await res.blob());
            const a = document.createElement('a'); a.href = objectUrl; a.download = `topstertube-square${withList ? '-list' : ''}.png`; a.click();
            setTimeout(() => URL.revokeObjectURL(objectUrl), 10000); setMessage(t('이미지를 저장했습니다.'));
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
        <fieldset className="export-options"><legend>{t('이미지 · HTML 구성')}</legend><div className="export-style" role="group" aria-label={t('이미지 · HTML 구성')}><button type="button" aria-pressed={!withList} onClick={() => setWithList(false)}><Icon name="grid" />{t('표지만')}</button><button type="button" aria-pressed={withList} onClick={() => setWithList(true)}><Icon name="list" />{t('표지 + 정보')}</button></div></fieldset>
        {withList && count >= 16 && <p className="export-note">{t('표지가 16개 이상이면 스마트폰에서 우측 글씨가 작게 보일 수 있습니다.')}</p>}
        <div className="button-row secondary-actions">
            <button aria-label={t("PNG 저장")} aria-busy={exporting} disabled={busy || exporting} onClick={download}><Icon name="download" /><span>{t('이미지 저장')}</span></button>
            <button className="blog-image-copy" aria-label={t("HTML 복사")} title={t('HTML 복사')} disabled={busy || needsShortLink} onClick={copyImageLink}><Icon name="code" /><span>{t('HTML 복사')}</span></button>
        </div>
        <p className="status-message" role="status">{message}</p>
    </section>;
}
