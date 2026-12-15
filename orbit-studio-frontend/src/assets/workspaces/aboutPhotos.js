import receptionLarge from './about-reception-script-1536.webp';
import receptionSmall from './about-reception-script-720.webp';
import corridorLarge from './about-corridor-960.webp';
import corridorSmall from './about-corridor-560.webp';
import visionLarge from './about-vision-1440.webp';
import visionSmall from './about-vision-768.webp';

export const aboutReceptionPhoto = {
    src: receptionLarge,
    srcSet: `${receptionSmall} 720w, ${receptionLarge} 1536w`,
    width: 1536,
    height: 1024,
    alt: 'Illustration of the reception with a cursive Orbit Studio sign and the tagline “Work, your way.”',
};

export const aboutCorridorPhoto = {
    src: corridorLarge,
    srcSet: `${corridorSmall} 560w, ${corridorLarge} 960w`,
    width: 960,
    height: 1200,
    alt: 'Illustration of a coworking corridor lined with glass offices and a planted wall.',
};

export const aboutVisionPhoto = {
    src: visionLarge,
    srcSet: `${visionSmall} 768w, ${visionLarge} 1440w`,
    width: 1440,
    height: 960,
    alt: 'Illustration of four people working at shared desks by the windows.',
};
