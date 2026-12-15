import {Link} from 'react-router';
import {loungePhoto, workspacePhotos} from '../assets/workspaces/photos.js';
import {brandName} from '../lib/siteDetails.js';

const showcaseContent = {
    login: {
        photo: loungePhoto,
        inset: workspacePhotos.meeting_room,
        insetLabel: 'Room for your next big idea',
        eyebrow: 'Work, your way',
        opening: 'A good day',
        middle: 'starts with',
        emphasis: 'the right space.',
        description: 'A quiet corner. A room for your team. A place to turn your plans into something real.',
    },
    owner: {
        photo: workspacePhotos.private_cabin,
        inset: workspacePhotos.shared_desk,
        insetLabel: 'Ready for the next workday',
        eyebrow: 'For workspace owners',
        opening: 'Good workdays',
        middle: 'start with',
        emphasis: 'a good host.',
        description: 'Keep listings, availability, and booking requests in one place.',
    },
    register: {
        photo: workspacePhotos.shared_desk,
        inset: workspacePhotos.private_cabin,
        insetLabel: 'A little space to call your own',
        eyebrow: 'Make room for what comes next',
        opening: 'Your ideas.',
        middle: 'Your people.',
        emphasis: 'Your next space.',
        description: 'Find a place to focus, connect with your team, and give your next chapter room to grow.',
    },
};

export default function AuthShowcase({variant}) {
    const content = showcaseContent[variant];

    return (
        <aside className={`auth-showcase auth-showcase-${variant}`} aria-label={'Discover ' + brandName}>
            <img
                className="auth-showcase-image"
                src={content.photo.src}
                srcSet={content.photo.srcSet}
                sizes="(min-width: 1280px) 640px, (min-width: 1024px) 54vw, 100vw"
                alt={content.photo.alt}
                width="1200"
                height="900"
                fetchPriority="high"
            />

            <div className="auth-showcase-top">
                <Link className="auth-back" to="/">Back home</Link>
                <span className="auth-showcase-wordmark">{brandName}</span>
            </div>

            <figure className="auth-photo-inset">
                <img
                    src={content.inset.src}
                    srcSet={content.inset.srcSet}
                    sizes="200px"
                    alt={content.inset.alt}
                    width="800"
                    height="600"
                    loading="lazy"
                    decoding="async"
                />
                <figcaption>{content.insetLabel}</figcaption>
            </figure>

            <div className="auth-showcase-copy">
                <p className="auth-showcase-eyebrow">{content.eyebrow}</p>
                <p className="auth-editorial-title">
                    <span>{content.opening}</span>
                    <span>{content.middle}</span>
                    <span className="auth-title-accent">{content.emphasis}</span>
                </p>
                <p className="auth-showcase-description">{content.description}</p>
                <div className="auth-showcase-bottom">
                    <span>Private cabins</span>
                    <span>Shared desks</span>
                    <span>Meeting rooms</span>
                </div>
            </div>
        </aside>
    );
}
