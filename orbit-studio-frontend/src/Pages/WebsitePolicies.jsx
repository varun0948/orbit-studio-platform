import useWebsiteSettings from '../hooks/useWebsiteSettings.js';
import {websiteDefaults} from '../lib/websiteSettings.js';

export default function WebsitePolicies() {
    const settings = useWebsiteSettings();
    const content = settings ?? websiteDefaults;
    const policies = [
        ['Terms and conditions', content.terms],
        ['Privacy policy', content.privacy],
        ['Cancellation policy', content.cancellation],
    ];

    return <main id="main-content" className="dashboard-page">
        <div className="page-wrap dashboard-content">
            <header className="dashboard-heading">
                <h1>Website policies</h1>
            </header>
            <div className="data-list">
                {policies.map(([title, description]) => description && <section key={title} className="surface-card panel-pad">
                    <h2 className="panel-title">{title}</h2>
                    {!settings && <p className="field-help">Draft for local use</p>}
                    <p className="pre-wrap">{description}</p>
                </section>)}
            </div>
        </div>
    </main>;
}
