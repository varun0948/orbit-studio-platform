import {useRef} from 'react';
import {RefreshCw} from 'lucide-react';
import PageIntro from '../component/PageIntro.jsx';
import FacilitiesNavigation from '../component/FacilitiesNavigation.jsx';
import {AmenityIcon} from '../component/FacilityIcons.jsx';
import {loungePhoto} from '../assets/workspaces/photos.js';
import usePublicCollection from '../hooks/usePublicCollection.js';
import useScrollReveal from '../hooks/useScrollReveal.js';
import {groupAmenities} from '../lib/facilities.js';
import '../App.css';

function AmenityCard({amenity, index}) {
    return (
        <article className="facility-card" data-reveal="facility-card"
            style={{'--reveal-delay': (index % 6 * 65) + 'ms'}}>
            <span className="facility-illustration"><AmenityIcon slug={amenity.slug} size={34}/></span>
            <h3>{amenity.name}</h3>
        </article>
    );
}

export default function Amenities() {
    const root = useRef(null);
    useScrollReveal(root);
    const {status, data, error, retry} = usePublicCollection('/api/amenities', 'Unable to load workspace amenities.');

    return (
        <main id="main-content" className="home-page amenities-page" ref={root}>
            <PageIntro
                variant="amenities"
                photo={loungePhoto}
                eyebrow="Amenities"
                title="Everything your workday needs."
                description="Explore everyday facilities, private office extras, and optional support. Availability varies by workspace."
            />
            <FacilitiesNavigation/>
            <div className="page-wrap amenities-section" aria-busy={status === 'loading'}>
                {status === 'error' && (
                    <div className="surface-card facilities-filter-message" role="alert">
                        <p>{error}</p>
                        <button className="button-secondary" type="button" onClick={retry}>
                            <RefreshCw size={17} aria-hidden="true"/> Retry loading amenities
                        </button>
                    </div>
                )}
                <div className="amenity-groups">
                    {groupAmenities(data).map(group => (
                        <section key={group.id} className="amenity-group" aria-labelledby={'amenity-' + group.id}>
                            <div className="amenity-group-heading" data-reveal>
                                <h2 id={'amenity-' + group.id}>{group.title}</h2>
                                <p>{group.description}</p>
                            </div>
                            <div className="facility-card-grid">
                                {group.items.map((amenity, index) => <AmenityCard key={amenity.slug} amenity={amenity} index={index}/>)}
                            </div>
                        </section>
                    ))}
                </div>
            </div>
        </main>
    );
}
