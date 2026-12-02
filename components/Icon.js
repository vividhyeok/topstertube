const paths = {
    share: ['M12 16V3m-4 4 4-4 4 4', 'M5 13v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7'],
    edit: ['m15 4 5 5-11 11-6 1 1-6L15 4Z', 'm12 7 5 5'],
    undo: ['M8 4 3 9l5 5', 'M3 9h10a7 7 0 0 1 0 14'],
    reset: ['M3 10a9 9 0 1 1 2 8', 'M3 3v7h7'],
    close: ['m6 6 12 12M18 6 6 18'],
    play: ['m9 5 11 7-11 7V5Z'],
    pause: ['M8 5v14M16 5v14'],
    next: ['m5 5 11 7-11 7V5ZM20 5v14'],
    previous: ['m19 5-11 7 11 7V5ZM4 5v14'],
    repeat: ['m17 2 4 4-4 4M3 10V8a2 2 0 0 1 2-2h16', 'm7 22-4-4 4-4m14 0v2a2 2 0 0 1-2 2H3'],
    grid: ['M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z'],
    mosaic: ['M3 3h12v12H3ZM17 3h4v5h-4ZM17 10h4v5h-4ZM3 17h5v4H3ZM10 17h5v4h-5ZM17 17h4v4h-4Z'],
    list: ['M8 5h13M8 12h13M8 19h13M3 5h.01M3 12h.01M3 19h.01'],
    headphones: ['M3 14v-3a9 9 0 0 1 18 0v3M3 12h4v9H3ZM17 12h4v9h-4Z'],
    plus: ['M12 5v14M5 12h14'],
    move: ['M12 3v18M3 12h18m-12-6 3-3 3 3m-6 12 3 3 3-3M6 9l-3 3 3 3m12-6 3 3-3 3'],
    download: ['M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5'],
    link: ['m10 13 4-4', 'M8 16l-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0', 'm16 8 2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0'],
    image: ['M3 3h18v18H3Z', 'm3 17 5-5 4 4 3-3 6 6', 'M8 7h.01'],
    code: ['m8 5-6 7 6 7m8-14 6 7-6 7'],
    check: ['m5 12 4 4L19 6'],
    trash: ['M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7'],
    up: ['M12 20V4m-6 6 6-6 6 6'],
    down: ['M12 4v16m-6-6 6 6 6-6'],
};
export default function Icon({ name, size = 20 }) {
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{(paths[name] || paths.plus).map((path, i) => <path key={i} d={path} />)}</svg>;
}
