import { Component, useEffect, type ReactNode } from "react";

type Props = { l: number; pending: boolean; failed: boolean; ready: () => void; children: ReactNode };

// Focus targets only exist after all children of the route commit.
function Ready({ ready }: Pick<Props, "ready">) {
  useEffect(ready, []);
  return null;
}

export class RouteBoundary extends Component<Props> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    const { l, ready, children } = this.props;
    if (this.state.failed || this.props.failed)
      return (
        <aside role="alert">
          {l ? "تعذّر فتح الصفحة. تحقّق من الاتصال وأعد التحميل." : "Couldn’t open this page. Check your connection and reload."}
          <button onClick={() => location.reload()}>
            {l ? "إعادة التحميل" : "Reload"}
          </button>
        </aside>
      );
    if (this.props.pending) return <div className="shell inner pendingView" role="status">{l ? "جارٍ التحميل…" : "Loading…"}</div>;
    return (
      <>
        {children}
        <Ready ready={ready} />
      </>
    );
  }
}
