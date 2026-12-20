import {useId, useState} from 'react';
import {ArrowRight, CalendarDays, Check, CircleHelp, DoorOpen, MapPin, MessageSquare, Search, UsersRound} from 'lucide-react';
import {Link, useNavigate} from 'react-router';
import {focusPhoto, receptionPhoto, workspacePhotos} from '../assets/workspaces/photos.js';
import usePublicCollection from '../hooks/usePublicCollection.js';
import {brandName} from '../lib/siteDetails.js';
import WorkspaceCard from './WorkspaceCard.jsx';
import SpaceGallery from './SpaceGallery.jsx';
import FAQAccordion from './FAQAccordion.jsx';

export function CollectionMessage({collection, emptyTitle, children}) {
    if (collection.status === 'loading') return <p className="collection-message" role="status">Finding your next workspace…</p>;
    if (collection.status === 'error') return <div className="collection-message" role="alert"><p>{collection.error}</p><button className="button-secondary" type="button" onClick={collection.retry}>Try again</button></div>;
    if (!collection.data.length) return <div className="collection-message"><DoorOpen size={30} strokeWidth={1.4} aria-hidden="true"/><h3>{emptyTitle}</h3><p>New spaces will appear here as they become available. Explore the catalog for the latest listings.</p><Link className="home-text-link" to="/workspaces">Open the catalog</Link></div>;
    return children;
}

export function HomeStory() {
    return <section id="about" className="page-wrap home-section home-story" aria-labelledby="story-heading">
        <div className="story-copy" data-reveal><p className="eyebrow">More than a place to plug in</p><h2 id="story-heading" className="home-heading">Good work starts with feeling at home.</h2><p className="home-body">Some days call for a quiet corner. Others need a room full of ideas. {brandName} brings the choices together, so you can find a setting that works for the way you work.</p><p className="home-body">Compare real spaces, understand the details, and talk to the people behind them before you decide.</p><Link className="home-text-link" to="/request-tour">Let’s find your fit <ArrowRight size={18} aria-hidden="true"/></Link></div>
        <figure className="story-photo photo-reveal" data-reveal="photo"><img src={receptionPhoto.src} srcSet={receptionPhoto.srcSet} sizes="(min-width: 1024px) 620px, 100vw" alt={receptionPhoto.alt} width="1200" height="800" loading="lazy" decoding="async"/><figcaption>A considered welcome. A clearer start.</figcaption></figure>
    </section>;
}

export function FeaturedSpaces() {
    const collection = usePublicCollection('/api/workspaces?sort=newest&page=1&pageSize=3', 'We couldn’t load the latest spaces. Please try again.');
    return <section className="page-wrap home-section" aria-labelledby="featured-heading">
        <div className="home-section-heading" data-reveal><div><p className="eyebrow">Your next chapter</p><h2 id="featured-heading" className="home-heading">Fresh spaces.<br/>New possibilities.</h2></div><Link className="home-text-link" to="/workspaces?sort=newest">See all available spaces <ArrowRight size={18} aria-hidden="true"/></Link></div>
        <div aria-busy={collection.status === 'loading'}><CollectionMessage collection={collection} emptyTitle="Good spaces are worth finding."><div className="featured-grid">{collection.data.map((workspace, index) => <div key={workspace.id} data-reveal style={{'--reveal-delay': `${index * 75}ms`}}><WorkspaceCard workspace={workspace} headingLevel={3}/></div>)}</div></CollectionMessage></div>
    </section>;
}

const plans = {
    shared_desk: {label: 'Shared desks', title: 'Your desk. Your kind of day.', copy: 'For independent thinkers and small teams who like a little energy around them.', points: ['Seats for the people joining you', 'Shared surroundings, your own focus', 'Hourly rates priced per seat'], icon: UsersRound},
    private_cabin: {label: 'Private cabins', title: 'A little privacy goes a long way.', copy: 'A home base for focused teams, sensitive conversations, and a rhythm of your own.', points: ['A dedicated, enclosed setting', 'Compare capacity for the whole team', 'Hourly rates for the workspace'], icon: DoorOpen},
    meeting_room: {label: 'Meeting rooms', title: 'Make room for the big idea.', copy: 'A purpose-built setting for workshops, client catch-ups, and conversations that matter.', points: ['A room for the people in the conversation', 'Review equipment before you arrive', 'Hourly rates for the workspace'], icon: MessageSquare},
};

