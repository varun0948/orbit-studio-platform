import 'dotenv/config';
import app from './app.js';
import {deliveryMode} from './delivery.js';
import {dispatchOutbox} from './outbox.js';

const port = Number(process.env.PORT || 5000);
const host = process.env.API_HOST || 'localhost';
const server = app.listen(port, host, () => {
    console.log(`Orbit Studio API running at http://${host}:${port}`);
    if (deliveryMode() !== 'provider') return;

    function startEmailDelivery(scope) {
        let running = false;
        async function deliverEmails() {
            if (running) return;
            running = true;
            try {
                const {failed = 0, pending = 0} = await dispatchOutbox({scope});
                if (failed || pending) console.warn(JSON.stringify({event: 'email_delivery', scope, failed, pending}));
            } catch (error) {
                const code = typeof error.code === 'string' && /^[A-Z0-9_]+$/.test(error.code) ? error.code : 'UNKNOWN';
                console.error(JSON.stringify({event: 'email_dispatch_error', scope, code}));
            } finally {
                running = false;
            }
        }

        const timer = setInterval(deliverEmails, 5000);
        timer.unref();
        server.once('close', () => clearInterval(timer));
        void deliverEmails();
    }

    startEmailDelivery('account');
    startEmailDelivery('booking');
});
