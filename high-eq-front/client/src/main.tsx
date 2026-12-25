import { createRoot, hydrateRoot } from "react-dom/client";
import App from "./App";
import "./index.css";

const rootElement = document.getElementById("root")!;
const prerenderedRoute = rootElement.getAttribute("data-prerendered-route");
const currentPath = window.location.pathname || "/";

const publicRoute = ["/", "/talktype", "/high-eq-reply"].includes(currentPath);
const canHydrate =
  publicRoute &&
  rootElement.hasChildNodes() &&
  (!prerenderedRoute || prerenderedRoute === currentPath);

if (canHydrate) {
  document.documentElement.removeAttribute("data-app-boot");
  hydrateRoot(rootElement, <App />);
} else {
  if (rootElement.hasChildNodes()) {
    rootElement.replaceChildren();
  }
  rootElement.removeAttribute("data-prerendered-route");
  document.documentElement.removeAttribute("data-app-boot");
  createRoot(rootElement).render(<App />);
}

if (typeof window !== "undefined" && "serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
