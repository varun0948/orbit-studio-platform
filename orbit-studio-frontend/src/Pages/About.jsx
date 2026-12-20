import {useAuth} from '../context/authContext.js';
import {useEffect, useRef, useState} from 'react';
import {
    ArrowRight, CalendarDays, Clock3, DoorOpen, LayoutGrid, MapPin, Wifi,
} from 'lucide-react';
import {Link} from 'react-router';
import {aboutCorridorPhoto, aboutReceptionPhoto, aboutVisionPhoto} from '../assets/workspaces/aboutPhotos.js';
import {heroPhoto} from '../assets/workspaces/photos.js';
import usePublicCollection from '../hooks/usePublicCollection.js';
import useScrollReveal from '../hooks/useScrollReveal.js';
import {launchLocationQuery, launchLocationsEndpoint} from '../lib/workspaceLocations.js';
import {brandName} from '../lib/siteDetails.js';
import {types} from '../lib/workspace.js';
import './About.css';

const benefits = {
    left: [
        {
            icon: LayoutGrid,
            title: 'Flexible formats',
            copy: 'Choose a shared desk for solo work, a private cabin for your team, or a room to meet.'
        },
        {icon: Clock3, title: 'Clear hourly rates', copy: 'Compare published rates before you send a booking request.'},
        {
            icon: Wifi,
            title: 'Amenities that matter',
            copy: 'Filter for the facilities you rely on, from Wi-Fi to a whiteboard.'
        },
    ],
    right: [
        {
            icon: MapPin,
            title: 'A location that works',
            copy: 'Browse by city and neighbourhood to find a space that fits your day.'
        },
        {
            icon: DoorOpen,
            title: 'Room to look around',
            copy: 'Ask the host a question or request a tour to see the space in person.'
        },
        {
            icon: CalendarDays,
            title: 'A time that fits',
            copy: 'Check availability and request a booking when your team needs the space.'
        },
    ],
};

const priorities = [
    {title: 'Focus', copy: 'Make it easier to find somewhere quiet for independent work.'},
    {title: 'Collaboration', copy: 'Give teams a place to meet, share ideas, and make decisions together.'},
    {title: 'Flexibility', copy: 'Let people choose how much space and time they need.'},
    {title: 'Local connection', copy: 'Help people discover workspaces and the hosts behind them.'},
];

function AboutPhoto({photo, className, sizes, onSettled, loading = 'lazy', fetchPriority}) {
    return <img
        className={className}
        src={photo.src}
        srcSet={photo.srcSet}
        sizes={sizes}
        width={photo.width}
        height={photo.height}
        alt={photo.alt}
        loading={loading}
        fetchPriority={fetchPriority}
        decoding="async"
        onLoad={onSettled}
        onError={onSettled}
    />;
}

function AboutRevealPhoto({photo, className, sizes}) {
    const [ready, setReady] = useState(false);

    return (
        <div className={className} data-reveal data-photo-ready={ready ? '' : undefined}>
            {/* Request the photo even while its reveal mask keeps it out of view. */}
            <AboutPhoto photo={photo} className="about-reveal-image" sizes={sizes} loading="eager" fetchPriority="low"
                        onSettled={() => setReady(true)}/>
        </div>
    );
}

function AboutFacts() {
    const catalog = usePublicCollection('/api/workspaces?page=1&pageSize=1&' + launchLocationQuery, 'The workspace catalog is temporarily unavailable.');
    const amenities = usePublicCollection('/api/amenities', 'The amenities catalog is temporarily unavailable.');
    const locations = usePublicCollection(launchLocationsEndpoint, 'Locations are temporarily unavailable.');
    const neighbourhoodCount = locations.data.reduce((total, city) => total + city.localities.length, 0);
    const facts = [
        {label: 'Workspace types', value: Object.keys(types).length},
        {label: 'Published workspaces', value: catalog.status === 'success' ? catalog.total : null},
        {label: 'Searchable amenities', value: amenities.status === 'success' ? amenities.data.length : null},
        {label: 'Neighbourhoods covered', value: locations.status === 'success' ? neighbourhoodCount : null},
    ];

    return (
        <section className="about-facts" aria-label={brandName + ' catalog at a glance'}>
            <ul className="page-wrap about-facts-grid" role="list">
                {facts.map(({label, value}) => (
                    <li className="about-fact" key={label} data-reveal>
                        <span className="about-fact-value">
                            {Number.isInteger(value) ? (
                                <>
                                    <span className="ref-count" style={{'--ref-count-value': value}} aria-hidden="true"/>
                                    <span className="sr-only">{value}</span>
                                </>
                            ) : (
                                <>
                                    <span aria-hidden="true">—</span>
                                    <span className="sr-only">Count unavailable</span>
                                </>
                            )}
                        </span>
                        <span>{label}</span>
                    </li>
                ))}
            </ul>
        </section>
    );
}

