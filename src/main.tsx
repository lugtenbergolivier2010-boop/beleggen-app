import { createRoot } from "react-dom/client";
import "@fontsource-variable/archivo/wdth.css";
import "./ui/styles.css";
import { App } from "./ui/App";
import { Safety } from "./ui/Safety";

createRoot(document.getElementById("root")!).render(<Safety><App /></Safety>);
