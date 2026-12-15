import {ArrowLeft, SearchX} from 'lucide-react';
import {Link} from 'react-router';

export default function NotFound() {
    return (
        <main id="main-content" className="page-wrap grid min-h-[68vh] place-items-center py-16">
            <section className="max-w-2xl text-center">
                <span className="mx-auto grid size-16 place-items-center rounded-full bg-sage-light text-forest">
                    <SearchX size={30} aria-hidden="true"/>
                </span>
                <p className="eyebrow mt-6">404 · Space not found</p>
                <h1 className="mt-3 font-display text-[clamp(3rem,8vw,5.5rem)] leading-none">This route has moved on.</h1>
                <p className="mx-auto mt-5 max-w-xl text-lg leading-8 text-ink/66">
                    The page you asked for doesn’t exist, but the workspace catalog is ready to help you find somewhere useful.
                </p>
                <Link className="button-primary mt-7" to="/workspaces">
                    <ArrowLeft size={17} aria-hidden="true"/> Back to workspace search
                </Link>
            </section>
        </main>
    );
}
