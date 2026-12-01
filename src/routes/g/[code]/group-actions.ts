import { goto, refreshAll } from "$app/navigation";
import { resolve } from "$app/paths";

export type GroupActionResult = { warning?: string };

export async function requestGroupAction(
  path: string,
  method: string,
  body?: unknown,
): Promise<GroupActionResult> {
  const failureMessage = "Unable to complete this action. Please try again.";
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      ...(body === undefined
        ? {}
        : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error(failureMessage);
  }

  const result = await response.json().catch(() => {
    throw new Error(failureMessage);
  });

  if (!response.ok) {
    throw new Error(typeof result?.message === "string" ? result.message : failureMessage);
  }

  return { warning: typeof result?.warning === "string" ? result.warning : undefined };
}

export async function leaveGroup(code: string, id: string) {
  return removeUser(code, id);
}

export async function deleteGroup(code: string) {
  await requestGroupAction(`/api/group/${code}`, "DELETE");
  await goto(resolve("/"));
}

export async function removeUser(code: string, userId: string) {
  const result = await requestGroupAction(`/api/group/${code}/user`, "DELETE", { userId });
  await refreshAll();
  return result;
}

export async function generateMatches(code: string) {
  const result = await requestGroupAction(`/api/group/${code}/match`, "POST");
  await refreshAll();
  return result;
}

export async function retryNotifications(code: string) {
  const result = await requestGroupAction(`/api/group/${code}/match`, "PATCH");
  await refreshAll();
  return result;
}

export async function resetMatches(code: string) {
  const result = await requestGroupAction(`/api/group/${code}/match`, "DELETE");
  await refreshAll();
  return result;
}
