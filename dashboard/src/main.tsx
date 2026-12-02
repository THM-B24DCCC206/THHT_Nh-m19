import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ConfigProvider, theme as antdTheme } from 'antd'
import App from './App'
import { ErrorBoundary } from './components/ErrorBoundary'
import { HealthProvider } from './contexts/HealthContext'
import './styles/index.css'

const appTheme = {
  algorithm: antdTheme.darkAlgorithm,
  token: {
    colorPrimary: '#3B82F6',
    colorBgLayout: '#0B0F17',
    colorBgContainer: '#121826',
    colorBgElevated: '#1A2234',
    colorBorder: '#2D3B52',
    colorBorderSecondary: '#1E293B',
    colorText: '#F1F5F9',
    colorTextSecondary: '#94A3B8',
    borderRadius: 8,
    fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  },
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <ConfigProvider theme={appTheme}>
        <BrowserRouter><HealthProvider><App /></HealthProvider></BrowserRouter>
      </ConfigProvider>
    </ErrorBoundary>
  </StrictMode>,
)
