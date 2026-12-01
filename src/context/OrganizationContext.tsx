import {
  createContext,
  useContext,
  useState,
  useEffect,
  type ReactNode,
} from "react";

export const ORGANIZATIONS = [
  { id: "C4", name: "C4" },
  { id: "C5", name: "C5" },
  { id: "C31", name: "C31" },
  { id: "C32", name: "C32" },
] as const;

export type OrganizationId = (typeof ORGANIZATIONS)[number]["id"];

type OrganizationContextType = {
  organizationId: OrganizationId;
  setOrganizationId: (id: OrganizationId) => void;
};

const STORAGE_KEY = "selected-organization";

const OrganizationContext = createContext<OrganizationContextType | null>(null);

function getInitialOrganization(): OrganizationId {
  const saved = localStorage.getItem(STORAGE_KEY);

  return ORGANIZATIONS.find((org) => org.id === saved)?.id ?? "C4";
}

export function OrganizationProvider({ children }: { children: ReactNode }) {
  const [organizationId, setOrganizationId] = useState<OrganizationId>(
    getInitialOrganization,
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, organizationId);
  }, [organizationId]);

  return (
    <OrganizationContext.Provider
      value={{
        organizationId,
        setOrganizationId,
      }}
    >
      {children}
    </OrganizationContext.Provider>
  );
}

export function useOrganization() {
  const context = useContext(OrganizationContext);

  if (!context) {
    throw new Error("useOrganization requires OrganizationProvider");
  }

  return context;
}
