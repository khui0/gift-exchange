<script lang="ts">
  let {
    value,
    maxLength = 16,
  }: {
    value: string;
    maxLength?: number;
  } = $props();
</script>

<span
  >{value.length > maxLength ? value.slice(0, maxLength - 1) : value}{value.length > maxLength
    ? "…"
    : ""}</span
>
