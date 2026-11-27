<script lang="ts">
  import type { Snippet } from "svelte";
  import AlertTriangleIcon from "~icons/tabler/alert-triangle";
  import CircleCheckIcon from "~icons/tabler/circle-check";
  import ExclamationCircleIcon from "~icons/tabler/exclamation-circle";
  import InfoCircleIcon from "~icons/tabler/info-circle";

  let {
    type = "info",
    children,
  }: {
    type?: "info" | "success" | "warning" | "error";
    children?: Snippet;
  } = $props();
</script>

<div
  class={{
    "grid w-fit grid-cols-[auto_1fr] rounded-field bg-base-200": true,
    "bg-success text-success-content": type === "success",
    "bg-warning text-warning-content": type === "warning",
    "bg-error text-error-content": type === "error",
  }}
>
  <span class="flex items-center px-3">
    {#if type === "info"}
      <InfoCircleIcon />
    {:else if type === "success"}
      <CircleCheckIcon />
    {:else if type === "warning"}
      <AlertTriangleIcon />
    {:else if type === "error"}
      <ExclamationCircleIcon />
    {/if}
  </span>
  <div class="py-2 pr-2 leading-tight">
    {@render children?.()}
  </div>
</div>
