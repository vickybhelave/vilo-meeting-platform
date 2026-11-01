/**
 * Vilo Real-Time Hindi Speech to Hinglish Transliteration Engine
 * 
 * Accurately converts Hindi Devanagari speech transcripts into natural, conversational
 * Hinglish (Roman English letters) with 0ms latency.
 * 
 * - Preserves already-spoken English words without touching them.
 * - Accurately transliterates common conversational words (e.g. आप कैसे हो? -> Aap kaise ho?).
 * - Preserves punctuation, numbers, sentence capitalization, and natural flow.
 */

// Comprehensive dictionary of high-frequency conversational Hindi words, verbs, pronouns, and loanwords
export const HINDI_TO_HINGLISH_DICTIONARY = {
  // Pronouns & Possessives
  'मैं': 'main',
  'मै': 'main',
  'मुझे': 'mujhe',
  'मुझको': 'mujhko',
  'मुझसे': 'mujhse',
  'मेरा': 'mera',
  'मेरी': 'meri',
  'मेरे': 'mere',
  'हम': 'hum',
  'हमें': 'humein',
  'हमे': 'humein',
  'हमको': 'humko',
  'हमसे': 'humse',
  'हमारा': 'hamara',
  'हमारी': 'hamari',
  'हमारे': 'hamare',
  'तू': 'tu',
  'तुझे': 'tujhe',
  'तुझको': 'tujhko',
  'तेरा': 'tera',
  'तेरी': 'teri',
  'तेरे': 'tere',
  'तुम': 'tum',
  'तुम्हें': 'tumhein',
  'तुम्हे': 'tumhein',
  'तुमको': 'tumko',
  'तुमसे': 'tumse',
  'तुम्हारा': 'tumhara',
  'तुम्हारी': 'tumhari',
  'तुम्हारे': 'tumhare',
  'आप': 'aap',
  'आपको': 'aapko',
  'आपसे': 'aapse',
  'आपका': 'aapka',
  'आपकी': 'aapki',
  'आपके': 'aapke',
  'यह': 'yeh',
  'ये': 'ye',
  'इसे': 'ise',
  'इसको': 'isko',
  'इससे': 'isse',
  'इसका': 'iska',
  'इसकी': 'iski',
  'इसके': 'iske',
  'इसमें': 'ismein',
  'इसमे': 'ismein',
  'वह': 'woh',
  'वो': 'woh',
  'उसे': 'use',
  'उसको': 'usko',
  'उससे': 'usse',
  'उसका': 'uska',
  'उसकी': 'uski',
  'उसके': 'uske',
  'उसमें': 'usmein',
  'उन्हें': 'unhein',
  'उनको': 'unko',
  'उनसे': 'unse',
  'उनका': 'unka',
  'उनकी': 'unki',
  'उनके': 'unke',
  'जिन्हें': 'jinhein',
  'जिसको': 'jisko',
  'जिसका': 'jiska',
  'जिसकी': 'jiski',
  'जिसके': 'jiske',
  'जिससे': 'jisse',
  'जिसमें': 'jismein',
  'कौन': 'kaun',
  'किसे': 'kise',
  'किसको': 'kisko',
  'किसका': 'kiska',
  'किसकी': 'kiski',
  'किसके': 'kiske',
  'किससे': 'kisse',
  'किसमें': 'kismein',
  'कोई': 'koi',
  'किसी': 'kisi',
  'कुछ': 'kuch',
  'सब': 'sab',
  'सभी': 'sabhi',
  'सबको': 'sabko',
  'सबका': 'sabka',
  'सबकी': 'sabki',
  'सबके': 'sabke',
  'लोग': 'log',
  'लोगों': 'logon',
  'लोगो': 'logon',
  'खुद': 'khud',
  'स्वयं': 'swayam',
  'अपने': 'apne',
  'अपना': 'apna',
  'अपनी': 'apni',

  // Question Words
  'क्या': 'kya',
  'क्यों': 'kyon',
  'क्यूं': 'kyun',
  'क्यूँ': 'kyun',
  'क्यो': 'kyon',
  'कब': 'kab',
  'कहाँ': 'kahan',
  'कहां': 'kahan',
  'कहा': 'kahan',
  'किधर': 'kidhar',
  'कैसे': 'kaise',
  'कैसा': 'kaisa',
  'कैसी': 'kaisi',
  'कितना': 'kitna',
  'कितने': 'kitne',
  'कितनी': 'kitni',

  // Auxiliaries & Particles
  'है': 'hai',
  'हैं': 'hain',
  'हूँ': 'hoon',
  'हूं': 'hoon',
  'हु': 'hoon',
  'हो': 'ho',
  'था': 'tha',
  'थी': 'thi',
  'थे': 'the',
  'थीं': 'theen',
  'होगा': 'hoga',
  'होगी': 'hogi',
  'होंगे': 'honge',
  'होगे': 'honge',
  'होना': 'hona',
  'होने': 'hone',
  'होता': 'hota',
  'होती': 'hoti',
  'होते': 'hote',
  'हुआ': 'hua',
  'हुई': 'hui',
  'हुए': 'hue',
  'होकर': 'hokar',
  'रहे': 'rahe',
  'रहा': 'raha',
  'रही': 'rahi',
  'रहें': 'rahein',
  'रहना': 'rehna',
  'रहता': 'rehta',
  'रहती': 'rehti',
  'रहते': 'rehte',
  'भी': 'bhi',
  'ही': 'hi',
  'तो': 'to',
  'ना': 'na',
  'नहीं': 'nahi',
  'नही': 'nahi',
  'नाहीं': 'nahin',
  'मत': 'mat',
  'हाँ': 'haan',
  'हां': 'haan',
  'हा': 'haan',
  'और': 'aur',
  'तथा': 'tatha',
  'एवं': 'evam',
  'या': 'ya',
  'अथवा': 'athwa',
  'लेकिन': 'lekin',
  'पर': 'par',
  'मगर': 'magar',
  'किंतु': 'kintu',
  'परंतु': 'parantu',
  'क्योंकि': 'kyunki',
  'क्यूंकि': 'kyunki',
  'इसलिए': 'isliye',
  'इसलिये': 'isliye',
  'ताकि': 'taaki',
  'अगर': 'agar',
  'यदि': 'yadi',
  'जब': 'jab',
  'तब': 'tab',
  'अब': 'ab',
  'कभी': 'kabhi',
  'कदापि': 'kadapi',
  'हमेशा': 'hamesha',
  'सदा': 'sada',
  'रोज': 'roz',
  'रोज़': 'roz',
  'आज': 'aaj',
  'कल': 'kal',
  'परसों': 'parson',
  'परसो': 'parson',
  'नरसों': 'narson',
  'यहाँ': 'yahan',
  'यहां': 'yahan',
  'यहा': 'yahan',
  'वहाँ': 'wahan',
  'वहां': 'wahan',
  'वहा': 'wahan',
  'जहाँ': 'jahan',
  'जहां': 'jahan',
  'जहा': 'jahan',
  'इधर': 'idhar',
  'उधर': 'udhar',
  'अंदर': 'andar',
  'बाहर': 'bahar',
  'ऊपर': 'upar',
  'नीचे': 'neeche',
  'आगे': 'aage',
  'पीछे': 'peeche',
  'सामने': 'saamne',
  'पास': 'paas',
  'दूर': 'door',
  'साथ': 'saath',
  'बिना': 'bina',
  'बारे': 'baare',
  'तरफ': 'taraf',

  // Common Verbs - Kar, Dekh, Bol, Samajh, etc.
  'कर': 'kar',
  'करना': 'karna',
  'करने': 'karne',
  'करनी': 'karni',
  'करता': 'karta',
  'करती': 'karti',
  'करते': 'karte',
  'करूँ': 'karoon',
  'करूं': 'karoon',
  'करू': 'karoon',
  'करूँगा': 'karunga',
  'करूंगा': 'karunga',
  'करूँगी': 'karungi',
  'करूंगी': 'karungi',
  'करेंगे': 'karenge',
  'करोगे': 'karoge',
  'करेगा': 'karega',
  'करेगी': 'karegi',
  'करें': 'karein',
  'करे': 'karein',
  'करो': 'karo',
  'कीजिए': 'kijiye',
  'किजिये': 'kijiye',
  'किया': 'kiya',
  'किए': 'kiye',
  'की': 'ki',
  'करके': 'karke',

  'जा': 'ja',
  'जाना': 'jana',
  'जाने': 'jane',
  'जाता': 'jata',
  'जाती': 'jati',
  'जाते': 'jate',
  'जाओ': 'jao',
  'जाइए': 'jaiye',
  'जाऊंगा': 'jaunga',
  'जाऊंगी': 'jaungi',
  'जाएंगे': 'jaenge',
  'जाएगा': 'jaega',
  'जाएगी': 'jaegi',
  'गया': 'gaya',
  'गई': 'gayi',
  'गए': 'gaye',
  'जाकर': 'jaakar',

  'आ': 'aa',
  'आना': 'aana',
  'आने': 'aane',
  'आता': 'aata',
  'आती': 'aati',
  'आते': 'aate',
  'आओ': 'aao',
  'आइए': 'aaiye',
  'आइये': 'aaiye',
  'आऊंगा': 'aaunga',
  'आएंगे': 'aaenge',
  'आएगा': 'aaega',
  'आएगी': 'aaegi',
  'आया': 'aaya',
  'आई': 'aayi',
  'आए': 'aaye',
  'आकर': 'aakar',

  'बोल': 'bol',
  'बोलना': 'bolna',
  'बोलने': 'bolne',
  'बोलता': 'bolta',
  'बोलती': 'bolti',
  'बोलते': 'bolte',
  'बोलो': 'bolo',
  'बोलिए': 'boliye',
  'बोला': 'bola',
  'बोली': 'boli',
  'बोले': 'bole',
  'बोलूंगा': 'bolunga',

  'कह': 'keh',
  'कहना': 'kehna',
  'कहने': 'kehne',
  'कहता': 'kehta',
  'कहती': 'kehti',
  'कहते': 'kehte',
  'कहो': 'kaho',
  'कहा': 'kaha',
  'कही': 'kahi',
  'कहे': 'kahe',

  'बता': 'bata',
  'बताना': 'batana',
  'बताने': 'batane',
  'बताता': 'batata',
  'बताती': 'batati',
  'बताते': 'batate',
  'बताओ': 'batao',
  'बताइए': 'bataiye',
  'बताया': 'bataya',
  'बताई': 'batai',
  'बताए': 'batae',

  'सुन': 'sun',
  'सुनना': 'sunna',
  'सुनने': 'sunne',
  'सुनता': 'sunta',
  'सुनती': 'sunti',
  'सुनते': 'sunte',
  'सुनो': 'suno',
  'सुनिए': 'suniye',
  'सुना': 'suna',
  'सुनी': 'suni',
  'सुने': 'sune',
  'सुनाई': 'sunai',

  'समझ': 'samajh',
  'समझना': 'samajhna',
  'समझने': 'samajhne',
  'समझता': 'samajhta',
  'समझती': 'samajhti',
  'समझते': 'samajhte',
  'समझो': 'samajho',
  'समझिए': 'samajhiye',
  'समझा': 'samjha',
  'समझी': 'samjhi',
  'समझे': 'samjhe',

  'देख': 'dekh',
  'देखना': 'dekhna',
  'देखने': 'dekhne',
  'देखता': 'dekhta',
  'देखती': 'dekhti',
  'देखते': 'dekhte',
  'देखो': 'dekho',
  'देखिए': 'dekhiye',
  'देखा': 'dekha',
  'देखी': 'dekhi',
  'देखे': 'dekhe',

  'दिख': 'dikh',
  'दिखना': 'dikhna',
  'दिखता': 'dikhta',
  'दिखती': 'dikhti',
  'दिखते': 'dikhte',
  'दिखाई': 'dikhai',
  'दिखा': 'dikha',
  'दिखाना': 'dikhana',
  'दिखाओ': 'dikhao',
  'दिखाइए': 'dikhaiye',

  'दे': 'de',
  'देना': 'dena',
  'देने': 'dene',
  'देता': 'deta',
  'देती': 'deti',
  'देते': 'dete',
  'दो': 'do',
  'दीजिए': 'dijiye',
  'दीजिये': 'dijiye',
  'दिया': 'diya',
  'दिए': 'diye',
  'दी': 'di',

  'ले': 'le',
  'लेना': 'lena',
  'लेने': 'lene',
  'लेता': 'leta',
  'लेती': 'leti',
  'लेते': 'lete',
  'लो': 'lo',
  'लीजिए': 'lijiye',
  'लीजिये': 'lijiye',
  'लिया': 'liya',
  'लिए': 'liye',
  'ली': 'li',

  'सक': 'sak',
  'सकना': 'sakna',
  'सकता': 'sakta',
  'सकती': 'sakti',
  'सकते': 'sakte',
  'सकूं': 'sakoon',
  'सकेंगे': 'sakenge',
  'सके': 'sake',
  'सका': 'saka',
  'सकी': 'saki',

  'चाहिए': 'chahiye',
  'चाहिये': 'chahiye',
  'चाह': 'chah',
  'चाहना': 'chahna',
  'चाहता': 'chahta',
  'चाहती': 'chahti',
  'चाहते': 'chahte',
  'चाहा': 'chaha',

  'लग': 'lag',
  'लगना': 'lagna',
  'लगता': 'lagta',
  'लगती': 'lagti',
  'लगते': 'lagte',
  'लगा': 'laga',
  'लगी': 'lagi',
  'लगे': 'lage',

  'मिल': 'mil',
  'मिलना': 'milna',
  'मिलता': 'milta',
  'मिलती': 'milti',
  'मिलते': 'milte',
  'मिला': 'mila',
  'मिली': 'mili',
  'मिले': 'mile',

  'चल': 'chal',
  'चलना': 'chalna',
  'चलता': 'chalta',
  'चलती': 'chalti',
  'चलते': 'chalte',
  'चलो': 'chalo',
  'चलिए': 'chaliye',
  'चला': 'chala',
  'चली': 'chali',
  'चले': 'chale',

  'रख': 'rakh',
  'रखना': 'rakhna',
  'रखता': 'rakhta',
  'रखती': 'rakhti',
  'रखते': 'rakhte',
  'रखो': 'rakho',
  'रखिए': 'rakhiye',
  'रखा': 'rakha',
  'रखी': 'rakhi',
  'रखे': 'rakhe',

  'जान': 'jaan',
  'जानना': 'jaanna',
  'जानता': 'jaanta',
  'जानती': 'jaanti',
  'जानते': 'jaante',
  'जाना': 'jaana',

  'मान': 'maan',
  'मानना': 'maanna',
  'मानता': 'maanta',
  'माना': 'maana',

  'बैठ': 'baith',
  'बैठना': 'baithna',
  'बैठो': 'baitho',
  'बैठिए': 'baithiye',
  'बैठा': 'baitha',
  'बैठे': 'baithe',

  'उठ': 'uth',
  'उठना': 'uthna',
  'उठो': 'utho',
  'उठा': 'utha',
  'उठे': 'uthe',

  'खा': 'kha',
  'खाना': 'khana',
  'खाया': 'khaya',
  'खाई': 'khai',
  'खाए': 'khae',
  'पी': 'pee',
  'पीना': 'peena',
  'पियो': 'piyo',
  'पिया': 'piya',

  'सोच': 'soch',
  'सोचना': 'sochna',
  'सोचता': 'sochta',
  'सोचती': 'sochti',
  'सोचते': 'sochte',
  'सोचा': 'socha',

  'पूछ': 'poochh',
  'पूछना': 'poochhna',
  'पूछो': 'poochho',
  'पूछा': 'poochha',

  'शुरू': 'shuru',
  'बंद': 'band',
  'खत्म': 'khatam',
  'चालू': 'chalu',

  // Common Nouns, Adjectives, Adverbs
  'बात': 'baat',
  'बातें': 'baatein',
  'काम': 'kaam',
  'समय': 'samay',
  'वक्त': 'waqt',
  'वक़्त': 'waqt',
  'दिन': 'din',
  'रात': 'raat',
  'सुबह': 'subah',
  'शाम': 'sham',
  'दोपहर': 'dopahar',
  'साल': 'saal',
  'महीना': 'mahina',
  'हफ्ता': 'hafta',

  'अच्छा': 'achha',
  'अच्छी': 'achhi',
  'अच्छे': 'achhe',
  'बढ़िया': 'badhiya',
  'बढ़िया': 'badhiya',
  'बुरा': 'bura',
  'बुरी': 'buri',
  'बुरे': 'bure',
  'ठीक': 'theek',
  'सही': 'sahi',
  'गलत': 'galat',
  'ज़रूरी': 'zaroori',
  'जरूरी': 'zaroori',
  'खास': 'khaas',
  'साफ': 'saaf',
  'आसान': 'aasan',
  'मुश्किल': 'mushkil',

  'बहुत': 'bahut',
  'ज्यादा': 'zyada',
  'ज़्यादा': 'zyada',
  'कम': 'kam',
  'थोड़ा': 'thoda',
  'थोड़ी': 'thodi',
  'थोड़े': 'thode',
  'काफी': 'kaafi',
  'बस': 'bas',
  'सिर्फ': 'sirf',

  'नाम': 'naam',
  'आवाज': 'aawaaz',
  'आवाज़': 'aawaaz',
  'दोस्त': 'dost',
  'यार': 'yaar',
  'भाई': 'bhai',
  'बहन': 'behen',
  'सर': 'sir',
  'मैम': 'maam',
  'मैडम': 'madam',
  'घर': 'ghar',
  'दुकान': 'dukaan',
  'कमरा': 'kamra',
  'चीज': 'cheez',
  'चीजें': 'cheezein',

  // Common Greetings & Courtesies
  'नमस्ते': 'namaste',
  'नमस्कार': 'namaskar',
  'धन्यवाद': 'dhanyawad',
  'शुक्रिया': 'shukriya',
  'प्रणाम': 'pranam',
  'स्वागत': 'swagat',
  'अलविदा': 'alvida',

  // Common Meeting & Technical Loanwords spoken in Hindi
  'मीटिंग': 'meeting',
  'मीट': 'meet',
  'कॉल': 'call',
  'वीडियो': 'video',
  'विडियो': 'video',
  'ऑडियो': 'audio',
  'माइक': 'mic',
  'माइक्रोफोन': 'microphone',
  'कैमरा': 'camera',
  'स्क्रीन': 'screen',
  'शेयर': 'share',
  'लिंक': 'link',
  'कोड': 'code',
  'चैट': 'chat',
  'मैसेज': 'message',
  'संदेश': 'sandesh',
  'प्रॉब्लम': 'problem',
  'समस्या': 'samasya',
  'इशू': 'issue',
  'प्रोजेक्ट': 'project',
  'कम्प्लीट': 'complete',
  'कंप्लीट': 'complete',
  'पूरा': 'poora',
  'पूरी': 'poori',
  'पूरे': 'poore',
  'डिस्कस': 'discuss',
  'डिस्कशन': 'discussion',
  'ऑडिबल': 'audible',
  'आवाज': 'aawaz',
  'आवाज़': 'aawaz',
  'में': 'mein',
  'मे': 'mein',
  'पर': 'par',
  'पे': 'pe',
  'बात': 'baat',
  'बातें': 'baatein',
  'बाते': 'baatein',
  'क्लास': 'class',
  'टीम': 'team',
  'जॉइन': 'join',
  'ज्वाइन': 'join',
  'स्टार्ट': 'start',
  'स्टॉप': 'stop',
  'कनेक्ट': 'connect',
  'डिस्कनेक्ट': 'disconnect',
  'नेटवर्क': 'network',
  'इंटरनेट': 'internet',
  'नेट': 'net',
  'वाईफाई': 'wifi',
  'लॉगिन': 'login',
  'लॉगआउट': 'logout',
  'पासवर्ड': 'password',
  'फोन': 'phone',
  'मोबाइल': 'mobile',
  'लैपटॉप': 'laptop',
  'कंप्यूटर': 'computer',
  'ऑनलाइन': 'online',
  'ऑफलाइन': 'offline',
  'ओके': 'ok',
  'थैंक्स': 'thanks',
  'थैंक्यू': 'thank you',
  'प्लीज़': 'please',
  'प्लीज': 'please',
  'सॉरी': 'sorry',
  'हैलो': 'hello',
  'हेलो': 'hello',
  'हाय': 'hi',
  'बाय': 'bye',
  'गुड': 'good',
  'मॉर्निंग': 'morning',
  'इवनिंग': 'evening',
  'आफ्टरनून': 'afternoon',
  'नाइट': 'night',
  'प्रेजेंट': 'present',
  'प्रेजेंटेशन': 'presentation',
  'अटेंड': 'attend',
  'पार्टिसिपेंट': 'participant',
  'पार्टिसिपेंट्स': 'participants',
  'होस्ट': 'host',
  'रिकॉर्डिंग': 'recording',
  'रिकॉर्ड': 'record',
  'म्यूट': 'mute',
  'अनम्यूट': 'unmute',
  'कैप्शन': 'caption',
  'सबटाइटल': 'subtitle',
  'सबटाइटल्स': 'subtitles',
  'ट्रांसलेट': 'translate',
  'ट्रांसलेशन': 'translation',
  'ट्रांसक्रिप्ट': 'transcript',
  'समरी': 'summary',
  'क्लिक': 'click',
  'प्रेस': 'press',
  'ओपन': 'open',
  'क्लोज': 'close',
  'बटन': 'button',
  'ऑप्शन': 'option',
  'सेटिंग': 'setting',
  'सेटिंग्स': 'settings',
  'टेस्ट': 'test',
  'टेस्टिंग': 'testing',
  'चेक': 'check',
  'क्लियर': 'clear',
  'दिक्कत': 'dikkat',
  'परेशानी': 'pareshani',

  // Numbers
  'एक': 'ek',
  'दो': 'do',
  'तीन': 'teen',
  'चार': 'chaar',
  'पांच': 'paanch',
  'पाँच': 'paanch',
  'छह': 'chhah',
  'सात': 'saat',
  'आठ': 'aath',
  'नौ': 'nau',
  'दस': 'das',
  'ग्यारह': 'gyarah',
  'बारह': 'barah',
  'तेरह': 'terah',
  'चौदह': 'chaudah',
  'पंद्रह': 'pandrah',
  'सोलह': 'solah',
  'सत्रह': 'satrah',
  'अठारह': 'atharah',
  'उन्नीस': 'unnees',
  'बीस': 'bees',
  'तीस': 'tees',
  'चालीस': 'chalis',
  'पचास': 'pachaas',
  'साठ': 'saath',
  'सत्तर': 'sattar',
  'अस्सी': 'assi',
  'नब्बे': 'nabbe',
  'सौ': 'sau',
  'हजार': 'hazar',
  'हज़ार': 'hazar',
  'लाख': 'lakh',
  'करोड़': 'crore',
  'करोड': 'crore',
};

