"use client";
import { createContext, useContext, useState, type ReactNode } from "react";
type Preferences = { captions: boolean; motion: boolean };
type DemoState = {
  current: number;
  select: (i: number) => void;
  completed: number[];
  toggle: (i: number) => void;
  preferences: Preferences;
  setPreferences: (p: Preferences) => void;
};
const Context = createContext<DemoState | null>(null);
export function DemoProvider({ children }: { children: ReactNode }) {
  const [current, select] = useState(0);
  const [completed, setCompleted] = useState<number[]>([]);
  const [preferences, setPreferences] = useState({
    captions: false,
    motion: false,
  });
  function toggle(index: number) {
    setCompleted((previous) =>
      previous.includes(index)
        ? previous.filter((i) => i !== index)
        : [...previous, index],
    );
  }
  return (
    <Context.Provider
      value={{
        current,
        select,
        completed,
        toggle,
        preferences,
        setPreferences,
      }}
    >
      <div className={preferences.motion ? "field-reduced" : undefined}>
        {children}
      </div>
    </Context.Provider>
  );
}
export function useDemo() {
  const context = useContext(Context);
  if (!context) throw new Error("Demo provider missing");
  return context;
}
