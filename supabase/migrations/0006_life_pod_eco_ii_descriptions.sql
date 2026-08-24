-- Migration: Add product descriptions for Life Pod Eco II battery + cartridges
-- Date: 2026-09-04
-- Purpose: Populate descripcion field (currently empty string) for the
--          Life Pod Eco II battery (producto_id 36) and all 36 flavor
--          cartridge variants, so customers see accurate product info
--          on the product detail page.
-- Safety: only updates the descripcion column, only for rows matching
--         these exact product names. Confirmed via SELECT that all 37
--         target rows currently have descripcion = '' (empty, not
--         pre-filled with real content) — nothing gets overwritten.

UPDATE producto
SET descripcion = 'Cartucho prellenado y sellado, compatible con el sistema Life Pod Eco II, con capacidad de hasta 10.000 puffs. Contiene aproximadamente 14 ml de e-líquido con sales de nicotina al 5% (50mg/ml). Incorpora tecnología de doble malla (dual mesh): dos resistencias que se alternan automáticamente cada 10 puffs para mantener un sabor intenso y consistente durante toda la vida útil del cartucho. Construcción sellada con sistema anti-fugas, para un uso seguro y sin derrames. Se activa por inhalación, sin necesidad de botones. Una vez agotado, se reemplaza por un cartucho nuevo — no es rellenable con líquido propio. Compatible exclusivamente con la batería Life Pod Eco II (no incluida — se vende por separado).'
WHERE nombre ILIKE 'Cartucho Life Pod Eco II 10000 Puffs%';

UPDATE producto
SET descripcion = 'Batería recargable para el sistema Life Pod Eco II, con capacidad de 650mAh y carga rápida vía USB-C. Compatible con los cartuchos de 10.000 puffs de la línea Eco II, y retrocompatible con cartuchos anteriores de 8.000 puffs (mediante adaptador). Pantalla/indicador LED de nivel de batería y líquido restante, para un control total del dispositivo. Diseño compacto y ergonómico, ideal para uso diario. No incluye cartucho — se vende por separado.'
WHERE nombre = 'Bateria Life Pod Eco II';
