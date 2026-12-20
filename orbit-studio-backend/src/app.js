import express from 'express';
import cookieParser from 'cookie-parser';
import pool from './db.js';
import authRoutes, { adminSessionRoutes, ownerAuthRoutes } from './Routes/authRoutes.js';
import profileRoutes from './Routes/profileRoutes.js';
import { applicationRoutes, adminManagementRoutes } from './Routes/managementRoutes.js';
import { adminWorkspaceRoutes, ownerWorkspaceRoutes } from './Routes/workspaceManagementRoutes.js';
import { catalogRoutes, publicAmenities } from './Routes/catalogRoutes.js';
import { adminBookingRoutes, bookingRoutes, ownerBookingRoutes } from './Routes/bookingRoutes.js';
import { adminWebsiteSettingsRoutes, websiteSettingsRoutes } from './Routes/websiteSettingsRoutes.js';
import { inquiryRoutes, ownerInquiryRoutes } from './Routes/inquiryRoutes.js';
import { reportRoutes } from './Routes/reportRoutes.js';
import { liveWorkspaceRoutes } from './Routes/monitorRoutes.js';
import { adminSupportRoutes, memberSupportRoutes } from './Routes/supportRoutes.js';
import { requireAdminSession, requireOwnerSession, requireRoles, requireSession } from './sessions.js';
import { checkMutation, checkObjectBody, handleError, noStore, notFound, requestLog } from './http.js';

const app = express();
app.disable('x-powered-by');
if (process.env.TRUST_PROXY_HOPS) app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS));
if (process.env.HTTP_LOGS === 'true' || process.env.NODE_ENV === 'production') app.use('/api', requestLog);

app.use(['/api/auth', '/api/profile', '/api/owner-applications', '/api/owner', '/api/admin', '/api/bookings', '/api/inquiries', '/api/support'], noStore);
app.use('/api', checkMutation, express.json({ limit: '64kb' }), checkObjectBody, cookieParser());
app.use('/api/auth', authRoutes);
app.use('/api/profile', requireSession, profileRoutes);
app.use('/api/owner-applications', requireSession, applicationRoutes);
app.use('/api/owner/auth', ownerAuthRoutes);
app.use('/api/owner', requireOwnerSession);
app.use('/api/owner/profile', profileRoutes);
app.use('/api/owner/workspaces', ownerWorkspaceRoutes);
app.use('/api/owner/bookings', ownerBookingRoutes);
app.use('/api/owner/inquiries', ownerInquiryRoutes);
app.use('/api/admin/auth', adminSessionRoutes);
app.use('/api/admin', requireAdminSession, adminManagementRoutes);
app.use('/api/admin/workspaces', adminWorkspaceRoutes);
app.use('/api/admin/live-workspaces', liveWorkspaceRoutes);
app.use('/api/admin/bookings', adminBookingRoutes);
app.use('/api/admin/website-settings', adminWebsiteSettingsRoutes);
app.use('/api/admin/support/tickets', adminSupportRoutes);
app.use('/api/admin', reportRoutes);
app.get('/api/amenities', publicAmenities);
app.use('/api/website-settings', noStore, websiteSettingsRoutes);
app.use('/api/workspaces', catalogRoutes);
app.use('/api/bookings', requireSession, requireRoles('user'), bookingRoutes);
app.use('/api/inquiries', requireSession, requireRoles('user', 'owner'), inquiryRoutes);
app.use('/api/support/tickets', requireSession, requireRoles('user', 'owner'), memberSupportRoutes);

app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', message: 'Orbit Studio API is running' });
});

app.get('/api/health/db', async (req, res) => {
    try {
        const { rows: [connection] } = await pool.query('SELECT current_database() AS database_name');
        res.json({
            status: 'ok',
            database: connection.database_name,
            message: 'PostgreSQL connection successful',
        });
    } catch (error) {
        console.error('Database connection failed:', error.code ?? error.name);
        res.status(503).json({ status: 'error', message: 'Database connection failed' });
    }
});

app.use('/api', () => { throw notFound(); });
app.use(handleError);

export default app;
