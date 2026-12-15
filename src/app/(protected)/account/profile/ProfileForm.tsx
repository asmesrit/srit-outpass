"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateOwnProfile } from "@/lib/outpass/updateProfile";
import type { UserProfile } from "@/lib/types";

export function ProfileForm({ user }: { user: UserProfile }) {
  const router = useRouter();
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone);
  const [parentPhone, setParentPhone] = useState(user.parentPhone ?? "");
  const [roomNo, setRoomNo] = useState(user.roomNo ?? "");
  const [floor, setFloor] = useState(user.floor ?? "");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const isStudent = user.roles.includes("student");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const result = await updateOwnProfile({ name, phone, parentPhone, roomNo, floor });
      if (result.ok) {
        setMessage({ type: "success", text: "Profile updated." });
        router.refresh();
      } else {
        setMessage({ type: "error", text: result.error });
      }
    } catch {
      setMessage({ type: "error", text: "Something went wrong. Please try again." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      {message && (
        <div
          className={`rounded-md border px-3 py-2 text-sm ${
            message.type === "success"
              ? "border-success/25 bg-success/10 text-success"
              : "border-danger/25 bg-danger/10 text-danger"
          }`}
        >
          {message.text}
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Full Name" id="name" value={name} onChange={setName} required />
        <Field label="Phone Number" id="phone" value={phone} onChange={setPhone} required />
      </div>

      {isStudent && (
        <>
          <div className="border-t border-surface-border pt-4">
            <p className="text-sm font-semibold text-text-primary">Hostel Details</p>
            <p className="text-xs text-text-secondary">
              Keep these current — they're printed on your outpass and used by the gate desk.
            </p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label="Room Number" id="roomNo" value={roomNo} onChange={setRoomNo} />
            <Field label="Floor" id="floor" value={floor} onChange={setFloor} />
          </div>
          <Field
            label="Parent / Guardian Mobile Number"
            id="parentPhone"
            value={parentPhone}
            onChange={setParentPhone}
            hint="This is the number your warden calls to verify an outpass."
          />
        </>
      )}

      <button
        type="submit"
        disabled={saving}
        className="mt-2 w-fit rounded-md bg-primary px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-dark disabled:opacity-50"
      >
        {saving ? "Saving..." : "Save Changes"}
      </button>
    </form>
  );
}

function Field({
  label,
  id,
  value,
  onChange,
  required,
  hint,
}: {
  label: string;
  id: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  hint?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-medium text-text-primary">
        {label}
      </label>
      <input
        id={id}
        type="text"
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-md border border-surface-border px-3 py-2 text-sm text-text-primary outline-none focus:border-primary"
      />
      {hint && <p className="mt-1 text-xs text-text-secondary">{hint}</p>}
    </div>
  );
}
