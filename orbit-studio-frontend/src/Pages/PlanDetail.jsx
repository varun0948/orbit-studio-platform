import {useEffect} from 'react';
import {ArrowLeft, ArrowRight, Check} from 'lucide-react';
import {Link, Navigate, NavLink, useParams} from 'react-router';
import {useAuth} from '../context/authContext.js';
import {brandName} from '../lib/siteDetails.js';
import NotFound from './NotFound.jsx';
import {workspacePlans} from './workspacePlans.js';
import './Plans.css';

export default function PlanDetail() {
    const {planId} = useParams();
    const {portal} = useAuth();
    const owner = portal === 'owner';
    const planPath = owner ? '/owner/plans' : '/plans';
    const plan = workspacePlans.find(item => item.id === planId);

    useEffect(() => {
        if (!plan) return;
        const previousTitle = document.title;
        document.title = `${plan.title} | ${brandName}`;
        return () => { document.title = previousTitle; };
    }, [plan]);

    if (!plan) return owner ? <Navigate to={planPath} replace/> : <NotFound/>;

    return (
        <main id="main-content" className="plans-page plan-detail">
            <figure className="plans-banner plan-detail-banner">
                <img
                    src={plan.photo.src} srcSet={plan.photo.srcSet} sizes="100vw"
                    width={plan.photo.width} height={plan.photo.height} alt={plan.photo.alt}
                    fetchPriority="high" decoding="async"
                />
            </figure>
            <div className="page-wrap plan-detail-layout">
                <article aria-labelledby="plan-title">
                    <Link className="plan-back-link" to={planPath}><ArrowLeft size={17} aria-hidden="true"/> All workspace plans</Link>
                    <h1 id="plan-title">{plan.title}</h1>
                    <p className="plan-detail-description">{plan.description}</p>
                    {!owner && <div className="plan-detail-actions">
                        <Link className="button-primary" to={plan.catalog}>Browse matching workspaces <ArrowRight size={17} aria-hidden="true"/></Link>
                        <Link className="button-secondary" to="/request-tour">Book a tour</Link>
                    </div>}
                    <section className="plan-use-cases" aria-labelledby="plan-use-heading">
                        <h2 id="plan-use-heading">Good for</h2>
                        <ul>
                            {plan.goodFor.map(item => <li key={item}><Check size={18} aria-hidden="true"/>{item}</li>)}
                        </ul>
                    </section>
                </article>
                <nav className="plan-side-nav" aria-labelledby="plan-nav-heading">
                    <h2 id="plan-nav-heading">Workspace plans</h2>
                    <ul>
                        {workspacePlans.map(item => <li key={item.id}>
                            <NavLink to={planPath + "/" + item.id} end>{item.title}<ArrowRight size={16} aria-hidden="true"/></NavLink>
                        </li>)}
                    </ul>
                </nav>
            </div>
        </main>
    );
}
