<script lang="ts">
  import type { Snippet } from "svelte";
  import TablerX from "~icons/tabler/x";

  let {
    title,
    onshow,
    onclose,
    children,
    buttons,
  }: {
    title?: string;
    onshow?: () => void;
    onclose?: () => void;
    children: Snippet;
    buttons?: Snippet;
  } = $props();

  let modal: HTMLDialogElement | undefined;

  function attachModal(element: HTMLDialogElement) {
    modal = element;

    return () => {
      modal = undefined;
    };
  }

  export const show = () => {
    onshow?.();
    modal?.showModal();
  };

  export const close = () => {
    modal?.close();
  };
</script>

<dialog class="modal open:bg-base-100/50" {@attach attachModal} {onclose}>
  <div class="modal-box border p-4">
    <form method="dialog">
      <button class="btn absolute top-4 right-4 btn-square btn-ghost text-lg" aria-label="Close">
        <TablerX />
      </button>
    </form>
    <div class="flex flex-col gap-2">
      <h2 class="mr-12">{title}</h2>
      {@render children()}
      {#if buttons}
        <form method="dialog" class="mt-1 flex gap-2 *:flex-1">
          {@render buttons()}
        </form>
      {/if}
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>
