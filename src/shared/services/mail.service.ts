import { Resend } from 'resend';
import { envs } from '../../config/envs.js';
import { InternalServerErrorException, Logger } from '@nestjs/common';

const APP_NAME = 'Bus company';

export class MailService {
  private readonly logger = new Logger('Mail Service');
  private readonly resend: Resend = new Resend(envs.resend_api_key);

  async send(
    subject: string,
    toEmails: string[],
    html: string,
    attachments?: { content: Buffer<ArrayBufferLike>; filename: string }[],
  ) {
    const { error } = await this.resend.emails.send({
      from: envs.resend_email,
      to: toEmails,
      subject,
      html,
      attachments,
    });

    if (error) {
      this.logger.error(`Fallo al enviar correo a ${toEmails.join(', ')}: ${error.message}`);
      throw new InternalServerErrorException('Ocurrio un error al enviar el correo electrónico');
    }
  }

  templateHtmlResetPwd(url: string, date: Date = new Date()): string {
    return `
        <!DOCTYPE html>
        <html lang="es">
        <head>
            <meta charset="UTF-8" />
            <meta name="viewport" content="width=device-width, initial-scale=1.0" />
            <meta name="color-scheme" content="light" />
            <title>Restablecer su contraseña</title>
        </head>
        <body style="margin:0; padding:0; background-color:#f4f5f7; font-family:Arial, Helvetica, sans-serif;">
            <!-- Texto de vista previa (se ve en la bandeja de entrada) -->
            <div style="display:none; max-height:0; overflow:hidden; opacity:0;">
            Restablecimiento de contraseña en ${APP_NAME}.
            </div>

            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f4f5f7;">
            <tr>
                <td align="center" style="padding:32px 16px;">

                <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"
                        style="width:100%; max-width:600px; background-color:#ffffff; border-radius:8px; overflow:hidden;">

                    <!-- Encabezado -->
                    <tr>
                    <td align="center" style="background-color:#1f2937; padding:24px;">
                        <span style="font-size:22px; font-weight:bold; color:#ffffff;">${APP_NAME}</span>
                    </td>
                    </tr>

                    <!-- Contenido -->
                    <tr>
                    <td style="padding:32px 32px 8px 32px; color:#111827;">
                        <h1 style="margin:0 0 16px 0; font-size:22px; line-height:1.3;">Restablece tu contraseña</h1>
                        
                        <p style="margin:0 0 16px 0; font-size:15px; line-height:1.6; color:#374151;">
                        Da click en el siguiente enlace para restablecer tu contraseña.
                        </p>
                    </td>
                    </tr>

                    <!-- Link -->
                    <tr>
                    <td align="center" style="padding:0 32px 32px 32px;">
                        <a href="${url}">
                        ${url}
                        </a>
                    </td>
                    </tr>

                    <!-- Pie -->
                    <tr>
                    <td style="background-color:#f9fafb; padding:20px 32px; border-top:1px solid #e5e7eb;">
                        <p style="margin:0; font-size:12px; line-height:1.6; color:#6b7280; text-align:center;">
                        Este es un correo automático, por favor no respondas a este mensaje.<br />
                        © ${date.toLocaleString()} ${APP_NAME}. Todos los derechos reservados.
                        </p>
                    </td>
                    </tr>

                </table>

                </td>
            </tr>
            </table>
        </body>
        </html>
        `;
  }

