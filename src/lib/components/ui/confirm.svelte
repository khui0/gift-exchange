<script lang="ts">
  import { getDemo } from "#lib/demo/context.ts";
  import Modal from "./modal.svelte";

  const demo = getDemo();

  let modal: Modal;

  let {
    title,
    body,
    action,
    destructive,
    onaccept,
    onreject,
  }: {
    title: string;
    body: string;
    action: string;
    destructive?: boolean;
    onaccept?: () => void;
    onreject?: () => void;
  } = $props();

  export function prompt() {
    modal.show();
  }
</script>

<Modal {title} bind:this={modal} onclose={onreject} demoRestricted={!!demo}>
  <p class="text-sm text-base-content/80">{body}</p>
  {#snippet buttons()}
    <button class="btn">Cancel</button>
    <button
      class={{
        btn: true,
        "btn-error": destructive,
      }}
      disabled={!!demo}
      onclick={() => {
        if (!demo) onaccept?.();
      }}
    >
      {action}
    </button>
  {/snippet}
</Modal>
