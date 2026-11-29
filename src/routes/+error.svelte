<script lang="ts">
  import { page } from "$app/state";
</script>

<div class="flex w-full flex-1 flex-col items-center justify-center gap-2 text-center">
  <h1>{page.status}</h1>
  <p>{page.error?.message}</p>
</div>
