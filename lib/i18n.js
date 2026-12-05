import { useCallback } from 'react';
import { useRouter } from 'next/router';
import english from './en.json';
import Icon from '../components/Icon';

export function translate(locale, key, ...values) {
    const message = locale === 'en' ? english[key] ?? key : key;
    const formatted = String(message).replace(/\{\{(\d+)\}\}/g, (_, index) => String(values[index] ?? ''));
    return locale === 'en' ? formatted.replace(/\b1 tracks\b/g, '1 track').replace(/\b1 albums\b/g, '1 album') : formatted;
}

export function useI18n() {
    const router = useRouter();
    const locale = router.locale === 'en' ? 'en' : 'ko';
    const t = useCallback((key, ...values) => translate(locale, key, ...values), [locale]);
    const localPath = useCallback(path => `/${locale}${path === '/' ? '' : path}`, [locale]);
    return { t, locale, localPath };
}

export function LanguageSwitch() {
    const router = useRouter();
    const other = router.locale === 'en' ? 'ko' : 'en';
    const label = other === 'en' ? 'Switch to English' : '한국어로 전환';
    return <a className="language-switch icon-button" href={`/${other}${router.asPath === '/' ? '' : router.asPath}`} lang={other} hrefLang={other} aria-label={label} title={label}><Icon name="globe" /><span className="language-code" aria-hidden="true">{other === 'en' ? 'EN' : '한'}</span></a>;
}
