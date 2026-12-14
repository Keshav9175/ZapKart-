const verifyEmailTemplates = ({ name, url }) => {
    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Verify Your Blinkit Account</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f4f6f8; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #1f2937;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background-color: #f4f6f8; padding: 40px 16px;">
        <tr>
            <td align="center">
                <!-- Main Container -->
                <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width: 560px; background-color: #ffffff; border-radius: 16px; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.05); overflow: hidden; border: 1px solid #e5e7eb;">
                    
                    <!-- Header Banner -->
                    <tr>
                        <td align="center" style="background-color: #ffffff; padding: 32px 24px 20px 24px; border-bottom: 2px solid #f3f4f6;">
                            <div style="display: inline-block;">
                                <span style="background-color: #f8cb46; color: #1c1c1c; font-weight: 900; font-size: 28px; padding: 6px 14px; border-radius: 8px; letter-spacing: -0.5px; font-family: sans-serif;">blink<span style="color: #0c831f;">it</span></span>
                            </div>
                            <p style="margin: 8px 0 0 0; color: #6b7280; font-size: 13px; font-weight: 500; letter-spacing: 0.3px;">Everything delivered in minutes</p>
                        </td>
                    </tr>

                    <!-- Body Content -->
                    <tr>
                        <td style="padding: 32px 36px 28px 36px;">
                            <h1 style="margin: 0 0 16px 0; font-size: 22px; font-weight: 700; color: #111827;">
                                Verify your email address
                            </h1>
                            
                            <p style="margin: 0 0 16px 0; font-size: 15px; line-height: 1.6; color: #4b5563;">
                                Hi <strong>${name || "there"}</strong>,
                            </p>
                            
                            <p style="margin: 0 0 24px 0; font-size: 15px; line-height: 1.6; color: #4b5563;">
                                Thank you for creating an account on <strong>Blinkit</strong>! Please click the button below to verify your email address and activate your account:
                            </p>

                            <!-- CTA Button -->
                            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin: 28px 0;">
                                <tr>
                                    <td align="center">
                                        <a href="${url}" target="_blank" style="background-color: #0c831f; color: #ffffff; font-size: 16px; font-weight: 700; text-decoration: none; padding: 14px 36px; border-radius: 10px; display: inline-block; box-shadow: 0 2px 8px rgba(12, 131, 31, 0.3); letter-spacing: 0.2px;">
                                            Verify Email Address
                                        </a>
                                    </td>
                                </tr>
                            </table>

                            <!-- Expiry Info Box -->
                            <div style="background-color: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; padding: 14px 16px; margin: 24px 0 20px 0;">
                                <p style="margin: 0; font-size: 13px; color: #166534; line-height: 1.5;">
                                    🔒 <strong>Security Tip:</strong> This link is secure and will expire in 24 hours. Never share this email with anyone.
                                </p>
                            </div>

                            <!-- Fallback Link -->
                            <p style="margin: 24px 0 6px 0; font-size: 13px; color: #6b7280; line-height: 1.5;">
                                Having trouble with the button? Copy and paste the link below into your web browser:
                            </p>
                            <p style="margin: 0; font-size: 12px; word-break: break-all; line-height: 1.4;">
                                <a href="${url}" target="_blank" style="color: #0c831f; text-decoration: underline;">${url}</a>
                            </p>
                        </td>
                    </tr>

                    <!-- Footer -->
                    <tr>
                        <td style="background-color: #fafafa; padding: 24px 36px; border-top: 1px solid #f3f4f6; text-align: center;">
                            <p style="margin: 0 0 8px 0; font-size: 12px; color: #9ca3af; line-height: 1.4;">
                                If you did not create a Blinkit account, you can safely ignore this email.
                            </p>
                            <p style="margin: 0; font-size: 12px; color: #9ca3af;">
                                © Blinkit Clone • Instant Grocery Delivery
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
};

export default verifyEmailTemplates;