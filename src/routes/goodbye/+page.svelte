<script lang="ts">
  import { resolve } from "$app/paths";
  import { APP_NAME } from "#lib/meta.js";
</script>

<h1 class="mb-2">Your account has been deleted</h1>
<a href={resolve("/")} class="btn">Back to {APP_NAME}</a>
