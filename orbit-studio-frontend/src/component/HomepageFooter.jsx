import {Building2, CalendarDays, Globe, Mail, MapPin, MessageSquare, Phone} from 'lucide-react';
import {Link, useLocation} from 'react-router';
import {brandName, siteDetails} from '../lib/siteDetails.js';
import {launchLocations} from '../lib/workspaceLocations.js';
import '../App.css';

const groups = [
    {title: 'Navigation', links: [['/', 'Home'], ['/about-us', 'About us'], ['/plans', 'Plans we offer'], ['/locations', 'Locations'], ['/gallery', 'Gallery'], ['/#how-it-works', 'How it works'], ['/#testimonials', 'Client testimonials'], ['/request-tour?type=general', 'Contact us'], ['/policies', 'Policies']]},
    {title: 'Plans', links: [['/plans/shared-desks', 'Shared desks'], ['/plans/private-cabins', 'Private cabins'], ['/plans/teams', 'Team workspaces'], ['/plans/quiet', 'Quiet workspaces'], ['/plans/meeting-rooms', 'Meeting rooms'], ['/plans/workshops', 'Workshop rooms'], ...launchLocations.map(({id, locality}) => ['/plans/' + id, locality + ' spaces'])]},
    {title: 'Services', links: [['/workspaces', 'Find a workspace'], ['/request-tour', 'Book a tour'], ['/become-an-owner', 'List your workspace'], ['/perks', 'Perks'], ['/amenities', 'Amenities'], ['/account', 'Your account'], ['/login', 'Sign in'], ['/register', 'Create an account']]},
];
const currentYear = new Date().getFullYear();

function scrollToTop(event) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    requestAnimationFrame(() => window.scrollTo({top: 0}));
}

export default function HomepageFooter({settings}) {
    const location = useLocation();
    const email = settings?.contactEmail ?? siteDetails.email;
    const phone = settings?.contactPhone ?? siteDetails.phone;
    const website = siteDetails.website ? siteDetails.website.startsWith('https://') || siteDetails.website.startsWith('http://') ? siteDetails.website : `https://${siteDetails.website}` : '';
    const isCurrent = to => to.includes('#') ? location.pathname + location.hash === to : location.pathname === to;
    return <footer id="site-footer" className="ref-footer">
        <div className="ref-footer-inner">
            <div className="ref-footer-brand">
                <Link to="/" className="ref-footer-wordmark" aria-label={brandName + ' home'}><Building2 size={27} strokeWidth={1.6} aria-hidden="true"/><span className="ref-footer-link-label">{brandName}</span></Link>
                <p>Shared desks, private cabins, and meeting rooms in Ahmedabad.</p>
                <div className="ref-footer-contact-grid">
                    <div><h2>Contact us</h2>
                        {email ? <a className="ref-footer-contact" href={'mailto:' + encodeURIComponent(email).replaceAll('%40', '@')}><Mail size={17} aria-hidden="true"/><span className="ref-footer-link-label">{email}</span></a> : <Link className="ref-footer-contact" to="/request-tour?type=general"><Mail size={17} aria-hidden="true"/><span className="ref-footer-link-label">Send an inquiry</span></Link>}
                        {phone ? <a className="ref-footer-contact" href={`tel:${phone.replace(/[\s()-]/g, '')}`}><Phone size={17} aria-hidden="true"/><span className="ref-footer-link-label">{phone}</span></a> : <Link className="ref-footer-contact" to="/request-tour"><CalendarDays size={17} aria-hidden="true"/><span className="ref-footer-link-label">Book a tour</span></Link>}
                    </div>
                    <div><h2>Website</h2>{website ? <a className="ref-footer-contact" href={website}><Globe size={17} aria-hidden="true"/><span className="ref-footer-link-label">{siteDetails.website.replace(/^https?:\/\//, '').replace(/\/$/, '')}</span></a> : <Link className="ref-footer-contact" to="/"><Globe size={17} aria-hidden="true"/><span className="ref-footer-link-label">Explore {brandName}</span></Link>}</div>
                </div>
                <div className="ref-footer-address"><h2>{siteDetails.headOffice.length ? 'Head office address' : 'Workspace locations'}</h2>
                    <div className="ref-footer-address-row"><Building2 size={18} aria-hidden="true"/>{siteDetails.headOffice.length ? <address>{siteDetails.headOffice.map((line, index) => <span key={index}>{line}</span>)}</address> : <div><p>{launchLocations.map(({id, city, locality}) => <span className="block" key={id}>{locality}, {city}</span>)}</p><Link to="/locations"><span className="ref-footer-link-label">Explore workspace locations</span></Link></div>}</div>
                </div>
            </div>
            <nav className="ref-footer-navigation" aria-label="Footer navigation">{groups.map(group => <div className="ref-footer-group" key={group.title}><h2>{group.title}</h2>{group.links.map(([to, text]) => <Link key={to} to={to} aria-current={isCurrent(to) ? 'page' : undefined}><span className="ref-footer-link-label">{text}</span></Link>)}</div>)}</nav>
        </div>
        <div className="ref-footer-bottom">
            <div className="ref-footer-shortcuts" role="group" aria-label="Quick contact and location links"><Link to="/request-tour" aria-label="Book a tour"><CalendarDays size={16} aria-hidden="true"/></Link><Link to="/locations" aria-label="Explore locations"><MapPin size={16} aria-hidden="true"/></Link><Link to="/request-tour?type=general" aria-label="Send an inquiry"><MessageSquare size={16} aria-hidden="true"/></Link></div>
            <div className="ref-footer-copyright"><p>Copyright © {currentYear} <strong>{brandName}</strong>. All rights reserved.</p><p>Work, your way.</p></div>
            <a className="ref-footer-top" href="#top" onClick={scrollToTop}><span className="ref-footer-link-label">Back to top</span></a>
        </div>
    </footer>;
}
