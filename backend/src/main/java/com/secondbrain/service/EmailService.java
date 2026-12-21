package com.secondbrain.service;

import jakarta.mail.MessagingException;
import jakarta.mail.internet.MimeMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.mail.MailException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);
    private static final String BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";

    private final JavaMailSender mailSender;
    private final RestClient restClient;

    @Value("${app.mail.from:noreply@secondbrain.local}")
    private String mailFrom;

    @Value("${spring.mail.username:}")
    private String mailUsername;

    @Value("${app.mail.brevo-api-key:}")
    private String brevoApiKey;

    public EmailService(JavaMailSender mailSender) {
        this.mailSender = mailSender;
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(Duration.ofSeconds(10));
        factory.setReadTimeout(Duration.ofSeconds(10));
        this.restClient = RestClient.builder()
                .requestFactory(factory)
                .build();
    }

    public void sendOtpEmail(String toEmail, String otp) {
        if (brevoApiKey != null && !brevoApiKey.isBlank()) {
            sendViaBrevo(toEmail, otp);
            return;
        }

        if (mailUsername == null || mailUsername.isBlank()) {
            log.warn("No email transport configured (BREVO_API_KEY and MAIL_USERNAME are empty).");
            throw new MailDeliveryException("Email service is temporarily unavailable. Please contact the administrator or try again later.");
        }

        try {
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(mailFrom);
            helper.setTo(toEmail);
            helper.setSubject("Your Verification Code");

            String plainText = "Your Offline Second Brain OTP is " + otp + ". It expires in 10 minutes.";
            String html = buildOtpHtml(otp);
            helper.setText(plainText, html);
            mailSender.send(message);
        } catch (MailException | MessagingException ex) {
            log.error("Failed to send OTP email to {}: {}", toEmail, ex.getMessage());
            throw new MailDeliveryException("Unable to send verification email right now. Please try again shortly.", ex);
        }
    }

    private void sendViaBrevo(String toEmail, String otp) {
        Map<String, Object> payload = Map.of(
                "sender", Map.of("email", mailFrom, "name", "Offline Second Brain"),
                "to", List.of(Map.of("email", toEmail)),
                "subject", "Your Verification Code",
                "htmlContent", "<p>Your OTP is <b>" + otp + "</b>. It expires in 10 minutes.</p>"
        );

        try {
            restClient.post()
                    .uri(BREVO_API_URL)
                    .header("api-key", brevoApiKey.trim())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .toBodilessEntity();
            log.info("OTP email sent via Brevo to {}", toEmail);
        } catch (RestClientResponseException ex) {
            log.error("Brevo API returned HTTP {} for {}: {}", ex.getStatusCode().value(), toEmail, ex.getResponseBodyAsString());
            throw new MailDeliveryException("Unable to send verification email right now. Please try again shortly.", ex);
        } catch (Exception ex) {
            log.error("Brevo API request failed for {}: {}", toEmail, ex.getMessage());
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
