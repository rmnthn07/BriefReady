"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  Archive,
  ArchiveRestore,
  ArrowUpRight,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import Card from "@/components/ui/Card";
import type {
  BuilderDashboardClientRow,
  BuilderDashboardProjectRow,
  ClientRow,
  ProjectStatus,
} from "@/lib/db";
import { cn } from "@/lib/cn";

const PROJECT_STATUS_STYLES: Record<
  ProjectStatus,
  { label: string; className: string }
> = {
  draft: { label: "Draft", className: "bg-tray text-muted" },
  clarifying: {
    label: "Clarifying",
    className: "bg-sand/60 text-ink",
  },
  reconciling: {
    label: "Reconciling",
    className: "bg-[#dcebf7] text-[#1e5a8a]",
  },
  updated: {
    label: "Updated",
    className: "bg-[#dcebf7] text-[#1e5a8a]",
  },
  finalised: {
    label: "Final",
    className: "bg-[#dff0e4] text-[#2f7a4d]",
  },
};

function formatRelativeDate(iso: string | null): string {
  if (!iso) return "No activity";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function InputField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  required = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <label className="block">
      <span className="text-[11px] font-medium text-muted">{label}</span>
      <input
        type={type}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1.5 w-full rounded-xl border border-line bg-tray/50 px-3 py-2 text-[12px] text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-forest focus:bg-white"
      />
    </label>
  );
}

