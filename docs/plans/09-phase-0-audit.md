# Spec 09 · Fase 0: auditoría del código actual

> Fecha: 23 dic 2026 · Rama: `redesign` (creada desde `main` en `5141d6e`)
> Alcance: solo diagnóstico. No se modificó código, no se instalaron paquetes y no se ejecutó SQL.

## Resultado de las verificaciones

| Verificación | Resultado |
|---|---|
| `npm run build` (producción) | Correcto, sin advertencias. Inicial 885 kB (226 kB transferidos). El módulo más pesado es `home` (241 kB, por Swiper). |
| `ng test --watch=false --browsers=ChromeHeadless` | **98 de 98 pasan** (15 archivos `.spec.ts`). |
| `npm test` tal como está en `package.json` | Abre Chrome y se queda en modo vigilancia (`karma.conf.js`: `browsers: ['Chrome']`, `singleRun: false`). Para un resultado único hay que pasar los flags de arriba. |

---

## a) Rutas, páginas, componentes y servicios actuales

**Rutas** (`src/app/app-routing.module.ts`, módulos con carga diferida y `PreloadAllModules`):

| Ruta | Página | Protección |
|---|---|---|
| `/` | redirige a `/home` | — |
| `/home` | `HomePage` | ninguna |
| `/catalog` (`?categoryId=`, `?search=`) | `CatalogPage` | `ageGuard` |
| `/product/:id` | `ProductDetailPage` | `ageGuard` |
| `/cart` | `CartPage` | ninguna |
| `/guides/first-vape` | `FirstVapeGuidePage` | `ageGuard` |
| `/guides/salt-vs-freebase` | `SaltVsFreebaseGuidePage` | `ageGuard` |
| `/guias/primer-vape`, `/guias/sales-vs-base-libre` | redirigen a las dos anteriores | — |

No hay ruta comodín (`**`): una dirección desconocida no muestra una página de "no encontrada".

**Componentes**
- `core/`: `HeaderComponent`, `LanguageToggleComponent`, `AgeVerificationModalComponent`, `StoreClosedBannerComponent`, pipe `CategoryNamePipe`.
- `catalog/components/`: `ProductCard`, `ProductGrid`, `CategoryList`, `SearchBar`, `SortSelector`, `FilterPanel` (modal), `ActiveFilterChips`, `EmptyState`.
- `ProductCard` y `SearchBar` se declaran en `CoreModule` aunque viven en `catalog/`.

**Servicios y datos**
- `SupabaseService`: crea el cliente con `environment.supabaseUrl` y `environment.supabaseAnonKey`.
- `ProductService`: `getProducts`, `getFeaturedProducts` (no se usa en ninguna parte) y `getProductById`.
- `CategoryService`, `CatalogStateService` (estado del catálogo, por página de catálogo), `CartService`, `LanguageService`, `StoreHoursService`, `AgeVerificationService` + `ageGuard`, `WindowRefService`.
- Modelos: `Product` + `product.mapper.ts`, `Category`, `CartItem`, `ProductFilters`, `SortOption`, `StockStatus`, `StoreSettings`.
- Constantes: `category-translations.ts` y `flavor-synonyms.ts` (diccionario ES↔EN de 99 líneas).
- Textos: `assets/i18n/es.json` y `en.json` (235 líneas cada uno), `@ngx-translate` v16.
- Estilos: `src/theme/variables.scss` y `src/global.scss`.

---

## b) Qué pasa con cada pieza

