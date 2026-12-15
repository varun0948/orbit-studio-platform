import {useEffect, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight, Expand, X} from 'lucide-react';
import {focusPhoto, heroPhoto, loungePhoto, receptionPhoto, workspacePhotos} from '../assets/workspaces/photos.js';

const photos = [
    {id: 'together', title: 'Room to work together', category: 'shared_desk', photo: heroPhoto, width: 1600, height: 800},
    {id: 'cabin', title: 'A little more privacy', category: 'private_cabin', photo: workspacePhotos.private_cabin, width: 800, height: 600},
    {id: 'meeting', title: 'Better conversations start here', category: 'meeting_room', photo: workspacePhotos.meeting_room, width: 800, height: 600},
    {id: 'lounge', title: 'Space between the meetings', category: 'common', photo: loungePhoto, width: 1200, height: 900},
    {id: 'desk', title: 'Find your daily rhythm', category: 'shared_desk', photo: workspacePhotos.shared_desk, width: 800, height: 600},
    {id: 'reception', title: 'A warmer welcome', category: 'common', photo: receptionPhoto, width: 1200, height: 800},
    {id: 'focus', title: 'A corner for clear thinking', category: 'shared_desk', photo: focusPhoto, width: 1000, height: 750},
];
const filters = [['all', 'All spaces'], ['shared_desk', 'Shared desks'], ['private_cabin', 'Private cabins'], ['meeting_room', 'Meeting rooms'], ['common', 'Lounges & arrivals']];

export default function SpaceGallery({preview = false}) {
    const [filter, setFilter] = useState('all');
    const [selectedId, setSelectedId] = useState(null);
    const dialogRef = useRef(null);
    const visible = photos.filter((photo) => filter === 'all' || photo.category === filter);
    const items = preview ? photos.slice(0, 4) : visible;
    const selectedIndex = items.findIndex((item) => item.id === selectedId);
    const selected = items[selectedIndex];

    useEffect(() => {
        if (selectedId) dialogRef.current?.showModal();
    }, [selectedId]);

    function move(direction) {
        setSelectedId(items[(selectedIndex + direction + items.length) % items.length].id);
    }

    return (
        <div className="space-gallery">
            {!preview && (
                <fieldset className="gallery-filters">
                    <legend className="sr-only">Filter gallery by workspace type</legend>
                    {filters.map(([value, label]) => (
                        <label key={value} className="gallery-filter">
                            <input type="radio" name="gallery-filter" value={value} checked={filter === value} onChange={() => setFilter(value)}/>
                            <span>{label}</span>
                        </label>
                    ))}
                </fieldset>
            )}
            <div className={`gallery-grid ${preview ? 'gallery-preview' : ''}`}>
                {items.map(({id, title, photo, width, height}, index) => (
                    <button key={id} className="gallery-tile" type="button" onClick={() => setSelectedId(id)} aria-label={`Enlarge photo: ${title}`} data-reveal style={{'--reveal-delay': `${index % 3 * 70}ms`}}>
                        <img src={photo.src} srcSet={photo.srcSet} sizes="(min-width: 1024px) 600px, (min-width: 640px) 48vw, 100vw" alt={photo.alt} width={width} height={height} loading="lazy" decoding="async"/>
                        <span className="gallery-caption"><span>{title}</span><Expand size={18} aria-hidden="true"/></span>
                    </button>
                ))}
            </div>
            <p className="image-disclosure">Original AI-created imagery for inspiration. See individual listings for photographs of available spaces.</p>
            <dialog ref={dialogRef} className="gallery-lightbox" aria-labelledby="gallery-photo-title" onClose={() => setSelectedId(null)} onClick={(event) => {if (event.target === event.currentTarget) dialogRef.current.close();}} onKeyDown={(event) => {
                if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
                    event.preventDefault();
                    move(event.key === 'ArrowRight' ? 1 : -1);
                }
            }}>
                <div className="lightbox-inner">
                    <button type="button" className="lightbox-close button-secondary" onClick={() => dialogRef.current.close()} autoFocus><X size={20} aria-hidden="true"/> Close</button>
                    {selected && <figure>
                        <img src={selected.photo.src} alt={selected.photo.alt} width={selected.width} height={selected.height}/>
                        <figcaption id="gallery-photo-title" aria-live="polite">{selected.title} <span>{selectedIndex + 1} / {items.length}</span></figcaption>
                    </figure>}
                    <div className="lightbox-controls">
                        <button type="button" className="button-secondary" onClick={() => move(-1)}><ArrowLeft size={18} aria-hidden="true"/> Previous</button>
                        <button type="button" className="button-secondary" onClick={() => move(1)}>Next <ArrowRight size={18} aria-hidden="true"/></button>
                    </div>
                </div>
            </dialog>
        </div>
    );
}
