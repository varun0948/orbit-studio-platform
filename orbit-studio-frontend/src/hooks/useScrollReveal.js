import {useEffect} from 'react';

export default function useScrollReveal(rootRef) {
    useEffect(() => {
        const root = rootRef.current;
        if (!root || !('IntersectionObserver' in window)) return;

        const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
        const observer = new IntersectionObserver((entries) => {
            for (const entry of entries) {
                if (!entry.isIntersecting) continue;
                entry.target.classList.add('is-visible');
                observer.unobserve(entry.target);
            }
        }, {
            threshold: 0.08,
            rootMargin: '0px 0px -24px 0px',
        });

        function stopObserving() {
            observer.disconnect();
            root.classList.remove('reveal-ready');
        }

        function syncMotionPreference() {
            stopObserving();
            if (motionPreference.matches) return;

            for (const element of root.querySelectorAll('[data-reveal]')) {
                if (!element.classList.contains('is-visible')) observer.observe(element);
            }

            root.classList.add('reveal-ready');
        }

        function revealFocusedContent(event) {
            const target = event.target.closest('[data-reveal]');
            if (!target) return;
            target.classList.add('is-visible');
            observer.unobserve(target);
        }

        syncMotionPreference();
        const additions = new MutationObserver(() => {
            if (motionPreference.matches) return;
            for (const element of root.querySelectorAll('[data-reveal]:not(.is-visible)')) observer.observe(element);
        });
        additions.observe(root, {childList: true, subtree: true});
        motionPreference.addEventListener('change', syncMotionPreference);
        root.addEventListener('focusin', revealFocusedContent);

        return () => {
            stopObserving();
            additions.disconnect();
            motionPreference.removeEventListener('change', syncMotionPreference);
            root.removeEventListener('focusin', revealFocusedContent);
        };
    }, [rootRef]);
}
