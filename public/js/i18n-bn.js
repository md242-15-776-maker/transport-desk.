/**
 * Bangla dictionary for the student site. Keys are the exact English texts the page shows; values are the Bangla.
 * Anything not listed here (for example text the committee wrote) is simply left as it is.
 * Only plain text is ever swapped in (never HTML), so a translation can never inject markup.
 */
export const BN = {
  /* ---- navigation, buttons, header ---- */
  "Skip to content": "মূল অংশে যান",
  Home: "হোম",
  "Submit routine": "রুটিন জমা দিন",
  Dashboard: "ড্যাশবোর্ড",
  Profile: "প্রোফাইল",
  PROFILE: "প্রোফাইল",
  "Update profile": "প্রোফাইল হালনাগাদ করুন",
  "Save Profile": "প্রোফাইল সংরক্ষণ করুন",
  "Log out": "লগ আউট",
  Notice: "নোটিশ",
  Schedule: "সময়সূচি",
  Routes: "রুট",
  Rules: "নিয়মাবলি",
  Groups: "গ্রুপ",
  Complain: "অভিযোগ",
  Committee: "কমিটি",
  "Committee Members": "কমিটির সদস্যরা",
  "Committee members": "কমিটির সদস্যরা",
  "Toggle light/dark mode": "লাইট/ডার্ক মোড পরিবর্তন করুন",
  "Dark mode": "ডার্ক মোড",
  Main: "মূল",
  "Quick access": "দ্রুত অ্যাক্সেস",
  "Quick links": "দ্রুত লিংক",
  Close: "বন্ধ করুন",
  "Close chat": "চ্যাট বন্ধ করুন",
  Day: "দিন",

  /* ---- home ---- */
  A: "আরও",
  SMARTER: "স্মার্ট",
  "WAY TO": "উপায়ে",
  "RIDE.": "ভ্রমণ।",
  "BOARDING!": "বোর্ডিং!",
  "No more guessing which bus to run. Transport Desk turns messy class routines into a live, real-time passenger demand board.":
    "কোন বাস চলবে তা আর আন্দাজ করতে হবে না। ট্রান্সপোর্ট ডেস্ক এলোমেলো ক্লাস রুটিনকে একটি লাইভ, রিয়েল-টাইম যাত্রী চাহিদা বোর্ডে রূপ দেয়।",
  "View live board": "লাইভ বোর্ড দেখুন",
  "Sat-Thu only": "শুধু শনি–বৃহস্পতি",
  "Going — to campus": "যাওয়া — ক্যাম্পাসে",
  "Coming — from campus": "ফেরা — ক্যাম্পাস থেকে",

  /* ---- routine form ---- */
  "Submit your class routine": "আপনার ক্লাস রুটিন জমা দিন",
  "This is how we know which bus you actually need — no Friday, Sat–Thu only.": "এভাবেই আমরা জানি আপনার কোন বাসটি আসলে দরকার — শুক্রবার নেই, শুধু শনি–বৃহস্পতি।",
  "Student ID": "স্টুডেন্ট আইডি",
  "Full Name": "পুরো নাম",
  "Full name": "পুরো নাম",
  "Your Full Name": "আপনার পুরো নাম",
  "Your name": "আপনার নাম",
  "Semester system": "সেমিস্টার সিস্টেম",
  "Tri-semester": "ট্রাই-সেমিস্টার",
  "Bi-semester": "বাই-সেমিস্টার",
  "Weekly routine": "সাপ্তাহিক রুটিন",
  'Select your preferred going and coming bus for each day. Check "No class" for a day off.': "প্রতিদিনের জন্য আপনার পছন্দের যাওয়া ও ফেরার বাস বেছে নিন। ছুটির দিনের জন্য “ক্লাস নেই” টিক দিন।",
  "No class": "ক্লাস নেই",
  "Copy Saturday to all days": "শনিবারের পছন্দ সব দিনে কপি করুন",
  "Save routine": "রুটিন সংরক্ষণ করুন",
  "Saving...": "সংরক্ষণ হচ্ছে...",
  "Saving preferences...": "পছন্দ সংরক্ষণ হচ্ছে...",
  "Saved! Your preferred bus choices have been recorded.": "সংরক্ষিত হয়েছে! আপনার পছন্দের বাসগুলো নথিভুক্ত হয়েছে।",
  "Routine saved.": "রুটিন সংরক্ষিত হয়েছে।",
  "Saturday's choices copied to every day.": "শনিবারের পছন্দ সব দিনে কপি হয়েছে।",
  "Enter a valid Student ID.": "সঠিক স্টুডেন্ট আইডি দিন।",
  "Please enter a valid Student ID (letters, numbers, dashes) and your name.": "সঠিক স্টুডেন্ট আইডি (অক্ষর, সংখ্যা, ড্যাশ) ও আপনার নাম দিন।",
  "Please fill in a valid Student ID, name and semester system.": "সঠিক স্টুডেন্ট আইডি, নাম ও সেমিস্টার সিস্টেম দিন।",
  Saturday: "শনিবার",
  Sunday: "রবিবার",
  Monday: "সোমবার",
  Tuesday: "মঙ্গলবার",
  Wednesday: "বুধবার",
  Thursday: "বৃহস্পতিবার",
  Friday: "শুক্রবার",

  /* ---- dashboard ---- */
  "Bus demand board": "বাসের চাহিদা বোর্ড",
  "Real student counts per station.": "স্টেশনভিত্তিক প্রকৃত শিক্ষার্থী সংখ্যা।",
  "Live · refreshes every minute": "লাইভ · প্রতি মিনিটে হালনাগাদ হয়",
  "Bi only": "শুধু বাই",
  "Tri only": "শুধু ট্রাই",
  "Both (Bi + Tri)": "উভয় (বাই + ট্রাই)",
  Station: "স্টেশন",
  Departs: "ছাড়ার সময়",
  Total: "মোট",
  Collegate: "কলেজগেট",
  Route: "রুট",
  "Route / stoppage": "রুট / স্টপেজ",
  Student: "শিক্ষার্থী",
  "Could not load the live board: ": "লাইভ বোর্ড লোড করা যায়নি: ",

  /* ---- profile ---- */
  "No password needed. Committee members sign in on the committee site.": "পাসওয়ার্ড লাগবে না। কমিটির সদস্যরা কমিটির সাইটে সাইন ইন করেন।",
  "Logged out.": "লগ আউট হয়েছে।",
  "Your session ended. Please log in again.": "আপনার সেশন শেষ হয়েছে। আবার লগ ইন করুন।",
  "Incorrect ID or password.": "আইডি বা পাসওয়ার্ড ভুল।",
  "Student ID and Name are required.": "স্টুডেন্ট আইডি ও নাম দিতে হবে।",
  "Invalid Student ID.": "স্টুডেন্ট আইডি সঠিক নয়।",

  /* ---- notices ---- */
  "Transport notices": "ট্রান্সপোর্ট নোটিশ",
  "No notice": "কোনো নোটিশ নেই",
  "No notices yet": "এখনো কোনো নোটিশ নেই",

  /* ---- schedule ---- */
  "Transport Schedule": "পরিবহন সময়সূচি",
  "Transport Schedule for Fall 2026": "ফল ২০২৬ এর পরিবহন সময়সূচি",
  "Saturday – Thursday": "শনিবার – বৃহস্পতিবার",
  "Friday Schedule": "শুক্রবারের সময়সূচি",
  "NB:": "বি.দ্র.:",
  "No routes scheduled.": "কোনো রুট নির্ধারিত নেই।",
  "No stops added": "কোনো স্টপ যোগ করা হয়নি",
  "Other routes": "অন্যান্য রুট",
  "Open on map": "মানচিত্রে খুলুন",
  "Open interactive map": "ইন্টারঅ্যাকটিভ মানচিত্র খুলুন",
  "Could not load the schedule.": "সময়সূচি লোড করা যায়নি।",
  "Tongi Transport Community": "টঙ্গী ট্রান্সপোর্ট কমিউনিটি",
  "University buses are strictly prohibited without a transport card, and all students must wear their ID cards while traveling or getting on the bus.":
    "ট্রান্সপোর্ট কার্ড ছাড়া বিশ্ববিদ্যালয়ের বাসে ওঠা কঠোরভাবে নিষিদ্ধ, এবং ভ্রমণের সময় ও বাসে ওঠার সময় সব শিক্ষার্থীকে আইডি কার্ড পরে থাকতে হবে।",
  "From Station Road": "স্টেশন রোড থেকে",
  "Till Station Road": "স্টেশন রোড পর্যন্ত",
  "Through Uttara": "উত্তরা হয়ে",
  "From Savar": "সাভার থেকে",
  "From Rajlokkhi": "রাজলক্ষ্মী থেকে",
  "Will go up to Nabinagar": "নবীনগর পর্যন্ত যাবে",
  "Will go up to Moylar Mor": "ময়লার মোড় পর্যন্ত যাবে",
  "Up to Technical Bus Stand": "টেকনিক্যাল বাস স্ট্যান্ড পর্যন্ত",
  "Coming soon": "শীঘ্রই আসছে",
  "Mirpur 10 to DSC": "মিরপুর ১০ থেকে DSC",
  "DSC to Mirpur 01, 10": "DSC থেকে মিরপুর ০১, ১০",
  "DSC-(Mirpur 01 SONY)": "DSC–(মিরপুর ০১ সনি)",
  "DSC-(Mirpur 01,10,11,Pallabi,ECB)": "DSC–(মিরপুর ০১, ১০, ১১, পল্লবী, ইসিবি)",
  "Baipail to DSC": "বাইপাইল থেকে DSC",
  "C&B to DSC": "সি অ্যান্ড বি থেকে DSC",
  "Polashbari U-turn to DSC": "পলাশবাড়ী ইউ-টার্ন থেকে DSC",
  "DSC to C&B": "DSC থেকে সি অ্যান্ড বি",
  "DSC to Polashbari U-turn": "DSC থেকে পলাশবাড়ী ইউ-টার্ন",
  "DSC to Baipail": "DSC থেকে বাইপাইল",
  "DSC-C&B-Nabinagar": "DSC–সি অ্যান্ড বি–নবীনগর",
  "Will go (To DSC)": "যাবে (DSC এর দিকে)",
  "Return bus (From DSC)": "ফেরার বাস (DSC থেকে)",
  "DIU Transport Support": "ডিআইইউ ট্রান্সপোর্ট সাপোর্ট",
  "MUGDA Transport Community": "মুগদা ট্রান্সপোর্ট কমিউনিটি",
  "Konabari – Kashimpur Transport Community": "কোনাবাড়ী – কাশিমপুর ট্রান্সপোর্ট কমিউনিটি",
  "DIU – Savar Bus Community": "ডিআইইউ – সাভার বাস কমিউনিটি",
  "Narayanganj Transport Community": "নারায়ণগঞ্জ ট্রান্সপোর্ট কমিউনিটি",
  "Dhanmondi Transport Community": "ধানমন্ডি ট্রান্সপোর্ট কমিউনিটি",
  "DIU Uttara Students Community (USC)": "ডিআইইউ উত্তরা স্টুডেন্টস কমিউনিটি (USC)",
  "Transport Schedule of Mirpur Route · Fall-2026 (Regular Service)": "মিরপুর রুটের পরিবহন সময়সূচি · ফল-২০২৬ (নিয়মিত সার্ভিস)",
  "Bus Schedule Regular · Fall 2026": "নিয়মিত বাস সময়সূচি · ফল ২০২৬",
  "Bus Schedule for Fall-26": "ফল-২৬ এর বাস সময়সূচি",
  "Baipail Bus Schedule · Fall 2026": "বাইপাইল বাস সময়সূচি · ফল ২০২৬",
  "Transport Schedule of Narayanganj Route · Fall-2026": "নারায়ণগঞ্জ রুটের পরিবহন সময়সূচি · ফল-২০২৬",
  "Bus Schedule · Fall 2026": "বাস সময়সূচি · ফল ২০২৬",
  "Only one or two buses are assigned for ECB.": "ইসিবি-র জন্য মাত্র একটি বা দুটি বাস বরাদ্দ আছে।",
  "Please ensure that everyone wears their ID card and waits at the designated bus stoppages.": "সবাই যেন আইডি কার্ড পরে থাকে এবং নির্ধারিত বাস স্টপেজে অপেক্ষা করে, তা নিশ্চিত করুন।",

  /* ---- routes ---- */
  "Bus Route Details": "বাসের রুটের বিবরণ",
  "Stoppages & Landmarks": "স্টপেজ ও ল্যান্ডমার্ক",
  "Open map ↗": "মানচিত্র খুলুন ↗",
  "Route map preview": "রুটের মানচিত্রের প্রিভিউ",
  "⚠ Image preview unavailable.": "⚠ ছবির প্রিভিউ পাওয়া যায়নি।",
  "Official Tongi Route Map & Corridor": "টঙ্গী রুটের অফিসিয়াল মানচিত্র ও করিডর",
  "No routes yet.": "এখনো কোনো রুট নেই।",
  "No stoppages listed for this route.": "এই রুটের কোনো স্টপেজ তালিকাভুক্ত নেই।",
  "Could not load the routes.": "রুট লোড করা যায়নি।",
  "Tongi College Gate": "টঙ্গী কলেজ গেট",
  "DSC Campus": "DSC ক্যাম্পাস",
  "(Main Pickup Point)": "(প্রধান পিকআপ পয়েন্ট)",
  "(Bus Stand Stoppage)": "(বাস স্ট্যান্ড স্টপেজ)",
  "(Mini Bus Stand)": "(মিনিবাস স্ট্যান্ড)",
  "(Terminal)": "(টার্মিনাল)",
  "(SONY Cinema Hall)": "(সনি সিনেমা হল)",

  /* ---- rules ---- */
  "Rules & Guidelines": "নিয়মাবলি ও নির্দেশিকা",
  "Official campus bus rules, boarding etiquette and safety guidelines.": "ক্যাম্পাস বাসের অফিসিয়াল নিয়ম, বাসে ওঠার শিষ্টাচার ও নিরাপত্তা নির্দেশিকা।",
  "Could not load the rules: ": "নিয়মাবলি লোড করা যায়নি: ",
  "Every student must carry a valid transport card. Buses are strictly prohibited without one.": "প্রতিটি শিক্ষার্থীকে বৈধ ট্রান্সপোর্ট কার্ড সঙ্গে রাখতে হবে। কার্ড ছাড়া বাসে ওঠা কঠোরভাবে নিষিদ্ধ।",
  "Wear your university ID card while travelling and when boarding the bus.": "ভ্রমণের সময় ও বাসে ওঠার সময় আপনার বিশ্ববিদ্যালয়ের আইডি কার্ড পরে থাকুন।",
  "Be respectful to the driver, helper and fellow passengers. Harassment of any kind will be reported.": "ড্রাইভার, হেল্পার ও সহযাত্রীদের প্রতি সম্মান দেখান। যেকোনো ধরনের হয়রানি কমিটির কাছে জানানো হবে।",
  "Report problems, lost items or misconduct through the Complain box or to the transport committee.": "সমস্যা, হারানো জিনিস বা অসদাচরণ অভিযোগ বাক্সের মাধ্যমে বা ট্রান্সপোর্ট কমিটিকে জানান।",
  "Seating arrangement (applies until further notice) – Seats for faculty: the first two seats on each side at the front of the bus are reserved for faculty.":
    "আসনবিন্যাস (পরবর্তী নির্দেশনা না দেওয়া পর্যন্ত প্রযোজ্য) – ফ্যাকাল্টিদের জন্য আসন: বাসের সামনের দুই পাশে প্রথম দুইটি করে আসন ফ্যাকাল্টিদের জন্য সংরক্ষিত থাকবে।",
  "Seating arrangement – Seats for girls: from the seats after the faculty seats up to the middle of the bus are for girls.":
    "আসনবিন্যাস – মেয়েদের জন্য আসন: ফ্যাকাল্টিদের জন্য সংরক্ষিত আসনের পর থেকে বাসের মাঝামাঝি অংশ পর্যন্ত মেয়েদের জন্য নির্ধারিত থাকবে।",
  "Seating arrangement – Boys and girls sitting together: if a boy and a girl want to sit together, they must use the designated seats in the middle of the bus.":
    "আসনবিন্যাস – ছেলে-মেয়ে একসঙ্গে বসার ক্ষেত্রে: কোনো ছেলে ও মেয়ে একসঙ্গে বসতে চাইলে বাসের মাঝের নির্ধারিত আসনগুলো ব্যবহার করতে হবে।",
  "Seating arrangement – Seats for boys: the seats from the middle of the bus to the back are for boys.":
    "আসনবিন্যাস – ছেলেদের জন্য আসন: বাসের মাঝামাঝি অংশ থেকে পেছনের দিকের আসনগুলো ছেলেদের জন্য নির্ধারিত থাকবে।",
  "Seating arrangement – Seat beside the driver: girls are strictly not allowed to sit in the seat beside the driver.":
    "আসনবিন্যাস – ড্রাইভারের পাশের আসন: ড্রাইভারের পাশের আসনে মেয়েদের বসা সম্পূর্ণ নিষিদ্ধ।",
  "Seating arrangement – When faculty are not present: if no faculty are on the bus, girls may sit in the seats reserved for faculty.":
    "আসনবিন্যাস – ফ্যাকাল্টি উপস্থিত না থাকলে: ফ্যাকাল্টি বাসে উপস্থিত না থাকলে ফ্যাকাল্টিদের জন্য সংরক্ষিত আসনগুলোতে মেয়েরা বসতে পারবে।",
  "All students are kindly requested to follow the seating rules above. The committee will take action against anyone who does not follow them.":
    "সকল শিক্ষার্থীকে উপরোক্ত আসনবিন্যাসের নিয়ম মেনে চলার জন্য বিশেষভাবে অনুরোধ করা হলো। নিয়ম অমান্য করলে কমিটির পক্ষ থেকে প্রয়োজনীয় ব্যবস্থা গ্রহণ করা হবে।",

  /* ---- groups ---- */
  "Join our groups": "আমাদের গ্রুপে যোগ দিন",
  "Messenger groups run by the transport committee. Tap Join to open Messenger.": "ট্রান্সপোর্ট কমিটি পরিচালিত মেসেঞ্জার গ্রুপ। মেসেঞ্জার খুলতে ‘যোগ দিন’ চাপুন।",
  "No groups yet": "এখনো কোনো গ্রুপ নেই",
  "The committee will add Messenger groups here soon.": "কমিটি শিগগিরই এখানে মেসেঞ্জার গ্রুপ যোগ করবে।",
  Join: "যোগ দিন",
  "Transport Committee": "ট্রান্সপোর্ট কমিটি",
  "Could not load the groups: ": "গ্রুপ লোড করা যায়নি: ",

  /* ---- complaints ---- */
  "Complaint box": "অভিযোগ বাক্স",
  "Completely anonymous. We never store your name, ID or IP address with a complaint.": "সম্পূর্ণ বেনামী। অভিযোগের সাথে আমরা আপনার নাম, আইডি বা আইপি ঠিকানা কখনো সংরক্ষণ করি না।",
  "What is it about?": "বিষয় কী?",
  "Bus condition": "বাসের অবস্থা",
  "Driver / staff behaviour": "ড্রাইভার / স্টাফের আচরণ",
  "Schedule / timing": "সময়সূচি / সময়",
  "Something else": "অন্য কিছু",
  "Describe the problem": "সমস্যাটি বর্ণনা করুন",
  "Which bus, which day, what happened...": "কোন বাস, কোন দিন, কী হয়েছে...",
  "Send anonymously": "বেনামে পাঠান",
  "Sending...": "পাঠানো হচ্ছে...",
  "Complaint sent anonymously.": "অভিযোগ বেনামে পাঠানো হয়েছে।",

  /* ---- committee list ---- */
  "No members listed": "কোনো সদস্য তালিকাভুক্ত নেই",

  /* ---- help chat ---- */
  "Transport Desk helper": "ট্রান্সপোর্ট ডেস্ক সহকারী",
  "Instant answers, no sign-in": "তাৎক্ষণিক উত্তর, সাইন-ইন লাগবে না",
  "Open help chat": "সহায়তা চ্যাট খুলুন",
  "Help chat": "সহায়তা চ্যাট",
  "Your question": "আপনার প্রশ্ন",
  Send: "পাঠান",
  "Type your question...": "আপনার প্রশ্ন লিখুন...",
  "Thinking…": "ভাবছি…",
  "Hi! I'm the Transport Desk helper. Ask me anything about the buses, fees, rules or getting to DIU.": "হ্যালো! আমি ট্রান্সপোর্ট ডেস্ক সহকারী। বাস, ফি, নিয়ম বা DIU তে যাওয়া সম্পর্কে যেকোনো কিছু জিজ্ঞাসা করুন।",
  "How do I reach DIU?": "আমি কীভাবে DIU তে পৌঁছাব?",
  "Do buses run on Friday?": "শুক্রবার কি বাস চলে?",
  "Edit my routine": "আমার রুটিন পরিবর্তন করব",
  "Sorry, I can't answer that right now. You can contact the committee directly.": "দুঃখিত, এখন এর উত্তর দিতে পারছি না। আপনি সরাসরি কমিটির সাথে যোগাযোগ করতে পারেন।",
  "College Gate → Station Road (rickshaw 20 Tk, bus 10 Tk) → Ashulia by minibus (20 Tk) → DIU by rickshaw (50 Tk). The university bus is cheaper: see the Schedule.":
    "কলেজ গেট → স্টেশন রোড (রিকশা ২০ টাকা, বাস ১০ টাকা) → মিনিবাসে আশুলিয়া (২০ টাকা) → রিকশায় DIU (৫০ টাকা)। বিশ্ববিদ্যালয়ের বাসে খরচ কম: সময়সূচি দেখুন।",
  "Yes, buses run on Friday too. Please check the Schedule to be sure of the times.": "হ্যাঁ, শুক্রবারও বাস চলে। সময় নিশ্চিত হতে সময়সূচি দেখুন।",
  "All bus times, by region, are in the Schedule panel.": "অঞ্চলভিত্তিক সব বাসের সময় সময়সূচি প্যানেলে আছে।",
  "Yes. Submit the routine form again with your Student ID and your earlier submission is replaced automatically.": "হ্যাঁ। আপনার স্টুডেন্ট আইডি দিয়ে রুটিন ফর্ম আবার জমা দিন, আগেরটি স্বয়ংক্রিয়ভাবে বদলে যাবে।",
  "Open Submit routine, enter your ID and class times, and the live demand board updates.": "রুটিন জমা দিন খুলে আপনার আইডি ও ক্লাসের সময় দিন, লাইভ চাহিদা বোর্ড হালনাগাদ হবে।",
  "The Dashboard shows how many students plan to ride each bus, per day.": "ড্যাশবোর্ডে দেখা যায় প্রতিদিন প্রতিটি বাসে কতজন শিক্ষার্থী যেতে চান।",
  "Routes and stoppage maps are in the Routes panel.": "রুট ও স্টপেজের মানচিত্র রুট প্যানেলে আছে।",
  "The Rules panel lists the bus rules and guidelines.": "নিয়মাবলি প্যানেলে বাসের নিয়ম ও নির্দেশিকা আছে।",
  "Join the community Messenger groups from the Groups panel.": "গ্রুপ প্যানেল থেকে কমিউনিটির মেসেঞ্জার গ্রুপে যোগ দিন।",
  "Latest announcements are in the Notice panel.": "সর্বশেষ ঘোষণা নোটিশ প্যানেলে আছে।",
  "You can see the committee members in the Committee panel.": "কমিটির সদস্যদের কমিটি প্যানেলে দেখতে পারবেন।",
  "You can report a problem anonymously from the Complain panel.": "অভিযোগ প্যানেল থেকে বেনামে সমস্যা জানাতে পারবেন।",
  "Students don't need a password. Just use your Student ID and name (Profile). Only committee members sign in with a password.": "শিক্ষার্থীদের পাসওয়ার্ড লাগে না। শুধু স্টুডেন্ট আইডি ও নাম (প্রোফাইল) ব্যবহার করুন। শুধু কমিটির সদস্যরা পাসওয়ার্ড দিয়ে সাইন ইন করেন।",
  "Hi! Ask me about bus times, routes, fees or rules, or tap a quick question below.": "হ্যালো! বাসের সময়, রুট, ফি বা নিয়ম সম্পর্কে জিজ্ঞাসা করুন, অথবা নিচের একটি দ্রুত প্রশ্নে চাপ দিন।",
  "You're welcome! 🚌": "আপনাকে স্বাগতম! 🚌",

  /* ---- errors from the server (shown in messages) ---- */
  "Too many requests. Please slow down.": "অনেক বেশি অনুরোধ। দয়া করে একটু ধীরে করুন।",
  "Too many attempts. Please wait a few minutes and try again.": "অনেকবার চেষ্টা হয়েছে। কয়েক মিনিট অপেক্ষা করে আবার চেষ্টা করুন।",
  "Too many submissions. Please wait a few minutes.": "অনেকবার জমা দেওয়া হয়েছে। কয়েক মিনিট অপেক্ষা করুন।",
  "Something went wrong. Please try again.": "কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।",
  "Request too large.": "অনুরোধটি অনেক বড়।",
  "Invalid JSON.": "তথ্য সঠিক নয়।",
  "Some of the information you sent is not valid.": "আপনার পাঠানো কিছু তথ্য সঠিক নয়।",
  "The AI helper is busy. Please try again in a moment.": "এআই সহকারী এখন ব্যস্ত। একটু পরে আবার চেষ্টা করুন।",
  "You have sent several complaints recently. Please try again later.": "আপনি সম্প্রতি কয়েকটি অভিযোগ পাঠিয়েছেন। পরে আবার চেষ্টা করুন।",
};

