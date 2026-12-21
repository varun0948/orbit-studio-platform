import {ArrowRight, Mail, Phone} from 'lucide-react';
import {Link} from 'react-router';
import {receptionPhoto} from '../assets/workspaces/photos.js';
import PageIntro from '../component/PageIntro.jsx';
import {useAuth} from '../context/authContext.js';
import useWebsiteSettings from '../hooks/useWebsiteSettings.js';
import {websiteDefaults} from '../lib/websiteSettings.js';

function ContactCard({Icon, title, value, href}) {
    return <article className="surface-card p-6 sm:p-8">
        <span className="grid size-12 place-items-center rounded-full bg-sage-light text-forest">
            <Icon size={23} aria-hidden="true"/>
        </span>
        <h2 className="mt-5 font-display text-3xl">{title}</h2>
        <a className="home-text-link mt-4 max-w-full break-all" href={href}>
            {value} <ArrowRight className="shrink-0" size={17} aria-hidden="true"/>
        </a>
    </article>;
}

export default function ContactUs() {
    const {portal, status} = useAuth();
    const settings = useWebsiteSettings() ?? websiteDefaults;
    const email = settings.contactEmail;
    const phone = settings.contactPhone;
    const signedIn = status === 'authenticated';

    return <main id="main-content" className="pb-20">
        <PageIntro
            variant="locations"
            photo={receptionPhoto}
            eyebrow="Orbit Studio"
            title="Contact us"
            description="Get in touch about a booking, a listing, or your account."
        />
        <div className="page-wrap py-12 sm:py-16">
            {email || phone ? <section className="grid gap-5 sm:grid-cols-2" aria-label="Contact details">
                {email && <ContactCard
                    Icon={Mail} title="Email us" value={email}
                    href={'mailto:' + encodeURIComponent(email).replaceAll('%40', '@')}
                />}
                {phone && <ContactCard Icon={Phone} title="Call us" value={phone} href={'tel:' + phone}/>}
            </section> : <p className="surface-card p-6 text-ink/70">Contact details are currently unavailable.</p>}
            {signedIn && portal === 'member' && <Link className="button-secondary mt-6" to="/account/support">
                Open a support request <ArrowRight size={17} aria-hidden="true"/>
            </Link>}
            {signedIn && portal === 'admin' && <Link className="button-secondary mt-6" to="/admin/support">
                Open support inbox <ArrowRight size={17} aria-hidden="true"/>
            </Link>}
        </div>
    </main>;
}
