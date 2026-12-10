import {SeverityBadge} from './CaseBadges';

export default function OffenseReference({type}) {
  return <div className="offense-reference" role="status">
    {type?.referenceSeverity?<><span>Reference classification: </span><SeverityBadge value={type.referenceSeverity}/><small>Preliminary; awaiting officer assessment.</small></>:<span>For officer review</span>}
    {type?.referenceSeverity&&type.policyReviewRequired&&<small>Current policy confirmation pending.</small>}
  </div>;
}