| Pieza | Decisión | Por qué |
|---|---|---|
| `SupabaseService` | Se reutiliza | Sirve tal cual. |
| `scripts/generate-env.js`, `.env`, `environment*.ts` | Se reutiliza | Sin cambios de claves. |
| `ProductService` | **Se reemplaza** | Pagina de 20 en 20, busca en el servidor con `ilike '%palabra%'` y no conoce modelos ni promociones. La spec pide leer todo por páginas de 1.000 y agrupar en el navegador (4.1). |
| `CategoryService` | Se reutiliza | Ya ordena por `orden`. |
| `CatalogStateService` | Se reemplaza | Su lógica (paginación del servidor, búsqueda con espera de 300 ms) deja de servir con el filtrado en el navegador. |
| `Product` + `product.mapper.ts` | Se modifica | Se agregan `disponible` y los datos derivados (modelo, variante). El modelo de tarjeta pasa a ser `ProductModel` con variantes. |
| `flavor-synonyms.ts` | Se modifica | Se une con el glosario de 4.9 en un solo archivo. |
| Equivalencia romano↔arábigo (`product.service.ts`) | Se reutiliza (se mueve) | Pasa al nuevo buscador. |
| `category-translations.ts` + `CategoryNamePipe` | Se modifica | Se integra al glosario. El id `6 "Sales"` ya no existe en la base. |
| `LanguageService` + `LanguageToggleComponent` | Se modifica | La lógica sirve (guarda `drakarys_lang`). El botón cambia a "EN / ES" con el diseño nuevo. |
| `HeaderComponent` | **Se reemplaza** | El diseño es otro y el panel de búsqueda debe salir fuera de `ion-toolbar` (4.6). |
| `SearchBar`, `SortSelector`, `FilterPanel`, `ActiveFilterChips`, `CategoryList`, `EmptyState` | Se reemplazan | Los filtros cambian por completo (duración, marca, sabor, precio, promoción, incluir agotados). |
| `ProductCard`, `ProductGrid` | Se reemplazan | Una tarjeta por modelo, tarjeta sin foto, "Desde Bs. X", precio tachado. Sin scroll infinito. |
| `HomePage` | Se reemplaza | Secciones nuevas. El pie se extrae a un componente común. |
| `ProductDetailPage` | Se reemplaza | Selector de variantes, kit y batería sugerida. |
| `CartService` | **Se modifica a fondo** | Nuevo formato guardado, precios desde el servicio único, mensaje de WhatsApp nuevo (ver c y e). |
| `CartPage` | Se reemplaza | Nombre, forma de entrega, vista previa del mensaje y avisos. |
| `AgeVerificationService` | Se reutiliza | La clave `drakarys_age_verified` se conserva para no volver a preguntar a quien ya respondió. |
| `ageGuard` | **Se modifica** | Hoy manda a `/` a quien abre un enlace de producto sin haber verificado y se pierde el enlace (ver i). |
| `AgeVerificationModalComponent` | Se modifica | Nuevo diseño (`EdadWeb` / `EdadMovil`). |
| `StoreHoursService` + `StoreClosedBanner` | Se modifica | Horario inventado (09:00) y usa la hora del dispositivo, no la de Bolivia (ver c). |
| Guías `first-vape` y `salt-vs-freebase` | Se modifican | El contenido se conserva y se rediseñan con la plantilla `ArticuloWeb`. |
| `stock-status.model.ts` | Se modifica | "Pocas unidades" (≤ 5) no aparece en el diseño. Solo queda disponible o agotado. |
| `WindowRefService` | Se reutiliza | — |
| `assets/images/*banner*`, `INICIO.png`, `KingCrest.jpg`, `vape-display-collection.jpg`, `shapes.svg` | Se revisan en la fase 6 | Se eliminan los que el inicio nuevo no use. |
| `theme/variables.scss`, `global.scss` | Se reemplazan | Colores y letras de `docs/design/09-web-redesign/README.md`. |
| Páginas nuevas | Se crean | Promociones, Guías (lista), La tienda, Encuentra el tuyo, Life Pod, Resultados de búsqueda, No encontrada, barra inferior en celular y pie común. |
| 15 archivos `.spec.ts` | Se reescriben con cada pieza | Las pruebas de piezas reemplazadas se van con ellas. |

---

## c) Cómo funciona hoy

