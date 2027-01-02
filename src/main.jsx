import React from 'react'
import ReactDOM from 'react-dom/client'
import App from '@/App.jsx'
import '@/index.css'
import '@/styles/premium-global.css'
import '@/styles/eylo-eyra-design-polish.css'
import '@/styles/eylo-global-design.css'
import '@/styles/personal-preferences.css'
import { initPreferences } from '@/lib/preferences'
import { startInterfaceLanguage } from '@/lib/interface-language.js'

// Apply saved display, language, and accessibility preferences before React renders.
initPreferences();
startInterfaceLanguage();

ReactDOM.createRoot(document.getElementById('root')).render(
  <App />
)
