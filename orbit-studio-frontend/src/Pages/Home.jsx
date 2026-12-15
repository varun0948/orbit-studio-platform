import {useRef} from 'react';
import {conferencePhoto, lobbyPhoto} from '../assets/workspaces/homepagePhotos.js';
import {heroPhoto} from '../assets/workspaces/photos.js';
import PhotoCarousel from '../component/PhotoCarousel.jsx';
import {HomeFAQ} from '../component/HomeSections.jsx';
import {HomepageIntro, HomepageWorkspaces, HomepageWelcome, HomepageFacts, HomepageAudience, HomepageFacilities, HomepageInvitation, HomepageProcess, HomepageTestimonials} from '../component/HomepageSections.jsx';
import usePublicCollection from '../hooks/usePublicCollection.js';
import useScrollReveal from '../hooks/useScrollReveal.js';
import {launchLocationQuery, launchLocationsEndpoint} from '../lib/workspaceLocations.js';
import '../App.css';
import './HomeMotion.css';

const openingPhotos = [conferencePhoto, lobbyPhoto, heroPhoto];

export default function Home() {
    const root = useRef(null);
    useScrollReveal(root);
    const catalog = usePublicCollection('/api/workspaces?sort=newest&page=1&pageSize=8&' + launchLocationQuery, 'The workspace catalog is temporarily unavailable.');
    const amenities = usePublicCollection('/api/amenities', 'The amenities catalog is temporarily unavailable.');
    const locations = usePublicCollection(launchLocationsEndpoint, 'Locations are temporarily unavailable.');

    return <main id="main-content" className="home-page reference-home" ref={root}>
        <section className="ref-opening" aria-labelledby="hero-heading">
            <PhotoCarousel photos={openingPhotos} label="Workspace inspiration" className="ref-opening-carousel" priority controls={false} autoPlay/>
            <div className="ref-wrap ref-hero-content">
                <p className="ref-eyebrow">Workspace, without the guesswork</p>
                <h1 id="hero-heading" className="ref-hero-title">Make room for better work.</h1>
                <p className="ref-hero-description">Find a workspace that fits your team, your budget, and the kind of day you want to have.</p>
            </div>
        </section>
        <HomepageIntro/>
        <HomepageWorkspaces catalog={catalog}/>
        <HomepageWelcome catalog={catalog} locations={locations}/>
        <HomepageFacts catalog={catalog} amenities={amenities} locations={locations}/>
        <HomepageAudience/>
        <HomepageFacilities collection={amenities}/>
        <HomepageInvitation locations={locations}/>
        <HomepageProcess/>
        <HomeFAQ/>
        <HomepageTestimonials/>
    </main>;
}
