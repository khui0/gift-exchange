<script lang="ts">
  import { getDemo } from "#lib/demo/context.ts";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import WishlistItem from "#lib/components/group/wishlist-item.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { FormState, type Wishlist } from "#lib/types.ts";

  const demo = getDemo();

  let {
    code,
  }: {
    code: string;
  } = $props();

  let modal = <Modal>$state();

  let nameValue = $state("");
  let wishlistValue = <Wishlist>$state([]);
  let requestId = 0;

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  export async function show(userId: string, name: string) {
    const currentRequest = ++requestId;
    nameValue = name;
    wishlistValue = [];
    formState = FormState.Pending;
    statusMessage = "";
    modal.show();

    if (demo) {
      wishlistValue = demo.wishlists[code]?.[userId] ?? [];
      formState = FormState.Idle;
      return;
    }

    const failureMessage = "Unable to load wishlist. Please try again.";

    try {
      const response = await fetch(`/api/group/${code}/wishlist?userId=${userId}`, {
        method: "GET",
      });
      const result = await response.json();

      if (currentRequest !== requestId) return;

      if (!response.ok) {
        formState = FormState.Error;
        statusMessage = result.message || failureMessage;
        return;
      }

      wishlistValue = result as Wishlist;
      formState = FormState.Idle;
    } catch {
      if (currentRequest !== requestId) return;

      formState = FormState.Error;
      statusMessage = failureMessage;
    }
  }
</script>

<Modal title="{nameValue}'s wishlist" bind:this={modal}>
  {#if formState === FormState.Pending}
    <span class="loading loading-sm self-center loading-spinner" aria-label="Loading wishlist"
    ></span>
  {:else if wishlistValue.length > 0}
    <ul class="mt-3 flex w-full flex-col gap-2">
      {#each wishlistValue as item (item.id)}
        <WishlistItem {item} />
      {/each}
    </ul>
  {:else}
    <div class="flex items-center justify-center container-dotted rounded-box p-4 text-center">
      <p class="text-base-content/50">Nothing here</p>
    </div>
  {/if}
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
</Modal>
