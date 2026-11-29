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
  <div class="modal-box max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] border p-0">
    <div class="relative flex flex-col gap-2 p-4">
      <div
        class="sticky top-0 z-10 -m-4 grid grid-cols-[1fr_auto] bg-linear-180 from-base-100 from-50% to-transparent p-4"
      >
        <h2 class="mr-12">{title}</h2>
        <form method="dialog">
          <button class="btn btn-square btn-ghost text-lg" aria-label="Close">
            <TablerX />
          </button>
        </form>
      </div>
      {@render children()}
      {#if buttons}
        <form method="dialog" class=" mt-1 flex gap-2 *:flex-1">
          {@render buttons()}
        </form>
      {/if}
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>
