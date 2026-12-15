import {useCallback, useEffect, useState} from 'react';
import {apiRequest, errorMessage} from '../lib/api.js';

export default function usePublicCollection(path, fallbackMessage) {
    const [attempt, setAttempt] = useState(0);
    const requestKey = `${path}|${attempt}`;
    const [state, setState] = useState({requestKey: '', status: 'loading', data: [], error: ''});

    useEffect(() => {
        const controller = new AbortController();

        apiRequest(path, {signal: controller.signal})
            .then((payload) => {
                if (controller.signal.aborted) return;
                setState({requestKey, status: 'success', data: payload?.data ?? [], total: payload?.total ?? 0, page: payload?.page ?? 1, pageSize: payload?.pageSize ?? 9, error: ''});
            })
            .catch((error) => {
                if (controller.signal.aborted) return;
                setState({requestKey, status: 'error', data: [], error: errorMessage(error, fallbackMessage)});
            });

        return () => controller.abort();
    }, [requestKey, fallbackMessage, path]);

    const retry = useCallback(() => setAttempt((value) => value + 1), []);

    if (state.requestKey !== requestKey) {
        return {status: 'loading', data: [], error: '', retry};
    }

    return {...state, retry};
}
