import {
  getWorkspaceAccessToken,
  signInWithGoogleWorkspace,
} from "../firebase";
import type { PendingWorkspaceAction } from "../types";

async function requireAccessToken(): Promise<string> {
  const existing = getWorkspaceAccessToken();
  if (existing) return existing;

  const { accessToken } = await signInWithGoogleWorkspace();
  if (!accessToken) {
    throw new Error(
      "Could not acquire Google Workspace access permission. Please grant access when prompted."
    );
  }
  return accessToken;
}

export async function executeConfirmedWorkspaceAction(
  action: PendingWorkspaceAction
): Promise<{ message: string; url?: string }> {
  let token = await requireAccessToken();

  const attemptRequest = async (accessToken: string) => {
    if (action.operation === "create_event") {
      const startIso = action.startIso || new Date(Date.now() + 3600_000).toISOString();
      const endIso =
        action.endIso ||
        new Date(new Date(startIso).getTime() + 3600_000).toISOString();

      const body: Record<string, unknown> = {
        summary: action.title,
        start: { dateTime: startIso },
        end: { dateTime: endIso },
      };
      if (action.description) body.description = action.description;
      if (action.location) body.location = action.location;

      return fetch(
        "https://www.googleapis.com/calendar/v3/calendars/primary/events",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify(body),
        }
      );
    }

    const taskBody: Record<string, unknown> = {
      title: action.title,
    };
    if (action.description) taskBody.notes = action.description;
    if (action.dueIso) taskBody.due = action.dueIso;

    return fetch(
      "https://tasks.googleapis.com/tasks/v1/lists/@default/tasks",
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(taskBody),
      }
    );
  };

  let res = await attemptRequest(token);
  if (res.status === 401) {
    const refreshed = await signInWithGoogleWorkspace();
    if (!refreshed.accessToken) {
      throw new Error("Workspace session expired. Please sign in again.");
    }
    token = refreshed.accessToken;
    res = await attemptRequest(token);
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(
      `Google Workspace request failed (${res.status}). ${errText.slice(0, 140)}`
    );
  }

  const created = await res.json();
  if (action.operation === "create_event") {
    return {
      message: `Calendar event "${created.summary || action.title}" created.`,
      url: typeof created.htmlLink === "string" ? created.htmlLink : undefined,
    };
  }
  return {
    message: `Google Task "${created.title || action.title}" added.`,
  };
}
