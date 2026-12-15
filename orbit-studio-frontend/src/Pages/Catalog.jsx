import {useEffect, useMemo, useRef, useState} from 'react';
import {BriefcaseBusiness, CalendarDays, ChevronDown, LayoutGrid, Laptop, Presentation, RefreshCw, Search, SlidersHorizontal, X} from 'lucide-react';
import {useSearchParams} from 'react-router';
import WorkspaceCard from '../component/WorkspaceCard.jsx';
import {CheckOptions, Pagination, ResourceState} from '../component/WorkspaceUI.jsx';
import {useAuth} from '../context/authContext.js';
import useResource from '../hooks/useResource.js';
import {
    advancedCatalogDefaults, catalogApiQuery, catalogDateSummary, catalogDraft, catalogFilterChips, catalogSearchParams,
    catalogLocationDefaults, catalogSortOptions, catalogTime, catalogWorkdays, removeCatalogFilter,
} from '../lib/catalogSearch.js';
import {styles, types} from '../lib/workspace.js';
import './Catalog.css';

const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const browserZone = localZone === 'Asia/Calcutta' ? 'Asia/Kolkata' : localZone;
const intents = [
    {value: '', label: 'Browse all', icon: LayoutGrid},
    {value: 'quiet', label: catalogWorkdays.quiet, icon: Laptop},
    {value: 'collaborative', label: catalogWorkdays.collaborative, icon: BriefcaseBusiness},
    {value: 'client_facing', label: catalogWorkdays.client_facing, icon: Presentation},
];

