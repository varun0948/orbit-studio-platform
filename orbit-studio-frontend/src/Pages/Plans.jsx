import {ArrowUpRight} from 'lucide-react';
import {Link} from 'react-router';
import {useAuth} from '../context/authContext.js';
import {lobbyPhoto} from '../assets/workspaces/homepagePhotos.js';
import {workspacePlans} from './workspacePlans.js';
import './Plans.css';

export default function Plans() {
    const {portal} = useAuth();
    const planPath = portal === 'owner' ? '/owner/plans' : '/plans';
    return (
        <main id="main-content" className="plans-page plans-overview">
            <figure className="plans-banner">
                <img
                    src={lobbyPhoto.src} srcSet={lobbyPhoto.srcSet} sizes="100vw"
                    width={lobbyPhoto.width} height={lobbyPhoto.height} alt={lobbyPhoto.alt}
                    fetchPriority="high" decoding="async"
                />
            </figure>
            <section className="plans-index" aria-labelledby="plans-title">
                <div className="plans-intro">
                    <h1 id="plans-title">Plans we offer</h1>
                    <p>Find room to focus, meet, or work together in Ahmedabad.</p>
                </div>
                <ul className="plans-grid" role="list">
                    {workspacePlans.map(plan => (
                        <li key={plan.id}>
                            <Link
                                className="plans-grid-card" to={planPath + "/" + plan.id}
                                aria-labelledby={`plan-action-${plan.id} plans-grid-card-${plan.id}`}
                                aria-describedby={`plan-summary-${plan.id}`}
                            >
                                <div className="plans-grid-card-photo">
                                    <img
                                        src={plan.photo.src} srcSet={plan.photo.srcSet}
                                        sizes="(min-width: 70rem) 18rem, (min-width: 40rem) 45vw, calc(100vw - 3rem)"
                                        width={plan.photo.width} height={plan.photo.height} alt=""
                                        loading="lazy" decoding="async"
                                    />
                                </div>
                                <div className="plans-grid-card-content">
                                    <h2 id={`plans-grid-card-${plan.id}`}>{plan.title}</h2>
                                    <p id={`plan-summary-${plan.id}`}>{plan.summary}</p>
                                    <span id={`plan-action-${plan.id}`} className="plans-grid-card-action">View plan <ArrowUpRight size={19} aria-hidden="true"/></span>
                                </div>
                            </Link>
                        </li>
                    ))}
                </ul>
                {/*<p className="plans-photo-note">Images illustrate workspace styles. See individual listings for photos, amenities, and current availability.</p>*/}
            </section>
        </main>
    );
}
