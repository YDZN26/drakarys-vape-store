-- Migration: Add generated "disponible" column for catalog sort grouping
-- Date: 2026-08-30
-- Purpose: Allow the web catalog to sort "available first, then unavailable"
--          as the PRIMARY sort key for every sort option (alphabetical,
--          price, newest, etc.), with the secondary key applied within
--          each group. PostgREST/.order() only accepts real columns, not
--          computed boolean expressions, so this materializes the boolean
--          as an actual generated column.
-- Safety: fully additive, no existing column/table touched. GENERATED
--         ALWAYS AS ... STORED recalculates automatically on every stock
--         change — no trigger to maintain, cannot desync.

ALTER TABLE public.producto
  ADD COLUMN disponible boolean GENERATED ALWAYS AS (stock > 0) STORED;

CREATE INDEX IF NOT EXISTS idx_producto_disponible ON public.producto (disponible);
