import {useId, useRef, useState} from 'react';
import {Link} from 'react-router';
import {ArrowUpRight, BriefcaseBusiness, Building2, CalendarDays, Check, Coffee, Laptop, LayoutGrid, Lightbulb, MapPin, MessageSquare, Monitor, Network, Palette, Search, UsersRound, Wifi} from 'lucide-react';
import {buildingPhoto, conferencePhoto, executivePhoto, lobbyPhoto, workshopPhoto} from '../assets/workspaces/homepagePhotos.js';
import {focusPhoto, heroPhoto, loungePhoto, receptionPhoto, workspacePhotos} from '../assets/workspaces/photos.js';
import {facilityPerks, groupAmenities} from '../lib/facilities.js';
import {workspacePath} from '../lib/routes.js';
import {brandName} from '../lib/siteDetails.js';
import {isSampleWorkspace, workspaceDisplayName} from '../lib/workspace.js';
import {AmenityIcon, PerkIcon} from './FacilityIcons.jsx';
import {CollectionMessage} from './HomeSections.jsx';
import PhotoCarousel from './PhotoCarousel.jsx';
import WorkspaceImage from './WorkspaceImage.jsx';
import './HomepageWorkspaces.css';

const arrivalPhotos = [buildingPhoto, receptionPhoto, loungePhoto];
const samplePhotos = {
    meeting_room: [conferencePhoto, workshopPhoto, workspacePhotos.meeting_room],
    private_cabin: [executivePhoto, workspacePhotos.private_cabin, focusPhoto],
    shared_desk: [heroPhoto, workspacePhotos.shared_desk],
};

function sampleCover(workspace, index, workspaces) {
    if (!isSampleWorkspace(workspace) || !workspace.images?.[0]?.url?.startsWith('/catalog/')) return null;
    const photos = samplePhotos[workspace.type];
    if (!photos) return null;
    const preceding = workspaces.slice(0, index).filter(item => item.type === workspace.type).length;
    return photos[preceding % photos.length];
}

function CatalogNumber({value}) {
    if (typeof value !== 'number') return value;
    return <><span className="ref-count" style={{'--ref-count-value': value}} aria-hidden="true"/><span className="sr-only">{value}</span></>;
}

export function HomepageIntro() {
    return <section id="about" className="ref-wrap ref-intro" aria-labelledby="intro-heading">
        <div className="ref-intro-copy">
            <p className="ref-eyebrow" data-reveal>Join us</p>
            <h2 id="intro-heading" className="ref-title" data-reveal>Searching for a productive and <em>thoughtful coworking space</em> to work in?</h2>
            <p className="ref-copy" data-reveal>A quiet corner. A room for your team. A place to turn your plans into something real. {brandName} brings shared desks, private cabins, and meeting rooms together, so your next workday starts with a better choice.</p>
            <p className="ref-copy" data-reveal>Explore spaces in Ahmedabad, Delhi, and Bengaluru. Compare the capacity, facilities, and published hourly rate, then speak with the people behind the space before you decide.</p>
            <Link className="ref-tour-button" to="/request-tour" data-reveal>Book a tour</Link>
        </div>
        <div className="ref-arrival">
            <div className="ref-arrival-photo" data-reveal="photo"><PhotoCarousel photos={arrivalPhotos} label="Places for your next chapter" sizes="(min-width: 1024px) 48vw, 100vw" controls={false} autoPlay/></div>
        </div>
    </section>;
}

const homePlans = [
    {type: 'private_cabin', label: 'Private cabins', description: 'An enclosed base for your team.'},
    {type: 'shared_desk', label: 'Shared desks', description: 'A seat for an independent workday.'},
    {type: 'meeting_room', label: 'Meeting rooms', description: 'Room for client calls and team sessions.'},
];

