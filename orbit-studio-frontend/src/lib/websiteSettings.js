export const defaultTerms = [
    'Use accurate contact details and keep your sign-in credentials private.',
    "A booking request needs the space owner's approval. Check My Bookings for confirmation before visiting.",
    'Follow the opening hours and any house rules shown on the workspace listing.',
    'Use My Bookings to review your requests and cancel when that option is available.',
];

export const websiteDefaults = {
    homepageEyebrow: 'Workspace, without the guesswork',
    homepageTitle: 'Make room for better work.',
    homepageDescription: 'Find a workspace that fits your team, your budget, and the kind of day you want to have.',
    contactEmail: 'workspace@orbitstudio.com',
    contactPhone: '+919876543210',
    faq: [
        {
            question: 'Which workspace is right for me?',
            answer: 'Shared desks suit individual work and small groups. A private cabin offers an enclosed setting for your team. Meeting rooms bring people together for a specific conversation. Use the comparison above, then check capacity and facilities on each listing.',
        },
        {
            question: 'How are spaces priced?',
            answer: 'Published rates are hourly and shown in INR. Shared desks are priced per seat; cabins and meeting rooms are priced per workspace. Review the individual listing for its current rate.',
        },
        {
            question: 'Can I see a space before deciding?',
            answer: 'Yes. Request a tour of a published space and optionally suggest a time. The owner can reply and propose a visit. A tour request does not reserve the workspace.',
        },
        {
            question: 'Do I need an account to explore?',
            answer: 'You can browse spaces, amenities, and locations without signing in. Sign in when you’re ready to send a request, so the owner’s response stays connected to your account.',
        },
        {
            question: 'What happens after I send a request?',
            answer: 'Your request appears in your account. Check there for the owner’s reply or a proposed visit time. You can accept or decline a proposal, or close the request when you no longer need it.',
        },
        {
            question: 'Can I list my own workspace?',
            answer: 'Yes. Apply to become a space owner. Owner applications and listings are reviewed before a space is made public.',
        },
    ],
    terms: defaultTerms.join('\n'),
    privacy: '',
    cancellation: '',
};
