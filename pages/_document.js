import { Html, Head, Main, NextScript } from 'next/document';

export default function Document({ __NEXT_DATA__ }) {
    return (
        <Html lang={__NEXT_DATA__?.locale === "en" ? "en" : "ko"}>
            <Head>
                <meta name="theme-color" content="#171717" />
            </Head>
            <body>
                <Main />
                <NextScript />
            </body>
        </Html>
    );
}