function PlanPhoto({type, label, description, revealDelay}) {
    const photo = workspacePhotos[type];
    const featured = type === 'private_cabin';
    const sizes = featured ? '(min-width: 68rem) 46vw, 100vw' : '(min-width: 68rem) 21vw, 40vw';

    return <Link className={`home-plan-card home-plan-card--${type}`} to={`/workspaces?type=${type}`} data-reveal
        style={{'--reveal-delay': revealDelay + 'ms'}}>
        <div className="home-plan-card-photo">
            <img src={photo.src} srcSet={photo.srcSet} sizes={sizes}
                width={photo.width} height={photo.height} alt="" loading="lazy" decoding="async"/>
        </div>
        <div className="home-plan-card-copy">
            <div>
                <h3>{label}</h3>
                <p>{description}</p>
            </div>
            <span className="home-workspace-arrow" aria-hidden="true"><ArrowUpRight size={20}/></span>
        </div>
    </Link>;
}

export function HomepageWorkspaces({catalog}) {
    return <section id="plans" className="home-workspaces" aria-labelledby="spaces-heading">
        <div className="ref-wrap home-workspace-shell">
            <header className="home-workspace-heading" data-reveal>
                <div>
                    <p className="eyebrow">Plans we offer</p>
                    <h2 id="spaces-heading">Choose how you work.</h2>
                    <p className="home-workspace-intro">Find a desk for the day, a cabin for your team, or a room for your next meeting.</p>
                </div>
                <Link className="button-secondary" to="/plans">Compare plans <ArrowUpRight size={17} aria-hidden="true"/></Link>
            </header>
            <div className="home-plan-grid">
                {homePlans.map((plan, index) => <PlanPhoto key={plan.type} {...plan} revealDelay={index * 85}/>)}
            </div>
            <section className="home-workspace-index" aria-labelledby="home-workspace-index-title" aria-busy={catalog.status === 'loading'}>
                <header className="home-workspace-index-heading" data-reveal>
                    <h3 id="home-workspace-index-title">Explore workspaces</h3>
                    <Link to="/workspaces">View all spaces <ArrowUpRight size={17} aria-hidden="true"/></Link>
                </header>
                <CollectionMessage collection={catalog} emptyTitle="No workspaces are listed yet.">
                    <div className="home-workspace-grid">
                        {catalog.data.map((workspace, index) => {
                            const photo = sampleCover(workspace, index, catalog.data);
                            const name = workspaceDisplayName(workspace);
                            const location = [workspace.locality, workspace.city].filter(Boolean).join(', ');

                            return <article className="home-workspace-item" key={workspace.id}
                                data-reveal style={{'--reveal-delay': `${index % 2 * 75}ms`}}>
                                <Link to={workspacePath(workspace)} className="home-workspace-card">
                                    <div className="home-workspace-card-photo">
                                        {photo ? <figure className="workspace-image">
                                            <img src={photo.src} srcSet={photo.srcSet} sizes="(min-width: 68rem) 18vw, 40vw"
                                                width={photo.width} height={photo.height} alt="" loading="lazy" decoding="async"/>
                                        </figure> : <WorkspaceImage image={workspace.images?.[0]} type={workspace.type}/>}
                                    </div>
                                    <div className="home-workspace-card-copy">
                                        <div>
                                            <h4>{name}</h4>
                                            <p><MapPin size={14} aria-hidden="true"/> {location}</p>
                                            </div>
                                        <span className="home-workspace-arrow" aria-hidden="true"><ArrowUpRight size={17}/></span>
                                    </div>
                                </Link>
                            </article>;
                        })}
                    </div>
                </CollectionMessage>
            </section>
        </div>
    </section>;
}

