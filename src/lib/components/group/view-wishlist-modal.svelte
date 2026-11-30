<script lang="ts">
  import FormStatus from "#lib/components/form/form-status.svelte";
  import WishlistItem from "#lib/components/group/wishlist-item.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { FormState, type Wishlist } from "#lib/types.ts";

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
    modal.show();

    const response = await fetch(`/api/group/${code}/wishlist?userId=${userId}`, {
      method: "GET",
    });

    if (response.ok) {
      const wishlist = (await response.json()) as Wishlist;
      if (currentRequest === requestId) {
        wishlistValue = wishlist;
      }
    } else {
      formState = FormState.Error;
      statusMessage = (await response.json()).message;
      return;
    }

    if (currentRequest === requestId) {
      formState = FormState.Idle;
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
  {/if}
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
</Modal>
