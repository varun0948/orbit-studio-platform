import {useRef} from 'react';
import {Link} from 'react-router';
import {workspacePhotos} from '../assets/workspaces/photos.js';
import PageIntro from '../component/PageIntro.jsx';
import FacilitiesNavigation from '../component/FacilitiesNavigation.jsx';
import {PerkIcon} from '../component/FacilityIcons.jsx';
import useScrollReveal from '../hooks/useScrollReveal.js';
import {perkGroups} from '../lib/facilities.js';
import '../App.css';

export default function Perks() {
    const root = useRef(null);
    useScrollReveal(root);

    return <main id="main-content" className="home-page perks-page" ref={root}>
        <PageIntro variant="perks" photo={workspacePhotos.meeting_room} eyebrow="Perks"
            title="More room for what matters."
            description="See what a flexible workspace can offer, from a ready-to-use desk to an easier commute."/>
        <FacilitiesNavigation/>
        <div className="page-wrap perks-section">
            {perkGroups.map(group => (
                <section key={group.id} className="perk-group" aria-labelledby={'perk-' + group.id}>
                    <div className="amenity-group-heading" data-reveal>
                        <h2 id={'perk-' + group.id}>{group.title}</h2>
                        <p>{group.description}</p>
                    </div>
                    <div className="facility-card-grid">
                        {group.items.map((item, index) => (
                            <article key={item.id} className="facility-card" data-reveal="facility-card"
                                style={{'--reveal-delay': (index % 6 * 65) + 'ms'}}>
                                <span className="facility-illustration"><PerkIcon name={item.icon} size={34}/></span>
                                <h3>{item.title}</h3>
                                <p>{item.description}</p>
                                {item.link && <Link className="facility-card-action" to={item.link}>{item.action}</Link>}
                            </article>
                        ))}
                    </div>
                </section>
            ))}
        </div>
        <section className="perks-invitation">
            <div className="page-wrap">
                <div>
                    <p className="eyebrow">Your next workday starts here</p>
                    <h2 className="home-heading">Find the space that feels like you.</h2>
                </div>
                <Link className="button-primary" to="/workspaces">Find a workspace</Link>
            </div>
        </section>
    </main>;
}
