"use client";

import { useActionState } from "react";
import { saveSite, saveStaff, type TeamState } from "@/app/actions/team";
import { Notice } from "@/components/ui";

const input =
  "mt-1 min-h-12 w-full rounded-xl border border-navy/25 bg-white px-3 text-base outline-none focus:ring-2 focus:ring-navy";

function Status({ state }: { state: TeamState }) {
  if (state.error) return <Notice tone="error">{state.error}</Notice>;
  if (state.saved) return <Notice>{state.saved}</Notice>;
  return null;
}

export type StaffRow = {
  id: string;
  name: string;
  email: string;
  role: string;
  active: boolean;
  linked: boolean;
};

export function StaffForm({
  staff,
  isMe,
}: {
  staff?: StaffRow;
  isMe?: boolean;
}) {
  const [state, action, pending] = useActionState<TeamState, FormData>(
    saveStaff,
    {},
  );
  const key = staff?.id ?? "new";
  return (
    <form action={action} className="rounded-2xl bg-white p-4 shadow-sm">
      {staff ? <input type="hidden" name="id" value={staff.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <label htmlFor={`${key}-name`} className="block text-sm font-semibold">
          Name shown in the app
          <input
            id={`${key}-name`}
            name="name"
            defaultValue={staff?.name}
            required
            maxLength={40}
            className={input}
          />
        </label>
        <label htmlFor={`${key}-email`} className="block text-sm font-semibold">
          Email they sign in with
          <input
            id={`${key}-email`}
            name="email"
            type="email"
            defaultValue={staff?.email}
            required
            className={input}
          />
        </label>
        <label htmlFor={`${key}-role`} className="block text-sm font-semibold">
          Role
          <select
            id={`${key}-role`}
            name="role"
            defaultValue={staff?.role ?? "receptionist"}
            className={input}
            disabled={isMe}
          >
            <option value="receptionist">Receptionist</option>
            <option value="manager">Manager</option>
          </select>
          {isMe ? <input type="hidden" name="role" value="manager" /> : null}
        </label>
        {staff ? (
          <label
            htmlFor={`${key}-active`}
            className="block text-sm font-semibold"
          >
            Login
            <select
              id={`${key}-active`}
              name="active"
              defaultValue={staff.active ? "yes" : "no"}
              className={input}
              disabled={isMe}
            >
              <option value="yes">Can sign in</option>
              <option value="no">Removed</option>
            </select>
            {isMe ? <input type="hidden" name="active" value="yes" /> : null}
          </label>
        ) : null}
      </div>
      {staff ? (
        <p className="mt-2 text-sm">
          {staff.linked ? "Has signed in." : "Hasn't signed in yet."}
        </p>
      ) : null}
      <div className="mt-3">
        <Status state={state} />
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 w-full rounded-xl bg-navy px-4 font-bold text-white disabled:opacity-60"
        >
          {pending ? "Saving…" : staff ? `Save ${staff.name}` : "Add login"}
        </button>
      </div>
    </form>
  );
}

export type SiteRow = {
  id: string;
  name: string;
  slug: string;
  whatsapp: string;
  phone: string;
  email: string;
  emergency: string;
  instagramHandle: string;
  instagramUrl: string;
  facebookUrl: string;
  active: boolean;
};

export function SiteForm({ site }: { site?: SiteRow }) {
  const [state, action, pending] = useActionState<TeamState, FormData>(
    saveSite,
    {},
  );
  const key = site?.id ?? "new-site";
  const field = (name: keyof SiteRow, label: string, type = "text") => (
    <label htmlFor={`${key}-${name}`} className="block text-sm font-semibold">
      {label}
      <input
        id={`${key}-${name}`}
        name={name}
        type={type}
        defaultValue={site ? String(site[name] ?? "") : ""}
        required={name === "name"}
        className={input}
      />
    </label>
  );
  return (
    <form action={action} className="rounded-2xl bg-white p-4 shadow-sm">
      {site ? <input type="hidden" name="id" value={site.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        {field("name", "Site name")}
        {site ? field("slug", "Short name (used inside the app)") : null}
        {field("whatsapp", "WhatsApp number", "tel")}
        {field("phone", "Phone number", "tel")}
        {field("email", "Email", "email")}
        {field("emergency", "Emergency number", "tel")}
        {field("instagramHandle", "Instagram name (e.g. @dermaskin.mcr)")}
        {field("instagramUrl", "Instagram link", "url")}
        {field("facebookUrl", "Facebook link", "url")}
        {site ? (
          <label
            htmlFor={`${key}-active`}
            className="block text-sm font-semibold"
          >
            Status
            <select
              id={`${key}-active`}
              name="active"
              defaultValue={site.active ? "yes" : "no"}
              className={input}
            >
              <option value="yes">Open</option>
              <option value="no">
                Closed (hidden from patients and staff)
              </option>
            </select>
          </label>
        ) : null}
      </div>
      <div className="mt-3">
        <Status state={state} />
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 w-full rounded-xl bg-navy px-4 font-bold text-white disabled:opacity-60"
        >
          {pending ? "Saving…" : site ? `Save ${site.name}` : "Add site"}
        </button>
      </div>
    </form>
  );
}