export function PlanComparison() {
    const [type, setType] = useState('shared_desk');
    const id = useId();
    const plan = plans[type];
    const collection = usePublicCollection(`/api/workspaces?type=${type}&partySize=1&sort=budget_asc&page=1&pageSize=1`, 'Current rates are unavailable. You can still browse this workspace type.');
    const price = collection.data[0];
    const Icon = plan.icon;
    return <section id="plans" className="home-section home-plan-band" aria-labelledby={`${id}-heading`}><div className="page-wrap">
        <div className="home-section-heading" data-reveal><div><p className="eyebrow">Plans we offer</p><h2 id={`${id}-heading`} className="home-heading">Different workdays.<br/>Thoughtful choices.</h2></div><div className="section-aside"><p className="home-body">Hover, focus, or tap a plan to compare. Find the setting that feels like your kind of day.</p><Link className="home-text-link" to="/workspaces">Browse all spaces</Link></div></div>
        <fieldset className="plan-selector" data-reveal><legend className="sr-only">Compare workspace types</legend>
            <div className="plan-cards">{Object.entries(plans).map(([value, item]) => {
                const photo = workspacePhotos[value];
                const CardIcon = item.icon;
                return <article key={value} className={`plan-card${type === value ? ' is-active' : ''}`} onPointerEnter={event => {if (event.pointerType === 'mouse' && window.matchMedia('(hover: hover) and (pointer: fine)').matches) setType(value);}} onFocusCapture={() => setType(value)}>
                    <div className="plan-card-image"><img src={photo.src} srcSet={photo.srcSet} sizes="(min-width: 1024px) 400px, 100vw" width={photo.width} height={photo.height} alt={photo.alt} loading="lazy" decoding="async"/></div>
                    <div className="plan-card-content"><span className="plan-card-icon"><CardIcon size={25} strokeWidth={1.5} aria-hidden="true"/></span><h3>{item.label}</h3><p>{item.copy}</p>
                        <div className="plan-card-actions"><label className="plan-choice"><input type="radio" name={`${id}-workspace-plan`} value={value} checked={type === value} onChange={() => setType(value)} aria-label={`Compare ${item.label.toLowerCase()}`} aria-controls={`${id}-summary`}/><span>{type === value ? 'Selected plan' : 'Compare plan'}</span></label><Link to={`/workspaces?type=${value}`}>View spaces</Link></div>
                    </div>
                </article>;
            })}</div>
        </fieldset>
        <div className="plan-comparison-summary" id={`${id}-summary`}>
            <div className="plan-summary-copy"><p className="plan-summary-label"><Icon size={21} strokeWidth={1.5} aria-hidden="true"/>{plan.label}</p><h3>{plan.title}</h3><ul>{plan.points.map(point => <li key={point}><Check size={17} aria-hidden="true"/>{point}</li>)}</ul></div>
            <div className="plan-summary-booking"><div className="plan-rate" aria-live="polite" aria-busy={collection.status === 'loading'}>{collection.status === 'loading' ? <p>Checking current rates…</p> : collection.status === 'error' ? <><p>{collection.error}</p><button className="home-text-link" type="button" onClick={collection.retry}>Retry rates</button></> : price ? <><p>Published rates from <strong>{new Intl.NumberFormat('en-IN', {style: 'currency', currency: price.currency, maximumFractionDigits: 0}).format(price.priceMinor / 100)}</strong> / {price.pricePer === 'seat' ? 'seat / hour' : 'workspace / hour'}</p><small>Lowest current listing rate. Dates and availability apply.</small></> : <p>Rates appear when this workspace type is available.</p>}</div><Link className="button-primary" to={`/workspaces?type=${type}`}>Explore {plan.label.toLowerCase()}</Link></div>
        </div>
    </div></section>;
}

export function LocationPreview() {
    const collection = usePublicCollection('/api/workspaces/locations', 'We couldn’t load locations. Please try again.');
    const navigate = useNavigate();
    return <section className="page-wrap home-section home-location" aria-labelledby="location-heading">
        <div className="location-intro" data-reveal><p className="eyebrow">A better everyday</p><h2 id="location-heading" className="home-heading">Less commute.<br/>More possibility.</h2><p className="home-body">Make your next workspace part of your neighbourhood. Explore the cities and localities where spaces are available.</p><form className="location-search" onSubmit={event => {event.preventDefault(); const city = String(new FormData(event.currentTarget).get('city') ?? '').trim(); navigate(`/workspaces${city ? `?city=${encodeURIComponent(city)}` : ''}`);}}><label className="field-label" htmlFor="location-city">Where would you like to work?</label><div><input id="location-city" className="field-control" name="city" placeholder="Enter a city" type="search"/><button className="button-primary" type="submit" aria-label="Find workspaces in this city"><Search size={20} aria-hidden="true"/></button></div></form></div>
        <div className="location-cities" aria-busy={collection.status === 'loading'}><CollectionMessage collection={collection} emptyTitle="Your next neighbourhood is on its way.">{collection.data.slice(0, 4).map(location => <Link className="location-row" key={location.city} to={`/workspaces?city=${encodeURIComponent(location.city)}`}><MapPin size={22} strokeWidth={1.5} aria-hidden="true"/><span><strong>{location.city}</strong><small>{location.localities.slice(0, 3).map(locality => locality.name).join(' · ')}</small></span><ArrowRight size={20} aria-hidden="true"/></Link>)}</CollectionMessage><Link className="home-text-link" to="/locations">Explore all locations <ArrowRight size={17} aria-hidden="true"/></Link></div>
    </section>;
}

