/** Ouvre le partage du téléphone, sinon copie le lien. Renvoie vrai si le lien a été copié. */
export async function shareInvite(code: string, url: string): Promise<boolean> {
  if (navigator.share) {
    try {
      await navigator.share({ title: "Teenis", text: `Je te défie au tennis-ballon ! Code : ${code}`, url });
      return false;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return false;
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    window.prompt("Copie ce lien et envoie-le à ton ami :", url);
    return false;
  }
}
