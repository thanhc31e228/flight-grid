import { AppMode } from "../AppModeContext";

type ModeTabsProps = {
  mode: AppMode;
  onChange: (mode: AppMode) => void;
};

const TABS: {
  value: AppMode;
  label: string;
}[] = [
  { value: "live", label: "Trực tiếp" },
  { value: "exercise", label: "Bài tập" },
];

export default function ModeTabs({ mode, onChange }: ModeTabsProps) {
  return (
    <div
      role="group"
      aria-label="Chuyển chế độ"
      className="
        inline-flex shrink-0 items-center gap-0.5
        rounded-md bg-slate-100 p-0.5
      "
    >
      {TABS.map((tab) => {
        const active = mode === tab.value;

        return (
          <button
            key={tab.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(tab.value)}
            className={`
              flex h-7 items-center justify-center
              gap-1.5 whitespace-nowrap rounded
              px-3 text-xs transition-colors
              ${
                active
                  ? "bg-white font-semibold text-slate-800 shadow-sm"
                  : "font-medium text-slate-500 hover:text-slate-800"
              }
            `}
          >
            {active && (
              <span
                className={`
                  h-1.5 w-1.5 shrink-0 rounded-full
                  ${tab.value === "live" ? "bg-emerald-500" : "bg-amber-500"}
                `}
              />
            )}

            {tab.label}
          </button>
        );
      })}
    </div>
  );
}
