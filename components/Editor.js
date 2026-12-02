import featuredAlbums from '../lib/featuredAlbums.json';
import Cover from './Cover';
import Brand from './Brand';
import NewTopsterLink from './NewTopsterLink';
import TrackSettings from './TrackSettings';
import SortableTracks from './SortableTracks';
import Icon from './Icon';
import { useI18n, LanguageSwitch } from '../lib/i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/router';
import { decodeTopsterData, encodeTopsterData } from '../lib/topsterPayload';
import { layoutData, parsePlaylist, parseVideo, suggestLayouts } from '../lib/editor';
import { loadYouTubeApi } from '../lib/youtube';
import { fetchMusicMetadata } from '../lib/music';
import { soundCloudUrl, importSoundCloudTracks } from '../lib/soundcloud';
import SharePanel from './SharePanel';
import Sheet from './Sheet';
import { createMosaic, placeCover, orderByPlacement, restoreTrackOrder, MAX_TRACKS } from '../lib/mosaic';

const DRAFT_KEY = 'topstertube:draft:v1';
const SOURCE_ORDER_KEY = 'topstertube:source-order:v1';
const demo = ['sBzrzS1Ag_g', 'fJ9rUzIMcZQ', '4NRXx6U8ABQ', 'hTWKbfoikeg', 'kJQP7kiw5Fk', '09R8_2nJtjg', 'bo_efYhYU2A', 'rYEDA3JcQqw', 'dQw4w9WgXcQ'];