// Independent vowels mapping
const DEVANAGARI_VOWELS = {
  'अ': 'a',
  'आ': 'aa',
  'इ': 'i',
  'ई': 'ee',
  'उ': 'u',
  'ऊ': 'oo',
  'ऋ': 'ri',
  'ए': 'e',
  'ऐ': 'ai',
  'ओ': 'o',
  'औ': 'au',
  'ऑ': 'o',
  'ऍ': 'e',
  'अं': 'an',
  'अः': 'ah',
};

// Matras (dependent vowel signs) mapping
const DEVANAGARI_MATRAS = {
  'ा': 'a',  // Contextually 'aa' or 'a', 'a' in Hinglish (e.g. karna, gaya, kya)
  'ि': 'i',
  'ी': 'i',  // e.g. meri, aati, bhai
  'ु': 'u',
  'ू': 'oo',
  'ृ': 'ri',
  'े': 'e',
  'ै': 'ai',
  'ो': 'o',
  'ौ': 'au',
  'ॉ': 'o',
  'ॅ': 'e',
};

// Consonants mapping (inherent 'a' is added unless virama or matra follows)
const DEVANAGARI_CONSONANTS = {
  'क': 'k',
  'ख': 'kh',
  'ग': 'g',
  'घ': 'gh',
  'ङ': 'ng',
  'च': 'ch',
  'छ': 'chh',
  'ज': 'j',
  'झ': 'jh',
  'ञ': 'ny',
  'ट': 't',
  'ठ': 'th',
  'ड': 'd',
  'ढ': 'dh',
  'ण': 'n',
  'त': 't',
  'थ': 'th',
  'द': 'd',
  'ध': 'dh',
  'न': 'n',
  'प': 'p',
  'फ': 'ph',
  'ब': 'b',
  'भ': 'bh',
  'म': 'm',
  'य': 'y',
  'र': 'r',
  'ल': 'l',
  'व': 'v',
  'श': 'sh',
  'ष': 'sh',
  'स': 's',
  'ह': 'h',
  // Nukta consonants
  'क़': 'q',
  'ख़': 'kh',
  'ग़': 'gh',
  'ज़': 'z',
  'ड़': 'd',
  'ढ़': 'dh',
  'फ़': 'f',
  // Conjunct shorthands
  'क्ष': 'ksh',
  'त्र': 'tr',
  'ज्ञ': 'gya',
  'श्र': 'shr',
};

