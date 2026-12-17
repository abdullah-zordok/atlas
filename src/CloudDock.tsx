import React, { useEffect, useRef } from "react";

// Keep the shared client's event handlers and native modal focus return intact.
export function CloudDock({ label }: { label: string }) {
  const dock = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = document.getElementById("labs-cloud");
    const root = host?.shadowRoot;
    const launch = root?.getElementById("launch");
    if (!dock.current || !host || !root || !launch) return;
    if (host.parentElement !== dock.current) dock.current.append(host);
    launch.title = label;
    launch.setAttribute("aria-label", label);
    const style = document.createElement("style");
    style.textContent = `
      :host, dialog {font-family:inherit}
      #launch {display:flex;align-items:center;justify-content:center;gap:7px;min-width:44px;
        min-height:44px;border-radius:11px;box-shadow:none;opacity:1;color:var(--blue);
        border-color:var(--edge);font-weight:700;padding:6px}
      @media(min-width:1160px){
        #launch {padding-inline:12px}
        #launch::after {content:attr(aria-label);white-space:nowrap}
      }
      dialog {box-sizing:border-box;max-width:min(400px,94vw);max-height:92dvh;padding:20px}
      h2 {font-size:21px}
      button {min-height:44px;font-weight:700}
      section button:first-child {background:var(--blue);border-color:transparent}
      section button:nth-child(n+3) {color:#a12e28;border-color:transparent}
      section button:nth-child(3) {margin-top:6px}
      button:disabled {opacity:.62;cursor:progress}
      button:enabled:hover, #launch:hover {background:#e7f2ff;color:#104575}
      section button:first-child:enabled:hover {background:#103d68;color:white}
      section button:nth-child(n+3):enabled:hover {color:#942623;background:#fff0ee}
      [role=status] {padding:10px 12px;border-radius:9px;background:#e9f4ff;font-weight:700;margin-block:14px}
      [role=status][data-tone=warn] {background:#fff0ee;color:#942623}
      [role=status][data-tone=ok] {background:#def6ec;color:#095540}
      footer {border-top:1px solid var(--edge);padding-top:12px}
    `;
    root.append(style);
    const title = root.querySelector("h2");
    if (title) {
      title.id = "cloudTitle";
      root.querySelector("dialog")?.setAttribute("aria-labelledby", title.id);
    }
    const status = root.querySelector<HTMLElement>("[role=status]");
    const observer = new MutationObserver(() => {
      if (!status) return;
      const message = status.textContent || "";
      status.dataset.tone = /offline|changed|incomplete|check the selected|exceeds|wait a moment|تغيرت|غير متصل|لم تكتمل|تعذّر|يتجاوز|انتظر/i.test(message)
        ? "warn" : /^(Saved|تم الحفظ)/.test(message) ? "ok" : "";
    });
    if (status) observer.observe(status, { childList: true });
    return () => { observer.disconnect(); style.remove(); };
  }, [label]);
  return <div className="cloudDock" ref={dock} />;
}
