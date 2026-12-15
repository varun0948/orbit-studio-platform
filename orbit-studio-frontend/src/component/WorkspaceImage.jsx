import {useState} from 'react';
import {workspacePhotos} from '../assets/workspaces/photos.js';

export default function WorkspaceImage({image, type, detail = false}) {
    const [failedUrl, setFailedUrl] = useState(null);
    const showListingPhoto = Boolean(image?.url && image.url !== failedUrl);
    const illustration = workspacePhotos[type] ?? workspacePhotos.shared_desk;

    return (
        <figure className={`workspace-image${detail ? ' workspace-image-detail' : ''}`}>
            <img
                src={showListingPhoto ? image.url : illustration.src}
                srcSet={showListingPhoto ? undefined : illustration.srcSet}
                sizes={detail ? '(min-width: 1280px) 1200px, 100vw' : '(min-width: 1280px) 380px, (min-width: 640px) 46vw, 100vw'}
                alt={showListingPhoto ? image.alt || 'Workspace interior' : illustration.alt}
                width="800"
                height="600"
                loading={detail ? 'eager' : 'lazy'}
                decoding="async"
                onError={showListingPhoto ? () => setFailedUrl(image.url) : undefined}
            />
            {!showListingPhoto && <figcaption>Illustrative workspace image</figcaption>}
        </figure>
    );
}
