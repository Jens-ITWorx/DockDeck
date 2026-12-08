import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/geist";
import "@fontsource/newsreader/latin-500-italic.css";
import { App } from "./App";
import "./styles.css";
import "./design-tokens.css";
import "./canon.css";
import "./stitch-direct.css";
import "./styles/dashboard-usability.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    void navigator.serviceWorker.register("/sw.js");
  });
}
