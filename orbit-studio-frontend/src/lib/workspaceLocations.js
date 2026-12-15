export const launchLocations = [
    {id: 'bodakdev', city: 'Ahmedabad', locality: 'Bodakdev'},
    {id: 'connaught-place', city: 'Delhi', locality: 'Connaught Place'},
    {id: 'mg-road', city: 'Bengaluru', locality: 'MG Road'},
];

export function defaultWorkspaceLocality(city) {
    const locations = launchLocations.filter(location => location.city === city);
    return locations.length === 1 ? locations[0].locality : '';
}

export const launchLocationQuery = 'launchLocationsOnly=true';
export const launchLocationsEndpoint = '/api/workspaces/locations?' + launchLocationQuery;

export function workspaceLocationPath({city, locality}) {
    return '/workspaces?' + new URLSearchParams({city, locality});
}
