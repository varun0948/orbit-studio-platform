import {useId} from 'react';

export default function PageIntro({eyebrow, title, description, photo, variant}) {
    const titleId = useId();

    return (
        <section className={`page-photo-intro page-photo-intro-${variant}`} aria-labelledby={titleId}>
            <div className="page-photo-intro-media">
                <img
                    src={photo.src}
                    srcSet={photo.srcSet}
                    sizes="100vw"
                    alt={photo.alt}
                    width={photo.width}
                    height={photo.height}
                    fetchPriority="high"
                    decoding="async"
                />
            </div>
            <div className="page-wrap page-photo-intro-inner">
                <div className="page-photo-intro-copy page-intro-motion">
                    <p className="eyebrow">{eyebrow}</p>
                    <h1 id={titleId}>{title}</h1>
                    <p className="page-photo-intro-description">{description}</p>
                </div>
            </div>
        </section>
    );
}
