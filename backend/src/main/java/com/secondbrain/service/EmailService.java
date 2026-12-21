package com.secondbrain.service;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final JavaMailSender mailSender;

    @Value("${app.mail.from:noreply@secondbrain.local}")
    private String mailFrom;

    @Value("${spring.mail.username:}")
    private String mailUsername;

    public EmailService(JavaMailSender mailSender) {
        this.mailSender = mailSender;
    }

    public void sendOtpEmail(String toEmail, String otp) {
        if (mailUsername == null || mailUsername.isBlank()) {
            log.warn("SMTP credentials are not configured (MAIL_USERNAME is empty). Cannot deliver OTP to {}", toEmail);
            throw new MailDeliveryException("Email service is temporarily unavailable. Please contact the administrator or try again later.");
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(mailFrom);
            helper.setTo(toEmail);
            helper.setSubject("Your Offline Second Brain Verification Code: " + otp);

            String plainText = "Your Offline Second Brain verification code is: " + otp + "\n\n"
                    + "This code expires in 10 minutes. If you did not request this, you can safely ignore this email.";

            String html = """
                <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px;">
                  <h2 style="margin: 0 0 8px; color: #0f172a; font-size: 20px;">Verify your email</h2>
                  <p style="margin: 0 0 20px; color: #475569; font-size: 14px; line-height: 1.5;">
                    Use the 6-digit verification code below to finish creating your <strong>Offline Second Brain</strong> vault.
                  </p>
                  <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 20px;">
                    <span style="font-family: 'JetBrains Mono', monospace; font-size: 30px; font-weight: 700; letter-spacing: 8px; color: #2563eb;">%s</span>
                  </div>
                  <p style="margin: 0; color: #64748b; font-size: 12px;">
                    This code expires in <strong>10 minutes</strong>. Never share it with anyone.
                  </p>
                </div>
                """.formatted(otp);

            helper.setText(plainText, html);
            mailSender.send(message);
        } catch (MailException | MessagingException ex) {
            log.error("Failed to send OTP email to {}: {}", toEmail, ex.getMessage());
            throw new MailDeliveryException("Unable to send verification email right now. Please try again shortly.", ex);
        }
    }

    public static class MailDeliveryException extends RuntimeException {
        public MailDeliveryException(String message) {
            super(message);
        }

        public MailDeliveryException(String message, Throwable cause) {
            super(message, cause);
        }
    }
}
