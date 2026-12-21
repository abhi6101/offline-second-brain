
package com.secondbrain.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final JavaMailSender mailSender;
    private final ObjectMapper objectMapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    @Value("${app.mail.from:noreply@secondbrain.local}")
    private String mailFrom;

    @Value("${spring.mail.username:}")
    private String mailUsername;

    @Value("${app.mail.brevo-api-key:}")
    private String brevoApiKey;

    @Value("${app.mail.resend-api-key:}")
    private String resendApiKey;

    public EmailService(JavaMailSender mailSender) {
        this.mailSender = mailSender;
    }

    public void sendOtpEmail(String toEmail, String otp) {
        String subject = "Your Offline Second Brain Verification Code: " + otp;
        String plainText = "Your Offline Second Brain verification code is: " + otp + "\n\n"
                + "This code expires in 10 minutes. If you did not request this, you can safely ignore this email.";
        String html = buildOtpHtml(otp);

        if (brevoApiKey != null && !brevoApiKey.isBlank()) {
            sendViaBrevo(toEmail, subject, plainText, html);
            return;
        }
        if (resendApiKey != null && !resendApiKey.isBlank()) {
            sendViaResend(toEmail, subject, plainText, html);
            return;
        }

        if (mailUsername == null || mailUsername.isBlank()) {
            log.warn("No email transport configured (BREVO_API_KEY, RESEND_API_KEY, and MAIL_USERNAME are empty).");
            throw new MailDeliveryException("Email service is temporarily unavailable. Please contact the administrator or try again later.");
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(mailFrom);
            helper.setTo(toEmail);
            helper.setSubject(subject);
            helper.setText(plainText, html);
            mailSender.send(message);
        } catch (MailException | MessagingException ex) {
            log.error("Failed to send OTP email to {}: {}", toEmail, ex.getMessage());
            throw new MailDeliveryException("Unable to send verification email right now. Please try again shortly.", ex);
        }
    }

    private void sendViaBrevo(String toEmail, String subject, String plainText, String html) {
        try {
            Map<String, Object> payload = Map.of(
                    "sender", Map.of("name", "Offline Second Brain", "email", mailFrom),
                    "to", List.of(Map.of("email", toEmail)),
                    "subject", subject,
                    "textContent", plainText,
                    "htmlContent", html
            );
            String json = objectMapper.writeValueAsString(payload);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.brevo.com/v3/smtp/email"))
                    .timeout(Duration.ofSeconds(10))
                    .header("accept", "application/json")
                    .header("content-type", "application/json")
                    .header("api-key", brevoApiKey.trim())
                    .POST(HttpRequest.BodyPublishers.ofString(json, StandardCharsets.UTF_8))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.error("Brevo API failed ({}): {}", response.statusCode(), response.body());
                throw new MailDeliveryException("Unable to send verification email right now. Please try again shortly.");
            }
            log.info("OTP email sent via Brevo HTTPS API to {}", toEmail);
        } catch (MailDeliveryException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Brevo API error for {}: {}", toEmail, ex.getMessage());
            throw new MailDeliveryException("Unable to send verification email right now. Please try again shortly.", ex);
        }
    }

    private void sendViaResend(String toEmail, String subject, String plainText, String html) {
        try {
            Map<String, Object> payload = Map.of(
                    "from", mailFrom,
                    "to", List.of(toEmail),
                    "subject", subject,
                    "text", plainText,
                    "html", html
            );
            String json = objectMapper.writeValueAsString(payload);
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create("https://api.resend.com/emails"))
                    .timeout(Duration.ofSeconds(10))
                    .header("Authorization", "Bearer " + resendApiKey.trim())
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(json, StandardCharsets.UTF_8))
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.error("Resend API failed ({}): {}", response.statusCode(), response.body());
                throw new MailDeliveryException("Unable to send verification email right now. Please try again shortly.");
            }
            log.info("OTP email sent via Resend HTTPS API to {}", toEmail);
        } catch (MailDeliveryException ex) {
            throw ex;
        } catch (Exception ex) {
            log.error("Resend API error for {}: {}", toEmail, ex.getMessage());
            throw new MailDeliveryException("Unable to send verification email right now. Please try again shortly.", ex);
        }
    }

    private String buildOtpHtml(String otp) {
        return """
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
