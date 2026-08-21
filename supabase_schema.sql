-- =============================================
-- SISTEMA DE ENCUESTA — MEDICIÓN DE GOBERNANZA
-- GAD Oruro — Script SQL para Supabase
-- VERSIÓN SEGURA: usa IF NOT EXISTS / IF EXISTS
-- para evitar errores si ya fue ejecutado antes
-- =============================================

-- 1. Tabla de registros de participantes
CREATE TABLE IF NOT EXISTS registros (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre       TEXT NOT NULL,
  secretaria   TEXT NOT NULL,
  cargo        TEXT,
  created_at   TIMESTAMPTZ DEFAULT now()
);

-- 2. Tabla de respuestas de encuesta
CREATE TABLE IF NOT EXISTS respuestas (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registro_id       UUID REFERENCES registros(id) ON DELETE CASCADE,
  -- Transparencia
  q1  SMALLINT CHECK (q1  BETWEEN 1 AND 3),
  q2  SMALLINT CHECK (q2  BETWEEN 1 AND 3),
  q3  SMALLINT CHECK (q3  BETWEEN 1 AND 3),
  -- Rendición de cuentas
  q4  SMALLINT CHECK (q4  BETWEEN 1 AND 3),
  q5  SMALLINT CHECK (q5  BETWEEN 1 AND 3),
  q6  SMALLINT CHECK (q6  BETWEEN 1 AND 3),
  -- Participación ciudadana
  q7  SMALLINT CHECK (q7  BETWEEN 1 AND 3),
  q8  SMALLINT CHECK (q8  BETWEEN 1 AND 3),
  q9  SMALLINT CHECK (q9  BETWEEN 1 AND 3),
  -- Planificación
  q10 SMALLINT CHECK (q10 BETWEEN 1 AND 3),
  q11 SMALLINT CHECK (q11 BETWEEN 1 AND 3),
  q12 SMALLINT CHECK (q12 BETWEEN 1 AND 3),
  -- Resultado
  puntaje_total     SMALLINT,
  nivel_gobernanza  TEXT CHECK (nivel_gobernanza IN ('Alta','Media','Baja')),
  created_at        TIMESTAMPTZ DEFAULT now()
);

-- 3. Tabla de respuestas Cuadro 25 (Educación)
CREATE TABLE IF NOT EXISTS respuestas_educacion (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registro_id       UUID REFERENCES registros(id) ON DELETE CASCADE,
  q1  SMALLINT CHECK (q1  BETWEEN 1 AND 3),
  q2  SMALLINT CHECK (q2  BETWEEN 1 AND 3),
  created_at        TIMESTAMPTZ DEFAULT now()
);

-- 4. Tabla de respuestas Cuadro 29 (Deportes)
CREATE TABLE IF NOT EXISTS respuestas_deportes (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registro_id       UUID REFERENCES registros(id) ON DELETE CASCADE,
  q1  SMALLINT CHECK (q1  BETWEEN 1 AND 3),
  q2  SMALLINT CHECK (q2  BETWEEN 1 AND 3),
  q3  SMALLINT CHECK (q3  BETWEEN 1 AND 3),
  q4  SMALLINT CHECK (q4  BETWEEN 1 AND 3),
  created_at        TIMESTAMPTZ DEFAULT now()
);

-- 5. Tabla de respuestas Cuadro 39 (Cultura)
CREATE TABLE IF NOT EXISTS respuestas_cultura (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  registro_id       UUID REFERENCES registros(id) ON DELETE CASCADE,
  saberes_texto     TEXT,
  saberes_pot       TEXT CHECK (saberes_pot IN ('Bajo','Medio','Alto')),
  costumbres_texto  TEXT,
  costumbres_pot    TEXT CHECK (costumbres_pot IN ('Bajo','Medio','Alto')),
  created_at        TIMESTAMPTZ DEFAULT now()
);

-- =============================================
-- ROW LEVEL SECURITY (RLS)
-- =============================================
ALTER TABLE registros  ENABLE ROW LEVEL SECURITY;
ALTER TABLE respuestas ENABLE ROW LEVEL SECURITY;
ALTER TABLE respuestas_educacion ENABLE ROW LEVEL SECURITY;
ALTER TABLE respuestas_deportes ENABLE ROW LEVEL SECURITY;
ALTER TABLE respuestas_cultura ENABLE ROW LEVEL SECURITY;

