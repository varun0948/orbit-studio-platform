import {useCallback, useEffect, useRef, useState} from 'react';
import { AuthContext } from './authContext.js';
import {rememberStaffPortal, staffPortalForTab} from './staffTab.js';
import {apiRequest, ApiError, errorMessage} from '../lib/api.js';

const portals = {
    member: {authPath: '/api/auth', roles: new Set(['user'])},
    owner: {authPath: '/api/owner/auth', roles: new Set(['space_owner', 'owner'])},
    admin: {authPath: '/api/admin/auth', roles: new Set(['admin'])},
};
const privateSessionKeys = [
    'flexo:booking-draft',
    'flexo:inquiry-draft',
    'flexo:private-cache',
];

function clearPrivateSessionState() {
    for (const key of privateSessionKeys) {
        sessionStorage.removeItem(key);
    }
}

export default function AuthProvider({portal = 'member', children}) {
    const {authPath, roles} = portals[portal];
    const memberPortal = portal === 'member';
    const [session, setSession] = useState({
        user: null,
        status: 'loading',
        error: '',
    });

    const requestRef = useRef(null);
    const identityRef = useRef(null);
    const [logout, setLogout] = useState({
        status: 'idle',
        error: '',
    });

    const checkSession = useCallback(async () => {
        requestRef.current?.abort();

        const controller = new AbortController();
        requestRef.current = controller;

        try {
            const data = await apiRequest(authPath + '/me', {signal: controller.signal});

            if (controller.signal.aborted) return;

            const user = data?.user;

            if (
                !user ||
                user.id == null ||
                typeof user.full_name !== 'string' ||
                typeof user.email !== 'string' ||
                !roles.has(user.role)
            ) {
                throw new Error('Unexpected session response.');
            }

            if (memberPortal && identityRef.current && identityRef.current !== String(user.id)) {
                clearPrivateSessionState();
            }

            if (!memberPortal) rememberStaffPortal(portal);
            identityRef.current = String(user.id);

            setSession({
                user,
                status: 'authenticated',
                error: '',
            });
        } catch (error) {
            if (controller.signal.aborted) return;

            if (error instanceof ApiError && error.status === 401) {
                if (staffPortalForTab() === portal) rememberStaffPortal(null);
                identityRef.current = null;
                setSession({
                    user: null,
                    status: 'unauthenticated',
                    error: '',
                });
                return;
            }

            setSession({
                user: null,
                status: 'error',
                error: errorMessage(error, 'Unable to verify session. Please try again.'),
            });
        } finally {
            if (requestRef.current === controller) {
                requestRef.current = null;
            }
        }
    }, [authPath, roles, memberPortal, portal]);

    useEffect(() => {
        // Session bootstrap synchronizes React with the server-side cookie.
        // oxlint-disable-next-line react/set-state-in-effect
        checkSession();

        return () => {
            requestRef.current?.abort();
        };
    }, [checkSession]);

    const retrySession = useCallback(() => {
        setSession({
            user: null,
            status: 'loading',
            error: '',
        });

        return checkSession();
    }, [checkSession]);

    function setAuthenticatedUser(user) {
        if (!roles.has(user?.role)) return retrySession();
        requestRef.current?.abort();
        requestRef.current = null;

        if (memberPortal && identityRef.current && identityRef.current !== String(user.id)) {
            clearPrivateSessionState();
        }

        if (!memberPortal) rememberStaffPortal(portal);
        identityRef.current = String(user.id);
        setLogout({status: 'idle', error: ''});

        setSession({
            user,
            status: 'authenticated',
            error: '',
        });
    }

    async function signOut() {
        if (logout.status === 'loading') return false;

        setLogout({status: 'loading', error: ''});

        try {
            await apiRequest(authPath + '/logout', {
                method: 'POST',
                body: {},
            });

            requestRef.current?.abort();
            requestRef.current = null;
            identityRef.current = null;
            if (memberPortal) clearPrivateSessionState();
            if (staffPortalForTab() === portal) rememberStaffPortal(null);
            setSession({
                user: null,
                status: 'unauthenticated',
                error: '',
            });
            setLogout({status: 'success', error: ''});
            return true;
        } catch (error) {
            setLogout({
                status: 'error',
                error: errorMessage(error, 'Unable to sign out. Please try again.'),
            });
            return false;
        }
    }

    const clearLogoutError = useCallback(() => {
        setLogout({status: 'idle', error: ''});
    }, []);

    return (
        <AuthContext.Provider
            value={{
                ...session,
                portal,
                retrySession,
                setAuthenticatedUser,
                signOut,
                logoutStatus: logout.status,
                logoutError: logout.error,
                clearLogoutError,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}