**Productos** (`product.service.ts`)
- Columnas: `producto_id, nombre, descripcion, precio, stock, estado, imagen, images, flavor, nicotine_mg, product_type, featured, categoria_id`. No pide `disponible`, pero ordena por esa columna.
- Orden: primero `disponible desc`; después, según el orden elegido, `nombre`, `precio` o `producto_id desc`.
- Paginación: `range()` de 20 en 20 con scroll infinito (`CatalogStateService.PAGE_SIZE = 20`).
- No filtra por `disponible`: los productos agotados aparecen al final.
- El filtro `estado = true` lo aplica la política de la base y la web lo repite al recibir los datos, salvo en `getProductById`, que filtra en la consulta.
- `getFeaturedProducts()` (límite 8) existe, pero **no se llama**. El inicio muestra 20 productos por categoría, en orden alfabético.

**Categorías:** `categoria_id, nombre, orden`, ordenadas por `orden`. El nombre en inglés sale de `category-translations.ts`.

**Búsqueda**
- Se hace en el servidor. Cada palabra genera `nombre ilike '%palabra%'` y debe coincidir con alguna de sus alternativas: sinónimos ES↔EN, `10k` → `10000` y `2` ↔ `ii`. Todas las palabras deben coincidir.
- Busca **en medio de las palabras**: `mi` encuentra "Mint". La spec pide lo contrario.
- No ignora guiones ni tolera errores de tipeo.
- El texto se escapa para PostgREST, con un comentario en el código que lo explica.
- Las sugerencias del encabezado usan `getProducts` con límite 5, sin agrupar por modelo.

**Idiomas**
- `LanguageService` usa el idioma guardado en `localStorage['drakarys_lang']`. Si no hay, usa el del navegador (en* → inglés y el resto español).
- Los textos de la interfaz salen de `es.json` y `en.json`. Los nombres de productos no se traducen.

**Carrito y WhatsApp** (`cart.service.ts`)
- Se guarda en `localStorage['drakarys_cart']` (ver e).
- La cantidad se limita al `stock` guardado.
- El mensaje se arma con `translate.instant`, así que **sale en el idioma de la página**. Lleva el producto en negrita, la cantidad, el precio con dos decimales (`185.00`), **la dirección del producto en la web**, el total y un agradecimiento.
- El número sale de `environment.whatsappNumber` y se abre `https://wa.me/<número>?text=…`.

**Control de edad**
- `AppComponent` abre un modal sin opción de cierre si `localStorage['drakarys_age_verified'] !== 'true'`.
- "No" lleva a google.com.
- `ageGuard` protege catálogo, producto y guías, y redirige a `/` si no hay verificación.

**Horario** (`store-hours.service.ts`)
- Es un objeto fijo (`MOCK_STORE_SETTINGS`): lunes a sábado de **09:00** a 21:00. La tienda real abre a las **10:30**.
- Compara con `new Date().getHours()`, es decir, con la hora del dispositivo y no con la de Bolivia.
- El aviso de tienda cerrada solo aparece en el catálogo.

**Guías:** dos páginas estáticas con textos en i18n, más las redirecciones en español.

**Google Analytics**
- `generate-env.js` mete el script `gtag.js` con `gtag('config', ID)` en `index.generated.html` si existe `GA_MEASUREMENT_ID`.
- No hay eventos propios en el código.

**Mapa:** no hay mapa insertado. Solo existe un enlace a `https://maps.app.goo.gl/AQzpWVRusrSfbKQf7` en el pie del inicio.

---

## d) Direcciones de productos y artículos