export function HomepageWelcome({catalog, locations}) {
    return <section className="ref-welcome" aria-labelledby="why-heading">
        <div className="ref-wrap">
            <div className="ref-thought" data-reveal><p className="ref-eyebrow">A little room to think</p><p>Make space for the work you love.<br/>The rest starts with <em>a place that feels right.</em></p></div>
            <figure className="ref-signature-photo photo-reveal" data-reveal="photo"><img src={lobbyPhoto.src} srcSet={lobbyPhoto.srcSet} sizes="100vw" width={lobbyPhoto.width} height={lobbyPhoto.height} alt={lobbyPhoto.alt} loading="lazy" decoding="async"/></figure>
            <div className="ref-why-grid">
                <div data-reveal><p className="ref-eyebrow">Why {brandName}</p><h2 id="why-heading" className="ref-title">The right space makes room for <em>a better workday.</em></h2>
                    <div className="ref-fit-lines" data-reveal="fit-lines">
                        <div className="ref-fit-line"><span>Your people</span><small>Capacity that fits</small><i aria-hidden="true"/></div>
                        <div className="ref-fit-line"><span>Your budget</span><small>Clear hourly rates</small><i aria-hidden="true"/></div>
                        <div className="ref-fit-line"><span>Your essentials</span><small>Facilities that matter</small><i aria-hidden="true"/></div>
                    </div>
                    <p className="ref-copy">Bring your team size, work style, and wish list. Compare the practical details in one place and make a choice that feels considered.</p>
                </div>
                <div className="ref-why-number" data-reveal><div className="ref-catalog-count" aria-busy={catalog.status === 'loading'}><CatalogNumber value={catalog.status === 'success' ? catalog.total : '—'}/></div><h3>Published spaces.<br/><em>More possibilities.</em></h3>
                    <p className="ref-copy">{catalog.status === 'error' ? 'Open the catalog for the latest workspace information.' : 'Explore the spaces currently listed on ' + brandName + '. Check each listing for its facilities, hourly rate, and available dates before you send a request.'}</p>
                    {locations.status === 'success' && <div className="ref-neighbourhoods">{locations.data.flatMap(city => city.localities.map(locality => <Link key={`${city.city}-${locality.name}`} to={`/workspaces?city=${encodeURIComponent(city.city)}&locality=${encodeURIComponent(locality.name)}`}><MapPin size={14} aria-hidden="true"/>{locality.name}</Link>))}</div>}
                    <Link className="button-primary" to="/workspaces">View spaces</Link>
                </div>
            </div>
        </div>
    </section>;
}

export function HomepageFacts({catalog, amenities, locations}) {
    const localities = locations.data.reduce((count, city) => count + city.localities.length, 0);
    const facts = [
        {id: 'spaces', icon: Building2, value: catalog.status === 'success' ? catalog.total : '—', label: 'Published workspaces'},
        {id: 'types', icon: LayoutGrid, value: 3, label: 'Ways to work'},
        {id: 'amenities', icon: Wifi, value: amenities.status === 'success' ? amenities.data.length : '—', label: 'Amenities to filter by'},
        {id: 'locations', icon: MapPin, value: locations.status === 'success' ? localities : '—', label: 'Neighbourhoods to explore'},
    ];
    return <section className="ref-facts" aria-label={'Explore the ' + brandName + ' catalog'}>
        <img className="ref-facts-photo" src={heroPhoto.src} srcSet={heroPhoto.srcSet} sizes="100vw" width={heroPhoto.width} height={heroPhoto.height} alt="" loading="lazy" decoding="async"/>
        <div className="ref-wrap"><div className="ref-facts-grid">{facts.map(({id, icon: Icon, value, label}, index) => <div className="ref-fact" key={id} data-reveal style={{'--reveal-delay': `${index * 65}ms`}}><span className="ref-fact-top"><Icon size={26} strokeWidth={1.4} aria-hidden="true"/><strong><CatalogNumber value={value}/></strong></span><span>{label}</span></div>)}</div></div>
    </section>;
}

