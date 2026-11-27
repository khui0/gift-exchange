<script lang="ts">
  import type { Snippet } from "svelte";
  import TablerX from "~icons/tabler/x";

  let {
    title,
    onshow,
    onclose,
    children,
  }: {
    title?: string;
    onshow?: () => void;
    onclose?: () => void;
    children: Snippet;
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
  <div class="modal-box p-4 border">
    <form method="dialog">
      <button class="btn absolute top-3 right-3 btn-square btn-ghost text-xl" aria-label="Close">
        <TablerX />
      </button>
    </form>
    <div class="mx-1 flex flex-col gap-2">
      <h2 class="mr-12">{title}</h2>
      {@render children()}
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>
