// A template is a function that returns the HTML of the email.
// It takes the user's name and the reset link, and puts them into the HTML.
const resetPasswordTemplate = ({ name, url }) => {
    return `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <title>Reset your Blinkit password</title>
</head>
<body style="margin: 0; padding: 24px; background-color: #f4f6f8; font-family: Arial, sans-serif; color: #1f2937;">
    <div style="max-width: 560px; margin: 0 auto; background: #ffffff; border-radius: 12px; padding: 32px; border: 1px solid #e5e7eb;">
        <h1 style="font-size: 22px; margin: 0 0 16px 0;">Reset your password</h1>
        <p style="font-size: 15px; line-height: 1.6; color: #4b5563;">
            Hi <strong>${name || "there"}</strong>, we got a request to reset your Blinkit password.
        </p>
        <p style="margin: 28px 0;">
            <!-- The button links to the reset page. The token is in the URL. -->
            <a href="${url}" target="_blank" style="background-color: #0c831f; color: #ffffff; font-weight: 700; text-decoration: none; padding: 14px 32px; border-radius: 10px; display: inline-block;">
                Reset Password
            </a>
        </p>
        <p style="font-size: 13px; color: #6b7280; line-height: 1.5;">
            This link expires in <strong>1 hour</strong>. If you did not ask for a reset, you can ignore this email. Your password will not change.
        </p>
    </div>
</body>
</html>
    `;
};

export default resetPasswordTemplate;
