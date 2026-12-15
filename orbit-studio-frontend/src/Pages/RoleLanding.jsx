import {ArrowRight, CalendarDays, ClipboardCheck, LayoutDashboard, Search, ShieldCheck} from 'lucide-react';
import {Link} from 'react-router';
import {useAuth} from '../context/authContext.js';
import {normalizedRole} from '../lib/routes.js';
import {brandName} from '../lib/siteDetails.js';

const roleContent = {
    user: {
        eyebrow: 'Member dashboard',
        title: 'Your workspace plans, in one calm place.',
        copy: 'Bookings, inquiries, and upcoming visits will collect here as you start using ' + brandName + '.',
        icon: CalendarDays,
    },
    owner: {
        eyebrow: 'Owner dashboard',
        title: 'Keep your space moving smoothly.',
        copy: 'Listing reviews, booking requests, and open inquiries will stay organized here for your team.',
        icon: ClipboardCheck,
    },
    admin: {
        eyebrow: 'Administration',
        title: 'A clear view of what needs review.',
        copy: 'Owner applications, listing moderation, amenities, and platform activity will meet here.',
        icon: ShieldCheck,
    },
};

export default function RoleLanding() {
    const {user} = useAuth();
    const role = normalizedRole(user.role);
    const content = roleContent[role] ?? roleContent.user;
    const Icon = content.icon;

    return (
        <main id="main-content" className="pb-20">
            <section className="bg-forest text-white">
                <div className="page-wrap grid gap-10 py-16 sm:py-24 lg:grid-cols-[1fr_auto] lg:items-end">
                    <div>
                        <p className="eyebrow !text-[#e7a187]">{content.eyebrow}</p>
                        <h1 className="mt-4 max-w-4xl font-display text-[clamp(3rem,7vw,5.75rem)] leading-[0.96]">{content.title}</h1>
                        <p className="mt-6 max-w-2xl text-lg leading-8 text-white/72">{content.copy}</p>
                    </div>
                    <span className="grid size-24 place-items-center rounded-[2rem] bg-white/10 text-[#e7a187]">
                        <Icon size={42} strokeWidth={1.4} aria-hidden="true"/>
                    </span>
                </div>
            </section>

            <section className="page-wrap py-10">
                <div className="grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
                    <article className="surface-card p-7 sm:p-9">
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <p className="eyebrow">Signed in as</p>
                                <h2 className="mt-3 font-display text-4xl">{user.full_name}</h2>
                                <p className="mt-2 text-ink/62">{user.email}</p>
                            </div>
                            <LayoutDashboard className="text-forest" size={28} aria-hidden="true"/>
                        </div>
                        <p className="mt-8 max-w-xl leading-7 text-ink/68">
                            Your secure session is active. Direct navigation and reloads now restore the right role before this view is shown.
                        </p>
                        <Link className="button-secondary mt-6" to="/account">Open account</Link>
                        {role !== 'admin' && <div className="mt-4 flex flex-wrap gap-3"><Link className="button-primary" to="/account/inquiries">My visit requests</Link>{role === 'owner' && <Link className="button-secondary" to="/owner/inquiries">Requests for my spaces</Link>}</div>}
                    </article>

                    <article className="rounded-[1.25rem] bg-[#e8dfd2] p-7 sm:p-9">
                        <Search className="text-terracotta" size={30} aria-hidden="true"/>
                        <h2 className="mt-5 font-display text-3xl">Need a space first?</h2>
                        <p className="mt-3 leading-7 text-ink/65">Browse the live catalog without leaving your signed-in session.</p>
                        <Link className="button-primary mt-6" to="/workspaces">
                            Find a workspace <ArrowRight size={17} aria-hidden="true"/>
                        </Link>
                    </article>
                </div>
            </section>
        </main>
    );
}
