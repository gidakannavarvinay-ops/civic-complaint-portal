import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './components/AppLayout.tsx';
import { ProtectedRoute } from './components/ProtectedRoute.tsx';
import { AuthProvider } from './context/AuthContext.tsx';
import { AdminAnalytics } from './pages/admin/AdminAnalytics.tsx';
import { AdminEscalated } from './pages/admin/AdminEscalated.tsx';
import { AdminUsers } from './pages/admin/AdminUsers.tsx';
import { AdminWards } from './pages/admin/AdminWards.tsx';
import { ComplaintDetail } from './pages/citizen/ComplaintDetail.tsx';
import { FileComplaint } from './pages/citizen/FileComplaint.tsx';
import { MyComplaints } from './pages/citizen/MyComplaints.tsx';
import { DashboardRedirect } from './pages/DashboardRedirect.tsx';
import { LoginPage } from './pages/LoginPage.tsx';
import { WardComplaints } from './pages/officer/WardComplaints.tsx';
import { RegisterPage } from './pages/RegisterPage.tsx';
import { AdminDashboardPage } from './pages/RoleWorkspaces.tsx';

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/dashboard" element={<DashboardRedirect />} />

          <Route
            element={
              <ProtectedRoute>
                <AppLayout />
              </ProtectedRoute>
            }
          >
            <Route
              path="/my-complaints"
              element={
                <ProtectedRoute allowedRoles={['citizen']}>
                  <MyComplaints />
                </ProtectedRoute>
              }
            />
            <Route
              path="/file-complaint"
              element={
                <ProtectedRoute allowedRoles={['citizen']}>
                  <FileComplaint />
                </ProtectedRoute>
              }
            />
            <Route path="/complaints/:id" element={<ComplaintDetail />} />
            <Route
              path="/ward-complaints"
              element={
                <ProtectedRoute allowedRoles={['ward_officer']}>
                  <WardComplaints />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminDashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/users"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminUsers />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/wards"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminWards />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/analytics"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminAnalytics />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/escalated"
              element={
                <ProtectedRoute allowedRoles={['admin']}>
                  <AdminEscalated />
                </ProtectedRoute>
              }
            />
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
