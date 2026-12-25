"use client";
import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, X, List } from "@phosphor-icons/react";

type Audience = "teams" | "learners" | null;
const Context = createContext<{
  audience: Audience;
  setAudience: (a: Audience) => void;
} | null>(null);
export function AudienceProvider({ children }: { children: ReactNode }) {
  const [audience, setAudience] = useState<Audience>(null);
  return (
    <Context.Provider value={{ audience, setAudience }}>
      {children}
    </Context.Provider>
  );
}
export function useAudience() {
  const context = useContext(Context);
  if (!context) throw new Error("Audience provider missing");
  return context;
}
export function Switcher() {
  const { audience, setAudience } = useAudience();
  return (
    <div className="frequency" role="group" aria-label="Choose a focus">
      {(["teams", "learners"] as const).map((item, i) => (
        <button
          key={item}
          aria-pressed={item === audience}
          onClick={() => setAudience(item === audience ? null : item)}
        >
          {i ? "For Learners" : "For Hiring Teams"}
        </button>
      ))}
    </div>
  );
}
const pages = [
  ["Story", "/story"],
  ["Portfolio", "/portfolio"],
  ["Courses", "/courses"],
  ["Inquire", "/inquire"],
];
export function Navigation({
  preview,
  enabled,
}: {
  preview: boolean;
  enabled: boolean;
}) {
  const path = usePathname();
  const menu = useRef<HTMLDialogElement>(null);
  const links = pages.filter(([, href]) => enabled || href !== "/courses");
  useEffect(() => {
    menu.current?.close();
  }, [path]);
  const items = links.map(([name, href]) => (
    <Link
      key={name}
      aria-current={path.startsWith(href) ? "page" : undefined}
      href={href}
    >
      {name}
    </Link>
  ));
  return (
    <header className="top">
      <Link className="brand" href="/">
        <span aria-hidden="true" />
        Realty by Rahul
      </Link>
      <nav className="desktop" aria-label="Primary">
        {items}
      </nav>
      <div className="utility">
        {preview && (
          <span className="stage">
            <i />
            Staging Preview
          </span>
        )}
        {enabled && (
          <Link className="pill blue desktop" href="/login">
            Sign In
          </Link>
        )}
        <button
          className="pill blue phone"
          onClick={() => menu.current?.showModal()}
          aria-label="Open menu"
        >
          <List size={18} />
          Menu
        </button>
      </div>
      <dialog className="takeover" ref={menu} aria-label="Site menu">
        <button className="pill white" onClick={() => menu.current?.close()}>
          <X />
          Close
        </button>
        <nav aria-label="Mobile">
          <Link href="/">Home</Link>
          {items}
          {preview && <Link href="/sample-lesson">Sample Lesson</Link>}
          {enabled && <Link href="/login">Sign In</Link>}
          <Link href="/policies">Policies</Link>
        </nav>
        <Link className="pill volt" href="/inquire">
          Start Inquiry <ArrowUpRight />
        </Link>
      </dialog>
    </header>
  );
}
export function Footer({ preview }: { preview: boolean }) {
  return (
    <footer>
      <div className="wrap foot">
        <div>
          <Link className="brand" href="/">
            <span aria-hidden="true" />
            Realty by Rahul
          </Link>
          <p>
            {preview
              ? "Realty by Rahul operates in staging preview. Curriculum approval, learner signup, and live course sales are currently pending. Content is educational only and does not constitute financial, legal, immigration, or career advice."
              : "Rahul Jakhar · Property media and real estate sales in Dubai."}
          </p>
        </div>
        <nav aria-label="Footer">
          <Link href="/story">Story</Link>
          <Link href="/inquire">Inquire</Link>
          <Link href="/policies">Policies</Link>
          {preview && (
            <>
              <Link href="/dashboard">My Learning</Link>
              <Link href="/orders">Order History</Link>
              <Link href="/ops">Operations</Link>
            </>
          )}
        </nav>
      </div>
    </footer>
  );
}
