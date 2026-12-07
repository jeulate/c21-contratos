export interface PropiedadC21 {
  id: string;
  url: string;
  titulo: string;
  direccion?: string;
}

function decodeHtml(value: string) {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .trim();
}

function extraerMetaContent(html: string, nombre: string): string | undefined {
  const metaTags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const tag of metaTags) {
    const name = /\b(?:name|property)=["']([^"']+)["']/i.exec(tag)?.[1];
    if (name?.toLocaleLowerCase() !== nombre.toLocaleLowerCase()) continue;
    const content = /\bcontent=["']([^"']*)["']/i.exec(tag)?.[1];
    if (content) return decodeHtml(content);
  }
  return undefined;
}

export async function buscarPropiedadPorId(id: string): Promise<PropiedadC21 | null> {
  if (!/^\d{3,12}$/.test(id)) return null;
  const urlBusqueda = new URL(`/propiedad/${encodeURIComponent(id)}`, "https://c21.com.bo");

  try {
    const res = await fetch(urlBusqueda, {
      method: "GET",
      redirect: "follow",
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
      headers: {
        "User-Agent": "Mozilla/5.0 (compatible; C21Contratos/1.0)",
        "Accept-Language": "es-BO,es;q=0.9",
        Accept: "text/html,application/xhtml+xml",
      },
    });

    if (!res.ok || !["c21.com.bo", "www.c21.com.bo"].includes(new URL(res.url).hostname)) return null;
    const html = await res.text();
    if (html.length > 2_000_000) return null;

    const visibleText = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    const idPattern = new RegExp(`\\bID\\s*:\\s*${id}\\b`, "i");
    if (!idPattern.test(decodeHtml(visibleText))) return null;

    const title = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1];
    const titulo = decodeHtml((title ?? `Propiedad ID ${id}`).replace(/<[^>]*>/g, " ").replace(/\s+/g, " "));
    const direccion = extraerMetaContent(html, "direccion") ?? extraerMetaContent(html, "og:street-address");

    return {
      id,
      url: res.url,
      titulo,
      ...(direccion ? { direccion } : {}),
    };
  } catch {
    return null;
  }
}
