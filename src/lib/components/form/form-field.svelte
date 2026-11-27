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
    title: string;
    description?: string;
    disableClick?: boolean;
    length?: number;
    maxLength?: number;
    children?: Snippet;
  } = $props();
</script>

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
  <span class="font-semibold">{title}</span>
  {@render children?.()}
  {#if maxLength}
    <p
      class={{
        "absolute right-0 flex h-6 items-center text-end text-xs font-semibold text-base-content/50 select-none": true,
        "text-error": (length || 0) > (maxLength || 0),
      }}
    >
      {length}/{maxLength}
    </p>
  {/if}
</label>
{#if description}
  <p class="mt-1 text-sm text-base-content/50">{description}</p>
{/if}
