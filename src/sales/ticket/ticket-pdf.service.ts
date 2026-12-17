import { Injectable } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import * as QRCode from 'qrcode';

export interface TicketPdfData {
  code: string;
  passengerName: string;
  passengerDocument: string;
  seat: string;
  departureAt: Date;
  price: string;
}

const TIMEZONE = 'America/Guayaquil';

@Injectable()
export class TicketPdfService {
  async render(data: TicketPdfData): Promise<Buffer> {
    const qr = await QRCode.toBuffer(data.code, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 360,
    });

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A5', margin: 40 });
      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(22).font('Helvetica-Bold').text('Boleto de viaje', {
        align: 'center',
      });
      doc.moveDown(1.5);

      this.row(doc, 'Pasajero', data.passengerName);
      this.row(doc, 'Documento', data.passengerDocument);
      this.row(doc, 'Salida', this.formatDate(data.departureAt));
      this.row(doc, 'Asiento', data.seat);
      this.row(doc, 'Precio', `$${data.price}`);

      const qrSize = 180;
      const qrY = doc.y + 16;
      doc.image(qr, (doc.page.width - qrSize) / 2, qrY, { width: qrSize });
      doc.y = qrY + qrSize + 10;

      doc.font('Courier').fontSize(9).fillColor('#000').text(data.code, {
        align: 'center',
      });
      doc.moveDown(0.5);
      doc
        .font('Helvetica')
        .fontSize(9)
        .fillColor('#555555')
        .text('Presenta este código al abordar', { align: 'center' });

      doc.end();
    });
  }

  private row(doc: PDFKit.PDFDocument, label: string, value: string) {
    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .fillColor('#000000')
      .text(`${label}: `, { continued: true })
      .font('Helvetica')
      .text(value);
    doc.moveDown(0.4);
  }

  private formatDate(date: Date) {
    return new Intl.DateTimeFormat('es-EC', {
      timeZone: TIMEZONE,
      dateStyle: 'full',
      timeStyle: 'short',
    }).format(date);
  }
}
