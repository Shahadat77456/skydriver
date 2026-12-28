import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { isNativeShell } from "./lib/api";
import "./styles/tokens.css";
import "./styles/spatial3d.css";

// The native shell bundles its own assets, so the service worker is web-only.
if (!isNativeShell()) registerSW({ immediate: true });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
