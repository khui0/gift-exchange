<script lang="ts">
  import FormStatus from "#lib/components/form/form-status.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { FormState } from "#lib/types.ts";
  import { refreshAll } from "$app/navigation";

  let {
    code,
  }: {
    code: string;
  } = $props();

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  let modal = <Modal>$state();

  export function show() {
    formState = FormState.Idle;
    modal.show();
  }

  async function submit(e: Event) {
    e.preventDefault();

    const response = await fetch(`/api/group/${code}/restriction`, {
      method: "PUT",
      body: JSON.stringify({}),
    });

    if (response.ok) {
      formState = FormState.Success;
      statusMessage = "Updated";

      refreshAll();
    } else {
      formState = FormState.Error;
      statusMessage = (await response.json()).message;
    }
  }
</script>

<Modal title="Wishlist" bind:this={modal}>
  <ul class="flex flex-col gap-2">
    <!-- {#each members.filter((user) => user.id !== currentUser?.id) as member (member.id)}
      <li class="border-b first:border-t">
        <label class="label gap-2 leading-loose text-base-content">
          <input
            type="checkbox"
            class="checkbox"
            checked={!restrictions.has(`${currentUser?.id}->${member.id}`)}
            disabled={closed}
            onchange={(e) => {
              const key = `${currentUser?.id}->${member.id}`;
              const target = e.target as HTMLInputElement;
              if (target.checked) {
                restrictions.delete(key);
              } else {
                restrictions.add(key);
              }
            }}
          />
          {member.name}
        </label>
      </li>
    {/each} -->
  </ul>
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
  {#snippet buttons()}
    <button class="btn" onclick={submit}>Save</button>
  {/snippet}
</Modal>