export default function Editor({ initialData, startFresh = false }) {
    const { t, localPath } = useI18n();
    const router = useRouter();
    const [tracks, setTracks] = useState(initialData?.links || []);
    const [layout, setLayout] = useState(initialData?.theme === 'mosaic' ? 'mosaic' : initialData?.theme === 'classic' ? 'classic' : `${initialData?.w || 3}x${initialData?.h || 3}`);
    const [input, setInput] = useState('');
    const [append, setAppend] = useState(false);
    const [status, setStatus] = useState('');
    const [ready, setReady] = useState(false);
    const draftStarted = useRef(!startFresh);
    const [busy, setBusy] = useState(false);
    const [undoHistory, setUndoHistory] = useState([]);
    const [redoHistory, setRedoHistory] = useState([]);
    const undo = undoHistory[undoHistory.length - 1];
    const [editorView, setEditorView] = useState('canvas');
    const [importOpen, setImportOpen] = useState(false);
    const cancelledImport = useRef(false);
    const [selected, setSelected] = useState(null);
    const [sharing, setSharing] = useState(false);
    const [originalOrder, setOriginalOrder] = useState(null);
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
    const displayedTracks = tracks.filter(Boolean);
    const trackIds = [...new Set(displayedTracks.map(track => track.id))].sort().join(',');
    useEffect(() => {
        const controller = new AbortController();
        const ids = trackIds ? trackIds.split(',') : [];
        let cursor = 0;
        async function worker() {
            while (cursor < ids.length && !controller.signal.aborted) {
                const id = ids[cursor++];
                const result = await fetchMusicMetadata(id, controller.signal);
                if (!controller.signal.aborted) setMetadata(current => ({ ...current, [id]: result }));
            }
        }
        for (let i = 0; i < Math.min(4, ids.length); i++) worker();
        return () => controller.abort();
    }, [trackIds]);
    useEffect(() => {
        if (!initialData && !startFresh) {
            try {
                const saved = localStorage.getItem(DRAFT_KEY);
                if (saved) {
                    const data = decodeTopsterData(saved);
                    setTracks(data.links); setLayout(data.theme === 'mosaic' ? 'mosaic' : data.theme === 'classic' ? 'classic' : `${data.w}x${data.h}`);
                    setComposition(data.composition || null);
                    try {
                        const source = JSON.parse(localStorage.getItem(SOURCE_ORDER_KEY) || 'null');
                        if (source?.draft === saved) setOriginalOrder(decodeTopsterData(source.order).links.filter(Boolean));
                    } catch { /* The draft remains usable without its source order. */ }
                    setStatus(t("이 브라우저에 저장된 작업을 복원했습니다."));
                }
            } catch { setStatus(t("저장된 작업을 읽지 못했습니다. 새로 만들 수 있습니다.")); }
        }
        setReady(true);
        return () => { cleanupImport.current?.(); helperPlayer.current?.destroy?.(); };
    }, [initialData, startFresh, t]);
    useEffect(() => {
        if (!ready) return;
        // Visiting a fresh canvas must not erase a previously saved draft.
        if (!draftStarted.current) {
            if (!tracks.some(Boolean)) return;
            draftStarted.current = true;
        }
        try {
            localStorage.setItem(DRAFT_KEY, payload);
            if (originalOrder) localStorage.setItem(SOURCE_ORDER_KEY, JSON.stringify({ draft: payload, order: encodeTopsterData({ theme: 'mosaic', links: originalOrder }) }));
            else localStorage.removeItem(SOURCE_ORDER_KEY);
            setSaved(true);
            if (startFresh && router.query.new) {
                const query = { ...router.query }; delete query.new;
                router.replace({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false }).catch(() => {});
            }
        }
        catch { setSaved(false); setStatus(t("브라우저 자동 저장을 사용할 수 없습니다. 공유 링크를 복사해 보관해주세요.")); }
    }, [ready, payload, originalOrder, t, tracks, startFresh, router]);
    function setUndo(snapshot) {
        if (snapshot === null) setUndoHistory(current => current.slice(0, -1));
        else { setUndoHistory(current => [...current.slice(-29), snapshot]); setRedoHistory([]); }
    }
    function change(next, autoFit = false) {
        setUndo({ tracks, layout, composition, originalOrder });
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
        setUndo({ tracks, layout, composition, originalOrder });
        setTracks(next); setComposition(null); setLayout('mosaic');
        setSelected(null); setArranging(false); setAppend(false); setOriginalOrder(null);
    }
    function restoreUndo() {
        if (!undo) return;
        setRedoHistory(current => [...current, { tracks, layout, composition, originalOrder }]);
        setTracks(undo.tracks); setLayout(undo.layout); setComposition(undo.composition || null);
        setSelected(null); setUndo(null); setAppend(false); setOriginalOrder(undo.originalOrder || null);
    }
    function restoreRedo() {
        const next = redoHistory[redoHistory.length - 1];
        if (!next) return;
        setUndoHistory(current => [...current.slice(-29), { tracks, layout, composition, originalOrder }]);
        setRedoHistory(current => current.slice(0, -1));
        setTracks(next.tracks); setLayout(next.layout); setComposition(next.composition || null); setOriginalOrder(next.originalOrder || null); setSelected(null);
    }
    function reorderTrack(from, to) {
        if (from === to) return;
        const next = [...displayedTracks];
        const [track] = next.splice(from, 1); next.splice(to, 0, track);
        if (!originalOrder) setOriginalOrder([...displayedTracks]);
        change(next);
        if (mosaic) setComposition({ side: mosaic.side, pins: mosaic.tiles.map((tile, index) => ({ ...tile, index: next.indexOf(displayedTracks[index]) })).sort((a, b) => a.index - b.index) });
        setStatus(t('{{0}}번으로 이동했습니다.', to + 1));
    }
    function openImport() { setImportOpen(true); requestAnimationFrame(() => inputRef.current?.focus()); }
    function clearAll() { replaceTracks([]); setInput(''); setStatus(t('목록을 비웠습니다. 실행 취소로 복구할 수 있습니다.')); }
    function positionCover(index, x, y, size, exactSize = false) {
        const base = mosaic ? { side: mosaic.side, pins: [{ ...mosaic.tiles[index], index }] } : null;
        const next = placeCover(used, base, index, x, y, size, exactSize);
        if (!next) { setStatus(t('이 위치에는 배치할 수 없습니다. 다른 위치나 작은 크기를 선택해주세요.')); return; }
        const ordered = orderByPlacement(tracks.filter(Boolean), next);
        setUndo({ tracks, layout, composition, originalOrder });
        if (!originalOrder) setOriginalOrder(tracks.filter(Boolean));
        setTracks(ordered.tracks); setComposition(ordered.composition);
        if (selected !== null) setSelected(ordered.indices.get(selected));
        setStatus(t('배치 순서대로 재생됩니다.'));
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
        cancelledImport.current = false;
        const playlist = parsePlaylist(input);
        if (playlist && !input.trim().includes('\n')) {
            setBusy(true); setStatus(t("YouTube 플레이리스트를 불러오는 중…"));
            try {
                const YT = await loadYouTubeApi();
                if (cancelledImport.current) throw new Error(t('가져오기를 취소했습니다.'));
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
                setStatus(append ? t("{{0}}곡 중 {{1}}곡을 추가했습니다.{{2}}", ids.length, selected.length, '') : t('{{0}}곡으로 교체했습니다.', selected.length)); setInput(''); setAppend(false); setImportOpen(false);
            } catch (error) { setStatus(error.message || t("목록을 불러오지 못했습니다.")); }
            finally { helperPlayer.current?.destroy?.(); helperPlayer.current = null; cleanupImport.current = null; setBusy(false); }
            return;
        }
        const values = input.split(/\s+/).filter(Boolean);
        const existing = append ? tracks.filter(Boolean) : [];
        const hasSoundCloud = values.some(value => soundCloudUrl(value));
        const controller = new AbortController();
        if (hasSoundCloud) { setBusy(true); setStatus(t('SoundCloud 목록을 불러오는 중…')); cleanupImport.current = () => controller.abort(); }
        try {
            const parsed = [];
            if (!values.length) throw new Error('YouTube 또는 SoundCloud 링크를 확인해주세요.');
            for (const value of values) {
                if (soundCloudUrl(value)) parsed.push(...await importSoundCloudTracks(value, helper.current, controller.signal));
                else {
                    const track = parseVideo(value);
                    if (!track) throw new Error('YouTube 또는 SoundCloud 링크를 확인해주세요.');
                    parsed.push(track);
                }
            }
            if (existing.length + parsed.length > MAX_TRACKS) { setStatus(t('최대 {{0}}곡까지 담을 수 있습니다. {{1}}곡을 삭제하거나 입력에서 뺀 뒤 다시 추가해주세요.', MAX_TRACKS, existing.length + parsed.length - MAX_TRACKS)); return; }
            const next = [...existing, ...parsed];
            if (append) change(next, true); else replaceTracks(next);
            setInput(''); setAppend(false); setImportOpen(false);
            setStatus(append ? t('{{0}}곡을 추가했습니다.{{1}}', parsed.length, '') : t('{{0}}곡으로 교체했습니다.', parsed.length));
        } catch (error) { setStatus(t(error.message || '목록을 불러오지 못했습니다.')); }
        finally { if (hasSoundCloud) { cleanupImport.current = null; setBusy(false); } }
    }

    const importForm = <>                <form onSubmit={add} className="quick-import">
                    <label className="sr-only" htmlFor="music-input">{t("음악 링크")}</label>
                    <textarea ref={inputRef} id="music-input" value={input} onChange={e => setInput(e.target.value)} placeholder={t("유튜브 뮤직 / 사클 플레이리스트 링크 입력")} rows={2} autoFocus={used > 0} disabled={busy} aria-describedby="import-status" />
                    <div className="button-row"><button className="primary import-button" aria-label={busy ? t("불러오는 중…") : t("+ 음악 추가")} disabled={busy || !input.trim()} type="submit"><Icon name="plus" /><span>{busy ? t("불러오는 중…") : used && !append ? t('새 목록으로 교체') : t("가져오기")}</span></button>{!used && <button type="button" disabled={busy} className="text-button" onClick={() => { change(demo.map(id => ({ id, t: 0 })), true); setStatus(t("샘플을 넣었습니다. 표지를 눌러 편집해보세요.")); }}>{t("샘플로 시작하기")}</button>}</div>
                    {used > 0 && <label className="import-option"><input type="checkbox" checked={append} disabled={busy} onChange={event => setAppend(event.target.checked)} />{t('기존 목록에 추가')}</label>}
                </form>
                <div ref={helper} className="import-player" hidden={!busy} />
                <p id="import-status" className="status-message" role="status">{status}</p>
                {!used && undo && <button className="text-button" disabled={busy} onClick={restoreUndo}><Icon name="undo" />{t('실행 취소')}</button>}</>;
    return <main className="studio">
        <header className="site-header"><Brand href={localPath('/')} /><nav>{used > 0 ? <button className="icon-button" aria-label={t('음악 가져오기')} title={t('음악 가져오기')} onClick={openImport}><Icon name="plus" /></button> : <><a href={localPath('/help')}>{t('사용법')}</a><a href={localPath('/privacy')}>{t('개인정보')}</a></>}<LanguageSwitch /></nav></header>
        {used > 0 && <div className="editor-create-row"><NewTopsterLink /></div>}
        {!used && <section className="studio-hero"><div className="hero-copy"><h1>{t('플레이리스트를')}<br />{t('탑스터로.')}</h1><p>{t('링크 하나로.')}</p>{importForm}</div><figure className="hero-example"><div className="example-grid">{featuredAlbums.map(album => <a key={album.src} href={album.source} target="_blank" rel="noopener noreferrer" title={`${album.artist} — ${album.title}`}><img src={album.src} alt={`${album.artist} — ${album.title}`} width="600" height="600" /></a>)}</div><figcaption>{t('모으고, 순서를 정하고, 함께 듣고.')}</figcaption></figure></section>}
        {used > 0 && <div className="workspace-summary"><span className="workspace-count"><strong>{String(used).padStart(2, '0')}</strong> / {MAX_TRACKS} <span>{t('곡')}</span></span><div className="workspace-actions"><button className="icon-button" aria-label={t('실행 취소')} title={t('실행 취소')} disabled={!undo || busy} onClick={restoreUndo}><Icon name="undo" /></button><button className="icon-button" aria-label={t('다시 실행')} title={t('다시 실행')} disabled={!redoHistory.length || busy} onClick={restoreRedo}><Icon name="redo" /></button><button className="clear-all-button" aria-label={t('전체 삭제')} disabled={busy} onClick={clearAll}><Icon name="trash" size={17} /><span>{t('전체 비우기')}</span></button></div></div>}
        {used > 0 && !importOpen && <p className="workspace-status" role="status">{status}</p>}

        {used > 0 && <div className={`studio-columns ${editorView === 'sequence' ? 'sequence-view' : ''}`}>
            <section className="editor-panel">
                <div className="section-heading"><h2>{t("모양")}</h2></div>
                {used > 0 && <><p className="layout-intro">{t("{{0}}곡에 어울리는 모양", used)}</p><div className="layout-picker" role="group" aria-label={t("탑스터 모양 제안")}>{suggestLayouts(used).map(option => <button key={option.value} aria-pressed={layout === option.value} disabled={busy} onClick={() => {
                    // Sparse legacy collections may have occupied slots after the new capacity.
                    const next = tracks.filter(Boolean);
                    setUndo({ tracks, layout, composition, originalOrder }); setTracks(next); setComposition(null); setLayout(option.value); setArranging(false);
                    setStatus(t("{{0}} · {{1}}곡을 모두 담았습니다.", t(option.label), next.length));
                }}><Icon name={option.value === "mosaic" ? "mosaic" : "grid"} /><strong>{t(option.label)}</strong><span>{t(option.detail)}</span></button>)}</div>
                <p className="muted">{t("모양을 바꿔도 모든 곡이 유지됩니다.")}</p></>}
                <div className="editor-tools"><span className="muted">{ready ? saved ? t('이 기기에 저장됨') : t('자동 저장 불가') : t('작업 불러오는 중')}</span></div>


            </section>
            <aside className="preview-panel"><div className="editor-tabs" role="tablist" aria-label={t('탑스터 편집')}>
                {[['canvas', '표지 배치', 'mosaic'], ['sequence', '곡 순서', 'list']].map(([view, label, icon]) => <button key={view} id={`edit-tab-${view}`} role="tab" aria-selected={editorView === view} aria-controls={`edit-panel-${view}`} tabIndex={editorView === view ? 0 : -1} onClick={() => setEditorView(view)} onKeyDown={event => { if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return; event.preventDefault(); const next = event.key === 'Home' ? 'canvas' : event.key === 'End' ? 'sequence' : view === 'canvas' ? 'sequence' : 'canvas'; setEditorView(next); requestAnimationFrame(() => document.getElementById(`edit-tab-${next}`)?.focus()); }}><Icon name={icon} /><span>{t(label)}</span></button>)}
            </div><div id="edit-panel-canvas" role="tabpanel" aria-labelledby="edit-tab-canvas" hidden={editorView !== 'canvas'}>{mosaic && <div className="arrange-tools"><button className="arrange-toggle" aria-pressed={arranging} onClick={() => setArranging(!arranging)}><Icon name="move" /><span>{t('배치 편집')}</span></button><button className="icon-button" aria-label={t("자동 배치로 되돌리기")} title={t("자동 배치로 되돌리기")} disabled={!composition && !originalOrder} onClick={() => { setUndo({ tracks, layout, composition, originalOrder }); if (originalOrder) setTracks(restoreTrackOrder(tracks, originalOrder)); setOriginalOrder(null); setComposition(null); setStatus(t('자동 배치로 되돌렸습니다.')); }}><Icon name="reset" /></button></div>}
                {arranging && mosaic && <p className="muted">{t('표지를 드래그하거나 눌러 위치와 크기를 바꾸세요.')}</p>}
                <div ref={canvasRef} className={`editor-grid ${arranging && mosaic ? 'arranging' : ''} ${mosaic ? 'editor-mosaic' : settings.theme === 'classic' ? 'editor-classic' : ''}`} style={{ gridTemplateColumns: `repeat(${mosaic?.side || settings.w}, 1fr)`, ...(mosaic ? { gridTemplateRows: `repeat(${mosaic.side}, 1fr)`, aspectRatio: '1' } : {}) }}>{Array.from({ length: mosaic ? used : settings.capacity }, (_, i) => <button type="button" key={i} onPointerDown={e => startDrag(e, i)} onPointerMove={updateDrag} onPointerUp={finishDrag} onPointerCancel={() => { dragRef.current = null; setDrag(null); }} style={mosaic ? { gridColumn: `${mosaic.tiles[i].x + 1} / span ${mosaic.tiles[i].size}`, gridRow: `${mosaic.tiles[i].y + 1} / span ${mosaic.tiles[i].size}` } : undefined} aria-label={t("{{0}}번 곡 {{1}}", i + 1, tracks[i] ? t('편집') : t('추가'))} className={settings.theme === 'classic' ? i < 10 ? 'tier-large' : i < 22 ? 'tier-medium' : 'tier-small' : ''} onClick={() => { if (suppressClick.current) { suppressClick.current = false; return; } tracks[i] ? setSelected(i) : openImport(); }}>{tracks[i] ? <Cover id={tracks[i].id} src={metadata[tracks[i].id]?.artwork} alt={metadata[tracks[i].id]?.title || t("{{0}}번 곡 커버", i + 1)} priority={i === 0} /> : <span>+</span>}</button>)}</div>
                </div><div id="edit-panel-sequence" role="tabpanel" aria-labelledby="edit-tab-sequence" hidden={editorView !== 'sequence'}><SortableTracks tracks={displayedTracks} metadata={metadata} disabled={busy} onMove={reorderTrack} onEdit={index => setSelected(tracks.indexOf(displayedTracks[index]))} /></div>
                {used > 0 && <div className="canvas-actions"><a className="listen-link" href={localPath(`/?d=${encodeURIComponent(payload)}`)} aria-label={t("내 탑스터 재생하기")}><Icon name="play" /><span>{t("감상하기")}</span></a><button className="icon-button share-trigger" aria-label={t("공유 / 저장")} title={t("공유 / 저장")} onClick={() => setSharing(true)}><Icon name="share" /></button></div>}
            </aside>
        </div>}
        <footer className="studio-footer"><a href={localPath("/help")}>{t("사용법")}</a><a href="https://music.youtube.com/" target="_blank" rel="noopener noreferrer">{t("YouTube Music에서 플레이리스트 만들기")}</a><a href={localPath("/privacy")}>{t("개인정보")}</a></footer>
        {drag && <div className="drag-cover" style={{ left: drag.x, top: drag.y }} aria-hidden="true"><Cover id={tracks[drag.index].id} src={metadata[tracks[drag.index].id]?.artwork} alt="" /></div>}
        {used > 0 && importOpen && <Sheet title={t('음악 가져오기')} onClose={() => { cancelledImport.current = true; cleanupImport.current?.(); setImportOpen(false); }}>{importForm}</Sheet>}
        {sharing && <Sheet title={t("탑스터 공유")} onClose={() => setSharing(false)}><SharePanel payload={payload} /></Sheet>}
        {selected !== null && tracks[selected] && <Sheet title={t("{{0}}번 곡 편집", selected + 1)} onClose={() => setSelected(null)}>
            <div className="selected-track"><div><Cover id={tracks[selected].id} src={metadata[tracks[selected].id]?.artwork} alt="" /></div><p className="selected-title">{metadata[tracks[selected].id]?.title || tracks[selected].id}</p></div>
            {editorView === 'canvas' && mosaic && <div className="cover-size-picker"><span>{t('표지 크기')}</span><div role="group" aria-label={t('표지 크기')}>{[1, 2, 3].map(size => <button key={size} type="button" aria-pressed={mosaic.tiles[selected].size === size} onClick={() => positionCover(selected, mosaic.tiles[selected].x, mosaic.tiles[selected].y, size, true)}>{size} × {size}</button>)}</div><p>{t('남은 공간은 다른 표지가 자동으로 채웁니다.')}</p></div>}
            <TrackSettings><label className="sheet-field">{t("시작 시간 (초)")}<input aria-label={t("{{0}}번 곡 시작 시간 (초)", selected + 1)} type="number" min="0" max="86400" value={tracks[selected].t} disabled={busy} onChange={e => { const next = [...tracks]; next[selected] = { ...next[selected], t: Math.max(0, Math.min(86400, Number(e.target.value) || 0)) }; change(next); }} /></label>
            {editorView === 'canvas' && mosaic && <fieldset className="position-fields"><legend>{t('표지 배치')}</legend><label>{t('행')}<select aria-label={t('표지 행')} value={mosaic.tiles[selected].y} onChange={e => positionCover(selected, mosaic.tiles[selected].x, Number(e.target.value), mosaic.tiles[selected].size)}>{Array.from({ length: mosaic.side }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}</select></label><label>{t('열')}<select aria-label={t('표지 열')} value={mosaic.tiles[selected].x} onChange={e => positionCover(selected, Number(e.target.value), mosaic.tiles[selected].y, mosaic.tiles[selected].size)}>{Array.from({ length: mosaic.side }, (_, i) => <option key={i} value={i}>{i + 1}</option>)}</select></label></fieldset>}
            <label className="sheet-field">{t("순서 이동")}<select aria-label={t("이동할 순서")} value={selected} disabled={busy} onChange={e => { const target = Number(e.target.value); const next = [...tracks]; const [track] = next.splice(selected, 1); next.splice(target, 0, track); change(next); setSelected(target); setStatus(t("{{0}}번으로 이동했습니다.", target + 1)); }}>{tracks.map((_, i) => <option key={i} value={i}>{i + 1}{t("번")}</option>)}</select></label>
            </TrackSettings><div className="button-row track-sheet-actions"><button disabled={selected === 0 || busy} onClick={() => { move(selected, -1); setSelected(selected - 1); }}>{t("앞으로 이동")}</button><button disabled={selected === tracks.length - 1 || busy} onClick={() => { move(selected, 1); setSelected(selected + 1); }}>{t("뒤로 이동")}</button><button disabled={busy} onClick={() => { change(tracks.filter((_, i) => i !== selected)); setSelected(null); setStatus(t("곡을 삭제했습니다. 실행 취소로 복구할 수 있습니다.")); }}>{t("삭제")}</button></div>
        </Sheet>}
    </main>;
}