| Contenido | Dirección actual | Hay que conservarla |
|---|---|---|
| Producto | `/product/{producto_id}` (número) | **Sí** (spec 4.2): abre el modelo con esa variante elegida. |
| Catálogo por categoría | `/catalog?categoryId={id}` | Sí, ya circula en enlaces. |
| Búsqueda | `/catalog?search={texto}` | Sí, o redirigir a la página de resultados nueva. |
| Guía primer vape | `/guides/first-vape` (y `/guias/primer-vape`) | Sí |
| Guía sales | `/guides/salt-vs-freebase` (y `/guias/sales-vs-base-libre`) | Sí |
| Carrito | `/cart` | Sí |

El mensaje de WhatsApp actual incluye `origin/product/{id}`, así que hay enlaces de pedidos anteriores en los chats de la tienda.

---

## e) Carrito guardado en el navegador

- **Sí**, se guarda en `localStorage['drakarys_cart']` como `CartItem[] = { product: Product, quantity }`.
- Guarda **el producto completo**, con precio, stock, imagen y nombre del momento en que se agregó. Si cambia el precio en la app, el carrito sigue mostrando el anterior.
- `loadFromStorage` solo hace `JSON.parse` dentro de `try/catch` y no valida nada.

Si el formato cambia sin migrar, el código nuevo leería un arreglo con otra forma. Podría fallar al calcular, mostrar líneas vacías o mezclar precios viejos, y no habría error visible porque el `try/catch` solo cubre el parseo.

**Propuesta para la fase 5:**
- Usar una clave nueva con versión, por ejemplo `drakarys_cart_v2`, que guarde solo `{ productId, quantity }`.
- Al iniciar, convertir el carrito antiguo (`product.id`, `quantity`) al formato nuevo y borrar la clave vieja.
- Volver a leer precio, stock y promociones de la base, sin confiar en lo guardado.
- Descartar los productos que ya no existan, con un aviso.

---

## f) Netlify

- `netlify.toml` solo tiene `[[redirects]] /* → /index.html 200`, la regla para que las rutas de la app funcionen.
- **No hay cabeceras ni CSP**: no existe `[[headers]]`, `_headers` ni `_redirects`.
  - Hoy nada bloquea un `<iframe>` de Google Maps ni las fuentes de Google (Barlow).
  - Si después se agrega una CSP, tiene que permitir `https://www.google.com` (en `frame-src`), `fonts.googleapis.com` y `fonts.gstatic.com`, `*.supabase.co`, `googletagmanager.com` y `google-analytics.com`.
- **Fuentes:** Barlow y Barlow Condensed no se cargan en ninguna parte. Hay que agregarlas en la fase 1, ya sea con un enlace en `index.html` o como archivos propios en `assets/`.
- **Dirección de prueba para la rama:** no hay nada en el repo que la configure, así que depende del panel de Netlify.
  - Hay que activar "Branch deploys" para `redesign`, que se publicaría en `redesign--<sitio>.netlify.app`.
  - Hay que comprobar que `SUPABASE_URL`, `SUPABASE_ANON_KEY` y `WHATSAPP_NUMBER` estén disponibles en el contexto "Branch deploys". Si no, la página de prueba saldría sin productos.
  - En la versión de prueba conviene **no** poner `GA_MEASUREMENT_ID`, para no mezclar visitas de prueba con las reales.
  - La regla de redirección ya cubre la rama.
- No se puede verificar desde aquí si Netlify tiene cabeceras configuradas en el panel.

---

## g) Por qué el catálogo dice "20 PRODUCTOS ENCONTRADOS"

`ProductGridComponent.resultCount` devuelve `this.products.length`, es decir, **cuántos productos hay cargados en pantalla**, no cuántos existen:

1. La primera consulta trae 20 (`PAGE_SIZE = 20`).
2. Al bajar, el scroll infinito trae otros 20 y el número sube: 40, 60…
3. Ese conteo además incluye productos **agotados**, porque no se filtra por `disponible`. Si se baja hasta el final, llega a **670** (activos), no a 461 (disponibles).

Con la agrupación de la spec, el número correcto será el de modelos, unos 194 disponibles en total, y se calcula sobre la lista completa ya cargada.

---

