import { sendWelcomeEmail } from '../email/index.ts';
import { PERSONALIZED_WELCOME_EMAIL_PROMPT } from './prompts.ts';

export async function runWelcomeEmail(
    email: string,
    name: string,
    country: string,
    investmentGoals: string,
    riskTolerance: string,
    preferredIndustry: string
): Promise<{ success: boolean; message: string }> {
    const userProfile = `
        - Country: ${country}
        - Investment goals: ${investmentGoals}
        - Risk tolerance: ${riskTolerance}
        - Preferred industry: ${preferredIndustry}
    `;

    const prompt = PERSONALIZED_WELCOME_EMAIL_PROMPT.replace('{{userProfile}}', userProfile);

    let introText = 'Thanks for joining WOWS. You now have the tools to track markets and make smarter moves.';

    try {
        const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-lite:generateContent?key=${process.env.GEMINI_API_KEY}`,
            {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    contents: [{ role: 'user', parts: [{ text: prompt }] }],
                }),
            }
        );
        if (res.ok) {
            const json = await res.json();
            const part = json.candidates?.[0]?.content?.parts?.[0];
            if (part && 'text' in part) {
                introText = part.text;
            }
        } else {
            console.error(`Gemini API error for welcome email: ${res.status} ${res.statusText}`);
        }
    } catch (e) {
         console.error('Welcome email intro generation failed', e);
    }

    await sendWelcomeEmail({ email, name, intro: introText });

    return {
        success: true,
        message: 'Welcome email sent successfully'
    };
}