-- Eliminar políticas previas si existen (evita el error 42710)
DROP POLICY IF EXISTS anon_insert_registros  ON registros;
DROP POLICY IF EXISTS anon_insert_respuestas ON respuestas;
DROP POLICY IF EXISTS auth_select_registros  ON registros;
DROP POLICY IF EXISTS auth_select_respuestas ON respuestas;
DROP POLICY IF EXISTS anon_delete_respuestas ON respuestas;

DROP POLICY IF EXISTS anon_insert_educacion ON respuestas_educacion;
DROP POLICY IF EXISTS anon_insert_deportes ON respuestas_deportes;
DROP POLICY IF EXISTS anon_insert_cultura ON respuestas_cultura;
DROP POLICY IF EXISTS auth_select_educacion ON respuestas_educacion;
DROP POLICY IF EXISTS auth_select_deportes ON respuestas_deportes;
DROP POLICY IF EXISTS auth_select_cultura ON respuestas_cultura;

-- Cualquier persona puede insertar (encuesta pública)
CREATE POLICY anon_insert_registros
  ON registros FOR INSERT
  WITH CHECK (true);

CREATE POLICY anon_insert_respuestas
  ON respuestas FOR INSERT
  WITH CHECK (true);

CREATE POLICY anon_insert_educacion ON respuestas_educacion FOR INSERT WITH CHECK (true);
CREATE POLICY anon_insert_deportes ON respuestas_deportes FOR INSERT WITH CHECK (true);
CREATE POLICY anon_insert_cultura ON respuestas_cultura FOR INSERT WITH CHECK (true);

-- Política para permitir eliminar registros desde el panel admin
CREATE POLICY anon_delete_respuestas
  ON respuestas FOR DELETE
  USING (true);

-- Solo usuarios autenticados pueden leer
CREATE POLICY auth_select_registros
  ON registros FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY auth_select_respuestas
  ON respuestas FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY auth_select_educacion ON respuestas_educacion FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY auth_select_deportes ON respuestas_deportes FOR SELECT USING (auth.role() = 'authenticated');
CREATE POLICY auth_select_cultura ON respuestas_cultura FOR SELECT USING (auth.role() = 'authenticated');

-- =============================================
-- HABILITAR REALTIME  
-- =============================================
-- Envolvemos en un bloque DO para que no falle si la tabla ya está en la publicación (Error 42710)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE respuestas;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE registros;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE respuestas_educacion;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE respuestas_deportes;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE respuestas_cultura;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- =============================================
-- Vista para el panel admin (JOIN de tablas)
-- =============================================
DROP VIEW IF EXISTS vista_resultados;

CREATE VIEW vista_resultados AS
  SELECT
    r.id,
    reg.nombre,
    reg.secretaria,
    reg.cargo,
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

-- =============================================
-- FUNCIÓN RPC PARA ELIMINAR REGISTROS
-- =============================================
-- Esta función tiene privilegios de administrador (SECURITY DEFINER)
-- y permite eliminar limpiamente el registro y su respuesta asociada.
CREATE OR REPLACE FUNCTION delete_respuesta_admin(p_id UUID)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  -- Borramos el "registro" padre. 
  -- Como las respuestas tienen ON DELETE CASCADE, también se borrará la respuesta automáticamente.
  DELETE FROM registros WHERE id = (SELECT registro_id FROM respuestas WHERE id = p_id);
END;
$$;

-- =============================================
-- ⚠️ ADVERTENCIA DE SEGURIDAD (VERCEL DEPLOY)
-- =============================================
-- Actualmente el panel Admin se conecta usando la llave "anon".
-- Dar acceso a "anon" a esta vista significa que CUALQUIER PERSONA 
-- que descubra la URL de Supabase puede leer los resultados sin contraseña.
-- 
-- PARA PRODUCCIÓN (VERCEL):
-- 1. Elimina (REVOKE) los permisos a 'anon' abajo.
-- 2. Configura Supabase Auth (Email/Contraseña) en tu proyecto.
-- 3. Modifica admin.js para iniciar sesión con supabase.auth.signInWithPassword.
-- =============================================
GRANT SELECT ON vista_resultados TO anon; -- ⚠️ PELIGRO EN PRODUCCIÓN
GRANT SELECT ON vista_resultados TO authenticated;
