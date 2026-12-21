import {useState} from 'react';
import {useSearchParams} from 'react-router';
import {DashboardFrame, Feedback, Pagination, ResourceState, Status} from '../component/WorkspaceUI.jsx';
import {useAuth} from '../context/authContext.js';
import useMutation from '../hooks/useMutation.js';
import useResource from '../hooks/useResource.js';
import {when} from '../lib/workspace.js';

const roleLabels = {user: 'User', owner: 'Space Owner', admin: 'Admin'};
const statusLabels = {active: 'Active', disabled: 'Deactivated', suspended: 'Suspended'};
const statusActions = {active: 'Activate', disabled: 'Deactivate', suspended: 'Suspend'};

function AccountRow({account, self, mutation, refresh}) {
    const [status, setStatus] = useState(account.status);

    async function save(event) {
        event.preventDefault();
        const result = await mutation.run('/api/admin/users/' + account.id, {
            method: 'PATCH', body: {status},
        }, 'Account access updated.');
        if (result) refresh();
    }

    return <article className="surface-card panel-pad review-card">
        <div className="panel-heading">
            <h2>{account.full_name}</h2>
            <Status value={account.role}/>
        </div>
        <p>{account.email}</p>
        <p>{statusLabels[account.status]} · Joined {when(account.createdAt)}</p>
        {self ? <p className="field-help">Your signed-in account</p> : <form className="stack-form" onSubmit={save}>
            <label className="field-label">Account access
                <select className="field-control" value={status} onChange={event => setStatus(event.target.value)}>
                    {Object.entries(statusActions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
            </label>
            {account.role === 'owner' && status !== 'active' && status !== account.status &&
                <p className="field-help">Deactivating or suspending an owner pauses their published listings and listings under review.</p>}
            <button className="button-primary" type="submit" disabled={status === account.status || mutation.pending}>Save status</button>
        </form>}
    </article>;
}

export default function AdminAccounts() {
    const {user} = useAuth();
    const [params, setParams] = useSearchParams();
    const role = Object.hasOwn(roleLabels, params.get('role')) ? params.get('role') : '';
    const status = Object.hasOwn(statusLabels, params.get('status')) ? params.get('status') : '';
    const search = params.get('search')?.trim().slice(0, 120) ?? '';
    const page = Math.max(1, Number.parseInt(params.get('page'), 10) || 1);
    const query = new URLSearchParams({page: String(page), pageSize: '10'});
    for (const [key, value] of Object.entries({role, status, search})) {
        if (value) query.set(key, value);
    }
    const resource = useResource('/api/admin/users?' + query);
    const mutation = useMutation();

    function applyFilters(event) {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const next = new URLSearchParams();
        for (const key of ['search', 'role', 'status']) {
            const value = String(values.get(key) ?? '').trim();
            if (value) next.set(key, value);
        }
        setParams(next);
    }

    return <DashboardFrame admin eyebrow="Administration" title="Accounts"
        intro="Find an account and activate, deactivate, or suspend access.">
        <form key={params.toString()} className="queue-filters" onSubmit={applyFilters}>
            <label className="field-label">Name or email
                <input className="field-control" type="search" name="search" maxLength={120} defaultValue={search}/>
            </label>
            <label className="field-label">Role
                <select className="field-control" name="role" defaultValue={role}>
                    <option value="">All roles</option>
                    {Object.entries(roleLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
            </label>
            <label className="field-label">Account status
                <select className="field-control" name="status" defaultValue={status}>
                    <option value="">All statuses</option>
                    {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
            </label>
            <button className="button-secondary" type="submit">Apply filters</button>
        </form>
        <Feedback mutation={mutation}/>
        <ResourceState resource={resource} empty="No accounts match these filters.">
            <div className="data-list">{resource.data?.map(account => <AccountRow
                key={[account.id, account.role, account.status].join(':')}
                account={account} self={account.id === user.id} mutation={mutation} refresh={resource.refresh}
            />)}</div>
        </ResourceState>
        <Pagination resource={resource} page={page} onPage={nextPage => {
            const next = new URLSearchParams(params);
            next.set('page', String(nextPage));
            setParams(next);
        }}/>
    </DashboardFrame>;
}
