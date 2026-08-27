-- =============================================
-- SCRIPT DE ACTUALIZACIÓN - MEDICIÓN DE GOBERNANZA
-- =============================================
-- Ejecuta este script en el SQL Editor de Supabase
-- para separar nombres, apellidos e ítem.
-- =============================================

-- 1. Añadir las nuevas columnas a la tabla de registros
ALTER TABLE registros 
ADD COLUMN IF NOT EXISTS apellidos TEXT DEFAULT '-',
ADD COLUMN IF NOT EXISTS numero_item TEXT DEFAULT '-';

-- 2. Renombrar la columna 'nombre' a 'nombres'
ALTER TABLE registros RENAME COLUMN nombre TO nombres;

-- 3. Actualizar la vista de resultados que usa el panel Admin
DROP VIEW IF EXISTS vista_resultados;

CREATE VIEW vista_resultados AS
  SELECT
    r.id,
    reg.nombres,
    reg.apellidos,
    reg.secretaria,
    reg.cargo,
    reg.numero_item,
    r.q1,  r.q2,  r.q3,
    r.q4,  r.q5,  r.q6,
    r.q7,  r.q8,  r.q9,
    r.q10, r.q11, r.q12,
    r.puntaje_total,
    r.nivel_gobernanza,
    r.created_at
  FROM respuestas r
  JOIN registros reg ON reg.id = r.registro_id
  ORDER BY r.created_at DESC;

-- 4. Dar los permisos a la nueva vista
GRANT SELECT ON vista_resultados TO anon;
GRANT SELECT ON vista_resultados TO authenticated;
