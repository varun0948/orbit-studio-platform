import {useEffect, useId, useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, Pause, Play} from 'lucide-react';

export default function PhotoCarousel({photos, label, className = '', priority = false, sizes = '100vw', interval = 3000, controls = true, autoPlay = controls}) {
    const [{index, previous}, setSlide] = useState({index: 0, previous: null});
    const [paused, setPaused] = useState(false);
    const [interacting, setInteracting] = useState(false);
    const [reduced, setReduced] = useState(true);
    const [visible, setVisible] = useState(!document.hidden);
    const [inView, setInView] = useState(() => !('IntersectionObserver' in window));
    const root = useRef(null);
    const id = useId();
    const activeIndex = controls || autoPlay ? index : 0;

    useEffect(() => {
        const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
        const sync = () => setReduced(preference.matches);
        const visibility = () => setVisible(!document.hidden);
        sync();
        preference.addEventListener('change', sync);
        document.addEventListener('visibilitychange', visibility);
        return () => {
            preference.removeEventListener('change', sync);
            document.removeEventListener('visibilitychange', visibility);
        };
    }, []);

    useEffect(() => {
        if (!autoPlay || !('IntersectionObserver' in window)) return;
        const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {threshold: 0.15});
        observer.observe(root.current);
        return () => observer.disconnect();
    }, [autoPlay]);

    useEffect(() => {
        if (!autoPlay || paused || (controls && interacting) || reduced || !visible || !inView || photos.length < 2) return;
        const timer = setInterval(() => setSlide(current => ({index: (current.index + 1) % photos.length, previous: current.index})), interval);
        return () => clearInterval(timer);
    }, [autoPlay, controls, paused, interacting, reduced, visible, inView, photos.length, interval]);

    function select(next) {
        setPaused(true);
        setSlide(current => {
            const nextIndex = (next + photos.length) % photos.length;
            return nextIndex === current.index ? current : {index: nextIndex, previous: current.index};
        });
    }

    return <div className={`ref-photo-carousel${previous !== null ? ' has-slide-transition' : ''} ${className}`} ref={root} role="region" aria-roledescription={controls || autoPlay ? 'carousel' : undefined} aria-label={label}
        onPointerEnter={controls ? () => setInteracting(true) : undefined} onPointerLeave={controls ? () => setInteracting(false) : undefined}
        onFocusCapture={controls ? () => setInteracting(true) : undefined} onBlur={controls ? event => {if (!event.currentTarget.contains(event.relatedTarget)) setInteracting(false);} : undefined}
        onKeyDown={event => {
            if (!controls || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
            event.preventDefault();
            select(index + (event.key === 'ArrowRight' ? 1 : -1));
        }}>
        <div className="ref-slides" id={id} aria-live="off">
            {(controls || autoPlay ? photos : photos.slice(0, 1)).map((photo, position) => <img key={photo.src} className={`ref-slide${activeIndex === position ? ' is-active' : previous === position ? ' is-leaving' : ''}`}
                src={photo.src} srcSet={photo.srcSet} sizes={sizes} width={photo.width} height={photo.height}
                style={photo.objectPosition ? {objectPosition: photo.objectPosition} : undefined}
                alt={photo.alt} aria-hidden={activeIndex !== position} loading={priority && position === 0 ? 'eager' : 'lazy'}
                fetchPriority={priority && position === 0 ? 'high' : 'auto'} decoding="async"/>)}
        </div>
        {controls && <div className="ref-carousel-controls">
            <div className="ref-carousel-dots" aria-label="Choose a photograph">{photos.map((photo, position) => <button key={photo.src} type="button" aria-label={`${label}: photograph ${position + 1} of ${photos.length}`} aria-pressed={index === position} aria-controls={id} onClick={() => select(position)}><span/></button>)}</div>
            <div className="ref-carousel-buttons">
                <button type="button" aria-label={`${label}: previous photograph`} aria-controls={id} onClick={() => select(index - 1)}><ChevronLeft size={17} aria-hidden="true"/></button>
                <button type="button" aria-label={`${label}: next photograph`} aria-controls={id} onClick={() => select(index + 1)}><ChevronRight size={17} aria-hidden="true"/></button>
                {!reduced && <button type="button" aria-label={`${paused ? 'Play' : 'Pause'} ${label.toLowerCase()}`} aria-controls={id} onClick={() => setPaused(value => !value)}>{paused ? <Play size={14} aria-hidden="true"/> : <Pause size={14} aria-hidden="true"/>}</button>}
            </div>
        </div>}
    </div>;
}
