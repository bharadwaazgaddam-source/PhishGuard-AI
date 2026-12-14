import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <main className="min-h-screen bg-cyber-bg text-cyber-text flex items-center justify-center p-6">
      <div className="rounded-xl border border-cyber-border bg-cyber-card px-6 py-4 text-center">
        <h1 className="text-lg font-semibold tracking-tight text-cyber-text">
          PhishGuard AI
        </h1>
        <p className="mt-1 text-sm text-cyber-muted">
          Milestone 1 foundation initialized.
        </p>
      </div>
    </main>
  </React.StrictMode>,
);
