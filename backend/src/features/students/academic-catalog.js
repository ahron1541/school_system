const programs = [
  'Bachelor of Arts in Journalism',
  'Bachelor of Early Childhood Education',
  'Bachelor of Elementary Education',
  'Bachelor of Secondary Education',
  'Bachelor of Science in Business Administration',
  'Bachelor of Science in Business Management',
  'Bachelor of Science in Computer Science',
  'Bachelor of Science in Entrepreneurship',
  'Bachelor of Science in Hospitality Management',
  'Bachelor of Science in Information Technology',
  'Bachelor of Science in Office Administration',
  'Bachelor of Science in Psychology',
];
const business = ['Marketing Management','Financial Management','Operations Management','Human Resource and Development Management','Economics'];
module.exports = { programs, majors: {
  'Bachelor of Secondary Education': ['English','Mathematics'],
  'Bachelor of Science in Business Administration': business,
  'Bachelor of Science in Business Management': business,
}, years: ['1','2','3','4'], sections: ['A','B','C','D','E','F'], classifications: ['Regular','Irregular','New'] };
