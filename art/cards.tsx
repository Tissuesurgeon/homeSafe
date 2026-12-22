import "@fontsource-variable/rubik";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import "../src/styles.css";
import { NightStreet, Trotro } from "../src/Trotro";
import "./cards.css";

/** Pictures for Telegram: open /art/cards.html?card=alert and take a screenshot. */
const CARDS: Record<string, ReactNode> = {
  welcome: <div className="card sky"><Trotro slogan={<h1>Text me when <em>you get home</em></h1>} /></div>,
  started: <div className="card sky"><Trotro slogan={<h1>Go <em>well</em></h1>} /></div>,
  alert: <div className="card brick"><h1>Call them now</h1><NightStreet /></div>,
  safe: <div className="card brick home"><h1>Home safe</h1><NightStreet /></div>,
  bot: <div className="card sky square"><Trotro slogan={<h1>Home <em>safe</em></h1>} /></div>,
};
const card = new URLSearchParams(location.search).get("card") ?? "welcome";
createRoot(document.getElementById("root")!).render(CARDS[card]);
