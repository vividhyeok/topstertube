import { useEffect, useState } from 'react';
import { useI18n } from '../lib/i18n';

export default function TrackSettings({ children }) {
    const { t } = useI18n();
    const [open, setOpen] = useState(() => typeof window !== 'undefined' && !window.matchMedia('(max-width:850px), (pointer:coarse) and (hover:none)').matches);
    useEffect(() => {
        const media = window.matchMedia('(max-width:850px), (pointer:coarse) and (hover:none)');
        const sync = () => setOpen(!media.matches);
        media.addEventListener('change', sync);
        return () => media.removeEventListener('change', sync);
    }, []);
    return <details className="track-details" open={open} onToggle={event => setOpen(event.currentTarget.open)}><summary>{t('세부 설정')}</summary>{children}</details>;
}
