import { Component, type ReactNode } from "react";

/** Shows a way out instead of an empty screen when something in the app breaks. */
export class Safety extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() {
    if (!this.state.broken) return this.props.children;
    return (
      <main style={{ paddingTop: 96 }}>
        <h1>This screen could not be shown</h1>
        <p className="lead">What you entered is still stored on this phone.</p>
        <div className="actions">
          <button type="button" className="primary" onClick={() => location.reload()}>Open again</button>
          <button type="button" onClick={() => { location.hash = "#/settings"; location.reload(); }}>Go to backup</button>
        </div>
      </main>
    );
  }
}
