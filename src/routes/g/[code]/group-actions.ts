import { goto, refreshAll } from "$app/navigation";
import { resolve } from "$app/paths";

export async function leaveGroup(code: string, id: string) {
  await removeUser(code, id);
}

export async function deleteGroup(code: string) {
  const response = await fetch(`/api/group/${code}`, {
    method: "DELETE",
  });

  if (response.ok) {
    await goto(resolve("/"));
  }
}

export async function removeUser(code: string, userId: string) {
  const response = await fetch(`/api/group/${code}/user`, {
    method: "DELETE",
    body: JSON.stringify({
      userId,
    }),
  });

  if (response.ok) {
    refreshAll();
  }
}

export async function generateMatches(code: string) {
  const response = await fetch(`/api/group/${code}/match`, {
    method: "POST",
  });

  if (response.ok) {
    refreshAll();
  }
}

export async function resetMatches(code: string) {
  const response = await fetch(`/api/group/${code}/match`, {
    method: "DELETE",
  });

  if (response.ok) {
    refreshAll();
  }
}
