import {useState} from 'react';
import {Link} from 'react-router';
import {useAuth} from '../context/authContext.js';
import useResource from '../hooks/useResource.js';
import {DashboardFrame, Pagination, ResourceState, Status} from '../component/WorkspaceUI.jsx';
import {inquiryTypes} from '../lib/inquiryDraft.js';
import {when} from '../lib/workspace.js';

export default function MyInquiries(){
    const {portal}=useAuth();
    const owner=portal==='owner';
    const detailPath=owner?'/owner/inquiries/':'/account/inquiries/';
    const [filter,setFilter]=useState({status:'',workspaceId:'',page:1});
    const query=new URLSearchParams({page:String(filter.page),pageSize:'10'});
    if(owner&&filter.status)query.set('status',filter.status);if(owner&&filter.workspaceId)query.set('workspaceId',filter.workspaceId);
    const resource=useResource('/api/'+(owner?'owner/':'')+'inquiries?'+query);
    const spaces=useResource(owner?'/api/owner/workspaces?pageSize=50':null,{allPages:true});
    return <DashboardFrame eyebrow={owner?'For your spaces':'Your next workday'} title={owner?'Turn interest into a warm welcome.':'Keep the conversation going.'} intro="Track questions, visits, manager meetings, and consent-based team introductions." action={!owner && <Link className="button-primary" to="/request-tour">Start a conversation</Link>}>
        <div className="queue-filters">{owner&&<><label className="field-label">Status<select className="field-control" value={filter.status} onChange={event=>setFilter({...filter,status:event.target.value,page:1})}><option value="">All statuses</option>{['open','responded','closed'].map(status=><option key={status}>{status}</option>)}</select></label><label className="field-label">Workspace<select className="field-control" value={filter.workspaceId} onChange={event=>setFilter({...filter,workspaceId:event.target.value,page:1})}><option value="">All my spaces</option>{spaces.data?.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label></>}<button className="button-secondary" type="button" onClick={resource.refresh}>Refresh requests</button></div>
        <ResourceState resource={resource} empty="No requests match this view."><div className="data-list">{resource.data?.map(item=><Link key={item.id} className="data-row" to={detailPath+item.id}><div><small>{inquiryTypes[item.type]||item.type}</small><strong>{item.workspaceName}</strong><p>Updated {when(item.updatedAt)}</p>{item.proposal&&<p>Proposal: {item.proposal.status}</p>}</div><Status value={item.status}/></Link>)}</div></ResourceState><Pagination resource={resource} page={filter.page} onPage={page=>setFilter({...filter,page})}/>
    </DashboardFrame>;
}
