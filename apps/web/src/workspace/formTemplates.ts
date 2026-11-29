import type { CustomForm } from "@apniboli/core";

export const FORM_TEMPLATES: readonly CustomForm[] = [
  {
    id: "tpl-ration",
    name: "Ration card survey",
    description: "Household details for a ration card or PDS eligibility check.",
    questions: [
      { id: "head", hi: "परिवार के मुखिया का नाम क्या है?", en: "Head of family", kind: "text", confirm: true },
      { id: "members", hi: "परिवार में कितने लोग हैं?", en: "Family members", kind: "number", min: 1, max: 20, confirm: false },
      { id: "phone", hi: "मोबाइल नंबर बताइए।", en: "Mobile number", kind: "phone", confirm: true },
      { id: "village", hi: "आप किस गाँव से हैं?", en: "Village", kind: "text", confirm: false },
      { id: "bpl", hi: "क्या आपके पास बीपीएल कार्ड है?", en: "Has BPL card", kind: "yes_no", confirm: false },
      { id: "card", hi: "अभी कौन सा राशन कार्ड है: अंत्योदय, पात्र गृहस्थी, या कोई नहीं?", en: "Current ration card", kind: "choice", options: ["अंत्योदय", "पात्र गृहस्थी", "कोई नहीं"], confirm: false },
      { id: "income", hi: "परिवार की महीने की आमदनी कितनी है?", en: "Monthly income (Rs)", kind: "number", min: 0, max: 500000, confirm: true },
      { id: "lpg", hi: "क्या घर में गैस कनेक्शन है?", en: "Has LPG connection", kind: "yes_no", confirm: false },
      { id: "aadhaar", hi: "क्या सभी सदस्यों का आधार बना है?", en: "Aadhaar for all members", kind: "yes_no", confirm: false },
    ],
  },
  {
    id: "tpl-kisan",
    name: "Kisan loan intake",
    description: "First conversation for a Kisan Credit Card or crop loan.",
    questions: [
      { id: "name", hi: "किसान का पूरा नाम क्या है?", en: "Farmer name", kind: "text", confirm: true },
      { id: "phone", hi: "मोबाइल नंबर बताइए।", en: "Mobile number", kind: "phone", confirm: true },
      { id: "village", hi: "खेत किस गाँव में है?", en: "Village", kind: "text", confirm: false },
      { id: "land", hi: "कितने बीघा ज़मीन है?", en: "Land (bigha)", kind: "number", min: 0, max: 500, confirm: true },
      { id: "crop", hi: "मुख्य फसल कौन सी है: गेहूं, धान, गन्ना, या आलू?", en: "Main crop", kind: "choice", options: ["गेहूं", "धान", "गन्ना", "आलू"], confirm: false },
      { id: "owner", hi: "क्या ज़मीन आपके नाम पर है?", en: "Land in own name", kind: "yes_no", confirm: false },
      { id: "kcc", hi: "क्या पहले से किसान क्रेडिट कार्ड है?", en: "Already has KCC", kind: "yes_no", confirm: false },
      { id: "amount", hi: "कितने रुपये का लोन चाहिए?", en: "Loan needed (Rs)", kind: "number", min: 1000, max: 1000000, confirm: true },
      { id: "bank", hi: "किस बैंक में खाता है?", en: "Bank", kind: "text", confirm: false },
      { id: "pmkisan", hi: "क्या पीएम किसान की किस्त आती है?", en: "Gets PM-KISAN", kind: "yes_no", confirm: false },
      { id: "visit", hi: "बैंक जाने की तारीख क्या रखें?", en: "Bank visit date", kind: "date", confirm: true },
    ],
  },
  {
    id: "tpl-shop",
    name: "Kirana shop survey",
    description: "Small shop details for a business correspondent or MSME drive.",
    questions: [
      { id: "owner", hi: "दुकान मालिक का नाम क्या है?", en: "Owner name", kind: "text", confirm: true },
      { id: "shop", hi: "दुकान का नाम क्या है?", en: "Shop name", kind: "text", confirm: false },
      { id: "phone", hi: "मोबाइल नंबर बताइए।", en: "Mobile number", kind: "phone", confirm: true },
      { id: "years", hi: "दुकान कितने साल से चल रही है?", en: "Years running", kind: "number", min: 0, max: 80, confirm: false },
      { id: "upi", hi: "क्या आप यूपीआई से पैसे लेते हैं?", en: "Accepts UPI", kind: "yes_no", confirm: false },
      { id: "sales", hi: "रोज़ की बिक्री लगभग कितनी है?", en: "Daily sales (Rs)", kind: "number", min: 0, max: 1000000, confirm: true },
      { id: "udyam", hi: "क्या उद्यम रजिस्ट्रेशन है?", en: "Udyam registered", kind: "yes_no", confirm: false },
    ],
  },
];