const audiences = [
    {icon: Laptop, title: 'Independent minds'}, {icon: Network, title: 'Remote teams'}, {icon: Lightbulb, title: 'Growing startups'},
    {icon: Building2, title: 'Enterprise teams'}, {icon: Palette, title: 'Creative thinkers'}, {icon: UsersRound, title: 'Better meetings'},
    {icon: Monitor, title: 'Focused workdays'}, {icon: BriefcaseBusiness, title: 'Flexible businesses'}, {icon: Coffee, title: 'New conversations'},
];
export function HomepageAudience() {
    return <section className="ref-audiences" aria-label="Room for every way of working">
        <p data-reveal>Room for every way of working</p>
        {[audiences.slice(0, 5), audiences.slice(5)].map((row, rowIndex) => <div className={`ref-audience-window${rowIndex ? ' is-reversed' : ''}`} key={rowIndex}
            data-reveal style={{'--reveal-delay': (rowIndex + 1) * 90 + 'ms'}}>
            <div className="ref-audience-track">{[0, 1].map(copy => <div className="ref-audience-group" key={copy} aria-hidden={copy ? true : undefined}>{row.map(({icon: Icon, title}) => <span key={title}><Icon size={29} strokeWidth={1.25} aria-hidden="true"/>{title}</span>)}</div>)}</div>
        </div>)}
    </section>;
}

function FacilityGrid({items, perks = false}) {
    return <div className="ref-amenities-list" role="list">
        {items.map((item, index) => <div key={perks ? item.id : item.slug} className="ref-amenity" role="listitem" data-reveal="facility-card" style={{'--reveal-delay': (index % 6 * 65) + 'ms'}}>
            <span className="facility-illustration">{perks ? <PerkIcon name={item.icon} size={30}/> : <AmenityIcon slug={item.slug} size={30}/>}</span>
            <strong>{perks ? item.title : item.name}</strong>
        </div>)}
    </div>;
}

function ExpandableFacilities({items, kind, id}) {
    const [expanded, setExpanded] = useState(false);
    const initialCount = 6;
    const moreId = id + '-' + kind + '-more';
    const remaining = items.slice(initialCount);
    return <>
        <FacilityGrid items={items.slice(0, initialCount)} perks={kind === 'perks'}/>
        {remaining.length > 0 && <>
            <div id={moreId} className={'ref-facility-extra' + (expanded ? ' is-expanded' : '')} aria-hidden={!expanded} inert={!expanded}>
                <div className="ref-facility-extra-inner"><FacilityGrid items={remaining} perks={kind === 'perks'}/></div>
            </div>
            <button className="ref-light-button" type="button" aria-expanded={expanded} aria-controls={moreId} onClick={() => setExpanded(value => !value)}>
                {expanded ? 'Show fewer ' + kind : 'View all ' + kind}
            </button>
        </>}
    </>;
}

export function HomepageFacilities({collection}) {
    const amenities = groupAmenities(collection.data).flatMap(group => group.items);
    const [tab, setTab] = useState('amenities');
    const id = useId();
    const tabs = useRef({});
    function keyDown(event) {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? 'amenities' : event.key === 'End' ? 'perks' : tab === 'amenities' ? 'perks' : 'amenities';
        setTab(next);
        tabs.current[next]?.focus();
    }
    return <section id="facilities" className="ref-facilities" aria-labelledby="facilities-heading">
        <div className="ref-wrap">
            <div className="ref-centered-heading" data-reveal><p className="ref-eyebrow">Amenities at {brandName}</p><h2 id="facilities-heading" className="ref-title"><em>A more thoughtful workday.</em></h2><p className="ref-copy">Settle into the work while we help you find the setting. Explore the practical facilities and little advantages that make room for a good day.</p></div>
            <div className="ref-facilities-tabs" role="tablist" aria-label="Explore facilities" onKeyDown={keyDown}>
                {['amenities', 'perks'].map(value => <button type="button" role="tab" key={value} ref={element => {tabs.current[value] = element;}} id={id + '-' + value + '-tab'} aria-controls={id + '-' + value + '-panel'} aria-selected={tab === value} tabIndex={tab === value ? 0 : -1} onClick={() => setTab(value)}>{value === 'amenities' ? 'Amenities' : 'Perks'}</button>)}
            </div>
            <div className="ref-facility-panels">
                <div role="tabpanel" id={id + '-amenities-panel'} aria-labelledby={id + '-amenities-tab'} hidden={tab !== 'amenities'}>
                    <ExpandableFacilities items={amenities} kind="amenities" id={id}/>
                </div>
                <div role="tabpanel" id={id + '-perks-panel'} aria-labelledby={id + '-perks-tab'} hidden={tab !== 'perks'}>
                    <ExpandableFacilities items={facilityPerks} kind="perks" id={id}/>
                </div>
            </div>
            <p className="ref-facilities-note">Facilities and booking terms vary by workspace. Check the listing or ask the host.</p>
        </div>
    </section>;
}