export function HomeGallery() {
    return <section className="page-wrap home-section" aria-labelledby="home-gallery-heading"><div className="home-section-heading" data-reveal><div><p className="eyebrow">Picture your workday</p><h2 id="home-gallery-heading" className="home-heading">Places to focus.<br/>Room to feel inspired.</h2></div><Link className="home-text-link" to="/gallery">Explore the gallery <ArrowRight size={18} aria-hidden="true"/></Link></div><SpaceGallery preview/></section>;
}

const steps = [
    {number: '01', icon: Search, title: 'Find your setting', copy: 'Search by city and team size. Compare the space, facilities, and published hourly rate.'},
    {number: '02', icon: CalendarDays, title: 'Plan a first look', copy: 'Choose a space, share what you need, and send a tour request or a question to the owner.'},
    {number: '03', icon: MessageSquare, title: 'Make it a conversation', copy: 'Follow your request in your account. Review the owner’s response and agree on a visit.'},
];
export function HowItWorks() {
    return <section id="how-it-works" className="home-section home-process" aria-labelledby="process-heading"><div className="page-wrap"><div className="home-section-heading" data-reveal><div><p className="eyebrow">A considered next step</p><h2 id="process-heading" className="home-heading">From a first look<br/>to a better workday.</h2></div><Link className="button-secondary" to="/request-tour">Plan your visit <ArrowRight size={17} aria-hidden="true"/></Link></div><ol className="process-steps">{steps.map(({number, icon: Icon, title, copy}, index) => <li key={number} data-reveal style={{'--reveal-delay': `${index * 80}ms`}}><div className="process-step-top"><Icon size={28} strokeWidth={1.4} aria-hidden="true"/><span aria-hidden="true">{number}</span></div><h3>{title}</h3><p>{copy}</p></li>)}</ol></div></section>;
}

const defaultQuestions = [
    {question: 'Which workspace is right for me?', answer: <>Shared desks suit individual work and small groups. A private cabin offers an enclosed setting for your team. Meeting rooms bring people together for a specific conversation. Use the comparison above, then check capacity and facilities on each listing.</>},
    {question: 'How are spaces priced?', answer: <>Published rates are hourly and shown in INR. Shared desks are priced per seat; cabins and meeting rooms are priced per workspace. Review the individual listing for its current rate.</>},
    {question: 'Can I see a space before deciding?', answer: <>Yes. <Link to="/request-tour">Request a tour</Link> of a published space and optionally suggest a time. The owner can reply and propose a visit. A tour request does not reserve the workspace.</>},
    {question: 'Do I need an account to explore?', answer: <>You can browse spaces, amenities, and locations without signing in. Sign in when you’re ready to send a request, so the owner’s response stays connected to your account.</>},
    {question: 'What happens after I send a request?', answer: <>Your request appears in your account. Check there for the owner’s reply or a proposed visit time. You can accept or decline a proposal, or close the request when you no longer need it.</>},
    {question: 'Can I list my own workspace?', answer: <>Yes. <Link to="/become-an-owner">Apply to become a space owner</Link>. Owner applications and listings are reviewed before a space is made public.</>},
];
export function HomeFAQ({questions = defaultQuestions}) {
    if (!questions.length) return null;
    return <section id="faq" className="page-wrap home-section home-faq" aria-labelledby="faq-heading"><div data-reveal><CircleHelp size={30} strokeWidth={1.4} aria-hidden="true"/><p className="eyebrow">A little clarity</p><h2 id="faq-heading" className="home-heading">Good questions.<br/>Clear answers.</h2><p className="home-body">Something more specific?<br/>Ask the owner about a space you love.</p><Link className="home-text-link" to="/request-tour?type=general">Ask a workspace question <ArrowRight size={17} aria-hidden="true"/></Link></div><FAQAccordion questions={questions}/></section>;
}

export function TourInvitation() {
    return <section className="home-section home-tour" aria-labelledby="tour-heading"><div className="page-wrap tour-layout"><div className="tour-copy" data-reveal><p className="eyebrow">Come for a look. Stay for the feeling.</p><h2 id="tour-heading" className="home-heading">Your best workday<br/>could start here.</h2><p className="home-body">A photograph is a good beginning. A visit tells you the rest. Meet the people, see the space, and find out if it feels right.</p><Link className="button-primary" to="/request-tour">Request a tour <ArrowRight size={18} aria-hidden="true"/></Link><p className="tour-note">A conversation first. No commitment to book.</p></div><div className="tour-photo" data-reveal><img src={focusPhoto.src} srcSet={focusPhoto.srcSet} sizes="(min-width: 1024px) 560px, 100vw" alt={focusPhoto.alt} width="1000" height="750" loading="lazy" decoding="async"/></div></div></section>;
}