function CatalogFilterDialog({dialog, draft, change, reset, submit, amenityOptions, amenities, error}) {
    return <dialog ref={dialog} id="catalog-more-filters" className="catalog-filter-dialog" aria-labelledby="catalog-filters-heading"
        onClick={event => {if (event.target === event.currentTarget) dialog.current.close();}}>
        <form className="catalog-filter-panel" onSubmit={submit} noValidate>
            <header className="catalog-filter-header">
                <h2 id="catalog-filters-heading">More filters</h2>
                <button type="button" className="button-quiet" onClick={() => dialog.current.close()} autoFocus>
                    <X size={20} aria-hidden="true"/> Close
                </button>
            </header>
            <div className="catalog-filter-body">
                {error && <p className="form-problem" role="alert">{error}</p>}
                <label className="field-label">Space type
                    <select className="field-control" value={draft.type} onChange={event => change('type', event.target.value)}>
                        <option value="">All spaces</option>
                        {Object.entries(types).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                </label>
                <label className="field-label">Maximum budget (₹ {draft.startLocal && draft.endLocal ? 'total' : 'per hour'})
                    <input className="field-control" type="number" min="0" step="0.01" value={draft.budget}
                        onChange={event => change('budget', event.target.value)} placeholder="No maximum"/>
                    <span className="field-help">Covers everyone in your search.</span>
                </label>
                <div className="two-fields">
                    <label className="field-label">Min. area (sq ft)
                        <input className="field-control" type="number" min="1" value={draft.minAreaSqFt}
                            onChange={event => change('minAreaSqFt', event.target.value)} placeholder="Any"/>
                    </label>
                    <label className="field-label">Max. area (sq ft)
                        <input className="field-control" type="number" min={draft.minAreaSqFt || '1'} value={draft.maxAreaSqFt}
                            onChange={event => change('maxAreaSqFt', event.target.value)} placeholder="Any"/>
                    </label>
                </div>
                {amenities.status === 'error' ? <div className="form-problem" role="alert">
                    <p>{amenities.error}</p>
                    <button type="button" className="button-quiet" onClick={amenities.refresh}>Retry amenities</button>
                </div> : Object.keys(amenityOptions).length > 0 && <CheckOptions legend="Required amenities"
                    options={amenityOptions} selected={draft.requiredAmenities} onChange={values => change('requiredAmenities', values)}/>}
                <details className="optional-filters">
                    <summary>Matching preferences</summary>
                    <p className="field-help">These preferences help order results when you sort by Best match.</p>
                    <label className="field-label">Preferred work style
                        <select className="field-control" value={draft.workStyle} onChange={event => change('workStyle', event.target.value)}>
                            <option value="">No preference</option>
                            {Object.entries(styles).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                        </select>
                    </label>
                    {Object.keys(amenityOptions).length > 0 && <CheckOptions legend="Nice-to-have amenities"
                        options={amenityOptions} selected={draft.preferredAmenities} onChange={values => change('preferredAmenities', values)}/>}
                </details>
            </div>
            <footer className="catalog-filter-footer">
                <button className="button-quiet" type="button" onClick={reset}>Reset filters</button>
                <button className="button-primary" type="submit">Apply filters</button>
            </footer>
        </form>
    </dialog>;
}

export default function Catalog() {
    const [urlParams, setParams] = useSearchParams();
    const {user} = useAuth();
    const preferredLocation = user?.preferredLocation;
    const params = useMemo(() => catalogLocationDefaults(urlParams, preferredLocation), [urlParams, preferredLocation]);
    const query = params.toString();
    const [draftState, setDraftState] = useState(() => ({query, values: catalogDraft(params, browserZone)}));
    const draft = draftState.query === query ? draftState.values : catalogDraft(params, browserZone);
    const [searchError, setSearchError] = useState('');
    const [dateOpen, setDateOpen] = useState(false);
    const [filterDraft, setFilterDraft] = useState(draft);
    const [filterError, setFilterError] = useState('');
    const resultHeading = useRef(null);
    const focusResults = useRef(false);
    const filterDialog = useRef(null);
    const amenities = useResource('/api/amenities');
    const locations = useResource('/api/workspaces/locations');
    const apiQuery = useMemo(() => catalogApiQuery(params), [params]);
    const dated = params.has('startAt') && params.has('endAt');
    const results = useResource('/api/workspaces?' + apiQuery, {live: dated});
    const page = Number(results.payload?.page || params.get('page') || 1);
    const resultCount = results.payload?.total ?? 0;
    const amenityOptions = Object.fromEntries((amenities.data || []).map(item => [item.slug, item.name]));
    const cities = locations.data || [];
    const hasDates = Boolean(draft.startLocal || draft.endLocal);
    const selectedStyle = params.get('workStyle') || '';
    const selectedSort = params.get('sort') || 'match';
    const selectedCity = cities.find(location => location.city.toLowerCase() === draft.city.toLowerCase());
    const cityOptions = cities.map(location => location.city);
    if (draft.city && !selectedCity) cityOptions.push(draft.city);
    const localities = selectedCity?.localities.map(location => location.name) || [];
    const selectedLocality = localities.find(name => name.toLowerCase() === draft.locality.toLowerCase());
    if (draft.locality && !selectedLocality) localities.push(draft.locality);
    const timeZones = [...new Set([browserZone, 'Asia/Kolkata', draft.timeZone,
        ...cities.flatMap(city => city.localities.flatMap(locality => locality.timeZones || []))])];
    const appliedZone = params.get('timeZone') || browserZone;
    const chips = catalogFilterChips(params, amenityOptions, appliedZone);

    useEffect(() => {
        if (!focusResults.current || results.status === 'loading') return;
        focusResults.current = false;
        resultHeading.current?.focus({preventScroll: true});
        resultHeading.current?.scrollIntoView({block: 'start'});
    }, [query, results.status]);

    useEffect(() => {
        if (filterDialog.current?.open) filterDialog.current.close();
    }, [query]);

    function changeSearch(changes) {
        setDraftState({query, values: {...draft, ...changes}});
        setSearchError('');
    }

    function changeFilter(field, value) {
        setFilterDraft(current => ({...current, [field]: value}));
        setFilterError('');
    }

    function openFilters() {
        setFilterDraft(draft);
        setFilterError('');
        filterDialog.current?.showModal();
    }

    function commit(next, {moveFocus = false, pending} = {}) {
        next.set('page', '1');
        next.set('searchId', crypto.randomUUID());
        if (pending) setDraftState({query: next.toString(), values: pending});
        setSearchError('');
        focusResults.current = moveFocus;
        setParams(next);
    }

    function submit(event, fromFilters = false) {
        event.preventDefault();
        try {
            const next = catalogSearchParams(fromFilters ? filterDraft : draft, params.get('pageSize'));
            if (fromFilters) filterDialog.current.close();
            setDateOpen(false);
            commit(next, {moveFocus: true});
        } catch (problem) {
            if (fromFilters) setFilterError(problem.message);
            else {
                setSearchError(problem.message);
                if (hasDates || draft.availableOnly) setDateOpen(true);
            }
        }
    }

    function chooseWorkday(workStyle) {
        const next = new URLSearchParams(params);
        if (workStyle) {
            if (selectedStyle === workStyle && selectedSort === 'match') return;
            next.set('workStyle', workStyle);
            next.set('sort', 'match');
        } else {
            if (!selectedStyle) return;
            next.delete('workStyle');
        }
        commit(next, {pending: {...draft, workStyle, sort: next.get('sort') || 'match'}});
    }

    function sortResults(sort) {
        const next = new URLSearchParams(params);
        next.set('sort', sort);
        commit(next, {pending: {...draft, sort}});
    }

    function clearSearch() {
        const next = new URLSearchParams();
        if (params.has('pageSize')) next.set('pageSize', params.get('pageSize'));
        setDateOpen(false);
        commit(next, {moveFocus: true});
    }

    function goToPage(value) {
        const next = new URLSearchParams(params);
        next.set('page', String(value));
        focusResults.current = true;
        setParams(next);
    }

    return <main id="main-content" className="catalog-page">
        <section className="catalog-search-section" aria-labelledby="catalog-title">
            <div className="page-wrap catalog-shell">
                <header className="catalog-intro">
                    <h1 id="catalog-title">Find a workspace</h1>
                    <p>Browse shared desks, private cabins, and meeting rooms.</p>
                </header>
                <form className="catalog-search-form" aria-label="Find a workspace" onSubmit={submit} noValidate>
                    <div className="catalog-search-bar">
                        <div className="catalog-search-location">
                            <label className="field-label">City
                                <select className="field-control" name="city" value={selectedCity?.city || draft.city}
                                    onChange={event => changeSearch({city: event.target.value, locality: ''})}>
                                    <option value="">All cities</option>
                                    {cityOptions.map(city => <option key={city}>{city}</option>)}
                                </select>
                            </label>
                            <label className="field-label">Neighbourhood
                                <select className="field-control" name="locality" value={selectedLocality || draft.locality} disabled={!draft.city}
                                    onChange={event => changeSearch({locality: event.target.value})}>
                                    <option value="">{draft.city ? 'All areas' : 'Choose a city'}</option>
                                    {localities.map(locality => <option key={locality}>{locality}</option>)}
                                </select>
                            </label>
                        </div>
                        <label className="field-label catalog-search-people">People
                            <input className="field-control" name="partySize" type="number" min="1" max="10000" value={draft.partySize}
                                onChange={event => changeSearch({partySize: event.target.value})} required/>
                        </label>
                        <div className="catalog-date-control">
                            <span id="catalog-date-label" className="field-label">Date &amp; time</span>
                            <button type="button" className="field-control catalog-date-toggle" aria-expanded={dateOpen}
                                aria-controls="catalog-dates" aria-labelledby="catalog-date-label catalog-date-summary"
                                onClick={() => setDateOpen(value => !value)}>
                                <CalendarDays size={18} aria-hidden="true"/>
                                <span id="catalog-date-summary">{catalogDateSummary(draft)}</span>
                                <ChevronDown size={15} aria-hidden="true"/>
                            </button>
                        </div>
                        <button className="button-primary catalog-submit" type="submit"><Search size={19} aria-hidden="true"/> Find spaces</button>
                    </div>
                    {searchError && <p className="form-problem catalog-search-error" role="alert">{searchError}</p>}
                    <fieldset className="catalog-date-panel" id="catalog-dates" hidden={!dateOpen}>
                        <legend className="sr-only">Availability dates</legend>
                        <label className="field-label">Start
                            <input className="field-control" name="startLocal" type="datetime-local" step="1800"
                                value={draft.startLocal} onChange={event => changeSearch({startLocal: event.target.value})}/>
                        </label>
                        <label className="field-label">End
                            <input className="field-control" name="endLocal" type="datetime-local" step="1800"
                                value={draft.endLocal} onChange={event => changeSearch({endLocal: event.target.value})}/>
                        </label>
                        <label className="field-label">Time zone
                            <select className="field-control" value={draft.timeZone} onChange={event => changeSearch({timeZone: event.target.value})}>
                                {timeZones.map(zone => <option key={zone}>{zone}</option>)}
                            </select>
                        </label>
                        <div className="catalog-date-actions">
                            <label className="check-line">
                                <input type="checkbox" checked={draft.availableOnly} onChange={event => changeSearch({availableOnly: event.target.checked})}/>
                                Available spaces only
                            </label>
                            {hasDates && <button type="button" className="button-quiet"
                                onClick={() => changeSearch({startLocal: '', endLocal: '', availableOnly: false})}>Clear times</button>}
                        </div>
                        <p className="field-help">Half-hour slots, up to 8 hours, within the next 90 days.</p>
                    </fieldset>
                </form>
            </div>
        </section>

        <div className="page-wrap catalog-shell catalog-discovery">
            <section className="catalog-workday" aria-labelledby="catalog-workday-heading">
                <div className="catalog-workday-heading">
                    <h2 id="catalog-workday-heading">What are you here to do?</h2>
                    {selectedStyle && selectedSort !== 'match' && <p>Choose Best match to sort by work style.</p>}
                </div>
                <div className="catalog-workday-options" role="group" aria-labelledby="catalog-workday-heading">
                    {intents.map(({value, label, icon: Icon}) => <button className="catalog-intent" type="button" key={value}
                        aria-pressed={selectedStyle === value} onClick={() => chooseWorkday(value)}>
                        <Icon size={18} aria-hidden="true"/>{label}
                    </button>)}
                </div>
            </section>

            <section className="catalog-results" aria-label="Workspace results" aria-busy={results.status === 'loading'}>
                <div className="catalog-results-heading">
                    <h2 ref={resultHeading} tabIndex="-1" aria-live="polite">
                        {results.status === 'success' ? resultCount + (resultCount === 1 ? ' space found' : ' spaces found') : 'Workspace results'}
                    </h2>
                    <div className="catalog-results-controls">
                        <label className="field-label catalog-sort"><span className="catalog-sort-label">Sort by</span>
                            <select className="field-control" value={selectedSort} onChange={event => sortResults(event.target.value)}>
                                {Object.entries(catalogSortOptions).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                            </select>
                        </label>
                        <button className="button-secondary catalog-more-filters" type="button" aria-haspopup="dialog" aria-controls="catalog-more-filters" onClick={openFilters}>
                            <SlidersHorizontal size={17} aria-hidden="true"/> More filters
                        </button>
                    </div>
                </div>
                {chips.length > 0 && <div className="filter-chips" aria-label="Active search filters">
                    {chips.map(({key, value, label}, index) => <button type="button" key={key + ':' + value + ':' + index}
                        aria-label={'Remove ' + label} onClick={() => commit(removeCatalogFilter(params, key, value), {moveFocus: true})}>
                        {label} <span aria-hidden="true">×</span>
                    </button>)}
                    <button className="catalog-clear-filters" type="button" onClick={clearSearch}>Clear all</button>
                </div>}
                {dated && <div className={'availability-note catalog-availability' + (!results.fresh ? ' needs-refresh' : '')}>
                    <p>{results.fresh ? 'Availability checked ' + catalogTime(results.payload?.checkedAt || results.receivedAt, appliedZone) + '.'
                        : results.status === 'loading' ? 'Checking availability for your selected time.' : 'Availability needs refreshing.'}</p>
                    {results.error && results.data && <p role="alert">{results.error} Showing the last workspace results.</p>}
                    <button className="button-quiet" type="button" onClick={results.refresh}>
                        <RefreshCw size={16} aria-hidden="true"/> Refresh availability
                    </button>
                </div>}
                <ResourceState resource={results} allowEmpty>
                    {results.data?.length ? <ul className="catalog-results-grid" role="list">
                        {results.data.map(workspace => <li key={workspace.id}>
                            <WorkspaceCard workspace={workspace} variant="catalog" headingLevel={3} search={query}
                                partySize={Number(params.get('partySize') || 1)} showAvailability={dated && results.fresh}/>
                        </li>)}
                    </ul> : <div className="catalog-empty">
                        <h3>No spaces found</h3>
                        <p>{chips.length ? 'Try another neighbourhood, a different time, or fewer filters.' : 'Check back as more workspaces become available.'}</p>
                        {chips.length > 0 && <button type="button" className="button-secondary" onClick={clearSearch}>Clear filters</button>}
                    </div>}
                </ResourceState>
                <Pagination resource={results} page={page} size={Number(results.payload?.pageSize || 9)} onPage={goToPage}/>
            </section>
        </div>

        <CatalogFilterDialog dialog={filterDialog} draft={filterDraft} change={changeFilter} amenityOptions={amenityOptions}
            amenities={amenities} error={filterError} submit={event => submit(event, true)}
            reset={() => {setFilterDraft(current => ({...current, ...advancedCatalogDefaults})); setFilterError('');}}/>
    </main>;
}
