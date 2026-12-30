import {
  UsersRound,
  ClipboardList,
  Bus,
  ScanText,
  BookOpenCheck,
  CalendarClock,
  ClipboardCheck,
  Clock3,
  ContactRound,
  FileQuestion,
  HeartHandshake,
  KeyRound,
  LibraryBig,
  MessagesSquare,
  ReceiptIndianRupee,
  ShieldCheck,
  UserRoundPlus,
} from "lucide-react";
export const pages = {
  admissions: [
    "Admissions",
    UserRoundPlus,
    "Track enquiries, schedule follow-ups and enrol students.",
  ],
  fees: [
    "Fees & receipts",
    ReceiptIndianRupee,
    "Review charges, payments and balances by student.",
  ],
  progress: [
    "Progress cards",
    ClipboardCheck,
    "See subject results, life skills and practice goals together.",
  ],
  lessons: [
    "Lesson diary",
    BookOpenCheck,
    "Follow class plans, lesson summaries and recordings.",
  ],
  grading: [
    "Answer review",
    ScanText,
    "Read an answer sheet and score it against your rubric.",
  ],
  papers: [
    "Question papers",
    FileQuestion,
    "Build printable papers from your own question bank.",
  ],
  bus: ["Bus register", Bus, "Check pickups, drop-offs and shared bus locations."],
  visitors: [
    "Visitor passes",
    ContactRound,
    "Review gate requests and keep a register of visits.",
  ],
  resources: ["Resources", LibraryBig, "Track books, equipment, uniforms and hostel beds."],
  attendance: [
    "Staff attendance",
    Clock3,
    "Record arrivals and departures for the school day.",
  ],
  privacy: [
    "Consent & records",
    ShieldCheck,
    "Manage optional uses of student information and erasure requests.",
  ],
  help: [
    "Help desk",
    MessagesSquare,
    "Ask the school office a question and follow its reply.",
  ],
  families: [
    "Family access",
    UsersRound,
    "Link student and parent accounts to enrolment records.",
  ],
  reviews: [
    "Staff appraisals",
    ClipboardList,
    "Share feedback, agree on goals and acknowledge reviews.",
  ],
  duties: [
    "Staff duties",
    KeyRound,
    "Assign office, resource and gate duties to approved staff.",
  ],
  cover: [
    "Class cover",
    CalendarClock,
    "Arrange cover for scheduled classes during approved leave.",
  ],
  wellbeing: [
    "Wellbeing",
    HeartHandshake,
    "Confidential notes for designated counselling staff.",
  ],
} as const;
