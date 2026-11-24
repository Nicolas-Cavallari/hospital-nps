import { Outlet, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../auth/AuthContext.jsx';
import RequireAuth from '../auth/RequireAuth.jsx';
import ChangePasswordPage from '../pages/admin/ChangePasswordPage.jsx';
import DashboardPage from '../pages/admin/DashboardPage.jsx';
import OmbudsmanPage from '../pages/admin/OmbudsmanPage.jsx';
import LoginPage from '../pages/admin/LoginPage.jsx';
import ManagementPage from '../pages/admin/ManagementPage.jsx';
import SettingsPage from '../pages/admin/SettingsPage.jsx';
import ReportsPage from '../pages/admin/ReportsPage.jsx';
import TvWallPage from '../pages/tvwall/TvWallPage.jsx';
import HomePage from '../pages/HomePage.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';
import SurveyPage from '../pages/public/SurveyPage.jsx';

// A sessão só é consultada nas telas privadas; a pesquisa pública não depende dela.
function PrivateArea() {
  return (
    <AuthProvider>
      <Outlet />
    </AuthProvider>
  );
}

// Caminhos conforme o "Mapa de URLs" do README (não renomear sem autorização).
export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/pesquisa/:slug" element={<SurveyPage />} />
      <Route element={<PrivateArea />}>
        <Route path="/admin/ouvidoria" element={<RequireAuth><OmbudsmanPage /></RequireAuth>} />
        <Route path="/admin/ouvidoria/:id" element={<RequireAuth><OmbudsmanPage /></RequireAuth>} />
        <Route path="/admin/cadastros" element={<RequireAuth><ManagementPage /></RequireAuth>} />
        <Route path="/admin/usuarios" element={<RequireAuth><ManagementPage initialTab="users" /></RequireAuth>} />
        <Route path="/admin/configuracoes" element={<RequireAuth><SettingsPage /></RequireAuth>} />
        <Route path="/admin/relatorios" element={<RequireAuth><ReportsPage /></RequireAuth>} />
        <Route path="/tv-wall" element={<RequireAuth><TvWallPage /></RequireAuth>} />
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/trocar-senha"
          element={
            <RequireAuth>
              <ChangePasswordPage />
            </RequireAuth>
          }
        />
        <Route
          path="/admin"
          element={
            <RequireAuth>
              <DashboardPage />
            </RequireAuth>
          }
        />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
