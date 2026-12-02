"use client";
// Client component: cookie notice at the bottom of every page (owner's decision 02.12.2026).
// The site sets no cookies, so the notice only informs - there is nothing to consent to or reject.
// "Rozumiem" is remembered in localStorage (an interface preference, no personal data; described in
// the privacy policy). Server HTML has no notice: it appears after hydration, fixed, so no layout shift.
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Cookie } from "lucide-react";
import { AppLink as Link } from "@/components/ui/AppLink";
import notice from "@/content/cookies.json";

// Bump when the notice must be shown again to everyone (e.g. after adding a tool that does use cookies).
const STORAGE_KEY = "cookie-notice";
const VERSION = "1";

const listeners = new Set<() => void>();
// Fallback when storage is blocked (private mode): the notice still closes for this page view.
let closedThisVisit = false;

function isClosed(): boolean {
  if (closedThisVisit) return true;
  try {
    return localStorage.getItem(STORAGE_KEY) === VERSION;
  } catch {
    return false;
  }
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** `policyLink`: false while the privacy policy is switched off (settings.json → showPrivacyPolicy). */
export function CookieNotice({ policyLink }: { policyLink: boolean }) {
  // server and first client render: closed → nothing in the static HTML, no hydration mismatch
  const closed = useSyncExternalStore(subscribe, isClosed, () => true);
  const ref = useRef<HTMLElement>(null);

  // While open: expose the notice height so the back-to-top button moves above it and
  // keyboard focus scrolled into view is not hidden behind it (scroll-padding-bottom in globals.css).
  useEffect(() => {
    const el = ref.current;
    if (closed || !el) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => root.style.setProperty("--cookie-notice-h", `${el.offsetHeight}px`));
    observer.observe(el);
    root.toggleAttribute("data-cookie-notice", true);
    return () => {
      observer.disconnect();
      root.removeAttribute("data-cookie-notice");
      root.style.removeProperty("--cookie-notice-h");
    };
  }, [closed]);

  if (closed) return null;

  function close() {
    const hadFocus = ref.current?.contains(document.activeElement) ?? false;
    closedThisVisit = true;
    try {
      localStorage.setItem(STORAGE_KEY, VERSION);
    } catch {
      // storage blocked - closedThisVisit keeps it closed until the next page load
    }
    listeners.forEach((listener) => listener());
    // the button disappears; keyboard users continue from the page content
    if (hadFocus) document.getElementById("main")?.focus({ preventScroll: true });
  }

  return (
    <section
      ref={ref}
      aria-label={notice.label}
      className="cookie-notice on-dark fixed inset-x-3 bottom-3 z-50 rounded-3xl bg-plum-950 p-4 text-cream-100 shadow-2xl shadow-plum-950/40 ring-1 ring-cream-100/15 sm:inset-x-5 sm:bottom-5 sm:px-6"
    >
      {/* a low bar along the bottom edge: on wide screens one row, so it never covers the hero buttons */}
      <div className="mx-auto flex max-w-6xl flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
        <p className="flex flex-1 gap-3 text-[0.9375rem] leading-snug">
          <Cookie aria-hidden="true" className="mt-0.5 size-6 shrink-0 text-sun-400" />
          <span>
            {notice.text}
            {policyLink && (
              <>
                {" "}
                <Link href={notice.link.href} className="font-bold text-cream-50 underline underline-offset-4 hover:text-sun-400">
                  {notice.link.label}
                </Link>
              </>
            )}
          </span>
        </p>
        <button
          type="button"
          onClick={close}
          className="min-h-11 shrink-0 self-end rounded-full bg-sun-400 px-6 font-bold text-plum-900 transition-[background-color,translate] duration-300 hover:-translate-y-0.5 hover:bg-cream-50 sm:self-auto"
        >
          {notice.accept}
        </button>
      </div>
    </section>
  );
}
