<script lang="ts">
  import { getDemo } from "#lib/demo/context.ts";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { FormState } from "#lib/types.ts";
  import { refreshAll } from "$app/navigation";
  import { SvelteSet } from "svelte/reactivity";

  const demo = getDemo();

  interface User {
    id: string;
    name: string;
  }

  let {
    code,
    members,
    restrictions,
    closed,
  }: {
    code: string;
    members: User[];
    restrictions: Set<string>;
    closed?: boolean;
  } = $props();

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  let modal = <Modal>$state();

  let currentUser: User | null = $state(null);
  const draftRestrictions = new SvelteSet<string>();
  const selectedRestrictions = $derived(demo ? draftRestrictions : restrictions);

  export function show(user: User) {
    formState = FormState.Idle;

    if (demo) {
      draftRestrictions.clear();
      for (const restriction of restrictions) draftRestrictions.add(restriction);
    }
    currentUser = user;
    modal.show();
  }

  async function submit(e: Event) {
    e.preventDefault();
    if (demo) return;

    if (!currentUser) return;

    const response = await fetch(`/api/group/${code}/restriction`, {
      method: "PUT",
      body: JSON.stringify({
        senderId: currentUser.id,
        restrictions: Array.from(restrictions).map((item: string) => {
          const [senderId, recipientId] = item.split("->");
          return `${senderId}->${recipientId}`;
        }),
      }),
    });

    if (response.ok) {
      formState = FormState.Success;
      statusMessage = "Updated";

      modal.close();
      refreshAll();
    } else {
      formState = FormState.Error;
      statusMessage = (await response.json()).message;
    }
  }
</script>

<Modal title="Exclude recipients" bind:this={modal} demoRestricted={!!demo}>
  <p class="text-sm">
    Who is <span class="font-semibold">{currentUser?.name}</span> allowed to receive as a recipient?
  </p>
  <ul class="flex flex-col gap-2">
    {#each members.filter((user) => user.id !== currentUser?.id) as member (member.id)}
      <li class="border-b first:border-t">
        <label class="label gap-2 leading-loose text-base-content">
          <input
            type="checkbox"
            class="checkbox"
            checked={!selectedRestrictions.has(`${currentUser?.id}->${member.id}`)}
            disabled={closed}
            onchange={(e) => {
              const key = `${currentUser?.id}->${member.id}`;
              const target = e.target as HTMLInputElement;
              if (target.checked) {
                selectedRestrictions.delete(key);
              } else {
                selectedRestrictions.add(key);
              }
            }}
          />
          {member.name}
        </label>
      </li>
    {/each}
  </ul>
  <p class="text-sm text-base-content/50">
    Restrictions only apply in one direction. If you want to prevent anyone from receiving <span
      class="font-semibold">{currentUser?.name}</span
    > as a recipient, you must do so separately
  </p>
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
  {#snippet buttons()}
    {#if !closed}
      <button class="btn" onclick={submit} disabled={!!demo}>Save</button>
    {:else}
      <button class="btn">Close</button>
    {/if}
  {/snippet}
</Modal>
