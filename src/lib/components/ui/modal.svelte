<script lang="ts">
  import type { Snippet } from "svelte";
  import TablerX from "~icons/tabler/x";

  let {
    title,
    onshow,
    onclose,
    children,
    buttons,
    preserveScroll = false,
  }: {
    title?: string;
    onshow?: () => void;
    onclose?: () => void;
    children: Snippet;
    buttons?: Snippet;
    preserveScroll?: boolean;
  } = $props();

  let modal: HTMLDialogElement | undefined;
  let scrollContainer: HTMLDivElement | undefined;
  let scrollTop = 0;

  function attachScrollContainer(element: HTMLDivElement) {
    scrollContainer = element;
    return () => {
      scrollContainer = undefined;
    };
  }

  function attachModal(element: HTMLDialogElement) {
    modal = element;

    return () => {
      modal = undefined;
    };
  }

  export const show = () => {
    onshow?.();
    modal?.showModal();
    if (preserveScroll && scrollContainer) scrollContainer.scrollTop = scrollTop;
  };

  export const close = () => {
    modal?.close();
  };

  export const isOpen = () => modal?.open ?? false;

  export function resetScroll() {
    scrollTop = 0;
    if (scrollContainer) scrollContainer.scrollTop = 0;
  }
</script>

<dialog class="modal open:bg-base-100/50" {@attach attachModal} {onclose}>
  <div
    class="modal-box max-h-[calc(100%-2rem)] w-[calc(100%-2rem)] border p-0"
    {@attach attachScrollContainer}
    onscroll={() => {
      if (preserveScroll && modal?.open && scrollContainer) scrollTop = scrollContainer.scrollTop;
    }}
  >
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
        <form method="dialog" class="mt-3 flex gap-2 *:flex-1">
          {@render buttons()}
        </form>
      {/if}
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>
