import Cover from '../components/Cover';
import { useRouter } from 'next/router';
import { flattenCollection, coverMetadata } from '../lib/collection';
import { previewCollection } from '../lib/preview';
import { createShortLink, rememberShortLink } from '../lib/shortLinkClient';
import PageMetadata from '../components/PageMetadata';
import Brand from '../components/Brand';
import NewTopsterLink from '../components/NewTopsterLink';
import Icon from '../components/Icon';
import { useI18n, LanguageSwitch } from '../lib/i18n';
import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import Head from 'next/head';
import { loadYouTubeApi } from '../lib/youtube';
import { fetchMusicMetadata, musicUrl } from '../lib/music';
import { isSoundCloudId, loadSoundCloudPlayerApi, cachedSoundCloudMetadata } from '../lib/soundcloud';
import Editor from '../components/Editor';
import SharePanel from '../components/SharePanel';
import Sheet from '../components/Sheet';
import { createMosaic } from '../lib/mosaic';
import { decodeTopsterSearchParams, encodeTopsterData } from '../lib/topsterPayload';

const BUFFERING_RECOVERY_MS = 18000;

function hasTopsterParams(searchParams) {
    if (searchParams.get('d')) return true;
    return Array.from(searchParams.keys()).some((key) => /^link\d+$/.test(key));
}

function useUrlSearchParams(initialPayload) {
    const router = useRouter();
    const [searchParams, setSearchParams] = useState(initialPayload ? new URLSearchParams({ d: initialPayload }) : null);

    useEffect(() => {
        const syncSearchParams = () => {
            const params = new URLSearchParams(window.location.search);
            if (initialPayload) params.set('d', initialPayload);
            else if (/\/s\/[A-Za-z0-9_-]{16}$/.test(window.location.pathname) && typeof router.query.d === 'string') params.set('d', router.query.d);
            else if (params.has('preview') || (/\/s\/[A-Za-z0-9_-]{16}$/.test(window.location.pathname) && router.query.preview === '1')) {
                try { const snapshot = sessionStorage.getItem('topstertube:preview'); if (snapshot) params.set('d', snapshot); } catch { /* Storage is optional. */ }
            }
            setSearchParams(current => {
                // Changing only the displayed short address must not reload the
                // collection or interrupt its current player and editing state.
                if (current && current.has('edit') === params.has('edit') && current.has('new') === params.has('new') && hasTopsterParams(current) && hasTopsterParams(params) && encodeTopsterData(decodeTopsterSearchParams(current)) === encodeTopsterData(decodeTopsterSearchParams(params))) return current;
                return params;
            });
        };
        syncSearchParams();
        window.addEventListener('popstate', syncSearchParams);
        return () => window.removeEventListener('popstate', syncSearchParams);
    }, [initialPayload, router.asPath, router.query.d, router.query.preview]);

    return searchParams;
}

async function mapLimit(items, limit, worker) {
    const results = new Array(items.length);
    let nextIndex = 0;

    async function runWorker() {
        while (nextIndex < items.length) {
            const currentIndex = nextIndex;
            nextIndex += 1;
            results[currentIndex] = await worker(items[currentIndex], currentIndex);
        }
    }

    const workers = Array.from({ length: Math.min(limit, items.length) }, runWorker);
    await Promise.all(workers);
    return results;
}

