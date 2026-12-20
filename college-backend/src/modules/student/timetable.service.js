import pool from '../../config/db.js';
import { httpError } from '../../shared/errors.js';
import { getStudent } from './course.service.js';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAYS = ['', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export async function addSlot({ semesterCourseId, weekday, startTime, endTime, room }) {
  weekday = Number(weekday);
  if (!Number.isInteger(weekday) || weekday < 1 || weekday > 7) throw httpError(400, 'weekday must be 1 (Mon) to 7 (Sun)');
  if (!TIME.test(startTime ?? '') || !TIME.test(endTime ?? '') || endTime <= startTime) {
    throw httpError(400, 'startTime and endTime as HH:MM, end after start');
  }
  room = typeof room === 'string' && room.trim() ? room.trim().toUpperCase().slice(0, 30) : null;

  const client = await pool.connect();
  try {
    await client.query('begin');
    // one timetable change at a time, so two clash checks can't both pass together
    await client.query(`select pg_advisory_xact_lock(hashtext('timetable'))`);

    const { rows: [sc] } = await client.query(
      `select sc."SemesterId", sc."FacultyUserId", c."IsElective"
       from "Academics"."SemesterCourses" sc join "Academics"."Courses" c using ("CourseId")
       where sc."SemesterCourseId" = $1`,
      [semesterCourseId]
    );
    if (!sc) throw httpError(404, 'Semester course not found');

    // same weekday + overlapping time + semesters running at the same time
    const { rows: clashes } = await client.query(
      `select c."CourseCode", t."Room",
              to_char(t."StartTime", 'HH24:MI') || '-' || to_char(t."EndTime", 'HH24:MI') as "Time",
              case when t."Room" = $5 then 'Room'
                   when x."FacultyUserId" = $6 then 'Teacher'
                   else 'Students' end as "Who"
       from "Student"."TimetableSlots" t
       join "Academics"."SemesterCourses" x using ("SemesterCourseId")
       join "Academics"."Courses" c using ("CourseId")
       join "Academics"."Semesters" s on s."SemesterId" = x."SemesterId"
       join "Academics"."Semesters" ms on ms."SemesterId" = $4
       where t."Weekday" = $1
         and t."StartTime" < $3::time and $2::time < t."EndTime"
         and s."StartDate" <= ms."EndDate" and ms."StartDate" <= s."EndDate"
         and ( t."Room" = $5
            or x."FacultyUserId" = $6
            or t."SemesterCourseId" = $8
            or (x."SemesterId" = $4 and not c."IsElective" and not $7::boolean) )`,
      [weekday, startTime, endTime, sc.SemesterId, room, sc.FacultyUserId, sc.IsElective, semesterCourseId]
    );
    if (clashes.length) {
      throw httpError(409, 'Clash: ' + clashes
        .map(c => `${c.Who} busy with ${c.CourseCode} ${c.Time}${c.Room ? ' in ' + c.Room : ''}`).join('; '));
    }

    const { rows: [slot] } = await client.query(
      `insert into "Student"."TimetableSlots" ("SemesterCourseId", "Weekday", "StartTime", "EndTime", "Room")
       values ($1, $2, $3, $4, $5) returning "TimetableSlotId"`,
      [semesterCourseId, weekday, startTime, endTime, room]
    );
    await client.query('commit');
    return { slotId: slot.TimetableSlotId, day: DAYS[weekday], startTime, endTime, room };
  } catch (err) {
    await client.query('rollback');
    throw err;
  } finally {
    client.release();
  }
}

export async function deleteSlot(slotId) {
  const { rowCount } = await pool.query(
    `delete from "Student"."TimetableSlots" where "TimetableSlotId" = $1`, [slotId]
  );
  if (!rowCount) throw httpError(404, 'Slot not found');
  return { deleted: slotId };
}

const COLUMNS = `t."TimetableSlotId", t."Weekday",
  to_char(t."StartTime", 'HH24:MI') as "StartTime", to_char(t."EndTime", 'HH24:MI') as "EndTime",
  t."Room", c."CourseCode", c."CourseName"`;
// no semesterId -> the semester running today
const SEMESTER = `(($2::int is null and current_date between s."StartDate" and s."EndDate") or s."SemesterId" = $2)`;

function byDay(rows) {
  const week = {};
  for (const r of rows) (week[DAYS[r.Weekday]] ??= []).push(r);
  return week;
}

export async function myTimetable({ userId, semesterId }) {
  const student = await getStudent(pool, userId);
  const { rows } = await pool.query(
    `select ${COLUMNS}, f."FullName" as "Teacher"
     from "Student"."CourseRegistrations" cr
     join "Academics"."SemesterCourses" sc using ("SemesterCourseId")
     join "Academics"."Semesters" s using ("SemesterId")
     join "Academics"."Courses" c using ("CourseId")
     join "Student"."TimetableSlots" t on t."SemesterCourseId" = sc."SemesterCourseId"
     left join "Common"."Users" f on f."UserId" = sc."FacultyUserId"
     where cr."StudentId" = $1 and cr."Status" <> 'Dropped' and ${SEMESTER}
     order by t."Weekday", t."StartTime"`,
    [student.StudentId, semesterId ?? null]
  );
  return byDay(rows);
}

export async function facultyTimetable({ userId, semesterId }) {
  const { rows } = await pool.query(
    `select ${COLUMNS}
     from "Academics"."SemesterCourses" sc
     join "Academics"."Semesters" s using ("SemesterId")
     join "Academics"."Courses" c using ("CourseId")
     join "Student"."TimetableSlots" t on t."SemesterCourseId" = sc."SemesterCourseId"
     where sc."FacultyUserId" = $1 and ${SEMESTER}
     order by t."Weekday", t."StartTime"`,
    [userId, semesterId ?? null]
  );
  return byDay(rows);
}