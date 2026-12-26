// Which roles see which menu item. STUDENT_RECORD is added by the app when /student/me answers,
// because admitted students do not automatically get the STUDENT role.
// A page still works if the backend allows it; this only hides links.
export const NAV = [
  { to: '/applications', label: 'My applications', roles: ['APPLICANT'] },
  { to: '/review', label: 'Review queue', roles: ['ADMISSIONS_OFFICER', 'HEAD_OF_ADMISSIONS'] },
  { to: '/merit-lists', label: 'Merit lists', roles: ['HEAD_OF_ADMISSIONS'] },
  { to: '/refunds', label: 'Refunds', roles: ['ADMISSIONS_OFFICER', 'STUDENT_OFFICE', 'HEAD_OF_ADMISSIONS'] },
  { to: '/student', label: 'My studies', roles: ['STUDENT', 'STUDENT_RECORD'] },
  { to: '/faculty', label: 'Teaching', roles: ['FACULTY'] },
  { to: '/office', label: 'Office', roles: ['STUDENT_OFFICE', 'EXAM_CONTROLLER'] },
  { to: '/alumni', label: 'Alumni', roles: ['ALUMNI', 'STUDENT', 'STUDENT_RECORD'] },
  { to: '/audit', label: 'Audit log', roles: ['EXAM_CONTROLLER', 'HEAD_OF_ADMISSIONS'] },
];

export const navFor = (user) => NAV.filter((n) => n.roles.some((r) => user?.roles?.includes(r)));
