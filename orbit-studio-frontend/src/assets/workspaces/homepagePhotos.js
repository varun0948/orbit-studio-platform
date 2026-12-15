import conferenceLarge from './homepage-conference-1600.webp';
import conferenceSmall from './homepage-conference-960.webp';
import buildingLarge from './homepage-building-1000.webp';
import buildingSmall from './homepage-building-600.webp';
import workshopLarge from './homepage-workshop-800.webp';
import workshopSmall from './homepage-workshop-480.webp';
import executiveLarge from './homepage-executive-800.webp';
import executiveSmall from './homepage-executive-480.webp';
import lobbyLarge from './homepage-lobby-script-1672.webp';
import lobbySmall from './homepage-lobby-script-960.webp';

export const conferencePhoto = {
    src: conferenceLarge, srcSet: `${conferenceSmall} 960w, ${conferenceLarge} 1600w`, width: 1600, height: 900,
    alt: 'Architectural illustration of a glass-enclosed conference room, oak walls, and bright coworking corridors.',
};
export const buildingPhoto = {
    src: buildingLarge, srcSet: `${buildingSmall} 600w, ${buildingLarge} 1000w`, width: 1000, height: 1250,
    alt: 'Architectural illustration of a contemporary glass office building at dusk.',
};
export const workshopPhoto = {
    src: workshopLarge, srcSet: `${workshopSmall} 480w, ${workshopLarge} 800w`, width: 800, height: 600,
    alt: 'Architectural illustration of a bright workshop room with a long oak conference table, whiteboard, and windows.',
};
export const executivePhoto = {
    src: executiveLarge, srcSet: `${executiveSmall} 480w, ${executiveLarge} 800w`, width: 800, height: 600,
    alt: 'Architectural illustration of a private executive cabin with an oak desk, visitor chairs, and corner windows.',
};
export const lobbyPhoto = {
    src: lobbyLarge, srcSet: `${lobbySmall} 960w, ${lobbyLarge} 1672w`, width: 1672, height: 941,
    objectPosition: '67% center',
    alt: 'Illustration of the Orbit Studio reception seen from the lounge, with a cursive wall sign above the curved oak desk.',
};
