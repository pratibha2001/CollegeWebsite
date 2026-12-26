// Everything on the public website that is not live data lives here.
// Change the name, copy, numbers and dates to your own college's.
export const SITE = {
  name: 'Aranya',
  kind: 'College',
  tagline: 'Arts, science and engineering since 1962',
  address: ['Aranya College, Lake Road', 'Kozhikode, Kerala 673001'],
  phone: '+91 495 240 1000',
  email: 'admissions@aranya.example',
};

// PICTURES: paste a link between the quotes for each one.
// A web link works:          'https://example.com/campus.jpg'
// So does a file you put in public/images/:  '/images/campus.jpg'
// Leave it empty ('') and a green or warm gradient is shown instead.
export const PHOTOS = {
  hero: 'https://images.pexels.com/photos/31056502/pexels-photo-31056502.jpeg',          // big photo behind the home page headline (wide, landscape)
  story: 'https://images.pexels.com/photos/8199161/pexels-photo-8199161.jpeg',         // student portrait next to the quote
  campusMain: 'https://images.pexels.com/photos/1613240/pexels-photo-1613240.jpeg',    // large campus life tile
  campusA: 'https://images.pexels.com/photos/5530436/pexels-photo-5530436.jpeg',       // small campus life tile, top
  campusB: 'https://images.pexels.com/photos/27623247/pexels-photo-27623247.jpeg',       // small campus life tile, bottom
  login: 'https://images.pexels.com/photos/5147369/pexels-photo-5147369.jpeg',         // left half of the sign-in page
};

export const HERO = {
  titleStart: 'Learn here.',
  titleAccent: 'Lead',
  titleEnd: 'anywhere.',
  subtitle:
    'Degrees in engineering, science and the arts, taught in small batches by faculty who know your name, on a green campus by the lake.',
};

export const QUICK_LINKS = [
  { icon: 'cap', title: 'Undergraduate', text: 'Four-year B.Tech and three-year B.Sc and B.A programmes.', to: '/programmes?level=Undergraduate' },
  { icon: 'book', title: 'Postgraduate', text: 'M.Tech, M.Sc and MBA with research and industry projects.', to: '/programmes?level=Postgraduate' },
  { icon: 'rupee', title: 'Fees and scholarships', text: 'Merit and need-based support for one in four students.', to: '/#apply' },
  { icon: 'calendar', title: 'Campus visit', text: 'Next open campus: Saturday 30 January 2027.', to: '/#visit' },
];

export const STORY = {
  quoteStart: 'My final-year project turned into an internship at a robotics start-up',
  quoteAccent: 'before I graduated.',
  name: 'Ananya R.',
  detail: 'B.Tech Computer Science, 2026',
  stats: [
    { value: '91%', label: 'placed or in higher studies within a year' },
    { value: '1:14', label: 'faculty to student ratio' },
    { value: '60+', label: 'clubs, teams and societies' },
  ],
};

export const CAMPUS = [
  { photo: 'campusMain', title: 'Annual tech fest', text: 'Three days of hackathons, robotics and music every February' },
  { photo: 'campusA', title: 'Open labs', text: 'Makerspace and computing labs open until 10 pm' },
  { photo: 'campusB', title: 'Central library', text: '80,000 books and quiet reading rooms' },
];

export const NEWS = [
  { tag: 'Research', date: '18 Dec 2026', title: 'New EV battery lab opens for second-year students', text: 'Industry-funded test benches for battery and motor projects, open to every engineering branch.' },
  { tag: 'Scholarships', date: '9 Dec 2026', title: '₹3 crore in scholarships for the 2027 intake', text: 'Fee waivers for first-generation learners, sports achievers and students from rural schools.' },
  { tag: 'Community', date: '28 Nov 2026', title: 'NSS volunteers plant 5,000 mangroves', text: 'Students and staff restored a stretch of the Kallai river bank over two weekends.' },
];

// The four steps follow how the portal actually works.
export const STEPS = [
  { title: 'Choose', text: 'Find your programme and check the eligibility and fee.', when: 'Any time' },
  { title: 'Sign in', text: 'Use your mobile number. We send you a one-time code, no password.', when: 'Takes a minute' },
  { title: 'Apply', text: 'Fill the form, upload documents and pay the application fee online.', when: 'Before the closing date' },
  { title: 'Accept', text: 'Watch the merit list, then accept your offer in the portal.', when: 'After results' },
];

export const OPEN_DAY = {
  day: '30',
  month: 'Jan',
  label: 'Open campus day',
  title: 'Come and see us.',
  text: 'Campus tours, lab demos and a chat with current students, 9:30 to 3:00.',
};

export const FOOTER = [
  { title: 'Study', links: [['Programmes', '/programmes'], ['Undergraduate', '/programmes?level=Undergraduate'], ['Postgraduate', '/programmes?level=Postgraduate'], ['How to apply', '/#apply']] },
  { title: 'Portal', links: [['Sign in', '/login'], ['My applications', '/applications'], ['Students', '/student'], ['Alumni', '/alumni']] },
  { title: 'College', links: [['Campus life', '/#campus'], ['News', '/#news'], ['Visit us', '/#visit']] },
];
