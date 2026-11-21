"use client";

import { useEffect } from "react";

// Entering the login screen or dashboard may follow a session cookie change.
// Other open toolkit tabs recheck their own server session.
export function SessionChangeNotice() {
  useEffect(() => {
    if (typeof BroadcastChannel === "undefined") return;
    const channel = new BroadcastChannel("nren-session-change");
    channel.postMessage("refresh");
    channel.close();
  }, []);
  return null;
}
