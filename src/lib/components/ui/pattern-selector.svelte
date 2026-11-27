<script lang="ts">
  import CircleCheckFilledIcon from "~icons/tabler/circle-check-filled";

  let {
    value = $bindable(0),
  }: {
    value?: number;
  } = $props();
</script>

<div class="flex flex-wrap gap-2">
  <button
    onclick={() => {
      value = 1;
    }}
    class="btn h-30 w-40 pattern-1 text-3xl text-white"
    style="--s: 111px"
    aria-label="Pattern 1"
  >
    {#if value === 1}
      <CircleCheckFilledIcon />
    {/if}
  </button>
  <button
    onclick={() => {
      value = 2;
    }}
    class="btn h-30 w-40 pattern-2 text-3xl text-white"
    style="--s: 70px"
    aria-label="Pattern 2"
    >{#if value === 2}
      <CircleCheckFilledIcon />
    {/if}</button
  >
  <button
    onclick={() => {
      value = 3;
    }}
    class="btn h-30 w-40 pattern-3 text-3xl text-white"
    style="--s: 50px"
    aria-label="Pattern 3"
    >{#if value === 3}
      <CircleCheckFilledIcon />
    {/if}</button
  >
  <button
    onclick={() => {
      value = 4;
    }}
    class="btn h-30 w-40 pattern-4 text-3xl text-white"
    style="--s: 25px"
    aria-label="Pattern 4"
    >{#if value === 4}
      <CircleCheckFilledIcon />
    {/if}</button
  >
  <button
    onclick={() => {
      value = 5;
    }}
    class="btn h-30 w-40 text-3xl text-white pattern-5"
    style="--s: 30px"
    aria-label="Pattern 5"
    >{#if value === 5}
      <CircleCheckFilledIcon />
    {/if}</button
  >
  <button
    onclick={() => {
      value = 6;
    }}
    class="btn h-30 w-40 pattern-6 text-3xl text-white"
    style="--s: 37.5px"
    aria-label="Pattern 6"
    >{#if value === 6}
      <CircleCheckFilledIcon />
    {/if}</button
  >
</div>
