import nodemailer from "nodemailer";
import { env } from "../../../infrastructure/config/env";
import {
  passwordResetEmailInlineStyles,
  passwordResetEmailStyles,
} from "../../../infrastructure/presentation/renderedPageStyles";

const isSmtpConfigured = Boolean(
  env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.MAIL_FROM,
);

const transporter = isSmtpConfigured
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT || 465,
      secure: env.SMTP_PORT === 465 || !env.SMTP_PORT,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
    })
  : null;

export async function sendPasswordResetOtpEmail(
  email: string,
  otp: string,
): Promise<void> {
  const subject = "Your SoftTech AI password reset code";
  const text = `Your password reset code is ${otp}. It expires in 5 minutes.`;
  const html = `<style>${passwordResetEmailStyles}</style>
  <div class="password-reset-email" style="${passwordResetEmailInlineStyles.container}">
    <h2 class="password-reset-heading" style="${passwordResetEmailInlineStyles.heading}">SoftTech AI</h2>
    <p class="password-reset-copy" style="${passwordResetEmailInlineStyles.paragraph}">We received a request to reset your password.</p>
    <p class="password-reset-copy" style="${passwordResetEmailInlineStyles.paragraph}">Your 6-digit verification code is:</p>
    <div class="password-reset-code" style="${passwordResetEmailInlineStyles.code}">${otp}</div>
    <p class="password-reset-note" style="${passwordResetEmailInlineStyles.note}">This code will expire in 5 minutes. If you did not request this, you can safely ignore this email.</p>
  </div>`;

  if (!transporter) {
    console.warn("[Email] SMTP configuration missing. OTP will not be sent by email.");
    console.info(`[Email] Password reset OTP for ${email}: ${otp}`);
    return;
  }

  try {
    const info = await transporter.sendMail({
      from: env.MAIL_FROM,
      to: email,
      subject,
      text,
      html,
    });
    console.log(`[Email] Password reset code successfully delivered to ${email} (${info.messageId})`);
  } catch (err: any) {
    console.error(`[Email] Failed to deliver email to ${email}:`, err.message);
    if (err.message && err.message.includes("You can only send testing emails to your own email address")) {
      throw new Error(
        `Resend Sandbox restriction: Testing emails can only be sent to the registered Resend account (hafizareebirfan@gmail.com). To send to ${email}, please verify your domain at resend.com/domains.`
      );
    }
    throw new Error(`Failed to send email: ${err.message}`);
  }
}