  templateHtmlTicket(
    ticket: {
      passenger: string;
      origin: string;
      destination: string;
      departureDate: Date;
      departureTime: string;
      arrivalTime?: string;
      seat: string;
      ticketCode: string;
      busCompany: string;
      price: number;
    },
    date: Date = new Date(),
  ): string {
    const formatDate = (value: Date) =>
      value.toLocaleDateString('es-EC', {
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      });

    const formatPrice = (value: number) =>
      new Intl.NumberFormat('es-EC', {
        style: 'currency',
        currency: 'USD',
      }).format(value);

    return `
    <!DOCTYPE html>
    <html lang="es">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <meta name="color-scheme" content="light" />
      <title>Confirmación de boleto de viaje</title>
    </head>

    <body style="margin:0; padding:0; background-color:#f4f5f7; font-family:Arial,Helvetica,sans-serif;">

      <!-- Vista previa -->
      <div style="display:none; max-height:0; overflow:hidden; opacity:0;">
        Tu boleto de viaje ha sido confirmado. Código: ${ticket.ticketCode}
      </div>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
        style="background-color:#f4f5f7;">
        <tr>
          <td align="center" style="padding:32px 16px;">

            <table role="presentation" width="600" cellpadding="0" cellspacing="0"
              style="width:100%; max-width:600px; background-color:#ffffff; border-radius:10px; overflow:hidden;">

              <!-- Encabezado -->
              <tr>
                <td align="center" style="background-color:#1f2937; padding:24px;">
                  <span style="font-size:22px; font-weight:bold; color:#ffffff;">
                    ${APP_NAME}
                  </span>
                  <p style="margin:8px 0 0; font-size:13px; color:#d1d5db;">
                    Confirmación de compra
                  </p>
                </td>
              </tr>

              <!-- Mensaje -->
              <tr>
                <td style="padding:32px 32px 16px; color:#111827;">
                  <h1 style="margin:0 0 12px; font-size:23px;">
                    ¡Tu viaje está confirmado!
                  </h1>

                  <p style="margin:0; font-size:15px; line-height:1.6; color:#4b5563;">
                    Hola <strong>${ticket.passenger}</strong>, tu compra se ha
                    realizado correctamente. A continuación encontrarás los
                    detalles de tu boleto.
                  </p>
                </td>
              </tr>

              <!-- Código del boleto -->
              <tr>
                <td style="padding:16px 32px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
                    style="background-color:#f3f4f6; border:1px dashed #9ca3af; border-radius:8px;">
                    <tr>
                      <td align="center" style="padding:20px;">
                        <p style="margin:0 0 8px; font-size:12px; color:#6b7280;">
                          CÓDIGO DE TU BOLETO
                        </p>
                        <p style="margin:0; font-size:25px; font-weight:bold; letter-spacing:2px; color:#111827;">
                          ${ticket.ticketCode}
                        </p>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Información del viaje -->
              <tr>
                <td style="padding:16px 32px;">
                  <h2 style="margin:0 0 20px; font-size:17px; color:#111827;">
                    Detalles del viaje
                  </h2>

                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0">

                    <tr>
                      <td style="padding:10px 0; border-bottom:1px solid #e5e7eb;">
                        <span style="font-size:13px; color:#6b7280;">Origen</span>
                        <p style="margin:5px 0 0; font-size:16px; font-weight:bold; color:#111827;">
                          ${ticket.origin}
                        </p>
                      </td>
                    </tr>

                    <tr>
                      <td style="padding:10px 0; border-bottom:1px solid #e5e7eb;">
                        <span style="font-size:13px; color:#6b7280;">Destino</span>
                        <p style="margin:5px 0 0; font-size:16px; font-weight:bold; color:#111827;">
                          ${ticket.destination}
                        </p>
                      </td>
                    </tr>

                    <tr>
                      <td style="padding:10px 0; border-bottom:1px solid #e5e7eb;">
                        <span style="font-size:13px; color:#6b7280;">Fecha de salida</span>
                        <p style="margin:5px 0 0; font-size:15px; color:#111827;">
                          ${formatDate(ticket.departureDate)}
                        </p>
                      </td>
                    </tr>

                    <tr>
                      <td style="padding:10px 0; border-bottom:1px solid #e5e7eb;">
                        <span style="font-size:13px; color:#6b7280;">Horario</span>
                        <p style="margin:5px 0 0; font-size:15px; color:#111827;">
                          Salida: ${ticket.departureTime}
                          ${ticket.arrivalTime ? ` | Llegada: ${ticket.arrivalTime}` : ''}
                        </p>
                      </td>
                    </tr>

                    <tr>
                      <td style="padding:10px 0; border-bottom:1px solid #e5e7eb;">
                        <span style="font-size:13px; color:#6b7280;">Pasajero</span>
                        <p style="margin:5px 0 0; font-size:15px; color:#111827;">
                          ${ticket.passenger}
                        </p>
                      </td>
                    </tr>

                    <tr>
                      <td style="padding:10px 0; border-bottom:1px solid #e5e7eb;">
                        <span style="font-size:13px; color:#6b7280;">Asiento</span>
                        <p style="margin:5px 0 0; font-size:15px; font-weight:bold; color:#111827;">
                          ${ticket.seat}
                        </p>
                      </td>
                    </tr>

                    <tr>
                      <td style="padding:10px 0; border-bottom:1px solid #e5e7eb;">
                        <span style="font-size:13px; color:#6b7280;">Cooperativa / Empresa</span>
                        <p style="margin:5px 0 0; font-size:15px; color:#111827;">
                          ${ticket.busCompany}
                        </p>
                      </td>
                    </tr>

                  </table>
                </td>
              </tr>

              <!-- Total -->
              <tr>
                <td style="padding:16px 32px 32px;">
                  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"
                    style="background-color:#f9fafb; border-radius:8px;">
                    <tr>
                      <td style="padding:18px;">
                        <span style="font-size:14px; color:#4b5563;">
                          Total pagado
                        </span>
                      </td>
                      <td align="right" style="padding:18px;">
                        <strong style="font-size:21px; color:#111827;">
                          ${formatPrice(ticket.price)}
                        </strong>
                      </td>
                    </tr>
                  </table>
                </td>
              </tr>

              <!-- Recomendaciones -->
              <tr>
                <td style="padding:0 32px 32px;">
                  <p style="margin:0; font-size:13px; line-height:1.7; color:#6b7280;">
                    <strong>Importante:</strong> Presenta tu boleto y un documento
                    de identificación al momento de abordar. Te recomendamos
                    llegar con anticipación a la terminal.
                  </p>
                </td>
              </tr>

              <!-- Footer -->
              <tr>
                <td style="background-color:#f9fafb; padding:20px 32px; border-top:1px solid #e5e7eb;">
                  <p style="margin:0; font-size:12px; line-height:1.6; color:#6b7280; text-align:center;">
                    Este es un correo automático, por favor no respondas a este mensaje.<br />
                    © ${date.toLocaleString('es-EC')} ${APP_NAME}. Todos los derechos reservados.
                  </p>
                </td>
              </tr>

            </table>
          </td>
        </tr>
      </table>
    </body>
    </html>
  `;
  }
}