## h) `npm audit`: 78 vulnerabilidades

`npm audit --omit=dev` deja **8 que van en la página publicada**: 4 altas y 4 moderadas, todas de paquetes de Angular 20.3.25 (`core`, `common`, `compiler`, `router`, `forms`, `animations`, `platform-browser` y `platform-browser-dynamic`). Todas se corrigen con **20.3.36**, del mismo nivel de versión.

| Aviso | ¿Afecta a esta página? |
|---|---|
| SSR: DoS por parámetros de matriz y por rutas vacías (`router`, altas) | No: la página no usa renderizado en servidor. |
| `HttpTransferCache`: claves ambiguas y fuga de información (`common`) | No: solo existe con SSR. |
| Fuga del token XSRF por diferencia al leer la URL (`common`) | Muy baja: no hay cookies ni XSRF. `HttpClient` solo pide los `.json` de traducción. |
| XSS por atributos de eventos en i18n (`compiler` y `core`, altas) | Baja: el sitio no usa el i18n de Angular (`i18n-*`), usa ngx-translate. |
| Saltarse la limpieza de HTML con enlaces de directivas en el elemento anfitrión (`core` y `compiler`) | Baja: los datos de la base se muestran con interpolación normal. Hay que revisarlo si en el rediseño se insertan textos de la base como HTML. |

**Las otras 70 son solo de herramientas de desarrollo**: 3 bajas, 25 moderadas, 35 altas y 7 críticas.
- Críticas: `cross-spawn`, `piscina`, `proxy-addr`, `shell-quote`, `tar`, `vite` (`launch-editor`) y `websocket-driver`.
- Vienen de `@angular/cli`, `@angular-devkit/build-angular`, el servidor de desarrollo, karma y eslint.
- No llegan a `www/`. El riesgo es para la computadora mientras corre `ng serve` o `ng test`, no para los clientes.

No se corrigió ninguna. La recomendación es actualizar Angular a 20.3.36 en un paso aparte, con tu aprobación y con build y tests después.

---

## i) Contradicciones con la spec o cosas más difíciles de lo previsto

1. **El control de edad rompe los enlaces compartidos (contradice 4.2).**
   - `ageGuard` redirige a `/` a todo visitante nuevo que abre `/product/123`. Después de confirmar la edad no vuelve al producto.
   - Un sabor enviado por WhatsApp a un cliente nuevo termina en el inicio.
   - Solución en la fase 7, o antes: mostrar el modal encima de la página pedida, en lugar de redirigir.
2. **La app de ventas local está desactualizada (frena 4.5).** La copia local de la app de ventas llega hasta el 3 sep 2026. No contiene la Spec 23 (los commits `0852161`, `8376294`, `07e9479` y `f8d4c7b` no existen en esa copia), así que hoy no se puede copiar la lógica de kits.
3. **El buscador actual no sigue las reglas de la app (4.6).** Busca en medio de las palabras, no ignora guiones y corre en el servidor. Hay que reescribirlo para el navegador. Solo se reaprovechan el diccionario y la equivalencia de números romanos.
4. **Horario.** El código dice 09:00 y la tienda abre a las 10:30. Además usa la hora del dispositivo. Se necesita una constante única (dirección, teléfono, horario), calculada en UTC−4.
5. **El mensaje de WhatsApp sale en el idioma de la página (contradice 4.7).** Hoy un cliente en inglés manda el pedido en inglés. También cambia el formato: sin dirección web, sin decimales y con descuento, nombre y entrega.
6. **El diseño muestra datos que la base no tiene**, y la spec no dice de dónde salen:
   - "Qué incluye", "Con qué batería funciona" y "Cómo funciona".
   - La ficha "Nicotina / Líquido" (existe `nicotine_mg`, pero no se sabe si tiene datos).
   - "Repuestos para este vape" (no hay relación entre productos).
   - La tabla de Life Pod (precio cada 1.000 puffs, "para empezar").
   - El color de cada muestra en "Elige tu color".
   - Las preguntas frecuentes.
   - La guía "Cómo elegir tu esencia" y la novedad "Life Pod Eco III: qué cambia", que no existen.
   - Habría que guardarlos en archivos de configuración por modelo, además del archivo único de 4.4.
