# Spec 09 · Cómo calcula los precios la app de ventas

> Fecha: 23 dic 2026, actualizado el 24 dic 2026 con la Spec 25 de la app (precio por producto y combos). Fuente: `origin/main` de la copia local de la app de ventas, después de un `git fetch` en cada fecha. Últimos commits leídos: `5a85d93` (motor) y `49ec21b` (Spec 25).
> Solo lectura: no se hizo pull, checkout ni merge, y no se cambió ningún archivo de la app.
> Este repositorio es público: aquí se describen las reglas en palabras, sin copiar código de la app.

## 1. Dónde está la lógica

| Archivo (en la app) | Qué hace |
|---|---|
| `src/app/page/promociones/promociones-motor.ts` | **Motor de precios.** Funciones puras, sin Angular. Las usan el carrito del celular (Nueva venta y Cobro) y el panel de escritorio. |
| ↳ `calcularVenta` | Recibe el carrito y las promociones. Arma los kits, aplica los precios rebajados y devuelve kits, líneas sueltas, total, precio normal y ahorro. |
| ↳ `precioBaseDe` | Precio de un producto suelto: el normal o el rebajado vigente más bajo. |
| ↳ `armarKit` (interna) | Intenta llenar los grupos de un kit con lo que queda en el carrito. |
| ↳ `repartir` | Reparte el precio del kit entre sus unidades, para guardar cada línea de la venta. |
| ↳ `cambiosDePrecio` | Compara dos cálculos para el aviso de "la promoción venció". |
| ↳ `lineasParaGuardar` | Convierte el resultado en las filas que se guardan en la base. |
| `src/app/page/promociones/promociones.ts` | Modelo `Promocion` y funciones auxiliares: `estadoDe` (vigente, programada, vencida o apagada), `precioRebajado`, `redondear`, `textoPorcentaje`, y fechas en hora de Bolivia. |
| `src/app/page/promociones/promociones-datos.service.ts` | Lee `promocion`, `promocion_grupo` (ordenados por `orden`) y `promocion_producto`, y arma los grupos de cada kit. |
| `src/app/page/nueva-venta/venta-en-curso.service.ts`, `nueva-venta.page.ts`, `cobro/cobro-base.ts` | Llaman al motor. Agregan lo que la web no tiene: precio a mano, rebaja del empleado y "Quitar kit". |
| `src/app/page/promociones/promociones-motor.spec.ts` | Pruebas del motor (sección 4). |

## 2. Reglas exactas

**Promociones que cuentan**
- Solo las vigentes: activas, con inicio ya pasado y sin fin o con fin todavía no alcanzado.
- Las fechas de la base están en UTC. La app las interpreta como UTC.
- La web ya recibe solo las vigentes, por la política de la base. Igual conviene volver a comprobar el estado en el navegador, con la hora actual.

**Redondeo**
- Todo se redondea a centavos: se multiplica por 100, se redondea al entero más cercano y se divide entre 100.
- Para decidir si un precio es "más bajo" o si un kit "ahorra", la diferencia tiene que superar medio centavo (Bs 0,005).

**Precio rebajado (promoción de tipo `precio`)**
- **Descuento de cada producto (Spec 25):** `promocion.modo` y `valor` son el descuento **general** y pueden ser nulos. Cada fila de `promocion_producto` puede traer su propio `modo` (`fijo` o `porcentaje`) y `valor`. Si lo trae, manda sobre el general. Si no trae ninguno y tampoco hay general, ese producto no tiene descuento en esa promoción.
- La app solo toma un descuento propio si `modo` es `fijo` o `porcentaje` y `valor` es mayor que 0.
- `porcentaje`: precio normal × (1 − valor / 100), redondeado a centavos.
- `fijo`: el valor, redondeado a centavos.
- Solo se aplica si el resultado es mayor que 0 y más bajo que el precio actual del producto.
- **Varios rebajados para el mismo producto:** gana el más bajo.
- **Empate exacto:** se queda el primero de la lista. La app lee las promociones ordenadas por `promocion_id` de mayor a menor, así que en la práctica gana la más nueva. El precio es el mismo; solo cambia el nombre que se muestra.

**Kits (promoción de tipo `kit`) y combos (tipo `combo`, Spec 25)**
- Se consideran los kits vigentes con precio de kit mayor que 0 y al menos un grupo, y los combos vigentes con al menos un grupo. **Kits y combos van en la misma lista**, ordenados por `promocion_id` de menor a mayor, y compiten en el mismo ciclo.
- Los grupos de un combo se llenan igual que los de un kit.
- Para llenar un kit se recorren sus grupos **en el orden del campo `orden`**.
  - En cada grupo se eligen primero las unidades con **mayor precio base**, es decir, el precio ya rebajado si lo tiene, porque así ahorra más el cliente.
  - Si dos productos empatan en precio, va primero el de `producto_id` menor.
  - Si a algún grupo le faltan unidades, el kit no se arma.
