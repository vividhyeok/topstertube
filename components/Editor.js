import Icon from './Icon';
import { useI18n, LanguageSwitch } from '../lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { decodeTopsterData, encodeTopsterData } from '../lib/topsterPayload';
import { layoutData, parsePlaylist, parseVideo, suggestLayouts } from '../lib/editor';
import { loadYouTubeApi, fetchTrackMetadata } from '../lib/youtube';
import SharePanel from './SharePanel';
import Sheet from './Sheet';
import { createMosaic, placeCover, MAX_TRACKS } from '../lib/mosaic';

const DRAFT_KEY = 'topstertube:draft:v1';
const demo = ['sBzrzS1Ag_g', 'fJ9rUzIMcZQ', '4NRXx6U8ABQ', 'hTWKbfoikeg', 'kJQP7kiw5Fk', '09R8_2nJtjg', 'bo_efYhYU2A', 'rYEDA3JcQqw', 'dQw4w9WgXcQ'];

export default function Editor({ initialData }) {
    const { t, localPath } = useI18n();
    const [tracks, setTracks] = useState(initialData?.links || []);
    const [layout, setLayout] = useState(initialData?.theme === 'mosaic' ? 'mosaic' : initialData?.theme === 'classic' ? 'classic' : `${initialData?.w || 3}x${initialData?.h || 3}`);
    const [input, setInput] = useState('');
    const [append, setAppend] = useState(false);
    const [status, setStatus] = useState('');
    const [ready, setReady] = useState(false);
    const [busy, setBusy] = useState(false);
    const [undo, setUndo] = useState(null);
    const [selected, setSelected] = useState(null);
    const [sharing, setSharing] = useState(false);
    const [composition, setComposition] = useState(initialData?.composition || null);
    const [arranging, setArranging] = useState(false);
    const [drag, setDrag] = useState(null);
    const dragRef = useRef(null);
    const suppressClick = useRef(false);
    const canvasRef = useRef(null);
    const [saved, setSaved] = useState(false);
    const inputRef = useRef(null);
    const [metadata, setMetadata] = useState({});
    const helper = useRef(null);
    const helperPlayer = useRef(null);
    const cleanupImport = useRef(null);
    const settings = layoutData(layout);
    const payload = encodeTopsterData({ ...settings, links: tracks, composition });
    const used = tracks.slice(0, settings.capacity).filter(Boolean).length;
    const mosaic = useMemo(() => settings.theme === 'mosaic' ? createMosaic(used, composition) : null, [settings.theme, used, composition]);
    const trackIds = [...new Set(tracks.filter(Boolean).map(track => track.id))].join(',');
    useEffect(() => {
        const controller = new AbortController();
        const ids = trackIds ? trackIds.split(',') : [];
        let cursor = 0;
        async function worker() {
            while (cursor < ids.length && !controller.signal.aborted) {
                const id = ids[cursor++];
                const result = await fetchTrackMetadata(id, controller.signal);
                if (!controller.signal.aborted) setMetadata(current => ({ ...current, [id]: result }));
            }
        }
        for (let i = 0; i < Math.min(4, ids.length); i++) worker();
        return () => controller.abort();
    }, [trackIds]);
    useEffect(() => {
        if (!initialData) {
            try {
                const saved = localStorage.getItem(DRAFT_KEY);
                if (saved) {
                    const data = decodeTopsterData(saved);
                    setTracks(data.links); setLayout(data.theme === 'mosaic' ? 'mosaic' : data.theme === 'classic' ? 'classic' : `${data.w}x${data.h}`);
                    setComposition(data.composition || null);
                    setStatus(t("이 브라우저에 저장된 작업을 복원했습니다."));
                }
            } catch { setStatus(t("저장된 작업을 읽지 못했습니다. 새로 만들 수 있습니다.")); }
        }
        setReady(true);
        return () => { cleanupImport.current?.(); helperPlayer.current?.destroy?.(); };
    }, [initialData, t]);
    useEffect(() => {
        if (!ready) return;
        try { localStorage.setItem(DRAFT_KEY, payload); setSaved(true); }
        catch { setSaved(false); setStatus(t("브라우저 자동 저장을 사용할 수 없습니다. 공유 링크를 복사해 보관해주세요.")); }
    }, [ready, payload, t]);
    function change(next, autoFit = false) {
        setUndo({ tracks, layout, composition });
        setTracks(next);
        if (composition) {
            const pins = composition.pins.map(pin => ({ ...pin, index: next.indexOf(tracks[pin.index]) >= 0 ? next.indexOf(tracks[pin.index]) : next[pin.index]?.id === tracks[pin.index]?.id ? pin.index : -1 })).filter(pin => pin.index >= 0);
            const adjusted = pins.length ? { ...composition, pins } : null;
            try { createMosaic(next.filter(Boolean).length, adjusted); setComposition(adjusted); }
            catch { setComposition(null); setStatus(t('곡 수가 바뀌어 자동 배치로 다시 정리했습니다.')); }
        }
        const lastUsed = next.reduce((last, track, index) => track ? index + 1 : last, 0);
        if ((autoFit && !tracks.some(Boolean)) || lastUsed > settings.capacity) setLayout(suggestLayouts(lastUsed)[0].value);
    }
    function move(index, delta) {
        const next = [...tracks]; const target = index + delta;
        if (target < 0 || target >= next.length) return;
        [next[index], next[target]] = [next[target], next[index]]; change(next);
    }
    function replaceTracks(next) {
        setUndo({ tracks, layout, composition });
        setTracks(next); setComposition(null); setLayout('mosaic');
        setSelected(null); setArranging(false); setAppend(false);
    }
    function restoreUndo() {
        setTracks(undo.tracks); setLayout(undo.layout); setComposition(undo.composition || null);
        setSelected(null); setUndo(null); setAppend(false);
    }
    function positionCover(index, x, y, size) {
        const next = placeCover(used, composition, index, x, y, size);
        if (!next) { setStatus(t('이 위치에는 배치할 수 없습니다. 다른 위치나 작은 크기를 선택해주세요.')); return; }
        setUndo({ tracks, layout, composition }); setComposition(next);
        setStatus(t('배치를 수정했습니다. 주변 표지는 빈 공간에 맞춰 조정됩니다.'));
    }
    function startDrag(event, index) {
        if (!arranging || !mosaic || busy) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = { index, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, moved: false };
    }
    function updateDrag(event) {
        const current = dragRef.current;
        if (!current) return;
        const next = { ...current, x: event.clientX, y: event.clientY, moved: current.moved || Math.hypot(event.clientX - current.startX, event.clientY - current.startY) > 6 };
        dragRef.current = next;
        if (next.moved) setDrag(next);
    }
    function finishDrag(event) {
        const current = dragRef.current;
        dragRef.current = null; setDrag(null);
        if (!current?.moved) return;
        suppressClick.current = true;
        setTimeout(() => { suppressClick.current = false; }, 0);
        const rect = canvasRef.current.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX >= rect.right || event.clientY < rect.top || event.clientY >= rect.bottom) return;
        positionCover(current.index, Math.floor((event.clientX - rect.left) / rect.width * mosaic.side), Math.floor((event.clientY - rect.top) / rect.height * mosaic.side), mosaic.tiles[current.index].size);
    }
    async function add(event) {
        event.preventDefault();
        if (busy) return;
        const playlist = parsePlaylist(input);
        if (playlist && !input.trim().includes('\n')) {
            setBusy(true); setStatus(t("YouTube 플레이리스트를 불러오는 중…"));
            try {
                const YT = await loadYouTubeApi();
                const ids = await new Promise((resolve, reject) => {
                    let finished = false;
                    let poll;
                    let timeout;
                    const finish = (value, error) => {
                        if (finished) return; finished = true; clearInterval(poll); clearTimeout(timeout);
                        error ? reject(error) : resolve(value);
                    };
                    cleanupImport.current = () => finish(null, new Error(t("가져오기를 취소했습니다.")));
                    helperPlayer.current?.destroy?.();
                    const host = document.createElement('div'); helper.current.replaceChildren(host);
                    helperPlayer.current = new YT.Player(host, { width: 240, height: 240, playerVars: { playsinline: 1 }, events: {
                        onReady: (e) => e.target.cuePlaylist({ listType: 'playlist', list: playlist }),
                        onError: () => finish(null, new Error(t("비공개·삭제 또는 재생 제한된 목록은 가져올 수 없습니다. 공개/미등록 상태를 확인하거나 개별 영상 링크를 넣어주세요."))),
                    } });
                    poll = setInterval(() => { const list = helperPlayer.current?.getPlaylist?.(); if (list?.length) finish(list.filter(id => /^[A-Za-z0-9_-]{11}$/.test(id))); }, 250);
                    timeout = setTimeout(() => finish(null, new Error(t("목록에 접근할 수 없습니다. 비공개·YouTube 자동 믹스·지역 제한 목록일 수 있습니다. 공개/미등록 목록 또는 개별 영상 링크를 넣어주세요."))), 15000);
                });
                const existing = append ? tracks.filter(Boolean) : [];
                if (existing.length + ids.length > MAX_TRACKS) { setStatus(t("최대 {{0}}곡까지 담을 수 있습니다. {{1}}곡을 재생목록에서 삭제한 뒤 다시 가져와주세요. 기존 탑스터는 유지됩니다.", MAX_TRACKS, existing.length + ids.length - MAX_TRACKS)); return; }
                const available = MAX_TRACKS - existing.length;
                const selected = ids.slice(0, Math.max(0, available));
                const next = [...existing, ...selected.map(id => ({ id, t: 0 }))];
                if (append) change(next, true); else replaceTracks(next);
                setStatus(append ? t("{{0}}곡 중 {{1}}곡을 추가했습니다.{{2}}", ids.length, selected.length, '') : t('{{0}}곡으로 교체했습니다.', selected.length)); setInput(''); setAppend(false);
            } catch (error) { setStatus(error.message || t("목록을 불러오지 못했습니다.")); }
            finally { helperPlayer.current?.destroy?.(); helperPlayer.current = null; cleanupImport.current = null; setBusy(false); }
            return;
        }
        const values = input.split(/\s+/).filter(Boolean);
        const parsed = values.map(parseVideo);
        if (!values.length || parsed.some(v => !v)) { setStatus(t("YouTube 영상 링크 또는 영상 ID를 확인해주세요. 여러 링크는 줄바꿈으로 구분하세요.")); return; }
        const existing = append ? tracks.filter(Boolean) : [];
        if (existing.length + parsed.length > MAX_TRACKS) { setStatus(t("최대 {{0}}곡까지 담을 수 있습니다. {{1}}곡을 삭제하거나 입력에서 뺀 뒤 다시 추가해주세요.", MAX_TRACKS, existing.length + parsed.length - MAX_TRACKS)); return; }
        const next = [...existing]; let added = 0;
        for (const track of parsed) {
            let index = next.findIndex(v => !v);
            if (index < 0) index = next.length;
            if (index >= MAX_TRACKS) break;
            next[index] = track; added++;
        }
        if (append) change(next, true); else replaceTracks(next);
        setInput(''); setAppend(false); setStatus(append ? t("{{0}}곡을 추가했습니다.{{1}}", added, '') : t('{{0}}곡으로 교체했습니다.', added));
    }
    return <main className="studio">
        <header className="site-header"><a className="wordmark" href={localPath("/")}>topster<span>tube</span><i /></a><nav><a href={localPath("/help")}>{t("사용법")}</a><a href={localPath("/privacy")}>{t("개인정보")}</a><LanguageSwitch /></nav></header>
        <section className={`studio-hero ${used ? 'has-tracks' : ''}`}>
            <div className="hero-copy"><h1>{t("플레이리스트를")}<br />{t("탑스터로.")}</h1><p>{t("YouTube · YouTube Music 링크 하나로.")}</p>
                <form onSubmit={add} className="quick-import">
                    <label htmlFor="music-input">{t("YouTube 링크")}</label>
                    <textarea ref={inputRef} id="music-input" value={input} onChange={e => setInput(e.target.value)} placeholder={t("플레이리스트 또는 영상 링크 붙여넣기")} rows={2} disabled={busy} aria-describedby="import-status" />
                    <div className="button-row"><button className="primary import-button" aria-label={busy ? t("불러오는 중…") : t("+ 음악 추가")} disabled={busy || !input.trim()} type="submit"><Icon name="plus" /><span>{busy ? t("불러오는 중…") : used && !append ? t('새 목록으로 교체') : t("가져오기")}</span></button>{used > 0 && <button type="button" className="icon-button" aria-label={t('전체 삭제')} title={t('전체 삭제')} disabled={busy} onClick={() => { replaceTracks([]); setInput(''); setStatus(t('목록을 비웠습니다. 실행 취소로 복구할 수 있습니다.')); }}><Icon name="trash" /></button>}{!used && <button type="button" disabled={busy} className="text-button" onClick={() => { change(demo.map(id => ({ id, t: 0 })), true); setStatus(t("샘플을 넣었습니다. 표지를 눌러 편집해보세요.")); }}>{t("샘플로 시작하기")}</button>}</div>
                    {used > 0 && <label className="import-option"><input type="checkbox" checked={append} disabled={busy} onChange={event => setAppend(event.target.checked)} />{t('기존 목록에 추가')}</label>}
                </form>
                <div ref={helper} className="import-player" hidden={!busy} />
                <p id="import-status" className="status-message" role="status">{status}</p>
                {!used && undo && <button className="text-button" onClick={restoreUndo}><Icon name="undo" />{t('실행 취소')}</button>}
            </div>
            {!used && <figure className="hero-example"><div className="example-grid">{demo.map((id, i) => <img key={id} src={`https://img.youtube.com/vi/${id}/mqdefault.jpg`} alt={t("{{0}}번 예시 음악 표지", i + 1)} />)}</div><figcaption>{t("모으고, 순서를 정하고, 함께 듣고.")}</figcaption></figure>}
        </section>
        {used > 0 && <div className="studio-columns">
            <section className="editor-panel">
                <div className="section-heading"><h2>{t("내 탑스터 만들기")}</h2><span className="badge">{t("{{0}}곡 · 최대 {{1}}곡", used, MAX_TRACKS)}</span></div>
                {used > 0 && <><p className="layout-intro">{t("{{0}}곡에 어울리는 모양", used)}</p><div className="layout-picker" role="group" aria-label={t("탑스터 모양 제안")}>{suggestLayouts(used).map(option => <button key={option.value} aria-pressed={layout === option.value} disabled={busy} onClick={() => {
                    // Sparse legacy collections may have occupied slots after the new capacity.
                    const next = tracks.filter(Boolean);
                    setUndo({ tracks, layout, composition }); setTracks(next); setComposition(null); setLayout(option.value); setArranging(false);
                    setStatus(t("{{0}} · {{1}}곡을 모두 담았습니다.", t(option.label), next.length));
                }}><Icon name={option.value === "mosaic" ? "mosaic" : "grid"} /><strong>{t(option.label)}</strong><span>{t(option.detail)}</span></button>)}</div>
                <p className="muted">{t("모양을 바꿔도 모든 곡이 유지됩니다.")}</p></>}
                <div className="editor-tools"><span className="muted">{ready ? saved ? t("이 기기에 저장됨") : t("자동 저장 불가") : t("작업 불러오는 중")}</span><button className="icon-button" aria-label={t("실행 취소")} title={t("실행 취소")} disabled={!undo || busy} onClick={restoreUndo}><Icon name="undo" /></button></div>
                <details className="track-details"><summary>{t("곡 목록 편집")}</summary><ol className="edit-tracks">{tracks.map((track, index) => track && <li key={`${index}-${track.id}`}>
                    <span className="track-number">{String(index + 1).padStart(2,'0')}</span><img src={`https://img.youtube.com/vi/${track.id}/default.jpg`} alt="" loading="lazy" />
                    <a href={`https://www.youtube.com/watch?v=${track.id}`} target="_blank" rel="noopener noreferrer" title={metadata[track.id]?.title || track.id}>{metadata[track.id]?.title || track.id}</a>
                    <label className="time-field"><span className="sr-only">{index + 1}{t("번 곡 시작 시간 (초)")}</span><input aria-label={t("{{0}}번 곡 시작 시간 (초)", index + 1)} type="number" min="0" max="86400" value={track.t} disabled={busy} onChange={e => { const next = [...tracks]; next[index] = { ...track, t: Math.max(0, Math.min(86400, Number(e.target.value) || 0)) }; change(next); }} /><span>{t("초")}</span></label>
                    <div className="track-tools"><button disabled={index === 0 || busy} aria-label={t("{{0}}번 곡 위로", index + 1)} onClick={() => move(index, -1)}><Icon name="up" size={16} /></button><button disabled={index === tracks.length - 1 || busy} aria-label={t("{{0}}번 곡 아래로", index + 1)} onClick={() => move(index, 1)}><Icon name="down" size={16} /></button><button disabled={busy} aria-label={t("{{0}}번 곡 삭제", index + 1)} onClick={() => change(tracks.filter((_, i) => i !== index))}><Icon name="trash" size={16} /></button></div>
                </li>)}</ol></details>

            </section>
            <aside className="preview-panel"><div className="section-heading"><h2>{t("탑스터")}</h2><span className="muted">{used ? t("표지를 눌러 편집") : t("링크를 넣어 시작하세요")}</span></div>{mosaic && <div className="arrange-tools"><button className="arrange-toggle" aria-pressed={arranging} onClick={() => setArranging(!arranging)}><Icon name="move" /><span>{t('배치 편집')}</span></button><button className="icon-button" aria-label={t("자동 배치로 되돌리기")} title={t("자동 배치로 되돌리기")} disabled={!composition} onClick={() => { setUndo({ tracks, layout, composition }); setComposition(null); setStatus(t('자동 배치로 되돌렸습니다.')); }}><Icon name="reset" /></button></div>}
                {arranging && mosaic && <p className="muted">{t('표지를 드래그하거나 눌러 위치와 크기를 바꾸세요.')}</p>}
                <div ref={canvasRef} className={`editor-grid ${arranging && mosaic ? 'arranging' : ''} ${mosaic ? 'editor-mosaic' : settings.theme === 'classic' ? 'editor-classic' : ''}`} style={{ gridTemplateColumns: `repeat(${mosaic?.side || settings.w}, 1fr)`, ...(mosaic ? { gridTemplateRows: `repeat(${mosaic.side}, 1fr)`, aspectRatio: '1' } : {}) }}>{Array.from({ length: mosaic ? used : settings.capacity }, (_, i) => <button type="button" key={i} onPointerDown={e => startDrag(e, i)} onPointerMove={updateDrag} onPointerUp={finishDrag} onPointerCancel={() => { dragRef.current = null; setDrag(null); }} style={mosaic ? { gridColumn: `${mosaic.tiles[i].x + 1} / span ${mosaic.tiles[i].size}`, gridRow: `${mosaic.tiles[i].y + 1} / span ${mosaic.tiles[i].size}` } : undefined} aria-label={t("{{0}}번 곡 {{1}}", i + 1, tracks[i] ? t('편집') : t('추가'))} className={settings.theme === 'classic' ? i < 10 ? 'tier-large' : i < 22 ? 'tier-medium' : 'tier-small' : ''} onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } tracks[i] ? setSelected(i) : inputRef.current?.focus(); }}>{tracks[i] ? <img src={`https://img.youtube.com/vi/${tracks[i].id}/mqdefault.jpg`} alt={metadata[tracks[i].id]?.title || t("{{0}}번 곡 커버", i + 1)} loading="lazy" /> : <span>+</span>}</button>)}</div>
                {used > 0 && <div className="canvas-actions"><a className="listen-link" href={localPath(`/?d=${encodeURIComponent(payload)}`)} aria-label={t("내 탑스터 재생하기")}><Icon name="play" /><span>{t("감상하기")}</span></a><button className="icon-button share-trigger" aria-label={t("공유 / 저장")} title={t("공유 / 저장")} onClick={() => setSharing(true)}><Icon name="share" /></button></div>}
            </aside>
        </div>}
        <footer className="studio-footer"><a href="https://music.youtube.com/" target="_blank" rel="noopener noreferrer">{t("YouTube Music에서 플레이리스트 만들기")}</a><a href={localPath("/privacy")}>{t("개인정보")}</a></footer>
        {drag && <div className="drag-cover" style={{ left: drag.x, top: drag.y }} aria-hidden="true"><img src={`https://img.youtube.com/vi/${tracks[drag.index].id}/mqdefault.jpg`} alt="" /></div>}
        {sharing && <Sheet title={t("탑스터 공유")} onClose={() => setSharing(false)}><SharePanel payload={payload} /></Sheet>}
        {selected !== null && tracks[selected] && <Sheet title={t("{{0}}번 곡 편집", selected + 1)} onClose={() => setSelected(null)}>
            <p className="selected-title">{metadata[tracks[selected].id]?.title || tracks[selected].id}</p>
            <label className="sheet-field">{t("시작 시간 (초)")}<input type="number" min="0" max="86400" value={tracks[selected].t} disabled={busy} onChange={e => { const next = [...tracks]; next[selected] = { ...next[selected], t: Math.max(0, Math.min(86400, Number(e.target.value) || 0)) }; change(next); }} /></label>
            {mosaic && <fieldset className="position-fields"><legend>{t('표지 배치')}</legend><label>{t('행')}<select aria-label={t('표지 행')} value={mosaic.tiles[selected].y} onChange={e => positionCover(selected, mosaic.tiles[selected].x, Number(e.target.value), mosaic.tiles[selected].size)}>{Array.from({ length: mosaic.side }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}</select></label><label>{t('열')}<select aria-label={t('표지 열')} value={mosaic.tiles[selected].x} onChange={e => positionCover(selected, Number(e.target.value), mosaic.tiles[selected].y, mosaic.tiles[selected].size)}>{Array.from({ length: mosaic.side }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}</select></label><label>{t('크기')}<select aria-label={t('표지 크기')} value={mosaic.tiles[selected].size} onChange={e => positionCover(selected, mosaic.tiles[selected].x, mosaic.tiles[selected].y, Number(e.target.value))}>{[1, 2, 3].map(size => <option key={size} value={size}>{size} × {size}</option>)}</select></label></fieldset>}
            <label className="sheet-field">{t("순서 이동")}<select aria-label={t("이동할 순서")} value={selected} disabled={busy} onChange={e => { const target = Number(e.target.value); const next = [...tracks]; const [track] = next.splice(selected, 1); next.splice(target, 0, track); change(next); setSelected(target); setStatus(t("{{0}}번으로 이동했습니다.", target + 1)); }}>{tracks.map((_, i) => <option key={i} value={i}>{i + 1}{t("번")}</option>)}</select></label>
            <div className="button-row"><button disabled={selected === 0 || busy} onClick={() => { move(selected, -1); setSelected(selected - 1); }}>{t("앞으로 이동")}</button><button disabled={selected === tracks.length - 1 || busy} onClick={() => { move(selected, 1); setSelected(selected + 1); }}>{t("뒤로 이동")}</button><button disabled={busy} onClick={() => { change(tracks.filter((_, i) => i !== selected)); setSelected(null); setStatus(t("곡을 삭제했습니다. 실행 취소로 복구할 수 있습니다.")); }}>{t("삭제")}</button></div>
        </Sheet>}
    </main>;
}
