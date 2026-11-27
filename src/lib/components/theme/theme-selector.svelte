<script lang="ts">
  import { setTheme, theme } from "#lib/theme.ts";
</script>

<button
  aria-label="Set theme to light"
  class={{ "btn cursor-pointer focus-ring": true, "btn-ghost": $theme !== "light" }}
  onclick={() => {
    if ($theme === "light") {
      setTheme("auto");
    } else {
      setTheme("light");
    }
  }}
>
  Light
</button>
<button
  aria-label="Set theme to dark"
  class={{ "btn cursor-pointer focus-ring": true, "btn-ghost": $theme !== "dark" }}
  onclick={() => {
    if ($theme === "dark") {
      setTheme("auto");
    } else {
      setTheme("dark");
    }
  }}
>
  Dark
</button>
