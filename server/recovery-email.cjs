function createRecoveryMailer(env = process.env, fetcher = globalThis.fetch) {
    const key = env.RESEND_API_KEY;
    const from = env.VW_EMAIL_FROM;
    let queue = Promise.resolve(), nextSendAt = 0;
    return {
        enabled: Boolean(key && from && !/[\r\n]/.test(from)),
        send({ email, code, id }) {
            const delivery = queue.then(async () => {
            if (!this.enabled) throw new Error('Recovery email is not configured');
            const wait = nextSendAt - Date.now();
            if (wait > 0) await new Promise(resolve => setTimeout(resolve, wait));
            nextSendAt = Date.now() + 150;
            const response = await fetcher('https://api.resend.com/emails', {
                method: 'POST', signal: AbortSignal.timeout(7000),
                headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', 'Idempotency-Key': `password-reset/${id}` },
                body: JSON.stringify({ from, to: [email], subject: 'איגלו - קוד לשחזור סיסמה',
                    text: `קוד האימות שלכם באיגלו: ${code}\n\nהקוד תקף ל-10 דקות ולשימוש חד-פעמי. אין לשתף אותו עם אחרים.\nאם לא ביקשתם לשחזר סיסמה, אפשר להתעלם מההודעה. הסיסמה שלכם לא השתנתה.` })
            });
            if (!response.ok) throw new Error('Recovery email delivery failed');
            });
            queue = delivery.catch(() => {});
            return delivery;
        }
    };
}
module.exports = { createRecoveryMailer };
