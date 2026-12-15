import {useRef, useState} from 'react';
import {ChevronLeft, ChevronRight, Maximize2, X} from 'lucide-react';
import {focusPhoto, heroPhoto, loungePhoto, receptionPhoto, workspacePhotos} from '../assets/workspaces/photos.js';
import {conferencePhoto, executivePhoto, workshopPhoto} from '../assets/workspaces/homepagePhotos.js';

const samplePhotos = {
    shared_desk: [heroPhoto, focusPhoto, loungePhoto],
    private_cabin: [{...executivePhoto, src: '/catalog/private-cabin-detail.webp', srcSet: undefined}, focusPhoto, receptionPhoto],
    meeting_room: [conferencePhoto, {...workshopPhoto, src: '/catalog/meeting-room-detail.webp', srcSet: undefined}, loungePhoto],
};

function GalleryImage({photo, alt, sizes, eager = false, onError}) {
    return <img src={photo.src} srcSet={photo.srcSet} sizes={sizes} alt={alt}
        width={photo.width || 800} height={photo.height || 600} loading={eager ? 'eager' : 'lazy'}
        decoding="async" onError={onError}/>;
}

export default function WorkspaceGallery({workspace, isDemo = workspace.isDemo}) {
    const [selectedSource, setSelectedSource] = useState(null);
    const [failedSources, setFailedSources] = useState(() => new Set());
    const dialog = useRef(null);
    const fallback = workspacePhotos[workspace.type] ?? workspacePhotos.shared_desk;
    const supplied = new Map();

    for (const photo of workspace.images ?? []) {
        if (!photo.url || failedSources.has(photo.url) || supplied.has(photo.url)) continue;
        supplied.set(photo.url, {src: photo.url, alt: photo.alt || 'Workspace interior'});
    }

    const photos = supplied.size ? [...supplied.values()] : [fallback];
    if (isDemo) {
        for (const photo of samplePhotos[workspace.type] ?? samplePhotos.shared_desk) {
            if (!failedSources.has(photo.src) && !supplied.has(photo.src)) photos.push(photo);
        }
    }

    const index = Math.max(0, photos.findIndex(photo => photo.src === selectedSource));
    const active = photos[index];
    const multiple = photos.length > 1;
    const count = 'Photo ' + (index + 1) + ' of ' + photos.length;
    const illustrative = isDemo || !supplied.size;

    function markFailed(photo) {
        if (photo !== fallback) setFailedSources(previous => previous.has(photo.src) ? previous : new Set(previous).add(photo.src));
    }

    function step(direction) {
        setSelectedSource(photos[(index + direction + photos.length) % photos.length].src);
    }

    function onDialogKeyDown(event) {
        if (!multiple || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
        event.preventDefault();
        step(event.key === 'ArrowLeft' ? -1 : 1);
    }

    return <section id="listing-photos" className="listing-gallery" aria-label="Workspace photos">
        <div className="listing-gallery-cover">
            <GalleryImage photo={active} alt={active.alt} sizes="(min-width: 1200px) 800px, (min-width: 960px) 63vw, 100vw"
                eager onError={() => markFailed(active)}/>
            {multiple && <div className="listing-gallery-arrows" role="group" aria-label="Browse workspace photos">
                <button type="button" onClick={() => step(-1)} aria-label="Previous photo"><ChevronLeft size={20} aria-hidden="true"/></button>
                <button type="button" onClick={() => step(1)} aria-label="Next photo"><ChevronRight size={20} aria-hidden="true"/></button>
            </div>}
            <button className="listing-gallery-enlarge" type="button" onClick={() => dialog.current.showModal()}>
                <Maximize2 size={16} aria-hidden="true"/> Enlarge photo
            </button>
        </div>
        {multiple && <div className="listing-gallery-thumbs" role="group" aria-label="Choose a workspace photo">
            {photos.map((photo, position) => <button type="button" key={photo.src} aria-pressed={position === index}
                onClick={() => setSelectedSource(photo.src)}
                aria-label={'Photo ' + (position + 1) + ' · ' + photo.alt}>
                <GalleryImage photo={photo} alt="" sizes="200px" onError={() => markFailed(photo)}/>
            </button>)}
        </div>}
        {(illustrative || multiple) && <div className="listing-gallery-caption">
            {illustrative && <p>{multiple ? 'Illustrative photos' : 'Illustrative photo'}</p>}
            {multiple && <p aria-live="polite">{count}</p>}
        </div>}

        <dialog ref={dialog} className="listing-lightbox" aria-label="Enlarged workspace photos"
            onKeyDown={onDialogKeyDown} onClick={event => {
                if (event.target === event.currentTarget) dialog.current.close();
            }}>
            <div className="listing-lightbox-content">
                <header className="listing-lightbox-header">
                    <p aria-live="polite">{count}{illustrative && ' · Illustrative'}</p>
                    <button type="button" autoFocus onClick={() => dialog.current.close()} aria-label="Close enlarged photo">
                        <X size={22} aria-hidden="true"/>
                    </button>
                </header>
                <GalleryImage photo={active} alt={active.alt} sizes="(min-width: 1280px) 1152px, 100vw"
                    onError={() => markFailed(active)}/>
                {multiple && <div className="listing-lightbox-controls">
                    <button type="button" onClick={() => step(-1)} aria-label="Previous photo"><ChevronLeft size={24} aria-hidden="true"/></button>
                    <button type="button" onClick={() => step(1)} aria-label="Next photo"><ChevronRight size={24} aria-hidden="true"/></button>
                </div>}
            </div>
        </dialog>
    </section>;
}
