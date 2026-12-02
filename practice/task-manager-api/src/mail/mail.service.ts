import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter?: nodemailer.Transporter;
  private from: string;
  constructor(config: ConfigService) {
    const host = config.get<string>('SMTP_HOST'); const user = config.get<string>('SMTP_USER'); const pass = config.get<string>('SMTP_PASS');
    const port = Number(config.get<string>('SMTP_PORT') ?? 587);
    this.from = config.get<string>('SMTP_FROM') ?? user ?? 'Task Manager <no-reply@example.com>';
    if (host && user && pass) this.transporter = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass } });
    else this.logger.warn('SMTP is not configured; welcome emails will be skipped');
  }
  async sendWelcomeEmail(to: string, name: string): Promise<boolean> {
    if (!this.transporter) return false;
    const safeName = name.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
    try {
      await this.transporter.sendMail({ from: this.from, to, subject: 'Welcome to Task Manager', text: `Hello ${name}, your account is ready.`, html: `<p>Hello ${safeName},</p><p>Your Task Manager account is ready.</p>` });
      return true;
    } catch (error) { this.logger.error(`Welcome email delivery failed: ${error instanceof Error ? error.message : 'unknown error'}`); return false; }
  }
}
