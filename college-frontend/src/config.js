// Values the frontend has to agree on with the backend.
// If a request fails with a 400 about a field name or value, fix it here once.

// Body for POST /api/auth/otp/request; /otp/verify also gets purpose 'Login' and the code.
export const otpBody = (contact) =>
  contact.includes('@')
    ? { subjectType: 'Email', subject: contact.trim() }
    : { subjectType: 'Mobile', subject: contact.trim() };
export const OTP_PURPOSE = 'Login';


// Document types an application needs (Admission.DocumentTypes.TypeCode).
export const DOCUMENT_TYPES = [
  { code: 'PHOTO', label: 'Photo (JPG/PNG, max 200 KB)' },
  { code: 'SIGNATURE', label: 'Signature (JPG/PNG)' },
  { code: 'MARKSHEET_10', label: 'Class 10 marksheet (PDF/JPG/PNG)' },
];

export const CATEGORIES = ['General', 'ObcNcl', 'Sc', 'St', 'Ews', 'Other'];
export const ACADEMIC_LEVELS = ['Secondary', 'SeniorSecondary', 'Diploma', 'Undergraduate', 'Postgraduate', 'Other'];
export const REFUND_REASONS = ['Duplicate', 'ApplicantRequest', 'ProgrammeCancelled', 'Error', 'Other'];

// Show the "Simulate payment" button (FakePay dev route). Hide it in production builds.
export const SHOW_DEV_PAYMENT = import.meta.env.DEV;

export const ASSESSMENT_TYPES = ['Quiz', 'Assignment', 'MidTerm', 'Lab', 'Project', 'EndTerm'];
export const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Late', 'Excused'];
export const SERVICE_REQUEST_TYPES = ['Bonafide', 'Transcript', 'IdCard', 'Leave', 'HostelChange', 'Revaluation', 'Other'];
export const EMPLOYMENT_TYPES = ['FullTime', 'Internship', 'Contract', 'PartTime'];
export const GRADUATION_AREAS = ['Academics', 'Library', 'Hostel', 'Finance'];
export const WEEKDAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
