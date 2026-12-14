"use client";

import { createContext, useActionState, useContext, useState, type ReactNode } from "react";
import { manageTicketsAction } from "./actions";

const Selection = createContext<{
  selected: number[];
  toggle: (id: number) => void;
  pending: boolean;
} | null>(null);

const buttonStyle = { padding: "8px 14px", fontSize: 13 };

export function TicketSelection({ ids, inTrash, children }: {
  ids: number[];
  inTrash: boolean;
  children: ReactNode;
}) {
  const [selected, setSelected] = useState<number[]>([]);
  const [error, action, pending] = useActionState(manageTicketsAction, "");
  const allSelected = ids.length > 0 && ids.length === selected.length;
  const disabled = pending || selected.length === 0;

  function toggle(id: number) {
    setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  }

  return (
    <Selection.Provider value={{ selected, toggle, pending }}>
      {ids.length > 0 && (
        <form
          action={action}
          onSubmit={(event) => {
            const submitter = (event.nativeEvent as SubmitEvent).submitter;
            if (!(submitter instanceof HTMLButtonElement)) {
              event.preventDefault();
              return;
            }
            if (submitter.value === "restore") return;
            const count = `${selected.length} ticket${selected.length === 1 ? "" : "s"}`;
            const message = submitter.value === "spam"
              ? `Move ${count} to Trash and block their email addresses and phone numbers? Restoring a ticket lifts its block.`
              : `Move ${count} to Trash? You can restore them later.`;
            if (!window.confirm(message)) event.preventDefault();
          }}
          style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}
        >
          {selected.map((id) => <input key={id} type="hidden" name="ids" value={id} />)}
          <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14 }}>
              <input
                type="checkbox"
                checked={allSelected}
                disabled={pending}
                onChange={(event) => setSelected(event.target.checked ? ids : [])}
                style={{ accentColor: "var(--accent)" }}
              />
              Select all in view
            </label>
            <span role="status" style={{ color: "var(--n400)", fontSize: 13 }}>
              {pending ? "Updating tickets…" : `${selected.length} selected`}
            </span>
            {inTrash ? (
              <button className="btn btn-outline" name="operation" value="restore" disabled={disabled} style={buttonStyle}>Restore</button>
            ) : (
              <>
                <button className="btn btn-outline" name="operation" value="trash" disabled={disabled} style={buttonStyle}>Move to Trash</button>
                <button className="btn btn-outline" name="operation" value="spam" disabled={disabled} style={buttonStyle}>Mark as spam</button>
              </>
            )}
          </div>
          {error && <p role="alert" style={{ color: "var(--accent)", fontSize: 14 }}>{error}</p>}
        </form>
      )}
      {children}
    </Selection.Provider>
  );
}

export function TicketCheckbox({ id, ticketNumber }: { id: number; ticketNumber: string }) {
  const selection = useContext(Selection);
  if (!selection) return null;

  return (
    <input
      type="checkbox"
      aria-label={`Select ticket ${ticketNumber}`}
      checked={selection.selected.includes(id)}
      onChange={() => selection.toggle(id)}
      disabled={selection.pending}
      style={{ accentColor: "var(--accent)", width: 18, height: 18, margin: 0 }}
    />
  );
}
