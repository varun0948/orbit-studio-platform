import {useLayoutEffect, useRef} from 'react';
import {useLocation, useNavigationType} from 'react-router';

function fragmentId(hash) {
    const fragment = hash.slice(1);
    try {
        return decodeURIComponent(fragment);
    } catch {
        return fragment;
    }
}

export function prepareSkipTarget() {
    const main = document.getElementById('main-content');
    if (main && !main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
}

export default function useNavigationScroll() {
    const location = useLocation();
    const navigationType = useNavigationType();
    const previousPath = useRef(location.pathname);

    useLayoutEffect(() => {
        const changedPage = previousPath.current !== location.pathname;
        previousPath.current = location.pathname;

        if (!location.hash) {
            if (changedPage && navigationType !== 'POP') window.scrollTo({top: 0, left: 0, behavior: 'instant'});
            return;
        }

        const id = fragmentId(location.hash);
        if (id.toLowerCase() === 'top') {
            if (navigationType !== 'POP') window.scrollTo({top: 0});
            return;
        }

        // Let the browser restore history positions and handle native links to targets already on screen.
        const anchor = document.getElementById(id);
        if (anchor && navigationType === 'POP') return;

        const scheduledScroll = new AbortController();
        function showAnchor(target) {
            const scroll = () => {
                requestAnimationFrame(() => {
                    if (!scheduledScroll.signal.aborted && target.isConnected) target.scrollIntoView({block: 'start'});
                });
            };
            // Let the destination's first layout and initial results settle after a route change.
            if (changedPage || !anchor) window.setTimeout(scroll, 100);
            else scroll();
        }

        if (anchor) {
            showAnchor(anchor);
            return () => scheduledScroll.abort();
        }

        // A lazy route or asynchronous result may render its anchor after the location changes.
        const observer = new MutationObserver(() => {
            const target = document.getElementById(id);
            if (!target) return;
            observer.disconnect();
            showAnchor(target);
        });
        observer.observe(document.getElementById('root'), {childList: true, subtree: true});

        return () => {
            observer.disconnect();
            scheduledScroll.abort();
        };
    }, [location, navigationType]);
}
