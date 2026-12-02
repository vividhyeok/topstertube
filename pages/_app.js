import PageMetadata from '../components/PageMetadata';
import PwaRegistration from '../components/PwaRegistration';
import { useEffect } from 'react';
import { useRouter } from 'next/router';
import '../public/style.css';
import '../public/enhancements.css';
import '../public/studio.css';
import '../public/rebrand.css';

export default function App({ Component, pageProps }) {
    const { locale } = useRouter();
    useEffect(() => { document.documentElement.lang = locale === 'en' ? 'en' : 'ko'; }, [locale]);
    return <><PageMetadata /><PwaRegistration /><Component {...pageProps} /></>;
}