- **Ahorro de un kit** = suma de los precios base de las unidades elegidas − precio del kit. Un kit solo se arma si ahorra más de medio centavo.
- **Precio de un combo armado.** Siempre se calcula sobre el **precio normal** de cada unidad, nunca sobre el rebajado: las promociones no se suman.
  - `monto`: total = suma de precios normales − valor. Se reparte en proporción al precio normal, a centavos, con la diferencia en la última unidad.
  - `porcentaje`: cada unidad = normal × (1 − valor / 100), a centavos.
  - `producto`: las unidades de un grupo con `modo` y `valor` en `promocion_grupo` pasan al valor fijo o a normal × (1 − valor / 100), nunca por encima del normal. Las de los demás grupos quedan al normal.
  - Si el modo no es ninguno de esos, el valor no sirve (monto ≤ 0, porcentaje fuera de 0–100) o alguna unidad quedaría en 0 o menos, el combo no se arma.
  - **Ahorro de un combo** = suma de los precios base de sus unidades − total del combo. Como el de un kit, tiene que superar medio centavo. Así, un combo solo se arma si queda más barato que los precios rebajados.
- **Kit contra combo:** gana el que más ahorra en esa vuelta. Si empatan, el de `promocion_id` menor, sea kit o combo.
- **Kits repetidos:** el motor repite un ciclo. En cada vuelta prueba todos los kits con las unidades que quedan, arma **el que más ahorra** y descuenta esas unidades. Termina cuando ningún kit ahorra. Así, 2 baterías + 2 cartuchos dan dos kits.
- **Numeración de los kits:** un solo contador para todo el carrito, en el orden en que se arman los kits: 1, 2, 3... aunque sean de promociones distintas. Por ejemplo, cuatro kits Eco II y dos Eco III se numeran del 1 al 6, no 1–4 y 1–2. Se comprobó al comparar con el motor de la app (24 dic 2026).
- **Empate entre kits:** si dos kits ahorran lo mismo, gana el de `promocion_id` menor. Uno nuevo tiene que ahorrar más de medio centavo para reemplazar al elegido.
- **Producto que sirve para dos promociones:**
  - *Rebajado y kit:* el kit se compara con el precio ya rebajado y solo se arma si aún sale más barato. Las unidades que entran al kit pagan el precio del kit y pierden el rebajado. Las que quedan fuera conservan el rebajado.
  - *Dos kits:* se resuelve vuelta por vuelta con la regla de "el que más ahorra". Es un criterio que se decide en cada paso, no una búsqueda de la mejor combinación posible. La web tiene que hacer exactamente lo mismo para dar el mismo total, aunque en algún caso raro exista una combinación más barata.
  - *Dos rebajados:* el más bajo, como arriba.
- **Lo que queda fuera de los kits y combos** se cobra al precio base: normal o rebajado.
- **Tipos o modos desconocidos:** la app solo arma `kit` y `combo`, y solo rebaja con `precio`. Cualquier otro tipo no cambia ningún precio. La web hace lo mismo: al leer, deja fuera los tipos que no conoce, y un modo que no corresponde a su tipo se lee como vacío.

**Totales**
- **Total** = suma de lo que se cobra por línea.
- **Precio normal** = suma de los precios de lista.
- **Ahorro por promoción** = precio normal − precio con promoción.
- El precio del kit se reparte entre sus unidades de forma proporcional a su precio base, redondeado a centavos. La diferencia queda en la última unidad y ninguna unidad supera su precio base. La web solo necesita esto si muestra el precio de cada unidad dentro de un kit. Para el mensaje de WhatsApp basta con el total y el descuento de cada kit.

**Lo que la web no usa:** precio a mano, rebaja del empleado sobre un kit, "Quitar kit" y edición de ventas guardadas.

**Combos en pantalla y en la venta (Spec 25):** el combo se guarda y se muestra igual que un kit: `promocion_id`, `precio_promo` de cada unidad y número de kit compartido con los kits de la venta. En la web va como un kit más en el carrito y en el mensaje: `*Descuento [nombre]:* Bs. X`.

## 3. Diferencias que la web tiene que respetar

- La regla de 4.5 de la spec, "entre kit y precio rebajado gana lo más barato", en la app funciona así: **el kit se arma sobre el precio rebajado solo si todavía ahorra**. Escrito de esa forma no hay ambigüedad.
- La lectura de grupos tiene que respetar `promocion_grupo.orden` y la elección de unidades dentro de cada grupo, porque cambian qué productos entran al kit cuando los precios son distintos.
- La app lee `creado_por` de `promocion`, pero `anon` no puede verlo. La web no lo necesita.
- La web lee `modo` y `valor` de `promocion_grupo` y de `promocion_producto`. `anon` ya puede leerlos.
- El reparto del precio de un kit entre sus unidades puede diferir en un centavo entre unidades de la app y la web cuando hay que bajar una unidad a su tope. El total del kit y del carrito no cambia, y la web solo muestra totales.

## 4. Pruebas que ya tiene la app

`promociones-motor.spec.ts` tiene 20 casos. Resumidos:

