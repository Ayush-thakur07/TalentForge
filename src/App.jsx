import ManagePlan from './assets/Components/Dashboard/Subscription/ManagePlan';
import PaymentUpgradeModal from './assets/Components/Dashboard/Subscription/PaymentUpgradeModal';
import Profile from './assets/Components/Profile/Profile';
import PublicProfile from './assets/Components/Profile/PublicProfile';
import Dashboard from './assets/Components/Dashboard/Dashboard';
import './App.css';
import LandingPage from './pages/LandingPage';
import Header from './components/Header';
import Footer from './components/Footer';
import BrowseStudents from './assets/Components/Dashboard/BrowseStudents/BrowseStudents';
import NotificationsPage from './assets/Components/Dashboard/Notifications/NotificationsPage';
import Login from './assets/Components/Authentication/Login/Login';
import Signup from './assets/Components/Authentication/Signup/Signup';
import MentorApply from './assets/Components/Authentication/Signup/MentorApply';
import MentorPending from './assets/Components/Authentication/MentorPending';
import MentorQueue from './assets/Components/Dashboard/MentorQueue';
import ProtectedRoute from './components/ProtectedRoute';
import RoleWorkspacePlaceholder from './pages/RoleWorkspacePlaceholder';
import AdminMentors from './pages/AdminMentors';
import FacultyInvite from './pages/FacultyInvite';

import {
  BrowserRouter,
  Routes,
  Route,
  Navigate
} from 'react-router-dom';

import DashboardLayout from './assets/Components/Dashboard/DashboardLayout/DashboardLayout';

import { NotificationProvider } from './context/NotificationContext';
import { ApplicationProvider } from './context/ApplicationContext';

import SearchPage from './assets/Components/Dashboard/Search/SearchPage';
import Saved from './assets/Components/Saved/Saved';
import CollaborationPlanner from './assets/Components/Dashboard/CollaborationPlanner/CollaborationPlanner';
import ResumeBuilder from './assets/Components/Dashboard/ResumeBuilder/ResumeBuilder';
import ConnectionsPage from './assets/Components/Dashboard/Connections/ConnectionsPage';
import MessagesPage from './assets/Components/Dashboard/Messages/MessagesPage';
import NotFound from './pages/NotFound';
import BrowseOpenProjects from './pages/BrowseOpenProjects';

import { UserProvider } from './context/UserContext';
import { MessageProvider } from './context/MessageContext';
import ThemeProvider from './context/ThemeContext';


function AppRoutes() {

  return (
    <BrowserRouter>

      <ApplicationProvider>

        <PaymentUpgradeModal />

        <Routes>
          {/* Manage Plan */}
          <Route
            path="/manage-plan"
            element={
              <ProtectedRoute>
                <DashboardLayout>
                  <ManagePlan />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          {/* Login */}
          <Route
  path="/"
  element={
    <>
      <Header />
      <LandingPage />
      <Footer />
    </>
  }
/>

          <Route
            path="/login"
            element={<Login />}
          />

          {/* Signup */}
          <Route
            path="/signup"
            element={<Signup />}
          />

          <Route
            path="/mentor/apply"
            element={<MentorApply />}
          />

          <Route
            path="/invite/:token"
            element={<FacultyInvite />}
          />

          <Route
            path="/mentor/pending"
            element={
              <ProtectedRoute allowedRoles={["MENTOR"]} requiredStatus={null}>
                <MentorPending />
              </ProtectedRoute>
            }
          />

          <Route
            path="/mentor/queue"
            element={
              <ProtectedRoute allowedRoles={["MENTOR"]} requiredStatus="APPROVED">
                <MentorQueue />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]} requiredStatus="ACTIVE">
                <Navigate to="/admin/mentors" replace />
              </ProtectedRoute>
            }
          />

          <Route
            path="/admin/mentors"
            element={
              <ProtectedRoute allowedRoles={["ADMIN"]} requiredStatus="ACTIVE">
                <AdminMentors />
              </ProtectedRoute>
            }
          />

          <Route
            path="/recruiter"
            element={
              <ProtectedRoute allowedRoles={["RECRUITER"]} requiredStatus="ACTIVE">
                <RoleWorkspacePlaceholder title="Recruiter workspace" />
              </ProtectedRoute>
            }
          />

          <Route
            path="/account/unavailable"
            element={<RoleWorkspacePlaceholder title="Account access unavailable" />}
          />

          {/* Dashboard */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />

          {/* Browse Students */}
          <Route
            path="/students"
            element={
              <ProtectedRoute>
                <DashboardLayout>
                  <BrowseStudents />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          {/* Browse Projects */}
          <Route
            path="/projects"
            element={
              <ProtectedRoute>
                <DashboardLayout>
                  <BrowseOpenProjects />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          {/* Connections */}
          <Route
            path="/connections"
            element={
              <ProtectedRoute>
                <DashboardLayout>
                  <ConnectionsPage />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          {/* Messages */}
          <Route
            path="/messages"
            element={
              <ProtectedRoute>
                <DashboardLayout>
                  <MessagesPage />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          {/* Profile */}
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <DashboardLayout>
                  <Profile />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          <Route
            path="/profile/:uid"
            element={
              <ProtectedRoute allowedRoles={["STUDENT", "MENTOR"]} requiredStatus={null}>
                <DashboardLayout>
                  <PublicProfile />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          {/* Saved */}
          <Route
            path="/saved"
            element={
              <ProtectedRoute>
                <DashboardLayout>
                  <Saved />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          {/* Notifications */}
          <Route
            path="/notifications"
            element={
              <ProtectedRoute>
                <DashboardLayout>
                  <NotificationsPage />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          {/* Search */}
          <Route
            path="/search"
            element={
              <ProtectedRoute>
                <DashboardLayout>
                  <SearchPage />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          {/* Collaboration Planner */}
          <Route
            path="/schedule"
            element={
              <ProtectedRoute>
                <DashboardLayout>
                  <CollaborationPlanner />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          {/* Resume Builder */}
          <Route
            path="/resume-builder"
            element={
              <ProtectedRoute>
                <DashboardLayout>
                  <ResumeBuilder />
                </DashboardLayout>
              </ProtectedRoute>
            }
          />

          {/* 404 Not Found Page */}
          <Route
            path="*"
            element={<NotFound />}
          />

        </Routes>

      </ApplicationProvider>

    </BrowserRouter>
  );
}


function App() {

  return (
    <ThemeProvider>
      <UserProvider>

        <NotificationProvider>

          <MessageProvider>

            <AppRoutes />

          </MessageProvider>

        </NotificationProvider>

      </UserProvider>
    </ThemeProvider>
  );
}


export default App;