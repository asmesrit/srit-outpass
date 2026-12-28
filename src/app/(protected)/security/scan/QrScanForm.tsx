"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { locateOutpassForStaff } from "@/lib/outpass/staffScan";
import { useReloadAfterChange } from "@/lib/ownChanges";
import { recordGateScan } from "@/lib/outpass/securityActions";

// "details" opens the pass, where the exit or return can be recorded too.
type Direction = "exit" | "entry" | "details";
type Result = { kind: "success" | "error"; text: string } | null;

const READER_ID = "qr-reader";
// How long a success/error banner stays up before the camera resumes
// scanning — long enough for the guard to read it, short enough to keep
// processing students back-to-back.
const RESUME_DELAY_MS = 1800;

/**
 * Camera-based QR scanning for the gate desk — the default way to record an
 * exit/entry now, with /security/manual (typed pass code) kept as the
 * permanent fallback for when scanning isn't possible (no camera
 * permission, damaged QR, etc).
 */
export function QrScanForm() {
  const router = useRouter();
  const reload = useReloadAfterChange();
  const [direction, setDirection] = useState<Direction>("exit");
  const [result, setResult] = useState<Result>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const scannerRef = useRef<import("html5-qrcode").Html5Qrcode | null>(null);
  const directionRef = useRef(direction);
  const busyRef = useRef(false);

  useEffect(() => {
    directionRef.current = direction;
  }, [direction]);

  useEffect(() => {
    let cancelled = false;

    async function start() {
      const { Html5Qrcode } = await import("html5-qrcode");
      if (cancelled) return;

      const scanner = new Html5Qrcode(READER_ID, { verbose: false });
      scannerRef.current = scanner;

      try {
        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          (decodedText) => {
            if (busyRef.current) return;
            busyRef.current = true;
            setProcessing(true);
            void handleDecode(decodedText);
          },
          () => {
            // Per-frame "no QR found" noise — expected constantly, ignore.
          }
        );
      } catch {
        if (!cancelled) {
          setCameraError(
            "Couldn't access the camera. Check permissions, or use Manual Entry instead."
          );
        }
      }
    }

    function scheduleResume() {
      setTimeout(() => {
        setResult(null);
        setProcessing(false);
        busyRef.current = false;
        try {
          scannerRef.current?.resume();
        } catch {
          // Scanner may have been torn down already — ignore.
        }
      }, RESUME_DELAY_MS);
    }

    async function handleDecode(decodedText: string) {
      try {
        await scannerRef.current?.pause(true);
      } catch {
        // Already stopped/paused — ignore.
      }

      // recordGateScan() itself never throws (it catches everything
      // internally and returns {ok:false,error}) EXCEPT for its
      // requireRole() call, which throws a redirect signal if the
      // session/role became invalid mid-shift. That signal is meant to be
      // caught by Next's page-transition machinery, which doesn't apply
      // here (this runs from a camera-library callback, not a React event
      // or Server Action dispatch) — so without this try/catch, a
      // mid-shift session expiry would leave the scanner stuck on
      // "Checking…" forever with no way to recover except a reload.
      try {
        if (directionRef.current === "details") {
          const found = await locateOutpassForStaff(decodedText);
          setResult(
            found.ok
              ? { kind: "success", text: found.message }
              : { kind: "error", text: found.error }
          );
          if (found.ok) router.push(found.redirectUrl);
          return;
        }
        const res = await recordGateScan(decodedText, directionRef.current);
        if (res.ok) reload();
        setResult(
          res.ok
            ? { kind: "success", text: `${res.message}: ${res.studentName}` }
            : { kind: "error", text: res.error }
        );
      } catch {
        setResult({
          kind: "error",
          text: "Something went wrong. Please try again, or use Manual Entry.",
        });
      } finally {
        scheduleResume();
      }
    }

    start();

    return () => {
      cancelled = true;
      const scanner = scannerRef.current;
      if (scanner) {
        // Html5Qrcode.stop() throws SYNCHRONOUSLY (before returning a
        // Promise) if the scanner never reached the "scanning" state yet —
        // e.g. the camera was still initializing, or start() failed/was
        // still pending when this cleanup ran. That's the common case for
        // navigating away quickly, so this must be a try/catch, not just a
        // .catch() on the returned promise.
        try {
          scanner.stop().catch(() => {}).finally(() => scanner.clear());
        } catch {
          scanner.clear();
        }
      }
    };
  }, [router, reload]);

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => setDirection("exit")}
          className={
            direction === "exit"
              ? "rounded-lg bg-danger px-6 py-4 text-base font-bold text-white"
              : "rounded-lg border border-surface-border bg-surface-card px-6 py-4 text-base font-semibold text-text-secondary hover:bg-surface"
          }
        >
          Scan for Exit
        </button>
        <button
          type="button"
          onClick={() => setDirection("entry")}
          className={
            direction === "entry"
              ? "rounded-lg bg-success px-6 py-4 text-base font-bold text-white"
              : "rounded-lg border border-surface-border bg-surface-card px-6 py-4 text-base font-semibold text-text-secondary hover:bg-surface"
          }
        >
          Scan for Return
        </button>
        <button
          type="button"
          onClick={() => setDirection("details")}
          className={
            direction === "details"
              ? "rounded-lg bg-primary px-6 py-4 text-base font-bold text-white"
              : "rounded-lg border border-surface-border bg-surface-card px-6 py-4 text-base font-semibold text-text-secondary hover:bg-surface"
          }
        >
          Show Details
        </button>
      </div>

      <div
        id={READER_ID}
        className="mx-auto w-full max-w-sm overflow-hidden rounded-lg border border-surface-border bg-black"
      />

      {cameraError && (
        <div className="rounded-lg bg-danger/15 px-4 py-4 text-center text-sm font-medium text-danger">
          {cameraError}
        </div>
      )}

      {processing && !result && (
        <p className="text-center text-sm text-text-secondary">Checking…</p>
      )}

      {result && (
        <div
          className={
            result.kind === "success"
              ? "rounded-lg bg-success/15 px-4 py-4 text-center text-lg font-semibold text-success"
              : "rounded-lg bg-danger/15 px-4 py-4 text-center text-lg font-semibold text-danger"
          }
        >
          {result.text}
        </div>
      )}
    </div>
  );
}
