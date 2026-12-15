import {useEffect, useState} from 'react';
import {ArrowLeft, Building, LoaderCircle, RefreshCw} from 'lucide-react';
import {Link, Navigate, useLocation, useParams} from 'react-router';
import WorkspaceListing from '../component/WorkspaceListing.jsx';
import {apiRequest, errorMessage} from '../lib/api.js';
import {workspaceDetailsEndpoint, workspacePath} from '../lib/routes.js';
import {brandName} from '../lib/siteDetails.js';
import {workspaceDisplayName} from '../lib/workspace.js';

export default function WorkspaceDetails() {
    const {reference} = useParams();
    const {pathname, search, hash} = useLocation();
    const catalogPath = {pathname: '/workspaces', search};
    const [attempt, setAttempt] = useState(0);
    const requestKey = `${reference}:${attempt}`;
    const [state, setState] = useState({requestKey: '', status: 'loading', workspace: null, error: ''});

    useEffect(() => {
        const controller = new AbortController();

        apiRequest(workspaceDetailsEndpoint(reference), {signal: controller.signal})
            .then((payload) => {
                if (controller.signal.aborted) return;
                setState({requestKey, status: 'success', workspace: payload?.data, error: ''});
            })
            .catch((error) => {
                if (controller.signal.aborted) return;
                setState({requestKey, status: 'error', workspace: null, error: errorMessage(error, 'Unable to load this workspace.')});
            });

        return () => controller.abort();
    }, [reference, requestKey]);

    const viewState = state.requestKey === requestKey
        ? state
        : {status: 'loading', workspace: null, error: ''};
    const workspace = viewState.workspace;

    useEffect(() => {
        if (!workspace) return;
        const previousTitle = document.title;
        document.title = `${workspaceDisplayName(workspace)} | ${brandName}`;
        return () => { document.title = previousTitle; };
    }, [workspace]);

    if (viewState.status === 'loading') {
        return (
            <main id="main-content" className="page-wrap grid min-h-[68vh] place-items-center" aria-busy="true">
                <p className="flex items-center gap-3 font-bold" role="status">
                    <LoaderCircle className="animate-spin text-forest" size={24} aria-hidden="true"/> Loading workspace…
                </p>
            </main>
        );
    }

    if (viewState.status === 'error' || !viewState.workspace) {
        return (
            <main id="main-content" className="page-wrap grid min-h-[68vh] place-items-center py-16">
                <section className="surface-card max-w-xl p-8 text-center" role="alert">
                    <Building className="mx-auto text-forest" size={32} aria-hidden="true"/>
                    <h1 className="mt-5 font-display text-4xl">This space isn’t available</h1>
                    <p className="mt-3 leading-7 text-ink/68">{viewState.error}</p>
                    <div className="mt-6 flex flex-wrap justify-center gap-3">
                        <button className="button-secondary" type="button" onClick={() => setAttempt((value) => value + 1)}>
                            <RefreshCw size={17} aria-hidden="true"/> Try again
                        </button>
                        <Link className="button-primary" to={catalogPath}>
                            <ArrowLeft size={17} aria-hidden="true"/> Back to search
                        </Link>
                    </div>
                </section>
            </main>
        );
    }

    const canonicalPath = workspacePath(workspace);
    if (workspace.slug && (reference !== workspace.slug || pathname.endsWith('/'))) {
        return <Navigate replace to={{pathname: canonicalPath, search, hash}}/>;
    }

    const questionPath = '/request-tour?' + new URLSearchParams({workspaceId: workspace.id, type: 'general'});
    return <WorkspaceListing key={workspace.id} workspace={workspace} catalogPath={catalogPath} questionPath={questionPath}/>;
}
