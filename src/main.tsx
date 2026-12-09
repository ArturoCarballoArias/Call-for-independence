import { Component, StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles/app.css';

/** A crash while playing shows a way out instead of a blank screen. */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="screen pad" style={{ overflow: 'auto' }}>
        <h2 style={{ marginBottom: 12 }}>Something went wrong</h2>
        <p className="muted">Please send this to the developer:</p>
        <pre style={{ whiteSpace: 'pre-wrap', background: 'var(--panel)', padding: 12, borderRadius: 10, fontSize: 12 }}>
          {String(error.stack ?? error.message)}
          {'\n\n'}
          {navigator.userAgent}
        </pre>
        <button className="btn block" onClick={() => location.reload()}>
          Reload
        </button>
        <button
          className="btn danger block"
          style={{ marginTop: 10 }}
          onClick={() => {
            localStorage.removeItem('cfi.save.v1');
            location.reload();
          }}
        >
          Discard current game and reload
        </button>
      </div>
    );
  }
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>,
);
