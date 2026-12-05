import { NodeEnvironment } from '../../config/app-config';

/**
 * ¿Se publica la documentación interactiva de la API (Swagger, en `/docs`)?
 *
 * Solo fuera de producción. Swagger enumera todas las rutas, sus parámetros y sus
 * respuestas, y en producción no lo necesita nadie: es un mapa gratuito para quien
 * busque por dónde entrar. En desarrollo y en las pruebas sigue disponible.
 *
 * En producción `/docs` responde 404 en JSON, como cualquier ruta del servidor que
 * no existe: el respaldo del frontend nunca entrega la página en `/docs`.
 */
export function publicarDocumentacionDeLaApi(entorno: NodeEnvironment): boolean {
  return entorno !== NodeEnvironment.Production;
}
