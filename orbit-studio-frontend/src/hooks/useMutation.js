import {useEffect, useRef, useState} from 'react';
import {apiRequest, errorMessage} from '../lib/api.js';

export default function useMutation() {
    const [state, setState] = useState({pending: false, error: '', fields: {}, problem: null, notice: ''});
    const lock = useRef(false);
    const alive = useRef(true);
    useEffect(() => {alive.current = true; return () => {alive.current = false;};}, []);
    async function run(path, options, notice = 'Saved.') {
        if (lock.current) return null;
        lock.current = true;
        setState({pending: true, error: '', fields: {}, problem: null, notice: ''});
        try {
            const result = await apiRequest(path, options);
            if (!alive.current) return null;
            setState({pending: false, error: '', fields: {}, problem: null, notice});
            return result;
        } catch (error) {
            if (alive.current) setState({pending: false, error: errorMessage(error, 'The change could not be confirmed. Check the current status before retrying.'), fields: error.fieldErrors ?? {}, problem: error, notice: ''});
            return null;
        } finally {lock.current = false;}
    }
    return {...state, run, clear: () => setState({pending: false, error: '', fields: {}, problem: null, notice: ''})};
}