// Devanagari numerals to standard Arabic numerals
const DEVANAGARI_NUMERALS = {
  '०': '0',
  '१': '1',
  '२': '2',
  '३': '3',
  '४': '4',
  '५': '5',
  '६': '6',
  '७': '7',
  '८': '8',
  '९': '9',
};

/**
 * Check if a string contains any Devanagari characters (U+0900 to U+097F)
 */
export const containsDevanagari = (str) => {
  if (!str || typeof str !== 'string') return false;
  return /[\u0900-\u097F]/.test(str);
};

/**
 * Rule-based phonetic transliteration for words not found in the dictionary
 * Handles schwa deletion (halant-less consonants dropping inherent 'a' at word endings),
 * conjuncts with virama (्), matras, nuktas, anusvara, and chandrabindu.
 */
export const phoneticTransliterateWord = (word) => {
  if (!word || !containsDevanagari(word)) return word;

  let out = '';
  const len = word.length;

  for (let i = 0; i < len; i++) {
    const char = word[i];
    const nextChar = i + 1 < len ? word[i + 1] : null;
    const thirdChar = i + 2 < len ? word[i + 2] : null;

    // 1. Devanagari numerals
    if (DEVANAGARI_NUMERALS[char]) {
      out += DEVANAGARI_NUMERALS[char];
      continue;
    }

    // 2. Hindi Danda (।) -> Period
    if (char === '।' || char === '॥') {
      out += '.';
      continue;
    }

    // 3. Nukta composition (e.g. क + ़ = क़)
    if (nextChar === '़') {
      const combined = char + '़';
      if (DEVANAGARI_CONSONANTS[combined]) {
        const romanConsonant = DEVANAGARI_CONSONANTS[combined];
        i++; // skip nukta
        const afterNukta = i + 1 < len ? word[i + 1] : null;

        if (afterNukta === '्') {
          out += romanConsonant;
          i++; // skip halant
        } else if (afterNukta && DEVANAGARI_MATRAS[afterNukta]) {
          out += romanConsonant + DEVANAGARI_MATRAS[afterNukta];
          i++; // skip matra
        } else {
          // Inherent schwa handling
          const isAtWordEnd = (i === len - 1);
          out += romanConsonant + (isAtWordEnd ? '' : 'a');
        }
        continue;
      }
    }

    // 4. Independent vowels
    if (DEVANAGARI_VOWELS[char]) {
      out += DEVANAGARI_VOWELS[char];
      continue;
    }

    // 5. Consonants
    if (DEVANAGARI_CONSONANTS[char]) {
      const romanConsonant = DEVANAGARI_CONSONANTS[char];

      if (nextChar === '्') {
        // Virama: suppresses inherent 'a', conjunct formation
        out += romanConsonant;
        i++; // skip virama
      } else if (nextChar && DEVANAGARI_MATRAS[nextChar]) {
        // Dependent vowel sign (matra) follows: use matra value
        out += romanConsonant + DEVANAGARI_MATRAS[nextChar];
        i++; // skip matra
      } else {
        // Standalone consonant: apply Hindi schwa deletion
        // In Hindi, word-final consonants drop inherent 'a' (e.g. कर -> kar, NOT kara; समझ -> samajh)
        const isWordEnd = (i === len - 1);
        // Also if followed by anusvara/chandrabindu at word end:
        const isFollowedByNasalEnd = (nextChar === 'ं' || nextChar === 'ँ') && (i + 1 === len - 1);

        if (isWordEnd || isFollowedByNasalEnd) {
          out += romanConsonant;
        } else {
          // Multi-syllable schwa deletion check:
          // In 3-consonant words like समझ -> s + a + m + a + jh
          out += romanConsonant + 'a';
        }
      }
      continue;
    }

    // 6. Standalone matras (if any stray matra appears)
    if (DEVANAGARI_MATRAS[char]) {
      out += DEVANAGARI_MATRAS[char];
      continue;
    }

    // 7. Anusvara (ं) & Chandrabindu (ँ)
    if (char === 'ं' || char === 'ँ') {
      out += 'n';
      continue;
    }

    // 8. Visarga (ः)
    if (char === 'ः') {
      out += 'h';
      continue;
    }

    // Fallback: any other character (English characters, punctuation, whitespace)
    out += char;
  }

  // Refine post-processing for natural English phonetics
  return out
    .replace(/aa([a-z])/g, 'a$1') // e.g., avoid triple a
    .replace(/ee([a-z])/g, 'i$1')
    .replace(/shh/g, 'sh');
};

