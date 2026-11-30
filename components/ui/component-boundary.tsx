"use client";

import { Component, Suspense, type ReactNode } from "react";
import { LoadingIndicator } from "./loading-indicator";

type Props = { children: ReactNode; label?: string };
/** Isolates render failures so the rest of the page stays usable. */
class RenderBoundary extends Component<
  Props,
  { failed: boolean; attempt: number }
> {
  state = { failed: false, attempt: 0 };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed)
      return (
        <div className="container section" role="alert">
          <p>Dieser Bereich ist momentan nicht verfügbar.</p>
          <button
            className="button"
            onClick={() =>
              this.setState((state) => ({
                failed: false,
                attempt: state.attempt + 1,
              }))
            }
          >
            Erneut versuchen
          </button>
        </div>
      );
    return (
      <Suspense
        key={this.state.attempt}
        fallback={<LoadingIndicator label={this.props.label} />}
      >
        {this.props.children}
      </Suspense>
    );
  }
}
export function ComponentBoundary(props: Props) {
  return <RenderBoundary {...props} />;
}
