import {lazy, Suspense} from 'react';
import {BrowserRouter, Navigate, Outlet, Route, Routes, useLocation} from 'react-router';
import AuthProvider from './context/AuthProvider.jsx';
import {accountActivityPath, adminDashboardPath, ownerDashboardPath} from './lib/routes.js';
import AppShell from './component/AppShell.jsx';
import AdminShell from './component/AdminShell.jsx';
import {GuestOnlyRoute, ProtectedRoute} from './component/RouteStates.jsx';
import WorkspaceCatalogAccess from './component/WorkspaceCatalogAccess.jsx';
import useNavigationScroll from './hooks/useNavigationScroll.js';
import {brandName} from './lib/siteDetails.js';

const About = lazy(() => import('./Pages/About.jsx'));
const Account = lazy(() => import('./Pages/ProfileSettings.jsx'));
const AccountEmail = lazy(() => import('./Pages/AccountEmail.jsx'));
const Amenities = lazy(() => import('./Pages/Amenities.jsx'));
const Perks = lazy(() => import('./Pages/Perks.jsx'));
const Plans = lazy(() => import('./Pages/Plans.jsx'));
const PlanDetail = lazy(() => import('./Pages/PlanDetail.jsx'));
const Catalog = lazy(() => import('./Pages/Catalog.jsx'));
const Home = lazy(() => import('./Pages/Home.jsx'));
const Gallery = lazy(() => import('./Pages/Gallery.jsx'));
const TourRequest = lazy(() => import('./Pages/TourRequest.jsx'));
const InquiryDetail = lazy(() => import('./Pages/InquiryDetail.jsx'));
const MyInquiries = lazy(() => import('./Pages/MyInquiries.jsx'));
const Support = lazy(() => import('./Pages/Support.jsx'));
const Locations = lazy(() => import('./Pages/Locations.jsx'));
const ContactUs = lazy(() => import('./Pages/ContactUs.jsx'));
const Login = lazy(() => import('./Pages/Login.jsx'));
const NotFound = lazy(() => import('./Pages/NotFound.jsx'));
const OwnerApplication = lazy(() => import('./Pages/OwnerApplication.jsx'));
const Register = lazy(() => import('./Pages/Register.jsx'));
const Dashboard = lazy(() => import('./Pages/Dashboard.jsx'));
const OwnerDashboard = lazy(() => import('./Pages/OwnerDashboard.jsx'));
const Bookings = lazy(() => import('./Pages/Bookings.jsx'));
const BookingDetail = lazy(() => import('./Pages/Bookings.jsx').then(module => ({default:module.BookingDetail})));
const OwnerWorkspaces = lazy(() => import('./Pages/OwnerWorkspaces.jsx'));
const WorkspaceEditor = lazy(() => import('./Pages/OwnerWorkspaces.jsx').then(module => ({default:module.WorkspaceEditor})));
const OwnerSchedule = lazy(() => import('./Pages/OwnerSchedule.jsx'));
const AdminDashboard = lazy(() => import('./Pages/Admin.jsx'));
const AdminAccounts = lazy(() => import('./Pages/AdminAccounts.jsx'));
const AdminWebsiteSettings = lazy(() => import('./Pages/AdminWebsiteSettings.jsx'));
const WebsitePolicies = lazy(() => import('./Pages/WebsitePolicies.jsx'));
const AdminLiveWorkspaces = lazy(() => import('./Pages/AdminLiveWorkspaces.jsx'));
const AdminManagement = lazy(() => import('./Pages/Admin.jsx').then(module => ({default:module.AdminManagement})));
const WorkspaceDetails = lazy(() => import('./Pages/WorkspaceDetails.jsx'));

function RouteLoading() {
    return (
        <main id="main-content" className="grid min-h-[68vh] place-items-center bg-ivory" aria-busy="true">
            <p className="font-bold text-forest" role="status">Opening {brandName}…</p>
        </main>
    );
}

function AccountEntry() {
    const {search} = useLocation();
    const activityPath = accountActivityPath(search);
    if (activityPath) return <Navigate to={activityPath} replace/>;
    return <Dashboard/>;
}

function LegacyDashboardRedirect() {
    const {pathname, search, hash} = useLocation();
    const accountPath = pathname.replace(/^\/dashboard(?=\/|$)/i, '/account');
    return <Navigate to={{pathname: accountPath, search, hash}} replace/>;
}

function DashboardRedirect({path}) {
    const {search, hash} = useLocation();
    return <Navigate to={{pathname: path, search, hash}} replace/>;
}

function NavigationScroll() {
    useNavigationScroll();
    return null;
}

