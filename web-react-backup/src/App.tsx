import React, { useState } from 'react';
import Layout from './components/Layout.tsx';
import { Page } from './components/Sidebar.tsx';
import DashboardPage from './pages/DashboardPage.tsx';
import SettingsPage from './pages/SettingsPage.tsx';
import AssetsPage from './pages/AssetsPage.tsx';
import AuditPage from './pages/AuditPage.tsx';
import ReportsPage from './pages/ReportsPage.tsx';

export default function App() {
  const [page, setPage] = useState<Page>('dashboard');

  const renderPage = () => {
    switch (page) {
      case 'dashboard': return <DashboardPage onNavigate={(p) => setPage(p as Page)} />;
      case 'settings': return <SettingsPage />;
      case 'assets': return <AssetsPage />;
      case 'audit': return <AuditPage />;
      case 'reports': return <ReportsPage />;
    }
  };

  return (
    <Layout activePage={page} onPageChange={setPage}>
      {renderPage()}
    </Layout>
  );
}
