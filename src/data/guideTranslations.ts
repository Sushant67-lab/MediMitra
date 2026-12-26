import { LanguageCode } from '../context/LanguageContext';

export type GuideStepId =
  | 'auth_step1'
  | 'auth_step2'
  | 'front'
  | 'triage_chat'
  | 'triage_result'
  | 'triage_result_mild'
  | 'triage_result_moderate'
  | 'triage_result_severe'
  | 'triage_result_report_only'
  | 'dispense_modal'
  | 'payment_qr'
  | 'dispense_done'
  | 'doctors';

export const GUIDE_STEP_ORDER: GuideStepId[] = [
  'auth_step1',
  'auth_step2',
  'front',
  'triage_chat',
  'triage_result',
  'dispense_modal',
  'payment_qr',
  'dispense_done'
];

export interface GuideStepContent {
  title: string;
  instruction: string;
  voiceText: string;
}

export interface GuideLocaleBundle {
  guideButtonLabel: string;
  panelTitle: string;
  stepWord: string;
  ofWord: string;
  replayLabel: string;
  muteLabel: string;
  unmuteLabel: string;
  prevLabel: string;
  nextLabel: string;
  minimizeLabel: string;
  expandLabel: string;
  closeLabel: string;
  speakingLabel: string;
  steps: Record<GuideStepId, GuideStepContent>;
}

// Only say "apni bhasha chune" in Hindi on popup open (no greeting, no कृपया)
export const HINDI_LANGUAGE_WELCOME_VOICE = 'अपनी भाषा चुनें।';

// Spoken 1 second after user picks a specific language, in that exact selected language
export const GUIDE_PROMPT_BY_LANGUAGE: Record<LanguageCode, string> = {
  en: 'If you need guidance please click on the Guide button.',
  hi: 'अगर आपको गाइडेंस चाहिए तो गाइड बटन पर क्लिक करें।',
  hinglish: 'Agar aapko guidance chahiye toh Guide button par click karein.',
  mr: 'तुम्हाला मार्गदर्शन हवे असल्यास गाइड बटणावर क्लिक करा.',
  bn: 'আপনার যদি গাইডেন্স দরকার হয় তবে গাইড বোতামে ক্লিক করুন।',
  ta: 'உங்களுக்கு வழிகாட்டுதல் தேவைப்பட்டால் கைடு பொத்தானைக் கிளிக் செய்யவும்.',
  te: 'మీకు మార్గదర్శకత్వం కావాలంటే గైడ్ బటన్‌పై క్లిక్ చేయండి.',
  gu: 'જો તમને માર્ગદર્શન જોઈએ તો ગાઈડ બટન પર ક્લિક કરો.'
};

export const HINDI_LANGUAGE_ASK_GUIDE_VOICE = GUIDE_PROMPT_BY_LANGUAGE.hi;

export const HINDI_POPUP_GUIDE_QUESTION =
  'गाइडेंस के लिए नीचे "Guide" बटन पर क्लिक करें।';

export const HINDI_HEAR_BUTTON_LABEL = 'आवाज़ सुनें';

