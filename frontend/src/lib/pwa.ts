/** Register the service worker after the page is interactive (keeps it off the critical path). */
export function registerPWA() {
  if (!("serviceWorker" in navigator) || import.meta.env.DEV) return;
  const start = () => {
    import("virtual:pwa-register")
      .then(({ registerSW }) => registerSW({ immediate: true }))
      .catch(() => {
        /* PWA is a progressive enhancement */
      });
  };
  if (document.readyState === "complete") setTimeout(start, 1500);
  else window.addEventListener("load", () => setTimeout(start, 1500), { once: true });
}
