/**
 * The AI helper's starting knowledge: question + official answer, written by the transport committee.
 * Seeded only into an empty database; afterwards the committee edits it on the committee site (AI knowledge page).
 * Questions include common Bangla / Banglish wording; the AI matches on meaning, so exact words do not matter.
 */
module.exports = [
  {
    question: "How do I get from Tongi College Gate to Daffodil International University (DIU)? Can I go by local transport? How much is the fare? (Tongi theke DIU kivabe jabo, local e jawa jay, koto tk vara)",
    answer:
      "By university bus: see the transport schedule. By local transport: first go from College Gate to Station Road (rickshaw fare 20 BDT, bus fare 10 BDT). From Station Road take a minibus to Ashulia (fare 20 BDT). Finally take a rickshaw from Ashulia to DIU (fare 50 BDT).",
  },
  {
    question: "What is the transport fee? How much is the transport fee (transport fee koto tk)?",
    answer: "Tri-semester: 3,000 BDT. Bi-semester: 4,500 BDT.",
  },
  {
    question: "Where and how do I pay the transport fee (transport fee kothay ar kivabe joma dibo)?",
    answer:
      "প্রতি সেমিস্টারের শুরুতে NFE বিল্ডিংয়ের সামনে অবস্থিত একাউন্টস অফিসে (Accounts Office) ফি জমা দিতে হবে। আপনি চাইলে একাউন্টস অফিসে রিসিট লিখে জমা দিতে পারেন অথবা ওয়ান কার্ড (1 Card) দিয়েও পেমেন্ট করতে পারেন।",
  },
  {
    question: "What should I do if I face any problem in transport or on the bus (transport related problem hole ki korbo)?",
    answer: "Report it through the Complain panel (it is anonymous and the committee reviews every complaint). You can also contact the Transport Committee directly.",
  },
  {
    question: "What if someone rags or harasses students on the bus (bus e ragging hole ki korbo)?",
    answer: "Harassment of any kind is strictly not allowed and will be reported to the Transport Committee.",
  },
  {
    question: "Are there separate seats or separate buses for girls (meyeder jonno seat alada, alada bus koyta ashe)?",
    answer:
      "আপাতত মেয়েদের জন্য আলাদা কোনো বাস নেই, তবে বাসে মেয়েদের জন্য আলাদা সিট নির্ধারিত আছে। সামনের দুই পাশে প্রথম দুইটি করে আসন ফ্যাকাল্টিদের জন্য সংরক্ষিত। এরপর থেকে বাসের মাঝামাঝি অংশ পর্যন্ত মেয়েদের আসন। মাঝামাঝি থেকে পেছনের দিকের আসনগুলো ছেলেদের জন্য। ফ্যাকাল্টি না থাকলে ফ্যাকাল্টিদের আসনেও মেয়েরা বসতে পারবে। (এই নিয়ম পরবর্তী নির্দেশনা না দেওয়া পর্যন্ত প্রযোজ্য।)",
  },
  {
    question: "What is the bus seating arrangement? Which seats are for faculty, girls and boys (bus er asonbinyas, kon seat kader jonno)?",
    answer:
      "পরবর্তী নির্দেশনা না দেওয়া পর্যন্ত: ১) বাসের সামনের দুই পাশে প্রথম দুইটি করে আসন ফ্যাকাল্টিদের জন্য সংরক্ষিত। ২) ফ্যাকাল্টিদের আসনের পর থেকে বাসের মাঝামাঝি অংশ পর্যন্ত মেয়েদের আসন। ৩) মাঝামাঝি থেকে পেছনের দিকের আসনগুলো ছেলেদের জন্য। ৪) ছেলে ও মেয়ে একসঙ্গে বসতে চাইলে মাঝের নির্ধারিত আসনগুলো ব্যবহার করতে হবে। ৫) ড্রাইভারের পাশের আসনে মেয়েদের বসা সম্পূর্ণ নিষিদ্ধ। ৬) ফ্যাকাল্টি উপস্থিত না থাকলে ফ্যাকাল্টিদের আসনগুলোতে মেয়েরা বসতে পারবে। নিয়ম অমান্য করলে কমিটি প্রয়োজনীয় ব্যবস্থা নেবে।",
  },
  {
    question: "Can girls sit beside the driver (driver er pashe meyera boshte parbe)? Which seats are reserved for faculty (faculty der seat)?",
    answer:
      "ড্রাইভারের পাশের আসনে মেয়েদের বসা সম্পূর্ণ নিষিদ্ধ। বাসের সামনের দুই পাশে প্রথম দুইটি করে আসন ফ্যাকাল্টিদের জন্য সংরক্ষিত; ফ্যাকাল্টি বাসে না থাকলে সেই আসনগুলোতে মেয়েরা বসতে পারবে।",
  },
  {
    question: "What should I do if the bus is full (bus full thakle ki korbo)?",
    answer: "বাস ফুল থাকলে নেমে যাবেন, কখনো বাসে দাঁড়িয়ে যাওয়ার চেষ্টা করবেন না। ট্রান্সপোর্ট থেকে অবশ্যই পরবর্তী বাস দেওয়া হবে, বাসের কোনো শর্টেজ হয় না।",
  },
  {
    question: "Can boys and girls sit together on the bus (chele meye eksathe bosha jabe)?",
    answer:
      "হ্যাঁ, ছেলে ও মেয়ে একসঙ্গে বসতে চাইলে বাসের মাঝের নির্ধারিত আসনগুলো ব্যবহার করতে হবে। কোনো মেয়ে দাঁড়িয়ে থাকলে ছেলেটিকে সিট ছেড়ে দিয়ে পেছনে চলে যেতে হবে।",
  },
  {
    question: "Is taking an introduction of new students on the bus ragging (bus e porichoy ba introduction neya ki ragging)?",
    answer:
      "না, এটি র‍্যাগিং নয়। নতুনদের ভালোভাবে চেনা এবং সিনিয়র-জুনিয়রদের মধ্যে বন্ডিং বাড়ানোর জন্য এটি একটি সাধারণ প্রক্রিয়া। এটি র‍্যাগিংয়ের আওতায় পড়ে না।",
  },
  { question: "Do the buses run on Friday (shukrobar bus ache)?", answer: "Yes, buses have their own schedule on Fridays. Open the Schedule panel to see the Friday timings." },
  {
    question: "How do I submit my class routine, and can I change it (routine kivabe dibo, vul hole change kora jay)?",
    answer:
      "আপনি ‘Submit Routine’ প্যানেল থেকে আপনার ক্লাস রুটিন জমা দিতে এবং প্রয়োজনে পরিবর্তন করতে পারবেন। ভুল হলে একই Student ID দিয়ে আবার জমা দিন, আগের রুটিন স্বয়ংক্রিয়ভাবে বদলে যাবে।",
  },
  {
    question: "How do I see the committee members and their contact links, or complain about a driver (committee member der contact, driver er complain)?",
    answer:
      "কমিটির সদস্যদের তথ্য এবং তাদের কন্টাক্ট লিংক দেখতে ‘Committee Members’ প্যানেল ভিজিট করুন। ড্রাইভার বা বাস নিয়ে অভিযোগ জানাতে চাইলে ‘Complain’ প্যানেল ব্যবহার করুন (এটি বেনামী)।",
  },
  {
    question: "If I lose something on the bus, what should I do (bus e kono jinish hariye gele ki korbo)?",
    answer:
      "Report the lost item to someone from the Transport Committee and let them know which bus you were on. Alternatively, go to the Transport Office the next day and tell them about your problem; they will help you find it.",
  },
  {
    question: "Where is the Transport Office located (transport office kothay)?",
    answer: "ড্যাফোডিলের বাসগুলো যেখানে রাখা হয়, ঠিক তার একদম শেষ প্রান্তে ট্রান্সপোর্ট অফিস অবস্থিত।",
  },
  {
    question: "How do I get a transport card? What if I lose it (transport card kivabe pabo, hariye gele ki korbo)?",
    answer:
      "ট্রান্সপোর্টের জন্য আলাদা কোনো কার্ড নেই, আপনার ইউনিভার্সিটির আইডি কার্ডই (ID Card) ট্রান্সপোর্ট কার্ড হিসেবে কাজ করবে। কার্ডটি হারিয়ে গেলে থানায় জিডি (GD) করতে হবে এবং সেই জিডির কপি দিয়ে নতুন আইডি কার্ড বানাতে হবে।",
  },
  {
    question: "Can I travel without a transport card or ID card (card chara bus e uthte parbo)? Is there a one-day permission?",
    answer: "No, you cannot. University buses are strictly prohibited without a transport card, and every student must wear their ID card while travelling and when boarding the bus. However, you can take a one-day permission by contacting the Transport Office directly.",
  },
  { question: "Do I need a password or an account to use Transport Desk?", answer: "No. Students do not need a password. You only use your Student ID and name. Only committee members sign in with a password." },
  { question: "What is the Dashboard or live board (dashboard ki)?", answer: "The Dashboard shows how many students plan to ride each bus, day by day, based on the routines students submitted." },
  { question: "Where can I see the latest announcements (notice kothay dekhbo)?", answer: "Open the Notice panel to read the latest announcements from the committee." },
  { question: "How do I join the community Messenger group (group e kivabe join korbo)?", answer: "Open the Groups panel and tap the group you want. It opens the Messenger or Facebook group link." },
  { question: "Where can I see the bus stops and the route map (stoppage, route map kothay)?", answer: "Open the Routes panel to see the route map and the list of stoppages." },
  {
    question: "Which areas have buses? Is there a bus from my area (kon kon area theke bus ashe, onno area theke bus ache)?",
    answer: "There are bus routes for Tongi, Mirpur, Mugda, Konabari–Kashimpur, Savar, Baipail, Narayanganj, Dhanmondi and Uttara. Open the Schedule panel and pick your region to see its times. For an area that is not listed, please contact the transport committee (Committee Members panel).",
  },
  {
    question: "What do I need to do to join the Transport Committee (transport committee te join hote ki korte hobe)? ট্রান্সপোর্ট কমিটিতে জয়েন হইতে কি করা লাগে?",
    answer: "To officially join the Transport Committee, you need to contact the committee.",
  },
  {
    question: "Are Transport Committee members paid (transport committee te member ke pay kore naki, taka dey)? ট্রান্সপোর্ট কমিটিতে মেম্বারকে পে করে নাকি?",
    answer: "No. Being on the Transport Committee is voluntary, and members are not paid.",
  },
  {
    question: "What is the benefit of joining the Transport Committee (transport committee te join korle ki labh)? ট্রান্সপোর্ট কমিটিতে জয়েন হইলে কি লাভ?",
    answer: "There is no separate financial benefit.",
  },
  {
    question: "What does the Transport Committee do (committee r kaj ki)? কমিটির কাজ কী?",
    answer: "The committee looks into the problems of the buses and the passengers and informs the Transport Office about them.",
  },
  { question: "Who runs Transport Desk (ke chalay, ke banaise)?", answer: "Transport Desk is run by the student transport committee. You can see the committee members in the Committee Members panel." },
];
