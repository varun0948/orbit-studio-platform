import {useCallback, useEffect, useState} from 'react';
import {useAuth} from '../context/authContext.js';
import {apiRequest, errorMessage} from '../lib/api.js';

async function readPages(path,signal,allPages){
    const first=await apiRequest(path,{signal});
    if(!allPages||!Array.isArray(first?.data)||first.total<=first.data.length)return first;
    const collected=[...first.data];
    const query=new URL(path,window.location.origin);
    let total=first.total, page=first.page||1;
    while(collected.length<total){
        query.searchParams.set('page',String(++page));
        const next=await apiRequest(query.pathname+query.search,{signal});
        if(!next.data?.length)break;
        collected.push(...next.data);total=next.total;
    }
    return {...first,total,data:[...new Map(collected.map(item=>[item.id,item])).values()]};
}
export default function useResource(path,{live=false,focus=true,allPages=false}={}){
    const {user,retrySession}=useAuth();
    const key=String(user?.id??'guest')+':'+path;
    const [revision,setRevision]=useState(0);
    const [state,setState]=useState({key:'',payload:null,error:'',problem:null,receivedAt:0,failures:0});
    const [clock,setClock]=useState(Date.now);
    const refresh=useCallback(()=>setRevision(value=>value+1),[]);
    useEffect(()=>{
        if(!path)return;
        const runtime={closed:false,running:false,timer:null,controller:null,failures:0,retryAt:0};
        async function load(){
            clearTimeout(runtime.timer);
            if(runtime.closed||runtime.running)return;
            const delay=runtime.retryAt-Date.now();
            if(document.hidden&&live||delay>0){runtime.timer=setTimeout(load,Math.max(delay,10000));return;}
            runtime.running=true;runtime.controller=new AbortController();
            try{
                const payload=await readPages(path,runtime.controller.signal,allPages);
                if(runtime.closed)return;
                runtime.failures=0;runtime.retryAt=0;
                setState({key,payload,error:'',problem:null,receivedAt:Date.now(),failures:0});
            }catch(error){
                if(runtime.closed||runtime.controller.signal.aborted)return;
                runtime.failures++;
                runtime.retryAt=Date.now()+Math.max(Number(error.retryAfter)*1000||0,Math.min(10000*2**runtime.failures,60000));
                setState(previous=>({key,payload:[401,403].includes(error.status)?null:previous.key===key?previous.payload:null,error:errorMessage(error,'This information could not be loaded. Please try again.'),problem:error,receivedAt:previous.key===key?previous.receivedAt:0,failures:runtime.failures}));
                if([401,403].includes(error.status)&&user)retrySession();
            }finally{
                runtime.running=false;
                if(!runtime.closed&&live)runtime.timer=setTimeout(load,Math.max(10000,runtime.retryAt-Date.now()));
            }
        }
        function visible(){if(!document.hidden)load();}
        load();
        if(focus){window.addEventListener('focus',visible);document.addEventListener('visibilitychange',visible);}
        return()=>{runtime.closed=true;clearTimeout(runtime.timer);runtime.controller?.abort();window.removeEventListener('focus',visible);document.removeEventListener('visibilitychange',visible);};
    },[path,key,revision,live,focus,allPages,retrySession,user]);
    useEffect(()=>{
        if(!live||state.key!==key||!state.receivedAt)return;
        const timer=setTimeout(()=>setClock(Date.now()),Math.max(0,state.receivedAt+25000-Date.now()));
        return()=>clearTimeout(timer);
    },[live,key,state.key,state.receivedAt]);
    const current=state.key===key?state:{payload:null,error:'',receivedAt:0,failures:0,problem:null};
    return {...current,data:current.payload?.data,status:!path?'idle':current.payload?'success':current.error?'error':'loading',fresh:!!current.receivedAt&&!current.error&&current.failures<2&&Math.max(0,clock-current.receivedAt)<25000,refresh};
}
