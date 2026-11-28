<script lang="ts">
  import Juego from "./lib/Juego.svelte";
</script>

<main>
  <section class="center">
    <Juego />
  </section>
</main>

<style>
  main {
    max-width: 1100px;
    margin: 0 auto;
    padding: 16px;
  }

  .center {
    width: min(100%, 980px);
    margin: 0 auto;
  }
</style>