function PlayerContent({ initialPayload, shareCode }) {
    const { t, localPath } = useI18n();
    const router = useRouter();
    const searchParams = useUrlSearchParams(initialPayload);
    const hasSharedTopster = searchParams ? hasTopsterParams(searchParams) : null;
    const editorData = useMemo(() => hasSharedTopster ? decodeTopsterSearchParams(searchParams) : null, [hasSharedTopster, searchParams]);
    const [covers, setCovers] = useState([]);
    const hasAlbums = covers.some(cover => cover?.album);
    const links = useMemo(() => hasAlbums ? flattenCollection(covers) : covers, [covers, hasAlbums]);
    const albumGroups = useMemo(() => {
        if (!hasAlbums) return [];
        const groups = covers.map((cover, index) => ({ cover, index, tracks: [] }));
        links.forEach((link, index) => groups[link.coverIndex].tracks.push({ link, index }));
        return groups.filter(group => group.cover);
    }, [covers, links, hasAlbums]);
    const [expandedAlbums, setExpandedAlbums] = useState([]);
    const [gridConfig, setGridConfig] = useState({ w: 3, h: 3, theme: 'grid' });
    const mosaic = useMemo(() => gridConfig.theme === 'mosaic' ? createMosaic(covers.length, gridConfig.composition) : null, [gridConfig.theme, gridConfig.composition, covers.length]);
    const [activeIdx, setActiveIdx] = useState(null);
    const [gridHeight, setGridHeight] = useState('auto');
    const [metadata, setMetadata] = useState({});
    const metadataRef = useRef(metadata);
    metadataRef.current = metadata;
    const [playbackStatus, setPlaybackStatus] = useState(null);
    const [playing, setPlaying] = useState(false);
    const [progress, setProgress] = useState({ time: 0, duration: 0 });
    const [resume, setResume] = useState(null);
    const [showShare, setShowShare] = useState(false);
    const [view, setView] = useState('topster');
    const viewRef = useRef(view);
    viewRef.current = view;
    const [playerAttempt, setPlayerAttempt] = useState(0);
    const [repeat, setRepeat] = useState(false);
    const repeatRef = useRef(false);
    repeatRef.current = repeat;
    const resumeTimeRef = useRef(null);
    const dockRef = useRef(null);
    const stageRef = useRef(null);
    const failedTracks = useRef(new Set());
    const payload = encodeTopsterData({ ...gridConfig, links: covers });
    const [shortAddressError, setShortAddressError] = useState(false);
    const [shortAddressAttempt, setShortAddressAttempt] = useState(0);
    useEffect(() => {
        if (!editorData?.links.some(Boolean)) return;
        const snapshot = encodeTopsterData(editorData);
        if (shareCode) { rememberShortLink(snapshot, `/s/${shareCode}`); return; }
        if (searchParams?.has('edit')) return;
        let cancelled = false;
        setShortAddressError(false);
        createShortLink(snapshot).then(path => {
            if (cancelled || router.asPath === localPath(path)) return;
            // Keep this collection and player mounted while making its saved
            // public URL the address-bar default. Reload resolves the short URL.
            return router.replace({ pathname: router.pathname, query: { d: snapshot } }, localPath(path), { shallow: true, scroll: false });
        }).catch(() => { if (!cancelled) setShortAddressError(true); });
        return () => { cancelled = true; };
    }, [editorData, searchParams, shareCode, localPath, router, shortAddressAttempt]);

    const gridRef = useRef(null);
    const cellRefs = useRef([]);
    const overlayRef = useRef(null);
    const playerSlotRef = useRef(null);
    const playerRef = useRef(null);
    const playerProviderRef = useRef(null);
    const bufferingTimerRef = useRef(null);
    const bufferingRetryRef = useRef({});
    const activeIdxRef = useRef(activeIdx);
    const linksRef = useRef(links);

    activeIdxRef.current = activeIdx;
    linksRef.current = links;

    const clearBufferTimer = useCallback(() => {
        if (bufferingTimerRef.current) {
            clearTimeout(bufferingTimerRef.current);
            bufferingTimerRef.current = null;
        }
    }, []);

    const togglePlay = (idx) => {
        failedTracks.current.delete(idx);
        setPlaybackStatus(null);
        if (activeIdxRef.current === idx && playerRef.current) {
            const player = playerRef.current;
            if (player.getPlayerState?.() === 1) player.pauseVideo?.();
            else player.playVideo?.();
        } else setActiveIdx(idx);
    };

    const playOrResume = () => {
        if (activeIdx !== null) { togglePlay(activeIdx); return; }
        if (resume && links[resume.index]) {
            resumeTimeRef.current = resume.time;
            setActiveIdx(resume.index);
            setResume(null);
        } else setActiveIdx(links.findIndex(Boolean));
    };

    const advanceNext = useCallback(() => {
        const cur = activeIdxRef.current;
        const list = linksRef.current;
        if (cur === null) { setActiveIdx(list.findIndex(Boolean) < 0 ? null : list.findIndex(Boolean)); return true; }
        for (let j = cur + 1; j < list.length; j++) {
            if (list[j]) {
                setActiveIdx(j);
                return true;
            }
        }
        if (repeatRef.current && list.some(Boolean)) {
            const first = list.findIndex(Boolean);
            if (first === cur) { playerRef.current?.seekTo?.(list[first].t, true); playerRef.current?.playVideo?.(); }
            else setActiveIdx(first);
        } else setActiveIdx(null);
        return false;
    }, []);

    const previous = useCallback(() => {
        const current = activeIdxRef.current;
        if (current === null) return;
        for (let i = current - 1; i >= 0; i--) if (linksRef.current[i]) { setActiveIdx(i); return; }
        playerRef.current?.seekTo?.(linksRef.current[current].t, true);
    }, []);

    useEffect(() => {
        if (!links.some(Boolean)) return;
        try {
            const saved = JSON.parse(sessionStorage.getItem('topstertube:playback') || 'null');
            if (saved?.payload === payload && links[saved.index] && Number.isFinite(saved.time)) setResume(saved);
        } catch { /* Storage is optional. */ }
    }, [links, payload]);

    useEffect(() => {
        const sample = () => {
            const player = playerRef.current;
            if (!player?.getCurrentTime || activeIdxRef.current === null) return;
            const time = player.getCurrentTime() || 0;
            const duration = player.getDuration?.() || 0;
            setProgress({ time, duration });
            try { sessionStorage.setItem('topstertube:playback', JSON.stringify({ payload, index: activeIdxRef.current, time })); } catch { /* Storage is optional. */ }
        };
        const timer = setInterval(() => { if (!document.hidden) sample(); }, 1000);
        const visibility = () => { sample(); clearBufferTimer(); };
        document.addEventListener('visibilitychange', visibility);
        window.addEventListener('pagehide', sample);
        return () => { clearInterval(timer); document.removeEventListener('visibilitychange', visibility); window.removeEventListener('pagehide', sample); };
    }, [payload, clearBufferTimer]);

    useEffect(() => {
        if (!('mediaSession' in navigator)) return;
        const session = navigator.mediaSession;
        const link = links[activeIdx];
        if (link && typeof MediaMetadata !== 'undefined') session.metadata = new MediaMetadata({
            title: metadata[link.id]?.title || link.id, artist: metadata[link.id]?.author || 'TopsterTube',
            artwork: isSoundCloudId(link.id) ? metadata[link.id]?.artwork ? [{ src: metadata[link.id].artwork }] : [] : [{ src: `https://img.youtube.com/vi/${link.id}/hqdefault.jpg`, sizes: '480x360', type: 'image/jpeg' }],
        });
        else session.metadata = null;
        session.playbackState = activeIdx === null ? 'none' : playing ? 'playing' : 'paused';
        const actions = { play: () => playerRef.current?.playVideo?.(), pause: () => playerRef.current?.pauseVideo?.(), previoustrack: previous, nexttrack: advanceNext, seekto: (event) => playerRef.current?.seekTo?.(event.seekTime, true) };
        for (const [action, handler] of Object.entries(actions)) { try { session.setActionHandler(action, handler); } catch { /* Browser-dependent. */ } }
        return () => { for (const action of Object.keys(actions)) { try { session.setActionHandler(action, null); } catch {} } session.metadata = null; session.playbackState = 'none'; };
    }, [activeIdx, links, metadata, playing, previous, advanceNext]);

    const retryCurrent = useCallback(() => {
        const idx = activeIdxRef.current;
        const link = idx === null ? null : linksRef.current[idx];
        const player = playerRef.current;
        if (!link) return;
        if (!player?.loadVideoById) { setPlayerAttempt(value => value + 1); return; }
        failedTracks.current.delete(idx);
        clearBufferTimer();
        setPlaybackStatus(null);
        try {
            player.loadVideoById({ videoId: link.id, startSeconds: player.getCurrentTime?.() || link.t });
        } catch (error) {
            setPlaybackStatus({ message: t("이 곡을 다시 불러오지 못했습니다."), canSkip: true });
        }
    }, [clearBufferTimer, t]);

    const positionOverlay = useCallback(() => {
        const overlay = overlayRef.current;
        if (!overlay) return;
        const target = viewRef.current === 'player' ? stageRef.current : dockRef.current;
        if (activeIdxRef.current === null || !target || target.hidden) { overlay.style.display = 'none'; return; }
        const rect = target.getBoundingClientRect();
        overlay.style.display = 'block';
        overlay.style.left = `${rect.left}px`;
        overlay.style.top = `${rect.top}px`;
        overlay.style.width = `${rect.width}px`;
        overlay.style.height = `${rect.height}px`;
    }, []);

    const handlePlaybackError = useCallback((event) => {
        clearBufferTimer();
        const code = Number(event?.data);
        const unavailable = [100, 101, 150].includes(code);
        const failedIdx = activeIdxRef.current;
        const soundcloud = isSoundCloudId(linksRef.current[failedIdx]?.id);
        if (code === 153) {
            setPlaybackStatus({ message: t("YouTube에서 이 브라우저의 재생을 허용하지 않았습니다. 아래 YouTube 링크로 열어주세요."), canRetry: true });
            return;
        }
        failedTracks.current.add(failedIdx);
        setPlaybackStatus({
            message: soundcloud ? t('SoundCloud에서 재생할 수 없는 곡입니다. 다음 곡을 확인합니다.') : code === 100 ? t("삭제되었거나 비공개인 영상입니다. 다음 곡으로 넘어갑니다.") : unavailable ? t("이 영상은 외부 사이트 재생이 제한되어 있습니다. 다음 곡으로 넘어갑니다.") : t("YouTube 재생 오류가 발생해 다음 곡으로 넘어갑니다."),
        });
        window.setTimeout(() => {
            if (activeIdxRef.current !== failedIdx) return;
            const list = linksRef.current;
            const next = list.findIndex((link, index) => link && index > failedIdx && !failedTracks.current.has(index));
            if (next >= 0) setActiveIdx(next);
            else setPlaybackStatus({ message: t("다음에 재생할 수 있는 곡이 없습니다. 다른 곡을 선택하거나 YouTube에서 열어주세요."), canRetry: true });
        }, 350);
    }, [clearBufferTimer, t]);

    const handlePlayerStateChange = useCallback((event) => {
        const state = Number(event?.data);
        setPlaying(state === 1);
        if (state === 0) {
            clearBufferTimer();
            setPlaybackStatus(null);
            if (activeIdxRef.current !== null) advanceNext();
            return;
        }

        if (state === 1) {
            clearBufferTimer();
            setPlaybackStatus(null);
            return;
        }

        if (state !== 3) {
            clearBufferTimer();
            return;
        }

        clearBufferTimer();
        bufferingTimerRef.current = window.setTimeout(() => {
            if (document.hidden) return;
            const idx = activeIdxRef.current;
            const player = playerRef.current;
            const link = idx === null ? null : linksRef.current[idx];
            if (!link || !player) return;

            let currentState = null;
            try { currentState = player.getPlayerState(); } catch (error) { return; }
            if (currentState !== 3) return;

            const retryCount = bufferingRetryRef.current[idx] || 0;
            if (retryCount < 1) {
                bufferingRetryRef.current[idx] = retryCount + 1;
                setPlaybackStatus({ message: t("재생이 지연되어 한 번 다시 연결하고 있습니다.") });
                try {
                    player.loadVideoById({ videoId: link.id, startSeconds: player.getCurrentTime?.() || link.t });
                } catch (error) {
                    setPlaybackStatus({ message: t("재생을 다시 연결하지 못했습니다."), canRetry: true, canSkip: true });
                }
            } else {
                setPlaybackStatus({ message: t("재생이 오래 지연되고 있습니다."), canRetry: true, canSkip: true });
            }
        }, BUFFERING_RECOVERY_MS);
    }, [advanceNext, clearBufferTimer, t]);

    useEffect(() => {
        if (!searchParams) return;

        if (!hasSharedTopster) {
            setCovers([]);
            setMetadata({});
            setActiveIdx(null);
            return;
        }

        const { links: loadedLinks, w, h, theme, composition } = decodeTopsterSearchParams(searchParams);
        setActiveIdx(null); setResume(null); setMetadata({}); failedTracks.current.clear();
        setExpandedAlbums([]);
        setView('topster');
        cellRefs.current = new Array(loadedLinks.length).fill(null);
        setCovers(loadedLinks);
        setGridConfig({ w, h, theme, composition });
    }, [searchParams, hasSharedTopster]);

    useEffect(() => {
        if (!hasSharedTopster || links.length === 0) {
            setMetadata({});
            return;
        }

        // Expanded albums are visible in both the wide Topster sidebar and List.
        const candidates = hasAlbums ? [...covers.filter(Boolean), links[activeIdx], links[(activeIdx ?? -1) + 1],
            ...links.filter(link => expandedAlbums.includes(link.coverIndex))].filter(Boolean) : links.filter(Boolean);
        const videoIds = Array.from(new Set(candidates.map(link => link.id))).filter(id => !metadataRef.current[id]);
        if (videoIds.length === 0) {
            return;
        }

        const controller = new AbortController();
        let cancelled = false;

        mapLimit(videoIds, 6, async (videoId) => {
            const data = await fetchMusicMetadata(videoId, controller.signal);
            if (!cancelled) setMetadata(current => ({ ...current, [videoId]: data }));
            return [videoId, data];
        }).then((entries) => {
            if (!cancelled) setMetadata(current => ({ ...current, ...Object.fromEntries(entries) }));
        });

        return () => {
            cancelled = true;
            controller.abort();
        };
    }, [links, covers, hasAlbums, activeIdx, expandedAlbums, hasSharedTopster]);

    useEffect(() => {
        clearBufferTimer();
        if (activeIdx !== null) bufferingRetryRef.current[activeIdx] = 0;

        if (activeIdx === null) {
            setPlaying(false);
            if (dockRef.current) dockRef.current.hidden = true;
            positionOverlay();
            setPlaybackStatus(null);
            if (playerRef.current?.stopVideo) {
                try { playerRef.current.stopVideo(); } catch (error) { /* Player may already be detached. */ }
            }
            return undefined;
        }

        const link = links[activeIdx];
        if (!link) return undefined;
        const provider = isSoundCloudId(link.id) ? 'soundcloud' : 'youtube';
        if (playerProviderRef.current && playerProviderRef.current !== provider) {
            playerRef.current?.destroy?.();
            playerRef.current = null;
            playerSlotRef.current?.replaceChildren();
        }
        playerProviderRef.current = provider;
        const startSeconds = resumeTimeRef.current ?? link.t;
        resumeTimeRef.current = null;
        setProgress({ time: startSeconds, duration: 0 });

        let cancelled = false;
        positionOverlay();

        (provider === 'soundcloud' ? loadSoundCloudPlayerApi() : loadYouTubeApi()).then((YT) => {
            if (cancelled || !YT || !overlayRef.current) return;
            positionOverlay();

            if (!playerRef.current && playerSlotRef.current) {
                const host = document.createElement('div');
                host.style.width = '100%';
                host.style.height = '100%';
                playerSlotRef.current.textContent = '';
                playerSlotRef.current.appendChild(host);

                try {
                    playerRef.current = new YT.Player(host, {
                        width: '100%',
                        height: '100%',
                        videoId: link.id,
                        playerVars: {
                            start: startSeconds,
                            autoplay: 1,
                            playsinline: 1,
                            origin: window.location.origin,
                        },
                        events: {
                            onReady: (e) => {
                                const latest = linksRef.current[activeIdxRef.current];
                                if (!latest || isSoundCloudId(latest.id) !== (provider === 'soundcloud')) { e.target.stopVideo(); return; }
                                if (latest.id !== link.id) { e.target.loadVideoById({ videoId: latest.id, startSeconds: latest.t }); return; }
                                try { e.target.playVideo(); } catch (error) {
                                    setPlaybackStatus({ message: t("재생을 시작하려면 한 번 더 눌러주세요."), canRetry: true });
                                }
                            },
                            onStateChange: handlePlayerStateChange,
                            onError: handlePlaybackError,
                            onMetadata: (sound) => {
                                const id = `sc!${sound.id}`;
                                if (activeIdxRef.current !== null && linksRef.current[activeIdxRef.current]?.id === id) setMetadata(current => ({ ...current, [id]: cachedSoundCloudMetadata(id) || current[id] }));
                            },
                            onAutoplayBlocked: () => {
                                setPlaybackStatus({ message: t("브라우저가 자동 재생을 차단했습니다."), canRetry: true });
                            },
                        },
                    });
                } catch (error) {
                    setPlaybackStatus({ message: t("플레이어를 만들지 못했습니다."), canRetry: true });
                }
            } else {
                try {
                    playerRef.current.loadVideoById({ videoId: link.id, startSeconds });
                } catch (error) {
                    setPlaybackStatus({ message: t("다음 곡을 불러오지 못했습니다."), canRetry: true, canSkip: true });
                }
            }
        }).catch(() => {
            if (!cancelled) setPlaybackStatus({ message: t("플레이어를 불러오지 못했습니다."), canRetry: true });
        });

        return () => { cancelled = true; };
    }, [activeIdx, links, positionOverlay, handlePlayerStateChange, handlePlaybackError, clearBufferTimer, playerAttempt, t]);

    useEffect(() => {
        const gridEl = gridRef.current;
        if (!gridEl) return undefined;

        const sync = () => {
            if (window.innerWidth > 850) setGridHeight(`${gridEl.getBoundingClientRect().height}px`);
            else setGridHeight('auto');
            positionOverlay();
        };

        const observer = new ResizeObserver(sync);
        observer.observe(gridEl);
        if (stageRef.current) observer.observe(stageRef.current);
        if (dockRef.current) { observer.observe(dockRef.current); observer.observe(dockRef.current.parentElement); }
        window.addEventListener('scroll', positionOverlay, { passive: true });
        window.addEventListener('resize', sync);
        window.addEventListener('orientationchange', sync);
        window.visualViewport?.addEventListener('resize', positionOverlay);
        window.visualViewport?.addEventListener('scroll', positionOverlay);
        sync();

        return () => {
            observer.disconnect();
            window.removeEventListener('scroll', positionOverlay);
            window.removeEventListener('resize', sync);
            window.removeEventListener('orientationchange', sync);
            window.visualViewport?.removeEventListener('resize', positionOverlay);
            window.visualViewport?.removeEventListener('scroll', positionOverlay);
        };
    }, [positionOverlay, links]);

    useEffect(() => {
        const frame = requestAnimationFrame(positionOverlay);
        return () => cancelAnimationFrame(frame);
    }, [view, positionOverlay]);

    useEffect(() => () => {
        clearBufferTimer();
        if (playerRef.current?.destroy) {
            try { playerRef.current.destroy(); } catch (error) { /* noop */ }
        }
        playerRef.current = null;
    }, [clearBufferTimer]);

    if (searchParams === null) return <BootState />;
    if (!hasSharedTopster || searchParams.has('edit')) return <Editor initialData={editorData} startFresh={searchParams.has('new')} />;

    return (
        <>
            <header className="player-header"><Brand href={localPath("/")} /><span className="collection-count">{hasAlbums ? t('{{0}}개 앨범', covers.filter(Boolean).length) : t('{{0}}곡', covers.filter(Boolean).length)}{hasAlbums && <small className="album-track-count">({t('총 {{0}}곡', links.length)})</small>}</span><div className="button-row"><a href={localPath(`/?edit=1&d=${encodeURIComponent(payload)}`)} onClick={event => { if (payload.length > 5000) { event.preventDefault(); previewCollection(payload, localPath, router, true); } }} className="icon-button" aria-label={t("편집")} title={t("편집")}><Icon name="edit" /></a><button className="icon-button" aria-label={t("공유")} title={t("공유")} onClick={() => setShowShare(!showShare)} aria-expanded={showShare}><Icon name="share" /></button><LanguageSwitch /></div></header>
            {showShare && <Sheet title={t("탑스터 공유")} onClose={() => setShowShare(false)}><SharePanel payload={payload} /></Sheet>}
            <section className="collection-heading"><h1 className="sr-only">TopsterTube</h1><NewTopsterLink /><div className="view-switch" role="group" aria-label={t("컬렉션 보기")}>{[['topster', 'Topster'], ['player', 'Player'], ['list', 'List']].map(([value, label]) => <button key={value} aria-pressed={view === value} onClick={() => setView(value)}><Icon name={value === "topster" ? "grid" : value === "player" ? "headphones" : "list"} /><span>{label}</span></button>)}</div></section>
            {shortAddressError && <p className="short-address-error" role="status">{t('단축 주소를 준비하지 못했습니다. 현재 탑스터는 유지됩니다.')} <button onClick={() => setShortAddressAttempt(value => value + 1)}>{t('다시 시도')}</button></p>}
            <div className="collection-shell"><main className={`main-container view-${view}`}>
                <div
                    ref={gridRef}
                    className={`grid-container ${mosaic ? 'mosaic-layout' : gridConfig.theme === 'classic' ? 'classic-layout' : ''}`}
                    data-theme={gridConfig.theme}
                    data-size={`${gridConfig.w}x${gridConfig.h}`}
                    style={
                        gridConfig.theme !== 'classic'
                            ? { gridTemplateColumns: `repeat(${mosaic?.side || gridConfig.w}, 1fr)`, position: 'relative', ...(mosaic ? { gridTemplateRows: `repeat(${mosaic.side}, 1fr)`, aspectRatio: '1' } : {}) }
                            : { position: 'relative' }
                    }
                >
                    {covers.map((link, i) => (
                        <GridItem
                            key={i}
                            link={link}
                            metadata={link ? coverMetadata(link, metadata, t('앨범 {{0}}', i + 1)) : null}
                            index={i}
                            theme={gridConfig.theme}
                            placement={mosaic?.tiles[i]}
                            isActive={hasAlbums ? links[activeIdx]?.coverIndex === i : activeIdx === i}
                            onToggle={() => togglePlay(hasAlbums ? links.findIndex(track => track.coverIndex === i) : i)}
                            cellRef={(el) => { cellRefs.current[i] = el; }}
                        />
                    ))}

                </div>
                <div ref={stageRef} className="player-stage" hidden={view !== 'player' || activeIdx === null} />
                <div ref={overlayRef} className="player-overlay" style={{ position: 'fixed', display: 'none', zIndex: 25, background: '#000', overflow: 'hidden' }}><div ref={playerSlotRef} className="player-host" /></div>
                {view === 'player' && activeIdx === null && <div className="player-empty"><p>{t("이 탑스터를 순서대로 들어보세요.")}</p><button className="primary" disabled={!links.some(Boolean)} onClick={() => setActiveIdx(links.findIndex(Boolean))}>{t("첫 곡 듣기")}</button></div>}
                <div className="list-container" tabIndex={0} aria-label={t(hasAlbums ? '앨범 목록' : '트랙 리스트')} style={{ maxHeight: gridHeight }}>
                    <div className="section-heading"><h2>{t(hasAlbums ? "앨범 목록" : "트랙 리스트")}</h2><span className="badge">{links.filter(Boolean).length} TRACKS</span></div>
                    <ol id="track-list">
                        {hasAlbums ? albumGroups.map(group => group.cover.album ? <AlbumListItem
                            key={group.index}
                            group={group}
                            metadata={metadata}
                            activeIdx={activeIdx}
                            open={expandedAlbums.includes(group.index)}
                            onExpand={open => setExpandedAlbums(current => current.includes(group.index) === open ? current : open ? [...current, group.index] : current.filter(index => index !== group.index))}
                            onToggle={togglePlay}
                        /> : <ListItem key={group.index} link={group.cover} metadata={metadata[group.cover.id]} onToggle={() => togglePlay(group.tracks[0].index)} isActive={activeIdx === group.tracks[0].index} />) : links.map((link, i) => (
                            <ListItem
                                key={i}
                                link={link}
                                metadata={link ? metadata[link.id] : null}
                                onToggle={() => togglePlay(i)}
                                isActive={activeIdx === i}
                            />
                        ))}
                    </ol>
                </div>
            </main></div>
            <div className="topster-action-stack" aria-label={t("Topstertube 안내")}>
                {playbackStatus && (
                    <div className="playback-status" role="status" aria-live="polite">
                        <span>{playbackStatus.message}</span>
                        {activeIdx !== null && <a className="status-youtube-link" href={musicUrl(links[activeIdx].id, metadata[links[activeIdx].id])} target="_blank" rel="noopener noreferrer">{isSoundCloudId(links[activeIdx].id) ? 'SoundCloud' : 'YouTube'} ↗</a>}
                        {(playbackStatus.canRetry || playbackStatus.canSkip) && (
                            <span className="playback-status-actions">
                                {playbackStatus.canRetry && <button type="button" onClick={retryCurrent}>{t("다시 시도")}</button>}
                                {playbackStatus.canSkip && <button type="button" onClick={advanceNext}>{t("다음 곡")}</button>}
                            </span>
                        )}
                    </div>
                )}
            </div>
            <section className={`transport compact-transport ${view === 'player' ? 'is-player' : ''} ${isSoundCloudId(links[activeIdx]?.id) ? 'is-soundcloud' : ''}`} aria-label={t("재생 컨트롤")}><div ref={dockRef} className="transport-video" hidden={activeIdx === null || view === 'player'} />
                <div className="now-playing"><strong>{activeIdx !== null ? metadata[links[activeIdx]?.id]?.title || links[activeIdx]?.id : t("표지를 누르고 취향을 들어보세요")}</strong>{activeIdx !== null && metadata[links[activeIdx]?.id]?.author && <span className="now-playing-artist">{metadata[links[activeIdx].id].author}</span>}</div>
                <div className="transport-buttons"><button onClick={previous} disabled={activeIdx === null} aria-label={t("이전 곡")}><Icon name="previous" /></button><button className="primary" aria-label={playing ? t("일시정지") : t("재생")} disabled={!links.some(Boolean)} onClick={playOrResume}><Icon name={playing ? "pause" : "play"} size={22} /></button><button onClick={advanceNext} disabled={!links.some(Boolean)} aria-label={t("다음 곡")}><Icon name="next" /></button><button aria-pressed={repeat} onClick={() => setRepeat(!repeat)} aria-label={t("전체 반복")}><Icon name="repeat" /></button></div>
                <label className="seek-control"><span className="sr-only">{t("재생 위치")}</span><input aria-label={t("재생 위치")} type="range" min="0" max={progress.duration || 1} value={Math.min(progress.time, progress.duration || 1)} disabled={!progress.duration || activeIdx === null} onChange={e => { const time = Number(e.target.value); playerRef.current?.seekTo?.(time, true); setProgress(v => ({ ...v, time })); }} /><span>{Math.floor(progress.time / 60)}:{String(Math.floor(progress.time % 60)).padStart(2, '0')}</span></label>
                {activeIdx !== null && <a className="youtube-link" href={musicUrl(links[activeIdx].id, metadata[links[activeIdx].id], progress.time)} target="_blank" rel="noopener noreferrer">{isSoundCloudId(links[activeIdx].id) ? 'SoundCloud' : 'YouTube'} ↗</a>}
                {activeIdx !== null && <button className="stop-playback" aria-label={t("재생 종료")} title={t("재생 종료")} onClick={() => { activeIdxRef.current = null; setActiveIdx(null); playerRef.current?.stopVideo?.(); clearBufferTimer(); setPlaying(false); setPlaybackStatus(null); }}><Icon name="close" /></button>}
            </section>
        </>
    );
}

