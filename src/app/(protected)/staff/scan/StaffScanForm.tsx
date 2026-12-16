"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { locateOutpassForStaff } from "@/lib/outpass/staffScan";

type Result = { kind: "success" | "error"; text: string } | null;

const READER_ID = "staff-qr-reader";
// Only used on an error (no match / not your action) before resuming — a
// successful scan navigates away immediately, so there's no banner to hold.
const RESUME_DELAY_MS = 2200;

/**
 * Camera-based "scan to act" for tutors/wardens/admin — an alternative to
 * browsing their own dashboard/queue for a specific student's request (see
 * src/lib/outpass/staffScan.ts for how the destination is resolved).
 * Adapted from security/scan/QrScanForm.tsx; same Html5Qrcode lifecycle and
 * the same reasons for each try/catch (see that file's comments).
 */
export function StaffScanForm() {
  const router = useRouter();
  const [result, setResult] = useState<Result>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const scannerRef = useRef<import("html5-qrcode").Html5Qrcode | null>(null);
  const busyRef = useRef(false);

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
          () => {}
        );
      } catch {
        if (!cancelled) {
          setCameraError(
            "Couldn't access the camera. Check permissions to use this page."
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

      try {
        const res = await locateOutpassForStaff(decodedText);
        if (res.ok) {
          setResult({ kind: "success", text: res.message });
          router.push(res.redirectUrl);
          // No scheduleResume() here — navigating away unmounts this page.
        } else {
          setResult({ kind: "error", text: res.error });
          scheduleResume();
        }
      } catch {
        setResult({
          kind: "error",
          text: "Something went wrong. Please try again.",
        });
        scheduleResume();
      }
    }

    start();

    return () => {
      cancelled = true;
      const scanner = scannerRef.current;
      if (scanner) {
        try {
          scanner.stop().catch(() => {}).finally(() => scanner.clear());
        } catch {
          scanner.clear();
        }
      }
    };
  }, [router]);

  return (
    <div className="space-y-4">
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
