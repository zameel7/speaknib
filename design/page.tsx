import { createRoot } from "react-dom/client";
import { Gallery } from "./Gallery";
import { kit, paint } from "./web";
import { ride as picture } from "../src/art";

paint();
const half = (mode: "light" | "dark") => <div style={{ colorScheme: mode, background: "var(--paper)", color: "var(--ink)", padding: 40, minWidth: 0 }}><Gallery kit={kit} picture={picture} /></div>;
createRoot(document.getElementById("root")!).render(<div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>{half("light")}{half("dark")}</div>);
