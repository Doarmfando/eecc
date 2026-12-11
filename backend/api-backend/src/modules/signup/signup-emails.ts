import type { MailMessage } from '../mail/mail.service';

const MARCA = 'ATLAS Estados de Cuenta';

/**
 * Correos del registro (ADR-0024). Sin datos que haya escrito la persona —ni su
 * nombre—, para que nadie pueda usar el registro para mandar texto propio a un
 * buzón ajeno: solo el código, que genera el servidor.
 */
export function correoDeCodigo(to: string, codigo: string, minutos: number): MailMessage {
  const asunto = `${codigo} es tu código para crear tu cuenta en ${MARCA}`;
  const texto = [
    `Tu código para crear tu cuenta en ${MARCA} es: ${codigo}`,
    '',
    `Escríbelo en la ventana donde te registraste. Vence en ${String(minutos)} minutos.`,
    '',
    'Si no fuiste tú, ignora este correo: sin el código no se crea ninguna cuenta.',
  ].join('\n');
  const html = plantilla(`
    <p style="margin:0 0 16px">Tu código para crear tu cuenta en <strong>${MARCA}</strong> es:</p>
    <p style="margin:0 0 16px;font-size:32px;font-weight:700;letter-spacing:8px;color:#0f172a">${codigo}</p>
    <p style="margin:0 0 16px">Escríbelo en la ventana donde te registraste. Vence en ${String(minutos)} minutos.</p>
    <p style="margin:0;color:#64748b;font-size:13px">Si no fuiste tú, ignora este correo: sin el código no se crea ninguna cuenta.</p>
  `);
  return { to, subject: asunto, text: texto, html };
}

/**
 * Para un correo que ya tiene cuenta: en vez del código, cómo entrar. La API
 * responde igual que con un correo nuevo, así que solo lo sabe quien lee el buzón.
 */
export function correoDeCuentaExistente(to: string): MailMessage {
  const asunto = `Ya tienes una cuenta en ${MARCA}`;
  const texto = [
    `Alguien intentó crear una cuenta en ${MARCA} con este correo, pero ya tienes una`,
    '(con este correo o con una variante suya, como nombre+algo@...).',
    '',
    'Entra con tu correo y tu contraseña. Si no la recuerdas, pide a un administrador que te asigne una nueva.',
    '',
    'Si no fuiste tú, ignora este correo: tu cuenta no cambió.',
  ].join('\n');
  const html = plantilla(`
    <p style="margin:0 0 16px">Alguien intentó crear una cuenta en <strong>${MARCA}</strong> con este correo, pero ya tienes una (con este correo o con una variante suya, como nombre+algo@…).</p>
    <p style="margin:0 0 16px">Entra con tu correo y tu contraseña. Si no la recuerdas, pide a un administrador que te asigne una nueva.</p>
    <p style="margin:0;color:#64748b;font-size:13px">Si no fuiste tú, ignora este correo: tu cuenta no cambió.</p>
  `);
  return { to, subject: asunto, text: texto, html };
}

function plantilla(cuerpo: string): string {
  return `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#0f172a">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px;padding:28px">
    <p style="margin:0 0 20px;font-size:14px;font-weight:700;color:#334155">${MARCA}</p>
    ${cuerpo}
  </div>
</body></html>`;
}
