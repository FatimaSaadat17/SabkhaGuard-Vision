// Loads the 3D "Follow the water" scene when WebGL works. Without WebGL the same steps, numbers and
// weather text still run from journey-text.js, so the section never goes blank.
const canDraw = (() => {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
})();
if (canDraw && !new URLSearchParams(location.search).has("nowebgl")) {
  import("./journey3d.js?v=20261211-farm-actions");
} else {
  document.getElementById("journey-fallback")?.removeAttribute("hidden");
  import("./journey-text.js?v=20261211-farm-actions");
}
