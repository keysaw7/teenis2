/**
 * Garde le jeu sur le téléphone (`sw.js`, écrit au build) : il s'ouvre ensuite presque instantanément, et sans
 * réseau contre le bot. Appelé une fois le jeu chargé, pour ne pas lui prendre de débit.
 */
export function keepOffline(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  // Sans effet s'il est déjà en place : le navigateur vérifie juste s'il y a une nouvelle version.
  navigator.serviceWorker.register("/sw.js").catch(() => {});
}
