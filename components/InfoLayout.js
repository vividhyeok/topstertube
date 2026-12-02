import Head from 'next/head';
import Brand from './Brand';
import Icon from './Icon';
import { LanguageSwitch, useI18n } from '../lib/i18n';

export default function InfoLayout({ page, title, description, children, noIndex = false }) {
    const { t, localPath } = useI18n();
    return <div className="info-shell">
        <Head>
            <title>{`${title} — TopsterTube`}</title>
            <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
            <meta name="description" content={description} />
            <meta key="og:title" property="og:title" content={`${title} — TopsterTube`} />
            <meta key="og:description" property="og:description" content={description} />
            {noIndex && <meta name="robots" content="noindex" />}
        </Head>
        <a className="info-skip" href="#info-content">{t('본문으로 이동')}</a>
        <header className="site-header"><Brand href={localPath('/')} /><LanguageSwitch /></header>
        <nav className="info-nav" aria-label={t('안내 페이지')}>
            <a href={localPath('/help')} aria-current={page === 'help' ? 'page' : undefined}>{t('사용법')}</a>
            <a href={localPath('/privacy')} aria-current={page === 'privacy' ? 'page' : undefined}>{t('개인정보')}</a>
            <a className="info-home" href={localPath('/?new=1')}><Icon name="plus" size={16} />{t('새 탑스터 만들기')}</a>
        </nav>
        <main id="info-content" className="info-content" tabIndex={-1}>
            <div className="info-intro"><p className="info-eyebrow">{page === 'help' ? 'GUIDE / 01' : page === 'privacy' ? 'PRIVACY / 02' : 'TOPSTERTUBE'}</p><h1>{title}</h1><p>{description}</p></div>
            {children}
        </main>
        <footer className="studio-footer info-footer"><a href={localPath('/')}>{t('내 탑스터 만들기')}<Icon name="play" size={16} /></a><a href={localPath(page === 'privacy' ? '/help' : '/privacy')}>{t(page === 'privacy' ? '사용법' : '개인정보')}</a><a href="https://github.com/vividhyeok/topstertube/issues" target="_blank" rel="noopener noreferrer">{t('문의·문제 제보')} ↗</a></footer>
    </div>;
}
