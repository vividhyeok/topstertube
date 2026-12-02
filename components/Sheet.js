import Icon from './Icon';
import { useI18n } from '../lib/i18n';
import { useEffect, useRef } from 'react';

// Native dialogs provide focus containment, Escape, and an inert background.
export default function Sheet({ title, onClose, children }) {
    const { t } = useI18n();
    const dialog = useRef(null);
    const close = useRef(onClose);
    close.current = onClose;
    useEffect(() => {
        const element = dialog.current;
        const previous = document.activeElement;
        element.showModal();
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            element.close();
            document.body.style.overflow = overflow;
            previous?.focus?.();
        };
    }, []);
    return <dialog ref={dialog} className="sheet" aria-label={title} onCancel={event => { event.preventDefault(); close.current(); }} onClick={event => { if (event.target === dialog.current) { const rect = dialog.current.getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close.current(); } }}>
        <header className="sheet-heading"><h2>{title}</h2><button className="icon-button" type="button" aria-label={t("닫기")} title={t("닫기")} onClick={onClose}><Icon name="close" /></button></header>
        {children}
    </dialog>;
}
