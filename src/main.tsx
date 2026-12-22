import "@fontsource-variable/rubik";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Demo } from "./Demo";
import { Landing } from "./Landing";
import { Listen } from "./Listen";
import { Live } from "./Live";
import { Location } from "./Location";
import { NotFound } from "./NotFound";
import "./styles.css";
import { Privacy } from "./Privacy";
import { TripPage } from "./TripPage";
import { Zone } from "./Zone";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string);

function App() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  const token = /^\/t\/([0-9a-f]{32})$/.exec(path)?.[1];
  if (path === "/") return <Landing />;
  if (path === "/demo") return <Demo />;
  if (path === "/privacy") return <Privacy />;
  const call = /^\/(live|listen)\/([0-9a-f]{32})$/.exec(path);
  if (call) return call[1] === "live" ? <Live token={call[2]} /> : <Listen token={call[2]} />;
  const zone = /^\/zone\/([0-9a-f]{32})$/.exec(path)?.[1];
  if (zone) return <Zone token={zone} />;
  const place = /^\/location\/([0-9a-f]{32})$/.exec(path)?.[1];
  if (place) return <Location token={place} />;
  if (token) return <TripPage token={token} />;
  return <NotFound />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ConvexProvider client={convex}>
      <App />
    </ConvexProvider>
  </StrictMode>,
);
