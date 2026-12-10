const Papa = require('papaparse');
const { ApiError } = require('../../shared/middleware/error-handler');
const catalog = require('../students/academic-catalog');
const headers = ['student_number','full_name','program','major','year_level','section','classification'];
const terms = ['First Semester','Second Semester','Midyear'];
function invalid(message) { throw new ApiError(422, 'INVALID_ROSTER', message); }
function exact(body, keys) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(k => !keys.includes(k))) invalid('Unsupported fields.');
}
function period(body) {
  exact(body, ['term','academicYear','validationDeadline']);
  if (!terms.includes(body.term)) invalid('Choose First Semester, Second Semester or Midyear.');
  if (typeof body.academicYear !== 'string' || !/^20\d{2}-20\d{2}$/.test(body.academicYear) || +body.academicYear.slice(5) !== +body.academicYear.slice(0,4)+1) invalid('Academic year must be consecutive years, such as 2026-2027.');
  if (body.validationDeadline !== undefined && body.validationDeadline !== null && typeof body.validationDeadline !== 'string') invalid('Deadline must be a date or left blank.');
  const deadline = body.validationDeadline || null;
  if (deadline && (typeof deadline !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(deadline) || !Number.isFinite(Date.parse(deadline+'T00:00:00Z')) || new Date(deadline+'T00:00:00Z').toISOString().slice(0,10) !== deadline)) invalid('Choose a valid deadline date.');
  return { ...body, validationDeadline: body.term==='Midyear'?null:deadline };
}
function parseRoster(csv) {
  if (typeof csv !== 'string' || Buffer.byteLength(csv,'utf8') > 2*1024*1024) invalid('Choose a CSV up to 2 MB.');
  const parsed = Papa.parse(csv.replace(/^\uFEFF/,''), { skipEmptyLines: 'greedy' });
  if (parsed.errors.length) invalid('CSV contains malformed quoted fields.');
  const [columns,...rows] = parsed.data;
  if (!columns || columns.length !== headers.length || new Set(columns).size !== headers.length || headers.some(h => !columns.includes(h))) invalid('Use exactly these CSV columns: '+headers.join(', ')+'.');
  if (!rows.length || rows.length > 10000) invalid('A roster must contain 1 to 10,000 students. Empty files cannot remove enrollment.');
  const seen = new Set();
  return rows.map((values,index) => {
    const fail = message => invalid('Row '+(index+2)+': '+message);
    if (values.length !== columns.length) fail('Column count does not match the header.');
    const row = Object.fromEntries(columns.map((key,i) => [key,values[i].trim()]));
    if (Object.values(row).some(v => /[\x00-\x1f\x7f]/.test(v) || /^[=+@-]/.test(v))) fail('Control characters and spreadsheet formulas are not accepted.');
    if (!/^\d{9}$/.test(row.student_number)) fail('Student number must contain exactly nine digits.');
    if (seen.has(row.student_number)) fail('Duplicate student number '+row.student_number+'.');
    seen.add(row.student_number);
    if (!row.full_name || row.full_name.length > 120) fail('Full name must contain 1 to 120 characters.');
    if (!catalog.programs.includes(row.program)) fail('Program does not match the academic catalog.');
    if (row.major && !(catalog.majors[row.program] || []).includes(row.major)) fail('Major does not belong to this program.');
    if (!catalog.years.includes(row.year_level) || !catalog.sections.includes(row.section) || !catalog.classifications.includes(row.classification)) fail('Choose a supported year, section and classification.');
    return row;
  });
}
module.exports = { parseRoster, period, exact, terms };
