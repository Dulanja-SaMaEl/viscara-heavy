"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import { Download, MonitorSmartphone, Share, Smartphone, X } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/format";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

interface PwaContextValue {
  isInstalled: boolean;
  canNativeInstall: boolean;
  isIos: boolean;
  triggerInstall: () => Promise<void>;
}

const PwaInstallContext = createContext<PwaContextValue>({
  isInstalled: false,
  canNativeInstall: false,
  isIos: false,
  triggerInstall: async () => {},
});

export function usePwaInstall() {
  return useContext(PwaInstallContext);
}

export function PwaInstallProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    // Detect if already running as installed standalone app
    const checkStandalone = () => {
      const nav = window.navigator as Navigator & { standalone?: boolean };
      const standalone =
        window.matchMedia("(display-mode: standalone)").matches ||
        window.matchMedia("(display-mode: window-controls-overlay)").matches ||
        nav.standalone === true;
      setIsInstalled(standalone);
    };
    checkStandalone();

    // Detect iOS Safari (which uses Share -> Add to Home Screen instead of beforeinstallprompt)
    const ua = window.navigator.userAgent || "";
    const iosDevice =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    setIsIos(iosDevice);

    // Register Service Worker
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch(() => {
          // Non-fatal in restricted/dev contexts
        });
    }

    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowGuide(false);
      toast.success("Viscara Heavy POS app installed!");
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);

    const mq = window.matchMedia("(display-mode: standalone)");
    mq.addEventListener?.("change", checkStandalone);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
      mq.removeEventListener?.("change", checkStandalone);
    };
  }, []);

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setDeferredPrompt(null);
        }
      } catch {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  }, [deferredPrompt]);

  return (
    <PwaInstallContext.Provider
      value={{
        isInstalled,
        canNativeInstall: Boolean(deferredPrompt),
        isIos,
        triggerInstall,
      }}
    >
      {children}

      {/* Clean install guide modal for iOS Safari or when browser prompt was dismissed */}
      {showGuide && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex size-10 items-center justify-center rounded-xl bg-[#141416] text-brand">
                  {isIos ? (
                    <Smartphone className="size-5" />
                  ) : (
                    <MonitorSmartphone className="size-5" />
                  )}
                </div>
                <div>
                  <h2 className="text-base font-extrabold text-ink">
                    Install Viscara Heavy POS
                  </h2>
                  <p className="text-xs text-ink-secondary">
                    Run as a fast standalone desktop or mobile app
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="rounded-lg p-1.5 text-ink-muted hover:bg-canvas hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>

            {isIos ? (
              <ol className="mt-4 flex flex-col gap-2.5 rounded-xl border border-line bg-surface-subtle p-4 text-xs text-ink">
                <li className="flex items-start gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand font-mono text-[11px] font-bold text-white">
                    1
                  </span>
                  <span>
                    Tap the{" "}
                    <strong className="inline-flex items-center gap-1">
                      Share <Share className="inline size-3.5 text-brand" />
                    </strong>{" "}
                    button at the bottom of Safari.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand font-mono text-[11px] font-bold text-white">
                    2
                  </span>
                  <span>
                    Scroll down and tap <strong>Add to Home Screen</strong>, then
                    tap <strong>Add</strong>.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="mt-4 flex flex-col gap-2.5 rounded-xl border border-line bg-surface-subtle p-4 text-xs text-ink">
                <li className="flex items-start gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand font-mono text-[11px] font-bold text-white">
                    1
                  </span>
                  <span>
                    In <strong>Chrome</strong> or <strong>Edge</strong>, click
                    the <strong>Install App</strong> icon on the right side of
                    the address bar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-brand font-mono text-[11px] font-bold text-white">
                    2
                  </span>
                  <span>
                    Or open the browser menu (<strong>⋮</strong>) →{" "}
                    <strong>Cast, save, and share</strong> →{" "}
                    <strong>Install Viscara Heavy POS</strong> (on Android:
                    Menu → <strong>Install app</strong>).
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 h-10 w-full rounded-xl bg-[#141416] text-xs font-bold text-white hover:bg-brand"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </PwaInstallContext.Provider>
  );
}

export function InstallAppButton({
  variant = "sidebar",
  className,
}: {
  variant?: "sidebar" | "compact" | "login";
  className?: string;
}) {
  const { isInstalled, triggerInstall } = usePwaInstall();

  // Hide cleanly once running inside the installed standalone app
  if (isInstalled) return null;

  if (variant === "compact") {
    return (
      <button
        type="button"
        onClick={triggerInstall}
        className={cn(
          "inline-flex h-9 items-center gap-1.5 rounded-lg border border-brand/30 bg-brand-soft px-2.5 text-xs font-bold text-brand hover:bg-brand hover:text-white",
          className
        )}
        title="Install Viscara Heavy POS App"
      >
        <Download className="size-3.5" />
        Install
      </button>
    );
  }

  if (variant === "login") {
    return (
      <button
        type="button"
        onClick={triggerInstall}
        className={cn(
          "mt-4 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-line bg-surface-subtle text-xs font-bold text-ink hover:border-brand hover:bg-brand-soft/50 hover:text-brand",
          className
        )}
      >
        <Download className="size-4" />
        Install Viscara POS App
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={triggerInstall}
      className={cn(
        "flex w-full items-center justify-center gap-2 rounded-lg border border-amber-500/35 bg-amber-500/12 px-3 py-2 text-xs font-bold text-amber-300 transition-colors hover:bg-[#c26a08] hover:text-white",
        className
      )}
    >
      <Download className="size-3.5 shrink-0" />
      <span>Install App</span>
    </button>
  );
}
