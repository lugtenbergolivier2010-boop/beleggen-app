import { createRoot } from "react-dom/client";
import "@fontsource-variable/archivo/wdth.css";
import "./ui/styles.css";
import { getState } from "./data/store";
import { App } from "./ui/App";
import { Safety } from "./ui/Safety";

createRoot(document.getElementById("root")!).render(<Safety><App /></Safety>);

// The phone keeps the app itself (see offline.js), and is asked not to clear the transactions when it runs out of space.
if (import.meta.env.PROD) navigator.serviceWorker?.register("./sw.js").catch(() => { /* it also works without */ });
if (getState().user.txs.length > 0) navigator.storage?.persist?.().catch(() => { /* the backup is there for this */ });
