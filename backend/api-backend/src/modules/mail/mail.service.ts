import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { NodeEnvironment, type AppConfig } from '../../config/app-config';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

const RESEND_URL = 'https://api.resend.com/emails';
const TIEMPO_MAXIMO_MS = 10_000;

/**
 * Envía los correos del registro (ADR-0024) por la API HTTP de Resend, sin otra
 * librería. Al proveedor solo le llegan el destinatario y el texto del correo:
 * nunca documentos ni datos financieros.
 *
 * Sin `RESEND_API_KEY`, fuera de producción el correo se escribe en la consola
 * para poder probar el registro en local; en producción no hay envío posible y
 * el registro se anuncia apagado (`isConfigured`).
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);

  constructor(private readonly config: ConfigService<AppConfig, true>) {}

  /**
   * Si hay con qué entregar un correo de verdad. En producción no vale el
   * remitente de prueba de Resend (`@resend.dev`): solo entrega al dueño de la
   * cuenta de Resend, así que el registro se anunciaría abierto y fallaría para
   * todos los demás. Hasta verificar un dominio propio, el registro queda cerrado.
   */
  isConfigured(): boolean {
    if (this.clave() === '' || this.remitente() === '') return false;
    return !(this.esProduccion() && esRemitenteDePrueba(this.remitente()));
  }

  /** Si se puede usar: con proveedor, o en local escribiéndolo en la consola. */
  canDeliver(): boolean {
    return this.isConfigured() || !this.esProduccion();
  }

  async send(message: MailMessage): Promise<void> {
    if (!this.isConfigured()) {
      if (this.esProduccion()) {
        throw new ServiceUnavailableException({ code: 'EMAIL_NOT_CONFIGURED' });
      }
      // Solo en desarrollo y pruebas: así se ve el código sin un buzón real.
      this.logger.log(`[sin proveedor de correo] ${message.subject}\n${message.text}`);
      return;
    }

    let respuesta: Response;
    try {
      respuesta = await fetch(RESEND_URL, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${this.clave()}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          from: this.remitente(),
          to: [message.to],
          subject: message.subject,
          text: message.text,
          html: message.html,
        }),
        signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
      });
    } catch {
      this.logger.error(`no se pudo contactar al proveedor de correo ${dominioDe(message.to)}`);
      throw new ServiceUnavailableException({ code: 'EMAIL_SEND_FAILED' });
    }
    if (!respuesta.ok) {
      // Ni el destinatario completo ni el cuerpo de la respuesta: solo el estado.
      this.logger.error(
        `el proveedor de correo rechazó el envío status=${String(respuesta.status)} ${dominioDe(message.to)}`,
      );
      throw new ServiceUnavailableException({ code: 'EMAIL_SEND_FAILED' });
    }
  }

  private clave(): string {
    return this.config.get('RESEND_API_KEY', { infer: true }).trim();
  }

  private remitente(): string {
    return this.config.get('EMAIL_FROM', { infer: true }).trim();
  }

  private esProduccion(): boolean {
    return this.config.get('NODE_ENV', { infer: true }) === NodeEnvironment.Production;
  }
}

/** `onboarding@resend.dev` o `ATLAS <onboarding@resend.dev>`. */
function esRemitenteDePrueba(remitente: string): boolean {
  return /@resend\.dev>?$/i.test(remitente);
}

function dominioDe(email: string): string {
  return `dominio=${email.slice(email.lastIndexOf('@'))}`;
}
