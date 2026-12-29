"use client";

import { useState } from "react";
import { runDeviceMockupRegression } from "../../../../../tests/device-mockups/render-regression";

export function RegressionRunner() {
  const [status, setStatus] = useState("Not run");

  async function run() {
    setStatus("Running…");
    try {
      await runDeviceMockupRegression();
      setStatus("All mockup regression checks passed.");
    } catch (error) {
      setStatus(error instanceof Error ? `Failed: ${error.message}` : "Failed: unknown error");
    }
  }

  return <main className="mx-auto max-w-2xl space-y-4 p-8">
    <h1 className="text-xl font-semibold">Device mockup regression checks</h1>
    <p>Checks bundled screen geometry, rendering at 1× and 2×, masks, and foreground compositing.</p>
    <button className="rounded border px-4 py-2" onClick={() => void run()}>Run checks</button>
    <p role="status">{status}</p>
  </main>;
}
