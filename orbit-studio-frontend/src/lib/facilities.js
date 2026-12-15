const amenityGroups = [
    {
        id: 'everyday',
        title: "Everyday amenities",
        description: "Facilities to look for when choosing your workspace.",
        entries: [
            ['wifi', "High-speed internet"],
            ['meeting-rooms', "Meeting rooms"],
            ['parking', "Parking"],
            ['power-backup', "Reliable power and backup"],
            ['reception', "Front desk reception"],
            ['cafeteria', "On-site café"],
            ['conference-room', "Conference rooms"],
            ['concierge-services', "Concierge assistance"],
            ['workstations', "Equipped workstations"],
            ['flexible-office-hours', "Flexible access hours"],
            ['mail-courier-handling', "Mail and courier service"],
            ['office-supplies', "Stationery and office supplies"],
            ['it-support', "Technical support"],
            ['printing', "Printing and scanning"],
            ['shared-lounge', "Shared lounges"],
            ['community-management', "Community hosts"],
            ['business-address', "Business mailing address"],
            ['cctv-access-control', "CCTV and controlled entry"],
            ['sound-insulated-ac', "Low-noise air conditioning"],
            ['on-site-staff', "On-site support team"],
            ['micro-roasted-coffee', "Small-batch roasted coffee"],
            ['housekeeping', "Cleaning and housekeeping"],
            ['stocked-pantries', "Stocked kitchenettes"],
            ['networking-events', "Business networking events"],
        ],
    },
    {
        id: 'executive',
        title: "Executive amenities",
        description: "Check what is available with private offices and suites.",
        entries: [
            ['private-network', "Local and virtual private networks"],
            ['cabin-nameplate', "Nameplate outside your office"],
            ['dedicated-phone-line', "Dedicated phone line on request"],
            ['rfid-cabin-entry', "RFID entry for private offices"],
            ['reception-nameplate', "Company signage at reception"],
            ['filing-cabinets', "Storage and filing cabinets"],
            ['intercom', "Internal phone and intercom"],
            ['office-assistant', "Office assistant service"],
            ['attendance-tracking', "Staff attendance tracking"],
        ],
    },
    {
        id: 'add-ons',
        title: "Optional services",
        description: "Ask the host about providers, fees, and availability.",
        entries: [
            ['business-registration-gst', "Company registration and GST support"],
            ['business-support', "Business administration support"],
            ['audit-tax-support', "Audit, tax, and accounting support"],
            ['interior-design-consulting', "Workspace design consultation"],
            ['computer-rental', "Laptop and desktop rentals"],
            ['legal-support', "On-demand legal services"],
            ['interpretation', "Interpretation services"],
            ['recruitment', "Recruitment support"],
        ],
    },
];

const featuredSlugs = new Set(amenityGroups.flatMap(group => group.entries.map(([slug]) => slug)));

export function groupAmenities(amenities) {
    const groups = amenityGroups.map(({entries, ...group}) => ({
        ...group,
        items: entries.map(([slug, name]) => ({slug, name})),
    }));
    const otherAmenities = amenities.filter(amenity => !featuredSlugs.has(amenity.slug));
    if (otherAmenities.length) {
        groups.push({
            id: 'other',
            title: 'More workspace amenities',
            description: 'Other amenities you can look for in the workspace catalog.',
            items: otherAmenities,
        });
    }
    return groups;
}