/** Place names and route words, used to translate route titles such as "Savar To DSC" or "Mirpur <> DSC". */
export const PLACES = [
  ["Konabari–Kashimpur", "কোনাবাড়ী–কাশিমপুর"],
  ["Pallabi Bus Stand", "পল্লবী বাস স্ট্যান্ড"],
  ["Polashbari U-turn", "পলাশবাড়ী ইউ-টার্ন"],
  ["Technical Bus Stand", "টেকনিক্যাল বাস স্ট্যান্ড"],
  ["SONY Cinema Hall", "সনি সিনেমা হল"],
  ["SONY", "সনি"],
  ["Tongi College Gate", "টঙ্গী কলেজ গেট"],
  ["College Gate", "কলেজ গেট"],
  ["Station Road", "স্টেশন রোড"],
  ["ECB Chattor", "ইসিবি চত্বর"],
  ["Moylar Mor", "ময়লার মোড়"],
  ["Narayanganj", "নারায়ণগঞ্জ"],
  ["Dhanmondi", "ধানমন্ডি"],
  ["Kashimpur", "কাশিমপুর"],
  ["Konabari", "কোনাবাড়ী"],
  ["Nabinagar", "নবীনগর"],
  ["Rajlokkhi", "রাজলক্ষ্মী"],
  ["Kamarpara", "কামারপাড়া"],
  ["Baipail", "বাইপাইল"],
  ["Mirpur", "মিরপুর"],
  ["Uttara", "উত্তরা"],
  ["Mugda", "মুগদা"],
  ["Savar", "সাভার"],
  ["Tongi", "টঙ্গী"],
  ["Friday", "শুক্রবার"],
  ["Regular", "নিয়মিত"],
  ["Shuttle Service", "শাটল সার্ভিস"],
  ["Shuttle", "শাটল"],
  ["C&B", "সি অ্যান্ড বি"],
];

