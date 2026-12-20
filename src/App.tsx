/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PublicPage } from './pages/PublicPage.tsx';
import { MeVikashLoader } from './components/public/MeVikashLoader.tsx';

const ArticleDetailPage = lazy(() =>
  import('./pages/ArticleDetailPage.tsx').then((m) => ({ default: m.ArticleDetailPage }))
);
const AdminDashboard = lazy(() =>
  import('./pages/AdminDashboard.tsx').then((m) => ({ default: m.AdminDashboard }))
);
const PrivateVaultPage = lazy(() =>
  import('./pages/PrivateVaultPage.tsx').then((m) => ({ default: m.PrivateVaultPage }))
);

export default function App() {
  return (
    <Suspense fallback={<MeVikashLoader />}>
      <Routes>
        <Route path="/" element={<PublicPage forcedSlug="home" />} />
        <Route path="/home" element={<Navigate to="/" replace />} />
        <Route path="/articles/:slug" element={<ArticleDetailPage />} />
        <Route path="/admin" element={<AdminDashboard />} />
        <Route path="/private-vault" element={<PrivateVaultPage />} />
        <Route path="/:slug" element={<PublicPage />} />
      </Routes>
    </Suspense>
  );
}
