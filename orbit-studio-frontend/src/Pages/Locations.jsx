import {ArrowRight, MapPinned} from 'lucide-react';
import {Link} from 'react-router';
import PageIntro from '../component/PageIntro.jsx';
import {receptionPhoto} from '../assets/workspaces/photos.js';
import {launchLocations, workspaceLocationPath} from '../lib/workspaceLocations.js';

export default function Locations() {
    return (
        <main id="main-content" className="pb-20">
            <PageIntro
                variant="locations"
                photo={receptionPhoto}
                eyebrow="Locations"
                title="Work closer to where life happens."
                description="Browse workspaces by neighbourhood in Ahmedabad, Delhi, and Bengaluru."
            />
            <div className="page-wrap py-14">
                <section className="grid gap-5 md:grid-cols-2 xl:grid-cols-3" aria-label="Workspace locations">
                    {launchLocations.map(location => (
                        <article key={location.id} className="surface-card p-6">
                            <span className="grid size-12 place-items-center rounded-full bg-sage-light text-forest">
                                <MapPinned size={23} aria-hidden="true"/>
                            </span>
                            <h2 className="mt-6 font-display text-4xl">{location.city}</h2>
                            <Link
                                className="mt-5 inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-2 text-sm font-bold text-forest no-underline hover:border-forest"
                                to={workspaceLocationPath(location)}
                            >
                                {location.locality} <ArrowRight size={14} aria-hidden="true"/>
                            </Link>
                        </article>
                    ))}
                </section>
                <section className="mt-6 flex items-start gap-4 rounded-2xl border border-line bg-sage-light p-6 sm:items-center sm:gap-5 sm:px-8"
                    aria-labelledby="gandhinagar-heading">
                    <span className="grid size-12 shrink-0 place-items-center rounded-full bg-white text-forest">
                        <MapPinned size={23} aria-hidden="true"/>
                    </span>
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <h2 id="gandhinagar-heading" className="font-display text-3xl text-forest-dark">Gandhinagar</h2>
                            <span className="rounded-full border border-line bg-white px-3 py-1 text-xs font-bold text-forest">Coming soon</span>
                        </div>
                        <p className="mt-2 leading-relaxed text-forest-dark">Orbit Studio is bringing flexible workspaces to Gandhinagar.</p>
                    </div>
                </section>
            </div>
        </main>
    );
}
