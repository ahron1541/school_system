// Older semester records use one free-text name. Only extract an explicit year range.
export function academicPeriod(name) {
  if (!name) return {semester:'Not configured',schoolYear:'Not configured'};
  const matches=[...name.matchAll(/\b(?:19|20)\d{2}\s*[-\u2013\u2014/]\s*(?:19|20)\d{2}\b/g)];
  if(matches.length!==1)return {semester:name,schoolYear:'Not specified'};
  const match=matches[0];
  const schoolYear=match[0].replace(/\s*[-\u2013\u2014/]\s*/,'-');
  const semester=(name.slice(0,match.index)+name.slice(match.index+match[0].length))
    .replace(/\b(?:A\.?\s*Y\.?|S\.?\s*Y\.?|Academic Year|School Year)\s*:?/gi,'')
    .replace(/^[\s/|,()\-\u2013\u2014]+|[\s/|,()\-\u2013\u2014]+$/g,'').trim();
  return {semester:semester||'Not specified',schoolYear};
}
