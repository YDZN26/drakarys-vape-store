# Spec 09: Rediseño de la página web

> Estado: **APROBADA por Daniel el 23 dic 2026**
> Fecha: 23 dic 2026
> Repo: `drakarys-vape-store` · Sitio: drakarysvapestore.com
> Diseño: lienzo "Rediseño Drakarys Vape Store" (https://claude.ai/artifact/RWAMKGPNUi21qXcy8ktR8v)
> Datos: "Informe: cambios en la app Drakarys" (23 dic 2026)
> Reemplaza al borrador `08-kit-pricing.md`: los kits ya se resolvieron en la app con el sistema de promociones.

## 1. Objetivo

Los clientes entran a la página, no la entienden y se van. Al terminar esta spec, un cliente nuevo debe poder:

1. Entender en el inicio qué vende la tienda y por dónde empezar.
2. Ver **un modelo por tarjeta** y elegir el sabor o color adentro.
3. Saber si le falta algo (batería, esencia) antes de pedir.
4. Ver el precio correcto, con kit o promoción, igual que en la tienda.
5. Enviar el pedido por WhatsApp sin que haya que preguntarle qué quiso decir.

## 2. Reglas que no se rompen

- Código, archivos y commits en inglés. Textos visibles en español, con versión en inglés (ver 4.9). Moneda: `Bs. 185` en los dos idiomas.
- **Esta spec no cambia la base de datos.** La web solo lee. Si alguna fase necesitara SQL, se detiene, se explica y Daniel lo ejecuta.
- La web nunca escribe en productos ni promociones: todo se administra desde la app.
- La base se comparte con la app de ventas. Las pruebas no crean ni modifican datos reales.
- `ngx-translate` se queda en v16. La página se levanta con `npm start` o con `ionic serve`: los dos generan el entorno desde `.env`.
- Commit con visto bueno de Daniel. Push solo cuando él lo autoriza.
- Ninguna clave secreta en el código ni en un chat.

## 3. Punto de partida

Datos leídos de la base el 23 dic 2026:

| Dato | Cantidad |
|---|---|
| Productos activos | 670 |
| Productos disponibles | 461 |
| **Modelos** (agrupando variantes) | 230 |
| Modelos disponibles | 194 |
| Modelos disponibles con al menos una foto | **22** |
| Productos destacados | 10, de 2 modelos |
| Promociones vigentes | 2 kits, sin fecha de fin |

El catálogo pasa de 461 tarjetas a 194, que es buena parte de la mejora. También muestra el mayor pendiente: **172 modelos disponibles no tienen ninguna foto**. El diseño lo contempla con una tarjeta de color y el nombre grande, pero las fotos venden más.

**Diferencias con el informe:** ya hay 10 destacados (el informe decía 0) y el nombre del kit de Bs. 435 ya está corregido.

## 4. Decisiones técnicas

### 4.1 Agrupar por modelo
- Si `nombre` termina en `)`, la variante es el contenido del último paréntesis y el modelo es lo anterior. Si no, el producto es un modelo sin variantes.
- Se piden solo las columnas necesarias, una vez, y se agrupa en el navegador. Con 670 productos es viable.
- **Límite:** Supabase devuelve por defecto hasta 1.000 filas por consulta. La lectura se hace por páginas desde el inicio, para que el catálogo no se corte en silencio al crecer.
- Ningún modelo mezcla categorías. Cuatro modelos de sales tienen variantes con distinto precio (Hypnos 20mg y 35mg, Migo 35mg y 50mg): la tarjeta dice **"Desde Bs. X"** y el precio exacto aparece al elegir.

### 4.2 Direcciones

**Productos**
- Cada producto (cada variante) tiene una sola dirección, con su nombre y su `producto_id` al final: `/product/cartucho-life-pod-eco-ii-10000-puffs-grape-ice-38`. Abre el modelo con esa variante elegida, así se puede enviar por WhatsApp un sabor específico.
- **El nombre** es el de la app, siempre en español, también en la página en inglés. Va en minúsculas, sin tildes ni ñ, con guiones en lugar de espacios y símbolos (`/`, `+`, `&`, paréntesis, puntos, comillas), sin guiones dobles ni al inicio o al final. Si pasa de 80 caracteres se corta en una palabra completa; el número nunca se corta. Un producto sin letras ni números en el nombre queda solo con el número.
- **Manda el número del final.** El nombre es solo para leer: `/product/38` (la dirección de antes) y cualquier dirección con el nombre viejo o equivocado abren el producto y se corrigen solas en la barra, sin recargar ni agregar historial, conservando los parámetros (`?battery=…`). En nombres con números o medidas ("20000 Puffs", "1 1/4", "0.8 ohm") solo cuenta el último número.
- Un texto sin número válido al final, o un producto que no existe (o está oculto), muestra la página no encontrada (9.76).
- Al cambiar de sabor o color, la dirección pasa a la de esa variante sin agregar historial (9.51).
- Cada producto declara su dirección canónica con el dominio real (`<link rel="canonical" href="https://drakarysvapestore.com/product/…">`), para que Google no vea duplicados entre `/product/38`, nombres viejos y la dirección actual.
- **Una sola función** crea las direcciones (`productPath`) y otra las lee (`productIdFromAddress`), en `core/catalog-data/product-address.ts`. Las pantallas usan el pipe `productLink` (o `CatalogStore.productPath` en código); ninguna arma `/product/…` por su cuenta.
- Si en la app cambia el nombre de un producto, su dirección cambia; las viejas siguen funcionando por el número.
- Un producto en un parámetro usa la misma forma: `?battery=bateria-life-pod-eco-ii-36` (también se lee `?battery=36`).

**Categorías**

| Categoría (`categoria_id`) | Dirección |
|---|---|
| Desechables (2) | `/catalog/desechables` |
| Cartuchos y baterías (23) | `/catalog/cartuchos-y-baterias` |
| Bases libres (5) | `/catalog/bases-libres` (antes `/catalog/esencias` y `/catalog/base-libre`, que se corrigen solas) |
| Sales (24) | `/catalog/sales` |
| Repuestos (4) | `/catalog/repuestos` |
| Recargables (1) | `/catalog/recargables` |
| Tabaquería (3) | `/catalog/tabaqueria` |
| Una nueva creada en la app | `/catalog/<nombre>-<id>`, por ejemplo `/catalog/accesorios-99` |
| Todo el catálogo | `/catalog` |
| Búsqueda | `/catalog?search=…` |

- Siempre en español, también en la página en inglés. Los siete nombres están fijos por id en `core/catalog-data/category-address.ts`: cambiar el nombre de una categoría en la app no cambia su dirección.
- Una categoría nueva funciona sola, sin tocar código, con el mismo formato que los productos (nombre de la app y su número al final). Allí manda el número.
- **Una sola función** crea las direcciones (`categoryPath`, en las pantallas el pipe `categoryLink`) y otra las lee (`categoryIdFromAddress`).
- Los filtros y el orden siguen como parámetros: `/catalog/desechables?brand=waka&sort=price-asc`. Cambiar de categoría limpia los filtros y vuelve arriba; volver desde un producto conserva categoría, filtros y posición. La categoría activa se marca en el menú y en la tira del celular, que se desplaza sola para mostrarla completa (9.82).
- Hay **una sola página de catálogo** para todas las categorías: la categoría es una ruta hija sin componente (`catalog/catalog.routes.ts`). Así Ionic no apila una página por categoría ni deja la anterior en pantalla, y atrás y adelante recorren las categorías visitadas.
- **Direcciones antiguas:** `/catalog?categoryId=2`, con o sin filtros, abre su categoría y se corrige sola a `/catalog/desechables?…`, sin recargar, sin agregar historial y sin perder los filtros ni otros parámetros. También se corrigen `/catalog/desechables-2` y nombres escritos a mano (`/catalog/Tabaquería`).
- Una categoría que no existe (`/catalog/no-existe`, `/catalog/algo-999`, `/catalog?categoryId=999`) muestra la página no encontrada, sin indexar (antes mostraba todo el catálogo). Si la lista de categorías no se pudo leer, las siete fijas siguen funcionando y no se rechaza ninguna otra.
- Cada categoría tiene título, descripción y dirección canónica propios, con el dominio real y sin filtros (`https://drakarysvapestore.com/catalog/desechables`). `/catalog` tiene la suya; la búsqueda no.
- Las siete están en `sitemap.xml` (`/catalog/esencias` ya no).
- **Nombres antiguos:** `/catalog/esencias` y `/catalog/base-libre` abren Bases libres y se corrigen solas a `/catalog/bases-libres`, igual que `/catalog?categoryId=5`, conservando los filtros (9.83, 9.84).

**Otras direcciones**
- El finder guarda el presupuesto por nombre: `/finder?use=cartridge&budget=de-150-a-300` (`hasta-150`, `de-150-a-300`, `mas-de-300`); `budget=0/1/2` se sigue leyendo.
- Ningún enlace visible lleva un número interno, salvo el número final de productos y categorías nuevas. Los números que quedan son valores reales: puffs (`puffs=6000-12000`) y precio (`max=300`).

### 4.3 Disponibilidad
- El catálogo oculta los modelos sin ninguna variante disponible, salvo que se marque "Incluir agotados".
- Dentro del producto, las variantes agotadas se ven marcadas y no se pueden agregar.
- No se muestra la cantidad exacta en stock.

### 4.4 Marca, duración y tipo de sabor
La base no tiene estos campos. Se obtienen del nombre, en un solo archivo de configuración:
- **Duración:** el número antes de `Puffs`.
- **Marca:** lista de marcas conocidas. Si no coincide ninguna, el modelo aparece sin marca y no se inventa.
- **Tipo de sabor** (frutal, helado, mentolado, chicle, bebida): palabras de la variante.

Life Pod SK no lleva los puffs en el nombre: aparece en el catálogo, pero no en los filtros por duración.

### 4.5 Precios y promociones
Un único servicio calcula los precios para tarjetas, producto, promociones y carrito. Ninguna pantalla calcula por su cuenta.

- **Precio rebajado:** `porcentaje` es `round(precio × (1 − valor/100), 2)`; `fijo` es `valor`. Si hay varios, vale el más barato.
  - Desde la Spec 25 de la app, `promocion.modo` y `valor` son el **descuento general** y pueden ser nulos. Cada fila de `promocion_producto` puede tener su propio `modo` y `valor`, que manda sobre el general. Sin propio ni general, ese producto no tiene descuento.
- **Kit:** se arma cuando el carrito cubre la cantidad de cada grupo. Se repite mientras alcancen los productos.
- **Combo** (Spec 25 de la app): grupos como el kit, pero sin precio final fijo. `promocion.modo` dice cómo baja:
  - `monto`: Bs. menos al total del combo;
  - `porcentaje`: % menos al total;
  - `producto`: bajan los grupos que tienen `modo` y `valor` en `promocion_grupo`; los demás quedan a precio normal.
  - El combo se calcula sobre los **precios normales** y solo se arma si queda más barato que los precios rebajados de esas unidades.
- Un mismo producto no usa dos promociones y nada se suma. Kits y combos compiten en la misma regla: se arma el que más ahorra, mientras alguno ahorre. Entre kit o combo y precio rebajado gana lo más barato para el cliente.
- Un tipo o un modo que la web no conoce se ignora: no rompe la página ni inventa un precio.
- La base solo entrega las promociones vigentes. Se vuelven a leer al abrir el carrito y justo antes de enviar el pedido. Si una venció, se avisa y se actualiza el total.
- Las horas de la base están en UTC. "Hasta el…" se muestra en hora de Bolivia (UTC−4).

**Riesgo principal:** la app ya hace este cálculo en su propio código. Si la web calcula distinto, el cliente llega con un total y la tienda le cobra otro. La lógica se escribe a partir de las reglas de `docs/plans/09-pos-pricing-notes.md`, sin copiar código de la app (este repositorio es público). Se comprueba comparando con el motor de la app en una carpeta temporal fuera de los repositorios, y con estos casos:

| Carrito | Total esperado |
|---|---|
| 1 batería Eco II + 1 cartucho Eco II | Bs. 335 |
| 1 batería Eco II + 2 cartuchos Eco II | Bs. 520 |
| 2 baterías Eco II + 2 cartuchos Eco II | Bs. 670 |
| 3 cartuchos Eco II | Bs. 555 |
| 1 batería Eco III con adaptador + 1 cartucho Eco III | Bs. 435 |
| 1 batería Eco III con adaptador + 1 cartucho Eco II | Bs. 420 (sin kit) |
| 1 Kit Life Pod Eco III sellado | Bs. 405 |

Los importes salen de los precios del 23 dic 2026. Daniel confirma los mismos casos en la app antes de cerrar la fase 2.

Casos que se suman con la Spec 25 de la app (precios del 24 dic 2026):

| Carrito | Total esperado |
|---|---|
| 1 Life Pod One (precio propio) | Bs. 290 |
| 1 Life Pod SK (precio propio) | Bs. 175 |
| 1 Smok Morfbar Touch 20000 (precio propio) | Bs. 150 |
| 1 Maxbar Jupiter 20000 (descuento general) | Bs. 199 |
| 1 Smok Nord 50W Kit + 1 Sale Vaplucky 5ml (combo Bs. 60 menos) | Bs. 390 |
| 2 Smok Nord 50W Kit + 1 Sale Vaplucky 5ml | Bs. 815 |
| 2 Smok Nord 50W Kit + 2 Sale Vaplucky 5ml | Bs. 780 |

### 4.6 Buscador
- Lupa en el encabezado. Abre un panel sobre la página, sin cambiar de dirección.
- Sugerencias al escribir: 5 en computadora y 4 en celular, agrupadas por modelo. "Ver los N resultados" abre la lista completa.
- Se cierra con la X, con Escape, tocando fuera o con el botón atrás del celular. La página conserva su posición.
- Sin resultados: "Producto no encontrado" y botón para preguntar por WhatsApp.
- Mismas reglas que la app: todas las palabras deben coincidir, cada una al inicio de una palabra; el guion da igual; `15k` = `15000`.
- Se conserva el diccionario español–inglés que la web ya tiene (uva = grape) y se tolera una letra repetida o faltante.
- **Cuidado:** `ion-toolbar` recorta los paneles que salen de él. El panel va fuera de la barra.

### 4.7 Pedido por WhatsApp
```
*Hola Drakarys, quiero hacer este pedido:*

* 1 x Batería Life Pod Eco II: Bs. 185
* 1 x Cartucho Life Pod Eco II 10000 Puffs (Coconut Water Ice): Bs. 185

*Descuento Life Pod Eco II Kit:* Bs. 35
*Total:* Bs. 335

*Nombre:* Carla
*Entrega:* Recojo en la tienda
```
- **Producto:** nombre exacto de la app, con la variante entre paréntesis como está en la app. El importe es el total de la línea (cantidad × precio cobrado). Un producto rebajado muestra su precio rebajado, sin línea de descuento aparte.
- **Descuentos:** una línea por kit o combo, con el nombre de la promoción en la app. Si el mismo kit se repite, se suma en una línea: `*Descuento Life Pod Eco II Kit (x2):* Bs. 70`.
- **Importes:** sin decimales, salvo que tengan centavos (`Bs. 20,50`).
- **Nombre:** opcional, hasta 40 caracteres. Si queda vacío, la línea no aparece y el pedido se envía igual.
- **Entrega:** "Recojo en la tienda" (marcado al inicio) o "Entrega por delivery" (en inglés "Delivery"). Con delivery aparece "Zona o dirección", opcional, hasta 120 caracteres, y el aviso "El costo del delivery te lo confirmamos por WhatsApp". En el mensaje: `Por delivery, Zona Garcilazo`. El costo del delivery no va en el mensaje.
- **Ubicación (opcional, solo con delivery):** botón "Usar mi ubicación actual", con el texto "Úsalo si estás en el lugar de la entrega. Ayuda a calcular mejor el costo". El permiso del navegador se pide solo al tocarlo. Al obtenerla: "Ubicación agregada", con "Ver en el mapa" y "Quitar"; si la precisión es peor que 100 metros, se avisa que puede no ser exacta y que conviene revisarla en el mapa. También se puede pegar un enlace de Google Maps en "Zona o dirección": solo enlaces https de Google Maps (maps.app.goo.gl, goo.gl/maps, maps.google.*, google.*/maps), de hasta 500 caracteres; el enlace se separa antes de limpiar el texto, así que ni la limpieza ni el límite de 120 caracteres lo cambian. Otros enlaces no van en el mensaje y se avisa. En el mensaje va en su propia línea, después de la entrega: `*Ubicación:* https://...`, y también en la vista previa. Con ubicación actual y enlace pegado, va lo último que puso el cliente. Si no hay permiso, tarda más de 10 segundos o el navegador no puede: "No pudimos obtener tu ubicación. Escribe tu dirección o envíanos tu ubicación por WhatsApp después del pedido"; nunca bloquea el envío. Con "Recojo en la tienda" la ubicación no se envía.
- Del texto que escribe el cliente se quitan `*`, `_`, `~`, comillas invertidas, saltos de línea y caracteres de control, y se juntan los espacios repetidos, para que no rompa el formato.
- Nombre, dirección y ubicación no se guardan en la base, en el almacenamiento permanente del navegador ni en Google Analytics. Viven en `sessionStorage`: siguen al recargar y se borran al cerrar la pestaña o cuando el carrito se vacía solo por tiempo (9.82). La dirección de WhatsApp con el mensaje no se escribe en registros ni en la consola.
- **El mensaje siempre llega en español y con el nombre exacto del producto en la app**, aunque el cliente navegue en inglés. La vista previa "Así nos llega tu mensaje" muestra el mismo texto que se envía.

### 4.8 Mapa
Mapa interactivo de Google insertado en "La tienda". Se carga solo cuando el cliente llega a esa parte, para no hacer lenta la página. El botón "Cómo llegar" funciona aunque el mapa no cargue.

### 4.9 Español e inglés
Botón **EN / ES** en el encabezado. La elección se recuerda en ese navegador. Se traduce todo lo que se ve: textos, categorías, tipos de producto, sabores, colores, guías y avisos.

Los nombres de la base mezclan idiomas ("Strawberry" y "Fresa", "Blue" y "Azul"). No se cambian: se traducen **solo al mostrarlos**, con un glosario en un único archivo.

| | Página en español | Página en inglés |
|---|---|---|
| Variante guardada en inglés: `Strawberry Kiwi` | Strawberry Kiwi, y debajo "Fresa y kiwi" | Strawberry Kiwi |
| Variante guardada en español: `Fresa` | Fresa | Strawberry |
| Color guardado en español: `Azul` | Azul | Blue |
| Modelo: `Papelillo OCB Premium Slim` | Papelillo OCB Premium Slim | OCB Premium Slim Rolling Papers |
| Modelo: `Batería Life Pod Eco II` | Batería Life Pod Eco II | Life Pod Eco II Battery |

**Glosario inicial**, con palabras que hoy están en la base:
- **Tipos de producto:** cartucho = cartridge, batería = battery, esencia = e-liquid, sal = nic salt, papelillo = rolling papers, filtro = filters, resistencia = coil, vidrio = glass, repuesto = replacement part, atomizador = atomizer, encendedor = lighter, pipa = pipe, bolsitas de nicotina = nicotine pouches, hojitas de nicotina = nicotine strips, tabaco = tobacco, algodón = cotton, recargable = refillable, saborizado = flavored.
- **Sabores:** fresa = strawberry, sandía = watermelon, uva = grape, menta = mint, cereza = cherry, arándano = blueberry, manzana = apple, piña = pineapple, coco = coconut, limonada = lemonade, maracuyá = passion fruit, plátano = banana, durazno = peach, mora = blackberry, frambuesa = raspberry, limón = lemon, ácido = sour, helado = ice, chicle = bubblegum.
- **Colores:** negro = black, blanco = white, rojo = red, azul = blue, verde = green, gris = grey, plomo = grey, plateado = silver, dorado = gold, rosado = pink, lila = lilac, celeste = light blue.
- **Otros:** varios colores = assorted colors, varios modelos = assorted models, sin botón = no button, hoja blanca = white paper.

**Reglas:**
- Las marcas y nombres propios **no se traducen**, aunque tengan palabras del glosario: Black Sheep, Kings Crest, Moon, Life Pod, Love 66, Monster Drink, Miami Mint, Blue Razz. El glosario lleva una lista de excepciones, que se revisa primero.
- En los modelos solo se traducen los tipos de producto, nunca palabra por palabra.
- Si una palabra no está en el glosario, se muestra como está. No se inventa y no se usa un traductor automático.
- El buscador encuentra en los dos idiomas sin importar cuál esté elegido. "Fresa" y "frutilla" encuentran lo mismo.
- El diccionario de búsqueda que ya existe y este glosario se unen en un solo archivo, para no mantener dos.
- Una prueba automática lista las palabras de la base que no están en el glosario, para completarlo.

## 5. Fases

Cada fase termina con algo que se puede ver y aprobar, **en español y en inglés**. No se empieza la siguiente sin visto bueno.

### Fase 0: Preparación
- Guardar esta spec y las maquetas en `docs/` del repo.
- Crear la rama `redesign`. La página actual sigue funcionando sin cambios.
- Revisar el código actual y entregar una lista de qué se reutiliza, qué se cambia y qué se elimina.

**Listo cuando:** la lista está revisada y se ajustó la spec si algo no coincide.

### Fase 1: Base visual y encabezado
- Colores, letras, botones y tarjetas como piezas reutilizables.
- Encabezado, menú de categorías por `orden`, barra inferior en celular y pie con dirección y horario.
- Panel del buscador, con la búsqueda que ya existe.
- Botón EN / ES en el encabezado.

**Listo cuando:** el encabezado nuevo se ve en todas las páginas y el buscador abre y cierra sin mover la página.

### Fase 2: Datos y precios
- Agrupación por modelo, marca, duración y tipo de sabor.
- Lectura de promociones y servicio único de precios.
- Glosario español–inglés de productos, sabores y colores (4.9).
- Pruebas automáticas con la tabla de 4.5.

**Listo cuando:** todas las pruebas pasan y Daniel confirma los mismos totales en la app.

### Fase 3: Catálogo
- Una tarjeta por modelo, tarjeta sin foto, precio tachado cuando hay promoción.
- Filtros por duración, marca, sabor, precio y promoción. Orden. Resultados de búsqueda.

**Listo cuando:** cada categoría muestra la cantidad correcta de modelos y los filtros se combinan bien.

### Fase 4: Producto
- Selector de sabor o color, variantes agotadas, buscador de sabores.
- Opción de agregar la batería con su explicación y el precio de kit.
- Página de Life Pod con la comparación de los tres modelos.

**Listo cuando:** se llega del catálogo al carrito con un kit y el precio es el correcto.

### Fase 5: Carrito y WhatsApp
- Carrito, carrito vacío, tienda cerrada, aviso de batería faltante y aviso de promoción vencida.
- Nombre del cliente y forma de entrega.
- Mensaje con formato de WhatsApp, siempre en español.

**Listo cuando:** Daniel recibe un pedido de prueba en su WhatsApp y se lee bien.

### Fase 6: Inicio, promociones y "Encuentra el tuyo"
- Inicio con categorías, Life Pod, destacados reales y marcas.
- Página de promociones. Sin ofertas con fecha, esa sección no aparece.
- Guía de dos preguntas.

**Listo cuando:** un destacado marcado en la app aparece en el inicio sin tocar código.

### Fase 7: Páginas de información
- La tienda con mapa, guías y artículos, control de edad y página no encontrada.

**Listo cuando:** no queda ninguna pantalla con el diseño anterior.

### Fase 8: Revisión y publicación
- Capturas en 360, 390, 834 y 1440. Teclado, contraste, velocidad y enlaces antiguos.
- Prueba con 2 o 3 clientes reales antes de publicar.
- Publicación con autorización de Daniel. La versión anterior queda lista para volver atrás.

**Listo cuando:** está en drakarysvapestore.com y se comprobó un pedido real.

## 6. Fuera de esta spec

- Editar portadas y guías desde la web, solo dueño y autorizados. Será la **Spec 10**: necesita tablas nuevas, permisos e ingreso con cuenta.
- Cuentas de clientes, pago en línea y reservas de stock.
- Reportes de promociones (etapa C de la app).

## 7. Contenido que prepara Daniel

No frena las fases 0 a 5.

- [ ] Fotos de Rifbar MixPro y Kit Life Pod Eco III, los destacados.
- [ ] Fotos de los modelos más vendidos: una por modelo alcanza para empezar.
- [ ] Foto de blunts para Tabaquería.
- [ ] Marcar como destacado un producto de otros 2 a 4 modelos.
- [ ] Desactivar "Producto Prueba" y "producto prueba 2" al publicar. Mientras se usen para pruebas, la web los oculta por nombre.
- [ ] Agregar los puffs al nombre de Life Pod SK, si corresponde.

## 8. Decisiones tomadas (Daniel, 23 dic 2026)

1. El mensaje de WhatsApp lleva el nombre del cliente y si recoge o quiere entrega.
2. Se mantiene la versión en inglés. También se traducen sabores, colores y tipos de producto.
3. Se publica todo junto al final. Cada fase se revisa antes en una dirección de prueba.

## 9. Ajustes después de la fase 0

Salen de `docs/plans/09-phase-0-audit.md`. Si algo de arriba dice lo contrario, vale esta sección.

1. **Enlaces compartidos.** El control de edad se muestra encima de la página pedida y no redirige al inicio. Al confirmar, el cliente queda en el producto que abrió. Se hace en la fase 1.
2. **Datos de la tienda en un solo archivo:** dirección, WhatsApp, horario (lunes a sábado, 10:30 a 21:00) y Maps (`https://maps.app.goo.gl/3bfp2tCUpGZ9nkjq8`). Abierto o cerrado se calcula con la hora de Bolivia (UTC−4), no con la del dispositivo.
3. **Direcciones nuevas, en inglés:** `/promotions`, `/guides`, `/store`, `/finder` y `/life-pod`. Los resultados de búsqueda siguen en `/catalog?search=`. Todas las direcciones actuales se conservan.
4. **Contenido que la base no tiene** ("Qué incluye", batería compatible, líquido, repuestos relacionados, preguntas frecuentes): va en archivos de contenido por modelo, en español e inglés. Solo se carga lo que Daniel confirme. **Una sección sin contenido no aparece.** Nada se inventa.
5. **Tabla de Life Pod:** precios, kits y cantidad de sabores salen de la base; la duración, del nombre. El costo por 1.000 puffs se calcula.
6. **Muestras de color:** salen del glosario. Un color desconocido se muestra solo con su nombre.
7. **Guías:** se publican las dos que existen. "Cómo elegir tu esencia" enlaza a la guía de sales y base libre. "Life Pod Eco III: qué cambia" no se publica hasta tener el texto.
8. **Cantidad en el carrito:** se limita al stock, sin mostrar el número. Al llegar al límite: "No tenemos más unidades disponibles por ahora".
9. **Contador del catálogo:** cuenta los modelos que cumplen los filtros, no los que están cargados en pantalla.
10. **Carrito guardado:** clave nueva `drakarys_cart_v2`, solo con `productId` y `quantity`. Los carritos antiguos se convierten. Precio, stock y promociones se leen siempre de la base.
11. **Privacidad:** el pedido se abre desde un botón, no desde un enlace con el texto adentro, para que Google Analytics no registre el nombre ni la dirección del cliente.
12. **Destacados:** se leen todos y se agrupan por modelo. Se elimina el límite de 8 productos.
13. **Angular:** se actualiza a 20.3.36 al inicio de la fase 1, en un commit aparte y con todas las pruebas. No se usa `npm audit fix`.
14. **Repositorio público:** el informe de la app no se sube.
15. **Idioma de los documentos:** la Spec 09 y sus planes quedan en español, como excepción a `CLAUDE.md`.
16. **Orden de categorías:** el de la base (`orden`), aunque la maqueta muestre otro.
17. **Nombres de categorías:** en plural en toda la página ("Desechables", "Repuestos", "Bases libres"); "Sales" queda así. En la base la categoría 5 sigue siendo "Base libre" (9.84). En inglés se mantienen los actuales.
18. **WhatsApp:** el número existe solo en `WHATSAPP_NUMBER`. `store-info.ts` lo lee del entorno y el formato visible ("7496 2405") se calcula a partir de él.
19. **Redes sociales:** Instagram y Facebook quedan en una línea discreta del pie, con los enlaces actuales.
20. **Buscador vacío:** muestra los chips "Prueba con" de la maqueta (Uva, Menta, Life Pod, Smok). Los cuatro deben dar resultados.
21. **Punto de corte:** diseño de celular hasta 1023 px; desde 1024 px, el de computadora.
22. **Barra inferior:** no aparece en Producto ni en Carrito. Desde esas páginas se vuelve con el botón atrás del encabezado.
23. **Fuentes propias:** Barlow (400, 500, 600, 700) y Barlow Condensed (600, 700) en `src/assets/fonts/`, en woff2, con su licencia y `font-display: swap`. No se cargan desde Google.
24. **Formato de precios:** "Bs. 1.325" en español y "Bs. 1,325" en inglés. Centavos solo cuando existen: "Bs. 92,50" y "Bs. 92.50".
25. **Control de edad en el inicio:** `/home` se crea detrás del modal, como hoy, para que los buscadores lo lean, pero queda tapado por un fondo opaco y con `inert` (sin foco ni lectura) hasta confirmar. Las demás rutas esperan la confirmación antes de crear la página. Nunca hay más de un modal de edad.
26. **Categorías en memoria:** se guardan solo si la consulta salió bien; si falla, se vuelve a intentar.
27. **Buscador:** una respuesta lenta de un texto anterior nunca reemplaza a la del texto actual. Si falla la conexión, se muestra un error con "Reintentar", no "Producto no encontrado".
28. **Guías:** `/guides` es provisional en la fase 1, pero `/guides/first-vape`, `/guides/salt-vs-freebase` y sus direcciones en español siguen abriendo las guías.
29. **Nombres en inglés: posición del tipo.** El tipo de producto se quita de donde esté y va después del modelo y antes de las medidas (ml, mg, ohm, Puffs, mAh y tamaños de papel como `1 1/4`): "BTV Nic Salt 30ml 20mg", "OCB Organic Hemp Rolling Papers 1 1/4", "Moon Rolling Papers Kit 1 1/4 + Filter". En nombres con "+", cada parte se traduce por separado. Si el nombre ya tiene la palabra en inglés, no se repite.
30. **Motor de precios:** se escribe a partir de las reglas de las notas, sin copiar código de la app. Se compara con el motor de la app en una carpeta temporal fuera de los repositorios, con al menos 1.000 carritos generados. Si un carrito da distinto, se detiene y se revisa; la prueba no se ajusta para que pase.
31. **Empate entre precios rebajados:** gana la promoción más nueva (`promocion_id` mayor), como en la app. La web pide las promociones con ese orden explícito y no depende del orden en que responda la base.
32. **Vigencia:** la base decide qué promociones están vigentes. La hora del dispositivo solo sirve para detectar que una venció con la página abierta.
33. **Error al leer promociones:** el servicio de precios avisa del error. Nunca devuelve precios normales como si no hubiera promociones.
34. **Glosario en los dos sentidos:** español–inglés para mostrar en inglés, e inglés–español para la búsqueda y la línea "Fresa y kiwi" de la fase 4. Correcciones de Daniel: frost = helado, honeydew = melón verde, "tutti fruity chiclete" = "Tutti Frutti Bubblegum", colgante = lanyard (colgantes = lanyards), Maracumango = "Mango Passion" en inglés.
35. **Nombres propios de sabores que no se traducen:** Piña Colada, Don Juan Reserve, Scandalo, Mentinha Doce, Manga Brisa, Manga Vibe, Bombaianinho y Mery Berry, además de las excepciones de 4.9.
36. **Fase 2 visible:** con EN elegido, los nombres traducidos en tarjetas, producto, carrito y sugerencias, sin recargar. En español se ven los nombres originales. El mensaje de WhatsApp lleva siempre el nombre exacto de la app. Los precios en pantalla no cambian hasta la fase 3, aunque haya promociones vigentes.
37. **Disponible:** significa stock en exhibición más almacén de la tienda. La base ya lo calcula así en `producto.stock`. El almacén de casa y los productos dañados no cuentan. La web solo lee `producto.stock` y nunca lee `producto_stock`.
38. **Duración (filtro):** "Hasta 5.000", "6.000 a 12.000", "13.000 a 28.000" y "30.000 o más". Límites internos sin huecos: hasta 5.000, 5.001 a 12.000, 12.001 a 28.000 y más de 28.000.
39. **Precio (filtro):** barra de precio máximo en computadora y celular, con los límites de cada categoría, el valor visible y uso con teclado. La dirección guarda solo el máximo.
40. **Orden "Recomendados":** destacados, después con foto, después con más variantes disponibles y por último por nombre. Los agotados siempre al final, con cualquier orden.
41. **/catalog sin categoría:** "Todo el catálogo".
42. **Búsqueda:** mismas reglas que la app (todas las palabras, cada una desde el inicio de una palabra o varias palabras pegadas, palabras de 1 o 2 letras enteras salvo la última mientras se escribe, números exactos, 15k = 15000, romanos). Además, los dos idiomas del glosario. La tolerancia de una letra repetida o faltante solo se usa si no hay ningún resultado exacto, y se avisa ("parecidos").
43. **Agotados en la búsqueda:** si solo coinciden modelos agotados, se muestran con "Agotado por ahora" y el botón de WhatsApp. "Producto no encontrado" es solo cuando no existe ninguno.
44. **Marcas:** Vinci, Drag, Pnp y TPP = Voopoo. Wenax = GeekVape. NOVO = Smok. Xros, Luxe Q, Gtx, GT Core, Gt Cores y Sky Solo = Vaporesso. Con su propio nombre: Augvape, Sony, Ewtto, Aspect, Cotton Bacon, Tres Cruces, Clipper, Steam Machine, 7 Clouds, Mad Man, Hero, Mr. Yoop, Mr. Kool y Montreal. El filtro muestra las 8 marcas con más modelos y "Ver todas".
45. **Aviso de kit en la tarjeta:** solo si hoy se puede armar el kit con productos disponibles en todos sus grupos.
46. **Promoción parcial:** "Algunas opciones en promoción", sin precio tachado. La tarjeta dice "sabores", "colores" u "opciones" según el producto.
47. **Datos al día:** si el catálogo en memoria tiene más de 5 minutos, al entrar se vuelven a leer productos y promociones, sin vaciar la pantalla ni perder la posición. Además, la página se actualiza sola cuando algo cambia en la app (9.85).
48. **Filtros y navegación:** cambiar de categoría desde el encabezado limpia los filtros y vuelve arriba; al volver desde un producto se conservan. Un filtro activo no desaparece aunque quede en 0. Una dirección con filtros mal escritos no rompe la página: se ignora lo inválido. Una categoría que no existe muestra la página no encontrada (4.2).
49. **Si fallan las promociones en el catálogo:** precios normales con el aviso "No pudimos cargar las promociones. Algunos precios pueden ser menores." y "Reintentar". Sin precios tachados, avisos de kit ni filtro de promoción.
50. **Descripción de categoría:** las siete categorías llevan descripción debajo del título, en computadora y celular (textos en 9.84). `/catalog` y la búsqueda no llevan.
51. **Página de producto por modelo:** `/product/<nombre>-<id>` (4.2) abre el modelo con esa variante elegida. Al cambiar de variante la dirección se reemplaza sin llenar el historial: el botón atrás vuelve al catálogo con sus filtros y su posición, y recargar o compartir abre la variante elegida.
52. **Línea en español debajo de una variante en inglés:** palabras traducidas separadas por "·" ("Sandía · Helado"), solo si se conocen todas. Sin "Foto pendiente" en la tarjeta sin foto.
53. **Compatibilidad y kit:** ser compatible no significa tener kit; el precio siempre sale del servicio. En un cartucho se ofrece primero la batería disponible que da el total más bajo y se nombran las otras. Si la batería necesita la gomita adaptadora o el adaptador, se avisa antes de agregarla. Si el carrito ya tiene una batería compatible, no se ofrece otra ("Ya tienes la batería en tu carrito"). Con varios cartuchos se agrega una sola batería, y el total coincide con el del carrito. En el cartucho Eco III, si el mismo sabor está disponible en el Kit Eco III sellado, se muestra también esa opción con su precio, aclarando que no trae adaptador. En la página de una batería solo hay un enlace para elegir el cartucho.
54. **Contenido por modelo (aprobado el 24 dic 2026):** compatibilidad de los cartuchos Life Pod, Waka Creator y Relx; qué incluyen la batería Eco II (gomita adaptadora para Eco Pro), la batería Eco III + Adaptador (el adaptador) y el Maxbar Jupiter 20.000 (batería y dos cartuchos de 10.000 puffs); nicotina 5% en los cartuchos Eco Pro, Eco II y Eco III, 3% y 5% en los Waka Creator 15.000, 2% en UMO 7000 y 7% en Waka Pro 30000; USB-C en las tres baterías Life Pod, indicador LED en Eco I y Eco II, 650 mAh en Eco II; "Cómo funciona" en los cartuchos Eco Pro, Eco II y Eco III; garantía de 24 horas en todos; "Para usarlo necesitas esencia. No viene con líquido." en todos los recargables; el Recargable Eco III se llena con sales de nicotina. Nunca se muestran ml. La descripción de los cartuchos Eco II de la base no se muestra (su compatibilidad ya no es exacta). "Repuestos para este vape" queda fuera hasta tener una lista.
55. **/life-pod:** tabla calculada con la base y el servicio de precios; "Para empezar" del Eco Pro con la batería Eco I; preguntas frecuentes corregidas (existe el Cartucho Life Pod Eco III Recargable).
56. **Carrito (adelantado a la fase 4):** `drakarys_cart_v2` guarda solo `productId` y `quantity`. El carrito antiguo se convierte y su clave se borra solo después de guardar bien la nueva; uno dañado no rompe la página. Si no se puede leer el catálogo, nunca se vacía el carrito: se ofrece "Reintentar"; un producto se quita solo cuando la lectura funcionó y ya no está activo. Si el stock bajó, se ajusta la cantidad o se marca agotado y se avisa; no se puede enviar con productos agotados. Si fallan las promociones, se puede enviar: el carrito y el mensaje dicen "Total sin promociones, por confirmar". WhatsApp siempre se abre desde un botón.
57. **Envío del pedido (fase 5):** si precios y stock se leyeron hace menos de 1 minuto, WhatsApp se abre directamente. Si no, se abre al tocar una ventana con "Abriendo WhatsApp…", se vuelven a leer productos y promociones y, si nada cambió, la ventana pasa a WhatsApp. Si algo cambió, la ventana se cierra y el carrito avisa. Si la lectura tarda más de 8 segundos, la ventana se cierra y se ofrece "Reintentar". Un doble toque no abre dos ventanas.
58. **Ventana bloqueada (navegadores de Instagram y Facebook):** "Reintentar" abre WhatsApp en la misma pestaña; al volver, el carrito, el nombre y la entrega siguen ahí. También se puede copiar el mensaje.
59. **Después de abrir WhatsApp** el carrito no se vacía en ese momento: "Ya envié mi pedido, vaciar carrito" lo vacía al instante. Si el cliente no lo usa, se vacía solo 2 horas después (9.82).
60. **Aviso de batería faltante:** solo con las compatibilidades confirmadas (9.53). Se ofrece la batería disponible que sube menos el total; "Agregar batería por Bs. X" es lo que sube el total según el servicio. "Ya la tengo" lo cierra hasta cerrar la pestaña.
61. **Tienda cerrada:** "La tienda está cerrada ahora. Puedes enviar tu pedido igual. Te respondemos de lunes a sábado, de 10:30 a 21:00", en catálogo y carrito; días y horas salen de `store-info.ts` y se recalcula cada minuto. **Pendiente para la Spec 10:** modo feriado.
62. **Kits en /life-pod:** ningún texto da por hecho qué modelos tienen kit; sale de las promociones vigentes (la app agregó "Kit Life pod Eco I" el 24 dic 2026).
63. **Glosario:** las palabras iguales en los dos idiomas cuentan como conocidas (kiwi, mango, cola, chocolate, tropical, papaya, triple); cool y fresh = fresco, icy = helado, mixed = surtido, sakura = flor de cerezo. Los sabores dobles conservan la barra: "Ácido · Manzana · Helado / Uva · Helado".
64. **Entrega por delivery y ubicación (fase 5, parte A):** "Entrega en moto" pasa a "Entrega por delivery" ("Delivery" en inglés). Ubicación opcional por GPS o enlace de Google Maps, según 4.7; misma privacidad que el nombre: solo `sessionStorage`, nunca en la base, la consola, la dirección de la página ni Google Analytics.
65. **Inicio (fase 6):** sigue el orden de la maqueta de celular en las dos pantallas: portada, garantías, categorías, "¿No sabes cuál elegir?", Life Pod, Kit Eco III, desechables por duración, destacados, marcas, así compras y guías. Todas las cifras y precios salen de la base y del servicio de precios. La portada es el cartucho Life Pod Eco II con sus sabores disponibles; si no tiene ninguno, el primer destacado disponible. Categorías en el orden de la base, cada una con una foto distinta de la base, sin repetir una foto en dos secciones seguidas; sin foto, la tarjeta de color. Duraciones con los rangos de 9.38. Marcas como el filtro (9.44), con enlace al catálogo filtrado. Destacados: todos los marcados, agrupados por modelo; sin destacados disponibles la sección no aparece. El control de edad sigue como en 9.25.
66. **Por tiempo limitado:** franja debajo de la portada con la oferta con fecha que vence antes: foto, nombre de la promoción en la app, producto, precio rebajado y tachado, y "hasta el…" en hora de Bolivia. Si hay más, "Ver promociones". Sin ofertas con fecha, no aparece. La misma oferta se ve igual en la franja, /promotions, la tarjeta y el producto: mismo nombre de promoción, precios y fecha.
67. **/promotions:** "Kits: batería más cartucho" con los kits vigentes que hoy se pueden armar (9.45); el precio del kit y el tachado corresponden a la misma batería y el mismo cartucho que abre "Elegir sabor", que llega al cartucho con esa batería ya marcada (`?battery=`) y el mismo total. "Por tiempo limitado": rebajas con fecha de fin. "Más ofertas": rebajas sin fecha. Solo lo que se puede comprar hoy; una sección vacía no aparece. Nota: "Las promociones no se suman entre sí. Se aplica la que más te conviene. Válido hasta agotar stock." / "Promotions can't be combined. The best one for you is applied automatically. While stock lasts."
68. **/finder:** dos preguntas. Presupuesto: hasta Bs. 150, más de 150 hasta 300, y más de 300 (sin huecos con centavos). "Cambiar solo el cartucho" usa el precio para empezar: la batería y el primer cartucho disponibles más baratos según las compatibilidades confirmadas y los kits de la app, con el mismo servicio de precios; incluye los equipos completos declarados en `compatibility.ts` (Kit Life Pod Eco III, Waka Creator Pro Kit y Maxbar Jupiter 20000), con su propio precio. "Se empieza desde Bs. X" se calcula. Las respuestas quedan en la dirección.
69. **Kits nuevos de la app:** aparecen solos en el inicio, /promotions, /finder y el producto (la batería del kit se ofrece en el cartucho), sin tocar código.
70. **Títulos y descripciones:** inicio, promociones, finder, catálogo, producto y Life Pod tienen título y descripción propios, en español e inglés.
71. **Swiper:** se retira con el inicio antiguo. El inicio nuevo no puede ser más lento que el antiguo en celular (misma medición antes y después).
72. **La tienda (fase 7):** textos de la maqueta InfoMovil / InfoWeb. Dirección, horario, WhatsApp y Maps salen de `store-info.ts`. "Desde 2023" se mantiene porque ya está en la página publicada. "¿Hacen entregas?": "Sí, con un servicio de delivery externo. El costo y la hora te los confirmamos por WhatsApp después de confirmar tu pedido".
73. **Mapa (4.8):** mapa de Google insertado sin clave, centrado en el mismo punto que abre el enlace de Maps de la tienda ("Drakarys Vape Store", -19.0460561, -65.2601491, comprobado el 24 dic 2026; `STORE_MAP_PIN` en `store-info.ts`). Se crea cuando su parte llega a 300 px de la pantalla. Tiene nombre para lectores de pantalla. "Cómo llegar" es un enlace normal a Maps.
74. **Guías (fase 7):** /guides lista las dos guías publicadas; "Life Pod Eco III: qué cambia" no aparece. Los artículos usan el diseño nuevo con el texto ya publicado, en los dos idiomas, sin consejos ni afirmaciones de salud nuevas. El recuadro amarillo lleva el aviso ya publicado "Venta exclusiva para mayores de 18 años". Cada guía termina con "¿Todavía con dudas?" y el enlace a /finder. Siguen funcionando `/guides/first-vape`, `/guides/salt-vs-freebase`, `/guias/primer-vape` y `/guias/sales-vs-base-libre`.
75. **Control de edad (fase 7):** diseño de EdadMovil / EdadWeb a pantalla completa. Se mantienen la clave `drakarys_age_verified`, la página de atrás inerte, la dirección pedida y el "No" de hoy (sale del sitio). Al abrirse, el foco va a la pregunta; Tab y Shift+Tab solo recorren las dos respuestas.
76. **Página no encontrada (fase 7):** cualquier dirección desconocida abre "Esta página no existe" con "Ir al inicio" y "Buscar un producto" (abre el buscador), sin indexar (`noindex`). Un producto que no existe usa el mismo diseño con sus propios textos.
77. **Títulos y descripciones (completa 9.70):** también carrito, la tienda, guías, cada guía y página no encontrada, en español e inglés.
78. **Ancho en pantallas grandes (fase 8):** un solo ancho para toda la página, definido en `tokens.scss`: contenido de hasta 1.760 px y márgenes laterales de 32 a 80 px (4 % del ancho) desde 1024 px; encabezado, menú, contenido y pie quedan alineados. En celular (16 px) y tablet nada cambia. Las rejillas suman columnas según el espacio, sin pasar de un máximo y sin estirar tarjetas; una fila incompleta queda a la izquierda.

    | Página | 1280 | 1366 | 1440 | 1920 y 2560 |
    |---|---|---|---|---|
    | Catálogo (con filtros a la izquierda) | 4 | 4 | 5 | 6 |
    | Resultados de búsqueda | 3 | 3 | 3 | 4 |
    | /promotions: kits y combos | 2 | 3 | 3 | 3 |
    | /promotions: ofertas | hasta 5 | hasta 5 | hasta 5 | hasta 6 |
    | Inicio: categorías / destacados / marcas | 6 / hasta 5 / 8 | 6 / hasta 5 / 8 | 6 / hasta 6 / 8 | 6 / hasta 6 / 8 |
    | Inicio: kits (junto a las duraciones) | 1 | 2 | 2 | 3 |
    | /finder: opciones | 1 | 2 | 2 | 2 |
    | Producto: sabores | 3 | 4 | 4 | 5 |

    La portada crece hasta 80 px de título y 400 px de alto de fotos. Las guías y los textos largos se quedan en unos 75 caracteres por línea. Las fotos de productos son WebP de 1000 × 1000 (unos 12 KB): se ven nítidas a cualquiera de estos tamaños; el redimensionado de Supabase no está activo, así que no se piden versiones más chicas. Mientras una foto de categoría carga, o si falla, se ve la tarjeta de color; en el carrito, un producto sin foto muestra su marca.
79. **Publicación (fase 8):**
    - Nada se mueve cuando llegan los datos: el inicio reserva el lugar de las fotos de portada y de la franja "Por tiempo limitado"; el catálogo muestra la descripción desde la dirección y, en celular, guarda el lugar de los botones de duración; el producto, mientras carga, deja el pie de página debajo de la pantalla.
    - El logo es un WebP de 640 × 320 (30 KB) en lugar del PNG de 1000 × 500 (473 KB), que competía con las fotos en la primera carga.
    - Cabeceras en `netlify.toml`: nosniff, Referrer-Policy `strict-origin-when-cross-origin`, ninguna otra página puede mostrar la nuestra en un marco, y ubicación solo para nuestra página. Sin CSP por ahora.
    - Vista previa al compartir: una sola tarjeta para todas las direcciones (WhatsApp, Instagram y Facebook no ejecutan la página), con título, dirección de la tienda e imagen de 1200 × 630 en `assets/images/share.jpg`.
    - `robots.txt` y `sitemap.xml` con las páginas fijas. Las versiones de prueba de Netlify llevan `X-Robots-Tag: noindex`; el sitio real no.
    - El sitio no usa service worker. Si una pestaña abierta con una versión anterior no encuentra un archivo de esa versión, abre la dirección otra vez (una sola vez) para cargar la nueva.
    - En inglés, los avisos del carrito nombran el producto en inglés; el mensaje de WhatsApp sigue en español (4.7).
80. **Direcciones con nombre (antes de publicar):** `/product/<nombre-con-variante>-<producto_id>`, según 4.2. Las direcciones de antes (`/product/38`) siguen funcionando y se corrigen solas. Con los datos del 28 dic 2026, los 672 productos activos generan 672 direcciones distintas que vuelven a abrir su mismo producto; las dos de prueba ocultas ("Producto Prueba", "producto prueba 2") muestran no encontrado, como antes.
81. **Direcciones de categoría (antes de publicar):** `/catalog/desechables` y las otras cinco, según 4.2, con `/catalog?categoryId=` corregida sola. Una categoría inexistente pasa a "no encontrada". El presupuesto del finder y la batería en `?battery=` dejan de mostrar números internos.
82. **Mejoras del carrito y de la tira (después de publicar):**
    - **Eliminar un producto:** botón con ícono de basurero junto al selector de cantidad, en cada producto. Quita el producto completo con un toque, sea cual sea la cantidad, sin ventana de confirmación. Zona de toque de 44 × 44 px, separada de "−" y "+" por al menos 16 px; cabe en 360 px. Nombre accesible "Eliminar [producto]" ("Remove [product]"). "−" con 1 unidad también lo quita, con el mismo aviso.
    - **"Producto eliminado" con "Deshacer"** ("Product removed", "Undo") abajo, durante unos 6 segundos; si el foco del teclado está en "Deshacer" al terminar el tiempo, espera a que salga. "Deshacer" lo devuelve a su lugar con la misma cantidad, hasta el stock actual; sin stock dice "No tenemos más unidades disponibles por ahora" y no agrega nada. El lector de pantalla anuncia ambos mensajes. El foco pasa al basurero del producto siguiente (o del anterior si era el último); con el carrito vacío, a "Deshacer"; al deshacer, al basurero del producto devuelto. Total, kits, combos, aviso de batería y mensaje de WhatsApp se recalculan al momento.
    - **Vaciado automático:** el carrito se vacía 24 horas después del último cambio (agregar, quitar, cambiar una cantidad o deshacer). Mirarlo no reinicia el tiempo, y tampoco el ajuste automático por stock o productos inactivos (9.56). Si "Enviar pedido por WhatsApp" abrió WhatsApp, se vacía 2 horas después; un cambio posterior vuelve a contar 24 horas. Una ventana bloqueada no cuenta como envío. Los dos tiempos están en `src/app/core/cart/cart-expiry.ts` (`CART_IDLE_MS`, `CART_AFTER_SEND_MS`).
    - Se comprueba al abrir la página, al volver a la pestaña y cada minuto mientras está abierta; nunca mientras se envía un pedido ni mientras la pestaña se está ocultando. Al vencer se borran también nombre, entrega, ubicación y avisos de batería cerrados; el contador del encabezado queda en 0, también en las otras pestañas abiertas. En el carrito aparece una vez "Vaciamos tu carrito porque pasó mucho tiempo sin cambios" ("We emptied your cart because it went a long time without changes"), con "Ver el catálogo".
    - Se guarda en `localStorage` solo `drakarys_cart_times`: `changedAt` (último cambio) y `sentAt` (último envío), en milisegundos, sin datos personales. Un carrito sin fecha (de antes de este cambio) empieza a contar desde la primera visita con esta versión. Una fecha dañada cuenta desde ahora; una fecha futura (reloj mal puesto) también: el carrito no se vuelve eterno ni se vacía por ella.
    - **Tira de categorías en celular:** al entrar o cambiar de categoría, la tira se desplaza de lado para mostrar completa la categoría activa, con 16 px de margen. Solo se mueve la tira, nunca la página; sin animación si el sistema pide reducir movimiento.
83. **Esencia dividida en Base libre y Sales (30 dic 2026):** en la base, la categoría 5 pasó de "Esencia" a "Base libre" (orden 3) y se creó la 24, "Sales" (orden 4); Repuesto, Recargable y Tabaquería pasaron a 5, 6 y 7. La página solo se adapta; la base no se toca.
    - **Nombres y direcciones:** Base libre / "Freebase E-Liquids", `/catalog/base-libre` (desde 9.84, `/catalog/bases-libres`); Sales / "Nic Salts", `/catalog/sales`. `/catalog/esencias` y `/catalog?categoryId=5` abren Base libre y se corrigen solas, con los filtros; `/catalog/sales-24` y `/catalog?categoryId=24` abren Sales. Título, descripción y canónica propios; en `sitemap.xml` entran las dos y sale `esencias` (16 direcciones).
    - **Textos cortos** (inicio y descripción de la categoría): Base libre "Para equipos de más potencia" / "For higher-power devices"; Sales "Para pods y equipos de baja potencia" / "For pods and low-power devices". Al inicio de las dos páginas: "¿No sabes cuál usa tu equipo?" ("Not sure which one your device uses?") con "Lee la guía de sales y base libre" (`/guides/salt-vs-freebase`) y "Ver Sales" / "Ver Base libre" (la otra categoría, sin filtros).
    - **Se comportan como Esencias:** variantes llamadas "sabores", filtros de marca, tipo de sabor y precio, sin rangos de puffs. "Esencia" como palabra general no cambia ("Para usarlo necesitas esencia"); buscar "esencia" sigue encontrando Base libre, y "sal" o "sales", Sales.
    - **Inicio con siete categorías:** nunca una tarjeta sola en la última fila. Celular: dos columnas y la primera tarjeta (Desechables) a lo ancho, con la foto al lado del texto. De 640 a 1279 px: cuatro columnas, la primera ocupa dos. Desde 1280 px: las siete en una fila. Cada tarjeta con su propia foto; sin foto, la tarjeta de color. Mientras cargan se muestran siete tarjetas vacías, para que nada se mueva.
    - **Menú de computadora:** las siete categorías y las secciones caben en una línea desde 1024 px, en español e inglés, sin cortar textos. La tira del celular no cambia.
    - **Datos de prueba:** `catalog-2026-12-30.fixture.ts`, leído (solo lectura) el 30 dic 2026, reemplaza al del 24 dic. Modelos disponibles / con agotados: Desechables 34/56, Cartuchos y baterías 19/20, Base libre 26/27, Sales 15/21, Repuestos 34/39, Recargables 14/17, Tabaquería 47/48; en total 189/228. Las pruebas usan 98 y 99 como categorías inventadas.
84. **Bases libres, descripciones y desechables frente a recargables (30 dic 2026):** la base no se toca.
    - **Plural:** la categoría 5 se muestra como "Bases libres" en toda la página (en inglés sigue "Freebase E-Liquids"; en la base sigue "Base libre"). Su dirección es `/catalog/bases-libres`; `/catalog/base-libre`, `/catalog/esencias` y `/catalog?categoryId=5` la abren y se corrigen solas, con los filtros. Sitemap, canónica, títulos y los enlaces entre Sales y Bases libres usan la nueva.
    - **Descripción en las siete categorías**, debajo del título:
        - Desechables: "Listos para usar. Cuando se acaban, los cambias por otro." / "Ready to use. When they run out, you replace them."
        - Cartuchos y baterías: "Guardas la batería y cambias solo el cartucho." / "Keep the battery and change only the cartridge."
        - Bases libres: "Para equipos de más potencia." / "For higher-power devices."
        - Sales: "Para pods y equipos de baja potencia." / "For pods and low-power devices."
        - Repuestos: "Pods, resistencias y algodón para tu equipo." / "Pods, coils and cotton for your device."
        - Recargables: "Los llenas tú con esencia y los vuelves a usar. La esencia se compra aparte." / "You fill them with e-liquid and use them again. E-liquid is sold separately."
        - Tabaquería: "Blunts, papelillos y más." / "Blunts, rolling papers and more."
    - **Tarjetas del inicio**, la misma idea más corta: "Listos para usar", "Cambias solo el cartucho", "Para equipos de más potencia", "Para pods y equipos de baja potencia", "Pods, resistencias y algodón", "Los llenas tú. La esencia va aparte", "Blunts, papelillos y más" (en inglés: "Ready to use", "Change only the cartridge", "For higher-power devices", "For pods and low-power devices", "Pods, coils and cotton", "You fill them. E-liquid sold separately", "Blunts, rolling papers and more"). Ya no dicen "hojitas".
    - **No confundir desechables con recargables** (los clientes ven la entrada de carga y creen que se les pone esencia):
        - Desechables: aviso breve, gris y con un ícono de información (no de error): "Algunos tienen entrada de carga: es solo para la batería. No se les puede poner más esencia." / "Some have a charging port: it only charges the battery. You can't refill them with e-liquid." Debajo, "¿Buscas uno que se llene? Ver Recargables" / "Looking for one you can fill? See Devices".
        - Recargables: solo "¿Prefieres uno listo para usar? Ver Desechables" / "Prefer one ready to use? See Disposables" (lo de la esencia ya está en la descripción).
        - Ninguna otra categoría ni la búsqueda los muestran.
        - Cada producto de Desechables tiene la sección "¿Se puede recargar?": "El líquido no: cuando se acaba, lo cambias por otro. Si trae entrada de carga, es solo para la batería." / "Can it be refilled?": "Not the e-liquid: when it runs out, you replace it. If it has a charging port, it only charges the battery." Ningún otro producto la tiene. Nunca se dice que un modelo concreto tiene entrada de carga: ese dato no está en la base.
        - /finder: "Desechable" agrega "No se le pone esencia." ("You can't add e-liquid to it."); "Llenarlo yo" pasa a "Recargable: lo lleno yo" ("Refillable: I fill it myself"), con "Lo llenas con la esencia que quieras. La esencia se compra aparte." ("Fill it with the e-liquid you like. E-liquid is sold separately.").
        - En 390 px los productos siguen apareciendo en la primera pantalla de Desechables.
85. **La página se actualiza sola (31 dic 2026):** cuando algo cambia en la app, sin que el cliente recargue. La base no se toca; la web solo lee.
    - **Señal:** canal público de Supabase Realtime (Broadcast) "catalogo-publico", evento "cambio", `private = false`, con `{"tabla": "producto" | "categoria" | "promocion" | "promocion_grupo" | "promocion_producto"}`. Es solo una señal: al recibirla se vuelve a leer de la base; su contenido nunca se usa como dato. Una señal desconocida o falsa no hace nada. Nunca se escucha "drakarys-cambios" (canal privado de la app).
    - **Conexión:** una sola por pestaña, después de dibujar la primera página, de confirmar la edad y de terminar su primera lectura (1,5 s después como mínimo). El código se descarga aparte, así que no suma al paquete inicial. Se cierra tras 1 minuto con la pestaña oculta; al volver, o al recuperar internet, se conecta de nuevo y lee todo. Si no logra conectarse (límite de conexiones, rechazo), la página funciona igual que antes, sin avisos: lo intenta dos veces más (a los 20 s y a los 60 s) y después solo al volver a la pestaña o a internet.
    - **Respaldo:** con la pestaña a la vista, todo se vuelve a leer cada 5 minutos aunque no lleguen señales (cubre las promociones que empiezan por horario); al volver a la pestaña después de más de 5 minutos, enseguida. Las promociones que terminan se quitan a su hora, como antes.
    - **Lectura:** las señales seguidas se juntan (unos 2 s más hasta 3 s al azar) y nunca se lee más de una vez cada 10 s; una señal que llega durante una lectura se lee después, nunca se pierde. Solo se lee lo que cambió: productos, promociones (las tres tablas) o categorías. Si la lectura falla, queda lo que se veía, sin aviso ni pantalla vacía. Productos y precios se aplican juntos (si solo cambian productos, con las promociones ya leídas), así que nunca se ve un precio equivocado por un momento. Si nada cambió, no se vuelve a dibujar nada.
    - **En pantalla:** cambian solos precio, nombre, foto, descripción, destacado, categoría, disponibilidad, kits, combos y rebajas en inicio, catálogo, búsqueda y sugerencias del buscador, promociones, finder, producto y carrito. Se conservan filtros, orden, posición, sabor elegido, cantidad, paneles abiertos y texto escrito; ninguna foto se vuelve a descargar.
        - **Catálogo y búsqueda:** lo que se ve mantiene su orden (un precio nuevo no lo hace saltar). Un producto nuevo aparece en su lugar. Un modelo que se agota queda en su sitio con "Agotado por ahora" hasta que el cliente cambia de categoría, filtro, orden o búsqueda; el conteo dice lo disponible. La tarjeta que está arriba en la pantalla no se mueve aunque cambie la altura de las de encima.
        - **Producto:** si se agota el sabor elegido, aparece el aviso que ya existía, no deja agregarlo y ofrece los demás. Si ese sabor se desactiva, se elige otro y se avisa "{sabor} ya no está disponible. Te mostramos otra opción." ("{flavor} is no longer available. Here is another option."). Si se desactiva todo el producto, se muestra "Este producto no está disponible". Si cambia el nombre, la dirección se corrige sola.
        - **Carrito:** el total se actualiza solo y salen los avisos que ya existían ("Terminó la promoción…", "Los precios cambiaron…", agotado, cantidad reducida), solo si el cambio afecta al total o a lo que el cliente tiene. Un envío en curso no se interrumpe: su propia comprobación compara una sola vez.
        - Los avisos se anuncian sin interrumpir (`role="status"`). Nunca "se actualizó la página".
    - **Fotos:** revisado solo leyendo la base: las 322 fotos tienen una marca de tiempo única en el nombre del archivo, así que una foto cambiada en la app llega con otra dirección. Además Storage responde `Cache-Control: no-cache` con ETag, así que el navegador las vuelve a validar. No hace falta nada más.
    - **Medición (390 px, CPU 4× más lenta, red de 12 Mbps, 6 cargas de cada versión, mediana):** primer dibujo 652 ms en las dos versiones; elemento más grande 2292 ms (antes 2672); categorías con foto 2240 ms (antes 2617). Paquete inicial 677,40 kB (antes 676,07 kB). Después de mostrar la página se descargan 9,7 kB de JavaScript más. Cada relectura transfiere, comprimido: productos unos 24 kB, promociones unos 4 kB (tres consultas) y categorías 1 kB; todo junto, unos 29 kB.
86. **Fotos que se quedaban en blanco y marca de agua (31 dic 2026):**
    - **Causa:** Chromium (Chrome y Edge) a veces guarda vacía (transparente) la imagen ya decodificada de una dirección. Pasa aunque el archivo llegó completo (200, todos los bytes, el mismo archivo se decodifica bien aparte) y aunque la foto avisó que cargó. Todas las veces que esa dirección aparece en la página quedan vacías (por eso el Kit Life Pod Eco III faltaba en la categoría, en Destacados y en su página), y volver a ponerla no la arregla; solo una dirección distinta. Pasaba también en main, sin las relecturas en vivo. Se reprodujo solo con HTTP/3 (QUIC), el protocolo con que Storage entrega las fotos: con QUIC desactivado, 0 fotos vacías en 70 cargas.
    - **Revisado y descartado:** `loading="lazy"` (las fotos de la portada no son lazy y también fallaban), `decoding`, `fetchpriority`, el evento `load` antes de escucharlo (la foto estaba completa, con su tamaño), cambios de dirección mientras carga, descargas a medias y las relecturas en vivo.
    - **Antes (main, inicio en 1920, sin caché, HTTP/3, revisando los píxeles en pantalla):** Chrome, 19 fotos vacías en 13 de 100 cargas; Edge, 15 fotos vacías en 7 de 105 cargas. Navegando entre 7 páginas y bajando: Chrome, 14 fotos vacías en 28 páginas; Edge con caché y bajando rápido, 1.
    - **Después:** Chrome y Edge, 0 fotos vacías en 60 cargas del inicio y en las mismas navegaciones; no hizo falta ningún reintento. No está probado por qué ya no ocurre; lo más probable es que la foto no se dibuje hasta haberse cargado y decodificado entera. El reintento queda como protección.
    - **Un solo componente para todas las fotos** (`app-photo`): tarjetas, categorías, portada, franja, promociones, Life Pod, resultados, buscador, finder, carrito, página de producto y guías.
        - Mientras carga se ve la tarjeta de color, a partir de los 150 ms (una foto que ya estaba en el navegador aparece al instante, sin la tarjeta ni el fundido). La foto aparece con un fundido de 0,2 s y la tarjeta se quita detrás, así que no asoman esquinas oscuras.
        - La foto se pide con CORS, para poder revisar sus píxeles: una foto vacía cuenta como fallida.
        - Si falla, o no aparece en 6 s, se pide una vez más con otra dirección (`?retry=`). Si tampoco aparece, queda la tarjeta de color con el nombre (o, en miniaturas, solo el color). Nunca un cuadro vacío. En la portada, un sabor cuya foto no aparece se quita, sin dejar hueco.
        - Una foto cambiada desde la app deja la anterior en pantalla hasta que la nueva carga.
    - **Marca de agua:** el logo en una sola tinta gris con un borde claro fino (`assets/images/watermark.webp`, 440 × 152, 7,8 KB), centrado sobre la foto y con un ancho del 55 % de su lado más corto. Se pone al mostrar la foto (el archivo no se modifica) y aparece solo cuando ya cargó.
        - Opacidad 15 % y tamaño 55 %: `--dk-mark-opacity` y `--dk-mark-size` en `tokens.scss`, el único lugar.
        - No va en fotos de menos de 120 px (franja, Life Pod del inicio, kits, resultados, buscador, finder, carrito, tabla de Life Pod), ni en las tarjetas de color, el mapa o el logo.
        - No va en la portada del inicio (los cinco cartuchos), en ningún tamaño: ahí no se veía estética (9.87).
        - No bloquea toques ni enlaces, y los lectores de pantalla la ignoran.
    - **Velocidad del inicio (390 px, CPU 4× más lenta, red de 12 Mbps, 12 cargas de cada versión, mediana):** primer dibujo 682 ms (antes 662, dentro de la variación entre cargas: 628–920 contra 648–836), elemento más grande 2260 ms (antes 2312), 7 fotos de categoría a la vista 2649 ms (antes 2624). JavaScript inicial 677,87 kB (antes 677,40 kB). Las actualizaciones en vivo (9.85) siguen igual.
87. **Portada sin marca de agua:** la portada del inicio (los cinco cartuchos) ya no lleva marca de agua, en ningún tamaño. La carga, el reintento, la detección de fotos vacías y el quitar un sabor cuya foto no aparece siguen igual. Las demás fotos llevan la marca como en 9.86.