7. **Destacados:** `FEATURED_LIMIT = 8` corta. Con 10 destacados de 2 modelos hay que leerlos todos y agruparlos.
8. **`ngx-translate` v16 y `npm start`.** La spec dice "no con `ionic serve`", pero el servidor local de esta fase corre con `ionic serve` en el puerto 8100. Los dos generan el entorno: `ionic.config.json` llama a `generate-env.js` en `serve:before`. Conviene aclarar en la spec que se puede usar cualquiera de los dos.
9. **Idioma de los documentos.** `CLAUDE.md` pide documentación en inglés en `docs/`. La Spec 09 y esta auditoría están en español porque así se pidió. Conviene dejar anotada la excepción.
10. **"No se muestra la cantidad exacta en stock" (4.3).** Hoy el selector de cantidad se detiene en el stock, lo que lo revela indirectamente, y hay una etiqueta de "pocas unidades". Falta decidir si el carrito sigue limitando la cantidad al stock.
11. **Repositorio público.** El informe de la app no se sube: queda excluido solo en la copia local y el README de diseño ya no lo menciona.
12. **No hay página 404** (falta la ruta `**`). La fase 7 la agrega.
13. **Accesibilidad.** `index.html` tiene `maximum-scale=1.0, user-scalable=no` y no deja hacer zoom. Es un hallazgo previsible para la revisión de la fase 8.
14. **Datos personales y Google Analytics (4.7).** Si GA4 tiene activada la "medición mejorada" de clics salientes, puede guardar la dirección `wa.me/…?text=…` completa, con el nombre y la dirección del cliente. Hay que revisarlo en el panel de GA o abrir WhatsApp sin que GA registre ese enlace.

---

## j) Riesgos y orden sugerido para la fase 1

**Riesgos**
- Precios distintos a los de la app (4.5) mientras no se tenga el código actualizado de la app.
- `ion-toolbar` recorta los paneles. El buscador va fuera de la barra, con posición fija.
- Abrir el panel de búsqueda no debe mover `ion-content`, porque `IonicRouteStrategy` conserva las páginas en memoria.
- Que la dirección de prueba de Netlify no tenga las variables de entorno.
- Mezclar el carrito antiguo con el nuevo (e).
- La rama `redesign` vivirá varias semanas: conviene traer los cambios de `main` con frecuencia para no acumular conflictos.

**Orden sugerido para la fase 1**
1. `src/index.html`: fuentes Barlow y Barlow Condensed, y título.
2. `src/theme/variables.scss` y `src/global.scss`: colores, letras y medidas del README de diseño.
3. `src/app/core/constants/store-info.ts` (nuevo): dirección, teléfono, horario y enlace de Maps, en un solo lugar.
4. `src/app/core/ui/` (nuevo): botón, tarjeta, chip y precio como piezas reutilizables.
5. `src/app/core/header/`: encabezado nuevo, con el menú de categorías por `orden` en computadora.
6. `src/app/core/search-panel/` (nuevo): panel fuera de la barra, con la búsqueda actual por ahora. Se cierra con X, Escape, tocando fuera o con el botón atrás.
7. `src/app/core/language-toggle/`: botón EN / ES.
8. `src/app/core/bottom-nav/` (nuevo): barra inferior en celular.
9. `src/app/core/footer/` (nuevo): pie común, extraído de `home.page.html`.
10. `src/assets/i18n/es.json` y `en.json`: textos nuevos de la fase.
11. Poner encabezado, barra y pie en las 6 páginas actuales, y probar en 360, 390, 834 y 1440.
