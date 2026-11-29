<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    title,
    description,
    disableClick,
    length,
    maxLength,
    children,
  }: {
    title?: string;
    description?: string;
    disableClick?: boolean;
    length?: number;
    maxLength?: number;
    children?: Snippet;
  } = $props();
</script>

{#snippet characterCount()}
  {#if maxLength}
    <p
      class={{
        "text-end text-xs font-semibold text-base-content/50 select-none": true,
        "text-error": (length || 0) > (maxLength || 0),
      }}
    >
      {length}/{maxLength}
    </p>
  {/if}
{/snippet}

<!-- svelte-ignore a11y_click_events_have_key_events -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<label
  class="relative mt-3 flex w-full flex-col gap-2"
  onclick={(e) => {
    if (disableClick) {
      e.preventDefault();
    }
  }}
>
  {#if title}
    <div class="grid grid-cols-[1fr_auto] items-center gap-2">
      <span class="font-semibold">{title}</span>
      {@render characterCount()}
    </div>
  {/if}
  {@render children?.()}
</label>
{#if description}
  <div class="mt-1 grid grid-cols-[1fr_auto] items-center gap-2">
    <p class="text-sm text-base-content/50">{description}</p>
    {#if !title}
      {@render characterCount()}
    {/if}
  </div>
{/if}