export default function About() {
    const {portal} = useAuth();
    const owner = portal === 'owner';
    const pageRef = useRef(null);
    useScrollReveal(pageRef);

    useEffect(() => {
        const previousTitle = document.title;
        document.title = 'About Us | ' + brandName;
        return () => {
            document.title = previousTitle;
        };
    }, []);

    return (
        <main id="main-content" className="about-page" ref={pageRef}>
            <section className="page-wrap about-intro" aria-labelledby="about-title">
                <div className="page-intro-motion">
                    <p className="about-kicker">About Us</p>
                    <h1 id="about-title">Room to work, meet, and grow.</h1>
                    <p className="about-copy">{brandName} brings shared desks, private cabins, and meeting rooms
                        together in one place. Find somewhere to focus for a few hours, sit down with a client, or bring
                        the whole team together.</p>
                </div>
                <AboutPhoto photo={aboutReceptionPhoto} className="about-intro-photo"
                            sizes="(min-width: 76rem) 37rem, (min-width: 54rem) 50vw, 100vw"
                            loading="eager" fetchPriority="high"/>
            </section>

            <section className="page-wrap about-benefits" aria-labelledby="about-benefits-title">
                <div className="about-heading-center" data-reveal>
                    <p className="about-kicker">Why choose us</p>
                    <h2 id="about-benefits-title">Find a workspace that fits your day.</h2>
                </div>
                <div className="about-benefit-layout">
                    {Object.entries(benefits).map(([side, group]) => (
                        <ul className="about-benefit-list" data-side={side} key={side} role="list">
                            {group.map(({icon: Icon, title, copy}) => (
                                <li key={title} data-reveal>
                                    <span className="about-benefit-icon">
                                        <Icon size={21} strokeWidth={1.7} aria-hidden="true"/>
                                    </span>
                                    <div className="about-benefit-copy">
                                        <h3>{title}</h3>
                                        <p>{copy}</p>
                                    </div>
                                </li>
                            ))}
                        </ul>
                    ))}
                    <AboutRevealPhoto
                        photo={aboutCorridorPhoto}
                        className="about-benefits-photo"
                        sizes="(min-width: 76rem) 29rem, (min-width: 54rem) 38vw, (min-width: 27rem) 24rem, 100vw"
                    />
                </div>
            </section>

            <div className="page-wrap about-story">
                <section className="about-motivation" aria-labelledby="about-motivation-title">
                    <div className="about-motivation-heading" data-reveal>
                        <p className="about-kicker">Our motivation</p>
                        <h2 id="about-motivation-title">Make flexible work easier to plan.</h2>
                    </div>
                    <ol className="about-priorities" role="list">
                        {priorities.map(({title, copy}, index) => (
                            <li key={title} data-reveal style={{'--about-step-delay': String(index * 90) + 'ms'}}>
                                <span className="about-priority-number">
                                    <span className="sr-only">Step </span>{index + 1}
                                </span>
                                <div className="about-priority-copy">
                                    <h3>{title}</h3>
                                    <p>{copy}</p>
                                </div>
                            </li>
                        ))}
                    </ol>
                </section>
                <section className="about-who" aria-labelledby="about-story-title">
                    <div data-reveal>
                        <p className="about-kicker">Who we are</p>
                        <h2 id="about-story-title">A better starting point for your workday.</h2>
                    </div>
                    <p className="about-copy" data-reveal>A good workspace search starts with practical questions. Where
                        can I focus for a few hours? Is there a room big enough for the whole team? How far is it from
                        our next meeting?</p>
                    <p className="about-copy" data-reveal>{brandName} helps people answer those questions and gives
                        local hosts a place to show what makes their spaces useful. Compare listings, ask a question, or
                        request a booking in the same place.</p>
                    {!owner && <Link className="about-text-link" to="/locations" data-reveal>Explore locations <ArrowRight
                        size={17} aria-hidden="true"/></Link>}
                </section>
            </div>

            <AboutFacts/>

            <div className="about-closing">
                <section className="page-wrap about-purpose" aria-labelledby="about-purpose-title">
                    <div className="about-heading-center" data-reveal>
                        <p className="about-kicker">What we’re working toward</p>
                        <h2 id="about-purpose-title">More ways to work close to where you need to be.</h2>
                    </div>
                    <figure>
                        <AboutRevealPhoto photo={heroPhoto} className="about-purpose-photo"
                                          sizes="(min-width: 77rem) 75rem, 100vw"/>
                    </figure>
                </section>

                {!owner && <section className="page-wrap about-visit" aria-labelledby="about-visit-title">
                    <div data-reveal>
                        <p className="about-kicker">Visit a workspace</p>
                        <h2 id="about-visit-title">See a workspace for yourself.</h2>
                        <p className="about-copy">Browse spaces for your next workday or tell us what you need and
                            request a visit.</p>
                    </div>
                    <div className="about-visit-actions" data-reveal>
                        <Link className="button-primary" to="/workspaces">Explore workspaces <ArrowRight size={18}
                                                                                                         aria-hidden="true"/></Link>
                        <Link className="button-secondary" to="/request-tour">Book a tour</Link>
                    </div>
                </section>}
            </div>
            <section className="page-wrap about-vision" aria-labelledby="about-vision-title">
                <div className="about-vision-copy" data-reveal>
                    <p className="about-kicker">Our Vision</p>
                    <h2 id="about-vision-title">A workspace for the day you actually have.</h2>
                    <p className="about-copy">Some days you need a desk for a couple of hours. Other days you need a room
                        where the whole team can sit down and talk things through. We want you to be able to find either one,
                        see what it costs, and get on with your day.</p>
                </div>
                <AboutRevealPhoto
                    photo={aboutVisionPhoto}
                    className="about-vision-photo"
                    sizes="(min-width: 76rem) 38rem, (min-width: 54rem) 55vw, 100vw"
                />
            </section>
        </main>
    );
}