export function HomepageInvitation({locations}) {
    return <section className="ref-wrap ref-invitation" aria-labelledby="tour-heading">
        <div data-reveal><p className="ref-eyebrow">{brandName} coworking spaces</p><h2 id="tour-heading" className="ref-title">Bring the idea. We’ll help you find <em>the space to grow.</em></h2><Link className="ref-text-link" to="/request-tour">Come for a first look</Link>
            <div className="ref-city-links">{locations.status === 'success' && locations.data.map(city => <Link key={city.city} to={`/workspaces?city=${encodeURIComponent(city.city)}`}><MapPin size={15} aria-hidden="true"/>{city.city}</Link>)}<Link to="/locations">Explore locations</Link></div>
        </div>
        <div className="ref-line-mark" data-reveal aria-hidden="true">
            {Array.from({length: 6}, (_, index) => <span key={index} style={{'--line-index': index}}/>)}
        </div>
    </section>;
}

const steps = [
    {icon: Search, title: 'Find your setting', copy: 'Search by city, team size, area, and budget. Compare published rates and the facilities that make your day work.', action: 'Explore workspaces', to: '/workspaces', note: 'A little discovery'},
    {icon: CalendarDays, title: 'Come for a first look', copy: 'See a space that feels like a fit? Request a tour, suggest a time, and tell the owner what you have in mind.', action: 'Request a tour', to: '/request-tour', note: 'A real conversation'},
    {icon: MessageSquare, title: 'Make room for what’s next', copy: 'Follow requests, review replies and proposals, and keep your bookings together in your account.', action: 'Open your account', to: '/account', note: 'A clearer next step'},
];
export function HomepageProcess() {
    return <section id="how-it-works" className="ref-process" aria-labelledby="process-heading"><div className="ref-wrap">
        <div className="ref-centered-heading" data-reveal><p className="ref-eyebrow">Your next chapter</p><h2 id="process-heading" className="ref-title">From a first look<br/>to <em>a better workday.</em></h2></div>
        <div className="ref-process-cards">{steps.map(({icon: Icon, title, copy, action, to, note}, index) => <article className="ref-process-card" key={title} data-reveal style={{'--reveal-delay': `${index * 80}ms`}}>
            <div className="ref-process-content"><Icon size={38} strokeWidth={1.2} aria-hidden="true"/><h3>{title}</h3><p>{copy}</p><Link className="ref-text-link" to={to}>{action}</Link></div>
            <div className="ref-process-note"><span><Check size={22} aria-hidden="true"/></span><p>{note}</p></div>
        </article>)}</div>
        <div className="ref-operator-note"><p>Have a space that deserves to be discovered?</p><Link className="ref-text-link" to="/become-an-owner">Become a space owner</Link><Link className="ref-text-link" to="/gallery">Take a look around</Link></div>
    </div></section>;
}

export {default as HomepageTestimonials} from './HomepageTestimonials.jsx';