export const GUIDE_TRANSLATIONS: Record<LanguageCode, GuideLocaleBundle> = {
  en: {
    guideButtonLabel: 'Guide',
    panelTitle: 'Step-by-Step Guide',
    stepWord: 'Step',
    ofWord: 'of',
    replayLabel: 'Listen again',
    muteLabel: 'Mute voice',
    unmuteLabel: 'Unmute voice',
    prevLabel: 'Back',
    nextLabel: 'Next',
    minimizeLabel: 'Hide',
    expandLabel: 'Show Guide',
    closeLabel: 'Close guide',
    speakingLabel: 'Speaking...',
    steps: {
      auth_step1: {
        title: 'Enter patient details',
        instruction: 'Type the patient name, choose age group (Kid, Adult, or Senior), select gender, then tap "Continue to Check-up".',
        voiceText: 'Welcome to MediMitra! First, type the patient name, select the age group such as Kid, Adult, or Senior, choose the gender, and then tap Continue to Check-up.'
      },
      auth_step2: {
        title: 'Sign in with your email',
        instruction: 'Enter your email and password (or tap Google sign-in) so your check-up report is sent directly to your email.',
        voiceText: 'Great job! Now enter your email address and password, or tap Continue with Google. Your medical report will be sent straight to this email address.'
      },
      front: {
        title: 'Choose your health problem',
        instruction: 'Tap a symptom card (like Fever, Headache, Cold, Rash, Stomach Ache, or Small Cut), or describe it in the box and tap "Start Check-up".',
        voiceText: 'Now please choose the health problem you are facing, such as fever, headache, cold, rash, stomach ache, or a small cut. You can also type your symptom in the box and tap Start Check-up.'
      },
      triage_chat: {
        title: 'Answer 10 simple questions',
        instruction: 'Read each question and tap the option that best matches how you feel, or type your answer and tap Send.',
        voiceText: 'Now I will ask you ten quick questions to understand your symptoms safely. Just tap the option that matches how you feel, or type your answer and tap Send.'
      },
      triage_result: {
        title: 'Review report & choose medicine',
        instruction: 'Check your assessment summary. You can email your report, or tap "Dispense Medicine" on the recommended medicine. For severe cases, contact the green-highlighted nearby clinic.',
        voiceText: 'Your check-up report is ready. You can send it to your email, and if safe basic medicine is recommended, tap Dispense Medicine to proceed. If symptoms are severe, please visit the nearby clinic highlighted in green.'
      },
      triage_result_mild: {
        title: 'Mild problem — safe home care & medicine',
        instruction: 'Good news: your problem is mild and not severe. Email your report if you wish, tap "Dispense Medicine" on the recommended medicine card below, and follow the simple home remedies.',
        voiceText: 'Your check-up report is ready. Good news, your problem is mild and not severe. You can send the report to your email, tap Dispense Medicine on the recommended medicine card below to get your medicine, and follow the simple home remedies shown here.'
      },
      triage_result_moderate: {
        title: 'Moderate problem — not severe, needs care',
        instruction: 'Your problem is moderate and not severe or an emergency. You can tap "Dispense Medicine" for basic relief, follow the home remedies, and consult a nearby clinic below if symptoms continue.',
        voiceText: 'Your check-up report is ready. Your problem is moderate and not severe, so there is no need to panic, though it needs gentle care. You can tap Dispense Medicine on the recommended medicine card below, follow the home remedies, and visit one of the nearby clinics listed below if it does not improve.'
      },
      triage_result_severe: {
        title: 'Severe problem — please visit a doctor',
        instruction: 'Your problem appears severe and needs medical attention. Please do not rely on self-medication. Tap Call or Directions on the green-bordered nearby clinic or hospital shown on this page.',
        voiceText: 'Your check-up report is ready. Please note carefully, your problem appears severe and needs a doctor. Do not rely on home medicine alone. Please look at the green-bordered nearby clinic or hospital shown on this page, and tap Call or Directions to visit them promptly. You can also send this report to your email to show the doctor.'
      },
      triage_result_report_only: {
        title: 'Your check-up report',
        instruction: 'Your medicine has already been dispensed. Review your report details, send it to your email if needed, and follow the simple home remedies shown here.',
        voiceText: 'Here is your check-up report. Your medicine has already been dispensed. You can review your report details, send it to your email, and follow the home remedies shown here.'
      },
      dispense_modal: {
        title: 'Confirm dosage instructions',
        instruction: 'Read the safe dosage instructions carefully, tick the confirmation checkbox, and tap the button to continue to QR payment.',
        voiceText: 'Almost done! Please read the dosage instructions carefully, tick the confirmation box, and tap the button to continue to the payment QR code.'
      },
      payment_qr: {
        title: 'Complete QR payment',
        instruction: 'Scan the QR code to pay the displayed amount. Keep this screen open until payment is verified and your medicine starts dispensing.',
        voiceText: 'Now please scan the QR code to complete payment for the shown amount. Stay on this screen while we verify your payment and release your medicine.'
      },
      dispense_done: {
        title: 'Collect your medicine',
        instruction: 'Your dispense request is confirmed! Please collect your medicine from the dispenser slot. Wishing you a quick recovery.',
        voiceText: 'Thank you! Your medicine is ready to dispense. Please collect it safely from the slot. We wish you a very speedy recovery!'
      },
      doctors: {
        title: 'Find nearby clinics & hospitals',
        instruction: 'Review verified clinics near your location on the map. Tap Call Clinic or Get Directions whenever you need in-person care.',
        voiceText: 'Here are the nearest clinics and hospitals around your location. You can tap Call Clinic or Get Directions for immediate care.'
      }
    }
  },

  hi: {
    guideButtonLabel: 'गाइड (Guide)',
    panelTitle: 'एक-एक कदम गाइड',
    stepWord: 'कदम',
    ofWord: '/',
    replayLabel: 'फिर सुनें',
    muteLabel: 'आवाज़ बंद',
    unmuteLabel: 'आवाज़ चालू',
    prevLabel: 'पिछला',
    nextLabel: 'अगला',
    minimizeLabel: 'छोटा करें',
    expandLabel: 'गाइड खोलें',
    closeLabel: 'गाइड बंद करें',
    speakingLabel: 'बोल रहे हैं...',
    steps: {
      auth_step1: {
        title: 'मरीज़ की जानकारी भरें',
        instruction: 'मरीज़ का नाम लिखें, उम्र का समूह चुनें (बच्चा, वयस्क या बुज़ुर्ग), लिंग चुनें और फिर "चेक-अप आगे बढ़ाएं" दबाएँ।',
        voiceText: 'मेडीमित्र में आपका स्वागत है! सबसे पहले मरीज़ का नाम लिखिए, फिर उम्र का समूह चुनिए — बच्चा, वयस्क या बुज़ुर्ग। उसके बाद लिंग चुनकर नीचे चेक-अप आगे बढ़ाएं बटन दबाइए।'
      },
      auth_step2: {
        title: 'अपने ईमेल से साइन इन करें',
        instruction: 'अपना ईमेल और पासवर्ड लिखें (या Google से साइन इन करें)। आपकी रिपोर्ट इसी ईमेल पर भेजी जाएगी।',
        voiceText: 'बहुत बढ़िया! अब कृपया अपना ईमेल और पासवर्ड डालिए, या फिर Google से साइन इन बटन दबाइए। आपकी मेडिकल रिपोर्ट इसी ईमेल पर भेज दी जाएगी।'
      },
      front: {
        title: 'अपनी स्वास्थ्य समस्या चुनें',
        instruction: 'नीचे दिए गए कार्ड में से अपनी समस्या चुनें (जैसे बुखार, सिर दर्द, जुकाम, दाने, पेट दर्द या छोटी चोट), या बॉक्स में लिखकर "चेक-अप शुरू करें" दबाएँ।',
        voiceText: 'अब अपनी तकलीफ चुनिए, जैसे बुखार, सिर दर्द, खांसी जुकाम, खुजली, पेट दर्द या छोटी चोट। आप चाहें तो बॉक्स में अपनी समस्या लिखकर चेक-अप शुरू करें बटन दबा सकते हैं।'
      },
      triage_chat: {
        title: '10 आसान सवालों के जवाब दें',
        instruction: 'हर सवाल ध्यान से पढ़ें और सही विकल्प पर टैप करें, या अपना उत्तर लिखकर "भेजें" दबाएँ।',
        voiceText: 'अब मैं आपसे दस आसान सवाल पूछूँगा ताकि आपके लक्षण सही से समझ सकूँ। कृपया अपने अनुसार सही विकल्प चुनिए या लिखकर भेजें दबाइए।'
      },
      triage_result: {
        title: 'रिपोर्ट देखें और दवा चुनें',
        instruction: 'अपना चेक-अप सारांश देखें। चाहें तो रिपोर्ट ईमेल पर भेजें, और सुझाई गई दवा पर "दवा निकालें (Dispense)" दबाएँ। गंभीर समस्या में हरे बॉर्डर वाले नज़दीकी क्लीनिक से संपर्क करें।',
        voiceText: 'आपकी चेक-अप रिपोर्ट तैयार है। आप इसे अपने ईमेल पर भेज सकते हैं, और सामान्य समस्या होने पर सुझाई गई दवा के पास दवा निकालें बटन दबाइए। अगर समस्या गंभीर हो तो हरे बॉर्डर में दिखाए गए नज़दीकी अस्पताल या क्लीनिक जाएं।'
      },
      triage_result_mild: {
        title: 'सामान्य समस्या — गंभीर नहीं है',
        instruction: 'राहत की बात है, आपकी समस्या सामान्य है और गंभीर नहीं है। रिपोर्ट ईमेल पर भेज सकते हैं, नीचे सुझाई गई दवा पर "उत्पाद निकालें (Dispense)" दबाएँ और आसान घरेलू उपाय अपनाएँ।',
        voiceText: 'आपकी चेक-अप रिपोर्ट तैयार है। राहत की बात है, आपकी समस्या सामान्य है और गंभीर नहीं है। आप रिपोर्ट अपने ईमेल पर भेज सकते हैं, नीचे सुझाई गई दवा लेने के लिए उत्पाद निकालें बटन दबाएँ और दिए गए आसान घरेलू उपाय अपनाएँ।'
      },
      triage_result_moderate: {
        title: 'मध्यम समस्या — गंभीर नहीं, ध्यान रखें',
        instruction: 'आपकी समस्या मध्यम है, गंभीर नहीं है। सुझाई गई दवा पर "उत्पाद निकालें (Dispense)" दबाएँ, घरेलू उपाय अपनाएँ और आराम न मिलने पर नीचे दिए नज़दीकी क्लीनिक में डॉक्टर से मिलें।',
        voiceText: 'आपकी चेक-अप रिपोर्ट तैयार है। आपकी समस्या मध्यम है, यह गंभीर नहीं है लेकिन इसका ध्यान रखना ज़रूरी है। आप नीचे सुझाई गई दवा लेने के लिए उत्पाद निकालें बटन दबा सकते हैं और घरेलू उपाय अपनाएँ। अगर आराम न मिले तो नीचे दिए गए नज़दीकी क्लीनिक में डॉक्टर से सलाह लें।'
      },
      triage_result_severe: {
        title: 'गंभीर समस्या — तुरंत डॉक्टर को दिखाएँ',
        instruction: 'आपकी समस्या गंभीर हो सकती है। केवल घरेलू दवा पर निर्भर न रहें। इस पेज पर हरे बॉर्डर में दिखाए गए नज़दीकी क्लीनिक या अस्पताल में कॉल करें या तुरंत जाएं।',
        voiceText: 'आपकी चेक-अप रिपोर्ट तैयार है। कृपया ध्यान दें, आपकी समस्या गंभीर है और इसमें डॉक्टर की जांच ज़रूरी है। केवल अपने आप दवा न लें। इस पेज पर हरे बॉर्डर में दिखाए गए नज़दीकी क्लीनिक या अस्पताल के कॉल या रास्ता देखें बटन पर दबाकर तुरंत संपर्क करें। आप अपनी रिपोर्ट ईमेल पर भी भेज सकते हैं ताकि डॉक्टर को दिखा सकें।'
      },
      triage_result_report_only: {
        title: 'आपकी चेक-अप रिपोर्ट',
        instruction: 'आपकी दवा पहले ही निकल चुकी है। आप रिपोर्ट देख सकते हैं, इसे ईमेल पर भेज सकते हैं और घरेलू उपाय अपना सकते हैं।',
        voiceText: 'यह आपकी चेक-अप रिपोर्ट है। आपकी दवा पहले ही निकल चुकी है। आप अपनी रिपोर्ट देख सकते हैं, इसे ईमेल पर भेज सकते हैं और दिए गए घरेलू उपाय अपना सकते हैं।'
      },
      dispense_modal: {
        title: 'दवा की खुराक की पुष्टि करें',
        instruction: 'दवा लेने के निर्देश ध्यान से पढ़ें, नीचे दिए गए बॉक्स पर टिक करें और फिर भुगतान (Payment) के लिए आगे बढ़ें।',
        voiceText: 'अब बस थोड़ा सा काम बाकी है! दवा लेने के नियम ध्यान से पढ़िए, नीचे सही का निशान लगाइए और भुगतान करने के लिए आगे बटन दबाइए।'
      },
      payment_qr: {
        title: 'QR कोड से भुगतान करें',
        instruction: 'दिखाई गई राशि के लिए QR कोड स्कैन करके पेमेंट करें। पेमेंट पूरा होने और दवा निकलने तक इसी स्क्रीन पर रहें।',
        voiceText: 'अब कृपया स्क्रीन पर दिए गए क्यूआर कोड को स्कैन करके पेमेंट पूरा कीजिए। पेमेंट चेक होने और दवा निकलने तक इसी स्क्रीन पर बने रहिए।'
      },
      dispense_done: {
        title: 'अपनी दवा प्राप्त करें',
        instruction: 'आपकी दवा का ऑर्डर पूरा हो गया है! कृपया मशीन के स्लॉट से अपनी दवा ले लें। आपके जल्द स्वस्थ होने की कामना है।',
        voiceText: 'धन्यवाद जी! आपकी दवा तैयार है, कृपया नीचे स्लॉट से अपनी दवा सावधानी से ले लीजिए। आपके जल्दी ठीक होने की दुआ है!'
      },
      doctors: {
        title: 'नज़दीकी डॉक्टर और क्लीनिक',
        instruction: 'मैप पर अपने नज़दीकी क्लीनिक और अस्पताल देखें। कॉल करने या रास्ता देखने के लिए बटन पर टैप करें।',
        voiceText: 'यह आपके आसपास के सबसे नज़दीकी क्लीनिक और अस्पताल हैं। तुरंत मदद के लिए आप कॉल करें या रास्ता देखें बटन दबा सकते हैं।'
      }
    }
  },

  hinglish: {
    guideButtonLabel: 'Guide',
    panelTitle: 'Step-by-Step Guide',
    stepWord: 'Step',
    ofWord: '/',
    replayLabel: 'Dobara sunein',
    muteLabel: 'Voice band',
    unmuteLabel: 'Voice chalu',
    prevLabel: 'Peeche',
    nextLabel: 'Aage',
    minimizeLabel: 'Hide',
    expandLabel: 'Guide Kholein',
    closeLabel: 'Guide band karein',
    speakingLabel: 'Bol rahe hain...',
    steps: {
      auth_step1: {
        title: 'Patient ki details bharein',
        instruction: 'Patient ka naam likhein, age group chunein (Kid, Adult, ya Senior), gender select karein aur "Continue to Check-up" dabayein.',
        voiceText: 'MediMitra mein aapka swagat hai! Sabse pehle patient ka naam likhiye, age group chuniye jaise kid, adult ya senior, gender select kijiye aur Continue to Check-up button dabaiye.'
      },
      auth_step2: {
        title: 'Apne email se sign in karein',
        instruction: 'Apna email aur password daalein (ya Google sign-in dabayein). Aapki medical report isi email par send hogi.',
        voiceText: 'Bahut badhiya! Ab apna email aur password daaliye, ya phir Google se sign in button dabaiye. Aapki check-up report seedhe isi email par jayegi.'
      },
      front: {
        title: 'Apni health problem chunein',
        instruction: 'Card select karein (jaise Bukhar, Sar Dard, Zukam, Rashes, Pet Dard ya Chhoti Chot), ya type karke "Check-up Start Karein" dabayein.',
        voiceText: 'Ab apni takleef chuniye — jaise bukhar, sar dard, zukam, khujli, pet dard ya chhoti chot. Ya box mein likhkar Start Check-up dabaiye.'
      },
      triage_chat: {
        title: '10 aasan sawaal ke jawab dein',
        instruction: 'Har question padhein aur sahi option par tap karein, ya apna answer type karke Send dabayein.',
        voiceText: 'Ab main aapse das simple questions poochunga taaki sahi salah de sakun. Bas apne hisaab se option par tap kijiye ya likhkar Send dabaiye.'
      },
      triage_result: {
        title: 'Report dekhein aur dawai lein',
        instruction: 'Summary check karein, report email par bhejein, aur medicine ke paas "Dispense Medicine" dabayein. Serious case mein green border waale nazdeeki clinic jayein.',
        voiceText: 'Aapki report ready hai. Report email par send kar sakte hain, aur recommended medicine lene ke liye Dispense Medicine button dabaiye. Serious case mein green border waale nazdeeki clinic se turant contact karein.'
      },
      triage_result_mild: {
        title: 'Mild problem — serious nahi hai',
        instruction: 'Aapki problem mild hai aur serious nahi hai. Neeche recommended medicine card par "Dispense" dabayein aur simple home remedies follow karein.',
        voiceText: 'Aapki report ready hai. Achhi baat hai, aapki problem mild hai aur serious nahi hai. Aap report email par bhej sakte hain, neeche recommended medicine ke paas Dispense button dabakar dawai le sakte hain, aur diye gaye simple home remedies follow kijiye.'
      },
      triage_result_moderate: {
        title: 'Moderate problem — serious nahi, dhyan rakhein',
        instruction: 'Aapki problem moderate hai, emergency nahi hai. Recommended medicine dispense kar sakte hain aur aaram na mile toh neeche diye nazdeeki clinic jayein.',
        voiceText: 'Aapki report ready hai. Aapki problem moderate hai, serious nahi hai, lekin dhyan rakhna zaroori hai. Aap neeche recommended medicine lene ke liye Dispense button daba sakte hain aur home remedies follow karein. Agar aaram na mile toh neeche diye nazdeeki clinic mein doctor se milein.'
      },
      triage_result_severe: {
        title: 'Severe problem — doctor ko dikhayein',
        instruction: 'Aapki problem severe hai. Self-medication na karein. Green border waale nazdeeki clinic ya hospital ko Call karein ya Directions lein.',
        voiceText: 'Aapki report ready hai. Kripya dhyan dijiye, aapki problem severe hai aur doctor ko dikhana zaroori hai. Sirf ghar ki dawai par bharosa na karein. Is page par green border waale nazdeeki clinic ya hospital mein Call ya Directions dabakar turant contact karein.'
      },
      triage_result_report_only: {
        title: 'Aapki check-up report',
        instruction: 'Aapki dawai pehle hi dispense ho chuki hai. Apni report dekhein, email par bhejein aur home remedies follow karein.',
        voiceText: 'Yeh aapki check-up report hai. Aapki dawai pehle hi dispense ho chuki hai. Aap apni report dekh sakte hain, email par bhej sakte hain aur home remedies follow kar sakte hain.'
      },
      dispense_modal: {
        title: 'Dosage confirm karein',
        instruction: 'Dosage instructions dhyan se padhein, checkbox par tick karein aur payment ke liye aage badhein.',
        voiceText: 'Bas thoda sa aur! Dawai lene ke instructions dhyan se padhiye, checkbox par tick kijiye aur QR payment ke liye aage button dabaiye.'
      },
      payment_qr: {
        title: 'QR code se payment karein',
        instruction: 'Dikhai gayi amount ke liye QR code scan karke payment karein. Payment verify hone aur dawai nikalne tak isi screen par rahein.',
        voiceText: 'Ab QR code scan karke payment complete kijiye. Payment verify hone aur dawai dispense hone tak isi screen par bane rahiye.'
      },
      dispense_done: {
        title: 'Apni dawai collect karein',
        instruction: 'Aapka dispense order confirm ho gaya hai! Slot se apni dawai le lein. Jaldi theek hone ki wish!',
        voiceText: 'Thank you ji! Aapki dawai ready hai, kripya dispenser slot se apni dawai le lijiye. Get well soon!'
      },
      doctors: {
        title: 'Nazdeeki doctors aur clinics',
        instruction: 'Map par apne aas-paas ke clinics dekhein. Call ya directions button par tap karke contact karein.',
        voiceText: 'Yeh aapke sabse nazdeeki clinics aur hospitals hain. Call ya Directions button par tap karke madad le sakte hain.'
      }
    }
  },

  mr: {
    guideButtonLabel: 'गाइड (Guide)',
    panelTitle: 'टप्प्याटप्प्याने मार्गदर्शन',
    stepWord: 'पायरी',
    ofWord: '/',
    replayLabel: 'पुन्हा ऐका',
    muteLabel: 'आवाज बंद',
    unmuteLabel: 'आवाज चालू',
    prevLabel: 'मागे',
    nextLabel: 'पुढे',
    minimizeLabel: 'लपवा',
    expandLabel: 'गाइड उघडा',
    closeLabel: 'गाइड बंद करा',
    speakingLabel: 'बोलत आहे...',
    steps: {
      auth_step1: {
        title: 'रुग्णाची माहिती भरा',
        instruction: 'रुग्णाचे नाव लिहा, वयोगट निवडा (मूल, प्रौढ किंवा ज्येष्ठ), लिंग निवडा आणि "तपासणी सुरू करा" दाबा.',
        voiceText: 'मेदीमित्रमध्ये तुमचे मनापासून स्वागत आहे! प्रथम रुग्णाचे नाव लिहा, वयोगट व लिंग निवडा आणि पुढे तपासणी सुरू करा हे बटन दाबा.'
      },
      auth_step2: {
        title: 'ईमेलद्वारे साइन इन करा',
        instruction: 'तुमचा ईमेल आणि पासवर्ड भरा किंवा Google द्वारे साइन इन करा. अहवाल या ईमेलवर पाठवला जाईल.',
        voiceText: 'खूप छान! आता तुमचा ईमेल व पासवर्ड भरा किंवा Google ने साइन इन करा. तुमचा अहवाल थेट या ईमेलवर पाठवला जाईल.'
      },
      front: {
        title: 'तुमची समस्या निवडा',
        instruction: 'खालीलपैकी लक्षणे निवडा (ताप, डोकेदुखी, सर्दी, पुरळ, पोटदुखी किंवा जखम) किंवा टाइप करून "तपासणी सुरू करा" दाबा.',
        voiceText: 'आता तुम्हाला कोणता त्रास होत आहे ते कार्ड निवडा किंवा बॉक्समध्ये लिहून तपासणी सुरू करा हे बटन दाबा.'
      },
      triage_chat: {
        title: '10 सोप्या प्रश्नांची उत्तरे द्या',
        instruction: 'प्रत्येक प्रश्न वाचून योग्य पर्यायावर टॅप करा किंवा उत्तर टाइप करून पाठवा.',
        voiceText: 'आता मी तुम्हाला दहा सोपे प्रश्न विचारणार आहे. कृपया योग्य पर्यायावर क्लिक करा किंवा उत्तर लिहून पाठवा.'
      },
      triage_result: {
        title: 'अहवाल पहा व औषध घ्या',
        instruction: 'तपासणी अहवाल पहा, ईमेलवर पाठवा आणि औषधासाठी "औषध काढा (Dispense)" दाबा. गंभीर असल्यास हिरव्या बॉर्डरमधील जवळच्या दवाखान्यात जा.',
        voiceText: 'तुमचा अहवाल तयार आहे. तुम्ही तो ईमेलवर पाठवू शकता आणि औषध घेण्यासाठी Dispense बटन दाबा. गंभीर त्रास असल्यास हिरव्या बॉर्डरमधील जवळच्या दवाखान्याशी संपर्क साधा.'
      },
      triage_result_mild: {
        title: 'साधी समस्या — गंभीर नाही',
        instruction: 'तुमची समस्या साधी आहे आणि गंभीर नाही. खालील औषधासाठी "Dispense" दाबा व घरगुती उपाय करा.',
        voiceText: 'तुमचा अहवाल तयार आहे. चांगली गोष्ट म्हणजे तुमची समस्या साधी आहे आणि गंभीर नाही. तुम्ही रिपोर्ट ईमेलवर पाठवू शकता, खालील औषधासाठी Dispense बटन दाबा आणि दिलेले सोपे घरगुती उपाय करा.'
      },
      triage_result_moderate: {
        title: 'मध्यम समस्या — गंभीर नाही, काळजी घ्या',
        instruction: 'तुमची समस्या मध्यम आहे, गंभीर नाही. औषधासाठी "Dispense" दाबा व बरे न वाटल्यास खालील जवळच्या दवाखान्यात जा.',
        voiceText: 'तुमचा अहवाल तयार आहे. तुमची समस्या मध्यम आहे, ती गंभीर नाही पण काळजी घेणे गरजेचे आहे. तुम्ही खालील औषधासाठी Dispense बटन दाबा व घरगुती उपाय करा. त्रास कमी न झाल्यास जवळच्या दवाखान्यात डॉक्टरना भेटा.'
      },
      triage_result_severe: {
        title: 'गंभीर समस्या — लगेच डॉक्टरना दाखवा',
        instruction: 'तुमची समस्या गंभीर असू शकते. कृपया हिरव्या बॉर्डरमधील जवळच्या दवाखान्यात कॉल करा किंवा त्वरित जा.',
        voiceText: 'तुमचा अहवाल तयार आहे. कृपया लक्ष द्या, तुमची समस्या गंभीर आहे आणि डॉक्टरची तपासणी गरजेची आहे. फक्त घरगुती औषधावर अवलंबून राहू नका. या पानावरील हिरव्या बॉर्डरमधील जवळच्या दवाखान्यात कॉल करा किंवा लगेच जा.'
      },
      triage_result_report_only: {
        title: 'तुमचा तपासणी अहवाल',
        instruction: 'तुमचे औषध आधीच मिळाले आहे. अहवाल पहा, ईमेलवर पाठवा आणि घरगुती उपाय करा.',
        voiceText: 'हा तुमचा तपासणी अहवाल आहे. तुमचे औषध आधीच मिळाले आहे. तुम्ही अहवाल पाहू शकता, ईमेलवर पाठवू शकता आणि घरगुती उपाय करू शकता.'
      },
      dispense_modal: {
        title: 'औषधाच्या मात्रेची खात्री करा',
        instruction: 'सूचना काळजीपूर्वक वाचा, खालील चौकोनावर टिक करा आणि पेमेंटसाठी पुढे जा.',
        voiceText: 'कृपया औषध घेण्याच्या सूचना वाचा, खालील बॉक्सवर टिक करा आणि QR पेमेंटसाठी पुढे बटन दाबा.'
      },
      payment_qr: {
        title: 'QR कोडने पेमेंट करा',
        instruction: 'QR कोड स्कॅन करून दाखवलेली रक्कम भरा. औषध बाहेर येईपर्यंत याच स्क्रीनवर थांबा.',
        voiceText: 'आता QR कोड स्कॅन करून पेमेंट पूर्ण करा. पेमेंट तपासले जाऊन औषध येईपर्यंत याच स्क्रीनवर थांबा.'
      },
      dispense_done: {
        title: 'तुमचे औषध घ्या',
        instruction: 'औषधाची ऑर्डर पूर्ण झाली आहे! स्लॉटमधून औषध घ्या. लवकर बरे व्हा.',
        voiceText: 'धन्यवाद! तुमचे औषध तयार आहे, कृपया स्लॉटमधून औषध घ्या. तुम्ही लवकर बरे व्हा!'
      },
      doctors: {
        title: 'जवळचे डॉक्टर व दवाखाने',
        instruction: 'मॅपवर जवळचे दवाखाने पहा आणि कॉल किंवा दिशा बटणावर क्लिक करा.',
        voiceText: 'हे तुमच्या जवळचे दवाखाने व हॉस्पिटल्स आहेत. कॉल किंवा दिशा पाहण्यासाठी बटणावर क्लिक करा.'
      }
    }
  },

  bn: {
    guideButtonLabel: 'গাইড (Guide)',
    panelTitle: 'ধাপে ধাপে গাইড',
    stepWord: 'ধাপ',
    ofWord: '/',
    replayLabel: 'আবার শুনুন',
    muteLabel: 'আওয়াজ বন্ধ',
    unmuteLabel: 'আওয়াজ চালু',
    prevLabel: 'পেছনে',
    nextLabel: 'পরবর্তী',
    minimizeLabel: 'ছোট করুন',
    expandLabel: 'গাইড খুলুন',
    closeLabel: 'গাইড বন্ধ করুন',
    speakingLabel: 'বলছি...',
    steps: {
      auth_step1: {
        title: 'রোগীর তথ্য দিন',
        instruction: 'রোগীর নাম লিখুন, বয়স শ্রেণি (শিশু, প্রাপ্তবয়স্ক বা বয়োজ্যেষ্ঠ) ও লিঙ্গ বেছে নিয়ে এগিয়ে যান।',
        voiceText: 'মেডিমিথ্রে আপনাকে স্বাগতম! প্রথমে রোগীর নাম লিখুন, বয়স ও লিঙ্গ নির্বাচন করুন এবং নিচে এগিয়ে যাওয়ার বোতামে চাপ দিন।'
      },
      auth_step2: {
        title: 'ইমেইল দিয়ে সাইন ইন করুন',
        instruction: 'আপনার ইমেইল ও পাসওয়ার্ড লিখুন অথবা Google দিয়ে সাইন ইন করুন। রিপোর্ট এই ইমেইলে যাবে।',
        voiceText: 'খুব ভালো! এখন আপনার ইমেইল এবং পাসওয়ার্ড দিন অথবা Google দিয়ে সাইন ইন করুন। আপনার রিপোর্ট এই ইমেইলে পাঠানো হবে।'
      },
      front: {
        title: 'স্বাস্থ্য সমস্যা বেছে নিন',
        instruction: 'জ্বর, মাথাব্যথা, সর্দি, ফুসকুড়ি, পেটব্যথা বা কাটার কার্ডে ট্যাপ করুন অথবা লিখে "পরীক্ষা শুরু করুন" চাপুন।',
        voiceText: 'এখন আপনার সমস্যাটি বেছে নিন — যেমন জ্বর, মাথাব্যথা, সর্দি বা পেটব্যথা। চাইলে লিখেও পরীক্ষা শুরু করতে পারেন।'
      },
      triage_chat: {
        title: '১০টি সহজ প্রশ্নের উত্তর দিন',
        instruction: 'প্রতিটি প্রশ্ন পড়ে সঠিক বিকল্পে ট্যাপ করুন বা উত্তর লিখে পাঠান।',
        voiceText: 'এখন আমি আপনাকে দশটি সহজ প্রশ্ন জিজ্ঞাসা করব। সঠিক বিকল্পে ট্যাপ করুন অথবা উত্তর লিখে পাঠান।'
      },
      triage_result: {
        title: 'রিপোর্ট দেখুন ও ওষুধ নিন',
        instruction: 'রিপোর্ট দেখুন, ইমেইলে পাঠান এবং ওষুধ নিতে "Dispense" বোতামে চাপ দিন। গুরুতর হলে সবুজ বর্ডারের নিকটস্থ ক্লিনিকে যোগাযোগ করুন।',
        voiceText: 'আপনার রিপোর্ট তৈরি। এটি ইমেইলে পাঠাতে পারেন এবং ওষুধ নিতে Dispense বোতামে চাপ দিন। সমস্যা গুরুতর হলে সবুজ বর্ডারে থাকা নিকটস্থ ক্লিনিকে যান।'
      },
      triage_result_mild: {
        title: 'সাধারণ সমস্যা — গুরুতর নয়',
        instruction: 'আপনার সমস্যা সাধারণ এবং গুরুতর নয়। নিচের ওষুধে "Dispense" চাপুন এবং ঘরোয়া যত্ন নিন।',
        voiceText: 'আপনার রিপোর্ট তৈরি। ভালো খবর, আপনার সমস্যা সাধারণ এবং গুরুতর নয়। আপনি রিপোর্ট ইমেইলে পাঠাতে পারেন, নিচের ওষুধটি নিতে Dispense বোতামে চাপ দিন এবং সহজ ঘরোয়া নিয়ম মেনে চলুন।'
      },
      triage_result_moderate: {
        title: 'মাঝারি সমস্যা — গুরুতর নয়, যত্ন নিন',
        instruction: 'আপনার সমস্যা মাঝারি, গুরুতর নয়। ওষুধ নিতে "Dispense" চাপুন এবং না কমলে নিচের ক্লিনিকে ডাক্তার দেখান।',
        voiceText: 'আপনার রিপোর্ট তৈরি। আপনার সমস্যা মাঝারি, গুরুতর নয় তবে যত্ন নেওয়া প্রয়োজন। নিচের ওষুধটি নিতে Dispense বোতামে চাপ দিন এবং না কমলে কাছের ক্লিনিকে ডাক্তারের পরামর্শ নিন।'
      },
      triage_result_severe: {
        title: 'গুরুতর সমস্যা — ডাক্তার দেখান',
        instruction: 'আপনার সমস্যা গুরুতর হতে পারে। সবুজ বর্ডারের নিকটস্থ ক্লিনিকে কল করুন বা দ্রুত যান।',
        voiceText: 'আপনার রিপোর্ট তৈরি। অনুগ্রহ করে খেয়াল করুন, আপনার সমস্যা গুরুতর এবং ডাক্তারের পরামর্শ জরুরি। শুধু নিজে ওষুধ খাবেন না। এই পেজে সবুজ বর্ডারে থাকা নিকটস্থ ক্লিনিকে কল করুন অথবা দ্রুত চলে যান।'
      },
      triage_result_report_only: {
        title: 'আপনার চেক-আপ রিপোর্ট',
        instruction: 'আপনার ওষুধ ইতিমধ্যেই বের হয়ে গেছে। রিপোর্ট দেখুন, ইমেইলে পাঠান এবং ঘরোয়া নিয়ম মানুন।',
        voiceText: 'এটি আপনার চেক-আপ রিপোর্ট। আপনার ওষুধ ইতিমধ্যেই বের হয়ে গেছে। আপনি রিপোর্ট দেখতে পারেন, ইমেইলে পাঠাতে পারেন এবং ঘরোয়া নিয়ম মানতে পারেন।'
      },
      dispense_modal: {
        title: 'ওষুধের ডোজ নিশ্চিত করুন',
        instruction: 'নির্দেশনা পড়ে চেকবক্সে টিক দিন এবং QR পেমেন্টে এগিয়ে যান।',
        voiceText: 'ওষুধ খাওয়ার নিয়ম মন দিয়ে পড়ুন, টিক চিহ্ন দিন এবং পেমেন্টের জন্য এগিয়ে যান।'
      },
      payment_qr: {
        title: 'QR কোডে পেমেন্ট করুন',
        instruction: 'QR কোড স্ক্যান করে পেমেন্ট সম্পন্ন করুন এবং ওষুধ বের হওয়া পর্যন্ত এই স্ক্রিনেই থাকুন।',
        voiceText: 'এখন QR কোড স্ক্যান করে পেমেন্ট করুন। পেমেন্ট যাচাই ও ওষুধ বের হওয়া পর্যন্ত অপেক্ষা করুন।'
      },
      dispense_done: {
        title: 'আপনার ওষুধ সংগ্রহ করুন',
        instruction: 'ওষুধ প্রস্তুত! স্লট থেকে আপনার ওষুধটি নিয়ে নিন। দ্রুত সুস্থ হয়ে উঠুন।',
        voiceText: 'ধন্যবাদ! আপনার ওষুধ তৈরি, দয়া করে স্লট থেকে নিয়ে নিন। দ্রুত সুস্থ হয়ে উঠুন!'
      },
      doctors: {
        title: 'নিকটস্থ ডাক্তার ও ক্লিনিক',
        instruction: 'ম্যাপে কাছের ক্লিনিক দেখুন এবং কল বা দিকনির্দেশনা বোতামে চাপ দিন।',
        voiceText: 'এখানে আপনার কাছাকাছি ক্লিনিক ও হাসপাতাল দেখানো হয়েছে। কল বা দিকনির্দেশনা দেখতে বোতামে ট্যাপ করুন।'
      }
    }
  },

  ta: {
    guideButtonLabel: 'வழிகாட்டி (Guide)',
    panelTitle: 'படிப்படியான வழிகாட்டி',
    stepWord: 'படி',
    ofWord: '/',
    replayLabel: 'மீண்டும் கேளுங்கள்',
    muteLabel: 'ஒலி நிறுத்து',
    unmuteLabel: 'ஒலி இயக்கு',
    prevLabel: 'பின்பு',
    nextLabel: 'அடுத்து',
    minimizeLabel: 'சுருக்கு',
    expandLabel: 'வழிகாட்டியைத் திற',
    closeLabel: 'மூடு',
    speakingLabel: 'பேசுகிறது...',
    steps: {
      auth_step1: {
        title: 'நோயாளி விவரங்களை உள்ளிடவும்',
        instruction: 'பெயரை உள்ளிட்டு, வயது பிரிவு மற்றும் பாலினத்தைத் தேர்ந்தெடுத்து தொடரவும்.',
        voiceText: 'மெடிமித்ராவிற்கு அன்புடன் வரவேற்கிறோம்! முதலில் நோயாளியின் பெயர், வயது பிரிவு மற்றும் பாலினத்தைத் தேர்ந்தெடுத்து தொடரவும்.'
      },
      auth_step2: {
        title: 'மின்னஞ்சலில் உள்நுழையவும்',
        instruction: 'மின்னஞ்சல் மற்றும் கடவுச்சொல்லை உள்ளிடவும் அல்லது Google மூலம் உள்நுழையவும்.',
        voiceText: 'நன்றி! இப்போது உங்கள் மின்னஞ்சல் மற்றும் கடவுச்சொல்லை உள்ளிடவும் அல்லது Google மூலம் உள்நுழையவும்.'
      },
      front: {
        title: 'உடல்நலப் பிரச்சனையைத் தேர்ந்தெடுக்கவும்',
        instruction: 'காய்ச்சல், தலைவலி, சளி, தடிப்பு, வயிற்று வலி போன்றவற்றைத் தேர்ந்தெடுக்கவும் அல்லது தட்டச்சு செய்யவும்.',
        voiceText: 'இப்போது உங்கள் உடல்நலப் பிரச்சனையைத் தேர்ந்தெடுக்கவும் அல்லது பெட்டியில் எழுதி பரிசோதனையைத் தொடங்குங்கள்.'
      },
      triage_chat: {
        title: '10 எளிய கேள்விகளுக்கு பதிலளிக்கவும்',
        instruction: 'ஒவ்வொரு கேள்விக்கும் பொருத்தமான பதிலைத் தட்டவும் அல்லது தட்டச்சு செய்து அனுப்பவும்.',
        voiceText: 'இப்போது பத்து எளிய கேள்விகள் கேட்கப்படும். பொருத்தமான விருப்பத்தைத் தட்டி பதிலளிக்கவும்.'
      },
      triage_result: {
        title: 'அறிக்கையைப் பார்த்து மருந்தைத் தேர்ந்தெடுக்கவும்',
        instruction: 'அறிக்கையை மின்னஞ்சலில் அனுப்பி, பரிந்துரைக்கப்பட்ட மருந்திற்கு "Dispense" என்பதை அழுத்தவும்.',
        voiceText: 'உங்கள் அறிக்கை தயார். மின்னஞ்சலில் அனுப்பலாம் அல்லது மருந்து பெற Dispense பொத்தானை அழுத்தவும்.'
      },
      triage_result_mild: {
        title: 'லேசான பிரச்சனை — தீவிரமானது அல்ல',
        instruction: 'உங்கள் பிரச்சனை லேசானது, தீவிரமானது அல்ல. மருந்திற்கு "Dispense" அழுத்தி வீட்டு வைத்தியத்தை பின்பற்றுங்கள்.',
        voiceText: 'உங்கள் அறிக்கை தயார். நல்ல செய்தி, உங்கள் பிரச்சனை லேசானது மற்றும் தீவிரமானது அல்ல. கீழே பரிந்துரைக்கப்பட்ட மருந்தைப் பெற Dispense பொத்தானை அழுத்தி, எளிய வீட்டு வைத்தியங்களைப் பின்பற்றுங்கள்.'
      },
      triage_result_moderate: {
        title: 'மிதமான பிரச்சனை — கவனம் தேவை',
        instruction: 'உங்கள் பிரச்சனை மிதமானது, அவசரமானது அல்ல. மருந்து பெற "Dispense" அழுத்தி, குணமாகாவிட்டால் அருகிலுள்ள மருத்துவமனையை அணுகவும்.',
        voiceText: 'உங்கள் அறிக்கை தயார். உங்கள் பிரச்சனை மிதமானது, தீவிரமானது அல்ல, ஆனால் கவனம் தேவை. கீழே உள்ள மருந்தைப் பெற Dispense பொத்தானை அழுத்தவும். குறையவில்லை என்றால் அருகிலுள்ள மருத்துவரை அணுகவும்.'
      },
      triage_result_severe: {
        title: 'தீவிர பிரச்சனை — உடனே மருத்துவரை அணுகவும்',
        instruction: 'உங்கள் பிரச்சனை தீவிரமானது. பச்சை நிற எல்லை கொண்ட அருகிலுள்ள மருத்துவமனைக்கு அழைக்கவும் அல்லது உடனே செல்லவும்.',
        voiceText: 'உங்கள் அறிக்கை தயார். கவனமாகக் கேளுங்கள், உங்கள் பிரச்சனை தீவிரமானது, மருத்துவரின் ஆலோசனை அவசியம். சுயமாக மருந்து எடுக்க வேண்டாம். பச்சை நிற எல்லை கொண்ட அருகிலுள்ள மருத்துவமனைக்கு அழைக்கவும் அல்லது உடனே செல்லவும்.'
      },
      triage_result_report_only: {
        title: 'உங்கள் பரிசோதனை அறிக்கை',
        instruction: 'உங்கள் மருந்து ஏற்கனவே வழங்கப்பட்டுவிட்டது. அறிக்கையைப் பார்த்து மின்னஞ்சலில் அனுப்பி வீட்டு வைத்தியங்களைப் பின்பற்றுங்கள்.',
        voiceText: 'இது உங்கள் பரிசோதனை அறிக்கை. உங்கள் மருந்து ஏற்கனவே வழங்கப்பட்டுவிட்டது. அறிக்கையைப் பார்த்து மின்னஞ்சலில் அனுப்பி வீட்டு வைத்தியங்களைப் பின்பற்றுங்கள்.'
      },
      dispense_modal: {
        title: 'மருந்து அளவை உறுதிப்படுத்தவும்',
        instruction: 'வழிமுறைகளைப் படித்து, உறுதிப்படுத்தல் பெட்டியைத் தேர்ந்தெடுத்து கட்டணத்திற்குச் செல்லவும்.',
        voiceText: 'மருந்து வழிமுறைகளைப் படித்து, உறுதிப்படுத்தல் பெட்டியில் டிக் செய்து கட்டணப் பக்கத்திற்குச் செல்லவும்.'
      },
      payment_qr: {
        title: 'QR மூலம் கட்டணம் செலுத்தவும்',
        instruction: 'QR குறியீட்டை ஸ்கேன் செய்து பணம் செலுத்தி, மருந்து வரும் வரை காத்திருக்கவும்.',
        voiceText: 'QR குறியீட்டை ஸ்கேன் செய்து கட்டணத்தை முடித்து, மருந்து வெளிவரும் வரை இந்தத் திரையில் இருக்கவும்.'
      },
      dispense_done: {
        title: 'உங்கள் மருந்தை எடுத்துக் கொள்ளுங்கள்',
        instruction: 'மருந்து தயாராக உள்ளது! இயந்திரத்திலிருந்து பாதுகாப்பாக எடுத்துக் கொள்ளுங்கள்.',
        voiceText: 'நன்றி! உங்கள் மருந்து தயாராக உள்ளது, தயவுசெய்து எடுத்துக் கொள்ளுங்கள். விரைவில் நலம் பெறுங்கள்!'
      },
      doctors: {
        title: 'அருகிலுள்ள மருத்துவர்கள்',
        instruction: 'வரைபடத்தில் அருகிலுள்ள மருத்துவமனைகளைப் பார்த்து அழைக்கவும் அல்லது வழி காணவும்.',
        voiceText: 'இவை உங்கள் அருகிலுள்ள மருத்துவமனைகள். அழைக்க அல்லது வழி காண பொத்தான்களைத் தட்டவும்.'
      }
    }
  },

  te: {
    guideButtonLabel: 'గైడ్ (Guide)',
    panelTitle: 'దశల వారీ గైడ్',
    stepWord: 'దశ',
    ofWord: '/',
    replayLabel: 'మళ్ళీ వినండి',
    muteLabel: 'శబ్దం ఆపు',
    unmuteLabel: 'శబ్దం ఆన్',
    prevLabel: 'వెనుకకు',
    nextLabel: 'తదుపరి',
    minimizeLabel: 'చిన్నది చేయి',
    expandLabel: 'గైడ్ తెరువు',
    closeLabel: 'మూసివేయి',
    speakingLabel: 'చెబుతోంది...',
    steps: {
      auth_step1: {
        title: 'రోగి వివరాలను నమోదు చేయండి',
        instruction: 'పేరు రాసి, వయసు విభాగం మరియు లింగాన్ని ఎంచుకుని ముందుకు వెళ్ళండి.',
        voiceText: 'మెడిమిత్రకు స్వాగతం! ముందుగా రోగి పేరు, వయసు విభాగం మరియు లింగాన్ని ఎంచుకుని కొనసాగండి.'
      },
      auth_step2: {
        title: 'మీ ఇమెయిల్‌తో సైన్ ఇన్ చేయండి',
        instruction: 'మీ ఇమెయిల్ మరియు పాస్‌వర్డ్ నమోదు చేయండి లేదా Google ద్వారా సైన్ ఇన్ చేయండి.',
        voiceText: 'చాలా మంచిది! ఇప్పుడు మీ ఇమెయిల్ మరియు పాస్‌వర్డ్ ఇవ్వండి లేదా Google ద్వారా సైన్ ఇన్ చేయండి.'
      },
      front: {
        title: 'మీ ఆరోగ్య సమస్యను ఎంచుకోండి',
        instruction: 'జ్వరం, తలనొప్పి, జలుబు, దద్దుర్లు లేదా కడుపు నొప్పి కార్డ్‌ను ఎంచుకుని చెక్-అప్ ప్రారంభించండి.',
        voiceText: 'ఇప్పుడు మీ ఆరోగ్య సమస్యను ఎంచుకోండి లేదా బాక్స్‌లో రాసి చెక్-అప్ ప్రారంభించండి.'
      },
      triage_chat: {
        title: '10 సులభమైన ప్రశ్నలకు సమాధానం ఇవ్వండి',
        instruction: 'ప్రతి ప్రశ్న చదివి సరైన ఎంపికపై ట్యాప్ చేయండి లేదా టైప్ చేసి పంపండి.',
        voiceText: 'ఇప్పుడు నేను పది సులభమైన ప్రశ్నలు అడుగుతాను. మీకు సరిపోయే సమాధానంపై ట్యాప్ చేయండి.'
      },
      triage_result: {
        title: 'రిపోర్ట్ చూసి మందు తీసుకోండి',
        instruction: 'రిపోర్ట్‌ను ఇమెయిల్‌లో పంపవచ్చు లేదా సూచించిన మందుకు "Dispense" బటన్ నొక్కండి.',
        voiceText: 'మీ రిపోర్ట్ సిద్ధంగా ఉంది. మందు తీసుకోవడానికి Dispense బటన్ నొక్కండి. తీవ్రమైన సమస్య అయితే ఆకుపచ్చ బోర్డర్ ఉన్న దగ్గరి క్లినిక్‌కు వెళ్ళండి.'
      },
      triage_result_mild: {
        title: 'సాధారణ సమస్య — తీవ్రమైనది కాదు',
        instruction: 'మీ సమస్య సాధారణమైనది మరియు తీవ్రమైనది కాదు. మందుకు "Dispense" నొక్కి ఇంటి చిట్కాలు పాటించండి.',
        voiceText: 'మీ రిపోర్ట్ సిద్ధంగా ఉంది. మంచి విషయం, మీ సమస్య సాధారణమైనది మరియు తీవ్రమైనది కాదు. కింద సూచించిన మందు కోసం Dispense బటన్ నొక్కి, ఇంటి చిట్కాలను పాటించండి.'
      },
      triage_result_moderate: {
        title: 'మధ్యస్థ సమస్య — జాగ్రత్త అవసరం',
        instruction: 'మీ సమస్య మధ్యస్థమైనది, తీవ్రమైనది కాదు. మందుకు "Dispense" నొక్కి, తగ్గకపోతే దగ్గరి క్లినిక్‌ను సంప్రదించండి.',
        voiceText: 'మీ రిపోర్ట్ సిద్ధంగా ఉంది. మీ సమస్య మధ్యస్థమైనది, తీవ్రమైనది కాదు, కానీ జాగ్రత్త అవసరం. కింది మందు కోసం Dispense బటన్ నొక్కండి. తగ్గకపోతే దగ్గరి క్లినిక్‌లో డాక్టర్‌ను కలవండి.'
      },
      triage_result_severe: {
        title: 'తీవ్రమైన సమస్య — వెంటనే డాక్టర్‌ను కలవండి',
        instruction: 'మీ సమస్య తీవ్రమైనది. ఆకుపచ్చ బోర్డర్ ఉన్న దగ్గరి క్లినిక్ లేదా ఆసుపత్రికి కాల్ చేయండి లేదా వెంటనే వెళ్ళండి.',
        voiceText: 'మీ రిపోర్ట్ సిద్ధంగా ఉంది. దయచేసి గమనించండి, మీ సమస్య తీవ్రమైనది మరియు డాక్టర్ పరీక్ష అవసరం. సొంతంగా మందులపై ఆధారపడకండి. ఈ పేజీలో ఆకుపచ్చ బోర్డర్ ఉన్న దగ్గరి క్లినిక్‌కు కాల్ చేయండి లేదా వెంటనే వెళ్ళండి.'
      },
      triage_result_report_only: {
        title: 'మీ చెక్-అప్ రిపోర్ట్',
        instruction: 'మీ మందు ఇప్పటికే అందించబడింది. రిపోర్ట్ చూసి ఇమెయిల్‌లో పంపి ఇంటి చిట్కాలు పాటించండి.',
        voiceText: 'ఇది మీ చెక్-అప్ రిపోర్ట్. మీ మందు ఇప్పటికే అందించబడింది. మీరు రిపోర్ట్ చూసి ఇమెయిల్‌లో పంపి ఇంటి చిట్కాలు పాటించవచ్చు.'
      },
      dispense_modal: {
        title: 'డోసేజ్‌ను నిర్ధారించండి',
        instruction: 'సూచనలను చదివి చెక్‌బాక్స్ టిక్ చేసి QR పేమెంట్‌కు వెళ్ళండి.',
        voiceText: 'దయచేసి మందు సూచనలను చదివి చెక్‌బాక్స్ టిక్ చేసి పేమెంట్‌కు కొనసాగండి.'
      },
      payment_qr: {
        title: 'QR ద్వారా చెల్లించండి',
        instruction: 'QR కోడ్ స్కాన్ చేసి చెల్లించండి మరియు మందు వచ్చే వరకు ఇక్కడే ఉండండి.',
        voiceText: 'QR కోడ్ స్కాన్ చేసి పేమెంట్ పూర్తి చేయండి. మందు వచ్చే వరకు ఇదే స్క్రీన్‌లో ఉండండి.'
      },
      dispense_done: {
        title: 'మీ మందు తీసుకోండి',
        instruction: 'మీ మందు సిద్ధంగా ఉంది! స్లాట్ నుండి తీసుకోండి. త్వరగా కోలుకోండి.',
        voiceText: 'ధన్యవాదాలు! మీ మందు సిద్ధంగా ఉంది, దయచేసి స్లాట్ నుండి తీసుకోండి. త్వరగా కోలుకోండి!'
      },
      doctors: {
        title: 'దగ్గరి డాక్టర్లు మరియు క్లినిక్‌లు',
        instruction: 'మ్యాప్‌లో దగ్గరి ఆసుపత్రులను చూసి కాల్ చేయండి లేదా దారి చూడండి.',
        voiceText: 'ఇవి మీ దగ్గరి క్లినిక్‌లు మరియు ఆసుపత్రులు. కాల్ చేయడానికి లేదా దారి చూడటానికి బటన్ నొక్కండి.'
      }
    }
  },

  gu: {
    guideButtonLabel: 'ગાઈડ (Guide)',
    panelTitle: 'પગલાવાર ગાઈડ',
    stepWord: 'પગલું',
    ofWord: '/',
    replayLabel: 'ફરી સાંભળો',
    muteLabel: 'અવાજ બંધ',
    unmuteLabel: 'અવાજ ચાલુ',
    prevLabel: 'પાછળ',
    nextLabel: 'આગળ',
    minimizeLabel: 'નાનું કરો',
    expandLabel: 'ગાઈડ ખોલો',
    closeLabel: 'બંધ કરો',
    speakingLabel: 'બોલી રહ્યા છીએ...',
    steps: {
      auth_step1: {
        title: 'દર્દીની માહિતી ભરો',
        instruction: 'દર્દીનું નામ લખો, ઉંમર જૂથ અને લિંગ પસંદ કરીને આગળ વધો.',
        voiceText: 'મેડીમિત્રમાં આપનું સ્વાગત છે! પહેલા દર્દીનું નામ લખો, ઉંમર જૂથ અને લિંગ પસંદ કરી આગળ વધો.'
      },
      auth_step2: {
        title: 'તમારા ઈમેલથી સાઇન ઇન કરો',
        instruction: 'તમારું ઈમેલ અને પાસવર્ડ દાખલ કરો અથવા Google થી સાઇન ઇન કરો.',
        voiceText: 'ખૂબ સરસ! હવે તમારું ઈમેલ અને પાસવર્ડ લખો અથવા Google થી સાઇન ઇન કરો. તમારો રિપોર્ટ આ ઈમેલ પર મોકલાશે.'
      },
      front: {
        title: 'તમારી આરોગ્ય સમસ્યા પસંદ કરો',
        instruction: 'તાવ, માથાનો દુખાવો, શરદી, ફોલ્લીઓ કે પેટમાં દુખાવો પસંદ કરી ચેક-અપ શરૂ કરો.',
        voiceText: 'હવે તમારી તકલીફ પસંદ કરો અથવા બોક્સમાં લખીને ચેક-અપ શરૂ કરો.'
      },
      triage_chat: {
        title: '10 સરળ પ્રશ્નોના જવાબ આપો',
        instruction: 'દરેક પ્રશ્ન વાંચી યોગ્ય વિકલ્પ પર ટેપ કરો અથવા જવાબ લખીને મોકલો.',
        voiceText: 'હવે હું તમને દસ સરળ પ્રશ્નો પૂછીશ. યોગ્ય વિકલ્પ પર ટેપ કરી જવાબ આપો.'
      },
      triage_result: {
        title: 'રિપોર્ટ જુઓ અને દવા લો',
        instruction: 'રિપોર્ટ ઈમેલ પર મોકલો અથવા ભલામણ કરેલ દવા માટે "Dispense" દબાવો.',
        voiceText: 'તમારો રિપોર્ટ તૈયાર છે. દવા મેળવવા Dispense બટન દબાવો. ગંભીર હોય તો લીલા બોર્ડરવાળા નજીકના ક્લિનિકનો સંપર્ક કરો.'
      },
      triage_result_mild: {
        title: 'સામાન્ય સમસ્યા — ગંભીર નથી',
        instruction: 'તમારી સમસ્યા સામાન્ય છે અને ગંભીર નથી. દવા માટે "Dispense" દબાવો અને ઘરેલું ઉપાય કરો.',
        voiceText: 'તમારો રિપોર્ટ તૈયાર છે. સારા સમાચાર, તમારી સમસ્યા સામાન્ય છે અને ગંભીર નથી. નીચે ભલામણ કરેલી દવા લેવા Dispense બટન દબાવો અને સરળ ઘરેલું ઉપાય અપનાવો.'
      },
      triage_result_moderate: {
        title: 'મધ્યમ સમસ્યા — ગંભીર નથી, કાળજી રાખો',
        instruction: 'તમારી સમસ્યા મધ્યમ છે, ગંભીર નથી. દવા માટે "Dispense" દબાવો અને આરામ ન મળે તો નજીકના ક્લિનિક જાઓ.',
        voiceText: 'તમારો રિપોર્ટ તૈયાર છે. તમારી સમસ્યા મધ્યમ છે, ગંભીર નથી, પણ કાળજી લેવી જરૂરી છે. નીચેની દવા માટે Dispense બટન દબાવો અને આરામ ન મળે તો નજીકના ક્લિનિકમાં ડોક્ટરને મળો.'
      },
      triage_result_severe: {
        title: 'ગંભીર સમસ્યા — તરત ડોક્ટરને બતાવો',
        instruction: 'તમારી સમસ્યા ગંભીર હોઈ શકે છે. લીલા બોર્ડરવાળા નજીકના ક્લિનિક પર કૉલ કરો અથવા તરત જાઓ.',
        voiceText: 'તમારો રિપોર્ટ તૈયાર છે. કૃપા કરીને ધ્યાન આપો, તમારી સમસ્યા ગંભીર છે અને ડોક્ટરને બતાવવું જરૂરી છે. જાતે દવા ન લો. આ પેજ પર લીલા બોર્ડરવાળા નજીકના ક્લિનિકમાં કૉલ કરો અથવા તરત જાઓ.'
      },
      triage_result_report_only: {
        title: 'તમારો ચેક-અપ રિપોર્ટ',
        instruction: 'તમારી દવા પહેલેથી જ મળી ગઈ છે. રિપોર્ટ જુઓ, ઈમેલ પર મોકલો અને ઘરેલું ઉપાય અપનાવો.',
        voiceText: 'આ તમારો ચેક-અપ રિપોર્ટ છે. તમારી દવા પહેલેથી જ મળી ગઈ છે. તમે રિપોર્ટ જોઈ શકો છો, ઈમેલ પર મોકલી શકો છો અને ઘરેલું ઉપાય અપનાવી શકો છો.'
      },
      dispense_modal: {
        title: 'દવાની માત્રાની પુષ્ટિ કરો',
        instruction: 'સૂચનાઓ વાંચીને ચેકબોક્સ પર ટિક કરો અને QR પેમેન્ટ માટે આગળ વધો.',
        voiceText: 'દવા લેવાની સૂચનાઓ વાંચો, ચેકબોક્સ પર ટિક કરો અને QR પેમેન્ટ માટે આગળ વધો.'
      },
      payment_qr: {
        title: 'QR કોડથી પેમેન્ટ કરો',
        instruction: 'QR કોડ સ્કેન કરી રકમ ચૂકવો અને દવા આવે ત્યાં સુધી આ જ સ્ક્રીન પર રહો.',
        voiceText: 'QR કોડ સ્કેન કરીને પેમેન્ટ પૂર્ણ કરો. દવા બહાર આવે ત્યાં સુધી આ સ્ક્રીન પર રહો.'
      },
      dispense_done: {
        title: 'તમારી દવા લઈ લો',
        instruction: 'દવા તૈયાર છે! સ્લોટમાંથી દવા લઈ લો. જલ્દી સાજા થાઓ.',
        voiceText: 'આભાર! તમારી દવા તૈયાર છે, કૃપા કરીને સ્લોટમાંથી લઈ લો. જલ્દી સાજા થાઓ!'
      },
      doctors: {
        title: 'નજીકના ડોક્ટર અને ક્લિનિક',
        instruction: 'મેપ પર નજીકના ક્લિનિક જુઓ અને કૉલ અથવા રસ્તો જોવા બટન દબાવો.',
        voiceText: 'આ તમારા નજીકના ક્લિનિક અને હોસ્પિટલ છે. કૉલ અથવા રસ્તો જોવા માટે બટન દબાવો.'
      }
    }
  }
};
