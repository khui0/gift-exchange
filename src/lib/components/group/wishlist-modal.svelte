<script lang="ts">
  import { getDemo } from "#lib/demo/context.ts";
  import FormStatus from "#lib/components/form/form-status.svelte";
  import Modal from "#lib/components/ui/modal.svelte";
  import { FormState, type JoinedGroup } from "#lib/types.ts";
  import { refreshAll } from "$app/navigation";
  import Confirm from "../ui/confirm.svelte";
  import CreateWishlistItemModal from "./create-wishlist-item-modal.svelte";
  import EditWishlistItemModal from "./edit-wishlist-item-modal.svelte";
  import WishlistItem from "./wishlist-item.svelte";

  const demo = getDemo();

  let {
    joined,
  }: {
    joined: JoinedGroup;
  } = $props();

  let formState = $state(FormState.Idle);
  let statusMessage = $state("");

  let modal = <Modal>$state();

  let createWishlistItemModal = <CreateWishlistItemModal>$state();
  let editWishlistItemModal = <EditWishlistItemModal>$state();
  let deleteWishlistItemConfirm = <Confirm>$state();

  export function show() {
    formState = FormState.Idle;
    modal.show();
  }

  let deleteItemId: number | null = null;

  async function deleteItem() {
    if (demo) return;
    const response = await fetch(`/api/group/${joined.group.code}/wishlist`, {
      method: "DELETE",
      body: JSON.stringify({
        id: deleteItemId,
      }),
    });

    if (response.ok) {
      refreshAll();
    }
  }
</script>

<Modal title="Your wishlist" bind:this={modal}>
  <p class="text-sm text-base-content/50">
    Items on your wishlist are visible to everyone in the group
  </p>
  <button class="btn mt-1 self-start btn-accent" onclick={createWishlistItemModal.show}>
    Add Item
  </button>
  {#if joined.self.wishlist.length > 0}
    <ul class="mt-5 flex w-full flex-col gap-2">
      {#each joined.self.wishlist as item (item.id)}
        <WishlistItem {item}>
          <button
            onclick={() => {
              editWishlistItemModal.show(item.id, item.name, item.url, item.notes);
            }}
          >
            Edit
          </button>
          <button
            onclick={() => {
              deleteItemId = item.id;
              deleteWishlistItemConfirm.prompt();
            }}>Delete</button
          >
        </WishlistItem>
      {/each}
    </ul>
  {/if}
  <FormStatus state={formState}>
    {statusMessage}
  </FormStatus>
</Modal>

<CreateWishlistItemModal bind:this={createWishlistItemModal} code={joined.group.code} />
<EditWishlistItemModal bind:this={editWishlistItemModal} code={joined.group.code} />
<Confirm
  bind:this={deleteWishlistItemConfirm}
  title="Delete this item?"
  body="This cannot be undone"
  action="Delete"
  destructive
  onaccept={() => {
    if (deleteItemId === null) return;
    deleteItem();
    deleteItemId = null;
  }}
/>
