import { useEffect, useState } from "react";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { savePreferences, subscribePreferences } from "@/lib/preferences";

function hasSavedPreferences() {
  try {
    return Boolean(window.localStorage.getItem("eylo_prefs"));
  } catch {
    return true;
  }
}

export default function AppearanceChoice() {
  const [visible, setVisible] = useState(() => !hasSavedPreferences());

  useEffect(() => subscribePreferences(() => setVisible(false)), []);

  if (!visible) return null;

  const choices = [
    { label: "Light", value: "light", Icon: Sun },
    { label: "Dark", value: "dark", Icon: Moon },
    { label: "Use system", value: "system", Icon: Monitor },
  ];

  return (
    <aside
      aria-label="Choose your EYLO appearance"
      className="fixed inset-x-4 bottom-4 z-[60] mx-auto w-auto max-w-sm rounded-2xl border border-[var(--company-border)] bg-[var(--company-surface)] p-4 text-[var(--company-ink)] shadow-xl sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[22rem] sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[var(--company-tint)] text-[var(--company-action)]">
          <Check size={18} aria-hidden="true" />
        </span>
        <div>
          <h2 className="text-sm font-semibold">Choose your EYLO appearance</h2>
          <p className="mt-1 text-xs leading-5 text-[var(--company-muted)]">
            Set a comfortable reading theme. You can change it at any time.
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {choices.map(({ label, value, Icon }) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              savePreferences({ theme: value });
              setVisible(false);
            }}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[var(--company-border)] px-2 text-xs font-semibold transition hover:border-[var(--company-action)] hover:bg-[var(--company-tint)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--company-action)]"
          >
            <Icon size={15} aria-hidden="true" />
            {label}
          </button>
        ))}
      </div>
    </aside>
  );
}
