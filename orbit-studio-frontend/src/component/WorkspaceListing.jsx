import {ArrowDown, ArrowLeft, ArrowUpRight, Clock3, MapPin, Ruler, UsersRound} from 'lucide-react';
import {useState} from 'react';
import {Link} from 'react-router';
import {useAuth} from '../context/authContext.js';
import {bookingTime, bookingZoneName} from '../lib/bookingSchedule.js';
import {isSampleWorkspace, money, styles, types, workspaceDisplayName} from '../lib/workspace.js';
import BookingPanel from './BookingPanel.jsx';
import {AmenityIcon} from './FacilityIcons.jsx';
import WorkspaceGallery from './WorkspaceGallery.jsx';
import '../Pages/WorkspaceDetails.css';

const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const areaFormat = new Intl.NumberFormat('en-IN');

function localHour(time) {
    return time === '24:00' ? 'midnight' : bookingTime(`2000-01-01T${time}:00Z`, 'UTC');
}

function hoursLabel({startLocalTime, endLocalTime}) {
    if (startLocalTime === '00:00' && endLocalTime === '24:00') return 'Open 24 hours';
    return `${localHour(startLocalTime)} – ${localHour(endLocalTime)}`;
}

function OpeningHours({weeklyHours, timeZone}) {
    const [openedAt] = useState(Date.now);
    return (
        <section id="listing-hours" className="listing-section listing-visit-card" aria-labelledby="listing-hours-title">
            <h2 id="listing-hours-title">Opening hours</h2>
            <p className="listing-prose">{bookingZoneName(openedAt, timeZone)}</p>
            <dl className="listing-hours">
                {weekdays.map((day, index) => {
                    const windows = weeklyHours.filter(({weekday}) => weekday === index + 1)
                        .sort((first, second) => first.startLocalTime.localeCompare(second.startLocalTime));
                    return <div key={day}>
                        <dt>{day}</dt>
                        <dd>
                            {windows.length ? windows.map(window => (
                                <span key={window.startLocalTime}>{hoursLabel(window)}</span>
                            )) : 'Closed'}
                        </dd>
                    </div>;
                })}
            </dl>
            <p className="listing-note">Check your chosen date for live availability.</p>
        </section>
    );
}

export default function WorkspaceListing({workspace, catalogPath, questionPath}) {
    const {user, status} = useAuth();
    const mayBook = status === 'unauthenticated' || (user?.accountRole ?? user?.role) === 'user';
    const isDemo = isSampleWorkspace(workspace);
    const name = workspaceDisplayName(workspace);
    const workStyles = (workspace.workStyles ?? []).map(style => styles[style]).filter(Boolean);
    const location = [workspace.locality, workspace.city].filter(Boolean).join(', ');
    const address = isDemo ? '' : workspace.addressLine?.trim();
    const hasOverview = Boolean(workspace.description || workStyles.length);
    const hasHours = Boolean(workspace.weeklyHours?.length);
    const hasAmenities = Boolean(workspace.amenities?.length);
    const directions = address && 'https://www.google.com/maps/dir/?' + new URLSearchParams({
        api: '1', destination: [address, location].filter(Boolean).join(', '),
    });

    return (
        <main id="main-content" className="workspace-detail">
            <div className="page-wrap listing-shell">
                <Link className="listing-back" to={catalogPath}>
                    <ArrowLeft size={16} aria-hidden="true"/> Back to search
                </Link>

                <header className="listing-header">
                    <div>
                        <div className="listing-labels">
                            <p className="listing-type">{types[workspace.type] ?? 'Workspace'}</p>
                        </div>
                        <h1>{name}</h1>
                        <p className="listing-location"><MapPin size={18} aria-hidden="true"/> {location}</p>
                    </div>
                    <div className="listing-actions">
                        {mayBook && <a className="button-primary" href="#workspace-booking">
                            Check availability <ArrowDown size={17} aria-hidden="true"/>
                        </a>}
                        <Link className="listing-question" to={questionPath}>Ask a question</Link>
                    </div>
                </header>

                <dl className="listing-facts">
                    <div>
                        <dt><UsersRound size={18} aria-hidden="true"/> Capacity</dt>
                        <dd>{workspace.capacity} {workspace.capacity === 1 ? 'person' : 'people'}</dd>
                    </div>
                    <div>
                        <dt><Ruler size={18} aria-hidden="true"/> Floor area</dt>
                        <dd>{areaFormat.format(workspace.areaSqFt)} sq ft</dd>
                    </div>
                    <div>
                        <dt><Clock3 size={18} aria-hidden="true"/> Hourly rate</dt>
                        <dd>{money(workspace.priceMinor, workspace.currency)}
                            <small>per {workspace.pricePer === 'seat' ? 'seat' : 'workspace'}</small>
                        </dd>
                    </div>
                </dl>

                <nav className="listing-navigation" aria-label="On this workspace page">
                    <a href="#listing-photos">Photos</a>
                    {hasOverview && <a href="#listing-overview">Overview</a>}
                    {hasAmenities && <a href="#listing-amenities">Amenities</a>}
                    {hasHours && <a href="#listing-hours">Opening hours</a>}
                    {address && <a href="#listing-location">Location</a>}
                    {workspace.houseRules && <a href="#listing-rules">House rules</a>}
                </nav>

                <div className={mayBook ? "listing-columns" : undefined}>
                    <div className="listing-main">
                        <WorkspaceGallery workspace={workspace} isDemo={isDemo}/>

                        {hasOverview && <section id="listing-overview" className="listing-section" aria-labelledby="listing-overview-title">
                            <h2 id="listing-overview-title">About this space</h2>
                            {workspace.description && <p className="listing-prose">{workspace.description}</p>}
                            {workStyles.length > 0 && <ul className="listing-styles" aria-label="Work styles">
                                {workStyles.map(style => <li key={style}>{style}</li>)}
                            </ul>}
                        </section>}

                        {hasAmenities && <section id="listing-amenities" className="listing-section" aria-labelledby="listing-amenities-title">
                            <h2 id="listing-amenities-title">Amenities</h2>
                            <ul className="listing-amenities">
                                {workspace.amenities.map(amenity => <li key={amenity.id ?? amenity.slug}>
                                    <AmenityIcon slug={amenity.slug} size={21} aria-hidden="true"/> {amenity.name}
                                </li>)}
                            </ul>
                        </section>}

                        {(hasHours || address) && <div className="listing-visit">
                            {hasHours && <OpeningHours weeklyHours={workspace.weeklyHours} timeZone={workspace.timeZone}/>}
                            {address && <section id="listing-location" className="listing-section listing-visit-card" aria-labelledby="listing-location-title">
                                <h2 id="listing-location-title">Location</h2>
                                <address className="listing-address">
                                    <MapPin size={18} aria-hidden="true"/>
                                    <span>{address}<small>{location}</small></span>
                                </address>
                                <a className="button-secondary listing-directions" href={directions} target="_blank" rel="noreferrer">
                                    Get directions <ArrowUpRight size={16} aria-hidden="true"/>
                                </a>
                            </section>}
                        </div>}

                        {workspace.houseRules && <section id="listing-rules" className="listing-section" aria-labelledby="listing-rules-title">
                            <h2 id="listing-rules-title">House rules</h2>
                            <p className="listing-prose">{workspace.houseRules}</p>
                        </section>}
                    </div>

                    {mayBook && <aside className="surface-card listing-booking" id="workspace-booking" tabIndex={-1}
                        aria-labelledby="listing-booking-title">
                        <BookingPanel workspace={workspace}/>
                    </aside>}
                </div>
            </div>
        </main>
    );
}