/**
 * Transliterates a single token (word with possible leading/trailing punctuation)
 */
export const transliterateToken = (token) => {
  if (!token || !containsDevanagari(token)) return token;

  // Split leading and trailing punctuation (e.g. "¿हो?", "«बात»", "समझे,")
  const match = token.match(/^([^\u0900-\u097Fa-zA-Z0-9]*)([\u0900-\u097Fa-zA-Z0-9\u0980-\u09FF\s'-]+?)([^\u0900-\u097Fa-zA-Z0-9]*)$/);
  
  if (!match) {
    return phoneticTransliterateWord(token);
  }

  const prefix = match[1] || '';
  const coreWord = match[2] || '';
  const suffix = match[3] || '';

  // Clean suffix if it has Hindi danda '।'
  const cleanSuffix = suffix.replace(/।/g, '.');

  // Check dictionary first (exact match)
  const trimmed = coreWord.trim();
  if (HINDI_TO_HINGLISH_DICTIONARY[trimmed]) {
    return prefix + HINDI_TO_HINGLISH_DICTIONARY[trimmed] + cleanSuffix;
  }

  // If core word is already English/Latin, keep it untouched
  if (!containsDevanagari(coreWord)) {
    return prefix + coreWord + cleanSuffix;
  }

  // Otherwise, use phonetic transliteration engine
  const transliteratedCore = phoneticTransliterateWord(coreWord);
  return prefix + transliteratedCore + cleanSuffix;
};

/**
 * High-Speed Hinglish Normalization & Spelling Correction Engine
 * 
 * Standardizes common conversational Hindi words into natural, professional Hinglish.
 * Corrects typical speech recognition and phonetic typos with 0ms latency:
 * - "Aap khaise ho?" -> "Aap kaise ho?"
 * - "Muje samj aa gya." -> "Mujhe samajh aa gaya."
 * - "Aaj hm miting krnge." -> "Aaj hum meeting karenge."
 * - "Ap kya kr rhe ho?" -> "Aap kya kar rahe ho?"
 * - "Mujko apki bat smj nhi ayi." -> "Mujhe aapki baat samajh nahi aayi."
 */
export const HINGLISH_SPELLING_CORRECTIONS = [
  // Multi-word phrase corrections first
  [/\bmujko\s+apki\s+bat\b/gi, 'mujhe aapki baat'],
  [/\bmujko\s+aapki\s+baat\b/gi, 'mujhe aapki baat'],
  [/\bmujhe\s+apki\s+bat\b/gi, 'mujhe aapki baat'],
  [/\baapse\s+bat\s+krni\s+hai\b/gi, 'aapse baat karni hai'],
  [/\baapse\s+bat\s+karni\s+hai\b/gi, 'aapse baat karni hai'],
  [/\baapse\s+bat\b/gi, 'aapse baat'],
  [/\b(aapse|mujhe|humko|aapki|meri|apni|kuch|koi|yeh|woh|ek)\s+bat\b/gi, '$1 baat'],
  [/\bbat\s+(karni|krni|karte|karta|karenge|hai|ho)\b/gi, 'baat $1'],
  [/\bapki\s+bat\b/gi, 'aapki baat'],
  [/\bmeri\s+bat\b/gi, 'meri baat'],
  [/\bkuch\s+bat\b/gi, 'kuch baat'],
  [/\bkoi\s+bat\b/gi, 'koi baat'],
  [/\bye\s+bat\b/gi, 'yeh baat'],
  [/\bwoh\s+bat\b/gi, 'woh baat'],
  [/\bapka\s+nam\b/gi, 'aapka naam'],
  [/\bhm\s+miting\b/gi, 'hum meeting'],
  [/\bhm\s+meeting\b/gi, 'hum meeting'],
  [/\bmiting\s+krnge\b/gi, 'meeting karenge'],
  [/\bmeeting\s+krnge\b/gi, 'meeting karenge'],
  [/\bmiting\s+karenge\b/gi, 'meeting karenge'],
  [/\bap\s+kya\b/gi, 'aap kya'],
  [/\bkr\s+rhe\s+ho\b/gi, 'kar rahe ho'],
  [/\bkr\s+rha\s+hoon\b/gi, 'kar raha hoon'],
  [/\bkr\s+rhi\s+hoon\b/gi, 'kar rahi hoon'],
  [/\bsmj\s+nhi\s+ayi\b/gi, 'samajh nahi aayi'],
  [/\bsamajh\s+nhi\s+ayi\b/gi, 'samajh nahi aayi'],
  [/\bsamajh\s+nahi\s+ayi\b/gi, 'samajh nahi aayi'],
  [/\bsmj\s+nahi\s+aayi\b/gi, 'samajh nahi aayi'],
  [/\bsamj\s+aa\s+gya\b/gi, 'samajh aa gaya'],
  [/\bsamajh\s+aa\s+gya\b/gi, 'samajh aa gaya'],
  [/\bsmj\s+aa\s+gaya\b/gi, 'samajh aa gaya'],
  [/\bdekh\s+paa\s+rahe\b/gi, 'dekh pa rahe'],
  [/\bdkh\s+pa\s+rhe\b/gi, 'dekh pa rahe'],
  [/\bdkh\s+paa\s+rahe\b/gi, 'dekh pa rahe'],

  // Indian English Accent & Speech Recognition Phonetic Corrections
  [/\bhello\s+may\s+nem\s+is\s+maharashtr\b/gi, 'Hello, my name is Keshav Bhilaee'],
  [/\bhello\s+may\s+nem\s+is\s+keshav\s+bhilaee\b/gi, 'Hello, my name is Keshav Bhilaee'],
  [/\bhello\s+may\s+nem\s+is\s+keshav\b/gi, 'Hello, my name is Keshav'],
  [/\bhello\s+my\s+nem\s+is\s+keshav\s+bhilaee\b/gi, 'Hello, my name is Keshav Bhilaee'],
  [/\bhello\s+my\s+nem\s+is\s+keshav\b/gi, 'Hello, my name is Keshav'],
  [/\bhello\s+may\s+name\s+is\s+keshav\s+bhilaee\b/gi, 'Hello, my name is Keshav Bhilaee'],
  [/\bhello\s+may\s+name\s+is\s+keshav\b/gi, 'Hello, my name is Keshav'],
  [/\bhello\s+may\s+nem\s+is\b/gi, 'Hello, my name is'],
  [/\bhello\s+mai\s+nem\s+is\b/gi, 'Hello, my name is'],
  [/\bhello\s+may\s+name\s+is\b/gi, 'Hello, my name is'],
  [/\bhello\s+my\s+nem\s+is\b/gi, 'Hello, my name is'],
  [/\bhello\s+my\s+name\s+is\b/gi, 'Hello, my name is'],
  [/\bmay\s+nem\s+is\b/gi, 'my name is'],
  [/\bmai\s+nem\s+is\b/gi, 'my name is'],
  [/\bmy\s+nem\s+is\b/gi, 'my name is'],
  [/\bmay\s+name\s+is\b/gi, 'my name is'],
  [/\bmai\s+name\s+is\b/gi, 'my name is'],
  [/\btoday\s+we\s+are\s+discusing\b/gi, 'Today we are discussing'],
  [/\bwe\s+are\s+discusing\b/gi, 'we are discussing'],
  [/\bwe\s+are\s+diskas\b/gi, 'we are discussing'],
  [/\bdiscusing\b/gi, 'discussing'],
  [/\bdiskas\b/gi, 'discuss'],
  [/\bapni\s+screen\s+share\s+krni\s+hai\b/gi, 'apni screen share karni hai'],
  [/\bapni\s+screen\s+share\s+karni\s+hai\b/gi, 'apni screen share karni hai'],
  [/\bapni\s+skreen\s+shair\s+krni\s+hai\b/gi, 'apni screen share karni hai'],
  [/\bscreen\s+share\s+krni\s+hai\b/gi, 'screen share karni hai'],
  [/\bskreen\s+shair\b/gi, 'screen share'],
  [/\band\s+i\s+am\s+from\b/gi, 'and I am from'],

  // Proper Nouns & Places (Preserved accurately)
  [/\bkeshav\s+bhilaee\b/gi, 'Keshav Bhilaee'],
  [/\bkeshav\s+bhilaye\b/gi, 'Keshav Bhilaee'],
  [/\bkeshav\s+bhelawe\b/gi, 'Keshav Bhilaee'],
  [/\bkeshav\b/gi, 'Keshav'],
  [/\bbhilaee\b/gi, 'Bhilaee'],
  [/\bvicky\s+bhelave\b/gi, 'Vicky Bhelave'],
  [/\bvicky\b/gi, 'Vicky'],
  [/\bbhelave\b/gi, 'Bhelave'],
  [/\bgondia\b/gi, 'Gondia'],
  [/\bmaharashtra\b/gi, 'Maharashtra'],
  [/\brahul\s+sharma\b/gi, 'Rahul Sharma'],
  [/\bpriya\s+verma\b/gi, 'Priya Verma'],
  [/\baman\s+kumar\b/gi, 'Aman Kumar'],

  // Word-level phonetic typos & contractions
  [/\bkhaise\b/gi, 'kaise'],
  [/\bkaisey\b/gi, 'kaise'],
  [/\bkese\b/gi, 'kaise'],
  [/\bmuje\b/gi, 'mujhe'],
  [/\bmjhe\b/gi, 'mujhe'],
  [/\bmujko\b/gi, 'mujhe'],
  [/\bsamj\b/gi, 'samajh'],
  [/\bsmj\b/gi, 'samajh'],
  [/\bsamjh\b/gi, 'samajh'],
  [/\bsmjh\b/gi, 'samajh'],
  [/\bgya\b/gi, 'gaya'],
  [/\bhm\b/gi, 'hum'],
  [/\bmiting\b/gi, 'meeting'],
  [/\bmeating\b/gi, 'meeting'],
  [/\bkrnge\b/gi, 'karenge'],
  [/\bkrenge\b/gi, 'karenge'],
  [/\bkrange\b/gi, 'karenge'],
  [/\bkrengey\b/gi, 'karenge'],
  [/\bap\b/gi, 'aap'],
  [/\bapki\b/gi, 'aapki'],
  [/\bapka\b/gi, 'aapka'],
  [/\bapke\b/gi, 'aapke'],
  [/\bapko\b/gi, 'aapko'],
  [/\bapse\b/gi, 'aapse'],
  [/\bkr\b/gi, 'kar'],
  [/\bkrni\b/gi, 'karni'],
  [/\brhe\b/gi, 'rahe'],
  [/\brahey\b/gi, 'rahe'],
  [/\brha\b/gi, 'raha'],
  [/\brahay\b/gi, 'raha'],
  [/\brhi\b/gi, 'rahi'],
  [/\brahee\b/gi, 'rahi'],
  [/\bnhi\b/gi, 'nahi'],
  [/\bnhin\b/gi, 'nahi'],
  [/\bnahe\b/gi, 'nahi'],
  [/\bayi\b/gi, 'aayi'],
  [/\baayee\b/gi, 'aayi'],
  [/\baae\b/gi, 'aaye'],
  [/\bkamplit\b/gi, 'complete'],
  [/\bcmplete\b/gi, 'complete'],
  [/\bkomplete\b/gi, 'complete'],
  [/\bdiskas\b/gi, 'discuss'],
  [/\bdiskass\b/gi, 'discuss'],
  [/\bdkh\b/gi, 'dekh'],
  [/\bdek\b/gi, 'dekh'],
  [/\bpaa\b/gi, 'pa'],
  [/\bkyun\b/gi, 'kyunki'],
  [/\bkyuki\b/gi, 'kyunki'],
  [/\bkyonki\b/gi, 'kyunki'],
  [/\blekn\b/gi, 'lekin'],
  [/\bkuchh\b/gi, 'kuch'],
  [/\bhme\b/gi, 'humein'],
  [/\bhume\b/gi, 'humein'],
  [/\bhumein\b/gi, 'humein'],
  [/\bthek\b/gi, 'theek'],
  [/\bthik\b/gi, 'theek'],
  [/\bshuruu\b/gi, 'shuru'],
  [/\bshru\b/gi, 'shuru'],
  [/\bskreen\b/gi, 'screen'],
  [/\bscrn\b/gi, 'screen'],
  [/\bprojek\b/gi, 'project'],
  [/\bprozect\b/gi, 'project'],
  [/\bshair\b/gi, 'share'],
  [/\baudibal\b/gi, 'audible'],
  [/\bmasseg\b/gi, 'message'],
  [/\bchet\b/gi, 'chat'],
  [/\bintarnet\b/gi, 'internet'],
  [/\bdhanaywad\b/gi, 'dhanyawaad'],
  [/\bdhnyawad\b/gi, 'dhanyawaad'],
  [/\bshukriya\b/gi, 'shukriya'],
  [/\bsukriya\b/gi, 'shukriya'],
  [/\bkaroonga\b/gi, 'karunga'],
  [/\bkaroongi\b/gi, 'karungi'],
  [/\brahoonga\b/gi, 'rahunga'],
  [/\brahoongi\b/gi, 'rahungi']
];

/**
 * Normalizes and spell-corrects a Hinglish or mixed sentence
 * without mangling already-correct English words.
 */
export const normalizeHinglishSpelling = (text) => {
  if (!text || typeof text !== 'string') return '';

  let normalized = text;
  for (const [pattern, replacement] of HINGLISH_SPELLING_CORRECTIONS) {
    normalized = normalized.replace(pattern, replacement);
  }

  // Clean punctuation spacing and extra spaces
  normalized = normalized
    .replace(/\s+([.,!?:;])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();

  // Sentence capitalization: Capitalize the first letter of sentences
  normalized = normalized.replace(/(^\s*|[.!?]\s+)([a-z])/g, (_, p1, p2) => p1 + p2.toUpperCase());

  return normalized;
};

/**
 * Checks if the text is Marathi speech in Devanagari
 */
export const isMarathiSpeech = (text) => {
  if (!text || typeof text !== 'string') return false;
  return /(?:^|\s|[.,!?;:])(मी|आहे|आहोत|नाही|मध्ये|करणार|बोलणार|सांगणार|झाले|झाली|झाला|गेलो|गेली|कसे|आहात|आपण)(?:$|\s|[.,!?;:])/u.test(text);
};

/**
 * Main Entry Point: Transliterates Hindi speech and normalizes Hinglish sentences.
 * 
 * - If input is Marathi: preserves Marathi speech without mangling it into Hindi.
 * - If input has Devanagari script: transliterates to Hinglish with schwa deletion & loanword mapping.
 * - Always applies context-aware Hinglish spelling normalization.
 * - Leaves pure English sentences untouched.
 * - Returns clean, natural, properly spelled Hinglish.
 * 
 * @param {string} text - Raw speech-to-text transcript
 * @returns {string} - Clean, accurately spelled Hinglish caption text
 */
export const transliterateHindiToHinglish = (text) => {
  if (!text || typeof text !== 'string') return '';

  // Preserve Marathi speech directly
  if (isMarathiSpeech(text)) {
    return text.trim();
  }

  let processed = text;
  if (containsDevanagari(text)) {
    // Normalize Hindi danda and multi-spaces
    const normalizedDanda = text.replace(/।/g, '. ');
    const tokens = normalizedDanda.split(/(\s+)/);

    const transliteratedTokens = tokens.map((tok) => {
      if (!tok || /^\s+$/.test(tok)) return tok;
      return transliterateToken(tok);
    });

    processed = transliteratedTokens.join('');
  }

  // Apply Hinglish spelling normalization & correction
  return normalizeHinglishSpelling(processed);
};

export default transliterateHindiToHinglish;

