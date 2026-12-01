import {
  ORGANIZATIONS,
  useOrganization,
} from "../../context/OrganizationContext";

export default function OrganizationTabs() {
  const { organizationId, setOrganizationId } = useOrganization();

  return (
    <div
      role="group"
      aria-label="Chọn cơ quan"
      className="
        pointer-events-auto
        flex h-8 items-center gap-0.5
        rounded-md border border-gray-300
        bg-white p-0.5
      "
    >
      {ORGANIZATIONS.map((org) => {
        const active = organizationId === org.id;

        return (
          <button
            key={org.id}
            type="button"
            aria-pressed={active}
            onClick={() => setOrganizationId(org.id)}
            className={`
              h-full min-w-12 rounded px-3
              text-xs font-semibold
              transition-colors duration-150
              ${
                active
                  ? "bg-slate-700 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }
            `}
          >
            {org.name}
          </button>
        );
      })}
    </div>
  );
}
