// JSON projection also works before the additive workflow migration is applied.
const countedSql=(alias='v')=>`${alias}.status<>'DISMISSED' AND COALESCE(to_jsonb(${alias})->>'classification','LEGACY') IN ('LEGACY','VIOLATION')`;
const nonViolationSql=(alias='v')=>`COALESCE(to_jsonb(${alias})->>'classification','LEGACY')='NON_VIOLATION'`;
module.exports={countedSql,nonViolationSql};
