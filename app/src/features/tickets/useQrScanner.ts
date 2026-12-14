import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

interface UseQrScannerParams {
  /** When true, the camera starts; when false, it stops and tears down. */
  enabled: boolean;
  /** DOM id of the element the camera preview mounts into. */
  elementId: string;
  /** Called with the decoded text on each successful scan (scanner is paused first). */
  onDecode: (decodedText: string) => void | Promise<void>;
  /** Called if the camera fails to start (e.g. permission denied). */
  onStartError?: (message: string) => void;
}

interface UseQrScannerResult {
  /** Resume scanning after a decode (the scanner auto-pauses on each hit). */
  resume: () => Promise<void>;
}

/**
 * Shared html5-qrcode lifecycle: start on enable, pause on each decode, tear
 * down on disable/unmount. Both the authed host scanner and the public door
 * scanner use this so the camera wiring lives in exactly one place.
 */
export function useQrScanner({
  enabled,
  elementId,
  onDecode,
  onStartError,
}: UseQrScannerParams): UseQrScannerResult {
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const onDecodeRef = useRef(onDecode);
  const onStartErrorRef = useRef(onStartError);
  const [, setTick] = useState(0);

  useEffect(() => {
    onDecodeRef.current = onDecode;
    onStartErrorRef.current = onStartError;
  }, [onDecode, onStartError]);

  useEffect(() => {
    if (!enabled) return undefined;

    let cancelled = false;

    const start = async () => {
      try {
        if (cancelled) return;
        const scanner = new Html5Qrcode(elementId);
        scannerRef.current = scanner;
        setTick((value) => value + 1);
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          async (decodedText) => {
            await scanner.pause(true);
            await onDecodeRef.current?.(decodedText);
          },
          () => {},
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Camera scanner could not start.';
        onStartErrorRef.current?.(message);
      }
    };

    start();

    return () => {
      cancelled = true;
      const scanner = scannerRef.current;
      if (scanner) {
        // stop()/clear() are typed as returning void in some html5-qrcode
        // versions; wrap so a rejected teardown never throws on unmount.
        Promise.resolve(scanner.stop()).catch(() => undefined);
        Promise.resolve(scanner.clear()).catch(() => undefined);
        scannerRef.current = null;
      }
    };
  }, [enabled, elementId]);

  const resume = async () => {
    const scanner = scannerRef.current;
    if (scanner) await scanner.resume();
  };

  return { resume };
}