export const workspacePerks = [
    {id: 'flexible', icon: 'calendar', title: 'A workday on your terms', description: 'Choose your people, your dates, and the interval you need. Booking requests go to the space owner for approval.', link: '/workspaces', action: 'Find your time'},
    {id: 'pricing', icon: 'pricing', title: 'A clearer price before you book', description: 'Compare hourly rates per seat or per workspace, then review the full quote for your selected interval.', link: '/workspaces?sort=budget_asc', action: 'Compare rates'},
    {id: 'matching', icon: 'matching', title: 'A fit that goes beyond the desk', description: 'Match your team size, area, budget, required amenities, and preferred work style in one search.', link: '/workspaces?sort=match', action: 'Find your fit'},
    {id: 'local', icon: 'location', title: 'Closer to your everyday', description: 'Explore published spaces by city and neighbourhood, including Bodakdev in Ahmedabad, Connaught Place in Delhi, and MG Road in Bengaluru.', link: '/locations', action: 'Explore locations'},
    {id: 'tour', icon: 'tour', title: 'See it before you decide', description: 'Request a tour of a published space and suggest a time. Review the owner’s reply in your account.', link: '/request-tour', action: 'Request a tour'},
    {id: 'conversation', icon: 'conversation', title: 'A conversation with context', description: 'Tell the owner what a good workday looks like for you. Ask questions or arrange a manager meeting.', link: '/request-tour?type=general', action: 'Ask a question'},
    {id: 'community', icon: 'community', title: 'Connections, with your consent', description: 'Opt in to team introductions from your profile. Contact details are shared only after both teams accept.', link: '/account/profile', action: 'Set your preferences'},
    {id: 'dashboard', icon: 'dashboard', title: 'One place to follow up', description: 'Keep bookings, requests, proposals, and status updates together in your account.', link: '/account', action: 'Open your account'},
];

const roomToGrow = {id: 'growth', icon: 'growth', title: "Room to grow", description: "Ask about extra desks or a bigger room if your team needs more space."};

export const perkGroups = [
    {
        id: 'workplace',
        title: "Workspace perks",
        description: "Check the booking terms and what the rate covers before you choose a space.",
        items: [
            {id: 'ready-to-use', icon: 'plug', title: "Ready-to-use workspaces", description: "Look for furnished rooms or desks where you can open your laptop and get straight to work."},
            {id: 'fit-out', icon: 'cost', title: "Less upfront investment", description: "A furnished space can save you the cost of setting up a permanent office."},
            {id: 'utilities', icon: 'bills', title: "Utilities in one rate", description: "Check whether the workspace rate includes internet, electricity, and other running costs."},
            {id: 'moving', icon: 'move', title: "Easy move-in and move-out", description: "Ask what you can bring on day one and what you need to arrange when you leave."},
            {id: 'networking', icon: 'community', title: "Meet other businesses", description: "Shared spaces and member events can help you meet people from other companies."},
            {id: 'lock-in', icon: 'calendar', title: "Flexible commitments", description: "Check which spaces offer short bookings or plans without a minimum term."},
            {id: 'maintenance', icon: 'maintenance', title: "Managed maintenance", description: "Ask which repairs, cleaning, and day-to-day upkeep are covered."},
            {id: 'transport', icon: 'transport', title: "BRTS and metro access", description: "Check the nearest stops and walking routes before choosing a location."},
            roomToGrow,
            {id: 'parking', icon: 'parking', title: "Convenient parking", description: "Check where members and visitors can park and whether a charge applies."},
        ],
    },
    {
        id: 'location',
        title: "Location perks",
        description: "Look at the building and what’s nearby when you compare workspaces.",
        items: [
            {id: 'business-parks', icon: 'business', title: "Established business parks", description: "Consider office campuses with managed entrances and shared services."},
            {id: 'corporate-buildings', icon: 'business', title: "Corporate office buildings", description: "Check building access, signage, and visitor arrangements before a client meeting."},
            {id: 'well-connected', icon: 'location', title: "Well-connected neighbourhoods", description: "Compare travel times for your team, clients, and regular visitors."},
            {id: 'nearby-venues', icon: 'venues', title: "Hotels, event venues, and clubs", description: "Look for places nearby to host guests or meet after work."},
            {id: 'business-hubs', icon: 'connections', title: "Access to commercial and industrial hubs", description: "Choose a workspace with practical routes to the business districts you visit often."},
            roomToGrow,
        ],
    },
    {
        id: 'orbit-studio',
        title: 'Booking with Orbit Studio',
        description: 'Tools for finding a space, contacting hosts, and keeping track of your bookings.',
        items: workspacePerks,
    },
];

export const facilityPerks = [...new Set(perkGroups.flatMap(group => group.items))];
