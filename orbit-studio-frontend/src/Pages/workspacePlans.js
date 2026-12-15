import {conferencePhoto, executivePhoto, workshopPhoto} from '../assets/workspaces/homepagePhotos.js';
import {focusPhoto, heroPhoto, receptionPhoto, workspacePhotos} from '../assets/workspaces/photos.js';
import {launchLocations, workspaceLocationPath} from '../lib/workspaceLocations.js';

const locationPhotos = {bodakdev: workspacePhotos.private_cabin, 'connaught-place': receptionPhoto, 'mg-road': heroPhoto};

export const workspacePlans = [
    {
        id: 'private-cabins',
        title: 'Private cabins',
        summary: 'An enclosed workspace for calls, focused work, and small teams.',
        description: 'Give your team an enclosed place to settle in for the day. Compare seating, equipment, and hourly rates to find a cabin that fits the way you work.',
        goodFor: ['Small teams working together', 'Private calls and client conversations', 'Time away from a shared floor'],
        photo: executivePhoto,
        catalog: '/workspaces?type=private_cabin',
    },
    {
        id: 'shared-desks',
        title: 'Shared desks',
        summary: 'A seat in a shared workspace for a few hours of independent work.',
        description: 'Find a place to plug in and get on with your day. Compare desk listings by neighbourhood, amenities, and rates, then check which time slots are open.',
        goodFor: ['Independent and remote work', 'A change of scenery between meetings', 'Short visits and flexible schedules'],
        photo: workspacePhotos.shared_desk,
        catalog: '/workspaces?type=shared_desk',
    },
    {
        id: 'meeting-rooms',
        title: 'Meeting rooms',
        summary: 'A room for client conversations, team reviews, and presentations.',
        description: 'Bring everyone together in a room with enough seats for your group. Check each listing for presentation equipment and other facilities before you request a booking.',
        goodFor: ['Client meetings and interviews', 'Team reviews and presentations', 'Small-group planning sessions'],
        photo: conferencePhoto,
        catalog: '/workspaces?type=meeting_room',
    },
    {
        id: 'teams',
        title: 'Team workspaces',
        summary: 'Spaces for four or more people, with room for the whole team to work.',
        description: 'Find spaces with enough seats for a team day. The catalog starts at four people, and you can adjust the group size, room type, and amenities to fit your plans.',
        goodFor: ['Coworking days with remote teams', 'Project kickoffs and planning', 'Groups of four or more'],
        photo: heroPhoto,
        catalog: '/workspaces?partySize=4',
    },
    {
        id: 'workshops',
        title: 'Workshop-ready rooms',
        summary: 'Meeting rooms with a whiteboard for working through ideas together.',
        description: 'Start with rooms that list a whiteboard, then compare capacity and any other equipment you’ll need. Check the available hours so your group has enough time to work through the agenda.',
        goodFor: ['Brainstorming and design sessions', 'Training and group exercises', 'Planning with a whiteboard'],
        photo: workshopPhoto,
        catalog: '/workspaces?type=meeting_room&requiredAmenities=whiteboard',
    },
    {
        id: 'quiet',
        title: 'Quiet workspaces',
        summary: 'Workspaces matched to a quieter work style for days that need focus.',
        description: 'Ask the catalog to prioritise quieter workspaces, then compare the available formats. The workspace host can answer questions about seating, privacy, and how busy the shared areas get.',
        goodFor: ['Writing, reading, and independent work', 'Heads-down project time', 'Comparing shared and private options'],
        photo: focusPhoto,
        catalog: '/workspaces?workStyle=quiet',
    },
    ...launchLocations.map(location => ({
        id: location.id,
        title: location.locality,
        summary: 'Find shared desks, private cabins, and meeting rooms in ' + location.city + '.',
        description: 'Browse published spaces in ' + location.locality + ', ' + location.city + '. Compare capacity, facilities, and availability before you book.',
        goodFor: ['Working near ' + location.locality, 'Team sessions and client meetings', 'Comparing nearby workspaces'],
        photo: locationPhotos[location.id],
        catalog: workspaceLocationPath(location),
    })),
];