1. Una batería y un cartucho arman el kit de Bs 335, repartido 167,50 + 167,50.
2. Kit más un producto con −10 %: total Bs 591,50 y ahorro Bs 63,50.
3. Dos baterías y un cartucho: un kit y una batería suelta.
4. Dos baterías y dos cartuchos: dos kits, numerados 1 y 2.
5. En cada grupo entra la unidad de mayor precio base.
6. No se arma el kit si el precio rebajado ya es más barato.
7. El kit se arma sobre el precio rebajado si igual ahorra.
8. Entre dos kits que compiten, gana el que más ahorra.
9. Entre dos rebajados, gana el más bajo.
10. Se ignoran las promociones apagadas, programadas y vencidas.
11. El reparto redondea a centavos y la diferencia va a la última unidad.
12. El reparto nunca deja una unidad por encima de su precio base.
13. Rebaja de Bs 10 sobre un kit (solo app).
14. Precio a mano en un producto rebajado (solo app).
15. "Quitar kit" (solo app).
16. a 19. Edición de ventas guardadas (solo app).
20. `cambiosDePrecio`: qué productos cambian cuando vence una promoción.

Para la fase 2 conviene repetir en la web los casos 1 a 12 y 20, con las mismas cifras, además de los 7 de la spec.

## 5. Los 7 totales de la spec (4.5)

Se ejecutó el motor de la app (copiado temporalmente fuera de los dos repositorios) con datos reales leídos de Supabase en modo de solo lectura, igual que lo hace la página. Fecha: 23 dic 2026.

| Carrito | Esperado | Motor de la app | ¿Coincide? |
|---|---|---|---|
| 1 batería Eco II + 1 cartucho Eco II | Bs. 335 | Bs. 335 (kit Eco II) | Sí |
| 1 batería Eco II + 2 cartuchos Eco II | Bs. 520 | Bs. 520 (kit + cartucho suelto) | Sí |
| 2 baterías Eco II + 2 cartuchos Eco II | Bs. 670 | Bs. 670 (dos kits) | Sí |
| 3 cartuchos Eco II | Bs. 555 | Bs. 555 (sin kit) | Sí |
| 1 batería Eco III con adaptador + 1 cartucho Eco III | Bs. 435 | Bs. 435 (kit Eco III) | Sí |
| 1 batería Eco III con adaptador + 1 cartucho Eco II | Bs. 420 | Bs. 420 (sin kit) | Sí |
| 1 Kit Life Pod Eco III sellado | Bs. 405 | Bs. 405 (producto, no promoción) | Sí |

**Los 7 coinciden.**

## 6. Hallazgos en los datos, para Daniel

1. **Corregido por Daniel el 23 dic 2026:** el kit Eco III ahora incluye Mango Ice (#696) y Mango Melon (#594), con 19 cartuchos en el grupo. Solo queda fuera #622 `Cartucho Life Pod Eco III Recargable`, a propósito.
2. **Corregido por Daniel el 23 dic 2026:** la promoción #8 se llama "Life Pod Kit Eco III + Adaptador Eco II", igual que el producto.
3. **Pendiente menor:** los nombres de los grupos dicen "Bateria", sin tilde, en los dos kits. Solo importa si la web muestra los nombres de los grupos. Si los muestra, conviene corregirlos en la app.
4. Después de las dos correcciones se volvieron a calcular los 7 totales de la sección 5 y siguen coincidiendo.
5. Las dos promociones vigentes son kits. No hay precios rebajados vigentes, así que la parte de rebajados solo se puede probar con datos de prueba en las pruebas automáticas, nunca en la base.

## 7. Comparación con el motor de la app después de la Spec 25 (24 dic 2026)

Se ejecutó el motor de `origin/main` (`5a85d93`), copiado temporalmente fuera de los dos repositorios, contra el motor y la lectura de la web. La carpeta temporal se borró al terminar.

- **Por semilla:** 2.000 carritos con las promociones reales, leídas de Supabase en modo de solo lectura, y 2.000 carritos con promociones inventadas en memoria. Las inventadas cambian cada 50 carritos.
- **Qué cubren las inventadas:**
  - precio propio y descuento general nulo;
  - los tres modos de combo, con grupos que bajan a precio fijo o con porcentaje;
  - grupos de 2 unidades y precios con centavos;
  - promociones vencidas y un modo desconocido;
  - un "gemelo" para forzar empates;
  - kits, combos y rebajas que comparten productos.
- **Qué se compara:** el total; cada kit y combo, con su tipo, promoción, número y precio; y cada línea suelta, con su cantidad, precio y promoción.
- **Semillas 20261224 y 7: 0 diferencias** con las promociones reales y con las inventadas.
- **Prueba de la comparación:** con errores puestos a propósito en una copia de la web, la comparación sí encontró diferencias (2 y 120).

Los totales pedidos (Life Pod One 290, SK 175, Morfbar 150, Maxbar 199, combo Nord 390 / 815 / 780, los 7 de la spec, kit Eco I 265, Waka Creator 285 y Cristal 310) son pruebas automáticas en `pricing-engine-combos.spec.ts`.
