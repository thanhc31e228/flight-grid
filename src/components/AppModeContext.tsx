import { createContext, useContext, useState, type ReactNode } from "react";

export type AppMode = "live" | "exercise";

type AppModeContextType = {
  appMode: AppMode;
  setAppMode: (mode: AppMode) => void;

  isLiveMode: boolean;
  isExerciseMode: boolean;
};

const AppModeContext = createContext<AppModeContextType | undefined>(undefined);

export default function AppModeProvider({ children }: { children: ReactNode }) {
  const [appMode, setAppMode] = useState<AppMode>("live");

  return (
    <AppModeContext.Provider
      value={{
        appMode,
        setAppMode,

        isLiveMode: appMode === "live",
        isExerciseMode: appMode === "exercise",
      }}
    >
      {children}
    </AppModeContext.Provider>
  );
}

export function useAppMode() {
  const context = useContext(AppModeContext);

  if (!context) {
    throw new Error("useAppMode must be used inside AppModeProvider");
  }

  return context;
}
