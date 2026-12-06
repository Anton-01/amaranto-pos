import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './context/AuthContext';
import usePageTitle from './hooks/usePageTitle';
import AppLayout from './components/layout/AppLayout';
import LoginPage from './pages/auth/LoginPage';
import DashboardPage from './pages/DashboardPage';
import CategoriesPage from './pages/catalog/CategoriesPage';
import ProductsPage from './pages/catalog/ProductsPage';
import ProductFormPage from './pages/catalog/ProductFormPage';
import PromotionsPage from './pages/promotions/PromotionsPage';
import POSPage from './pages/pos/POSPage';
import PettyCashPage from './pages/finance/PettyCashPage';
import FinanceDashboardPage from './pages/finance/FinanceDashboardPage';
import StockMovementsPage from './pages/logistics/StockMovementsPage';
import TicketConfigPage from './pages/settings/TicketConfigPage';
import UsersPage from './pages/admin/UsersPage';
import NotificationPreferencesPage from './pages/profile/NotificationPreferencesPage';
import ProfilePage from './pages/profile/ProfilePage';
import TrashPage from './pages/admin/TrashPage';
import SystemSettingsPage from './pages/admin/SystemSettingsPage';
import SalesHistoryPage from './pages/sales/SalesHistoryPage';
import PaymentMethodsPage from './pages/admin/PaymentMethodsPage';
import CashRegisterClosingsPage from './pages/admin/CashRegisterClosingsPage';
import RolesPermissionsPage from './pages/admin/RolesPermissionsPage';
import MailTemplatesPage from './pages/admin/MailTemplatesPage';
import TablesFloorPlanPage from './pages/dining/TablesFloorPlanPage';
import TablesPage from './pages/admin/TablesPage';
import CashClosingsAuditPage from './pages/admin/CashClosingsAuditPage';
import JobsMonitorPage from './pages/admin/JobsMonitorPage';
import MediaLibraryPage from './pages/admin/MediaLibraryPage';
import MediaAuditPage from './pages/admin/MediaAuditPage';
import SlideshowPage from './pages/admin/SlideshowPage';
import SlideshowDisplayPage from './pages/public/SlideshowDisplayPage';

function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return children;
}

function GuestRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
      </div>
    );
  }

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
}

function PageTitleManager() {
  usePageTitle();
  return null;
}

/**
 * Shell PERSISTENTE de las dos vistas de alta rotacion (Fase 11).
 *
 * El resto del sistema monta `<AppLayout>` dentro de cada pagina, de modo que
 * navegar desmonta y vuelve a montar sidebar, header, reloj, campana y
 * contador de ventas. Entre POS y Mesas —donde el cajero alterna decenas de
 * veces por turno— ese derribo del chrome ES el parpadeo en blanco.
 *
 * Al colgar ambas rutas de un layout route comun, React Router conserva el
 * arbol del shell y solo intercambia el contenido del <Outlet/>: no hay
 * teardown de DOM, ni remonte de los widgets del header, ni reinicio del
 * estado del sidebar.
 */
function PersistentShell() {
  return (
    <ProtectedRoute>
      <AppLayout />
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <PageTitleManager />
      <AuthProvider>
        <Toaster
          position="top-right"
          toastOptions={{
            className: 'text-sm',
            duration: 4000,
          }}
          richColors
          closeButton
        />
        <Routes>
          {/*
            Pagina de inicio PUBLICA: el carrusel del menu a pantalla completa
            para la TV del comedor. No exige sesion (la TV no inicia sesion) y
            no redirige a nadie: el personal entra por /login.
          */}
          <Route path="/" element={<SlideshowDisplayPage />} />
          <Route path="/login" element={<GuestRoute><LoginPage /></GuestRoute>} />
          <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />
          <Route path="/categories" element={<ProtectedRoute><CategoriesPage /></ProtectedRoute>} />
          <Route path="/products" element={<ProtectedRoute><ProductsPage /></ProtectedRoute>} />
          <Route path="/products/create" element={<ProtectedRoute><ProductFormPage /></ProtectedRoute>} />
          <Route path="/products/:id/edit" element={<ProtectedRoute><ProductFormPage /></ProtectedRoute>} />
          <Route path="/promotions" element={<ProtectedRoute><PromotionsPage /></ProtectedRoute>} />
          {/*
            POS y Mesas comparten un shell que NO se desmonta al alternar
            entre ellas. Ambas paginas, en consecuencia, ya no renderizan su
            propio <AppLayout>: lo aporta la ruta padre.
          */}
          <Route element={<PersistentShell />}>
            <Route path="/pos" element={<POSPage />} />
            <Route path="/mesas" element={<TablesFloorPlanPage />} />
          </Route>
          <Route path="/petty-cash" element={<ProtectedRoute><PettyCashPage /></ProtectedRoute>} />
          <Route path="/finance" element={<ProtectedRoute><FinanceDashboardPage /></ProtectedRoute>} />
          <Route path="/stock-movements" element={<ProtectedRoute><StockMovementsPage /></ProtectedRoute>} />
          <Route path="/ticket-config" element={<ProtectedRoute><TicketConfigPage /></ProtectedRoute>} />
          <Route path="/admin/usuarios" element={<ProtectedRoute><UsersPage /></ProtectedRoute>} />
          <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="/profile/notifications" element={<ProtectedRoute><NotificationPreferencesPage /></ProtectedRoute>} />
          <Route path="/admin/configuracion" element={<ProtectedRoute><SystemSettingsPage /></ProtectedRoute>} />
          <Route path="/admin/ventas" element={<ProtectedRoute><SalesHistoryPage /></ProtectedRoute>} />
          <Route path="/admin/metodos-pago" element={<ProtectedRoute><PaymentMethodsPage /></ProtectedRoute>} />
          <Route path="/admin/mesas" element={<ProtectedRoute><TablesPage /></ProtectedRoute>} />
          <Route path="/admin/papelera" element={<ProtectedRoute><TrashPage /></ProtectedRoute>} />
          <Route path="/admin/roles-permisos" element={<ProtectedRoute><RolesPermissionsPage /></ProtectedRoute>} />
          <Route path="/admin/cierres" element={<ProtectedRoute><CashRegisterClosingsPage /></ProtectedRoute>} />
          <Route path="/admin/cash-closings-audit" element={<ProtectedRoute><CashClosingsAuditPage /></ProtectedRoute>} />
          <Route path="/admin/jobs-monitor" element={<ProtectedRoute><JobsMonitorPage /></ProtectedRoute>} />
          <Route path="/admin/medios" element={<ProtectedRoute><MediaLibraryPage /></ProtectedRoute>} />
          <Route path="/admin/medios/auditoria" element={<ProtectedRoute><MediaAuditPage /></ProtectedRoute>} />
          <Route path="/admin/pantalla-tv" element={<ProtectedRoute><SlideshowPage /></ProtectedRoute>} />
          <Route path="/admin/notificaciones/plantillas" element={<ProtectedRoute><MailTemplatesPage /></ProtectedRoute>} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
