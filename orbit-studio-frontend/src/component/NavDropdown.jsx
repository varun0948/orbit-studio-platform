import {useEffect, useId, useRef} from 'react';
import {ChevronDown} from 'lucide-react';
import {NavLink} from 'react-router';

function desktopHover(event) {
    return event.pointerType === 'mouse' && window.matchMedia('(min-width: 80rem) and (hover: hover) and (pointer: fine)').matches;
}

export default function NavDropdown({label, to, open, active = false, onOpen, onClose, children, wide = false}) {
    const id = useId();
    const root = useRef(null);
    const trigger = useRef(null);
    const panel = useRef(null);

    useEffect(() => {
        if (!open) return;
        function outside(event) {
            if (!root.current?.contains(event.target)) onClose();
        }
        document.addEventListener('pointerdown', outside);
        return () => document.removeEventListener('pointerdown', outside);
    }, [open, onClose]);

    function keyDown(event) {
        const links = [...(panel.current?.querySelectorAll('a[href]') || [])];
        if (event.key === 'Escape' && open) {
            event.preventDefault();
            event.stopPropagation();
            onClose();
            if (!to || panel.current?.contains(document.activeElement)) trigger.current?.focus();
        } else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
            event.preventDefault();
            if (!open) onOpen();
            const current = links.indexOf(document.activeElement);
            const index = event.key === 'Home' ? 0 : event.key === 'End' ? links.length - 1
                : current < 0 ? (event.key === 'ArrowUp' ? links.length - 1 : 0)
                    : (current + (event.key === 'ArrowUp' ? -1 : 1) + links.length) % links.length;
            requestAnimationFrame(() => links[index]?.focus());
        }
    }

    const linkClass = `site-nav-link${active ? ' is-active' : ''}`;
    const toggle = <button
        ref={trigger}
        className={`nav-disclosure-trigger ${to ? 'nav-disclosure-toggle' : linkClass}`}
        type="button"
        aria-label={to ? `${label} submenu` : undefined}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => open ? onClose() : onOpen()}
    >
        {!to && label}<ChevronDown size={14} aria-hidden="true"/>
    </button>;

    return <div ref={root} className={`nav-disclosure${open ? ' is-open' : ''}${wide ? ' nav-disclosure-wide' : ''}`}
        onPointerEnter={event => {if (desktopHover(event)) onOpen();}}
        onPointerLeave={event => {if (desktopHover(event) && !root.current?.contains(document.activeElement)) onClose();}}
        onBlur={event => {if (!event.currentTarget.contains(event.relatedTarget)) onClose();}}
        onKeyDown={keyDown}>
        {to ? <div className="nav-disclosure-heading">
            <NavLink className={linkClass} to={to} end>{label}</NavLink>
            {toggle}
        </div> : toggle}
        <div ref={panel} className="nav-dropdown-panel" id={id} inert={!open} aria-hidden={!open}>{children}</div>
    </div>;
}