export default function App() {
    return (
        <BrowserRouter>
            <NavigationScroll/>
            <Routes>
                <Route path="/dashboard" element={<LegacyDashboardRedirect/>}/>
                <Route path="/dashboard/bookings/*" element={<LegacyDashboardRedirect/>}/>
                <Route path="/dashboard/inquiries/*" element={<LegacyDashboardRedirect/>}/>
                <Route path="/verify-email" element={<Suspense fallback={<RouteLoading/>}><AccountEmail/></Suspense>}/>
                <Route path="/reset-password" element={<Suspense fallback={<RouteLoading/>}><AccountEmail reset/></Suspense>}/>
                <Route element={<AuthProvider portal="admin" key="admin"><Outlet/></AuthProvider>}>
                    <Route path="/admin/login" element={<Suspense fallback={<RouteLoading/>}><Login portal="admin"/></Suspense>}/>
                    <Route path="/admin" element={<DashboardRedirect path={adminDashboardPath}/>}/>
                    <Route element={<ProtectedRoute roles={['admin']} loginPath="/admin/login" logoutPath="/admin/login"/>}>
                        <Route element={<AdminShell routeFallback={<RouteLoading/>}/>}>
                            <Route path={adminDashboardPath} element={<AdminDashboard/>}/>
                            <Route path="/admin/live-workspaces" element={<AdminLiveWorkspaces/>}/>
                            <Route path="/admin/owners" element={<AdminManagement key="owners"/>}/>
                            <Route path="/admin/workspaces" element={<AdminManagement key="workspaces"/>}/>
                            <Route path="/admin/amenities" element={<AdminManagement key="amenities"/>}/>
                            <Route path="/admin/users" element={<AdminAccounts/>}/>
                            <Route path="/admin/bookings" element={<Bookings key="admin"/>}/>
                            <Route path="/admin/bookings/:id" element={<BookingDetail/>}/>
                            <Route path="/admin/settings" element={<AdminWebsiteSettings/>}/>
                            <Route path="/admin/contact-us" element={<ContactUs/>}/>
                            <Route path="/admin/support" element={<Support key="admin-support"/>}/>
                        </Route>
                    </Route>
                </Route>
                <Route element={<AuthProvider portal="owner" key="owner"><AppShell routeFallback={<RouteLoading/>}/></AuthProvider>}>
                    <Route path="/owner/login" element={<Login portal="owner"/>}/>
                    <Route path="/owner" element={<DashboardRedirect path={ownerDashboardPath}/>}/>
                    <Route element={<ProtectedRoute roles={['owner']} loginPath="/owner/login" logoutPath="/owner/login"/>}>
                        <Route path={ownerDashboardPath} element={<OwnerDashboard/>}/>
                        <Route path="/owner/workspaces" element={<OwnerWorkspaces/>}/>
                        <Route path="/owner/workspaces/new" element={<WorkspaceEditor key="new"/>}/>
                        <Route path="/owner/workspaces/:id/edit" element={<WorkspaceEditor/>}/>
                        <Route path="/owner/workspaces/:id/schedule" element={<OwnerSchedule/>}/>
                        <Route path="/owner/bookings" element={<Bookings/>}/>
                        <Route path="/owner/bookings/:id" element={<BookingDetail/>}/>
                        <Route path="/owner/inquiries" element={<MyInquiries/>}/>
                        <Route path="/owner/inquiries/:id" element={<InquiryDetail/>}/>
                        <Route path="/owner/profile" element={<Account/>}/>
                        <Route path="/owner/plans" element={<Plans/>}/>
                        <Route path="/owner/plans/:planId" element={<PlanDetail/>}/>
                        <Route path="/owner/gallery" element={<Gallery/>}/>
                        <Route path="/owner/about-us" element={<About/>}/>
                        <Route path="/owner/contact-us" element={<ContactUs/>}/>
                    </Route>
                </Route>
                <Route element={<WorkspaceCatalogAccess>
                    <AuthProvider key="member"><AppShell routeFallback={<RouteLoading/>}/></AuthProvider>
                </WorkspaceCatalogAccess>}>
                    <Route index element={<Home/>}/>
                    <Route path="/about-us" element={<About/>}/>
                    <Route path="/policies" element={<WebsitePolicies/>}/>
                    <Route path="/workspaces" element={<Catalog/>}/>
                    <Route path="/workspaces/:reference" element={<WorkspaceDetails/>}/>
                    <Route path="/amenities" element={<Amenities/>}/>
                    <Route path="/perks" element={<Perks/>}/>
                    <Route path="/plans" element={<Plans/>}/>
                    <Route path="/plans/sg-highway" element={<Navigate to="/locations" replace/>}/>
                    <Route path="/plans/:planId" element={<PlanDetail/>}/>
                    <Route path="/locations" element={<Locations/>}/>
                    <Route path="/gallery" element={<Gallery/>}/>
                    <Route path="/contact-us" element={<ContactUs/>}/>
                    <Route path="/request-tour" element={<TourRequest/>}/>
                    <Route path="/become-an-owner" element={<OwnerApplication/>}/>
                    <Route path="/apply-owner" element={<Navigate to="/become-an-owner" replace/>}/>

                    <Route path="/login" element={<Login/>}/>
                    <Route element={<GuestOnlyRoute/>}>
                        <Route path="/register" element={<Register/>}/>
                    </Route>
                    <Route element={<GuestOnlyRoute authenticatedPath="/become-an-owner"/>}>
                        <Route path="/owner/register" element={<Register owner/>}/>
                    </Route>

                    <Route element={<ProtectedRoute roles={['user', 'owner']}/>}>
                        <Route path="/account/bookings" element={<Bookings key="member"/>}/>
                        <Route path="/account/bookings/:id" element={<BookingDetail/>}/>
                        <Route path="/account/inquiries" element={<MyInquiries key="member"/>}/>
                        <Route path="/account/inquiries/:id" element={<InquiryDetail/>}/>
                    </Route>

                    <Route element={<ProtectedRoute roles={['user', 'owner']}/>}>
                        <Route path="/account" element={<AccountEntry/>}/>
                        <Route path="/account/profile" element={<Account/>}/>
                        <Route path="/account/support" element={<Support key="member-support"/>}/>
                    </Route>

                    <Route path="*" element={<NotFound/>}/>
                </Route>
            </Routes>
        </BrowserRouter>
    );
}
