import './i18n/config.js'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import 'bootstrap-icons/font/bootstrap-icons.css'
import './index.css'

const requiredFirebaseKeys = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
]

const missingFirebaseKeys = requiredFirebaseKeys.filter((key) => {
  const value = import.meta.env[key]
  return typeof value !== 'string' || !value.trim() || /^your[_-]/i.test(value.trim())
})

function StartupMessage({ title, message, details, showSetupSteps = false }) {
  return (
    <main
      role="alert"
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: '24px',
        background: '#090e1b',
        color: '#f7f9ff',
        fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      }}
    >
      <section
        style={{
          width: 'min(100%, 680px)',
          padding: '32px',
          border: '1px solid #34445c',
          borderRadius: '16px',
          background: '#111a2a',
        }}
      >
        <p style={{ margin: '0 0 8px', color: '#a99aff', fontSize: '12px', fontWeight: 700, letterSpacing: '0.08em' }}>
          TALENTFORGE
        </p>
        <h1 style={{ margin: '0 0 12px', color: '#f7f9ff', fontSize: '28px', lineHeight: 1.2 }}>
          {title}
        </h1>
        <p style={{ margin: 0, color: '#b3bfd1', lineHeight: 1.6 }}>{message}</p>
        {showSetupSteps && (
          <ol style={{ paddingLeft: '22px', color: '#b3bfd1', lineHeight: 1.8 }}>
            <li>Copy <code>.env.example</code> to <code>.env.local</code> in the project root.</li>
            <li>Replace the template values with your Firebase web app configuration.</li>
            <li>Restart the development server with <code>npm run dev</code>.</li>
          </ol>
        )}
        {details && (
          <p style={{ margin: '16px 0 0', color: '#f0b5b5', overflowWrap: 'anywhere' }}>
            {details}
          </p>
        )}
      </section>
    </main>
  )
}

const rootElement = document.getElementById('root')

if (!rootElement) {
  throw new Error('TalentForge could not find the root element.')
}

const root = createRoot(rootElement)

if (missingFirebaseKeys.length > 0) {
  root.render(
    <StartupMessage
      title="Firebase setup required"
      message="The app cannot initialize sign-in or data services until its Firebase web configuration is set."
      details={`Missing or placeholder values: ${missingFirebaseKeys.join(', ')}`}
      showSetupSteps
    />,
  )
} else {
  Promise.all([import('./app/store.js'), import('./App.jsx')])
    .then(([{ store }, { default: App }]) => {
      root.render(
        <StrictMode>
          <Provider store={store}>
            <App />
          </Provider>
        </StrictMode>,
      )
    })
    .catch((error) => {
      console.error('TalentForge failed to start:', error)
      root.render(
        <StartupMessage
          title="TalentForge could not start"
          message="An error occurred while starting the app. Check the browser console for details."
          details={error instanceof Error ? error.message : String(error)}
        />,
      )
    })
}
