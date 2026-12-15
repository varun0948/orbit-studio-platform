import {useId, useRef, useState} from 'react';
import {Link} from 'react-router';
import {focusPhoto, loungePhoto} from '../assets/workspaces/photos.js';
import usePublicCollection from '../hooks/usePublicCollection.js';
import {workspacePerks} from '../lib/facilities.js';
import {AmenityIcon, PerkIcon} from './FacilityIcons.jsx';

const featured = ['wifi', 'meeting-rooms', 'parking', 'power-backup', 'cafeteria', 'security'];
export default function HomeFacilities() {
    const [tab, setTab] = useState('amenities');
    const id = useId();
    const buttons = useRef({});
    const collection = usePublicCollection('/api/amenities', 'The facilities catalog is temporarily unavailable.');
    const photo = tab === 'amenities' ? loungePhoto : focusPhoto;
    const entries = collection.data.filter(item => featured.includes(item.slug));
    const amenities = entries.length ? entries : collection.data.slice(0, 6);

    function changeTab(event) {
        if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 'amenities' : event.key === 'End' ? 'perks' : tab === 'amenities' ? 'perks' : 'amenities';
        setTab(next);
        buttons.current[next]?.focus();
    }

    return <section id="facilities" className="home-facilities home-section" aria-labelledby="facilities-heading">
        <div className="page-wrap facilities-layout">
            <div className="facilities-photo photo-reveal" data-reveal="photo">
                <img key={tab} className="facilities-tab-photo" src={photo.src} srcSet={photo.srcSet} sizes="(min-width:1024px) 550px, 100vw" alt={photo.alt} width={photo.width} height={photo.height} loading="lazy" decoding="async"/>
                <span className="facilities-photo-note">Considered spaces. Better workdays.</span>
            </div>
            <div className="facilities-copy" data-reveal>
                <p className="eyebrow">Facilities, with a little more thought</p>
                <h2 id="facilities-heading" className="home-heading">Spend your energy on the work, not the setup.</h2>
                <div className="facilities-tabs" role="tablist" aria-label="Explore facilities" onKeyDown={changeTab}>
                    {['amenities', 'perks'].map(value => <button key={value} ref={element => {buttons.current[value] = element;}} type="button" role="tab" id={`${id}-${value}-tab`} aria-selected={tab === value} aria-controls={`${id}-${value}-panel`} tabIndex={tab === value ? 0 : -1} onClick={() => setTab(value)}>{value === 'amenities' ? 'Amenities' : 'Perks'}</button>)}
                </div>
                <div className="facilities-panels">
                    <div id={`${id}-amenities-panel`} role="tabpanel" aria-labelledby={`${id}-amenities-tab`} hidden={tab !== 'amenities'}>
                        <p className="home-body">The practical things, already on your checklist. Find spaces with the facilities your workday needs.</p>
                        {collection.status === 'loading' && <p className="facilities-loading" role="status">Loading available amenities…</p>}
                        {collection.status === 'error' && <div className="facilities-loading" role="alert"><p>{collection.error}</p><button className="home-text-link" type="button" onClick={collection.retry}>Try again</button></div>}
                        {collection.status === 'success' && <div className="facilities-list">
                            {amenities.map(item => <Link className="facility-item" key={item.id} to={`/workspaces?requiredAmenities=${encodeURIComponent(item.slug)}`}><AmenityIcon slug={item.slug} size={25}/><span>{item.name}</span></Link>)}
                            {!amenities.length && <p className="facilities-loading">Facilities will appear as owners publish their spaces.</p>}
                        </div>}
                        <Link className="button-primary" to="/amenities">Explore all amenities</Link>
                    </div>
                    <div id={`${id}-perks-panel`} role="tabpanel" aria-labelledby={`${id}-perks-tab`} hidden={tab !== 'perks'}>
                        <p className="home-body">A little less coordination. A lot more possibility. Make room for the way you want to work.</p>
                        <div className="facilities-list">{workspacePerks.slice(0, 6).map(item => <Link className="facility-item" key={item.id} to={item.link}><PerkIcon name={item.icon} size={25}/><span>{item.title}</span></Link>)}</div>
                        <Link className="button-primary" to="/perks">Discover the perks</Link>
                    </div>
                </div>
            </div>
        </div>
    </section>;
}
