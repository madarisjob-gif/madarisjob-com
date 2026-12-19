/**
 * Madrasa Islamia Basatpur Bara Nepal
 * Multilingual Auto-Transliteration & Translation Engine
 * 
 * Features:
 * 1. Automatic Bidirectional conversion: Urdu <-> English <-> Devanagari (Hindi/Nepali)
 * 2. Rich Dictionary of Islamic & South Asian names, titles, and regional addresses (Nepal & India)
 * 3. Smart Phonetic Transliteration fallback for unlisted words
 * 4. User Correction Options ("درست کرنے کا اوپشن"):
 *    - Real-time clickable suggestion chips for alternate spellings
 *    - Preserves user manual edits (prevents clobbering)
 *    - One-click Re-convert / Re-transliterate button
 *    - Direct inline editing with instant feedback
 */

(function (window) {
  'use strict';

  // 1. COMPREHENSIVE DICTIONARY OF NAMES, TITLES, ADDRESSES & COMMON TERMS
  const DICT = {
    // Compounds (Multi-word names & titles)
    "عبد اللہ": { en: "Abdullah", hi: "अब्दुल्लाह", alts: ["Abd Allah", "Abdul Lah"] },
    "عبداللہ": { en: "Abdullah", hi: "अब्दुल्लाह", alts: ["Abd Allah"] },
    "عبد الرحمن": { en: "Abdul Rahman", hi: "अब्दुर्रहमान", alts: ["Abdur Rahman", "Abdurrahman", "Abdulrehman"] },
    "عبدالرحمن": { en: "Abdul Rahman", hi: "अब्दुर्रहमान", alts: ["Abdur Rahman", "Abdurrahman"] },
    "عبد الرحیم": { en: "Abdul Rahim", hi: "अब्दुल रहीम", alts: ["Abdur Rahim", "Abdul Raheem"] },
    "عبدالرحیم": { en: "Abdul Rahim", hi: "अब्दुल रहीम", alts: ["Abdur Rahim", "Abdul Raheem"] },
    "عبد القدوس": { en: "Abdul Qudoos", hi: "अब्दुल क़ुद्दूस", alts: ["Abdul Quddus", "Abdul Kuddus", "Abdul Quddoos"] },
    "عبدالقدوس": { en: "Abdul Qudoos", hi: "अब्दुल क़ुद्दूस", alts: ["Abdul Quddus", "Abdul Kuddus"] },
    "عبد الکریم": { en: "Abdul Karim", hi: "अब्दुल करीम", alts: ["Abdul Kareem"] },
    "عبدالکریم": { en: "Abdul Karim", hi: "अब्दुल करीम", alts: ["Abdul Kareem"] },
    "عبد العزیز": { en: "Abdul Aziz", hi: "अब्दुल अज़ीज़", alts: ["Abdul Azeez"] },
    "عبدالعزیز": { en: "Abdul Aziz", hi: "अब्दुल अज़ीज़", alts: ["Abdul Azeez"] },
    "عبد السبحان": { en: "Abdul Subhan", hi: "अब्दुल सुब्हान", alts: ["Abdus Subhan"] },
    "عبدالسبحان": { en: "Abdul Subhan", hi: "अब्दुल सुब्हान", alts: ["Abdus Subhan"] },
    "عبد الجلیل": { en: "Abdul Jaleel", hi: "अब्दुल जलील", alts: ["Abdul Jalil"] },
    "عبدالجلیل": { en: "Abdul Jaleel", hi: "अब्दुल जलील", alts: ["Abdul Jalil"] },
    "عبد القادر": { en: "Abdul Qadir", hi: "अब्दुल क़ादिर", alts: ["Abdul Qader", "Abdul Kader"] },
    "عبدالقادر": { en: "Abdul Qadir", hi: "अब्दुल क़ादिर", alts: ["Abdul Qader"] },
    "عبد الرؤوف": { en: "Abdul Rauf", hi: "अब्दुल रऊफ़", alts: ["Abdur Rauf", "Abdul Raoof"] },
    "عبدالرؤوف": { en: "Abdul Rauf", hi: "अब्दुल रऊफ़", alts: ["Abdur Rauf"] },
    "عبد الواجد": { en: "Abdul Wajid", hi: "अब्दुल वाजिद", alts: ["Abdul Waajid"] },
    "عبدالواجد": { en: "Abdul Wajid", hi: "अब्दुल वाजिद", alts: ["Abdul Waajid"] },
    "عبد الماجد": { en: "Abdul Majid", hi: "अब्दुल माजिद", alts: ["Abdul Majeed"] },
    "عبدالماجد": { en: "Abdul Majid", hi: "अब्दुल माजिद", alts: ["Abdul Majeed"] },
    "عبد السلام": { en: "Abdul Salam", hi: "अब्दुल सलाम", alts: ["Abdus Salam"] },
    "عبدالسلام": { en: "Abdul Salam", hi: "अब्दुल सलाम", alts: ["Abdus Salam"] },
    "عبد الغفور": { en: "Abdul Ghafoor", hi: "अब्दुल ग़फ़ूर", alts: ["Abdul Ghafur"] },
    "عبدالغفور": { en: "Abdul Ghafoor", hi: "अब्दुल ग़फ़ूर", alts: ["Abdul Ghafur"] },
    "حشم اللہ": { en: "Hashamullah", hi: "हशमुल्लाह", alts: ["Hashmullah", "Hasheemullah"] },
    "حسب اللہ": { en: "Hasbullah", hi: "हसबुल्लाह", alts: ["Hasbulla", "Hasibullah"] },
    "حسباللہ": { en: "Hasbullah", hi: "हसबुल्लाह", alts: ["Hasbulla", "Hasibullah"] },
    "مطیع اللہ": { en: "Mutiullah", hi: "मुतीउल्लाह", alts: ["Mateeullah", "Muteeullah"] },
    "کلیم اللہ": { en: "Kaleemullah", hi: "कलीमुल्लाह", alts: ["Kalimullah"] },
    "ذبیح اللہ": { en: "Zabihullah", hi: "ज़बीहुल्लाह", alts: ["Zabeehullah"] },
    "شمس الہدیٰ": { en: "Shamsul Huda", hi: "शमसुल हुदा", alts: ["Shamsul Hoda", "Shamsulhooda"] },
    "شمس الہدی": { en: "Shamsul Huda", hi: "शमसुल हुदा", alts: ["Shamsul Hoda"] },
    "نور الہدیٰ": { en: "Noorul Huda", hi: "नूरुल हुदा", alts: ["Nurul Huda", "Noorul Hoda"] },
    "نور الہدی": { en: "Noorul Huda", hi: "नूरुल हुदा", alts: ["Nurul Huda"] },
    "بدر الہدیٰ": { en: "Badrul Huda", hi: "बदरुल हुदा", alts: ["Badrul Hoda"] },
    "فیض الہدیٰ": { en: "Faizul Huda", hi: "फ़ैज़ुल हुदा", alts: ["Faizul Hoda"] },
    "انوار الہدیٰ": { en: "Anwarul Huda", hi: "अनवारुल हुदा", alts: ["Anwarul Hoda"] },
    "ضیاء الحق": { en: "Ziaul Haque", hi: "ज़ियाउल हक़", alts: ["Ziaul Haq", "Zia Ul Haq"] },
    "اکرام الحق": { en: "Ikramul Haque", hi: "इकरामुल हक़", alts: ["Ikramul Haq"] },
    "انعام الحق": { en: "Inamul Haque", hi: "इनामुल हक़", alts: ["Inamul Haq"] },
    "احتشام الحق": { en: "Ehtishamul Haque", hi: "एहतेशामुल हक़", alts: ["Ehteshamul Haq"] },
    "نصر الدین": { en: "Nasruddin", hi: "नसरुद्दीन", alts: ["Nasiruddin", "Naseruddin"] },
    "نصرالدین": { en: "Nasruddin", hi: "नसरुद्दीन", alts: ["Nasiruddin"] },
    "نظام الدین": { en: "Nizamuddin", hi: "निज़ामुद्दीन", alts: ["Nezamuddin"] },
    "صلاح الدین": { en: "Salahuddin", hi: "सलाहुद्दीन", alts: ["Salauddin"] },
    "سراج الدین": { en: "Sirajuddin", hi: "सिराजुद्दीन", alts: ["Serajuddin"] },
    "شمس الدین": { en: "Shamsuddin", hi: "शमसुद्दीन", alts: ["Shamshuddin"] },
    "فخر الدین": { en: "Fakhruddin", hi: "फ़ख़रुद्दीन", alts: ["Fakhrud Din"] },
    "جلال الدین": { en: "Jalaluddin", hi: "जलालुद्दीन", alts: ["Jalalud Din"] },
    "کمال الدین": { en: "Kamaluddin", hi: "कमालुद्दीन", alts: ["Kamalud Din"] },
    "جمال الدین": { en: "Jamaluddin", hi: "जमालुद्दीन", alts: ["Jamalud Din"] },
    "معین الدین": { en: "Moinuddin", hi: "मोईनुद्दीन", alts: ["Moeenuddin"] },
    "برہان الدین": { en: "Burhanuddin", hi: "बुरहानुद्दीन", alts: ["Burhanud Din"] },
    "ضیاء الدین": { en: "Ziauddin", hi: "ज़ियाउद्दीन", alts: ["Zeauddin"] },
    "ابوبکر": { en: "Abu Bakr", hi: "अबू बक्र", alts: ["Abubakar", "Abu Bakar"] },
    "ابو ہریرہ": { en: "Abu Hurairah", hi: "अबू हुरैरा", alts: ["Abu Huraira"] },
    "وارڈ نمبر": { en: "Ward No.", hi: "वार्ड नं.", alts: ["Ward #"] },
    "مشرقی چمپارن": { en: "East Champaran", hi: "पूर्वी चम्पारण", alts: ["Purvi Champaran"] },
    "مغربی چمپارن": { en: "West Champaran", hi: "पश्चिमी चम्पारण", alts: ["Pashchimi Champaran"] },

    // First Names & Surnames
    "محمد": { en: "Mohammad", hi: "मोहम्मद", alts: ["Muhammad", "Mohd", "Md.", "Md", "Mohammed"] },
    "احمد": { en: "Ahmad", hi: "अहमद", alts: ["Ahmed"] },
    "علی": { en: "Ali", hi: "अली", alts: ["Alee"] },
    "حسن": { en: "Hasan", hi: "हसन", alts: ["Hassan"] },
    "حسین": { en: "Hussain", hi: "हुसैन", alts: ["Husain", "Hossein"] },
    "عمر": { en: "Umar", hi: "उमर", alts: ["Omar"] },
    "عثمان": { en: "Usman", hi: "उस्मान", alts: ["Osman", "Othman"] },
    "خالد": { en: "Khalid", hi: "ख़ालिद", alts: ["Khaled"] },
    "طارق": { en: "Tariq", hi: "तारिक़", alts: ["Tareq", "Tarik"] },
    "ساجد": { en: "Sajid", hi: "साजिद", alts: ["Saajid"] },
    "ماجد": { en: "Majid", hi: "माजिद", alts: ["Majeed"] },
    "زاہد": { en: "Zahid", hi: "ज़ाहिद", alts: ["Zaahid"] },
    "شاہد": { en: "Shahid", hi: "शाहिद", alts: ["Shaheed"] },
    "راشد": { en: "Rashid", hi: "राशिद", alts: ["Rasheed"] },
    "عاصم": { en: "Asim", hi: "आसिम", alts: ["Aasim"] },
    "قاسم": { en: "Qasim", hi: "क़ासिम", alts: ["Kasim", "Qasem"] },
    "ہاشم": { en: "Hashim", hi: "हाशिम", alts: ["Hashem"] },
    "ریحان": { en: "Rehan", hi: "रेहान", alts: ["Raihan", "Rayyan"] },
    "ریان": { en: "Rayyan", hi: "रय्यान", alts: ["Raiyan", "Rehan"] },
    "عرفان": { en: "Irfan", hi: "इरफ़ान", alts: ["Erfan"] },
    "عمران": { en: "Imran", hi: "इमरान", alts: ["Emran"] },
    "سلمان": { en: "Salman", hi: "सलमान", alts: ["Salmaan"] },
    "عدنان": { en: "Adnan", hi: "अदनान", alts: ["Adnaan"] },
    "رضوان": { en: "Rizwan", hi: "रिजवान", alts: ["Redwan", "Rizwaan"] },
    "فہیم": { en: "Faheem", hi: "फ़हीम", alts: ["Fahim"] },
    "نسیم": { en: "Naseem", hi: "नसीम", alts: ["Nasim"] },
    "ندیم": { en: "Nadeem", hi: "नदीम", alts: ["Nadim"] },
    "کلیم": { en: "Kaleem", hi: "कलीम", alts: ["Kalim"] },
    "وسیم": { en: "Waseem", hi: "वसीम", alts: ["Wasim"] },
    "نعیم": { en: "Naeem", hi: "नईम", alts: ["Naim"] },
    "شمیم": { en: "Shameem", hi: "शमीम", alts: ["Shamim"] },
    "عظیم": { en: "Azeem", hi: "अज़ीम", alts: ["Azim"] },
    "وقار": { en: "Waqar", hi: "वक़ार", alts: ["Waqas", "Vakar"] },
    "ابرار": { en: "Abrar", hi: "अबरार", alts: ["Abraar"] },
    "اسرار": { en: "Asrar", hi: "असरार", alts: ["Asraar"] },
    "اظہار": { en: "Izhar", hi: "इज़हार", alts: ["Ezhar"] },
    "اطہر": { en: "Athar", hi: "अतहर", alts: ["Athhar"] },
    "مظہر": { en: "Mazhar", hi: "मज़हर", alts: ["Majhar"] },
    "اختر": { en: "Akhtar", hi: "अख़्तर", alts: ["Akhter"] },
    "اقبال": { en: "Iqbal", hi: "इक़बाल", alts: ["Eqbal"] },
    "انور": { en: "Anwar", hi: "अनवर", alts: ["Anwer"] },
    "اصغر": { en: "Asghar", hi: "असग़र", alts: ["Asgar"] },
    "اکبر": { en: "Akbar", hi: "अकबर", alts: ["Akber"] },
    "اعظم": { en: "Azam", hi: "आज़म", alts: ["Aazam"] },
    "عالم": { en: "Alam", hi: "आलम", alts: ["Aalam"] },
    "اسلم": { en: "Aslam", hi: "अस्लम", alts: ["Aslam"] },
    "فردین": { en: "Fardeen", hi: "फ़रदीन", alts: ["Fardin"] },
    "اقصی": { en: "Aqsa", hi: "अक़्सा", alts: ["Aqsa"] },
    "اقصٰی": { en: "Aqsa", hi: "अक़्सा", alts: ["Aqsa"] },
    "منصوری": { en: "Mansoori", hi: "मंसूरी", alts: ["Mansuri"] },
    "خاتون": { en: "Khatoon", hi: "ख़ातून", alts: ["Khatun"] },
    "صفیہ": { en: "Safiya", hi: "सफ़िया", alts: ["Safia"] },
    "مصاحب": { en: "Mosaheb", hi: "मुसाहिब", alts: ["Musaheb"] },
    "ارباز": { en: "Arbaz", hi: "अरबाज़", alts: ["Arbaaz"] },
    "راحت": { en: "Rahat", hi: "राहत", alts: ["Raahat"] },
    "سکندر": { en: "Sikandar", hi: "सिकंदर", alts: ["Sikander"] },
    "نورالدین": { en: "Nuruddin", hi: "नुरुद्दीन", alts: ["Nooruddin"] },
    "نور الدین": { en: "Nuruddin", hi: "नुरुद्दीन", alts: ["Nooruddin"] },
    "تبارک": { en: "Tabarak", hi: "तबारक", alts: ["Tabarak"] },
    "نذیر": { en: "Nazir", hi: "नज़ीर", alts: ["Nazeer"] },
    "صدام": { en: "Saddam", hi: "सद्दाम", alts: ["Sadam"] },
    "معین الدین": { en: "Mainuddin", hi: "मोईनुद्दीन", alts: ["Moinuddin"] },
    "میاں": { en: "Miyan", hi: "मियां", alts: ["Mian"] },
    "انصاری": { en: "Ansari", hi: "अंसारी", alts: ["Ansaree"] },
    "بلال": { en: "Bilal", hi: "बिलाल", alts: ["Belaal"] },
    "حمزہ": { en: "Hamza", hi: "हमज़ा", alts: ["Hamzah"] },
    "اسامہ": { en: "Usama", hi: "उसामा", alts: ["Osama"] },
    "زبیر": { en: "Zubair", hi: "ज़ुबैर", alts: ["Zubair"] },
    "سعد": { en: "Saad", hi: "साद", alts: ["Sa'd"] },
    "سعید": { en: "Saeed", hi: "सईद", alts: ["Said"] },
    "یاسر": { en: "Yasir", hi: "यासिर", alts: ["Yasser"] },
    "عمار": { en: "Ammar", hi: "अम्मार", alts: ["Ammaar"] },
    "حذیفہ": { en: "Huzaifa", hi: "हुज़ैफ़ा", alts: ["Huzaifah"] },
    "طلحہ": { en: "Talha", hi: "तलहा", alts: ["Talhah"] },
    "صہیب": { en: "Suhaib", hi: "सुहैब", alts: ["Sohaib"] },
    "جعفر": { en: "Jafar", hi: "जाफ़र", alts: ["Jaffar"] },
    "عباس": { en: "Abbas", hi: "अब्बास", alts: ["Abbaas"] },
    "عقیل": { en: "Aqeel", hi: "अक़ील", alts: ["Akil"] },
    "مسلم": { en: "Muslim", hi: "मुस्लिम", alts: ["Moslem"] },
    "معاذ": { en: "Muaz", hi: "मुआज़", alts: ["Moaz"] },
    "انس": { en: "Anas", hi: "अनस", alts: ["Anass"] },
    "موسیٰ": { en: "Musa", hi: "मूसा", alts: ["Moosa"] },
    "عیسیٰ": { en: "Isa", hi: "ईसा", alts: ["Eesa"] },
    "ابراہیم": { en: "Ibrahim", hi: "इब्राहिम", alts: ["Ebrahim"] },
    "اسماعیل": { en: "Ismail", hi: "इस्माईल", alts: ["Ismaeel"] },
    "اسحاق": { en: "Ishaq", hi: "इसहाक़", alts: ["Ishaaq"] },
    "یعقوب": { en: "Yaqoob", hi: "याक़ूब", alts: ["Yacob", "Yakub"] },
    "یوسف": { en: "Yousuf", hi: "यूसुफ़", alts: ["Yusuf", "Yousef"] },
    "یونس": { en: "Younus", hi: "यूनुस", alts: ["Yunus"] },
    "ایوب": { en: "Ayub", hi: "अय्यूब", alts: ["Ayoub"] },
    "سلیمان": { en: "Sulaiman", hi: "सुलेमान", alts: ["Solomon", "Suleman"] },
    "داؤد": { en: "Dawood", hi: "दाऊद", alts: ["Daud", "David"] },
    "ادریس": { en: "Idris", hi: "इदरीस", alts: ["Edris"] },
    "نوح": { en: "Nuh", hi: "नूह", alts: ["Nooh"] },
    "صالح": { en: "Saleh", hi: "सालेह", alts: ["Salih"] },
    "آدم": { en: "Adam", hi: "आदम", alts: ["Aadam"] },
    "ربان": { en: "Rabban", hi: "रब्बान", alts: ["Rabbaan"] },
    "شفیق": { en: "Shafeeq", hi: "शफ़ीक़", alts: ["Shafiq"] },
    "رفیق": { en: "Rafeeq", hi: "रफ़ीक़", alts: ["Rafiq"] },
    "شفیع": { en: "Shafee", hi: "शफ़ी", alts: ["Shafi"] },
    "بشیر": { en: "Basheer", hi: "बशीर", alts: ["Bashir"] },
    "منیر": { en: "Muneer", hi: "मुनीर", alts: ["Munir"] },
    "تنویر": { en: "Tanweer", hi: "तन्वीर", alts: ["Tanvir"] },
    "صغیر": { en: "Sagheer", hi: "सग़ीर", alts: ["Saghir"] },
    "کبیر": { en: "Kabeer", hi: "कबीर", alts: ["Kabir"] },
    "جمیل": { en: "Jameel", hi: "जमील", alts: ["Jamil"] },
    "جلیل": { en: "Jaleel", hi: "जलील", alts: ["Jalil"] },
    "خلیل": { en: "Khaleel", hi: "ख़लील", alts: ["Khalil"] },
    "نثار": { en: "Nisar", hi: "निसार", alts: ["Nisaar"] },
    "مجیب": { en: "Mujeeb", hi: "मुजीब", alts: ["Mujib"] },
    "حبیب": { en: "Habib", hi: "हबीब", alts: ["Habeeb"] },
    "شعیب": { en: "Shoaib", hi: "शोएब", alts: ["Shuaib"] },
    "مسعود": { en: "Masood", hi: "मसूद", alts: ["Masud"] },
    "مقصود": { en: "Maqsood", hi: "मक़सूद", alts: ["Maqsud"] },
    "مسرور": { en: "Masroor", hi: "मसरूर", alts: ["Masroor"] },
    "محبوب": { en: "Mahboob", hi: "महबूब", alts: ["Mehboob"] },
    "مقبول": { en: "Maqbool", hi: "मक़बूल", alts: ["Makbool"] },
    "طاہر": { en: "Tahir", hi: "ताहिर", alts: ["Taaher"] },
    "طیب": { en: "Tayyab", hi: "तैयब", alts: ["Tayyib"] },
    "عاطف": { en: "Atif", hi: "आतिफ़", alts: ["Aatif"] },
    "عارف": { en: "Arif", hi: "आरिफ़", alts: ["Aarif"] },
    "عادل": { en: "Adil", hi: "आदिल", alts: ["Aadil"] },
    "کامل": { en: "Kamil", hi: "कामिल", alts: ["Kaamil"] },
    "صادق": { en: "Sadiq", hi: "सादिक़", alts: ["Saadiq"] },
    "باقر": { en: "Baqir", hi: "बाक़िर", alts: ["Baaqir"] },
    "رضا": { en: "Raza", hi: "रज़ा", alts: ["Rida"] },
    "سجاد": { en: "Sajjad", hi: "सज्जाद", alts: ["Sajjaad"] },
    "منصور": { en: "Mansoor", hi: "मंसूर", alts: ["Mansur"] },
    "مہدی": { en: "Mehdi", hi: "महदी", alts: ["Mahdi"] },
    "ہادی": { en: "Hadi", hi: "हादी", alts: ["Haadi"] },
    "صابر": { en: "Sabir", hi: "साबिर", alts: ["Saabir"] },
    "شاکر": { en: "Shakir", hi: "शाकिर", alts: ["Shaakir"] },
    "ذاکر": { en: "Zakir", hi: "ज़ाकिर", alts: ["Zaakir"] },
    "ناصر": { en: "Nasir", hi: "नासिर", alts: ["Nasser"] },

    // Female Names
    "فاطمہ": { en: "Fatima", hi: "फ़ातिमा", alts: ["Fathima", "Fatimah"] },
    "عائشہ": { en: "Aisha", hi: "आयशा", alts: ["Ayesha", "Aishah"] },
    "مریم": { en: "Maryam", hi: "मरियम", alts: ["Mariam", "Marium"] },
    "زینب": { en: "Zainab", hi: "ज़ैनब", alts: ["Zaynab"] },
    "خدیجہ": { en: "Khadija", hi: "ख़दीजा", alts: ["Khadijah"] },
    "رقیہ": { en: "Ruqayyah", hi: "रुक़य्या", alts: ["Ruqayya"] },
    "کلثوم": { en: "Kulsoom", hi: "कुलसूम", alts: ["Kalsum"] },
    "آسیہ": { en: "Asiya", hi: "आसिया", alts: ["Asiyah", "Aasia"] },
    "حفصہ": { en: "Hafsa", hi: "हफ़सा", alts: ["Hafsah"] },
    "یاسمین": { en: "Yasmeen", hi: "यास्मीन", alts: ["Yasmin"] },
    "شاہین": { en: "Shaheen", hi: "शाहीन", alts: ["Shahin"] },
    "نسرین": { en: "Nasreen", hi: "नसरीन", alts: ["Nasrin"] },
    "پروین": { en: "Parveen", hi: "परवीन", alts: ["Parvin"] },
    "روبینہ": { en: "Rubina", hi: "रुबीना", alts: ["Rubeena"] },
    "شبنم": { en: "Shabnam", hi: "शबनम", alts: ["Shabnum"] },
    "شائستہ": { en: "Shaista", hi: "शाइस्ता", alts: ["Shaistah"] },
    "صائمہ": { en: "Saima", hi: "साइमा", alts: ["Sayma"] },
    "ناہید": { en: "Naheed", hi: "नाहीद", alts: ["Nahid"] },
    "طاہرہ": { en: "Tahira", hi: "ताहिरा", alts: ["Tahirah"] },
    "صادقہ": { en: "Sadiqa", hi: "सादिक़ा", alts: ["Sadiqah"] },
    "ساجدہ": { en: "Sajida", hi: "साजिदा", alts: ["Sajidah"] },
    "شاہدہ": { en: "Shahida", hi: "शाहिदा", alts: ["Shahidah"] },
    "جمیلہ": { en: "Jameela", hi: "जमीला", alts: ["Jamila"] },
    "سعیدہ": { en: "Saeeda", hi: "सईदा", alts: ["Saida"] },
    "حنا": { en: "Hina", hi: "हिना", alts: ["Heena"] },
    "ثنا": { en: "Sana", hi: "सना", alts: ["Sanaa"] },
    "ندا": { en: "Nida", hi: "निदा", alts: ["Nidaa"] },
    "صبا": { en: "Saba", hi: "सबा", alts: ["Sabaa"] },
    "سدرہ": { en: "Sidra", hi: "सिदरा", alts: ["Sidrah"] },
    "اقرا": { en: "Iqra", hi: "इक़रा", alts: ["Iqrah"] },

    // Surnames / Castes
    "انصاری": { en: "Ansari", hi: "अंसारी", alts: ["Ansary"] },
    "قریشی": { en: "Qureshi", hi: "कुरैशी", alts: ["Quraishi", "Kuraishi"] },
    "صدیقی": { en: "Siddiqui", hi: "सिद्दीक़ी", alts: ["Siddiki", "Siddique"] },
    "فاروقی": { en: "Farooqui", hi: "फ़ारूक़ी", alts: ["Farooqi", "Farouqi"] },
    "عثمانی": { en: "Usmani", hi: "उस्मानी", alts: ["Osmani"] },
    "خان": { en: "Khan", hi: "ख़ान", alts: ["Khaan"] },
    "شیخ": { en: "Sheikh", hi: "शेख़", alts: ["Shaikh", "Shekh"] },
    "سید": { en: "Syed", hi: "सैयद", alts: ["Sayyed", "Sayed"] },
    "شاہ": { en: "Shah", hi: "शाह", alts: ["Shaah"] },
    "ملک": { en: "Malik", hi: "मलिक", alts: ["Mallick"] },
    "چودھری": { en: "Chaudhary", hi: "चौधरी", alts: ["Choudhary", "Chaudhari"] },
    "منصوری": { en: "Mansoori", hi: "मंसूरी", alts: ["Mansuri"] },
    "راعین": { en: "Raeen", hi: "राईन", alts: ["Rain"] },
    "ادریسی": { en: "Idrisi", hi: "इदरीसी", alts: ["Edrisi"] },
    "سلمانی": { en: "Salmani", hi: "सलमानी", alts: ["Salmaani"] },
    "عباسی": { en: "Abbasi", hi: "अब्बासी", alts: ["Abbasee"] },
    "ہاشمی": { en: "Hashmi", hi: "हाशमी", alts: ["Hashmee"] },
    "رضوی": { en: "Rizvi", hi: "रिज़वी", alts: ["Rizvee"] },
    "نقوی": { en: "Naqvi", hi: "नक़वी", alts: ["Naqvee"] },

    // Titles & Suffixes
    "مولانا": { en: "Maulana", hi: "मौलाना", alts: ["Mawlana"] },
    "قاری": { en: "Qari", hi: "क़ारी", alts: ["Qaari"] },
    "حافظ": { en: "Hafiz", hi: "हाफ़िज़", alts: ["Haafez"] },
    "مفتی": { en: "Mufti", hi: "मुफ़्ती", alts: ["Muftee"] },
    "جناب": { en: "Janab", hi: "जनाब", alts: ["Mr."] },
    "صاحب": { en: "Sahab", hi: "साहब", alts: ["Saheb", "Sahib"] },
    "بن": { en: "Bin", hi: "बिन", alts: ["S/o", "Ibn"] },
    "بنت": { en: "Bint", hi: "बिन्त", alts: ["D/o"] },
    "ولد": { en: "S/o", hi: "पुत्र", alts: ["Valad"] },
    "مرحوم": { en: "Late", hi: "स्व.", alts: ["Marhoom"] },
    "سفیر": { en: "Safeer", hi: "सफ़ीर", alts: ["Ambassador"] },
    "سفیر و نگران": { en: "Safeer & Nigran", hi: "सफ़ीर व निगराँ", alts: ["Safeer wa Nigran", "Safir wa Nazim"] },
    "نگران": { en: "Nigran", hi: "निगराँ", alts: ["Supervisor"] },
    "ناظم": { en: "Nazim", hi: "नाज़िम", alts: ["Director"] },
    "صدر": { en: "Sadr", hi: "सदर", alts: ["President", "Head"] },
    "مدرس": { en: "Mudarris", hi: "मुदर्रिस", alts: ["Teacher"] },

    // Addresses & Locations (Nepal & India)
    "بستپور": { en: "Basatpur", hi: "बसतपुर", alts: ["Bastpur"] },
    "بارا": { en: "Bara", hi: "बारा", alts: ["Baraa"] },
    "مدھیش": { en: "Madhesh", hi: "मधेश", alts: ["Madesh"] },
    "نیپال": { en: "Nepal", hi: "नेपाल", alts: ["Federal Nepal"] },
    "بھارت": { en: "India", hi: "भारत", alts: ["Bharat"] },
    "ہندوستان": { en: "India", hi: "हिन्दुस्तान", alts: ["Hindustan"] },
    "بہار": { en: "Bihar", hi: "बिहार", alts: ["Bihaar"] },
    "وارڈ": { en: "Ward", hi: "वार्ड", alts: ["W."] },
    "ضلع": { en: "Dist.", hi: "जिला", alts: ["District"] },
    "تھانہ": { en: "P.S.", hi: "थाना", alts: ["Police Station", "Thana"] },
    "پوسٹ": { en: "P.O.", hi: "पोस्ट", alts: ["Post Office", "Post"] },
    "گاؤں": { en: "Village", hi: "गाँव", alts: ["Vill."] },
    "محلہ": { en: "Tole", hi: "टोला", alts: ["Mohalla"] },
    "پنچایت": { en: "Panchayat", hi: "पंचायत", alts: ["Panchayet"] },
    "کلیا": { en: "Kalaiya", hi: "कलैया", alts: ["Kalaiya Sub-Metropolitan"] },
    "بیرگنج": { en: "Birgunj", hi: "वीरगंज", alts: ["Birganj"] },
    "پرسا": { en: "Parsa", hi: "पर्सा", alts: ["Parsaa"] },
    "راؤتہٹ": { en: "Rautahat", hi: "रौतहट", alts: ["Rauthut"] },
    "سرلاہی": { en: "Sarlahi", hi: "सर्लाही", alts: ["Sarlahee"] },
    "دھنوشا": { en: "Dhanusha", hi: "धनुषा", alts: ["Dhanusa"] },
    "مہوتری": { en: "Mahottari", hi: "महोत्तरी", alts: ["Mahotari"] },
    "جنکپور": { en: "Janakpur", hi: "जनकपुर", alts: ["Janakpurdham"] },
    "کٹھمنڈو": { en: "Kathmandu", hi: "काठमांडू", alts: ["Ktm"] },
    "پرسونپور": { en: "Prasunpur", hi: "प्रसौनपुर", alts: ["Prasoonpur"] },
    "پروان پور": { en: "Parwanipur", hi: "परवानीपुर", alts: ["Parwanipoor"] },
    "فتح پور": { en: "Fatehpur", hi: "फ़तेहपुर", alts: ["Fatehpoor"] },
    "موتیہاری": { en: "Motihari", hi: "मोतिहारी", alts: ["Moteehari"] },
    "بتیا": { en: "Bettiah", hi: "बेतिया", alts: ["Betiya"] },
    "چمپارن": { en: "Champaran", hi: "चम्पारण", alts: ["Champaan"] },
    "ڈھاکہ": { en: "Dhaka", hi: "ढाका", alts: ["Dhaaka"] },
    "سیوان": { en: "Siwan", hi: "सीवान", alts: ["Seewan"] },
    "گوپال گنج": { en: "Gopalganj", hi: "गोपालगंज", alts: ["Gopalgunj"] },
    "مظفر پور": { en: "Muzaffarpur", hi: "मुज़फ़्फ़रपुर", alts: ["Muzafarpur"] },
    "پٹنہ": { en: "Patna", hi: "पटना", alts: ["Paatna"] },
    "دربھنگہ": { en: "Darbhanga", hi: "दरभंगा", alts: ["Darbhangah"] },

    // Departments, Madrasa Terms & Regional Villages
    "شعبہ": { en: "Dept", hi: "विभाग", alts: ["Department"] },
    "درجہ": { en: "Class", hi: "कक्षा", alts: ["Darja"] },
    "تحفیظ": { en: "Tahfeez", hi: "तहफ़ीज़", alts: ["Hifz"] },
    "القرآن": { en: "ul-Quran", hi: "उल-क़ुरआन", alts: ["Al-Quran"] },
    "الکریم": { en: "Al-Kareem", hi: "अल-करीम", alts: ["Al-Karim"] },
    "حفظ": { en: "Hifz", hi: "हिफ़्ज़", alts: ["Hifz"] },
    "ناظرہ": { en: "Nazira", hi: "नाज़िरा", alts: ["Nazra"] },
    "دینیات": { en: "Deeniyat", hi: "दीनियात", alts: ["Islamic Studies"] },
    "دار": { en: "Dar", hi: "दार", alts: ["Darul"] },
    "الاقامہ": { en: "ul-Iqama", hi: "उल-इक़ामा", alts: ["Hostel"] },
    "مائی": { en: "Mai", hi: "माई", alts: ["Mayi"] },
    "مکان": { en: "Makan", hi: "मकान", alts: ["Makaan"] },
    "گوناہا": { en: "Gaunaha", hi: "गौनाहा", alts: ["Gonaha"] },
    "گمہریا": { en: "Gamhariya", hi: "गमहरिया", alts: ["Gamharia"] },
    "ڈوبہا": { en: "Dobha", hi: "डोबहा", alts: ["Dubaha"] },
    "اداپور": { en: "Adapur", hi: "अदापुर", alts: ["Aadapoor"] },
    "بنات": { en: "Banat", hi: "बनात (छात्राएँ)", alts: ["Girls"] },
    "بنین": { en: "Baneen", hi: "बनीन (छात्र)", alts: ["Boys"] },
    "یتیم": { en: "Orphan", hi: "यतीम (अनाथ)", alts: ["Yateem"] },
    "مستحق": { en: "Eligible", hi: "पात्र", alts: ["Deserving"] },
    "غریب": { en: "Needy", hi: "ज़रूरतमंद", alts: ["Poor"] },
    "ہندی": { en: "Hindi", hi: "हिन्दी", alts: [] }
  };

  // Build reverse lookup dictionaries for English -> Urdu and Devanagari -> Urdu
  const REVERSE_EN = {};
  const REVERSE_HI = {};

  Object.keys(DICT).forEach(urKey => {
    const item = DICT[urKey];
    if (item.en) {
      const enLower = item.en.toLowerCase();
      if (!REVERSE_EN[enLower]) REVERSE_EN[enLower] = urKey;
      if (item.alts && Array.isArray(item.alts)) {
        item.alts.forEach(alt => {
          const aLower = alt.toLowerCase();
          if (!REVERSE_EN[aLower]) REVERSE_EN[aLower] = urKey;
        });
      }
    }
    if (item.hi) {
      if (!REVERSE_HI[item.hi]) REVERSE_HI[item.hi] = urKey;
    }
  });

  // Additional English-to-Urdu abbreviations
  REVERSE_EN["md."] = "محمد";
  REVERSE_EN["md"] = "محمد";
  REVERSE_EN["mohd."] = "محمد";
  REVERSE_EN["mohd"] = "محمد";
  REVERSE_EN["s/o"] = "بن";
  REVERSE_EN["d/o"] = "بنت";
  REVERSE_EN["w/o"] = "زوجہ";
  REVERSE_EN["vill"] = "گاؤں";
  REVERSE_EN["vill."] = "گاؤں";
  REVERSE_EN["dist"] = "ضلع";
  REVERSE_EN["dist."] = "ضلع";
  REVERSE_EN["po"] = "پوسٹ";
  REVERSE_EN["p.o."] = "پوسٹ";
  REVERSE_EN["ps"] = "تھانہ";
  REVERSE_EN["p.s."] = "تھانہ";

  // Additional Hindi / Nepali Devanagari variations
  REVERSE_HI["मोहमद"] = "محمد";
  REVERSE_HI["मोहम्मद"] = "محمد";
  REVERSE_HI["मो."] = "محمد";
  REVERSE_HI["मो"] = "محمد";
  REVERSE_HI["अब्दुल"] = "عبد ال";
  REVERSE_HI["अब्दुल्लाह"] = "عبداللہ";
  REVERSE_HI["अब्दुर्रहमान"] = "عبدالرحمن";
  REVERSE_HI["रेहान"] = "ریحان";
  REVERSE_HI["रैहान"] = "ریحان";
  REVERSE_HI["अंसारी"] = "انصاری";
  REVERSE_HI["क़ुरैशी"] = "قریشی";
  REVERSE_HI["कुरैशी"] = "قریشی";
  REVERSE_HI["ख़ान"] = "خان";
  REVERSE_HI["खान"] = "خان";
  REVERSE_HI["बसतपुर"] = "بستپور";
  REVERSE_HI["बारा"] = "بارا";
  REVERSE_HI["नेपाल"] = "نیپال";
  REVERSE_HI["वार्ड"] = "وارڈ";
  REVERSE_HI["जिला"] = "ضلع";
  REVERSE_HI["ज़िला"] = "ضلع";

  // 2. SCRIPT DETECTION
  function detectScript(text) {
    if (!text || typeof text !== 'string') return 'unknown';
    const urduCount = (text.match(/[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
    const devCount = (text.match(/[\u0900-\u097F]/g) || []).length;
    const latinCount = (text.match(/[a-zA-Z]/g) || []).length;

    if (urduCount > devCount && urduCount > latinCount) return 'urdu';
    if (devCount > urduCount && devCount > latinCount) return 'devanagari';
    if (latinCount > 0) return 'latin';
    return 'unknown';
  }

  // Standardize English Name Casing (Title Case for every word, clean and tidy)
  function formatEnglishName(text) {
    if (!text || typeof text !== 'string') return '';
    return text.replace(/\b([a-zA-Z])([a-zA-Z]*)\b/g, (match, first, rest) => {
      if (match.length <= 4 && /^[A-Z]+$/.test(match) && ['MIB', 'BSTP', 'ID', 'PVC', 'MD', 'UK', 'USA'].includes(match)) {
        return match;
      }
      return first.toUpperCase() + rest.toLowerCase();
    });
  }

  // 3. PHONETIC FALLBACK TRANSLITERATORS
  const UR_TO_EN_MAP = [
    { ur: 'بھ', en: 'bh' }, { ur: 'پھ', en: 'ph' }, { ur: 'تھ', en: 'th' }, { ur: 'ٹھ', en: 'th' },
    { ur: 'جھ', en: 'jh' }, { ur: 'چھ', en: 'chh' }, { ur: 'دھ', en: 'dh' }, { ur: 'ڈھ', en: 'dh' },
    { ur: 'کھ', en: 'kh' }, { ur: 'گھ', en: 'gh' }, { ur: 'ش', en: 'sh' }, { ur: 'چ', en: 'ch' },
    { ur: 'خ', en: 'kh' }, { ur: 'غ', en: 'gh' }, { ur: 'ق', en: 'q' }, { ur: 'ف', en: 'f' },
    { ur: 'آ', en: 'aa' }, { ur: 'ا', en: 'a' }, { ur: 'ب', en: 'b' }, { ur: 'پ', en: 'p' },
    { ur: 'ت', en: 't' }, { ur: 'ٹ', en: 't' }, { ur: 'ث', en: 's' }, { ur: 'ج', en: 'j' },
    { ur: 'ح', en: 'h' }, { ur: 'د', en: 'd' }, { ur: 'ڈ', en: 'd' }, { ur: 'ذ', en: 'z' },
    { ur: 'ر', en: 'r' }, { ur: 'ڑ', en: 'r' }, { ur: 'ز', en: 'z' }, { ur: 'ژ', en: 'zh' },
    { ur: 'س', en: 's' }, { ur: 'ص', en: 's' }, { ur: 'ض', en: 'z' }, { ur: 'ط', en: 't' },
    { ur: 'ظ', en: 'z' }, { ur: 'ع', en: 'a' }, { ur: 'ک', en: 'k' }, { ur: 'گ', en: 'g' },
    { ur: 'ل', en: 'l' }, { ur: 'م', en: 'm' }, { ur: 'ن', en: 'n' }, { ur: 'ں', en: 'n' },
    { ur: 'و', en: 'w' }, { ur: 'ہ', en: 'h' }, { ur: 'ھ', en: 'h' }, { ur: 'ۂ', en: 'e' },
    { ur: 'ی', en: 'y' }, { ur: 'ي', en: 'y' }, { ur: 'ے', en: 'e' }, { ur: 'ئ', en: 'i' },
    { ur: 'ؤ', en: 'o' }, { ur: 'أ', en: 'a' }, { ur: 'إ', en: 'i' }, { ur: 'ة', en: 'a' },
    { ur: 'ء', en: '' }, { ur: 'ـ', en: '' }, { ur: '۔', en: '.' }, { ur: '،', en: ',' }
  ];

  function phoneticUrduToEnglishWord(word) {
    if (!word) return '';
    // Normalize out Arabic harakat/tanween/shadda/superscript alef so romanization never retains Arabic marks
    const cleaned = String(word).replace(/[\u064B-\u065F\u0670\u0640]/g, '');
    let result = '';
    let i = 0;
    while (i < cleaned.length) {
      const twoChar = cleaned.slice(i, i + 2);
      const match2 = UR_TO_EN_MAP.find(m => m.ur === twoChar);
      if (match2) {
        result += match2.en;
        i += 2;
        continue;
      }
      const oneChar = cleaned.slice(i, i + 1);
      const match1 = UR_TO_EN_MAP.find(m => m.ur === oneChar);
      if (match1) {
        if ((oneChar === 'ی' || oneChar === 'ي') && i === cleaned.length - 1) {
          result += 'i';
        } else if (oneChar === 'ے' && i === cleaned.length - 1) {
          result += 'e';
        } else if (oneChar === 'ہ' && i === cleaned.length - 1) {
          result += 'a';
        } else {
          result += match1.en;
        }
      } else {
        result += oneChar;
      }
      i++;
    }
    if (result.length > 0) {
      result = result.charAt(0).toUpperCase() + result.slice(1).toLowerCase();
    }
    return result;
  }

  const EN_TO_UR_MAP = [
    { en: 'sh', ur: 'ش' }, { en: 'ch', ur: 'چ' }, { en: 'chh', ur: 'چھ' }, { en: 'kh', ur: 'خ' },
    { en: 'gh', ur: 'غ' }, { en: 'ph', ur: 'پھ' }, { en: 'th', ur: 'تھ' }, { en: 'bh', ur: 'بھ' },
    { en: 'dh', ur: 'دھ' }, { en: 'jh', ur: 'جھ' }, { en: 'aa', ur: 'آ' }, { en: 'ee', ur: 'ی' },
    { en: 'oo', ur: 'و' }, { en: 'ai', ur: 'ائی' }, { en: 'au', ur: 'او' }, { en: 'b', ur: 'ب' },
    { en: 'p', ur: 'پ' }, { en: 't', ur: 'ت' }, { en: 'j', ur: 'ج' }, { en: 'h', ur: 'ح' },
    { en: 'd', ur: 'د' }, { en: 'r', ur: 'ر' }, { en: 'z', ur: 'ز' }, { en: 's', ur: 'س' },
    { en: 'f', ur: 'ف' }, { en: 'q', ur: 'ق' }, { en: 'k', ur: 'ک' }, { en: 'g', ur: 'گ' },
    { en: 'l', ur: 'ل' }, { en: 'm', ur: 'م' }, { en: 'n', ur: 'ن' }, { en: 'w', ur: 'و' },
    { en: 'v', ur: 'و' }, { en: 'y', ur: 'ی' }, { en: 'a', ur: 'ا' }, { en: 'e', ur: 'ے' },
    { en: 'i', ur: 'ی' }, { en: 'o', ur: 'و' }, { en: 'u', ur: 'و' }
  ];

  function phoneticEnglishToUrduWord(word) {
    if (!word) return '';
    const clean = word.toLowerCase().trim();
    let result = '';
    let i = 0;
    while (i < clean.length) {
      if (i + 3 <= clean.length) {
        const three = clean.slice(i, i + 3);
        const m3 = EN_TO_UR_MAP.find(m => m.en === three);
        if (m3) { result += m3.ur; i += 3; continue; }
      }
      if (i + 2 <= clean.length) {
        const two = clean.slice(i, i + 2);
        const m2 = EN_TO_UR_MAP.find(m => m.en === two);
        if (m2) { result += m2.ur; i += 2; continue; }
      }
      const one = clean.slice(i, i + 1);
      const m1 = EN_TO_UR_MAP.find(m => m.en === one);
      if (m1) {
        result += m1.ur;
      } else {
        result += one;
      }
      i++;
    }
    return result;
  }

  const DEV_TO_EN = {
    'अ': 'A', 'आ': 'Aa', 'इ': 'I', 'ई': 'Ee', 'उ': 'U', 'ऊ': 'Oo', 'ए': 'E', 'ऐ': 'Ai', 'ओ': 'O', 'औ': 'Au',
    'क': 'K', 'ख': 'Kh', 'ग': 'G', 'घ': 'Gh', 'ङ': 'Ng', 'च': 'Ch', 'छ': 'Chh', 'ज': 'J', 'झ': 'Jh', 'ञ': 'Ny',
    'ट': 'T', 'ठ': 'Th', 'ड': 'D', 'ढ': 'Dh', 'ण': 'N', 'त': 'T', 'थ': 'Th', 'द': 'D', 'ध': 'Dh', 'न': 'N',
    'प': 'P', 'फ': 'Ph', 'ब': 'B', 'भ': 'Bh', 'म': 'M', 'य': 'Y', 'र': 'R', 'ल': 'L', 'व': 'W', 'श': 'Sh',
    'ष': 'Sh', 'स': 'S', 'ह': 'H', 'क़': 'Q', 'ख़': 'Kh', 'ग़': 'Gh', 'ज़': 'Z', 'फ़': 'F', 'ड़': 'R', 'ढ़': 'Rh',
    'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ँ': 'n'
  };

  function phoneticDevanagariToEnglish(text) {
    if (!text) return '';
    let out = '';
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (DEV_TO_EN[c]) {
        out += DEV_TO_EN[c];
      } else if (c === '्') {
        // virama, skip
      } else {
        out += c;
      }
    }
    return out;
  }

  function phoneticUrduToDevanagariWord(word) {
    if (!word) return '';
    const map2 = {
      'بھ': 'भ', 'پھ': 'फ', 'تھ': 'थ', 'ٹھ': 'ठ', 'جھ': 'झ',
      'چھ': 'छ', 'دھ': 'ध', 'ڈھ': 'ढ', 'کھ': 'ख', 'گھ': 'घ', 'ڑھ': 'ढ़', 'ال': 'अल-'
    };
    const map1 = {
      'ا': 'अ', 'آ': 'आ', 'ب': 'ब', 'پ': 'प', 'ت': 'त', 'ٹ': 'ट', 'ث': 'स',
      'ج': 'ज', 'چ': 'च', 'ح': 'ह', 'خ': 'ख़', 'د': 'द', 'ڈ': 'ड', 'ذ': 'ज़',
      'ر': 'र', 'ڑ': 'ड़', 'ز': 'ज़', 'ژ': 'ज़', 'س': 'स', 'ش': 'श', 'ص': 'स',
      'ض': 'ज़', 'ط': 'त', 'ظ': 'ज़', 'ع': 'अ', 'غ': 'ग़', 'ف': 'फ़', 'ق': 'क़',
      'ک': 'क', 'گ': 'ग', 'ل': 'ल', 'م': 'म', 'ن': 'न', 'ں': 'ं', 'و': 'व',
      'ہ': 'ह', 'ھ': 'ह', 'ۂ': 'े', 'أ': 'अ', 'إ': 'इ', 'ة': 'ा', 'ـ': '', '۔': '।', '،': ',',
      'ء': '', 'ی': 'य', 'ي': 'ी', 'ے': 'ए', 'ٰ': 'ा', 'ئ': 'इ', 'ؤ': 'उ'
    };
    const vowels = new Set(['ا', 'آ', 'و', 'ی', 'ي', 'ے', 'ٰ', 'َ', 'ِ', 'ُ']);
    let out = '';
    for (let i = 0; i < word.length; i++) {
      const ch2 = word.slice(i, i + 2);
      if (map2[ch2]) {
        out += map2[ch2];
        i++;
        continue;
      }
      const ch = word[i];
      if (/[\u064B-\u065F\u0670]/.test(ch)) {
        if (ch === '\u0650') out += 'ि';
        else if (ch === '\u064F') out += 'ु';
        else if (ch === '\u0670') out += 'ा';
        continue;
      }
      if (i > 0 && vowels.has(ch)) {
        if (ch === 'ا' || ch === 'آ') out += 'ा';
        else if (ch === 'ی' || ch === 'ي') out += 'ी';
        else if (ch === 'ے') out += 'े';
        else if (ch === 'و') out += (i === 0 ? 'व' : 'ो');
        continue;
      }
      if (i === word.length - 1 && ch === 'ہ') {
        out += 'ा';
        continue;
      }
      out += (map1[ch] !== undefined ? map1[ch] : ch);
    }
    return out;
  }

  // 4. MAIN TRANSLITERATION FUNCTION (Text to Target Script)
  function transliterate(text, targetScript) {
    if (!text || typeof text !== 'string') return '';
    const clean = text.trim();
    if (!clean) return '';

    const sourceScript = detectScript(clean);
    if (!targetScript) {
      targetScript = (sourceScript === 'urdu') ? 'latin' : 'urdu';
    }

    if (sourceScript === targetScript) return clean;
    const isDevanagariTarget = targetScript === 'devanagari' || targetScript === 'hindi';

    // Handle Devanagari input (Hindi / Nepali)
    if (sourceScript === 'devanagari') {
      if (isDevanagariTarget) return clean;
      if (REVERSE_HI[clean]) {
        const urVal = REVERSE_HI[clean];
        if (targetScript === 'urdu') return urVal;
        if (targetScript === 'latin' && DICT[urVal]) return DICT[urVal].en;
      }
      const words = clean.split(/(\s+|[,\u060C\u061B\/-]+)/);
      const convertedWords = words.map(w => {
        if (/^\s+$/.test(w) || /^[,\u060C\u061B\/-]+$/.test(w)) return w;
        if (REVERSE_HI[w]) {
          const ur = REVERSE_HI[w];
          return (targetScript === 'urdu') ? ur : (DICT[ur] ? DICT[ur].en : w);
        }
        const engWord = phoneticDevanagariToEnglish(w);
        return (targetScript === 'latin') ? engWord : phoneticEnglishToUrduWord(engWord);
      });
      return convertedWords.join('');
    }

    // Urdu to Latin (English) or Devanagari (Hindi / Nepali)
    if (sourceScript === 'urdu' && (targetScript === 'latin' || isDevanagariTarget)) {
      const tokens = clean.split(/(\s+|[,\u060C\u061B\/()-]+)/);
      const mapped = [];
      const dictField = isDevanagariTarget ? 'hi' : 'en';

      let i = 0;
      while (i < tokens.length) {
        const tok = tokens[i];
        if (/^\s+$/.test(tok) || /^[,\u060C\u061B\/()-]+$/.test(tok)) {
          mapped.push(tok === '،' ? ', ' : tok);
          i++;
          continue;
        }

        if (i + 4 < tokens.length) {
          const threeWord = tok + tokens[i+1] + tokens[i+2] + tokens[i+3] + tokens[i+4];
          if (DICT[threeWord] && DICT[threeWord][dictField]) {
            mapped.push(DICT[threeWord][dictField]);
            i += 5;
            continue;
          }
        }

        if (i + 2 < tokens.length) {
          const twoWord = tok + tokens[i+1] + tokens[i+2];
          if (DICT[twoWord] && DICT[twoWord][dictField]) {
            mapped.push(DICT[twoWord][dictField]);
            i += 3;
            continue;
          }
        }

        if (DICT[tok] && DICT[tok][dictField]) {
          mapped.push(DICT[tok][dictField]);
        } else {
          mapped.push(isDevanagariTarget ? phoneticUrduToDevanagariWord(tok) : phoneticUrduToEnglishWord(tok));
        }
        i++;
      }

      const rawText = mapped.join('').replace(/,\s*,/g, ',').replace(/\s{2,}/g, ' ').trim();
      return isDevanagariTarget ? rawText : formatEnglishName(rawText);
    }

    // Latin (English) to Urdu
    if (sourceScript === 'latin' && targetScript === 'urdu') {
      const tokens = clean.split(/(\s+|[,\u060C\u061B\/-]+)/);
      const mapped = [];

      let i = 0;
      while (i < tokens.length) {
        const tok = tokens[i];
        if (/^\s+$/.test(tok) || /^[,\u060C\u061B\/-]+$/.test(tok)) {
          mapped.push(tok === ',' ? '، ' : tok);
          i++;
          continue;
        }

        // Check 3-word compound in REVERSE_EN
        if (i + 4 < tokens.length) {
          const threeWord = (tok + tokens[i+1] + tokens[i+2] + tokens[i+3] + tokens[i+4]).toLowerCase();
          if (REVERSE_EN[threeWord]) {
            mapped.push(REVERSE_EN[threeWord]);
            i += 5;
            continue;
          }
        }

        // Check 2-word compound in REVERSE_EN
        if (i + 2 < tokens.length) {
          const twoWord = (tok + tokens[i+1] + tokens[i+2]).toLowerCase();
          if (REVERSE_EN[twoWord]) {
            mapped.push(REVERSE_EN[twoWord]);
            i += 3;
            continue;
          }
        }

        const lower = tok.toLowerCase();
        if (REVERSE_EN[lower]) {
          mapped.push(REVERSE_EN[lower]);
        } else {
          mapped.push(phoneticEnglishToUrduWord(tok));
        }
        i++;
      }

      return mapped.join('').replace(/،\s*،/g, '،').replace(/\s{2,}/g, ' ');
    }

    return clean;
  }

  // 5. ALTERNATIVE SPELLINGS & SUGGESTIONS GENERATOR
  function getSuggestions(text, targetScript) {
    if (!text || typeof text !== 'string') return [];
    const clean = text.trim();
    if (!clean) return [];

    const sourceScript = detectScript(clean);
    if (!targetScript) {
      targetScript = (sourceScript === 'urdu') ? 'latin' : 'urdu';
    }

    const suggestions = [];
    const primary = transliterate(clean, targetScript);
    if (primary) suggestions.push(primary);

    // Look for alternates in dictionary
    const tokens = clean.split(/\s+/);
    if (sourceScript === 'urdu') {
      tokens.forEach(tok => {
        if (DICT[tok] && Array.isArray(DICT[tok].alts)) {
          DICT[tok].alts.forEach(alt => {
            const variant = clean.replace(tok, alt);
            const varTrans = transliterate(variant, 'latin');
            if (varTrans && !suggestions.includes(varTrans)) {
              suggestions.push(varTrans);
            }
          });
        }
      });
      // Also provide UPPERCASE variant
      if (primary) {
        const uppercase = primary.toUpperCase();
        if (!suggestions.includes(uppercase)) suggestions.push(uppercase);
      }
    } else if (sourceScript === 'latin') {
      if (primary && !suggestions.includes(primary)) suggestions.push(primary);
    }

    return [...new Set(suggestions)].slice(0, 4);
  }

  // 6. UI AUTO-BINDER & SUGGESTION STRIP CONTROLLER
  function bindBilingualFields(urduInputId, englishInputId, options) {
    const urduEl = document.getElementById(urduInputId);
    const enEl = document.getElementById(englishInputId);
    if (!urduEl || !enEl) return;

    const opt = Object.assign({
      isUppercaseEnglish: false,
      isAddress: false,
      onUpdate: null
    }, options);

    urduEl._isUserCustomized = false;
    enEl._isUserCustomized = false;

    function ensureSuggestionContainer(targetEl, idPrefix) {
      let strip = document.getElementById(`${idPrefix}_suggestionStrip`);
      if (!strip && targetEl.parentElement) {
        strip = document.createElement('div');
        strip.id = `${idPrefix}_suggestionStrip`;
        strip.className = 'mt-1.5 transition-all duration-200 hidden text-xs';
        targetEl.parentElement.appendChild(strip);
      }
      return strip;
    }

    const urduStrip = ensureSuggestionContainer(urduEl, urduInputId);
    const enStrip = ensureSuggestionContainer(enEl, englishInputId);

    function renderSuggestions(stripEl, targetInputEl, sourceText, targetScript, counterpartInputEl) {
      if (!stripEl || !sourceText || !sourceText.trim()) {
        if (stripEl) stripEl.classList.add('hidden');
        return;
      }

      const suggestions = getSuggestions(sourceText, targetScript);
      if (suggestions.length === 0) {
        stripEl.classList.add('hidden');
        return;
      }

      const isUrduTarget = (targetScript === 'urdu');
      const labelText = isUrduTarget 
        ? '✨ خودکار ترجمہ (متبادل املا چنیں یا خود ایڈٹ کریں):' 
        : '✨ Auto-Transliteration (Select alternate or edit directly):';
      const reConvertText = isUrduTarget ? '🔄 از سر نو تبدیل' : '🔄 Re-convert';

      let html = `
        <div class="p-2 rounded-xl bg-emerald-50/90 border border-emerald-200/80 shadow-xs space-y-1.5 font-sans">
          <div class="flex items-center justify-between gap-1 flex-wrap text-[11px]">
            <span class="font-bold text-emerald-950 flex items-center gap-1">
              <i class="fa-solid fa-wand-magic-sparkles text-gold-600 text-xs"></i>
              <span>${labelText}</span>
            </span>
            <button type="button" class="btn-reconvert text-[10px] px-2 py-0.5 rounded-lg bg-white border border-emerald-300 text-emerald-900 hover:bg-emerald-100 font-bold transition flex items-center gap-1 shadow-2xs">
              <span>${reConvertText}</span>
            </button>
          </div>
          <div class="flex items-center gap-1.5 flex-wrap">
      `;

      suggestions.forEach(sug => {
        const valToSet = (targetScript === 'latin' && opt.isUppercaseEnglish) ? sug.toUpperCase() : sug;
        const isCurrent = (targetInputEl.value.trim() === valToSet.trim());
        const pillClass = isCurrent
          ? 'bg-emerald-800 text-white font-bold border-emerald-900 shadow-xs'
          : 'bg-white hover:bg-emerald-100 text-emerald-950 font-semibold border-emerald-200';

        html += `
          <button type="button" class="chip-suggestion px-2.5 py-1 rounded-lg text-xs border transition active:scale-95 flex items-center gap-1 ${pillClass}" data-value="${valToSet.replace(/"/g, '&quot;')}">
            ${isCurrent ? '<i class="fa-solid fa-check text-[10px] text-gold-300"></i>' : ''}
            <span>${valToSet}</span>
          </button>
        `;
      });

      html += `
          </div>
        </div>
      `;

      stripEl.innerHTML = html;
      stripEl.classList.remove('hidden');

      stripEl.querySelectorAll('.chip-suggestion').forEach(btn => {
        btn.onclick = (e) => {
          e.preventDefault();
          const newVal = btn.getAttribute('data-value');
          targetInputEl.value = newVal;
          targetInputEl._isUserCustomized = true;
          renderSuggestions(stripEl, targetInputEl, sourceText, targetScript, counterpartInputEl);
          if (typeof opt.onUpdate === 'function') opt.onUpdate();
        };
      });

      const reBtn = stripEl.querySelector('.btn-reconvert');
      if (reBtn) {
        reBtn.onclick = (e) => {
          e.preventDefault();
          targetInputEl._isUserCustomized = false;
          let freshVal = transliterate(counterpartInputEl.value, targetScript);
          if (targetScript === 'latin' && opt.isUppercaseEnglish) freshVal = freshVal.toUpperCase();
          targetInputEl.value = freshVal;
          renderSuggestions(stripEl, targetInputEl, counterpartInputEl.value, targetScript, counterpartInputEl);
          if (typeof opt.onUpdate === 'function') opt.onUpdate();
        };
      }
    }

    let timerUrdu = null;
    let timerEn = null;

    // 1. Typing in Urdu Field -> Auto-fill English Field (Supports Urdu, Hindi, Nepali, English)
    urduEl.addEventListener('input', () => {
      clearTimeout(timerUrdu);
      timerUrdu = setTimeout(() => {
        const rawVal = urduEl.value.trim();
        if (!rawVal) {
          if (!enEl._isUserCustomized) enEl.value = '';
          if (enStrip) enStrip.classList.add('hidden');
          if (typeof opt.onUpdate === 'function') opt.onUpdate();
          return;
        }

        const script = detectScript(rawVal);

        // A. If user typed in Devanagari (Hindi / Nepali)
        if (script === 'devanagari') {
          const urTrans = transliterate(rawVal, 'urdu');
          urduEl.value = urTrans;
          let enTrans = transliterate(rawVal, 'latin');
          if (opt.isUppercaseEnglish) enTrans = enTrans.toUpperCase();
          enEl.value = enTrans;
          renderSuggestions(enStrip, enEl, urTrans, 'latin', urduEl);
          if (typeof opt.onUpdate === 'function') opt.onUpdate();
          return;
        }

        // B. If user typed English into the Urdu box
        if (script === 'latin') {
          const urTrans = transliterate(rawVal, 'urdu');
          urduEl.value = urTrans;
          let enTrans = rawVal;
          if (opt.isUppercaseEnglish) enTrans = enTrans.toUpperCase();
          enEl.value = enTrans;
          renderSuggestions(enStrip, enEl, urTrans, 'latin', urduEl);
          if (typeof opt.onUpdate === 'function') opt.onUpdate();
          return;
        }

        // C. Standard Urdu input
        if (!enEl._isUserCustomized || enEl.value.trim() === '') {
          let enTrans = transliterate(rawVal, 'latin');
          if (opt.isUppercaseEnglish) enTrans = enTrans.toUpperCase();
          enEl.value = enTrans;
        }

        renderSuggestions(enStrip, enEl, rawVal, 'latin', urduEl);
        if (typeof opt.onUpdate === 'function') opt.onUpdate();
      }, 200);
    });

    // 2. Typing in English Field -> Auto-fill Urdu Field (Supports English, Devanagari, Urdu)
    enEl.addEventListener('input', () => {
      enEl._isUserCustomized = true;

      clearTimeout(timerEn);
      timerEn = setTimeout(() => {
        const rawVal = enEl.value.trim();
        if (!rawVal) {
          if (!urduEl._isUserCustomized) urduEl.value = '';
          if (urduStrip) urduStrip.classList.add('hidden');
          if (typeof opt.onUpdate === 'function') opt.onUpdate();
          return;
        }

        const script = detectScript(rawVal);

        // A. If user typed Devanagari (Hindi / Nepali) into English box
        if (script === 'devanagari') {
          let enTrans = transliterate(rawVal, 'latin');
          if (opt.isUppercaseEnglish) enTrans = enTrans.toUpperCase();
          enEl.value = enTrans;
          const urTrans = transliterate(rawVal, 'urdu');
          urduEl.value = urTrans;
          renderSuggestions(urduStrip, urduEl, enTrans, 'urdu', enEl);
          if (typeof opt.onUpdate === 'function') opt.onUpdate();
          return;
        }

        // B. If user typed Urdu into English box
        if (script === 'urdu') {
          urduEl.value = rawVal;
          let enTrans = transliterate(rawVal, 'latin');
          if (opt.isUppercaseEnglish) enTrans = enTrans.toUpperCase();
          enEl.value = enTrans;
          renderSuggestions(enStrip, enEl, rawVal, 'latin', urduEl);
          if (typeof opt.onUpdate === 'function') opt.onUpdate();
          return;
        }

        // C. Standard English input
        if (!urduEl._isUserCustomized || urduEl.value.trim() === '') {
          const urTrans = transliterate(rawVal, 'urdu');
          urduEl.value = urTrans;
        }

        renderSuggestions(urduStrip, urduEl, rawVal, 'urdu', enEl);
        if (typeof opt.onUpdate === 'function') opt.onUpdate();
      }, 200);
    });

    urduEl.addEventListener('keydown', () => {
      urduEl._isUserCustomized = true;
    });

    enEl.addEventListener('blur', () => {
      if (enEl.value && !opt.isAddress) {
        enEl.value = formatEnglishName(enEl.value);
        if (typeof opt.onUpdate === 'function') opt.onUpdate();
      }
    });
  }

  // 7. INITIALIZE ALL STUDENT FORMS IN PORTAL
  function initAutoTransliteration() {
    // A. ONLINE ADMISSION FORM (in index.html)
    bindBilingualFields('formStudentName', 'formStudentNameEn', {
      isUppercaseEnglish: false,
      onUpdate: () => {
        if (typeof updateMakerPreview === 'function') updateMakerPreview();
      }
    });

    bindBilingualFields('formFatherName', 'formFatherNameEn', {
      isUppercaseEnglish: false
    });

    bindBilingualFields('formAddress', 'formAddressEn', {
      isAddress: true
    });

    // Admin Student Form (in index.html)
    bindBilingualFields('stuFormName', 'stuFormNameEn', {
      isUppercaseEnglish: false
    });

    bindBilingualFields('stuFormFather', 'stuFormFatherEn', {
      isUppercaseEnglish: false
    });

    // Admin Edit Admission Modal Form (in index.html)
    bindBilingualFields('editAdmStudentName', 'editAdmStudentNameEn', {
      isUppercaseEnglish: false
    });

    bindBilingualFields('editAdmFatherName', 'editAdmFatherNameEn', {
      isUppercaseEnglish: false
    });

    // B. IN-PAGE ID CARD MAKER STUDIO (in index.html #admSectionMaker)
    bindBilingualFields('makerNameUrdu', 'makerNameEn', {
      isUppercaseEnglish: false,
      onUpdate: () => {
        if (typeof updateMakerPreview === 'function') updateMakerPreview();
      }
    });

    bindBilingualFields('makerFatherUrdu', 'makerFatherEn', {
      isUppercaseEnglish: false,
      onUpdate: () => {
        if (typeof updateMakerPreview === 'function') updateMakerPreview();
      }
    });

    // C. FULL CR80 PVC STUDIO (in student-id-card.html)
    bindBilingualFields('inputNameUrdu', 'inputNameEn', {
      onUpdate: () => {
        if (typeof updatePreview === 'function') updatePreview();
      }
    });

    bindBilingualFields('inputFatherUrdu', 'inputFatherEn', {
      onUpdate: () => {
        if (typeof updatePreview === 'function') updatePreview();
      }
    });

    bindBilingualFields('inputDesigUrdu', 'inputDesigEn', {
      onUpdate: () => {
        if (typeof updatePreview === 'function') updatePreview();
      }
    });
  }

  // Auto initialize on DOM ready in browser
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initAutoTransliteration);
    } else {
      initAutoTransliteration();
    }
  }

  // Export public API
  const TransliterationEngine = {
    DICT,
    REVERSE_EN,
    REVERSE_HI,
    detectScript,
    transliterate,
    formatEnglishName,
    getSuggestions,
    bindBilingualFields,
    initAutoTransliteration
  };

  if (typeof window !== 'undefined') {
    window.TransliterationEngine = TransliterationEngine;
    window.formatEnglishName = formatEnglishName;
    window.transliterate = transliterate;
  }
  if (typeof globalThis !== 'undefined') {
    globalThis.TransliterationEngine = TransliterationEngine;
    globalThis.formatEnglishName = formatEnglishName;
    globalThis.transliterate = transliterate;
  }
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = TransliterationEngine;
  }

})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
