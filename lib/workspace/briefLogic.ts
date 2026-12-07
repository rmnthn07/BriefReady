import type { RequirementRow } from "@/lib/db";

type UnresolvedRequirement = Pick<RequirementRow, "id" | "req_key" | "scope_outcome" | "category">;

export function getUnresolvedRequirements(
  requirements: readonly UnresolvedRequirement[]
): UnresolvedRequirement[] {
  const keyOrder = (a: UnresolvedRequirement, b: UnresolvedRequirement) =>
    Number(a.req_key.replace(/\D+/g, "")) - Number(b.req_key.replace(/\D+/g, ""));

  return [
    ...requirements
      .filter((item) => item.scope_outcome === "active" && item.category === "unclear")
      .sort(keyOrder),
    ...requirements
      .filter((item) => item.scope_outcome === "active" && item.category === "missing")
      .sort(keyOrder),
  ];
}

export function stepUnresolvedRequirement(
  items: readonly Pick<UnresolvedRequirement, "id">[],
  currentId: string | null,
  direction: 1 | -1
): string | null {
  if (items.length === 0) return null;
  const currentIndex = items.findIndex((item) => item.id === currentId);
  const nextIndex = currentIndex < 0
    ? direction === 1 ? 0 : items.length - 1
    : (currentIndex + direction + items.length) % items.length;
  return items[nextIndex].id;
}