const BN_DIGITS = "০১২৩৪৫৬৭৮৯";
const bnDigits = (s) => s.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);

/** A string made only of known place names, route words, digits and connectors ("DSC To Mirpur", "Mirpur <> DSC (Shuttle)"). */
function translatePlaces(text) {
  if (!/^[A-Za-z0-9&–\-()<>,.' ]+$/.test(text)) return undefined;
  let out = text;
  let hit = false;
  for (const [en, bn] of PLACES) {
    const re = new RegExp(en.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"); // capitals do not matter ("MUGDA" = "Mugda")
    if (re.test(out)) {
      out = out.replace(re, bn);
      hit = true;
    }
  }
  if (!hit) return undefined;
  out = out.replace(/ <> /g, " ⇄ ").replace(/ [Tt]o /g, " → ");
  // anything still in English letters (other than the acronyms DSC, DIU, USC) means this is not a place string
  if (/[A-Za-z]{2,}/.test(out.replace(/DSC|DIU|USC/g, ""))) return undefined;
  return bnDigits(out);
}

const MONTHS = { Jan: "জানুয়ারি", Feb: "ফেব্রুয়ারি", Mar: "মার্চ", Apr: "এপ্রিল", May: "মে", Jun: "জুন", Jul: "জুলাই", Aug: "আগস্ট", Sep: "সেপ্টেম্বর", Oct: "অক্টোবর", Nov: "নভেম্বর", Dec: "ডিসেম্বর" };
/** "Dec 1, 2026" -> "১ ডিসেম্বর, ২০২৬"; anything else is only given Bangla digits. */
const bnDate = (s) => {
  const m = /^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/.exec(s);
  return m && MONTHS[m[1]] ? `${bnDigits(m[2])} ${MONTHS[m[1]]}, ${bnDigits(m[3])}` : bnDigits(s);
};

const DAY = { Saturday: "শনিবার", Sunday: "রবিবার", Monday: "সোমবার", Tuesday: "মঙ্গলবার", Wednesday: "বুধবার", Thursday: "বৃহস্পতিবার", Friday: "শুক্রবার" };

/** Translations that carry numbers or names. Each returns a string, or undefined when the text does not match. */
const PATTERNS = [
  [/^Updated (.+)$/, (m) => `হালনাগাদ: ${bnDigits(m[1])}`],
  [/^Last updated(?: by (.+))? · (.+)$/, (m) => `সর্বশেষ হালনাগাদ${m[1] ? ` (${m[1] === "Transport Committee" ? "ট্রান্সপোর্ট কমিটি" : m[1]})` : ""} · ${bnDate(m[2])}`],
  [/^(\d+) student schedule requirement\(s\) fall outside all scheduled bus hours\.$/, (m) => `${bnDigits(m[1])}টি শিক্ষার্থীর সময়সূচির চাহিদা নির্ধারিত বাসের সময়ের বাইরে।`],
  [/^Welcome, (.+)!$/, (m) => `স্বাগতম, ${m[1]}!`],
  [/^Going (.+)$/, (m) => `যাওয়া ${m[1]}`],
  [/^Coming (.+)$/, (m) => `ফেরা ${m[1]}`],
  [/^(Saturday|Sunday|Monday|Tuesday|Wednesday|Thursday) (going|coming) bus$/, (m) => `${DAY[m[1]]}র ${m[2] === "going" ? "যাওয়ার" : "ফেরার"} বাস`],
  [/^(.+) on map$/, (m) => `${m[1]} — মানচিত্রে`],
  [/^Please describe the problem in at least (\d+) characters\.$/, (m) => `অন্তত ${bnDigits(m[1])}টি অক্ষরে সমস্যাটি বর্ণনা করুন।`],
  [/^(\d[\d,]*) members?$/, (m) => `${bnDigits(m[1])} জন সদস্য`],
  [/^Could not load the (.+): (.+)$/, (m) => `লোড করা যায়নি: ${m[2]}`],
  [/^Too many wrong attempts\. Try again in (\d+) minute\(s\)\.$/, (m) => `অনেকবার ভুল হয়েছে। ${bnDigits(m[1])} মিনিট পরে আবার চেষ্টা করুন।`],
  [/^([\s\S]+?)\n\n\(AI answer\. It can be wrong: check the Schedule or contact the committee if it matters\.\)$/, (m) => `${m[1]}\n\n(এআই-এর উত্তর। ভুল হতে পারে: গুরুত্বপূর্ণ হলে সময়সূচি দেখুন বা কমিটির সাথে যোগাযোগ করুন।)`],
  [/^#(\d+)$/, (m) => `#${bnDigits(m[1])}`],
];

/** The Bangla for one piece of text, or null when there is none (the text then stays as it is). */
export function translate(raw) {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(raw);
  const core = m[2];
  if (!core) return null;
  let out = Object.prototype.hasOwnProperty.call(BN, core) ? BN[core] : undefined;
  if (out === undefined) {
    for (const [re, fn] of PATTERNS) {
      const hit = re.exec(core);
      if (hit) {
        out = fn(hit);
        break;
      }
    }
  }
  if (out === undefined) out = translatePlaces(core);
  return out === undefined || out === core ? null : m[1] + out + m[3];
}
