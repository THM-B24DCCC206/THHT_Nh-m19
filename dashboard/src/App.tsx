import { lazy, Suspense, type ComponentType } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Card, Skeleton } from 'antd'
import { MainLayout } from './layouts/MainLayout'

const load = <T extends object>(loader: () => Promise<T>, name: keyof T) => lazy(async () => ({ default: (await loader())[name] as ComponentType }))
const OverviewPage = load(() => import('./pages/OverviewPage'), 'OverviewPage')
const ProducerPage = load(() => import('./pages/ProducerPage'), 'ProducerPage')
const ServicesPage = load(() => import('./pages/ServicesPage'), 'ServicesPage')
const LogsPage = load(() => import('./pages/LogsPage'), 'LogsPage')
const DlqPage = load(() => import('./pages/DlqPage'), 'DlqPage')
const RoutingRulesPage = load(() => import('./pages/RoutingRulesPage'), 'RoutingRulesPage')
const TestLabPage = load(() => import('./pages/TestLabPage'), 'TestLabPage')
const NotFoundPage = load(() => import('./pages/NotFoundPage'), 'NotFoundPage')

export default function App() {
  return <Suspense fallback={<Card><Skeleton active /></Card>}><Routes><Route element={<MainLayout />}><Route index element={<Navigate to="/overview" replace />} /><Route path="overview" element={<OverviewPage />} /><Route path="producer" element={<ProducerPage />} /><Route path="services" element={<ServicesPage />} /><Route path="logs" element={<LogsPage />} /><Route path="dlq" element={<DlqPage />} /><Route path="routing-rules" element={<RoutingRulesPage />} /><Route path="test-lab" element={<TestLabPage />} /><Route path="*" element={<NotFoundPage />} /></Route></Routes></Suspense>
}