export default function ClientsView({
  initialClients,
  initialError = null,
}: {
  initialClients: BuilderDashboardClientRow[];
  initialError?: string | null;
}) {
  const [clients, setClients] =
    useState<BuilderDashboardClientRow[]>(initialClients);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);

  // Drawer state
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);
  const [drawerClient, setDrawerClient] = useState<ClientRow | null>(null);
  const [drawerProjects, setDrawerProjects] = useState<
    BuilderDashboardProjectRow[]
  >([]);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editCompany, setEditCompany] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editNotes, setEditNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  // New client modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [newCompany, setNewCompany] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newNotes, setNewNotes] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  const fetchClients = useCallback(async (archived: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/clients?includeArchived=${archived ? "true" : "false"}`
      );
      const data = (await res.json().catch(() => ({}))) as {
        clients?: BuilderDashboardClientRow[];
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Unable to load clients.");
        return;
      }
      setClients(data.clients ?? []);
    } catch {
      setError("Network error while loading clients.");
    } finally {
      setLoading(false);
    }
  }, []);

  async function handleToggleArchived() {
    const next = !includeArchived;
    setIncludeArchived(next);
    await fetchClients(next);
  }

  const openDrawer = useCallback(async (clientId: string) => {
    setSelectedId(clientId);
    setDrawerLoading(true);
    setDrawerError(null);
    setSaveMessage(null);
    setDrawerClient(null);
    setDrawerProjects([]);

    try {
      const res = await fetch(`/api/clients/${clientId}`);
      const data = (await res.json().catch(() => ({}))) as {
        client?: ClientRow;
        projects?: BuilderDashboardProjectRow[];
        error?: string;
      };
      if (!res.ok || !data.client) {
        setDrawerError(data.error ?? "Client not found.");
        return;
      }
      setDrawerClient(data.client);
      setDrawerProjects(data.projects ?? []);
      setEditName(data.client.name);
      setEditEmail(data.client.email ?? "");
      setEditCompany(data.client.company ?? "");
      setEditPhone(data.client.phone ?? "");
      setEditNotes(data.client.notes ?? "");
    } catch {
      setDrawerError("Network error while loading client.");
    } finally {
      setDrawerLoading(false);
    }
  }, []);

  function closeDrawer() {
    setSelectedId(null);
    setDrawerClient(null);
    setDrawerError(null);
    setSaveMessage(null);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (modalOpen) setModalOpen(false);
        else if (selectedId) closeDrawer();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen, selectedId]);

  async function handleSaveDrawer(e: React.FormEvent) {
    e.preventDefault();
    if (!drawerClient || saving) return;
    setSaving(true);
    setDrawerError(null);
    setSaveMessage(null);

    try {
      const res = await fetch(`/api/clients/${drawerClient.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          email: editEmail,
          company: editCompany,
          phone: editPhone,
          notes: editNotes,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        client?: ClientRow;
        error?: string;
      };
      if (!res.ok || !data.client) {
        setDrawerError(data.error ?? "Unable to save changes.");
        return;
      }
      setDrawerClient(data.client);
      setSaveMessage("Saved");
      await fetchClients(includeArchived);
    } catch {
      setDrawerError("Network error while saving changes.");
    } finally {
      setSaving(false);
    }
  }

  async function handleArchiveToggle() {
    if (!drawerClient || saving) return;
    setSaving(true);
    setDrawerError(null);
    setSaveMessage(null);

    const nextArchived = !drawerClient.is_archived;
    try {
      const res = await fetch(`/api/clients/${drawerClient.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_archived: nextArchived }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        client?: ClientRow;
        error?: string;
      };
      if (!res.ok || !data.client) {
        setDrawerError(data.error ?? "Unable to update archive status.");
        return;
      }
      setDrawerClient(data.client);
      await fetchClients(includeArchived);
      if (nextArchived && !includeArchived) {
        closeDrawer();
      } else {
        setSaveMessage(nextArchived ? "Archived" : "Restored");
      }
    } catch {
      setDrawerError("Network error while updating archive status.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateClient(e: React.FormEvent) {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    setCreateError(null);

    try {
      const res = await fetch("/api/clients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newName,
          email: newEmail,
          company: newCompany,
          phone: newPhone,
          notes: newNotes,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        client?: ClientRow;
        error?: string;
      };
      if (!res.ok || !data.client) {
        setCreateError(data.error ?? "Unable to create client.");
        return;
      }

      setNewName("");
      setNewEmail("");
      setNewCompany("");
      setNewPhone("");
      setNewNotes("");
      setModalOpen(false);
      await fetchClients(includeArchived);
    } catch {
      setCreateError("Network error while creating client.");
    } finally {
      setCreating(false);
    }
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.email?.toLowerCase().includes(q) ?? false) ||
        (c.company?.toLowerCase().includes(q) ?? false)
    );
  }, [clients, search]);

  return (
    <>
      <Card className="p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[15px] font-semibold">
              {includeArchived ? "All clients (including archived)" : "All clients"}
            </div>
            <div className="text-[11px] text-muted">
              {filtered.length} {filtered.length === 1 ? "client" : "clients"} shown
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-line bg-tray/50 px-3 py-1.5">
              <Search size={13} className="text-muted" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search clients..."
                aria-label="Search clients"
                className="w-44 bg-transparent text-[12px] text-ink outline-none placeholder:text-muted"
              />
              {search ? (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="text-muted hover:text-ink"
                >
                  <X size={12} />
                </button>
              ) : null}
            </div>

            <button
              type="button"
              onClick={handleToggleArchived}
              aria-pressed={includeArchived}
              className={cn(
                "flex items-center gap-1.5 rounded-xl border px-3 py-2 text-[12px] font-medium transition-colors",
                includeArchived
                  ? "border-ink bg-ink text-white"
                  : "border-line bg-white text-ink hover:bg-tray"
              )}
            >
              <Archive size={13} />
              Archived
            </button>

            <button
              type="button"
              onClick={() => {
                setCreateError(null);
                setModalOpen(true);
              }}
              className="flex items-center gap-1.5 rounded-xl bg-ink px-3.5 py-2 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
            >
              <Plus size={14} />
              New client
            </button>
          </div>
        </div>

        {loading ? (
          <div className="mt-4 space-y-2.5" aria-busy="true">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-12 animate-pulse rounded-xl bg-tray"
              />
            ))}
          </div>
        ) : error ? (
          <div className="mt-4 flex items-center justify-between rounded-2xl border border-line bg-tray/60 p-4 text-[12px]">
            <span className="text-[#b4503e]">{error}</span>
            <button
              type="button"
              onClick={() => fetchClients(includeArchived)}
              className="rounded-xl border border-line bg-white px-3 py-1.5 text-[12px] font-medium hover:bg-tray"
            >
              Retry
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-6 flex flex-col items-center justify-center rounded-2xl border border-dashed border-line bg-tray/40 px-6 py-12 text-center">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-muted shadow-pill">
              <Users size={18} />
            </span>
            <p className="mt-3 text-[14px] font-semibold">
              {search ? "No matching clients" : "No clients yet"}
            </p>
            <p className="mt-1 max-w-sm text-[12px] text-muted">
              {search
                ? "Try a different name, email, or company."
                : "Add the first client you are scoping a project brief with."}
            </p>
            {!search ? (
              <button
                type="button"
                onClick={() => {
                  setCreateError(null);
                  setModalOpen(true);
                }}
                className="mt-4 flex items-center gap-1.5 rounded-xl bg-ink px-3.5 py-2 text-[12px] font-medium text-white transition-opacity hover:opacity-90"
              >
                <Plus size={14} />
                New client
              </button>
            ) : null}
          </div>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[12px]">
              <thead className="text-[10px] text-muted">
                <tr className="border-b border-line">
                  <th className="pb-2 font-medium">Client</th>
                  <th className="pb-2 font-medium">Company</th>
                  <th className="pb-2 font-medium">Projects</th>
                  <th className="pb-2 font-medium">Open projects</th>
                  <th className="pb-2 font-medium">Last activity</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((row) => (
                  <tr
                    key={row.client_id}
                    onClick={() => openDrawer(row.client_id)}
                    className={cn(
                      "cursor-pointer border-b border-line/70 transition-colors last:border-0 hover:bg-tray/60",
                      selectedId === row.client_id && "bg-tray/80"
                    )}
                  >
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-ink">
                          {row.name}
                        </span>
                        {row.is_archived ? (
                          <span className="rounded-full bg-tray px-2 py-0.5 text-[10px] font-medium text-muted">
                            Archived
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[10px] text-muted">
                        {row.email ?? "No email"}
                      </div>
                    </td>
                    <td className="py-3 pr-4 text-ink">
                      {row.company ?? <span className="text-muted">—</span>}
                    </td>
                    <td className="py-3 pr-4 font-semibold text-ink">
                      {row.project_count}
                    </td>
                    <td className="py-3 pr-4">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-1 text-[10px] font-medium",
                          Number(row.open_projects) > 0
                            ? "bg-[#dcebf7] text-[#1e5a8a]"
                            : "bg-tray text-muted"
                        )}
                      >
                        {row.open_projects} open
                      </span>
                    </td>
                    <td className="py-3 text-muted">
                      {formatRelativeDate(row.last_activity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Right-side Client Drawer */}
      <AnimatePresence>
        {selectedId ? (
          <div className="fixed inset-0 z-[70] flex justify-end">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeDrawer}
              className="absolute inset-0 bg-ink/20 backdrop-blur-[2px]"
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 360, damping: 36 }}
              className="relative z-10 flex h-full w-full max-w-[440px] flex-col overflow-y-auto rounded-l-[28px] bg-white p-6 shadow-card"
            >
              <div className="flex items-start justify-between border-b border-line pb-4">
                <div>
                  <h2 className="text-[18px] font-semibold leading-tight text-ink">
                    {drawerClient?.name ?? "Client details"}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-muted">
                    {drawerClient?.is_archived
                      ? "Archived client · read-only history preserved"
                      : "Edit contact info, private notes, or view projects"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeDrawer}
                  aria-label="Close drawer"
                  className="grid h-8 w-8 place-items-center rounded-full border border-line text-muted hover:bg-tray hover:text-ink"
                >
                  <X size={15} />
                </button>
              </div>

              {drawerLoading ? (
                <div className="mt-5 space-y-3" aria-busy="true">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <div
                      key={i}
                      className="h-10 animate-pulse rounded-xl bg-tray"
                    />
                  ))}
                </div>
              ) : drawerError && !drawerClient ? (
                <div className="mt-5 rounded-2xl border border-line bg-tray/60 p-4 text-[12px] text-[#b4503e]">
                  {drawerError}
                </div>
              ) : drawerClient ? (
                <div className="mt-5 flex flex-1 flex-col justify-between gap-6">
                  <form onSubmit={handleSaveDrawer} className="space-y-3.5">
                    <InputField
                      label="Name"
                      required
                      value={editName}
                      onChange={setEditName}
                      placeholder="Asha Mehta"
                    />
                    <InputField
                      label="Email"
                      type="email"
                      value={editEmail}
                      onChange={setEditEmail}
                      placeholder="asha@threadline.com"
                    />
                    <InputField
                      label="Company"
                      value={editCompany}
                      onChange={setEditCompany}
                      placeholder="Threadline Clothing"
                    />
                    <InputField
                      label="Phone"
                      value={editPhone}
                      onChange={setEditPhone}
                      placeholder="+91 98..."
                    />
                    <label className="block">
                      <span className="text-[11px] font-medium text-muted">
                        Private notes (builder only — never shown to client)
                      </span>
                      <textarea
                        rows={3}
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        placeholder="Internal context, preferences, or reminders..."
                        className="mt-1.5 w-full resize-none rounded-xl border border-line bg-tray/50 px-3 py-2 text-[12px] text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-forest focus:bg-white"
                      />
                    </label>

                    {drawerError ? (
                      <p className="text-[11px] font-medium text-[#b4503e]">
                        {drawerError}
                      </p>
                    ) : saveMessage ? (
                      <p className="text-[11px] font-medium text-[#2f7a4d]">
                        {saveMessage}
                      </p>
                    ) : null}

                    <div className="flex items-center justify-between pt-1">
                      <button
                        type="button"
                        onClick={handleArchiveToggle}
                        disabled={saving}
                        className="flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-[12px] font-medium text-ink transition-colors hover:bg-tray disabled:opacity-50"
                      >
                        {drawerClient.is_archived ? (
                          <>
                            <ArchiveRestore size={13} />
                            Restore
                          </>
                        ) : (
                          <>
                            <Archive size={13} />
                            Archive
                          </>
                        )}
                      </button>

                      <button
                        type="submit"
                        disabled={saving}
                        className="rounded-xl bg-ink px-4 py-2 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                      >
                        {saving ? "Saving..." : "Save changes"}
                      </button>
                    </div>
                  </form>

                  <div className="border-t border-line pt-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[13px] font-semibold text-ink">
                        Projects ({drawerProjects.length})
                      </h3>
                      <Link
                        href="/projects"
                        className="text-[11px] font-medium text-muted hover:text-ink"
                      >
                        All projects
                      </Link>
                    </div>

                    {drawerProjects.length === 0 ? (
                      <p className="mt-2 rounded-xl bg-tray/60 px-3 py-3 text-[11px] text-muted">
                        No projects linked to this client yet.
                      </p>
                    ) : (
                      <ul className="mt-2.5 space-y-2">
                        {drawerProjects.map((p) => {
                          const badge = PROJECT_STATUS_STYLES[p.project_status];
                          return (
                            <li key={p.project_id}>
                              <Link
                                href={`/projects/${p.project_id}`}
                                className="flex items-center justify-between rounded-xl border border-line px-3 py-2.5 transition-colors hover:bg-tray/60"
                              >
                                <div className="min-w-0 pr-2">
                                  <div className="truncate text-[12px] font-semibold text-ink">
                                    {p.name}
                                  </div>
                                  <div className="text-[10px] text-muted">
                                    Updated {formatRelativeDate(p.updated_at)}
                                  </div>
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  <span
                                    className={cn(
                                      "rounded-full px-2 py-0.5 text-[10px] font-medium",
                                      badge.className
                                    )}
                                  >
                                    {badge.label}
                                  </span>
                                  <ArrowUpRight
                                    size={13}
                                    className="text-muted"
                                  />
                                </div>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>
                </div>
              ) : null}
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>

      {/* New Client Modal */}
      <AnimatePresence>
        {modalOpen ? (
          <div className="fixed inset-0 z-[75] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setModalOpen(false)}
              className="absolute inset-0 bg-ink/25 backdrop-blur-[2px]"
            />
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.2 }}
              className="relative z-10 w-full max-w-[460px] rounded-[28px] bg-white p-6 shadow-card"
            >
              <div className="flex items-start justify-between border-b border-line pb-4">
                <div>
                  <h2 className="text-[18px] font-semibold text-ink">
                    New client
                  </h2>
                  <p className="mt-0.5 text-[11px] text-muted">
                    Add a client to link to your project briefs.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  aria-label="Close modal"
                  className="grid h-8 w-8 place-items-center rounded-full border border-line text-muted hover:bg-tray hover:text-ink"
                >
                  <X size={15} />
                </button>
              </div>

              <form onSubmit={handleCreateClient} className="mt-4 space-y-3.5">
                <InputField
                  label="Name *"
                  required
                  value={newName}
                  onChange={setNewName}
                  placeholder="Asha Mehta"
                />
                <InputField
                  label="Email"
                  type="email"
                  value={newEmail}
                  onChange={setNewEmail}
                  placeholder="asha@threadline.com"
                />
                <div className="grid grid-cols-2 gap-3">
                  <InputField
                    label="Company"
                    value={newCompany}
                    onChange={setNewCompany}
                    placeholder="Threadline"
                  />
                  <InputField
                    label="Phone"
                    value={newPhone}
                    onChange={setNewPhone}
                    placeholder="+91 98..."
                  />
                </div>
                <label className="block">
                  <span className="text-[11px] font-medium text-muted">
                    Private notes (builder only)
                  </span>
                  <textarea
                    rows={2}
                    value={newNotes}
                    onChange={(e) => setNewNotes(e.target.value)}
                    placeholder="Optional internal notes..."
                    className="mt-1.5 w-full resize-none rounded-xl border border-line bg-tray/50 px-3 py-2 text-[12px] text-ink outline-none transition-colors placeholder:text-muted/70 focus:border-forest focus:bg-white"
                  />
                </label>

                {createError ? (
                  <p className="text-[11px] font-medium text-[#b4503e]">
                    {createError}
                  </p>
                ) : null}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="rounded-xl border border-line px-3.5 py-2 text-[12px] font-medium text-ink hover:bg-tray"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={creating}
                    className="rounded-xl bg-ink px-4 py-2 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
                  >
                    {creating ? "Creating..." : "Create client"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
