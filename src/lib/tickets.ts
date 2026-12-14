import { getSql, ensureSchema, type Ticket } from "./db";

function generateTicketNumber() {
  // e.g. PFS-250908-4821 — date-stamped, human-readable over the phone
  const d = new Date();
  const ymd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `PFS-${ymd}-${rand}`;
}

export type NewTicket = {
  kind: "support" | "consultation";
  name: string;
  phone: string;
  email?: string;
  address?: string;
  city?: string;
  state?: string;
  zip?: string;
  serialNumber?: string;
  securityKey?: string;
  attachments?: string[];
  category?: string;
  urgency?: string;
  message: string;
};

export async function createTicket(input: NewTicket): Promise<Ticket> {
  await ensureSchema();
  const sql = getSql();
  for (let attempt = 0; attempt < 3; attempt++) {
    const ticketNumber = generateTicketNumber();
    try {
      const rows = await sql`
        INSERT INTO tickets (ticket_number, kind, name, phone, email, address, city, state, zip, serial_number, security_key, attachments, category, urgency, message)
        VALUES (${ticketNumber}, ${input.kind}, ${input.name}, ${input.phone}, ${input.email ?? null},
                ${input.address ?? ""}, ${input.city ?? ""}, ${input.state ?? ""}, ${input.zip ?? ""},
                ${input.serialNumber ?? ""}, ${input.securityKey ?? ""},
                ${JSON.stringify(input.attachments ?? [])}, ${input.category ?? ""}, ${input.urgency ?? "normal"}, ${input.message})
        RETURNING *
      `;
      return rows[0] as Ticket;
    } catch (err) {
      const isUniqueViolation = err instanceof Error && err.message.includes("tickets_ticket_number_key");
      if (!isUniqueViolation || attempt === 2) throw err;
    }
  }
  throw new Error("could not allocate ticket number");
}

export async function listTickets(status?: string): Promise<Ticket[]> {
  await ensureSchema();
  const sql = getSql();
  if (status === "trash") {
    return (await sql`SELECT * FROM tickets WHERE trashed_at IS NOT NULL ORDER BY trashed_at DESC, id DESC`) as Ticket[];
  }
  if (status && status !== "all") {
    return (await sql`SELECT * FROM tickets WHERE trashed_at IS NULL AND status = ${status} ORDER BY created_at DESC`) as Ticket[];
  }
  return (await sql`SELECT * FROM tickets WHERE trashed_at IS NULL ORDER BY created_at DESC`) as Ticket[];
}

export async function moveTicketsToTrash(ids: number[], blockSender: boolean) {
  await ensureSchema();
  const sql = getSql();
  await sql`
    UPDATE tickets
    SET trashed_at = now(), blocked_as_spam = ${blockSender}
    WHERE id = ANY(${ids}::integer[]) AND trashed_at IS NULL
  `;
}

export async function restoreTickets(ids: number[]) {
  await ensureSchema();
  const sql = getSql();
  await sql`
    UPDATE tickets
    SET trashed_at = NULL, blocked_as_spam = false
    WHERE id = ANY(${ids}::integer[]) AND trashed_at IS NOT NULL
  `;
}

export async function isBlockedTicketSender(email: string, phone: string) {
  await ensureSchema();
  const sql = getSql();
  const normalizedEmail = email.trim().toLowerCase();
  const digits = phone.replace(/[^0-9]/g, "").replace(/^1(?=[0-9]{10}$)/, "");
  const nationalPhone = digits.length >= 10 && digits.length <= 15 ? digits : "";
  const internationalPhone = nationalPhone.length === 10 ? `1${nationalPhone}` : nationalPhone;
  const rows = await sql`
    SELECT 1 FROM tickets
    WHERE blocked_as_spam AND trashed_at IS NOT NULL AND (
      (${normalizedEmail} <> '' AND lower(btrim(email)) = ${normalizedEmail}) OR
      (${nationalPhone} <> '' AND regexp_replace(phone, '[^0-9]', '', 'g') IN (${nationalPhone}, ${internationalPhone}))
    )
    LIMIT 1
  `;
  return rows.length > 0;
}

export async function updateTicket(id: number, fields: { status?: string; notes?: string }) {
  const sql = getSql();
  if (fields.status !== undefined && fields.notes !== undefined) {
    await sql`UPDATE tickets SET status = ${fields.status}, notes = ${fields.notes}, updated_at = now() WHERE id = ${id} AND trashed_at IS NULL`;
  } else if (fields.status !== undefined) {
    await sql`UPDATE tickets SET status = ${fields.status}, updated_at = now() WHERE id = ${id} AND trashed_at IS NULL`;
  } else if (fields.notes !== undefined) {
    await sql`UPDATE tickets SET notes = ${fields.notes}, updated_at = now() WHERE id = ${id} AND trashed_at IS NULL`;
  }
}
