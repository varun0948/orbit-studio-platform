import {useRef} from 'react';
import {Link} from 'react-router';
import {useAuth} from '../context/authContext.js';
import SpaceGallery from '../component/SpaceGallery.jsx';
import PageIntro from '../component/PageIntro.jsx';
import {focusPhoto} from '../assets/workspaces/photos.js';
import useScrollReveal from '../hooks/useScrollReveal.js';
import '../App.css';

export default function Gallery() {
    const {portal} = useAuth();
    const root = useRef(null);
    useScrollReveal(root);
    return (
        <main id="main-content" className="home-page" ref={root}>
            <PageIntro
                variant="gallery"
                photo={focusPhoto}
                eyebrow="A look inside"
                title={<>A little inspiration.<br/>A lot of possibility.</>}
                description="Explore the settings behind a better workday. Find the balance of focus, conversation, and comfort that feels like you."
            />
            <section className="page-wrap gallery-page-content" aria-label="Workspace inspiration gallery"><SpaceGallery/></section>
            {portal !== 'owner' && <section className="page-wrap gallery-outro">
                <h2 className="home-heading">Found your kind of space?</h2>
                <Link className="button-primary" to="/workspaces">Explore available workspaces</Link>
            </section>}
        </main>
    );
}
