import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ExitLabel } from './exitLabel';
import './modeBoundary.css';

interface Props {
  title: string;
  backLabel: string;
  onExit: () => void;
  children: ReactNode /** the way back IS a reload, so the separate Reload button would be a duplicate */;
  reloadOnly?: boolean;
}
/** Catches a game root that fails to load or throws while rendering, so the rest of KYNTRAZE stays usable: a short honest message, a way back, and a reload for a browser that cached a broken download. Saves are never touched here. */
export class ModeBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[${this.props.title}] stopped`, error, info.componentStack);
  }
  render() {
    if (!this.state.failed) return <ExitLabel.Provider value={this.props.backLabel}>{this.props.children}</ExitLabel.Provider>;
    return (
      <main
        className="kb-fault"
        role="alert"
        data-testid="mode-fault"
        data-pad-root
        onKeyDown={e => {
          if (e.key === 'Escape') {
            e.preventDefault();
            this.props.onExit();
          }
        }}
      >
        <section>
          <small>KYNTRAZE</small>
          <h1>{this.props.title} stopped unexpectedly</h1>
          <p>Your progress stays as it was last saved. Go back and carry on, or reload if a download was interrupted.</p>
          <div>
            <button
              type="button"
              className="kb-primary"
              onClick={this.props.onExit}
              data-pad-default
              data-pad-cancel
              data-testid="mode-fault-back"
              autoFocus
            >
              {this.props.backLabel}
            </button>
            {!this.props.reloadOnly && (
              <button type="button" onClick={() => window.location.reload()} data-testid="mode-fault-reload">
                Reload
              </button>
            )}
          </div>
        </section>
      </main>
    );
  }
}
