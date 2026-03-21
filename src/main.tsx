import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// কাস্টম Push Notification সার্ভিস ওয়ার্কার রেজিস্টার
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").then((reg) => {
      console.log("✅ Push SW registered:", reg.scope);
    }).catch((err) => {
      console.warn("Push SW registration failed:", err);
    });
  });
}

createRoot(document.getElementById("root")!).render(<App />);
