"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { isAdmin, loginWithPassword, logout } from "@/lib/adminAuth";
import { moveTicketsToTrash, restoreTickets, updateTicket } from "@/lib/tickets";

export async function loginAction(formData: FormData) {
  const ok = await loginWithPassword(String(formData.get("password") ?? ""));
  redirect(ok ? "/admin" : "/admin?error=1");
}

export async function logoutAction() {
  await logout();
  redirect("/admin");
}

export async function updateTicketAction(formData: FormData) {
  if (!(await isAdmin())) redirect("/admin");
  const id = Number(formData.get("id"));
  const status = String(formData.get("status") ?? "");
  const notes = String(formData.get("notes") ?? "");
  if (!Number.isInteger(id)) redirect("/admin");
  await updateTicket(id, { status, notes });
  revalidatePath("/admin");
}

export async function manageTicketsAction(_previousError: string, formData: FormData): Promise<string> {
  if (!(await isAdmin())) redirect("/admin");

  const ids = [...new Set(formData.getAll("ids").map(Number))];
  if (!ids.length || ids.some((id) => !Number.isInteger(id) || id < 1 || id > 2_147_483_647)) {
    return "Select at least one valid ticket.";
  }

  const operation = formData.get("operation");
  if (operation !== "trash" && operation !== "spam" && operation !== "restore") {
    return "Choose an action for the selected tickets.";
  }

  try {
    if (operation === "restore") await restoreTickets(ids);
    else await moveTicketsToTrash(ids, operation === "spam");
  } catch (err) {
    console.error("ticket management failed", err);
    return "Couldn't update the selected tickets. Please try again.";
  }

  revalidatePath("/admin");
  return "";
}
