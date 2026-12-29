// Explicit vocabulary. Ambiguous everyday words are handled by context below.
// Additional chat-only restrictions; these are not profanity or name rules.
export const restrictedChatTerms = ['מיקמק', 'טרופי'];

export const profanityTerms = [
    'זונה', 'זונות', 'בןזונה', 'בניזונה', 'מניאק', 'מניאקים', 'מניאקית', 'מניאקיות',
    'מאניאק', 'מנייק', 'מאנייק', 'מנייקים', 'מניאכ',
    'שרמוטה', 'שרמוטות', 'שרלילה', 'שרלילות', 'כוסאמק', 'כוסעמק', 'קוסאמק', 'קוסעמק',
    'כוסאמאשלך', 'כוסאימאשלך', 'כוסאמאשך', 'כוסאימאשך', 'כוסאוחתכ', 'כוסאחותך',
    'כוסאמא', 'כוסאימא', 'כוסאמו', 'כוסאומו', 'כוסומו', 'קוסומו',
    'חרא', 'חארא', 'זין', 'זיינתי', 'זיינת', 'זיינה', 'תזדיין', 'תזדייני', 'תזדיינו',
    'מזדיין', 'מזדיינת', 'מזדיינים', 'מזדיינות', 'להזדיין', 'לזיין',
    'מציצה', 'למצוץ', 'פורנו', 'פורנוגרפיה', 'סקס', 'פאק', 'פאקינג', 'פאקיו',
    'שיט', 'בולשיט', 'בולשייט', 'פאקין', 'פאקיט', 'פאקוף', 'פאקר', 'פאקרים',
    'מאדרפאקר', 'מאדארפאקר', 'וואטדהפאק', 'ואטדהפאק', 'ווטדהפאק',
    'פאקינגשיט', 'ביץ', 'ביצ׳',
    'מטומטם', 'מטומטמת', 'מטומטמים', 'מטומטמות', 'דביל', 'דבילית', 'דבילים',
    'אידיוט', 'אידיוטית', 'אידיוטים', 'טמבל', 'טמבלית', 'טמבלים',
    'fuck', 'fucker', 'fuckers', 'fucking', 'fucked', 'fuckyou', 'fuk', 'fck',
    'motherfucker', 'motherfuckers', 'shit', 'shitty', 'bullshit',
    'shite', 'bullshite', 'fuq', 'phuck', 'fuxk', 'fuker', 'fuking',
    'wtf', 'stfu', 'gtfo', 'ffs', 'fml', 'crap', 'crappy', 'piss', 'pissed', 'damn', 'dammit',
    'bitch', 'bitches', 'biatch', 'bastard', 'bastards', 'asshole', 'assholes',
    'dick', 'dickhead', 'cock', 'cocksucker', 'cunt', 'whore', 'whores', 'slut',
    'porn', 'porno', 'pornography', 'sex', 'sexy', 'blowjob', 'handjob', 'masturbate',
    'faggot', 'fagot', 'nigger', 'nigga',
    'idiot', 'idiots', 'retard', 'retarded',
    'sharmuta', 'sharmoota', 'manyak', 'maniak', 'zona', 'ben zona', 'kus emek', 'kos omak'
];

// These distinctive roots can also be recognized inside a deliberately glued
// word. Never use short/ambiguous roots such as זין, כוס, ass or dick this way.
export const embeddedProfanityTerms = [
    'fuck', 'bitch', 'asshole', 'motherfucker', 'כוסאמק', 'כוסעמק',
    'קוסאמק', 'קוסעמק', 'מניאק', 'מאניאק', 'מנייק', 'שרמוט', 'בןזונה'
];

export const restrictedNameTerms = ['הומו', 'הומואים', 'homo', 'נאצי', 'בתזונה'];

// Short sexual terms need separate compound handling: blindly searching for
// זין also rejects ordinary words such as מגזין and מאזין.
export const sexualCompoundRoots = ['זין', 'בולבול', 'בולבולים', 'בולבולי', 'בולבולון',
    'ציצי', 'ציצים', 'פין', 'פינס', 'פיטמה', 'פטמה', 'פטמות',
    'penis', 'vagina', 'boobs', 'tits'];
export const sexualCompoundEndings = ['ענק', 'ענקי', 'גדול', 'גדולה', 'קטן', 'קטנה',
    'ארוך', 'ארוכה', 'קצר', 'קצרה', 'יפה', 'חם', 'שלי', 'שלך', 'שלכם', 'שלכן',
    'שלו', 'שלה', 'ים', 'גדולים', 'קטנים', 'big', 'large', 'huge', 'small', 'long'];

// A respectful identity statement or an ordinary word is not itself an insult.
// These words are only blocked when directed at a person by a phrase below.
export const directedInsults = [
    'מטומטם', 'מטומטמת', 'מטומטמים', 'טיפש', 'טיפשה', 'טיפשים', 'טיפשות',
    'דביל', 'דבילית', 'מכוער', 'מכוערת', 'שמן', 'שמנה', 'אפס', 'דפוק', 'דפוקה',
    'הומו', 'נאצי', 'כושי', 'מפגר', 'מפגרת', 'מפגרים'
];
export const blockedPhrases = [
    'לך תזדיין', 'לכי תזדייני', 'סתום את הפה', 'סתמי את הפה', 'סתום תפה', 'סתמי תפה',
    'הלוואי שתמות', 'הלוואי שתמותי', 'תמות כבר', 'תמותי כבר', 'תתאבד', 'תתאבדי',
    'אני אהרוג אותך', 'אני יהרוג אותך', 'אני ארצח אותך', 'אני ירצח אותך', 'אני רוצה להרוג אותך',
    'תשלחי לי תמונה בעירום', 'שלחי תמונה בעירום', 'תשלח לי תמונה בעירום',
    'שלחי לי תמונה בעירום', 'שלח לי תמונה בעירום', 'תראי לי ציצי', 'תראה לי את הזין',
    'kill yourself', 'go die', 'i will kill you', 'im going to kill you',
    'shut the fuck up', 'send me nudes', 'show me your boobs', 'show me your dick'
];
