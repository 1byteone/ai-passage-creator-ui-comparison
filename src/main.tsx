import React from 'react'
import ReactDOM from 'react-dom/client'
import './index.css'
import './workspace.css'
import './pages.css'
import './dashboard.css'
import './editor.css'
import './kit-variants.css'
import './documents.css'
import './projects.css'
import './kit-page-migrations.css'
import './align-workspace.css'
import { App } from './ui/App'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
