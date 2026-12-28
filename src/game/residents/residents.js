// Stable IDs will also identify residents when quest chains are added.
export const residents = [
    {
        id: 'cryo',
        room: 'IglooCenter',
        name: 'קריו',
        role: 'חוקר והרפתקן',
        texture: 'resident:cryo',
        image: 'assets/residents/Cryo.png',
        displayHeight: 158,
        position: { x: 0.64, y: 0.605 },
        greeting: 'שלום! אני קריו, חוקר את האזורים המושלגים של איגלו. תמיד יש עוד משהו לגלות! מצאתם משהו מעניין בדרך? בואו לספר לי.',
        questChainIds: [],
        speechLines: [
            'רגע, את העקבות האלה כבר ראיתי היום?',
            'עוד לא הלכתי לאיבוד. אני פשוט בודק דרך חדשה.',
            'מצאתי משהו מעניין! אה, זה הכפפה שאיבדתי אתמול.',
            'אם יוצאים לדרך, קחו מחברת. תמיד יש משהו לגלות.',
            'לימיט אומר שאין שם כלום. עכשיו אני עוד יותר סקרן.'
        ]
    },
    {
        id: 'limit',
        room: 'IglooInterior',
        name: 'לימיט',
        role: 'המכשף של לב האי',
        texture: 'resident:limit',
        image: 'assets/residents/limitWizard.png',
        displayHeight: 158,
        position: { x: 0.67, y: 0.5 },
        greeting: 'אני לימיט. כן, המכשף. לא, אני לא הופך אנשים לצפרדעים לפי בקשה.',
        questChainIds: [],
        speechLines: [
            'אם באתם לבקש עזרה, פשוט תשאלו. אני כבר כאן.',
            'זה מטה קסמים, לא מקל לערבוב קפה.',
            'הגביש שם הוא לא קישוט. רוצים לנסות לכוון קסם?',
            'הכובעים לא בוחרים אתכם. תצטרכו לבחור בעצמכם.',
            'מיה שוב שלחה עוגיות? טוב... תשאירו כאן. תודה.'
        ]
    },
    {
        id: 'rani',
        room: 'Shop',
        name: 'רני',
        role: 'בעל החנות',
        texture: 'resident:rani',
        image: 'assets/residents/rani.png',
        displayHeight: 148,
        position: { x: 0.32, y: 0.45 },
        greeting: 'שלום, אני רני, בעל החנות. אני מקפיד על הסדר ועל האיכות של כל פריט שמגיע למדפים שלי. תבחרו בנחת, ואם תצטרכו עצה, אני כאן. משמח אותי לראות אתכם מתקדמים ומוצאים את הסגנון שלכם. יש לכם במה להתגאות.',
        questChainIds: [],
        speechLines: [
            'בחנות שלי, כל פריט נבדק עד הפרט האחרון.',
            'קחו את הזמן. בחירה טובה שווה את זה.',
            'אתם מתקדמים יפה. יש לכם במה להתגאות.',
            'טוב לראות אתכם. אם צריך עזרה, אני כאן.'
        ]
    },
    {
        id: 'mia',
        room: 'Cafe',
        name: 'מיה',
        role: 'בעלת בית הקפה',
        texture: 'resident:mia',
        image: 'assets/residents/mia.png',
        displayHeight: 148,
        position: { x: 0.29, y: 0.4 },
        greeting: 'ברוכים הבאים לבית הקפה! אני מיה, בעלת המקום. זה המקום שלי לקפה חם, למשהו מתוק ולשיחה טובה. תרגישו בבית!',
        questChainIds: [],
        speechLines: [
            'מי רוצה להתחמם עם כוס קפה?',
            'אין כמו משהו מתוק ביום מושלג!',
            'ברוכים הבאים! תמיד יש כאן מקום לחברים.'
        ]
    },
    {
        id: 'leo',
        room: 'Game',
        name: 'ליאו',
        role: 'השוטר המקומי',
        texture: 'resident:leo',
        image: 'assets/residents/Leo.png',
        displayHeight: 148,
        position: { x: 0.65, y: 0.6 },
        greeting: 'שלום! אני ליאו, השוטר של האזור. אני כאן כדי לשמור על הסדר ולעזור לתושבים. נעים להכיר!',
        questChainIds: ['leo-welcome'],
        speechLines: [
            'יום שקט הוא יום מוצלח בשביל שוטר.',
            'צריכים עזרה? אני כאן בשבילכם.',
            'זכרו לשמור על הסדר ולעזור זה לזה!',
            'הכול נראה תקין בסיור של היום.',
            'שלום לתושבים החדשים! ברוכים הבאים.'
        ]
    }
];
