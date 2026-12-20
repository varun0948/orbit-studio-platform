import {useRef, useState} from 'react';
import {DashboardFrame, Feedback, ResourceState} from '../component/WorkspaceUI.jsx';
import useMutation from '../hooks/useMutation.js';
import useResource from '../hooks/useResource.js';
import {websiteDefaults} from '../lib/websiteSettings.js';

const settingsPath = '/api/admin/website-settings';

function SettingsForm({settings, reload}) {
    const [version, setVersion] = useState(settings.version);
    const [content, setContent] = useState(settings.content ?? websiteDefaults);
    const [faq, setFaq] = useState(() =>
        (settings.content ?? websiteDefaults).faq.map((item, id) => ({...item, id})));
    const nextFaqId = useRef(faq.length);
    const mutation = useMutation();

    function updateField(event) {
        const {name, value} = event.currentTarget;
        setContent(current => ({...current, [name]: value}));
    }

    function updateFaq(id, field, value) {
        setFaq(current => current.map(item => item.id === id ? {...item, [field]: value} : item));
    }

    async function publish(event) {
        event.preventDefault();
        const result = await mutation.run(settingsPath, {
            method: 'PATCH',
            body: {version, content: {...content, faq: faq.map(({question, answer}) => ({question, answer}))}},
        }, 'Website changes published.');
        if (result) {
            setVersion(result.data.version);
            setContent(result.data.content);
            setFaq(result.data.content.faq.map((item, index) => ({...item, id: faq[index].id})));
        }
    }

    return <form className="surface-card panel-pad stack-form" onSubmit={publish}>
        <fieldset disabled={mutation.pending}>
            <h2 className="panel-title">Homepage</h2>
            <label className="field-label">Short introduction
                <input className="field-control" name="homepageEyebrow" maxLength="80" value={content.homepageEyebrow} onChange={updateField}/>
            </label>
            <label className="field-label">Main heading
                <input className="field-control" name="homepageTitle" maxLength="120" required value={content.homepageTitle} onChange={updateField}/>
            </label>
            <label className="field-label">Description
                <textarea className="field-control" name="homepageDescription" rows="3" maxLength="600" required value={content.homepageDescription} onChange={updateField}/>
            </label>

            <h2 className="panel-title">Public contact details</h2>
            <div className="two-fields">
                <label className="field-label">Email
                    <input className="field-control" type="email" name="contactEmail" maxLength="254" value={content.contactEmail} onChange={updateField}/>
                </label>
                <label className="field-label">Phone
                    <input className="field-control" type="tel" name="contactPhone" maxLength="16" placeholder="+919876543210" value={content.contactPhone} onChange={updateField}/>
                </label>
            </div>
            <p className="field-help">These appear on the public site. Use an international phone number or leave the field blank.</p>

            <h2 className="panel-title">Frequently asked questions</h2>
            {faq.map((item, index) => <div className="surface-card panel-pad stack-form" key={item.id}>
                <label className="field-label">Question {index + 1}
                    <input className="field-control" maxLength="160" required value={item.question} onChange={event => updateFaq(item.id, 'question', event.target.value)}/>
                </label>
                <label className="field-label">Answer {index + 1}
                    <textarea className="field-control" rows="3" maxLength="600" required value={item.answer} onChange={event => updateFaq(item.id, 'answer', event.target.value)}/>
                </label>
                <button type="button" className="button-quiet" onClick={() => setFaq(current => current.filter(row => row.id !== item.id))}>Remove question {index + 1}</button>
            </div>)}
            <button type="button" className="button-secondary" disabled={faq.length >= 10} onClick={() => {
                const id = nextFaqId.current++;
                setFaq(current => [...current, {id, question: '', answer: ''}]);
            }}>Add a question</button>

            <h2 className="panel-title">Policies</h2>
            <p className="field-help">Policy copy is published as plain text. The terms also appear during registration.</p>
            <label className="field-label">Terms and conditions
                <textarea className="field-control" name="terms" rows="7" maxLength="2500" required value={content.terms} onChange={updateField}/>
            </label>
            <label className="field-label">Privacy policy
                <textarea className="field-control" name="privacy" rows="5" maxLength="2500" value={content.privacy} onChange={updateField}/>
            </label>
            <label className="field-label">Cancellation policy
                <textarea className="field-control" name="cancellation" rows="5" maxLength="2500" value={content.cancellation} onChange={updateField}/>
            </label>

            <Feedback mutation={mutation}/>
            <div className="action-row">
                <button className="button-primary" type="submit">{mutation.pending ? 'Publishing…' : 'Publish changes'}</button>
                {mutation.problem?.code === 'STALE_VERSION' &&
                    <button type="button" className="button-secondary" onClick={reload}>Reload published settings</button>}
            </div>
        </fieldset>
    </form>;
}

export default function AdminWebsiteSettings() {
    const resource = useResource(settingsPath);
    return <DashboardFrame admin eyebrow="Administration" title="Website settings"
        intro="Manage the homepage introduction, public contacts, FAQs, and policies.">
        <ResourceState resource={resource}>
            {resource.data && <SettingsForm key={resource.data.version} settings={resource.data} reload={resource.refresh}/>}
        </ResourceState>
    </DashboardFrame>;
}
