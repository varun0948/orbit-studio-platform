import { choice } from './validation.js';

export const launchLocations = [
    {id: 'bodakdev', city: 'Ahmedabad', locality: 'Bodakdev'},
];

export function launchLocationsOnly(value) {
    return choice(value ?? 'false', 'launchLocationsOnly', ['true', 'false']) === 'true';
}

export function launchLocationSql(bind) {
    const pairs = launchLocations.map(({city, locality}) => '(' + bind(city.toLowerCase()) + ', ' + bind(locality.toLowerCase()) + ')');
    return '(lower(city), lower(locality)) IN (' + pairs.join(', ') + ')';
}
