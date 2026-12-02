export default function Brand({ href = '/' }) {
    return <a className="wordmark" href={href} aria-label="TopsterTube"><img className="brand-lockup" src="/brand/wordmark-v3.png" width="200" height="33" alt="" /></a>;
}
