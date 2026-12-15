import {NavLink} from 'react-router';

export default function FacilitiesNavigation() {
    return <nav className="facilities-page-nav page-wrap" aria-label="Facilities pages">
        <NavLink className={({isActive}) => `facilities-page-link${isActive ? ' is-active' : ''}`} to="/amenities">Amenities</NavLink>
        <NavLink className={({isActive}) => `facilities-page-link${isActive ? ' is-active' : ''}`} to="/perks">Perks</NavLink>
    </nav>;
}
