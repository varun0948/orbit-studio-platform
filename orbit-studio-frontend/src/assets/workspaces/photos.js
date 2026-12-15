import heroLarge from './coworking-hero-1600.webp';
import heroSmall from './coworking-hero-960.webp';
import cabinLarge from './private-cabin-800.webp';
import cabinSmall from './private-cabin-480.webp';
import desksLarge from './shared-desks-800.webp';
import desksSmall from './shared-desks-480.webp';
import meetingLarge from './meeting-room-800.webp';
import meetingSmall from './meeting-room-480.webp';
import loungeLarge from './coworking-lounge-1200.webp';
import loungeSmall from './coworking-lounge-760.webp';
import receptionLarge from './coworking-reception-script-1536.webp';
import receptionSmall from './coworking-reception-script-760.webp';
import focusLarge from './focus-corner-1000.webp';
import focusSmall from './focus-corner-600.webp';

export const receptionPhoto = {
    width: 1536,
    height: 1024,
    src: receptionLarge,
    srcSet: `${receptionSmall} 760w, ${receptionLarge} 1536w`,
    objectPosition: '72% center',
    alt: 'Illustration of the Orbit Studio reception with a cursive wall sign above the oak desk.',
};

export const focusPhoto = {
    width: 1000,
    height: 750,
    src: focusLarge,
    srcSet: `${focusSmall} 600w, ${focusLarge} 1000w`,
    alt: 'A quiet oak desk beside a large window, with a green chair and indoor plants.',
};

export const heroPhoto = {
    width: 1600,
    height: 800,
    src: heroLarge,
    srcSet: `${heroSmall} 960w, ${heroLarge} 1600w`,
    alt: 'Sunlit coworking interior with oak desks, plants, and glass-enclosed offices.',
};

export const workspacePhotos = {
    private_cabin: {
        width: 800,
        height: 600,
        src: cabinLarge,
        srcSet: `${cabinSmall} 480w, ${cabinLarge} 800w`,
        alt: 'Enclosed private office with four desks and upholstered chairs.',
    },
    shared_desk: {
        width: 800,
        height: 600,
        src: desksLarge,
        srcSet: `${desksSmall} 480w, ${desksLarge} 800w`,
        alt: 'Shared oak desks with ergonomic chairs beside tall windows.',
    },
    meeting_room: {
        width: 800,
        height: 600,
        src: meetingLarge,
        srcSet: `${meetingSmall} 480w, ${meetingLarge} 800w`,
        alt: 'Glass-enclosed meeting room with a conference table and eight chairs.',
    },
};

export const loungePhoto = {
    width: 1200,
    height: 900,
    src: loungeLarge,
    srcSet: `${loungeSmall} 760w, ${loungeLarge} 1200w`,
    alt: 'Coworking lounge with green armchairs, a neutral sofa, and a café counter.',
};
