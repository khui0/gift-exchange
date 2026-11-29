<script lang="ts">
  let {
    value,
    maxLength = 16,
  }: {
    value: string;
    maxLength?: number;
  } = $props();
</script>

<span>{value.slice(0, maxLength - 1)}{value.length > maxLength ? "…" : ""}</span>
