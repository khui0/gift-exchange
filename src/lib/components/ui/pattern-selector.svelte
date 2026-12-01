<script lang="ts">
  import CircleCheckFilledIcon from "~icons/tabler/circle-check-filled";

  let {
    value = $bindable(0),
  }: {
    value?: number;
  } = $props();
</script>

<div class="flex flex-wrap gap-2">
  {#each { length: 6 }, i}
    <button
      onclick={() => {
        value = i + 1;
      }}
      class="btn h-30 w-40 text-3xl text-white pattern-{i + 1}"
      style="--r: 0.5;"
      aria-label="Pattern {i + 1}"
    >
      {#if value === i + 1}
        <span class="drop-shadow-md"><CircleCheckFilledIcon /></span>
      {/if}
    </button>
  {/each}
</div>
