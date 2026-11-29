<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    align,
    accent,
    ghost,
    body,
    children,
  }: {
    align?: "start" | "center" | "end";
    accent?: boolean;
    ghost?: boolean;
    body?: Snippet;
    children?: Snippet;
  } = $props();
</script>

<div
  class={{
    dropdown: true,
    "dropdown-start": align === "start",
    "dropdown-center": align === "center",
    "dropdown-end": align === "end",
  }}
>
  <div
    tabindex="0"
    role="button"
    class={{
      btn: true,
      "btn-accent": accent,
      "btn-ghost": ghost,
    }}
  >
    {@render children?.()}
  </div>
  <div
    tabindex="0"
    role="menu"
    class="dropdown-content card z-50 w-64 border bg-base-100 shadow-md card-sm"
  >
    <div class="card-body flex flex-col">
      {@render body?.()}
    </div>
  </div>
</div>