function GridItem({ link, metadata, index, theme, placement, onToggle, cellRef, isActive }) {
    const { t } = useI18n();
    const getClassName = () => {
        let base = 'grid-item';
        if (theme === 'classic') {
            if (index < 10) base += ' large';
            else if (index < 22) base += ' medium';
            else base += ' small';
        }
        return base;
    };

    if (!link) {
        return <div ref={cellRef} className={getClassName()} style={{ backgroundColor: '#1e1e1e', cursor: 'default' }} />;
    }

    const title = metadata?.title || link.id;

    return (
        <div ref={cellRef} className={getClassName()} style={placement ? { gridColumn: `${placement.x + 1} / span ${placement.size}`, gridRow: `${placement.y + 1} / span ${placement.size}` } : undefined} onClick={onToggle} role="button" tabIndex={0} aria-pressed={isActive} aria-label={t("{{0}} 재생", title)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onToggle(); } }}>
            <Cover id={link.id} src={metadata?.artwork} alt={title} priority={index === 0} />
        </div>
    );
}

function AlbumListItem({ group, metadata, activeIdx, open, onExpand, onToggle }) {
    const { t } = useI18n();
    const info = coverMetadata(group.cover, metadata, t('앨범 {{0}}', group.index + 1));
    return <li className="album-list-item">
        <details open={open} onToggle={event => onExpand(event.currentTarget.open)}>
            <summary className="album-summary" aria-expanded={open} aria-controls={`album-tracks-${group.index}`}>
                <Cover id={group.cover.id} src={info.artwork} alt="" />
                <span className="album-summary-info"><strong className="album-list-heading">{info.title}</strong>{info.author && <span className="album-summary-artist">{info.author}</span>}</span>
                <span className="album-summary-count">{t('{{0}}곡', group.tracks.length)}</span><span className="album-chevron" aria-hidden="true" />
            </summary>
            <ol id={`album-tracks-${group.index}`} className="album-tracks" aria-label={t('{{0}} 수록곡', info.title)}>
                {open && group.tracks.map(({ link, index }) => <ListItem key={index} link={link} metadata={metadata[link.id]} onToggle={() => onToggle(index)} isActive={activeIdx === index} />)}
            </ol>
        </details>
    </li>;
}

