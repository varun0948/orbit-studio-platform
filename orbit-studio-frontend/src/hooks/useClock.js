import {useEffect, useState} from 'react';

export default function useClock(interval = 5000) {
    const [clock,setClock]=useState(Date.now);
    useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),interval);return()=>clearInterval(timer);},[interval]);
    return clock;
}
