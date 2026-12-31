// Transport contracts shared with the client via type-only imports.
export type Person = { id: string; name: string };
export type Pupil = Person & { group: string; code: string };
export type Entry = { id: string; created: string };
export type Enquiry = Entry & {
  name: string;
  guardian: string;
  phone: string;
  grade: string;
  branch: string;
  followUp: string;
  stage: string;
  note: string;
  enrolled?: string;
};
export type Payment = Entry & {
  amount: number;
  date: string;
  reference: string;
  method: string;
  matched: boolean;
};
export type Invoice = Entry & {
  student: string;
  title: string;
  due: string;
  branch: string;
  amount: number;
  payments: Payment[];
  reminded?: string;
};
export type Lesson = Entry & {
  group: string;
  subject: string;
  topic: string;
  date: string;
  link: string;
  author: string;
  teacher: string;
  covered?: string;
  recap?: string;
};
export type Reflection = Entry & {
  student: string;
  term: string;
  voice: string;
  text: string;
  author: string;
  skills?: string[];
  practice?: string;
  peer?: string;
};
export type Score = { student: string; term: string; subject: string; percent: number };
export type Question = Entry & {
  author: string;
  grade: string;
  subject: string;
  topic: string;
  prompt: string;
  difficulty: string;
  bloom: string;
  marks: number;
};
export type Visit = Entry & {
  name: string;
  purpose: string;
  host: string;
  hostName: string;
  status: string;
  entry?: string;
  exit?: string;
  date: string;
};
export type Shift = Entry & { owner: string; name: string; day: string; out?: string };
export type Loan = Entry & {
  category: string;
  item: string;
  code: string;
  student: string;
  due: string;
  returned?: string;
};
export type Ticket = Entry & {
  author: string;
  name: string;
  topic: string;
  message: string;
  reply?: string;
  answered?: string;
};
export type Consent = Entry & { student: string; purpose: string; answer: string; updated: string };
export type Erasure = Entry & { student: string; status: string; scope: string; response?: string };
export type Identity = Entry & { student: string; mask: string };
export type Cover = Entry & {
  day: string;
  period: string;
  teacher: string;
  name: string;
  subject: string;
  group: string;
};
export type Assignment = {
  period: string;
  label: string;
  group: string;
  subject: string;
  teacher: string;
  candidates: Person[];
};
export type Journey = Entry & { student: string; route: string; day: string; event: string };
export type Position = Entry & { route: string; latitude: number; longitude: number; seen: string };
export type Rider = { id: string; name: string; route: string; stop: string };
export type Review = Entry & {
  employee: string;
  name: string;
  period: string;
  feedback: string;
  goal: string;
  acknowledged?: string;
};
export type Sections = {
  reviews: { employees: Person[]; reviews: Review[] };
  families: { accounts: (Person & { role: string; status: string; linked: string[] })[] };
  bus: {
    routes: Person[];
    riders: Rider[];
    events: Journey[];
    locations: Position[];
    enabled: boolean;
    operator: boolean;
  };
  grading: { subjects: string[] };
  wellbeing: { notes: (Entry & { student: string; author: string; text: string })[] };
  admissions: { enquiries: Enquiry[] };
  fees: { invoices: Invoice[] };
  lessons: { lessons: Lesson[]; groups: string[] };
  progress: { reflections: Reflection[]; scores: Score[]; terms: string[] };
  papers: { questions: Question[] };
  visitors: { visits: Visit[]; hosts: Person[]; gate: boolean };
  attendance: { shifts: Shift[]; geofenced: boolean };
  resources: { loans: Loan[] };
  help: { tickets: Ticket[] };
  privacy: { consents: Consent[]; requests: Erasure[]; identities: Identity[]; configured: boolean };
  duties: { staff: (Person & { duties: string[] })[] };
  cover: { day: string; assignments: Assignment[]; covers: Cover[] };
};
export type Section = keyof Sections;
export type Base = {
  zone: string;
  today: string;
  school: string;
  pupils: Pupil[];
  admin: boolean;
  role: string;
  user: string;
  sections: Section[];
};
export type Desk<K extends Section> = Base & Sections[K];
export type Highlights = {
  today: string;
  sections: Section[];
  metrics: Partial<Record<Section, string>>;
  alerts: { student: string; name: string; detail: string }[];
};

export interface PlanItem {
  day: string;
  kind: 'class' | 'homework' | 'event' | 'fees' | 'admissions' | 'lessons' | 'visitors' | 'leave';
  title: string;
  detail: string;
  start?: string;
  end?: string;
  event?: { id: string; open: boolean; joined: boolean; description: string };
  assignment?: string;
}
export type Week = { start: string; zone: string; items: PlanItem[] };