function ListItem({ link, metadata, onToggle, isActive }) {
    const { t } = useI18n();
    if (!link) return <li><span className="empty-li">-</span></li>;

    const title = metadata?.title && metadata.title !== link.id ? metadata.title : t(metadata ? '제목 정보 없음' : '제목 불러오는 중…');
    const text = metadata?.author ? `${metadata.author} - ${title}` : title;

    return (
        <li style={isActive ? { backgroundColor: '#111' } : {}}>
            <a
                href="#"
                onClick={(e) => {
                    e.preventDefault();
                    onToggle();
                }}
            >
                {isActive ? `▶ ${text}` : text}
            </a>
        </li>
    );
}

function BootState() {
    return <main className="boot-state" aria-hidden="true" />;
}

export default function Home({ initialPayload, sharePayload, shareCode }) {
    const { t } = useI18n();
    return (
        <>
            <Head>
                <title>{t("TopsterTube — 플레이리스트를 탑스터로.")}</title>
                <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
                <meta name="description" content={t("유튜브 음악으로 만드는 나만의 재생 가능한 탑스터")} />

            </Head>
            <PageMetadata payload={initialPayload || sharePayload} shareCode={shareCode} />
            <PlayerContent initialPayload={initialPayload} shareCode={shareCode} />
        </>
    );
}

export async function getServerSideProps({ query, res }) {
    // Social crawlers need collection metadata before client JavaScript runs.
    let sharePayload = null;
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) params.set(key, Array.isArray(value) ? value[0] : value);
    if (hasTopsterParams(params)) {
        const data = decodeTopsterSearchParams(params);
        if (data.links.some(Boolean)) sharePayload = encodeTopsterData(data);
    }
    res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=300');
    return { props: { sharePayload } };
}
