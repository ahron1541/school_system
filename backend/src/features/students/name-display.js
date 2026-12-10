// Only public name components; never include the complete private profile in lists.
const nameFields = `(SELECT jsonb_build_object('lastName',np.data->>'lastName','givenName',np.data->>'givenName','middleName',np.data->>'middleName','suffix',np.data->>'suffix') FROM student_profiles np WHERE np.student_id=s.id) AS "nameParts"`;
const surnameOrder = `lower(COALESCE(NULLIF(btrim((SELECT np.data->>'lastName' FROM student_profiles np WHERE np.student_id=s.id)),''),s.full_name)) ASC,lower((SELECT np.data->>'givenName' FROM student_profiles np WHERE np.student_id=s.id)) ASC NULLS LAST,s.student_no ASC`;
module.exports = { nameFields, surnameOrder };
