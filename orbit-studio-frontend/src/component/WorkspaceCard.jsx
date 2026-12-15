import {useId} from 'react';
import {ArrowRight, CalendarDays, MapPin, Ruler, UsersRound} from 'lucide-react';
import {Link} from 'react-router';
import {workspacePath} from '../lib/routes.js';
import {money, types, workspaceDisplayName} from '../lib/workspace.js';
import WorkspaceImage from './WorkspaceImage.jsx';
import './WorkspaceCard.css';

const availabilityLabels = {
    available: 'Available for these dates',
    booked: 'Booked for these dates',
    unavailable: 'Unavailable for these dates',
};

export default function WorkspaceCard({workspace, headingLevel = 2, search = '', partySize = 1, variant, showAvailability = true}) {
    const id = useId();
    const Heading = `h${headingLevel}`;
    const titleId = `${id}-title`;
    const actionId = `${id}-action`;
    const detailPath = workspacePath(workspace) + (search ? '?' + search : '');
    const isCatalog = variant === 'catalog';
    const title = workspaceDisplayName(workspace);
    const matchReason = isCatalog
        ? workspace.matchReasons?.find(reason => reason.endsWith(' work style')) ?? workspace.matchReasons?.[0]
        : null;
    const price = workspace.priceMinor != null && Number.isFinite(Number(workspace.priceMinor))
        ? money(workspace.priceMinor, workspace.currency) : null;
    const priceBasis = workspace.pricePer === 'seat' ? 'per seat' : 'per workspace';
    const availability = isCatalog && !showAvailability ? null : workspace.availability;
    const availabilityLabel = availabilityLabels[availability?.status];
    const quote = availability?.quote;

    return (
        <article className={isCatalog ? 'workspace-card workspace-card--catalog' : 'workspace-card'}>
            <Link className="workspace-card-link" to={detailPath} aria-labelledby={`${actionId} ${titleId}`}>
                <div className="workspace-card-media">
                    <WorkspaceImage image={workspace.images?.[0]} type={workspace.type}/>
                    <span className="workspace-card-type">{types[workspace.type] ?? 'Workspace'}</span>
                </div>
                <div className="workspace-card-content">
                    <Heading id={titleId} className="workspace-card-heading">{title}</Heading>
                    <p className="workspace-card-location"><MapPin size={16} aria-hidden="true"/> {workspace.locality}, {workspace.city}</p>

                    <div className="workspace-card-specs">
                        <span><UsersRound size={16} aria-hidden="true"/> Up to {workspace.capacity}</span>
                        {!isCatalog && <span><Ruler size={16} aria-hidden="true"/> {workspace.areaSqFt} sq ft</span>}
                    </div>
                    {!isCatalog && workspace.amenities?.length > 0 && (
                        <ul className="card-amenities">
                            {workspace.amenities.slice(0, 3).map(item => <li key={item.id}>{item.name}</li>)}
                        </ul>
                    )}
                    {!isCatalog && workspace.matchScore != null && <p className="workspace-card-match">Preference match: {workspace.matchScore}%</p>}
                    {isCatalog && matchReason && <p className="workspace-card-fit">{matchReason}</p>}
                    {!isCatalog && workspace.matchReasons?.length > 0 && (
                        <ul className="card-amenities workspace-card-reasons" aria-label="Why this space matches">
                            {workspace.matchReasons.slice(0, 2).map(reason => <li key={reason}>{reason}</li>)}
                        </ul>
                    )}

                    <div className="workspace-card-booking">
                        <p className="workspace-card-rate">
                            <strong>{price ?? 'Price on request'}</strong>
                            {price && <span>{isCatalog ? '/ hour' : `${priceBasis} / hour`}</span>}
                        </p>
                        {quote && (
                            <p className="workspace-card-quote">
                                {money(quote.totalMinor, workspace.currency)} total for {partySize} {partySize === 1 ? 'person' : 'people'}
                            </p>
                        )}
                        <div className="workspace-card-bottom">
                            {(!isCatalog || availabilityLabel) && (
                                <span className="workspace-card-status" data-availability={availability?.status}>
                                    <CalendarDays size={15} aria-hidden="true"/> {availabilityLabel ?? 'Check dates'}
                                </span>
                            )}
                            <span id={actionId} className="workspace-card-action">View space <ArrowRight size={17} aria-hidden="true"/></span>
                        </div>
                    </div>
                </div>
            </Link>
        </article>
    );
}
