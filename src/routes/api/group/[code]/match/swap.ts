export function swap(
  participants: string[],
  restricted: Set<string>,
): Record<string, string> | null {
  if (participants.length < 2) return null;

  function shuffle<T>(values: T[]): T[] {
    for (let index = values.length - 1; index > 0; index--) {
      const other = Math.floor(Math.random() * (index + 1));
      [values[index], values[other]] = [values[other], values[index]];
    }
    return values;
  }

  const allowed = new Map(
    participants.map((sender) => [
      sender,
      shuffle(
        participants.filter(
          (recipient) => recipient !== sender && !restricted.has(`${sender}->${recipient}`),
        ),
      ),
    ]),
  );
  const senders = new Map<string, string>();

  // Find augmenting paths rather than enumerating all complete assignments.
  // Each search visits a recipient at most once, including impossible draws.
  function assign(sender: string, visited: Set<string>): boolean {
    for (const recipient of allowed.get(sender) ?? []) {
      if (visited.has(recipient)) continue;
      visited.add(recipient);
      const previous = senders.get(recipient);
      if (previous === undefined || assign(previous, visited)) {
        senders.set(recipient, sender);
        return true;
      }
    }
    return false;
  }

  for (const sender of shuffle([...participants])) {
    if (!assign(sender, new Set())) return null;
  }

  return Object.fromEntries(Array.from(senders, ([recipient, sender]) => [sender, recipient]));
}
