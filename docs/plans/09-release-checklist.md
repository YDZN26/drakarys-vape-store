# Spec 09: lista para publicar el rediseño

Pasos para publicar la rama `redesign` en Netlify: primero en la versión de prueba, después en el sitio real. Si algo falla, abajo está cómo volver atrás. Nada de esto cambia la base de datos: el sitio solo lee de Supabase.

## 0. Antes de empezar

- [ ] `main` no tiene commits que falten en `redesign`: `git fetch` y luego `git log redesign..origin/main` sale vacío. Si hay alguno, se fusiona `main` en `redesign` y se repite la revisión.
- [ ] En local, con la rama al día: `npm run build`, `npm test -- --watch=false` y `npm run lint` (1 error conocido en `language.service.ts`, anterior al rediseño).
- [ ] `git status` limpio. `docs/design/09-web-redesign/pos-app-report-2026-12.md` **no** está en ningún commit (el repo es público).

## 1. Variables de Netlify

En Site configuration → Environment variables, para todos los contextos (Production, Deploy previews, Branch deploys):

| Variable | Para qué |
|---|---|
| `SUPABASE_URL` | Dirección del proyecto de Supabase |
| `SUPABASE_ANON_KEY` | Clave pública (rol anon) de Supabase |
| `WHATSAPP_NUMBER` | Número de la tienda que recibe los pedidos |
| `GA_MEASUREMENT_ID` | Google Analytics; vacía = sin Analytics |

Las lee `scripts/generate-env.js` durante el build. Sin las dos de Supabase el sitio se publica vacío. Sin `WHATSAPP_NUMBER`, el botón de pedido no tiene a dónde ir.

Netlify las define por su cuenta, no hay que crearlas:

- `CONTEXT`: en las versiones de prueba agrega la cabecera `X-Robots-Tag: noindex`; en producción no.
- La versión de Node sale de `.nvmrc` (24) y de `NODE_VERSION` en `netlify.toml`.

Configuración de build en el panel: comando `npm run build`, carpeta `www`.

## 2. Versión de prueba (branch deploy)

1. En Site configuration → Build & deploy → Branches, activar "Branch deploys" para `redesign`.
2. Subir la rama: `git push origin redesign`. Netlify la publica en `redesign--<sitio>.netlify.app`.
3. En el log del build, comprobar:
   - Node 24;
   - la línea `[generate-env] Wrote src/_headers (noindex for the "branch-deploy" test version)`;
   - ningún aviso de variables faltantes.
