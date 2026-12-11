-- ATLAS Personal se ofrece (pedido del 2026-12-11): S/ 19.90 al mes, 50 páginas por
-- mes, con Historial, Centro Financiero y Calendario. Se creó retirado en
-- `20261126142345_catalogo_comercial`, y por eso «Planes y precios» decía
-- «Próximamente».
--
-- Solo lo hace visible y asignable: nadie cambia de membresía ni de saldo. Pasar a
-- quienes hoy tienen Básica o Especial y retirar esos planes sigue siendo el corte
-- `migrate-personal --apply` (etapa 6), que necesita una autorización aparte.
--
-- Idempotente: volver a correrla no cambia nada.
UPDATE "membership_plans"
SET "is_active" = true, "updated_at" = CURRENT_TIMESTAMP
WHERE "code" = 'PERSONAL' AND "is_active" = false;
