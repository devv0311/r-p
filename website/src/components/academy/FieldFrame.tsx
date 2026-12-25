"use client";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  demoUrl,
  demoScreens,
  screens,
  type DemoScreen,
} from "@/lib/academy/demo-screens";

const nav: DemoScreen[] = ["work", "courses", "about", "contact"];
const footerGroups: [string, DemoScreen[]][] = [
  ["Explore", ["home", "work", "courses", "about", "contact"]],
  ["Learner Access", ["auth", "dashboard", "orders"]],
  ["Policies", ["privacy", "terms", "refund", "accessibility"]],
];
function watchNetwork(update: () => void) {
  window.addEventListener("online", update);
  window.addEventListener("offline", update);
  return () => {
    window.removeEventListener("online", update);
    window.removeEventListener("offline", update);
  };
}

export function FieldFrame({
  children,
  demoEnabled,
  authEnabled,
  localTest,
}: {
  children: ReactNode;
  demoEnabled: boolean;
  authEnabled: boolean;
  localTest: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isDemo =
    demoEnabled &&
    (pathname === demoUrl("home") || pathname.startsWith("/academy/demo/"));
  const page = pathname.split("/").at(-1) as DemoScreen;
  const screen = demoScreens.includes(page) ? page : "home";
  const learner = isDemo
    ? ["dashboard", "lesson", "account", "orders"].includes(screen)
    : pathname.startsWith("/academy/learn") ||
      pathname.startsWith("/academy/orders");
  const staff = isDemo
    ? ["admin", "operations"].includes(screen)
    : pathname.startsWith("/academy/admin");
  const [hidden, setHidden] = useState(false);
  const offline = useSyncExternalStore(
    watchNetwork,
    () => !navigator.onLine,
    () => false,
  );
  const menu = useRef<HTMLDialogElement>(null);
  const review = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() =>
      setHidden(sessionStorage.getItem("field-notice") === "dismissed"),
    );
    return () => cancelAnimationFrame(id);
  }, []);
  useEffect(() => {
    menu.current?.close();
    review.current?.close();
  }, [pathname]);
  const href = (key: DemoScreen) => {
    if (isDemo) return demoUrl(key);
    const live: Partial<Record<DemoScreen, string>> = {
      home: "/academy",
      admin: "/academy/admin",
      work: "/#work",
      about: "/#profile",
      contact: "/#contact",
      courses: "/academy/courses",
      auth: "/academy/sign-in",
      dashboard: "/academy/learn",
      orders: "/academy/orders",
    };
    return live[key] ?? "/academy/" + key;
  };
  const visible = (key: DemoScreen) => {
    if (isDemo) return true;
    if (key === "auth" || key === "dashboard") return authEnabled;
    return ["home", "work", "courses", "about", "contact", "admin"].includes(
      key,
    );
  };
  const navigation: DemoScreen[] = staff
    ? ["admin", "operations", "home", "account"]
    : learner
      ? ["dashboard", "orders", "home", "account"]
      : nav;
  function label(key: DemoScreen, primary: boolean) {
    if (key === "auth") return "Learner Sign In";
    if (key === "orders") return primary ? "Orders" : "Order History";
    if (key === "dashboard") return "My Library";
    if (key === "home" && primary && (staff || learner)) return "Public Site";
    if (key === "work" && primary) return "Work";
    if (key === "about" && primary) return "About";
    return screens[key];
  }
  const links = (list: DemoScreen[]) =>
    list.filter(visible).map((key) => (
      <Link
        key={key}
        href={href(key)}
        aria-current={pathname === href(key) ? "page" : undefined}
      >
        {label(key, list === navigation)}
      </Link>
    ));
  const showNotice =
    !(staff || learner) &&
    (!hidden ||
      screen === "courses" ||
      screen === "course" ||
      pathname.startsWith("/academy/courses"));
  const canDismiss =
    screen !== "courses" &&
    screen !== "course" &&
    !pathname.startsWith("/academy/courses");
  return (
    <div className="academy-shell field">
      <a className="field-skip" href="#academy-main">
        Skip to main content
      </a>
      <header className="field-header">
        <div className="field-wrap">
          <Link
            className="field-brand"
            href={href(staff ? "admin" : learner ? "dashboard" : "home")}
          >
            Realty by Rahul
          </Link>
          {staff && (
            <span className="field-label field-staff">STAFF WORKSPACE</span>
          )}
          <nav className="field-wide" aria-label="Main">
            {links(navigation)}
          </nav>
          {!staff && !learner && visible("auth") && (
            <Link className="field-auth" href={href("auth")}>
              <span className="field-wide">Learner Sign In</span>
              <span className="field-small">Sign In</span>
            </Link>
          )}
          <button
            className="field-small"
            onClick={() => menu.current?.showModal()}
            aria-label="Open navigation menu"
          >
            Menu
          </button>
        </div>
      </header>
      <dialog
        className="field-dialog field-menu"
        ref={menu}
        aria-label="Navigation"
      >
        <button
          aria-label="Close navigation menu"
          onClick={() => menu.current?.close()}
        >
          Close ×
        </button>
        <nav aria-label="Mobile">
          {links(navigation)}
          {!staff && !learner && links(["auth"])}
        </nav>
        {showNotice && (
          <p>
            Prelaunch: Course sales and public signups are not open yet.
            Selected work and topic previews are available to explore.
          </p>
        )}
      </dialog>
      {showNotice && (
        <div className="field-notice">
          <div className="field-wrap">
            <span className="field-info" aria-hidden="true">
              i
            </span>
            <span>
              Prelaunch: Course sales and public signups are not open yet.
              Selected work and topic previews are available to explore.
            </span>
            {canDismiss && (
              <button
                aria-label="Dismiss prelaunch notice for this session"
                onClick={() => {
                  sessionStorage.setItem("field-notice", "dismissed");
                  setHidden(true);
                }}
              >
                ×
              </button>
            )}
          </div>
        </div>
      )}
      {offline && (
        <p role="alert" className="field-wrap field-panel">
          You are offline. Open text remains readable, but video playback,
          sign-in, and saving require an internet connection.
        </p>
      )}
      {localTest && !isDemo && (
        <p className="field-wrap field-panel">
          Local test environment — synthetic courses, accounts and transactions
          only. No commercial offer or real charges.
        </p>
      )}
      <main id="academy-main" tabIndex={-1}>
        {children}
      </main>
      {isDemo && (
        <div className="field-wrap field-review-mobile">
          <button
            className="field-btn alt"
            onClick={() => review.current?.showModal()}
          >
            Design review · {screens[screen]}
          </button>
        </div>
      )}
      <footer className="field-footer">
        <div className="field-wrap">
          <div>
            <Link href={href("home")} className="field-brand">
              Realty by Rahul
            </Link>
            <p>
              Rahul Jakhar — Real estate sales and property content creator,
              Gurugram to Dubai.
            </p>
            <p>
              Independent education platform in preparation. No courses are
              currently sold on this site.
            </p>
          </div>
          {footerGroups
            .filter(([, items]) => items.some(visible))
            .map(([name, items]) => (
              <nav key={name} aria-label={name}>
                <h3>{name}</h3>
                {links(items)}
              </nav>
            ))}
          <p className="field-copyright">
            © {new Date().getFullYear()} Realty by Rahul. English edition.
          </p>
        </div>
      </footer>
      {isDemo && (
        <>
          <button
            className="field-review"
            onClick={() => review.current?.showModal()}
          >
            Design review · {screens[screen]}
          </button>
          <dialog
            ref={review}
            aria-label="Design review"
            className="field-dialog"
          >
            <button onClick={() => review.current?.close()}>Close ×</button>
            <h2>Design review</h2>
            <p>Sample content for design review only</p>
            <label>
              Choose a screen
              <select
                value={screen}
                onChange={(event) => {
                  review.current?.close();
                  router.push(demoUrl(event.target.value as DemoScreen));
                }}
              >
                {demoScreens.map((key) => (
                  <option key={key} value={key}>
                    {screens[key]}
                  </option>
                ))}
              </select>
            </label>
          </dialog>
        </>
      )}
    </div>
  );
}
