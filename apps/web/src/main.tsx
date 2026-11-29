import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./ui/styles.css";
import { Workspace } from "./workspace/Workspace";

if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) {
  void navigator.serviceWorker.register("/sw.js").catch(() => {});
}

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");
createRoot(root).render(
  <StrictMode>
    <Workspace />
  </StrictMode>,
);
