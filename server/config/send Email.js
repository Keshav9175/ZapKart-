import { Resend } from "resend";
import dotenv from "dotenv";

dotenv.config();

if (!process.env.RESEND_API) {
    throw new Error("Please provide RESEND_API in the .env file");
}

const resend = new Resend(process.env.RESEND_API);

async function sendEmail({ name, sendTo, subject, html }) {
    try {
        const { data, error } = await resend.emails.send({
            from: "Blinkit <onboarding@resend.dev>",
            to: sendTo,
            subject: subject,
            html: html,
        });

        if (error) {
            console.error(error);
            return;
        }

        console.log("Email sent successfully:", data);
        return data;
    } catch (error) {
        console.error("Email error:", error);
        return null;
    }
}

export default sendEmail;