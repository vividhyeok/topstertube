import { useState } from 'react';
import Icon from './Icon';
import { isSoundCloudId, safeSoundCloudArtwork } from '../lib/soundcloud';

const sources = ['maxresdefault.jpg', 'sddefault.jpg', 'hqdefault.jpg', 'mqdefault.jpg'];
export default function Cover({ id, src, alt, priority = false }) {
    const [attempt, setAttempt] = useState({ id, tier: 0, zoom: 1, failed: false });
    const current = attempt.id === id ? attempt : { id, tier: 0, zoom: 1, failed: false };
    if (isSoundCloudId(id)) return <span className="cover-art">{safeSoundCloudArtwork(src) && !current.failed ? <img src={src} alt={alt} loading={priority ? 'eager' : 'lazy'} decoding="async" onError={() => setAttempt({ ...current, failed: true })} /> : <span className="cover-unavailable" role="img" aria-label={alt}><Icon name="image" /></span>}</span>;
    function fallback() {
        setAttempt({ id, tier: Math.min(sources.length - 1, current.tier + 1), zoom: 1, failed: current.tier === sources.length - 1 });
    }
    return <span className="cover-art" role={current.failed ? 'img' : undefined} aria-label={current.failed ? alt : undefined}>
        {current.failed ? <span className="cover-unavailable"><Icon name="image" /></span> : <img
            src={`https://i.ytimg.com/vi/${id}/${sources[current.tier]}`}
            alt={alt} loading={priority ? 'eager' : 'lazy'} decoding="async"
            style={{ transform: `scale(${current.zoom})` }}
            onError={fallback}
            onLoad={event => {
                const image = event.currentTarget;
                // YouTube can return a 120px placeholder with HTTP 200.
                if (image.naturalWidth < 320 && current.tier < sources.length - 1) { fallback(); return; }
                const ratio = image.naturalWidth / image.naturalHeight;
                const zoom = current.tier > 0 && ratio > 1.25 && ratio < 1.45 ? 4 / 3 : 1;
                if (zoom !== current.zoom) setAttempt({ ...current, zoom });
            }}
        />}
    </span>;
}