4. Revisar en la versión de prueba:
   - [ ] `curl -I https://redesign--<sitio>.netlify.app/` tiene `X-Robots-Tag: noindex, nofollow`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy` y `Permissions-Policy`.
   - [ ] Celular y computadora: inicio, Desechables, un cartucho con batería, /promotions, /finder, /store (el mapa carga), /guides.
   - [ ] Carrito con un kit, nombre y entrega. "Enviar por WhatsApp" abre WhatsApp con el mensaje en español y el número de la tienda. Se puede enviar un pedido de prueba al número propio.
   - [ ] "Usar mi ubicación actual" pide el permiso y agrega la ubicación.
   - [ ] Google Analytics: en Tiempo real aparece la visita (si `GA_MEASUREMENT_ID` está definida).
   - [ ] Desechables muestra el aviso de la entrada de carga y "Ver Recargables"; Recargables, "Ver Desechables"; un producto desechable, "¿Se puede recargar?" (9.84).
   - [ ] Actualización sola (9.85): con la página abierta, cambiar en la app un precio o el stock de un producto que se ve; en unos segundos cambia sin recargar, sin saltos, y el carrito muestra el aviso si lo afecta.
   - [ ] Fotos (9.86): en Edge y Chrome, inicio, Desechables y Kit Life Pod Eco III sin fotos en blanco; la marca de agua se ve en las fotos grandes y no en las miniaturas ni en la portada del inicio (9.87).
   - [ ] Enlaces viejos: `/product/37`, `/catalog?categoryId=2`, `/catalog?search=uva`, `/guias/primer-vape`, `/guias/sales-vs-base-libre`, `/guides/first-vape`.
   - [ ] Direcciones de producto con nombre (4.2): desde el catálogo, un producto abre `/product/<nombre>-<número>`; al cambiar de sabor la dirección cambia y "atrás" vuelve al catálogo en el mismo lugar. Recargar esa dirección abre el mismo sabor. `/product/38` y `/product/otro-nombre-38` se corrigen solas al nombre actual; `/product/cartucho-abc` muestra no encontrado.
   - [ ] Al compartir la dirección de un producto por WhatsApp, el enlace se ve completo y abre ese sabor.
   - [ ] Direcciones de categoría (4.2): el menú y la tira del celular llevan a `/catalog/desechables`, `/catalog/cartuchos-y-baterias`, `/catalog/bases-libres`, `/catalog/sales`, `/catalog/repuestos`, `/catalog/recargables` y `/catalog/tabaqueria`, en español aunque la página esté en inglés. La categoría activa queda marcada. `/catalog/esencias` y `/catalog/base-libre` llevan a `/catalog/bases-libres`.
   - [ ] Cambiar de categoría limpia los filtros y vuelve arriba; atrás y adelante recorren las categorías. Desde un producto, "atrás" vuelve a la categoría con sus filtros y en la misma posición.
   - [ ] `/catalog?categoryId=2&brand=waka` se corrige sola a `/catalog/desechables?brand=waka`; `/catalog/no-existe` muestra no encontrado.
   - [ ] Un carrito del sitio viejo (clave `drakarys_cart`) se mantiene al entrar.
   - [ ] `/robots.txt` y `/sitemap.xml` responden con texto, no con la página.
   - [ ] Vista previa al compartir: pegar el enlace en un chat de WhatsApp propio o en el [depurador de Facebook](https://developers.facebook.com/tools/debug/) muestra título, descripción e imagen. La imagen apunta al dominio real, así que se ve igual antes de publicar.

## 3. Publicar

1. Fusionar `redesign` en `main` (pull request en GitHub, o `git merge` y luego `git push origin main`).
2. Netlify publica `main` en producción. En el log: Node 24 y **sin** la línea de `src/_headers`.
3. Anotar el deploy que estaba publicado antes (Deploys → el anterior), por si hay que volver.

## 4. Después de publicar

- [ ] `curl -I https://drakarysvapestore.com/` tiene las cabeceras de seguridad y **no** tiene `X-Robots-Tag`.
- [ ] `https://drakarysvapestore.com/robots.txt` permite todo y nombra el sitemap.
- [ ] En Google Search Console: enviar `https://drakarysvapestore.com/sitemap.xml` (incluye las siete categorías) y pedir que se rastree el inicio.
- [ ] En una categoría, `<head>` tiene `<link rel="canonical" href="https://drakarysvapestore.com/catalog/desechables">`, sin filtros aunque la dirección los tenga.
- [ ] En un producto, el código fuente de la página ya cargada (Inspeccionar → `<head>`) tiene `<link rel="canonical" href="https://drakarysvapestore.com/product/<nombre>-<número>">`. Search Console irá mostrando las direcciones nuevas como canónicas; las de antes (`/product/38`) aparecen como "Página alternativa con etiqueta canónica adecuada", que es lo esperado.
- [ ] Repetir la revisión rápida del punto 2.4 en el dominio real, en celular.
- [ ] Una pestaña que quedó abierta con la versión anterior: al tocar un enlace carga la nueva (se recarga una vez sola si faltan archivos viejos). El sitio no usa service worker, así que nadie queda atrapado en la versión vieja.
- [ ] En los días siguientes: Analytics sigue recibiendo visitas y llegan pedidos por WhatsApp.

## 5. Volver atrás

- **Rápido (un minuto):** en Netlify → Deploys, abrir el deploy anterior y elegir "Publish deploy". El sitio vuelve a la versión anterior sin tocar git. Hasta el siguiente push a `main`, Netlify no publica nada nuevo; "Lock to stop auto publishing" lo deja fijo.
- **En git:** `git revert -m 1 <commit de la fusión>` en `main` y luego `git push`. Así no se reescribe la historia.
- Direcciones de categoría: la versión anterior solo entiende `/catalog?categoryId=2`; no reconoce `/catalog/desechables`. Mismo consejo que para los productos.
- Direcciones de producto: la versión anterior solo entiende `/product/38`. Un enlace con nombre compartido durante la versión nueva (`/product/…-38`) abriría "producto no encontrado" en la anterior. Por eso, si se vuelve atrás por mucho tiempo, conviene volver a publicar pronto la nueva o agregar a la anterior la lectura del número final.
- Carritos: la versión nueva convierte el carrito viejo (`drakarys_cart`) a `drakarys_cart_v2` y después borra la clave vieja. Si se vuelve a la versión anterior, quien ya entró a la nueva ve su carrito vacío (los productos no se pierden de la tienda, solo la selección guardada en ese navegador). Quien no entró a la nueva conserva su carrito.

## 6. Lo que queda para después

- Política de seguridad de contenido (CSP): primero en modo solo informe, cuando se sepa qué dominios usa Analytics.
- Las versiones de prueba de cada pull request (deploy previews) también llevan `noindex`. Si se quiere, se pueden proteger con contraseña desde el panel de Netlify (plan pago).
