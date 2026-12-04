import Cover from './Cover';
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../lib/i18n';
import Icon from './Icon';

export default function SortableTracks({ tracks, metadata, metadataFor, disabled, onMove, onEdit }) {
    const { t } = useI18n();
    const list = useRef(null);
    const gesture = useRef(null);
    const [drag, setDrag] = useState(null);
    const active = Boolean(drag);
    function locate(clientY) {
        const rows = [...list.current.querySelectorAll('[data-track-index]')];
        let closest = 0, distance = Infinity;
        rows.forEach((row, index) => {
            const rect = row.getBoundingClientRect();
            const next = Math.abs(clientY - rect.top - rect.height / 2);
            if (next < distance) { closest = index; distance = next; }
        });
        return closest;
    }
    useEffect(() => {
        if (!active) return;
        let frame;
        function scroll() {
            const current = gesture.current;
            if (!current?.moved) return;
            const speed = current.y < 80 ? -12 : current.y > innerHeight - 80 ? 12 : 0;
            if (speed) {
                window.scrollBy(0, speed);
                const target = locate(current.y);
                if (target !== current.to) { current.to = target; setDrag({ ...current }); }
            }
            frame = requestAnimationFrame(scroll);
        }
        frame = requestAnimationFrame(scroll);
        return () => cancelAnimationFrame(frame);
    }, [active]);
    function start(event, index) {
        if (disabled) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        gesture.current = { from: index, to: index, x: event.clientX, y: event.clientY, startY: event.clientY, moved: false };
    }
    function update(event) {
        const current = gesture.current;
        if (!current) return;
        current.x = event.clientX; current.y = event.clientY;
        current.moved ||= Math.abs(event.clientY - current.startY) > 5;
        if (!current.moved) return;
        current.to = locate(event.clientY);
        setDrag({ ...current });
    }
    function finish() {
        const current = gesture.current;
        gesture.current = null; setDrag(null);
        if (current?.moved && current.from !== current.to) {
            onMove(current.from, current.to);
            requestAnimationFrame(() => list.current?.querySelector(`[data-track-index="${current.to}"] .reorder-handle`)?.focus({ preventScroll: true }));
        }
    }
    const moving = drag ? tracks[drag.from] : null;
    return <div className="sequence-editor">
        <p className="sequence-hint">{t('손잡이를 끌어 재생 순서를 정하세요.')}</p>
        <span className="sr-only" id="reorder-help">{t('위·아래 방향키로도 곡을 이동할 수 있습니다.')}</span>
        <ol ref={list} className="edit-tracks sequence-tracks" aria-label={t('재생 순서 편집')}>
            {tracks.map((track, index) => track && <li key={`${index}-${track.id}`} data-track-index={index} className={`${drag?.from === index ? 'is-dragging' : ''} ${drag?.to === index && drag?.from !== index ? 'drop-target' : ''}`}>
                <button className="reorder-handle icon-button" aria-label={t(track.album ? '{{0}}번 앨범 순서 변경' : '{{0}}번 곡 순서 변경', index + 1)} aria-describedby="reorder-help" disabled={disabled} onPointerDown={event => start(event, index)} onPointerMove={update} onPointerUp={finish} onPointerCancel={() => { gesture.current = null; setDrag(null); }} onKeyDown={event => {
                    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
                    event.preventDefault();
                    const target = index + (event.key === 'ArrowUp' ? -1 : 1);
                    if (target >= 0 && target < tracks.length) { onMove(index, target); requestAnimationFrame(() => list.current?.querySelector(`[data-track-index="${target}"] .reorder-handle`)?.focus({ preventScroll: true })); }
                }}><Icon name="grip" /></button>
                <span className="sequence-number">{String(index + 1).padStart(2, '0')}</span>
                <button className="sequence-track" onClick={() => onEdit(index)} disabled={disabled} aria-label={t(track.album ? '{{0}}번 앨범 편집' : '{{0}}번 곡 편집', index + 1)}>
                    <Cover id={track.id} src={metadata[track.id]?.artwork} alt="" />
                    <span><strong>{(metadataFor?.(track, index) || metadata[track.id])?.title || track.id}</strong>{metadata[track.id]?.author && <small>{metadata[track.id].author}</small>}{track.album && <small>{t('{{0}}곡', track.album.tracks.length)}</small>}</span>
                </button>
                <button className="icon-button sequence-edit" onClick={() => onEdit(index)} aria-label={t(track.album ? '{{0}}번 앨범 설정' : '{{0}}번 곡 설정', index + 1)} title={t('편집')}><Icon name="edit" size={17} /></button>
            </li>)}
        </ol>
        {moving && <div className="sequence-ghost" style={{ top: drag.y }} aria-hidden="true"><Icon name="grip" /><Cover id={moving.id} src={metadata[moving.id]?.artwork} alt="" /><strong>{(metadataFor?.(moving, drag.from) || metadata[moving.id])?.title || moving.id}</strong></div>}
    </div>;
}
