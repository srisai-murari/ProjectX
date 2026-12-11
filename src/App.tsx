/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect } from 'react';
import {
  BrowserRouter,
  Route,
  Routes,
  useSearchParams,
} from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ThemeProvider } from './context/ThemeContext';
import {
  KatsuProvider,
  parseTableQueryParam,
  useKatsuStore,
} from './store/useKatsuStore';
import { TopNav } from './components/TopNav';
import { TableNotFoundView } from './components/TableNotFoundView';
import { TableMenuScreen } from './screens/TableMenuScreen';
import { ExploreScreen } from './screens/ExploreScreen';
import { CheckoutScreen } from './screens/CheckoutScreen';
import { KitchenDisplayScreen } from './screens/KitchenDisplayScreen';
import { WaiterQueueScreen } from './screens/WaiterQueueScreen';
import { ManagerDashboardScreen } from './screens/ManagerDashboardScreen';

const AppShell: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { setActiveTable } = useKatsuStore();

  const tableParam = searchParams.get('table');
  useEffect(() => {
    const parsed = parseTableQueryParam(tableParam);
    if (parsed.invalid) {
      setActiveTable(null, parsed.rawLabel);
    } else if (parsed.label) {
      setActiveTable(parsed.label, null);
    } else {
      setActiveTable(null, null);
    }
  }, [tableParam, setActiveTable]);

  return (
    <div className="min-h-screen bg-light-surface text-light-on-surface flex flex-col">
      <TopNav />

      <Routes>
        <Route path="/" element={<TableMenuScreen />} />
        <Route path="/explore" element={<ExploreScreen />} />
        <Route path="/checkout" element={<CheckoutScreen />} />
        <Route path="/kitchen" element={<KitchenDisplayScreen />} />
        <Route path="/waiter" element={<WaiterQueueScreen />} />
        <Route path="/manager" element={<ManagerDashboardScreen />} />
        <Route path="*" element={<TableNotFoundView mode="route" />} />
      </Routes>
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <BrowserRouter>
          <KatsuProvider>
            <AppShell />
          </KatsuProvider>
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
